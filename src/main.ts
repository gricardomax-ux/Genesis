/**
 * Ponto de entrada: cria a cena 3D, o worker da simulação e a interface.
 * Fluxo: interface pede um mundo → worker gera terreno e cenário → cena monta as malhas.
 */
import './ui/estilo.css';
import * as THREE from 'three';
import type { MsgDaSim, MsgParaSim } from './shared/protocolo';
import type { ConfigMundo, DadosTerreno } from './shared/tipos';
import { alturaEm } from './shared/terreno-util';
import { Cena } from './render/cena';
import { criarMeshTerreno } from './render/terreno-mesh';
import { criarMeshCenario } from './render/cenario-mesh';
import { CameraControle } from './render/camera-controle';
import { Hud, sementeAleatoria } from './ui/hud';
import { iniciarPwa } from './pwa';

const canvas = document.getElementById('tela') as HTMLCanvasElement;
const cena = new Cena(canvas);
const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
const enviar = (msg: MsgParaSim) => worker.postMessage(msg);

let terreno: DadosTerreno | null = null;
let grupoMundo: THREE.Group | null = null;
let mostrarFps = false;

const camera = new CameraControle(cena.camera, canvas, {
  limite: 800,
  altura: (x, z) => (terreno ? alturaEm(terreno, x, z) : 0),
  aoTocar: () => hud.fecharPaineis(),
});

const hud = new Hud({
  mudarVelocidade: (v) => enviar({ tipo: 'velocidade', valor: v }),
  gerarMundo: (config) => criarMundo(config),
  alternarFps: (ligado) => (mostrarFps = ligado),
});

function criarMundo(config: ConfigMundo): void {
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
  if (msg.tipo === 'mundoPronto') {
    if (grupoMundo) {
      cena.cena.remove(grupoMundo);
      descartar(grupoMundo);
    }
    terreno = msg.terreno;
    grupoMundo = new THREE.Group();
    grupoMundo.add(criarMeshTerreno(msg.terreno), criarMeshCenario(msg.terreno, msg.cenario));
    cena.cena.add(grupoMundo);
    camera.posicionar(0, 0, 850);
    hud.definirNome(msg.config.nome);
    hud.mostrarCarregando(false);
  } else if (msg.tipo === 'quadro') {
    hud.atualizarTempo(msg.tempo);
  } else if (msg.tipo === 'erro') {
    hud.mostrarCarregando(false);
    hud.mostrarAviso(`Erro na simulação: ${msg.mensagem}`, 6000);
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
  camera.atualizar(dt);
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
criarMundo({ nome: `Ilha ${s}`, semente: s, tipoTerreno: 'ilha', abundancia: 0.5 });
