/**
 * Ponto de entrada: cria a cena 3D, o worker da simulação e a interface.
 * Fluxo: interface pede um mundo → worker gera terreno, cenário e pessoas → a cena monta as malhas
 * → a cada ~33 ms o worker manda posições, que a tela interpola e desenha.
 */
import './ui/estilo.css';
import * as THREE from 'three';
import type { MsgDaSim, MsgParaSim } from './shared/protocolo';
import type { ConfigMundo, DadosTerreno } from './shared/tipos';
import { alturaEm } from './shared/terreno-util';
import { dataDoTempo } from './shared/calendario';
import { MAX_PESSOAS } from './sim/constantes';
import { Cena } from './render/cena';
import { criarMeshTerreno } from './render/terreno-mesh';
import { CenarioMesh } from './render/cenario-mesh';
import { CameraControle } from './render/camera-controle';
import { PessoasMesh } from './render/pessoas-mesh';
import { AnimaisMesh } from './render/animais-mesh';
import { ConstrucoesMesh } from './render/construcoes-mesh';
import { Ceu } from './render/ceu';
import { Hud, sementeAleatoria } from './ui/hud';
import { PainelPessoa } from './ui/painel-pessoa';
import { FeedEventos } from './ui/eventos';
import { iniciarPwa } from './pwa';

const canvas = document.getElementById('tela') as HTMLCanvasElement;
const cena = new Cena(canvas);
const ceu = new Ceu(cena);
const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
const enviar = (msg: MsgParaSim) => worker.postMessage(msg);

let terreno: DadosTerreno | null = null;
let grupoMundo: THREE.Group | null = null;
let cenario: CenarioMesh | null = null;
let mostrarFps = false;
let tempoMundo = 0;
let ultimasConstrucoes: Float32Array = new Float32Array(0);

const altura = (x: number, z: number) => (terreno ? alturaEm(terreno, x, z) : 0);
const pessoas = new PessoasMesh(MAX_PESSOAS, altura);
cena.cena.add(pessoas.grupo);
const animais = new AnimaisMesh(altura);
cena.cena.add(animais.grupo);
const construcoes = new ConstrucoesMesh(altura);
cena.cena.add(construcoes.grupo);

// Anel dourado sob a pessoa selecionada (a "luz divina" do Modo Deus).
const anel = new THREE.Mesh(
  new THREE.RingGeometry(0.7, 0.95, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: '#ffd77a',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
  }),
);
anel.visible = false;
anel.renderOrder = 2;
cena.cena.add(anel);
let selecionado = -1; // espaço (índice) da pessoa selecionada
let uidSelecionado = 0;

const painel = new PainelPessoa({
  seguir: (ligado) => {
    camera.seguir = ligado ? () => pessoas.posicaoDe(selecionado) : null;
  },
  fechar: () => desselecionar(),
  selecionar: (uid) => selecionarUid(uid, false),
});
const feed = new FeedEventos((uid) => selecionarUid(uid, true));
document.getElementById('ui')!.append(feed.el, painel.el);

const camera = new CameraControle(cena.camera, canvas, {
  limite: 800,
  altura,
  aoTocar: (x, y) => tocar(x, y),
});

const hud = new Hud({
  mudarVelocidade: (v) => enviar({ tipo: 'velocidade', valor: v }),
  pularAno: () => enviar({ tipo: 'pularAno' }),
  gerarMundo: (config) => criarMundo(config),
  alternarFps: (ligado) => (mostrarFps = ligado),
});

/** Toque rápido no mapa: seleciona a pessoa mais próxima ou fecha o painel. */
function tocar(x: number, y: number): void {
  hud.fecharPaineis();
  const i = pessoas.escolher(x, y, cena.camera, canvas.clientWidth, canvas.clientHeight);
  if (i < 0) {
    desselecionar();
    return;
  }
  selecionado = i;
  uidSelecionado = pessoas.uids[i];
  painel.abrir(uidSelecionado);
  enviar({ tipo: 'detalhes', uid: uidSelecionado });
}

/** Seleciona uma pessoa pelo uid (ex.: tocando numa relação ou num acontecimento). */
function selecionarUid(uid: number, irAte: boolean): void {
  const i = Array.prototype.indexOf.call(pessoas.uids, uid) as number;
  if (i < 0) {
    hud.mostrarAviso('Essa pessoa já morreu.');
    return;
  }
  selecionado = i;
  uidSelecionado = uid;
  painel.abrir(uid);
  enviar({ tipo: 'detalhes', uid });
  const p = pessoas.posicaoDe(i);
  if (p && irAte) camera.posicionar(p.x, p.z, 40);
}

function desselecionar(): void {
  selecionado = -1;
  uidSelecionado = 0;
  painel.fechar();
  camera.seguir = null;
  anel.visible = false;
}

// Enquanto o painel está aberto, pede os detalhes de novo a cada 400 ms.
setInterval(() => {
  if (uidSelecionado) enviar({ tipo: 'detalhes', uid: uidSelecionado });
}, 400);

function criarMundo(config: ConfigMundo): void {
  desselecionar();
  feed.limpar();
  hud.mostrarCarregando(true);
  // Dá tempo da tela de carregamento aparecer antes do trabalho pesado.
  setTimeout(() => enviar({ tipo: 'criarMundo', config }), 50);
}

