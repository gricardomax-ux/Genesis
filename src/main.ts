import { CartaoObra } from './ui/cartao-obra';
import type { Plano } from './shared/plano';
/**
 * Ponto de entrada: cria a cena 3D, o worker da simulação e a interface.
 * Fluxo: interface pede um mundo → worker gera terreno, cenário e pessoas → a cena monta as malhas
 * → a cada ~33 ms o worker manda posições, que a tela interpola e desenha.
 */
import './ui/estilo.css';
import * as THREE from 'three';
import type {
  AldeiaVista,
  AlvoIdeia,
  DetalhesPessoa,
  MsgDaSim,
  MsgParaSim,
  TrechoVisto,
  ViaVista,
} from './shared/protocolo';
import { BuscaIdeias } from './ideias/busca';
import { BERCO, Bioma, type ConfigMundo, type DadosCenario, type DadosTerreno } from './shared/tipos';
import { LEVANDO } from './shared/anim';
import { acimaDaAgua, alturaEm, indiceMaisProximo } from './shared/terreno-util';
import { dataDoTempo } from './shared/calendario';
import { CAMPOS_QUADRO, MAX_PESSOAS } from './sim/constantes';
import { CAMPOS_CONSTRUCAO, CAMPOS_MONTE, RAIO_CONSTRUCAO, TipoConstrucao } from './sim/mundo/construcoes';
import { Cena } from './render/cena';
import { criarMeshTerreno } from './render/terreno-mesh';
import { CenarioMesh } from './render/cenario-mesh';
import { CameraControle } from './render/camera-controle';
import { PessoasMesh } from './render/pessoas-mesh';
import { AnimaisMesh } from './render/animais-mesh';
import { ConstrucoesMesh } from './render/construcoes-mesh';
import { HORA } from './render/lugares-geo';
import { PatiosMesh } from './render/patios-mesh';
import { TrafegoMesh } from './render/trafego-mesh';
import { EstradasMesh } from './render/estradas-mesh';
import { type ChaoDaCidade, RuasMesh } from './render/ruas-mesh';
import type { RuasNaCena } from './shared/tracado';
import { noGlobo, referencia } from './terra/esfera';
import { Ceu } from './render/ceu';
import { AMBIENTE, definirTrilhas } from './render/texturas';
import { Hud } from './ui/hud';
import { MenuInicial, sementeAleatoria } from './ui/menu-inicial';
import { aoMudarPreferencias, preferencias, vibrar } from './ui/config';
import { AvisoDeitar, deitarTela } from './ui/tela-deitada';
import {
  apagarMundo,
  deArquivo,
  gravarMundo,
  lerMundo,
  listarMundos,
  paraArquivo,
  type ResumoMundo,
} from './shared/saves';
import { PainelPessoa } from './ui/painel-pessoa';
import { TelaCorpo } from './ui/corpo';
import type { Dito } from './ia/conversa';
import { FeedEventos } from './ui/eventos';
import { manterTelaAcesa } from './ui/tela-acesa';
import { RotulosAldeias } from './ui/rotulos';
import { PainelDiario } from './ui/diario';
import { COR_AMIZADE, COR_FAMILIA, COR_INIMIZADE, PainelCamadas } from './ui/camadas';
import { gravarMarcados, lerMarcados, Marcados } from './ui/marcados';
import { htmlMarcados, PainelLista } from './ui/listas';
import { PainelEstatisticas } from './ui/estatisticas';
import { MenuIdeias } from './ui/lupa';
import { Reacoes } from './render/reacoes';
import { Fumaca } from './render/fumaca';
import { EfeitosPoderes } from './render/poderes';
import { CartaoLeitura, PainelPoderes } from './ui/poderes';
import type { Poder, TipoClima } from './shared/poderes';
import { Som, type Arredores } from './som/som';
import { iniciarPwa } from './pwa';
import type { Planeta } from './terra/planeta';
import { LARGURA, paraMapa as globoParaMapa } from './terra/dados';

/** Raio do globo, em metros do jogo. */
const RAIO = LARGURA / (2 * Math.PI);

const canvas = document.getElementById('tela') as HTMLCanvasElement;
const cena = new Cena(canvas);
const ceu = new Ceu(cena);
const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
const enviar = (msg: MsgParaSim) => worker.postMessage(msg);

let terreno: DadosTerreno | null = null;
let grupoMundo: THREE.Group | null = null;
let cenario: CenarioMesh | null = null;
/** Há um mundo aberto na tela (e não o menu inicial). */
let noMundo = false;
let tempoMundo = 0;
let ultimasConstrucoes: Float32Array = new Float32Array(0);
let ultimosMontes: Float32Array = new Float32Array(0);

/** O globo, baixado e montado uma vez só. */
let planeta: Planeta | null = null;
/** O mundo aberto é na Terra (e não num mapa antigo). */
let naTerra = false;

// Tudo o que é desenhado usa x, y e z da cena. Nos mapas antigos eles são os do próprio mapa; na
// Terra, a cena é montada em volta de um ponto do globo, e `paraMapa` e `paraCena` fazem a troca.
const altura = (x: number, z: number) =>
  naTerra ? planeta!.ancora.altura(x, z) : terreno ? alturaEm(terreno, x, z) : 0;
const pisada = (x: number, z: number) =>
  naTerra ? planeta!.ancora.pisada(x, z) : Math.max(altura(x, z), -0.6);
/** O chão ou, onde há água, a superfície dela. */
const superficie = (x: number, z: number) =>
  naTerra
    ? planeta!.ancora.altura(x, z)
    : terreno
      ? Math.max(altura(x, z), altura(x, z) - acimaDaAgua(terreno, x, z))
      : 0;
/** Há água neste lugar da cena? */
const molhado = (x: number, z: number): boolean => {
  if (!naTerra) return !!terreno && acimaDaAgua(terreno, x, z) < 0;
  const [mx, mz] = planeta!.ancora.noMapa(x, superficie(x, z), z);
  return planeta!.terra.costa(mx, mz) <= 0 || planeta!.terra.rio(mx, mz) > 0;
};
const paraMapa = (p: THREE.Vector3): THREE.Vector3 => {
  if (naTerra) [p.x, p.z] = planeta!.ancora.noMapa(p.x, p.y, p.z);
  return p;
};
const paraCena = (x: number, z: number): THREE.Vector3 =>
  naTerra ? planeta!.ancora.naCena(x, z) : new THREE.Vector3(x, altura(x, z), z);
/** Últimos quadros da simulação, com x e z do mapa. */
let ultimasPosicoes: Float32Array = new Float32Array(0);
let penultimasPosicoes: Float32Array = new Float32Array(0);
/** Povos que vivem longe, em resumo: [x, z, quanta gente]. */
let ultimosDeLonge: Float32Array = new Float32Array(0);
let ultimosAnimais: Float32Array = new Float32Array(0);
let ultimasAldeias: AldeiaVista[] = [];
/** Onde uma pessoa está no mapa, mesmo longe da câmera. */
function ondeNoMapa(i: number): { x: number; z: number } | null {
  if (!naTerra) return pessoas.posicaoDe(i);
  const o = i * CAMPOS_QUADRO;
  if (i < 0 || !(ultimasPosicoes[o + 3] >= 0)) return null;
  return { x: ultimasPosicoes[o], z: ultimasPosicoes[o + 1] };
}

const pessoas = new PessoasMesh(MAX_PESSOAS, pisada, superficie);
/** O povo e o que é dele: some quando a câmera sobe para o espaço. */
const gente = new THREE.Group();
cena.cena.add(gente);
gente.add(pessoas.grupo);
const animais = new AnimaisMesh(pisada);
gente.add(animais.grupo);
/** O chão das cidades é montado no lugar delas no globo (ou no mapa antigo) e levado para a cena. */
const chaoDaCidade: ChaoDaCidade = {
  eixos(x, z) {
    if (!naTerra)
      return {
        ponto: (px, pz, sobe) => new THREE.Vector3(px, altura(px, pz) + sobe, pz),
        cena: () => new THREE.Matrix4(),
      };
    const lugar = referencia(x, z, 0, new THREE.Matrix4());
    const volta = lugar.clone().invert();
    const { terra, ancora } = planeta!;
    return {
      ponto: (px, pz, sobe) =>
        noGlobo(px, pz, terra.altura(px, pz) + sobe, new THREE.Vector3()).applyMatrix4(volta),
      cena: () => new THREE.Matrix4().multiplyMatrices(ancora.daqui, lugar),
    };
  },
  noMapa: (x, z) => (naTerra ? planeta!.ancora.noMapa(x, altura(x, z), z) : [x, z]),
  agua: (x, z) =>
    naTerra
      ? planeta!.terra.costa(x, z) <= 0 || planeta!.terra.rio(x, z) > 0
      : !!terreno && acimaDaAgua(terreno, x, z) < 0,
};
const ruas = new RuasMesh(chaoDaCidade);
const construcoes = new ConstrucoesMesh((x, z) => altura(x, z) + ruas.sobeEm(x, z), superficie, molhado);
const estradas = new EstradasMesh(altura, superficie, molhado);
construcoes.naEstrada = (x, z) => estradas.passaEm(x, z);
pessoas.pisoEm = (x, z) => {
  const sobe = ruas.sobeEm(x, z);
  return Math.max(construcoes.pisoEm(x, z), estradas.pisoEm(x, z), sobe ? altura(x, z) + sobe : -Infinity);
};
const trafego = new TrafegoMesh([estradas.caminhos, ruas.caminhos]);
const patios = new PatiosMesh(altura);
/** Muda quando alguém corta ou aterra o chão. */
let versaoDoChao = 0;
gente.add(construcoes.grupo, patios.grupo, estradas.grupo, ruas.grupo, trafego.grupo);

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
gente.add(anel);
let selecionado = -1; // espaço (índice) da pessoa selecionada
let uidSelecionado = 0;

