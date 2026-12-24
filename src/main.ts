/**
 * Ponto de entrada: cria a cena 3D, o worker da simulação e a interface.
 * Fluxo: interface pede um mundo → worker gera terreno, cenário e pessoas → a cena monta as malhas
 * → a cada ~33 ms o worker manda posições, que a tela interpola e desenha.
 */
import './ui/estilo.css';
import * as THREE from 'three';
import type { AlvoIdeia, DetalhesPessoa, MsgDaSim, MsgParaSim } from './shared/protocolo';
import { BuscaIdeias } from './ideias/busca';
import { Bioma, type ConfigMundo, type DadosTerreno } from './shared/tipos';
import { acimaDaAgua, alturaEm, indiceMaisProximo } from './shared/terreno-util';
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
import { AMBIENTE, definirTrilhas } from './render/texturas';
import { Hud } from './ui/hud';
import { MenuInicial, sementeAleatoria } from './ui/menu-inicial';
import { aoMudarPreferencias, preferencias, vibrar } from './ui/config';
import { AvisoDeitar, deitarTela } from './ui/tela-deitada';
import { apagarMundo, deArquivo, gravarMundo, lerMundo, listarMundos, paraArquivo } from './shared/saves';
import { PainelPessoa } from './ui/painel-pessoa';
import { FeedEventos } from './ui/eventos';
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
cena.cena.add(grupoEstrelas);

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
cena.cena.add(reacoes.grupo);
const fumaca = new Fumaca();
cena.cena.add(fumaca.pontos);
const efeitosPoderes = new EfeitosPoderes(altura, (x, z) => !!terreno && acimaDaAgua(terreno, x, z) > 0.1);
cena.cena.add(efeitosPoderes.grupo);
let clima: TipoClima = 'limpo';
let velocidadeAtual = 1;
const som = new Som();
let ultimoDetalhe: DetalhesPessoa | null = null;

const lupa = new MenuIdeias({
  pedirNomes: () => enviar({ tipo: 'listaNomes' }),
  contexto: () => {
    const pos = uidSelecionado ? pessoas.posicaoDe(selecionado) : null;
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
    camera.seguir = ligado ? () => pessoas.posicaoDe(selecionado) : null;
  },
  fechar: () => desselecionar(),
  selecionar: (uid) => selecionarUid(uid, false),
  marcar: (uid, nome) => {
    const ligado = marcados.alternar(uid, nome);
    hud.mostrarAviso(ligado ? `★ ${nome} marcado. Você vai saber o que acontecer.` : `${nome} desmarcado.`);
    return ligado;
  },
  estaMarcado: (uid) => marcados.tem(uid),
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
  enviar({ tipo: 'poder', poder: p.id, x: 0, z: 0 });
});
const cartaoLeitura = new CartaoLeitura((uid) => selecionarUid(uid, true));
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
  );

const camera = new CameraControle(cena.camera, canvas, {
  limite: 800,
  altura,
  aoTocar: (x, y) => tocar(x, y),
});