/** Libera as malhas do mundo anterior. */
function descartar(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

worker.onmessage = (ev: MessageEvent<MsgDaSim>) => {
  const msg = ev.data;
  switch (msg.tipo) {
    case 'mundoPronto': {
      if (grupoMundo) {
        cena.cena.remove(grupoMundo);
        descartar(grupoMundo);
      }
      terreno = msg.terreno;
      grupoMundo = new THREE.Group();
      const malhaTerreno = criarMeshTerreno(msg.terreno);
      cenario = new CenarioMesh(msg.terreno, msg.cenario);
      grupoMundo.add(malhaTerreno, cenario.grupo);
      cena.cena.add(grupoMundo);
      ceu.definirMateriais([malhaTerreno.userData.material as THREE.Material, ...cenario.materiais]);
      camera.posicionar(0, 0, 850);
      hud.definirNome(msg.config.nome);
      hud.mostrarCarregando(false);
      break;
    }
    case 'quadro':
      tempoMundo = msg.tempo;
      pessoas.receberQuadro(msg.posicoes, performance.now());
      hud.atualizarTempo(msg.tempo);
      hud.atualizarPopulacao(msg.populacao);
      if (msg.frutos && cenario) cenario.atualizarFrutos(msg.frutos);
      animais.atualizar(msg.animais);
      if (msg.construcoes) {
        construcoes.receber(msg.construcoes);
        ultimasConstrucoes = msg.construcoes;
      }
      if (msg.eventos) feed.adicionar(msg.eventos);
      break;
    case 'aparencias':
      pessoas.receberAparencias(msg.dados, msg.uids);
      // Se a pessoa selecionada morreu, o espaço muda de dono.
      if (uidSelecionado && pessoas.uids[selecionado] !== uidSelecionado) {
        selecionado = Array.prototype.indexOf.call(pessoas.uids, uidSelecionado);
      }
      break;
    case 'detalhes':
      if (msg.uid !== uidSelecionado) break;
      if (!msg.detalhes) {
        hud.mostrarAviso('Essa pessoa morreu.');
        desselecionar();
        break;
      }
      selecionado = msg.detalhes.indice;
      painel.atualizar(msg.detalhes);
      break;
    case 'progresso':
      hud.mostrarProgresso(msg.fracao >= 1 ? null : msg.fracao);
      break;
    case 'erro':
      hud.mostrarCarregando(false);
      hud.mostrarAviso(`Erro na simulação: ${msg.mensagem}`, 6000);
      break;
  }
};

// Laço de renderização.
let ultimo = performance.now();
let fpsSuave = 60;
let ultimoFpsUi = 0;
function quadro(agora: number): void {
  const dt = Math.min(0.1, (agora - ultimo) / 1000);
  ultimo = agora;
  if (dt > 0) fpsSuave += (1 / dt - fpsSuave) * 0.05;
  // Com o painel da pessoa aberto, a imagem sobe para a pessoa não ficar escondida atrás dele.
  cena.definirDeslocamento(painel.aberto && !painel.el.classList.contains('recolhida') ? 0.2 : 0);
  cena.animar(dt);
  camera.atualizar(dt);
  const data = dataDoTempo(tempoMundo);
  ceu.atualizar(data.fracaoDia, data.fracaoAno);
  pessoas.atualizar(cena.camera, agora, agora / 1000);
  construcoes.atualizar(agora / 1000, 1 - ceu.luzDia);
  const pos = pessoas.posicaoDe(selecionado);
  anel.visible = !!pos && uidSelecionado !== 0;
  if (pos) {
    anel.position.set(pos.x, pos.y + 0.08, pos.z);
    anel.scale.setScalar(1 + Math.sin(agora / 250) * 0.08);
  }
  cena.renderizar();
  cena.ajustarResolucao(fpsSuave, agora);
  if (mostrarFps && agora - ultimoFpsUi > 500) {
    hud.atualizarFps(fpsSuave, cena.pixelRatio);
    ultimoFpsUi = agora;
  }
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);

iniciarPwa((atualizar) => hud.mostrarAviso('Nova versão disponível, toque para atualizar', 0, atualizar));

// Mundo inicial.
const s = sementeAleatoria();
criarMundo({ nome: `Ilha ${s}`, semente: s, tipoTerreno: 'ilha', abundancia: 0.5, populacao: 300 });

// Ganchos de teste automatizado (só com ?debug na URL).
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, {
    genesisDebug: {
      /** Seleciona a pessoa do espaço i e aproxima a câmera dela. */
      focar(i: number, dist = 25) {
        const p = pessoas.posicaoDe(i);
        if (!p) return false;
        camera.posicionar(p.x, p.z, dist);
        selecionado = i;
        uidSelecionado = pessoas.uids[i];
        painel.abrir(uidSelecionado);
        enviar({ tipo: 'detalhes', uid: uidSelecionado });
        return true;
      },
      velocidade: (v: number) => enviar({ tipo: 'velocidade', valor: v }),
      /** Aproxima a câmera da n-ésima construção do tipo dado. */
      verConstrucao(tipo: number, n = 0, dist = 30) {
        let k = 0;
        for (let o = 0; o < ultimasConstrucoes.length; o += 6) {
          if (ultimasConstrucoes[o] !== tipo) continue;
          if (k++ === n) {
            camera.posicionar(ultimasConstrucoes[o + 1], ultimasConstrucoes[o + 2], dist);
            return true;
          }
        }
        return false;
      },
      tempo: () => tempoMundo,
    },
  });
}