// Pessoas marcadas com estrela: salvas por mundo, mandadas ao worker (só elas notificam).
const marcados = new Marcados((uids) => {
  enviar({ tipo: 'marcados', uids });
  painelMarcados.atualizar(htmlMarcados(marcados.lista()));
});
const painelMarcados = new PainelLista('★ Marcados', (uid) => selecionarUid(uid, true));
const painelStats = new PainelEstatisticas(
  (oque) => enviar({ tipo: oque }),
  (texto) => enviar({ tipo: 'buscarPessoas', texto }),
  (uid) => selecionarUid(uid, true),
  (x, z) => camera.posicionar(x, z, 95),
);
const painelDiario = new PainelDiario(
  (tipos, busca, soMarcados, limite) => enviar({ tipo: 'diario', tipos, busca, soMarcados, limite }),
  (uid) => selecionarUid(uid, true),
);
const painelCamadas = new PainelCamadas(
  (modo, crenca) => {
    enviar({ tipo: 'camada', modo, crenca });
    if (modo === 'nenhuma') pessoas.definirCamada(null);
  },
  (ligado) => {
    if (!ligado) pessoas.definirRelacoes(0, []);
  },
);

/** Linhas de relação da pessoa selecionada: família, amizade e inimizade. */
function linhasDeRelacao(d: DetalhesPessoa): { uid: number; cor: number }[] {
  const out: { uid: number; cor: number }[] = [];
  for (const r of d.relacoes) {
    if (!r.vivo) continue;
    if (r.papel) out.push({ uid: r.uid, cor: COR_FAMILIA });
    else if (r.afeto > 0.25) out.push({ uid: r.uid, cor: COR_AMIZADE });
    else if (r.afeto < -0.15) out.push({ uid: r.uid, cor: COR_INIMIZADE });
  }
  return out;
}

// Estrelas douradas sobre a cabeça dos marcados (sempre do mesmo tamanho na tela).
const texturaEstrela = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(32, 32);
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? 28 : 12;
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = '#ffd34d';
  g.strokeStyle = '#6b4a10';
  g.lineWidth = 4;
  g.fill();
  g.stroke();
  return new THREE.CanvasTexture(c);
})();
const materialEstrela = new THREE.SpriteMaterial({
  map: texturaEstrela,
  sizeAttenuation: false,
  depthTest: false,
  fog: false,
});
const estrelas: THREE.Sprite[] = [];
const grupoEstrelas = new THREE.Group();
grupoEstrelas.renderOrder = 3;
gente.add(grupoEstrelas);

function atualizarEstrelas(): void {
  const uids = marcados.uids();
  let n = 0;
  for (const uid of uids) {
    const i = Array.prototype.indexOf.call(pessoas.uids, uid) as number;
    const pos = i >= 0 ? pessoas.posicaoDe(i) : null;
    if (!pos) continue;
    let s = estrelas[n];
    if (!s) {
      s = new THREE.Sprite(materialEstrela);
      s.scale.set(0.035, 0.035, 1);
      s.renderOrder = 3;
      estrelas.push(s);
      grupoEstrelas.add(s);
    }
    s.visible = true;
    s.position.set(pos.x, pos.y + 2.6, pos.z);
    n++;
  }
  for (let k = n; k < estrelas.length; k++) estrelas[k].visible = false;
}

// Reações às ideias plantadas (ícones e balões sobre as cabeças).
const reacoes = new Reacoes();
gente.add(reacoes.grupo);
const fumaca = new Fumaca();
gente.add(fumaca.pontos);
const efeitosPoderes = new EfeitosPoderes(altura, (x, z) =>
  naTerra ? altura(x, z) - pisada(x, z) < 0.05 : !!terreno && acimaDaAgua(terreno, x, z) > 0.1,
);
cena.cena.add(efeitosPoderes.grupo);
let clima: TipoClima = 'limpo';
let neve = false;
let velocidadeAtual = 1;
const som = new Som();
let ultimoDetalhe: DetalhesPessoa | null = null;

const lupa = new MenuIdeias({
  pedirNomes: () => enviar({ tipo: 'listaNomes' }),
  contexto: () => {
    const pos = uidSelecionado ? ondeNoMapa(selecionado) : null;
    const d = ultimoDetalhe && ultimoDetalhe.uid === uidSelecionado ? ultimoDetalhe : null;
    return {
      pessoa: pos && d ? { uid: d.uid, nome: d.nome, bando: d.bando, x: pos.x, z: pos.z } : null,
      centro: camera.centro(),
    };
  },
  plantar: (ideia, alvo, descricao) => {
    vibrar([30, 40, 60]);
    plantioPendente = descricao;
    enviar({ tipo: 'plantarIdeia', ideia, alvo });
  },
  falar: (frase, alvo, descricao) => void falar(frase, alvo, descricao),
});
let plantioPendente = '';
const resumir = (t: string) => (t.length > 70 ? `${t.slice(0, 68).trimEnd()}…` : t).split(':')[0];
/** Muda ao sair de um mundo: uma resposta da IA que chegar depois é descartada. */
let visita = 0;

/** Frase livre: a IA julga e a simulação aplica o que ela decidiu. O jogo continua enquanto isso. */
async function falar(frase: string, alvo: AlvoIdeia, descricao: string): Promise<void> {
  const d = ultimoDetalhe;
  const naVisita = visita;
  vibrar([30, 40, 60]);
  lupa.aguardar(true);
  hud.mostrarAviso(
    alvo.tipo === 'pessoa' ? `${descricao} está ouvindo a sua voz…` : 'Estão ouvindo a sua voz…',
    0,
  );
  try {
    if (alvo.tipo === 'pessoa' && d?.uid !== alvo.uid)
      throw new Error('Toque de novo na pessoa e tente outra vez.');
    const ia = await import('./ia/cliente');
    const j = await ia.julgar(
      frase,
      alvo.tipo === 'pessoa'
        ? { pessoa: d! }
        : { quem: alvo.tipo === 'grupo' ? descricao : 'As pessoas que estavam por perto' },
      (nome) => lupa.acharNome(nome, alvo.tipo === 'pessoa' ? d!.relacoes : []),
    );
    if (visita !== naVisita) return;
    plantioPendente = descricao;
    enviar({ tipo: 'plantarFrase', alvo, ...j });
    lupa.fraseJulgada(frase);
  } catch (e) {
    // Falha ao baixar o próprio módulo (sem internet) cai aqui com uma mensagem em inglês.
    const m = e instanceof TypeError || !(e instanceof Error) ? 'Erro: sem conexão com a IA.' : e.message;
    if (visita === naVisita) hud.mostrarAviso(m, 5000);
  } finally {
    lupa.aguardar(false);
  }
}

// Com a aba "Espalhando" aberta, atualiza o resumo a cada 2 s.
setInterval(() => {
  if (lupa.aberto) enviar({ tipo: 'listaNomes' });
}, 2000);