const hud = new Hud({
  mudarVelocidade: (v) => {
    velocidadeAtual = v;
    enviar({ tipo: 'velocidade', valor: v });
  },
  pularAno: () => enviar({ tipo: 'pularAno' }),
  salvar: () => salvar((ok) => ok && hud.mostrarAviso('Mundo salvo.')),
  sair: () => sair(),
  abrirMarcados: () => painelMarcados.abrir(htmlMarcados(marcados.lista())),
  abrirIdeias: () => lupa.abrir(),
  abrirPoderes: () => {
    desselecionar();
    painelPoderes.abrir();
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
  if (hud.fecharPaineis() && painelPoderes.naMao) return;
  if (painelPoderes.naMao) {
    // Com um poder na mão, o toque é o lugar onde ele cai.
    const c = pontoNoChao(x, y);
    if (!c) return;
    vibrar(painelPoderes.naMao.id === 'raio' ? [80, 40, 120] : [30, 40, 60]);
    enviar({ tipo: 'poder', poder: painelPoderes.naMao.id, x: c.x, z: c.z });
    return;
  }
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
  criar: (config) => criarMundo(config),
  abrir: (id) => entrar(id, 'Abrindo o mundo…', { tipo: 'abrirMundo', id }),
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
  planeta: () => void abrirPlaneta(),
});
raizUi.append(menu.el, avisoDeitar.el);
raizUi.classList.add('sem-mundo');
history.replaceState(null, '');

/** O planeta de teste, quando aberto (só o mapa, sem simulação). */
let planeta: Planeta | null = null;
let abrindoPlaneta = false;
async function abrirPlaneta(): Promise<void> {
  if (planeta || abrindoPlaneta || noMundo) return;
  abrindoPlaneta = true;
  void deitarTela();
  hud.mostrarCarregando(true, 'Baixando a Terra…');
  try {
    const m = await import('./terra/planeta');
    const p = await m.Planeta.abrir(
      cena,
      ceu,
      raizUi,
      (f) =>
        hud.mostrarCarregando(
          true,
          f < 1 ? `Baixando a Terra… ${Math.round(f * 100)}%` : 'Montando a Terra…',
        ),
      fecharPlaneta,
    );
    camera.ativa = false;
    cena.definirDeslocamento(0, 0);
    planeta = p;
    menu.fechar();
    history.pushState({ mundo: true }, '');
  } catch (e) {
    console.error(e);
    hud.mostrarAviso('Não consegui abrir a Terra. Veja a internet e tente de novo.', 5000);
  } finally {
    abrindoPlaneta = false;
    hud.mostrarCarregando(false);
  }
}

function fecharPlaneta(): void {
  if (!planeta) return;
  planeta.descartar();
  planeta = null;
  camera.ativa = true;
  void menu.abrir();
  if ((history.state as { mundo?: boolean } | null)?.mundo) history.back();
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
  feed.limpar();
  painelPoderes.guardar();
  cartaoLeitura.fechar();
  efeitosPoderes.limpar();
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
  if (planeta) return fecharPlaneta();
  if (!noMundo) return;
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

worker.onmessage = (ev: MessageEvent<MsgDaSim>) => {
  const msg = ev.data;
  switch (msg.tipo) {
    case 'mundoPronto': {
      if (grupoMundo) {
        cena.cena.remove(grupoMundo);
        descartar(grupoMundo);
      }
      terreno = msg.terreno;
      definirTrilhas(null);
      rotulos.receber([]);
      grupoMundo = new THREE.Group();
      const malhaTerreno = criarMeshTerreno(msg.terreno, msg.cenario);
      efeitosPoderes.arvores = msg.cenario.arvores;
      cenario = new CenarioMesh(msg.terreno, msg.cenario);
      {
        const cen = cenario;
        construcoes.naRocha = (o, d) => cen.naRocha(o, d);
      }
      grupoMundo.add(malhaTerreno, cenario.grupo);
      cena.cena.add(grupoMundo);
      ceu.definirMateriais([malhaTerreno.userData.material as THREE.Material, ...cenario.materiais]);
      camera.posicionar(0, 0, 850);
      hud.definirNome(msg.config.nome);
      noMundo = true;
      menu.fechar();
      raizUi.classList.remove('sem-mundo');
      avisoDeitar.definirNoMundo(true);
      enviar({ tipo: 'velocidade', valor: 1 });
      hud.marcarVelocidade(1);
      velocidadeAtual = 1;
      hud.mostrarCarregando(false);
      history.pushState({ mundo: true }, '');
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
      pessoas.receberQuadro(msg.posicoes, performance.now());
      clima = msg.clima;
      hud.atualizarTempo(msg.tempo, clima);
      for (const e of msg.efeitos ?? []) {
        efeitosPoderes.mostrar(e, performance.now(), cena.camera);
        const c = cena.camera.position;
        const d = Math.hypot(e.x - c.x, e.z - c.z, c.y);
        if (e.tipo === 'raio') som.tocando?.trovao(d);
        else if (e.tipo !== 'incendio') som.tocando?.milagre(e.tipo);
      }
      if (msg.leituras?.length) cartaoLeitura.mostrar(msg.leituras[msg.leituras.length - 1]);
      hud.atualizarPopulacao(msg.populacao);
      if (msg.frutos && cenario) cenario.atualizarFrutos(msg.frutos);
      animais.receber(msg.animais);
      if (msg.construcoes) {
        construcoes.receber(msg.construcoes);
        ultimasConstrucoes = msg.construcoes;
      }
      if (msg.trilhas) definirTrilhas(msg.trilhas);
      if (msg.aldeias) rotulos.receber(msg.aldeias);
      if (msg.eventos) feed.adicionar(msg.eventos);
      if (msg.baloes) for (const b of msg.baloes) reacoes.ideia(b.uid, b.texto, performance.now());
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
    case 'progresso':
      hud.mostrarProgresso(msg.fracao >= 1 ? null : msg.fracao);
      break;
    case 'erro':
      hud.mostrarCarregando(false);
      hud.mostrarAviso(`Erro na simulação: ${msg.mensagem}`, 6000);
      break;
  }
};

/** O que há em volta do ponto que a câmera olha, para os sons. */
function arredores(t: DadosTerreno): Arredores {
  const c = camera.centro();
  const alcance = Math.min(140, 12 + c.dist * 0.5);
  let agua = 0;
  for (let k = 0; k < 16; k++) {
    const r = alcance * (k % 2 ? 1 : 0.45);
    const x = c.x + Math.sin(k * 0.785) * r;
    const z = c.z + Math.cos(k * 0.785) * r;
    const b = t.biomas[indiceMaisProximo(t, x, z)];
    if (b === Bioma.Mar || b === Bioma.AguaDoce) agua += 1 / 16;
  }
  let gente = 0;
  const p = pessoas.posicoes;
  for (let o = 0; o < p.length; o += 3)
    if (Math.abs(p[o] - c.x) < alcance && Math.abs(p[o + 2] - c.z) < alcance) gente++;
  const bichos: Arredores['bichos'] = [0, 0, 0];
  animais.cada((x, z, tipo) => {
    if (Math.abs(x - c.x) < alcance && Math.abs(z - c.z) < alcance) bichos[tipo]++;
  });
  return {
    dist: c.dist,
    dia: ceu.luzDia,
    agua: Math.min(1, agua * 1.6),
    fogo: Math.max(0, 1 - construcoes.fogoMaisPerto(c.x, c.z) / 25),
    pessoas: gente,
    bichos,
    chuva: clima === 'tempestade' ? 1 : clima === 'chuva' ? 0.6 : 0,
    correndo: velocidadeAtual > 0,
  };
}
setInterval(() => {
  if (noMundo && terreno) som.tocando?.atualizar(arredores(terreno));
}, 200);

// Laço de renderização.
const deitado = matchMedia('(orientation: landscape) and (max-height: 560px)');
let ultimo = performance.now();
let fpsSuave = 60;
let ultimoFpsUi = 0;
function quadro(agora: number): void {
  const dt = Math.min(0.1, (agora - ultimo) / 1000);
  ultimo = agora;
  if (dt > 0) fpsSuave += (1 / dt - fpsSuave) * 0.05;
  // No menu inicial não há mundo para desenhar: poupa bateria.
  if (planeta) {
    cena.animar(dt);
    cena.ajustarResolucao(fpsSuave, agora);
    planeta.quadro(agora, dt, fpsSuave);
    requestAnimationFrame(quadro);
    return;
  }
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
  camera.atualizar(dt);
  const data = dataDoTempo(tempoMundo);
  AMBIENTE.uTempo.value = (agora / 1000) % 10000;
  ceu.definirClima(clima, efeitosPoderes.clarao, dt);
  ceu.atualizar(data.fracaoDia, data.fracaoAno);
  pessoas.atualizar(cena.camera, agora, agora / 1000);
  animais.desenhar(Math.min(0.1, dt));
  construcoes.atualizar(agora / 1000, 1 - ceu.luzDia, cena.camera, pessoas.fontesFumaca);
  pessoas.fontesFumaca.push(...efeitosPoderes.fumaca);
  fumaca.atualizar(Math.min(0.1, dt), pessoas.fontesFumaca, window.innerHeight, ceu.luzDia);
  efeitosPoderes.atualizar(agora, dt, cena.camera, clima, ceu.luzDia);
  atualizarEstrelas();
  rotulos.atualizar(cena.camera, window.innerWidth, window.innerHeight);
  reacoes.atualizar(agora, pessoas.uids, (i) => pessoas.posicaoDe(i));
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
if (parametros.has('terra')) {
  void menu.abrir().then(abrirPlaneta);
} else if (parametros.has('debug') && !parametros.has('menu')) {
  // Testes automatizados entram direto num mundo.
  const s = sementeAleatoria();
  criarMundo({ nome: `Ilha ${s}`, semente: s, tipoTerreno: 'ilha', abundancia: 0.5, populacao: 300 });
} else {
  void menu.abrir();
}

// Ganchos de teste automatizado (só com ?debug na URL).
if (parametros.has('debug')) {
  Object.assign(window, {
    genesisDebug: {
      planeta: () => planeta,
      /** Seleciona a pessoa do espaço i e aproxima a câmera dela. */
      focar(i: number, dist = 25, incl?: number) {
        const p = pessoas.posicaoDe(i);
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
        animais.cada((x, z, t) => {
          if (feito || t !== tipo) return;
          feito = true;
          camera.posicionar(x, z, dist);
          camera.inclinar(incl);
        });
        return feito;
      },
      poder: (poder: Poder, x: number, z: number) => enviar({ tipo: 'poder', poder, x, z }),
      arvore: (k: number) => [efeitosPoderes.arvores[k * 4], efeitosPoderes.arvores[k * 4 + 1]],
      ondeEsta: (i: number) => pessoas.posicaoDe(i),
      velocidade: (v: number) => enviar({ tipo: 'velocidade', valor: v }),
      ensinar: (k: number) => enviar({ tipo: 'debugEnsinar', k }),
      /** Aproxima a câmera da n-ésima construção do tipo dado. */
      verConstrucao(tipo: number, n = 0, dist = 30, incl?: number) {
        let k = 0;
        for (let o = 0; o < ultimasConstrucoes.length; o += 6) {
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
    },
  });
}