const painel = new PainelPessoa({
  seguir: (ligado) => {
    camera.seguir = ligado
      ? () => {
          const p = pessoas.posicaoDe(selecionado);
          return p ? paraMapa(p) : (ondeNoMapa(selecionado) as THREE.Vector3 | null);
        }
      : null;
  },
  fechar: () => desselecionar(),
  selecionar: (uid) => selecionarUid(uid, false),
  marcar: (uid, nome) => {
    const ligado = marcados.alternar(uid, nome);
    hud.mostrarAviso(ligado ? `★ ${nome} marcado. Você vai saber o que acontecer.` : `${nome} desmarcado.`);
    return ligado;
  },
  estaMarcado: (uid) => marcados.tem(uid),
  encarnar: (uid) => entrarNoCorpo(uid),
  nascer: (mae) => enviar({ tipo: 'nascer', mae }),
  plantarIdeia: () => {
    hud.fecharPaineis();
    lupa.abrir(true);
  },
  editarMente: (uid, tracos, crencas) => {
    enviar({ tipo: 'editarMente', uid, tracos, crencas });
    vibrar(8);
  },
});
const AVISO_CLIMA: Record<string, string> = {
  chuva: 'Vai chover.',
  tempestade: 'Uma tempestade está chegando.',
  seca: 'Começou uma seca. O povo vai perceber aos poucos.',
  limpar: 'O céu está abrindo.',
};
const painelPoderes = new PainelPoderes((p) => {
  vibrar([30, 40, 60]);
  hud.mostrarAviso(AVISO_CLIMA[p.id] ?? p.nome);
  const c = camera.centro();
  enviar({ tipo: 'poder', poder: p.id, x: c.x, z: c.z });
});
const cartaoLeitura = new CartaoLeitura((uid) => selecionarUid(uid, true));
const cartaoObra = new CartaoObra((uid) => selecionarUid(uid, true));
// A obra anda enquanto o cartão está aberto.
setInterval(() => {
  if (cartaoObra.lugar >= 0) enviar({ tipo: 'construcao', lugar: cartaoObra.lugar });
}, 1000);
const feed = new FeedEventos((uid) => selecionarUid(uid, true));
const rotulos = new RotulosAldeias(altura);
document
  .getElementById('ui')!
  .append(
    rotulos.el,
    feed.el,
    painelCamadas.chip,
    painel.el,
    painelMarcados.el,
    painelStats.el,
    painelDiario.el,
    painelCamadas.el,
    lupa.el,
    painelPoderes.el,
    painelPoderes.mira,
    cartaoLeitura.el,
    cartaoObra.el,
  );

// ---------- Num corpo ----------

/** Pessoa em cujo corpo o jogador está (ou acabou de morrer), ou 0. */
let noCorpo = 0;
let indiceCorpo = -1;
/** Último empurrão mandado à simulação. */
let empurrao = { x: 0, z: 0, correr: false, quando: 0 };
const telaCorpo = new TelaCorpo({
  agir: (acao) => {
    vibrar(8);
    enviar({ tipo: 'agir', acao });
  },
  mirar: (uid) => enviar({ tipo: 'mirar', uid }),
  dizer: (uid, frase) => void dizer(uid, frase),
  calar: () => {
    if (ouvinte) enviar({ tipo: 'conversa', uid: ouvinte, fim: true });
    ouvinte = 0;
  },
  voltar: () => voltarAoCeu(),
  continuar: (uid) => entrarNoCorpo(uid),
  nascer: (povo) => enviar({ tipo: 'nascer', povo }),
});
document.getElementById('ui')!.append(telaCorpo.el);

/** Com quem o jogador conversa com as próprias palavras (uid), ou 0, e o que já se disse. */
let ouvinte = 0;
let ditos: Dito[] = [];
/** Espera a simulação contar como está quem ouve. */
let aoSaberQuemOuve: ((m: Extract<MsgDaSim, { tipo: 'conversa' }>) => void) | null = null;

/** O jogador diz algo a quem está na frente dele; a IA responde pela pessoa. */
async function dizer(uid: number, frase: string): Promise<void> {
  try {
    const contexto = await new Promise<Extract<MsgDaSim, { tipo: 'conversa' }>>((ok, falhou) => {
      aoSaberQuemOuve = ok;
      setTimeout(() => falhou(new Error('A pessoa não está mais ouvindo.')), 3000);
      enviar({ tipo: 'conversa', uid });
    });
    const ia = await import('./ia/cliente');
    const r = await ia.conversar(frase, contexto.ouvinte, contexto.fala, ditos);
    if (uid !== ouvinte) return;
    ditos.push({ eu: true, texto: frase }, { eu: false, texto: r.fala });
    telaCorpo.responder(uid, r.fala);
    enviar({ tipo: 'respondeu', uid, resposta: r });
  } catch (e) {
    const m = e instanceof TypeError || !(e instanceof Error) ? 'Erro: sem conexão com a IA.' : e.message;
    telaCorpo.responder(uid, m, true);
  }
}

function entrarNoCorpo(uid: number): void {
  const i = Array.prototype.indexOf.call(pessoas.uids, uid) as number;
  const onde = ondeNoMapa(i);
  if (!onde) return hud.mostrarAviso('Essa pessoa já morreu.');
  painelPoderes.guardar();
  hud.fecharPaineis();
  cartaoLeitura.fechar();
  cartaoObra.fechar();
  desselecionar();
  velocidadeAtual = 1;
  hud.marcarVelocidade(1);
  enviar({ tipo: 'velocidade', valor: 1 });
  enviar({ tipo: 'encarnar', uid });
  noCorpo = uid;
  indiceCorpo = i;
  empurrao = { x: 0, z: 0, correr: false, quando: 0 };
  // De muito longe, a câmera já começa perto: a descida é só o fim do caminho.
  const c = camera.centro();
  camera.posicionar(onde.x, onde.z, Math.min(40, c.dist));
  camera.acompanhar(1.5 * pessoas.tamanhoDe(i), ultimasPosicoes[i * CAMPOS_QUADRO + 2]);
  camera.seguir = () => {
    const p = pessoas.posicaoDe(indiceCorpo);
    return p ? paraMapa(p) : (ondeNoMapa(indiceCorpo) as THREE.Vector3 | null);
  };
  telaCorpo.abrir();
  raizUi.classList.add('num-corpo');
  vibrar([20, 40, 60]);
}

/** Tira o jogador do corpo, na tela. */
function sairDoCorpo(): void {
  noCorpo = 0;
  ouvinte = 0;
  camera.largarPessoa();
  telaCorpo.fechar();
  raizUi.classList.remove('num-corpo');
}

function voltarAoCeu(): void {
  const uid = noCorpo;
  enviar({ tipo: 'desencarnar' });
  sairDoCorpo();
  // Continua olhando para a pessoa, para ver o que ela achou daquilo.
  if ((Array.prototype.indexOf.call(pessoas.uids, uid) as number) >= 0) selecionarUid(uid, false);
}

let olhouTroncos = 0;
/** Árvores que podem ficar entre a câmera e a pessoa, em metros a partir dela. */
function troncosEmVolta(): number[] {
  const { x, z } = camera.centro();
  const out: number[] = [];
  const arvores = naTerra ? planeta!.arvoresPerto(x, z, 15) : efeitosPoderes.arvores;
  const encolhe = naTerra ? Math.cos(z / RAIO) : 1;
  for (let k = 0; k < arvores.length; k += 4) {
    const [ex, ez] = [(arvores[k] - x) * encolhe, arvores[k + 1] - z];
    if (Math.abs(ex) < 15 && Math.abs(ez) < 15) out.push(ex, ez);
  }
  return out;
}

/** Leva o empurrão do jogador até a pessoa, a partir de como a câmera está virada. */
function mandarNoCorpo(agora: number, dt: number): void {
  const e = telaCorpo.empurrao();
  if (agora - olhouTroncos > 120) {
    olhouTroncos = agora;
    camera.troncos = troncosEmVolta();
  }
  // Andando para o lado, a câmera vai virando junto.
  if (e.x) camera.virar(-e.x * 0.9 * dt);
  const [sen, cos] = [Math.sin(camera.lado), Math.cos(camera.lado)];
  const x = e.x * cos - e.y * sen;
  const z = -e.x * sen - e.y * cos;
  const mudou = Math.hypot(x - empurrao.x, z - empurrao.z);
  const parou = !x && !z && mudou > 0;
  if (!parou && e.correr === empurrao.correr && (mudou < 0.03 || agora - empurrao.quando < 50)) return;
  empurrao = { x, z, correr: e.correr, quando: agora };
  enviar({ tipo: 'andar', x, z, correr: e.correr });
}

const cameraPlana = new CameraControle(cena.camera, canvas, {
  limite: 800,
  altura,
  aoTocar: (x, y) => tocar(x, y),
});
let camera = cameraPlana;

const hud = new Hud({
  mudarVelocidade: (v) => {
    velocidadeAtual = v;
    enviar({ tipo: 'velocidade', valor: v });
  },
  pularAnos: (anos) => enviar({ tipo: 'pularAnos', anos }),
  pararPulo: () => enviar({ tipo: 'pararPulo' }),
  salvar: () => salvar((ok) => ok && hud.mostrarAviso('Mundo salvo.')),
  sair: () => sair(),
  abrirMarcados: () => painelMarcados.abrir(htmlMarcados(marcados.lista())),
  abrirIdeias: () => lupa.abrir(),
  abrirPoderes: () => {
    desselecionar();
    painelPoderes.abrir(naTerra);
  },
  abrirEstatisticas: () => painelStats.abrir(),
  abrirDiario: () => painelDiario.abrir(),
  abrirCamadas: () => painelCamadas.abrir(),
});

// Com as estatísticas abertas, atualiza a cada 2 s.
setInterval(() => {
  painelStats.pedirDados();
  painelDiario.pedirDados();
}, 2000);

/** Ponto do terreno embaixo de um toque na tela. */
function pontoNoChao(x: number, y: number): THREE.Vector3 | null {
  const dir = new THREE.Vector3((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2, 0.5)
    .unproject(cena.camera)
    .sub(cena.camera.position)
    .normalize();
  const p = cena.camera.position.clone();
  // Anda pelo raio com passos proporcionais à altura sobre o chão.
  for (let k = 0; k < 400; k++) {
    const sobra = p.y - Math.max(0, altura(p.x, p.z));
    if (sobra < 0.15) return Math.max(Math.abs(p.x), Math.abs(p.z)) < 800 ? p : null;
    p.addScaledVector(dir, Math.max(0.1, sobra * 0.5));
    if (p.distanceTo(cena.camera.position) > 4000) return null;
  }
  return p;
}

/** Toque rápido no mapa: seleciona a pessoa mais próxima ou fecha o painel. */
function tocar(x: number, y: number): void {
  if (noCorpo) {
    const i = pessoas.escolher(x, y, cena.camera, canvas.clientWidth, canvas.clientHeight);
    if (i >= 0 && pessoas.uids[i] !== noCorpo) telaCorpo.tocarPessoa(pessoas.uids[i]);
    return;
  }
  if (hud.fecharPaineis() && painelPoderes.naMao) return;
  if (painelPoderes.naMao) {
    // Com um poder na mão, o toque é o lugar onde ele cai.
    const naTela = naTerra ? planeta!.pontoEm(x, y) : null;
    const c = naTerra ? naTela && { x: naTela[0], z: naTela[1] } : pontoNoChao(x, y);
    if (!c) return;
    vibrar(painelPoderes.naMao.id === 'raio' ? [80, 40, 120] : [30, 40, 60]);
    enviar({ tipo: 'poder', poder: painelPoderes.naMao.id, x: c.x, z: c.z });
    return;
  }
  if (!gente.visible) return;
  const i = pessoas.escolher(x, y, cena.camera, canvas.clientWidth, canvas.clientHeight);
  cartaoObra.fechar();
  if (i < 0) {
    desselecionar();
    const k = construcoes.tocada(
      (x / canvas.clientWidth) * 2 - 1,
      1 - (y / canvas.clientHeight) * 2,
      cena.camera,
    );
    if (k < 0) return;
    cartaoLeitura.fechar();
    cartaoObra.lugar = k;
    enviar({ tipo: 'construcao', lugar: k });
    return;
  }
  selecionado = i;
  uidSelecionado = pessoas.uids[i];
  painel.abrir(uidSelecionado);
  enviar({ tipo: 'detalhes', uid: uidSelecionado });
}

/** Alguém que não está na tela e o jogador quer ver (0 = ninguém). */
let procurado = 0;

/** Seleciona uma pessoa pelo uid (ex.: tocando numa relação ou num acontecimento). */
function selecionarUid(uid: number, irAte: boolean): void {
  const i = Array.prototype.indexOf.call(pessoas.uids, uid) as number;
  procurado = i < 0 ? uid : 0;
  if (i < 0) {
    // Morreu, ou vive longe: a simulação sabe.
    enviar({ tipo: 'detalhes', uid });
    return;
  }
  selecionado = i;
  uidSelecionado = uid;
  cartaoObra.fechar();
  painel.abrir(uid);
  enviar({ tipo: 'detalhes', uid });
  const p = ondeNoMapa(i);
  if (p && irAte) camera.posicionar(p.x, p.z, 40);
}

function desselecionar(): void {
  pessoas.definirRelacoes(0, []);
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

// ---------- Menu inicial, salvar e sair ----------

const raizUi = document.getElementById('ui')!;
const avisoDeitar = new AvisoDeitar();
const menu = new MenuInicial({
  criar: (config) => void escolherBerco(config),
  abrir: (m) => void abrirMundo(m),
  listar: listarMundos,
  apagar: async (id) => {
    await apagarMundo(id);
    gravarMarcados(id, []);
  },
  exportar: async (id) => {
    const m = await lerMundo(id);
    const texto = paraArquivo({ ...m, marcados: lerMarcados(id) });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    const nome = m.resumo.config.nome.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'mundo';
    link.download = `genesis-${nome}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  },
  importar: async (arquivo) => {
    const m = deArquivo(await arquivo.text());
    // Sempre entra como um mundo novo: nunca escreve por cima de um que já existe.
    const id = crypto.randomUUID();
    await gravarMundo({ ...m.resumo, id, salvoEm: Date.now() }, m.foto);
    gravarMarcados(id, m.marcados);
    return m.resumo.config.nome;
  },
});
raizUi.append(menu.el, avisoDeitar.el);
raizUi.classList.add('sem-mundo');
history.replaceState(null, '');

let baixandoTerra: Promise<Planeta | null> | null = null;
/** O globo pronto para usar, com o mapa já entregue à simulação. Null se não deu para baixar. */
function prepararTerra(): Promise<Planeta | null> {
  return (baixandoTerra ??= (async () => {
    hud.mostrarCarregando(true, 'Baixando a Terra…');
    try {
      const m = await import('./terra/planeta');
      planeta = await m.Planeta.abrir(cena, ceu, (f) =>
        hud.mostrarCarregando(
          true,
          f < 1 ? `Baixando a Terra… ${Math.round(f * 100)}%` : 'Montando a Terra…',
        ),
      );
      planeta.aoMudarAncora = aoMudarAncora;
      enviar({ tipo: 'terra', dados: planeta.compacta });
      return planeta;
    } catch (e) {
      console.error(e);
      hud.mostrarAviso('Não consegui baixar a Terra. Veja a internet e tente de novo.', 5000);
      baixandoTerra = null;
      return null;
    } finally {
      hud.mostrarCarregando(false);
    }
  })());
}

/** A cena foi montada em volta de outro ponto do globo: leva tudo junto. */
function aoMudarAncora(movimento: THREE.Matrix4): void {
  if (!naTerra || !planeta) return;
  fumaca.mover(movimento);
  efeitosPoderes.mover(movimento);
  porRotulos();
  porLuzes();
  if (!planeta.noChao) return;
  pessoas.remedir(gentePerto(penultimasPosicoes), gentePerto(ultimasPosicoes));
  animais.receber(planeta.paraCenaPerto(ultimosAnimais, 5, 0));
  ruas.porNaCena();
  porConstrucoes();
  porEstradas();
}
let ultimasLuzes: Float32Array = new Float32Array(0);
function porLuzes(): void {
  if (naTerra) planeta?.acenderCidades(ultimasLuzes);
}
let ultimasVias: { rotas: ViaVista[]; trechos: TrechoVisto[] } = { rotas: [], trechos: [] };
function porEstradas(): void {
  if (naTerra && !gente.visible) return;
  const naCena = (pts: number[], h?: number[]) =>
    naTerra ? planeta!.caminhoNaCena(pts, h) : { pts: new Float32Array(pts) };
  estradas.receber(
    [
      ...ultimasVias.trechos.map((v) => ({ ...v, ...naCena(v.pts, v.h) })),
      ...ruas.pontes.map((r) => ({ trem: false, liso: r.lisa, ...naCena(r.pts) })),
    ],
    [
      ...ultimasVias.rotas.map((v) => ({
        trem: v.trem,
        gente: v.gente,
        fios: v.fios,
        anda: v.trem ? 0 : v.liso ? 2 : 1,
        ...naCena(v.pts, v.h),
      })),
      ...ruas.pontes.map((r) => ({ trem: false, gente: r.gente, anda: r.anda, ...naCena(r.pts) })),
    ],
  );
}
let ultimasCidades: RuasNaCena[] = [];
/** Ruas novas, ou as mesmas em cima de um chão que mudou. */
function porRuas(terraMudou: boolean): void {
  const antes = JSON.stringify(ruas.pontes);
  const areas = ruas.receber(ultimasCidades, terraMudou);
  if (naTerra) planeta!.calcar(areas, (x, z) => ruas.cobre(x, z));
  porArvoresDaCidade();
  if (JSON.stringify(ruas.pontes) !== antes) porEstradas();
}
function porArvoresDaCidade(): void {
  ruas.plantar(ultimasConstrucoes, CAMPOS_CONSTRUCAO, (o) => {
    const t = ultimasConstrucoes[o];
    return RAIO_CONSTRUCAO[t === TipoConstrucao.Obra ? ultimasConstrucoes[o + 6] : t] ?? 0;
  });
}
/** Construções só de mostra, para conferir o desenho das peças (ver genesisDebug.vitrine). */
let naVitrine: number[] = [];
/** Construções e montes de material, com os lugares da cena. */
function porConstrucoes(): void {
  if (!naTerra) {
    construcoes.receber(ultimasConstrucoes);
    construcoes.receberMontes(ultimosMontes);
  } else if (gente.visible) {
    construcoes.receber(planeta!.paraCenaPerto(ultimasConstrucoes, CAMPOS_CONSTRUCAO, 1));
    construcoes.receberMontes(planeta!.paraCenaPerto(ultimosMontes, CAMPOS_MONTE, 0));
    patios.receber(
      planeta!.paraCenaPerto(ultimasConstrucoes, CAMPOS_CONSTRUCAO, 1),
      CAMPOS_CONSTRUCAO,
      TipoConstrucao.Obra,
      versaoDoChao,
    );
  }
}
const gentePerto = (d: Float32Array) =>
  planeta!.paraCenaPerto(d, CAMPOS_QUADRO, 0, -1, planeta!.alcanceDaGente);

/** Nomes no mapa: de perto, as aldeias; do alto, quanta gente vive em cada canto da Terra. */
function porRotulos(): void {
  if (!naTerra) return rotulos.receber(ultimasAldeias);
  const lista = planeta!.noChao ? ultimasAldeias : povosDoAlto();
  rotulos.receber(
    lista.map((a) => {
      const p = paraCena(a.x, a.z);
      return { ...a, x: p.x, y: p.y, z: p.z };
    }),
  );
}

/** Junta quem vive a menos de 2,5 km num povo só. */
function povosDoAlto(): AldeiaVista[] {
  const povos: AldeiaVista[] = [];
  const d = ultimasPosicoes;
  const somar = (x: number, z: number, gente: number) => {
    const p = povos.find((q) => Math.abs(q.x - x) + Math.abs(q.z - z) < 2500);
    if (p) p.gente += gente;
    else
      povos.push({
        id: -1 - povos.length,
        nome: 'Povo',
        x,
        z,
        gente,
        cor: [1, 0.84, 0.48],
        emGuerra: false,
      });
  };
  for (let o = 0; o < d.length; o += CAMPOS_QUADRO) if (d[o + 3] >= 0) somar(d[o], d[o + 1], 1);
  const l = ultimosDeLonge;
  for (let o = 0; o < l.length; o += 3) somar(l[o], l[o + 1], l[o + 2]);
  return povos;
}

/** Diz à simulação para onde a câmera olha: frutas e trilhas só vêm dali. */
let ultimoOlhar = { x: 0, z: 0, dist: 0 };
setInterval(() => {
  if (!noMundo || !naTerra) return;
  const c = camera.centro();
  const andou = Math.abs(c.x - ultimoOlhar.x) + Math.abs(c.z - ultimoOlhar.z);
  if (andou < 15 && Math.abs(c.dist - ultimoOlhar.dist) < c.dist * 0.1) return;
  ultimoOlhar = c;
  enviar({ tipo: 'olhar', ...c });
}, 300);

/** Segundo passo de criar um mundo: tocar no globo onde o povo nasce. */
async function escolherBerco(config: ConfigMundo): Promise<void> {
  if (noMundo) return;
  void deitarTela();
  const p = await prepararTerra();
  if (!p || noMundo || p.visivel) return;
  cameraPlana.ativa = false;
  gente.visible = false;
  if (grupoMundo) grupoMundo.visible = false;
  cena.definirDeslocamento(0, 0);
  p.escolher(
    raizUi,
    (lat, lon) => criarMundo({ ...config, lugar: { lat, lon } }),
    () => {
      sairDaTerra();
      void menu.abrir('criar');
      if ((history.state as { mundo?: boolean } | null)?.mundo) history.back();
    },
  );
  menu.fechar();
  history.pushState({ mundo: true }, '');
}

/** Tira o globo da tela e volta às coisas dos mapas antigos. */
function sairDaTerra(): void {
  planeta?.esconder();
  naTerra = false;
  camera = cameraPlana;
  cameraPlana.ativa = true;
  gente.visible = true;
  rotulos.raio = 0;
  rotulos.longe = 1500;
}

async function abrirMundo(m: ResumoMundo): Promise<void> {
  if (m.config.tipoTerreno === 'terra' && !(await prepararTerra())) return;
  entrar(m.id, 'Abrindo o mundo…', { tipo: 'abrirMundo', id: m.id });
}

function criarMundo(config: ConfigMundo): void {
  const id = crypto.randomUUID();
  entrar(id, 'Criando o mundo…', { tipo: 'criarMundo', id, config });
}

/** Sai do menu para um mundo. Vem sempre de um toque, então já deita a tela. */
function entrar(id: string, texto: string, pedido: MsgParaSim): void {
  void deitarTela();
  som.iniciar();
  desselecionar();
  feed.limpar();
  marcados.carregar(id);
  hud.mostrarCarregando(true, texto);
  // Dá tempo da tela de carregamento aparecer antes do trabalho pesado.
  setTimeout(() => enviar(pedido), 50);
}

const esperandoSalvar: ((ok: boolean) => void)[] = [];

function salvar(depois: (ok: boolean) => void = () => undefined): void {
  if (!noMundo) return depois(true);
  esperandoSalvar.push(depois);
  enviar({ tipo: 'salvar' });
}

let saindo = false;
/** Salva e volta ao menu. Se não der para salvar, só sai se o jogador confirmar. */
function sair(): void {
  if (saindo || !noMundo) return;
  saindo = true;
  salvar((ok) => {
    saindo = false;
    if (ok) return irAoMenu();
    hud.mostrarAviso('Não consegui salvar. Toque aqui para sair mesmo assim.', 10000, irAoMenu);
  });
}

function irAoMenu(): void {
  noMundo = false;
  visita++;
  som.parar();
  enviar({ tipo: 'fecharMundo' });
  hud.fecharPaineis();
  desselecionar();
  sairDoCorpo();
  feed.limpar();
  painelPoderes.guardar();
  cartaoLeitura.fechar();
  cartaoObra.fechar();
  efeitosPoderes.limpar();
  if (naTerra) sairDaTerra();
  raizUi.classList.add('sem-mundo');
  avisoDeitar.definirNoMundo(false);
  void menu.abrir();
  if ((history.state as { mundo?: boolean } | null)?.mundo) history.back();
}

// Salva a cada 2 minutos e sempre que o jogo sai da frente; escondido, o mundo fica parado.
setInterval(() => {
  if (document.visibilityState === 'visible') salvar();
}, 120_000);
document.addEventListener('visibilitychange', () => {
  const escondido = document.visibilityState === 'hidden';
  if (escondido) {
    salvar();
    som.parar();
  } else if (noMundo) som.iniciar();
  enviar({ tipo: 'segundoPlano', valor: escondido });
});

// Botão voltar do celular: fecha o que estiver aberto; sem nada aberto, salva e volta ao menu.
window.addEventListener('popstate', () => {
  if (planeta?.escolha && !noMundo) {
    sairDaTerra();
    return void menu.abrir('criar');
  }
  if (!noMundo) return;
  if (noCorpo) {
    history.pushState({ mundo: true }, '');
    return voltarAoCeu();
  }
  const fechou = painelPoderes.guardar() || hud.fecharPaineis() || uidSelecionado !== 0;
  history.pushState({ mundo: true }, '');
  if (fechou) desselecionar();
  else sair();
});

aoMudarPreferencias((p) => {
  cena.definirNitidez({ baixa: 1, media: 1.5, alta: 2 }[p.qualidade]);
  pessoas.distPonto = { baixa: 150, media: 260, alta: 400 }[p.qualidade];
  avisoDeitar.atualizar();
  som.definirVolume(p.volume);
});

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

/** Monta um mapa antigo. */
function abrirMapa(novo: DadosTerreno, cen: DadosCenario): void {
  if (planeta?.visivel) sairDaTerra();
  terreno = novo;
  grupoMundo = new THREE.Group();
  const malhaTerreno = criarMeshTerreno(novo, cen);
  efeitosPoderes.arvores = cen.arvores;
  const c = (cenario = new CenarioMesh(novo, cen));
  construcoes.naRocha = (o, d) => c.naRocha(o, d);
  grupoMundo.add(malhaTerreno, c.grupo);
  cena.cena.add(grupoMundo);
  ceu.definirMateriais([malhaTerreno.userData.material as THREE.Material, ...c.materiais]);
  camera.posicionar(0, 0, 850);
}

/** Põe a câmera em cima do povo, na Terra. */
function entrarNaTerra([x, z]: [number, number], config: ConfigMundo, escolhendo: boolean): void {
  const p = planeta!;
  terreno = null;
  cenario = null;
  naTerra = true;
  p.fecharEscolha();
  p.mostrar();
  p.aoTocar = tocar;
  cameraPlana.ativa = false;
  camera = p.camera;
  construcoes.naRocha = (o, d) => p.detalhes.naRocha(o, d);
  rotulos.raio = RAIO;
  rotulos.longe = 1e6;
  ultimoOlhar = { x: 0, z: 0, dist: 0 };
  if (escolhendo) {
    p.voar(x, z, 210, 4.5);
    const lugar = config.lugar && globoParaMapa(config.lugar.lat, config.lugar.lon);
    if (lugar && Math.hypot(lugar.x - x, lugar.z - z) > 400)
      hud.mostrarAviso('O povo nasceu à beira da água doce mais perto dali.', 6000);
  } else {
    camera.posicionar(x, z, 210);
    camera.inclinar(0.75);
    p.preparar(40);
  }
}

function mostrarHora(tempo: number): void {
  const data = naTerra ? planeta!.dataLocal(tempo) : dataDoTempo(tempo);
  hud.atualizarTempo(data, clima, neve);
  telaCorpo.hora = `${data.hora}:${String(data.minuto).padStart(2, '0')}`;
}

worker.onmessage = (ev: MessageEvent<MsgDaSim>) => {
  const msg = ev.data;
  switch (msg.tipo) {
    case 'mundoPronto': {
      if (grupoMundo) {
        cena.cena.remove(grupoMundo);
        descartar(grupoMundo);
        grupoMundo = null;
      }
      ultimasAldeias = [];
      rotulos.receber([]);
      definirTrilhas(null);
      ultimasVias = { rotas: [], trechos: [] };
      ultimasCidades = [];
      ruas.receber([]);
      if (planeta) planeta.aberto = false;
      estradas.receber([], []);
      ultimasPosicoes = penultimasPosicoes = ultimosDeLonge = new Float32Array(0);
      const escolhendo = !!planeta?.escolha;
      if (msg.mapa) abrirMapa(msg.mapa.terreno, msg.mapa.cenario);
      else entrarNaTerra(msg.casa, msg.config, escolhendo);
      hud.definirNome(msg.config.nome);
      noMundo = true;
      menu.fechar();
      raizUi.classList.remove('sem-mundo');
      avisoDeitar.definirNoMundo(true);
      enviar({ tipo: 'velocidade', valor: 1 });
      hud.marcarVelocidade(1);
      velocidadeAtual = 1;
      hud.mostrarCarregando(false);
      if (!escolhendo) history.pushState({ mundo: true }, '');
      // Já aparece em "Carregar mundo" desde o começo.
      salvar();
      void navigator.storage?.persist?.();
      break;
    }
    case 'salvo':
      if (msg.erro) hud.mostrarAviso(`Não consegui salvar: ${msg.erro}`, 6000);
      else hud.marcarSalvo();
      esperandoSalvar.shift()?.(!msg.erro);
      break;
    case 'mundoFalhou':
      hud.mostrarCarregando(false);
      som.parar();
      hud.mostrarAviso(msg.mensagem, 6000);
      break;
    case 'quadro':
      tempoMundo = msg.tempo;
      penultimasPosicoes = ultimasPosicoes.length === msg.posicoes.length ? ultimasPosicoes : msg.posicoes;
      ultimasPosicoes = msg.posicoes;
      if (!naTerra) pessoas.receberQuadro(msg.posicoes, performance.now());
      else if (gente.visible) pessoas.receberQuadro(gentePerto(msg.posicoes), performance.now());
      clima = msg.clima;
      neve = msg.neve;
      mostrarHora(msg.tempo);
      if (msg.nuvens && naTerra) planeta!.nuvens.receber(msg.nuvens);
      for (const e of msg.efeitos ?? []) {
        const onde = paraCena(e.x, e.z);
        const c = cena.camera.position;
        const d = onde.distanceTo(c);
        if (d > 8000) continue;
        if (naTerra) efeitosPoderes.arvores = arvoresNaCena(e.x, e.z);
        efeitosPoderes.mostrar({ ...e, x: onde.x, z: onde.z }, performance.now(), cena.camera);
        if (e.tipo === 'raio') som.tocando?.trovao(d);
        else if (e.tipo !== 'incendio') som.tocando?.milagre(e.tipo);
      }
      if (msg.leituras?.length) cartaoObra.fechar();
      if (msg.leituras?.length) cartaoLeitura.mostrar(msg.leituras[msg.leituras.length - 1]);
      hud.atualizarPopulacao(msg.populacao);
      if (msg.frutos && cenario) cenario.atualizarFrutos(msg.frutos);
      if (msg.frutas) planeta?.detalhes.receber(msg.frutas);
      ultimosAnimais = msg.animais;
      if (!naTerra) animais.receber(msg.animais);
      else if (gente.visible) animais.receber(planeta!.paraCenaPerto(msg.animais, 5, 0));
      if (msg.construcoes) {
        if (msg.planos) construcoes.receberPlanos(msg.planos, !!msg.planosTodos);
        ultimasConstrucoes = naVitrine.length
          ? new Float32Array([...msg.construcoes, ...naVitrine])
          : msg.construcoes;
        ultimosMontes = msg.montes!;
        porConstrucoes();
        if (gente.visible) porArvoresDaCidade();
        if (naTerra) planeta!.mato.receberTocos(msg.tocos!);
        else cenario?.receberTocos(msg.tocos!);
      }
      if (msg.cidades) ultimasCidades = msg.cidades;
      if (msg.aterros && naTerra && planeta!.mexerNaTerra(msg.aterros, msg.faixas ?? [])) {
        versaoDoChao++;
        porRuas(true);
        aoMudarAncora(new THREE.Matrix4());
      } else if (msg.cidades) porRuas(false);
      if (msg.vias) {
        ultimasVias = msg.vias;
        porEstradas();
      }
      if (msg.trilhas) definirTrilhas(msg.trilhas);
      if (msg.trilhasTerra && naTerra) planeta!.definirTrilhas(msg.trilhasTerra);
      if (msg.aldeias) {
        ultimasAldeias = msg.aldeias;
        ultimosDeLonge = msg.longe ?? ultimosDeLonge;
        ultimasLuzes = msg.luzes ?? ultimasLuzes;
        porLuzes();
        porRotulos();
      }
      if (msg.eventos) feed.adicionar(msg.eventos);
      for (const b of msg.baloes ?? []) {
        // Só de quem está à vista: cada balão é uma imagem nova.
        const p = pessoas.posicaoDe(Array.prototype.indexOf.call(pessoas.uids, b.uid) as number);
        if (p && p.distanceTo(cena.camera.position) < 400) reacoes.ideia(b.uid, b.texto, performance.now());
      }
      break;
    case 'aparencias':
      pessoas.receberAparencias(msg.dados, msg.uids);
      // Se a pessoa selecionada morreu, o espaço muda de dono.
      if (uidSelecionado && pessoas.uids[selecionado] !== uidSelecionado) {
        selecionado = Array.prototype.indexOf.call(pessoas.uids, uidSelecionado);
      }
      break;
    case 'construcao':
      cartaoObra.mostrar(msg.construcao);
      break;
    case 'detalhes':
      if (msg.uid === procurado) {
        procurado = 0;
        if (!msg.detalhes || !msg.lugar) {
          hud.mostrarAviso('Essa pessoa já morreu.');
          break;
        }
        uidSelecionado = msg.uid;
        cartaoObra.fechar();
        painel.abrir(msg.uid);
        camera.posicionar(msg.lugar[0], msg.lugar[1], 40);
      }
      if (msg.uid !== uidSelecionado) break;
      if (!msg.detalhes) {
        hud.mostrarAviso('Essa pessoa morreu.');
        desselecionar();
        break;
      }
      selecionado = msg.detalhes.indice;
      ultimoDetalhe = msg.detalhes;
      painel.atualizar(msg.detalhes);
      pessoas.definirRelacoes(
        painelCamadas.linhas ? msg.uid : 0,
        painelCamadas.linhas ? linhasDeRelacao(msg.detalhes) : [],
      );
      break;
    case 'descobertas':
      painelStats.receberDescobertas(msg.lista, msg.populacao);
      break;
    case 'pessoasAchadas':
      painelStats.pessoas.receber(msg.busca);
      break;
    case 'estatisticas':
      painelStats.receber(msg.dados);
      break;
    case 'diario':
      painelDiario.receber(msg.eventos, msg.total, msg.contagem);
      break;
    case 'camada':
      if (msg.modo !== painelCamadas.modo) break;
      pessoas.definirCamada(msg.modo === 'nenhuma' ? null : msg.cores);
      painelCamadas.receber(msg.modo, msg.legenda, msg.crencas);
      break;
    case 'nomes':
      lupa.receberNomes(msg.pessoas, msg.grupos, msg.ideias);
      break;
    case 'ideiaPlantada': {
      const r = msg.resultados;
      reacoes.mostrar(r, performance.now());
      if (r.length === 0) {
        hud.mostrarAviso(`Ninguém para ouvir em ${plantioPendente}.`);
        break;
      }
      const n = [0, 0, 0];
      for (const x of r) n[x.resultado]++;
      if (r.length === 1) {
        const verbo = ['rejeitou', 'ficou em dúvida', 'aceitou'][r[0].resultado];
        hud.mostrarAviso(`${plantioPendente} ${verbo}: “${r[0].frase}”`, 6000);
      } else {
        hud.mostrarAviso(
          `“${resumir(msg.texto)}” em ${plantioPendente}: ✓ ${n[2]} aceitaram · ~ ${n[1]} em dúvida · ✗ ${n[0]} rejeitaram`,
          6000,
        );
      }
      if (n[2] > 0) vibrar(80);
      break;
    }
    case 'corpo':
      if (!noCorpo) break;
      if (msg.morte) {
        telaCorpo.mostrarMorte(msg.morte);
        vibrar([80, 60, 160]);
      } else if (msg.corpo?.uid === noCorpo) {
        indiceCorpo = msg.corpo.indice;
        if (msg.corpo.conversa !== ouvinte) {
          ouvinte = msg.corpo.conversa;
          ditos = [];
        }
        telaCorpo.receber(msg.corpo);
        if (msg.corpo.aviso) hud.mostrarAviso(msg.corpo.aviso, 3500);
      }
      break;
    case 'conversa':
      aoSaberQuemOuve?.(msg);
      aoSaberQuemOuve = null;
      break;
    case 'nasceu':
      if (msg.uid) entrarNoCorpo(msg.uid);
      else hud.mostrarAviso('Ninguém espera um bebê agora.');
      break;
    case 'progresso':
      hud.mostrarProgresso(msg.fracao >= 1 ? null : msg);
      manterTelaAcesa(msg.fracao < 1);
      break;
    case 'erro':
      hud.mostrarCarregando(false);
      hud.mostrarAviso(`Erro na simulação: ${msg.mensagem}`, 6000);
      break;
  }
};

/** Há água neste ponto do mapa? */
function temAgua(x: number, z: number): boolean {
  if (naTerra) return planeta!.terra.costa(x, z) <= 0 || planeta!.terra.rio(x, z) >= 0;
  const b = terreno!.biomas[indiceMaisProximo(terreno!, x, z)];
  return b === Bioma.Mar || b === Bioma.AguaDoce;
}

/** Árvores em volta de um ponto do mapa, na cena: x, z, tamanho, tipo (2 = pinheiro). */
function arvoresNaCena(x: number, z: number): Float32Array {
  const l = planeta!.arvoresPerto(x, z, 8);
  for (let k = 0; k < l.length; k += 4) {
    const p = paraCena(l[k], l[k + 1]);
    l.splice(k, 4, p.x, p.z, l[k + 2], l[k + 3] === 1 ? 2 : 0);
  }
  return Float32Array.from(l);
}

/** O que há em volta do ponto que a câmera olha, para os sons. */
function arredores(): Arredores {
  const c = camera.centro();
  const alcance = Math.min(140, 12 + c.dist * 0.5);
  let agua = 0;
  for (let k = 0; k < 16; k++) {
    const r = alcance * (k % 2 ? 1 : 0.45);
    const x = c.x + Math.sin(k * 0.785) * r;
    const z = c.z + Math.cos(k * 0.785) * r;
    if (temAgua(x, z)) agua += 1 / 16;
  }
  const meio = paraCena(c.x, c.z);
  const perto = (x: number, z: number) => Math.abs(x - meio.x) < alcance && Math.abs(z - meio.z) < alcance;
  let vozes = 0;
  const p = pessoas.posicoes;
  if (gente.visible) for (let o = 0; o < p.length; o += 3) if (perto(p[o], p[o + 2])) vozes++;
  const bichos: Arredores['bichos'] = [0, 0, 0, 0];
  if (gente.visible) animais.cada((x, z, tipo) => void (perto(x, z) && bichos[tipo > 3 ? 2 : tipo]++));
  return {
    dist: c.dist,
    dia: ceu.luzDia,
    agua: Math.min(1, agua * 1.6),
    fogo: Math.max(0, 1 - construcoes.fogoMaisPerto(meio.x, meio.z) / 25),
    pessoas: vozes,
    bichos,
    // A neve cai em silêncio.
    chuva: neve ? 0 : clima === 'tempestade' ? 1 : clima === 'chuva' ? 0.6 : 0,
    correndo: velocidadeAtual > 0,
  };
}
setInterval(() => {
  if (noMundo) som.tocando?.atualizar(arredores());
}, 200);

// Laço de renderização.
const deitado = matchMedia('(orientation: landscape) and (max-height: 560px)');
let ultimo = performance.now();
let fpsSuave = 60;
let ultimoFpsUi = 0;
let tempoEscolha = 45;
function quadro(agora: number): void {
  const dt = Math.min(0.1, (agora - ultimo) / 1000);
  ultimo = agora;
  if (dt > 0) fpsSuave += (1 / dt - fpsSuave) * 0.05;
  if (!noMundo && planeta?.visivel) {
    // Escolhendo o lugar: o tempo anda como no mundo, com a África de manhã.
    tempoEscolha += dt;
    cena.animar(dt);
    planeta.quadro(agora, dt, tempoEscolha, 'limpo', 0);
    cena.ajustarResolucao(fpsSuave, agora);
    cena.renderizar();
    requestAnimationFrame(quadro);
    return;
  }
  // No menu inicial não há mundo para desenhar: poupa bateria.
  if (!noMundo) {
    requestAnimationFrame(quadro);
    return;
  }
  // Com o painel da pessoa aberto, a imagem vai para a parte livre da tela: sobe com o celular em pé
  // e vai para a direita com ele deitado.
  const coberto = painel.aberto && !painel.el.classList.contains('recolhida');
  if (!coberto) cena.definirDeslocamento(0, 0);
  else if (deitado.matches) cena.definirDeslocamento(0, painel.el.offsetWidth / window.innerWidth / 2);
  else cena.definirDeslocamento(0.2, 0);
  cena.animar(dt);
  if (noCorpo) mandarNoCorpo(agora, dt);
  if (naTerra) {
    const estavaPerto = gente.visible;
    planeta!.quadro(agora, dt, tempoMundo, clima, efeitosPoderes.clarao);
    gente.visible = planeta!.noChao;
    if (gente.visible !== estavaPerto) {
      porRotulos();
      porEstradas();
    }
  } else {
    camera.atualizar(dt);
    const data = dataDoTempo(tempoMundo);
    AMBIENTE.uTempo.value = (agora / 1000) % 10000;
    ceu.definirClima(clima, efeitosPoderes.clarao, dt);
    ceu.atualizar(data.fracaoDia, data.fracaoAno);
  }
  AMBIENTE.uNoite.value = 1 - ceu.luzDia;
  if (gente.visible) {
    pessoas.atualizar(cena.camera, agora, agora / 1000);
    animais.desenhar(Math.min(0.1, dt));
    HORA.dia = dataDoTempo(tempoMundo).fracaoDia;
    estradas.atualizar(cena.camera);
    trafego.atualizar(
      agora / 1000,
      cena.camera,
      construcoes.aeroportos,
      construcoes.tratores,
      ceu.luzDia > 0.3,
    );
    pessoas.fontesFumaca.push(...trafego.fumacas.flatMap((f) => [f.x, f.y, f.z]));
    construcoes.atualizar(agora / 1000, 1 - ceu.luzDia, cena.camera, pessoas.fontesFumaca);
    // O foguete deixa uma nuvem por onde passa.
    for (const r of construcoes.rastros)
      for (let k = 0; k < 6; k++) pessoas.fontesFumaca.push(r.x, r.y - 1 - k * 1.6, r.z);
    pessoas.fontesFumaca.push(...efeitosPoderes.fumaca);
    fumaca.atualizar(Math.min(0.1, dt), pessoas.fontesFumaca, window.innerHeight, ceu.luzDia);
    atualizarEstrelas();
    reacoes.atualizar(agora, pessoas.uids, (i) => pessoas.posicaoDe(i));
  }
  efeitosPoderes.atualizar(agora, dt, cena.camera, gente.visible ? clima : 'limpo', ceu.luzDia, neve);
  rotulos.atualizar(cena.camera, window.innerWidth, window.innerHeight);
  const pos = pessoas.posicaoDe(selecionado);
  anel.visible = !!pos && uidSelecionado !== 0;
  if (pos) {
    anel.position.set(pos.x, pos.y + 0.08, pos.z);
    anel.scale.setScalar(1 + Math.sin(agora / 250) * 0.08);
  }
  // Antes de desenhar: mudar a nitidez apaga a tela.
  cena.ajustarResolucao(fpsSuave, agora);
  cena.renderizar();
  if (preferencias.fps && agora - ultimoFpsUi > 500) {
    hud.atualizarFps(fpsSuave, cena.pixelRatio);
    ultimoFpsUi = agora;
  }
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);

iniciarPwa((atualizar) =>
  hud.mostrarAviso('Nova versão disponível, toque para atualizar', 0, () =>
    salvar((ok) => ok && atualizar()),
  ),
);

const parametros = new URLSearchParams(location.search);
hud.mostrarCarregando(false);
const debug = parametros.has('debug');
if (debug && parametros.has('terra')) {
  // Testes: ?debug&terra=lat,lon nasce direto num lugar da Terra.
  const [lat, lon] = (parametros.get('terra') || `${BERCO.lat},${BERCO.lon}`).split(',').map(Number);
  void prepararTerra().then(() =>
    criarMundo({
      nome: 'Terra',
      semente: '7',
      tipoTerreno: 'terra',
      abundancia: 0.5,
      populacao: 220,
      lugar: { lat, lon },
    }),
  );
} else if (debug && !parametros.has('menu')) {
  // Testes automatizados entram direto num mundo.
  const s = sementeAleatoria();
  criarMundo({ nome: `Ilha ${s}`, semente: s, tipoTerreno: 'ilha', abundancia: 0.5, populacao: 300 });
} else {
  void menu.abrir();
}

// Ganchos de teste automatizado (só com ?debug na URL).
if (debug) {
  Object.assign(window, {
    genesisDebug: {
      planeta: () => planeta,
      cena: () => cena,
      /** Chamadas e triângulos do último quadro. */
      peso: () => ({ ...cena.renderer.info.render }),
      /** O que mais pesa na tela agora: [triângulos, cópias, pontos por cópia, onde está na cena]. */
      pesados: () => {
        const l: [number, number, number, string][] = [];
        cena.cena.traverseVisible((o) => {
          const m = o as THREE.InstancedMesh;
          if (!m.geometry || !m.layers.test(cena.camera.layers)) return;
          const g = m.geometry;
          const n = Math.min(g.index?.count ?? g.getAttribute('position')?.count ?? 0, g.drawRange.count) / 3;
          const c = m.isInstancedMesh ? m.count : 1;
          const onde: string[] = [];
          for (let p: THREE.Object3D | null = o; p?.parent; p = p.parent)
            onde.push(`${p.parent.children.indexOf(p)}`);
          l.push([Math.round(n * c), c, Math.round(n), `${m.type} ${onde.reverse().join('.')}`]);
        });
        return l.sort((a, b) => b[0] - a[0]).slice(0, 24);
      },
      /** Seleciona a pessoa do espaço i e aproxima a câmera dela. */
      focar(i: number, dist = 25, incl?: number) {
        const p = ondeNoMapa(i);
        if (!p) return false;
        camera.posicionar(p.x, p.z, dist);
        if (incl !== undefined) camera.inclinar(incl);
        selecionado = i;
        uidSelecionado = pessoas.uids[i];
        painel.abrir(uidSelecionado);
        enviar({ tipo: 'detalhes', uid: uidSelecionado });
        return true;
      },
      bicho(tipo: number, dist: number, incl: number) {
        let feito = false;
        for (let k = 0; k < ultimosAnimais.length; k += 5) {
          const [x, z, , t] = ultimosAnimais.subarray(k);
          if (feito || t !== tipo) continue;
          feito = true;
          camera.posicionar(x, z, dist);
          camera.inclinar(incl);
        }
        return feito;
      },
      poder: (poder: Poder, x: number, z: number) => enviar({ tipo: 'poder', poder, x, z }),
      arvore: (k: number) => [efeitosPoderes.arvores[k * 4], efeitosPoderes.arvores[k * 4 + 1]],
      indice: (uid: number) => pessoas.uids.indexOf(uid),
      ondeEsta: (i: number) => ondeNoMapa(i),
      altura(x: number, z: number) {
        const p = paraCena(x, z);
        return altura(p.x, p.z);
      },
      /** Quem está fazendo este gesto agora (ver Anim), ou com isto nas mãos. */
      quemFaz: (anim: number, carga = -1) => {
        const r: number[] = [];
        for (let i = 0; i * CAMPOS_QUADRO < ultimasPosicoes.length; i++) {
          const o = i * CAMPOS_QUADRO;
          const g = ultimasPosicoes[o + 4];
          if (
            ultimasPosicoes[o + 3] >= 0 &&
            g % LEVANDO === anim &&
            (carga < 0 || Math.floor(g / LEVANDO) === carga)
          )
            r.push(i);
        }
        return r;
      },
      velocidade: (v: number) => enviar({ tipo: 'velocidade', valor: v }),
      /**
       * Põe no chão, só na tela, construções de um plano dado: [tipo, x, z, giro, feito, desgaste, plano].
       * Numa esteira, feito é quantas coisas há nela e desgaste, de que tipo.
       */
      molhado: (x: number, z: number) => molhado(x, z),
      trens: () => trafego.fumacas.map((f) => [f.x, f.y, f.z]),
      vitrine(l: [number, number, number, number, number, number, Plano][]) {
        const novas = l.flatMap(([tipo, x, z, rot, feito, dano], k) =>
          tipo === 19
            ? [19, x, z, feito, rot, 0, dano, 0, 1e6 + k, 0]
            : feito < 90
              ? [14, x, z, feito, rot, 0, tipo, 0, 1e6 + k, 0]
              : [tipo, x, z, 0, rot, 0, 0, 0, 1e6 + k, dano],
        );
        construcoes.receberPlanos(
          l.map((v, k) => [1e6 + k, v[6]]),
          false,
        );
        naVitrine = novas;
      },
      ensinar: (k: number) => enviar({ tipo: 'debugEnsinar', k }),
      ano: (ano: number) => enviar({ tipo: 'debugAno', ano }),
      /** Aproxima a câmera da n-ésima construção do tipo dado. */
      verConstrucao(tipo: number, n = 0, dist = 30, incl?: number) {
        let k = 0;
        for (let o = 0; o < ultimasConstrucoes.length; o += CAMPOS_CONSTRUCAO) {
          if (ultimasConstrucoes[o] !== tipo) continue;
          if (k++ === n) {
            camera.posicionar(ultimasConstrucoes[o + 1], ultimasConstrucoes[o + 2], dist);
            if (incl !== undefined) camera.inclinar(incl);
            // Pinturas: olha de frente para a parede.
            if (tipo === 5) camera.definirGiro(ultimasConstrucoes[o + 4]);
            return [
              ultimasConstrucoes[o + 1],
              ultimasConstrucoes[o + 2],
              altura(ultimasConstrucoes[o + 1], ultimasConstrucoes[o + 2]),
            ];
          }
        }
        return false;
      },
      tempo: () => tempoMundo,
      onde: () => camera.centro(),
      hora: () => (naTerra ? planeta!.dataLocal(tempoMundo) : dataDoTempo(tempoMundo)).hora,
      /** Mostra um balão de ideia sobre a pessoa do espaço i. */
      selecionar: (i: number) => selecionarUid(pessoas.uids[i], true),
      balao: (i: number, texto: string) => reacoes.ideia(pessoas.uids[i], texto, performance.now()),
      /** Força animação (Anim) e pose (0 em pé, 1 sentado, 2 agachado) em todos; -1 desliga. */
      forcarAnim: (a: number, pose = -1) => {
        pessoas.debugAnim = a;
        pessoas.debugPose = pose;
      },
      irPara: (x: number, z: number, dist = 60, incl?: number) => {
        camera.posicionar(x, z, dist);
        if (incl !== undefined) camera.inclinar(incl);
      },
      /** Pontos de água doce (amostra), para testes visuais. */
      pontosAgua() {
        const t = terreno;
        if (!t) return [];
        const r: [number, number][] = [];
        for (let k = 0; k < t.aguaDoce.length; k += 97) {
          if (Number.isNaN(t.aguaDoce[k])) continue;
          const i = k % t.n;
          const j = Math.floor(k / t.n);
          r.push([(i / (t.n - 1)) * t.tamanho - t.tamanho / 2, (j / (t.n - 1)) * t.tamanho - t.tamanho / 2]);
        }
        return r;
      },
      /** Planta uma ideia buscada por texto (para testes automatizados). */
      plantarTexto(texto: string, alvo: AlvoIdeia) {
        const r = new BuscaIdeias().buscar(texto)[0];
        plantioPendente = 'teste';
        enviar({ tipo: 'plantarIdeia', ideia: r.ideia, alvo });
        return r.texto;
      },
      uidSelecionado: () => uidSelecionado,
      encarnar: (i: number) => entrarNoCorpo(pessoas.uids[i]),
      camera: () => camera,
    },
  });
}
