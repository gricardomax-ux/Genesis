import type { Aterro } from '../shared/aterros';
import type { RuasNaCena } from '../shared/tracado';
import type { Plano } from '../shared/plano';
import { verConstrucao } from './ver-construcao';
/// <reference lib="webworker" />
/**
 * Worker da simulação: é a "fonte da verdade" do mundo.
 * Roda ticks fixos (TICK_DT) na velocidade pedida e manda para a tela,
 * no máximo ~30 vezes por segundo, só o necessário em arrays transferíveis.
 */
import { tocosPerto } from './mundo/arvores';
import type {
  AldeiaVista,
  AlvoIdeia,
  ModoCamada,
  MsgDaSim,
  MsgParaSim,
  TrechoVisto,
  ViaVista,
} from '../shared/protocolo';
import { coresDaCamada, crencasComuns } from './social/camadas';
import { aldeiasNoMapa } from './social/aldeias';
import { dataDoTempo, SEGUNDOS_POR_ANO } from '../shared/calendario';
import { TICK_DT, TICKS_POR_SEGUNDO } from './constantes';
import { Simulacao } from './simulacao';
import { fotografar, restaurar } from './salvar';
import { gravarMundo, lerMundo } from '../shared/saves';
import type { ConfigMundo } from '../shared/tipos';
import { Terra } from '../terra/dados';
import { Recursos } from './mundo/recursos';
import { chegadas, comprimento, Piso } from './mundo/estradas';
import { trechosDe } from './mundo/rede';
import { dist } from './mundo/geo';
import { Trilhas } from './mundo/trilhas';
import type { TrilhasTerra } from './mundo/terra-trilhas';
import { usarPoder } from './deus';
import {
  agir,
  corpoVisto,
  crescer,
  dormindoEncarnado,
  encarnar,
  pararDeCrescer,
  renascer,
  soltar,
} from './encarnar';
import { descreverQuemFala, ouvirResposta } from './encarnar-feitos';
import { buscarPessoas } from './busca-pessoas';
import { plantarIdeia, plantarResolvida, resumoIdeias } from './cultura/ideias';

declare const self: DedicatedWorkerGlobalScope;

/** Tempo máximo de cálculo por volta do laço (ms), para o worker continuar respondendo. */
const ORCAMENTO_MS = 12;
/** Distância da câmera a partir da qual as pessoas somem da tela, com folga. */
const VE_GENTE = 1800;
const INTERVALO_QUADRO_MS = 33;
/** Sem tick novo não há o que mostrar; ainda assim, a tela não fica mais que isto sem notícia. */
const SEM_NOVIDADE_MS = 150;
const INTERVALO_CORPO_MS = 150;
/** Dormindo num corpo, a noite passa nesta velocidade. */
const VELOCIDADE_SONO = 20;
const INTERVALO_FRUTOS_MS = 700;
const INTERVALO_CONSTRUCOES_MS = 1500;
/** Num mundo cheio, sempre há algo mudando: a tela recebe as mudanças no máximo a cada tanto. */
const ESPERA_CONSTRUCOES_MS = 400;
/** Acima desta velocidade ninguém acompanha uma obra peça por peça. */
const VELOCIDADE_CORRIDA = 5;
const ESPERA_CORRIDA_MS = 800;
const ESPERA_APARENCIAS_MS = 250;
/** Descanso entre uma volta e outra do laço, para o celular poder desenhar. */
const FOLGA_MS = 5;
/** No "pular anos", cada tick vale 10 ticks normais. */
const ESCALA_PULO = 10;

let sim: Simulacao | null = null;
let terra: Terra | null = null;
/** Onde a câmera está na Terra. */
let olhar = { x: 0, z: 0, dist: 1e9 };
/** Identidade do mundo atual, para salvar. */
let mundo: { id: string; config: ConfigMundo; criadoEm: number } | null = null;
let segundoPlano = false;
let velocidade = 1;
let acumulado = 0;
let ultimo = performance.now();
let ultimoQuadro = 0;
let ultimoFrutos = 0;
let ultimoConstrucoes = 0;
let ultimoAparencias = 0;
let fimDaVolta = 0;
let versaoConstrucoesEnviada = -1;
/** Mundo de que a tela já tem os planos das construções. */
let planosDe: Simulacao | null = null;
let versaoAparenciaEnviada = -1;
let ticksPulo = 0; // ticks restantes de "pular anos"
let ticksPuloTotal = 0;
let anosPulo = 1;
let pararPulo = false;
/** Marcados pelo jogador (guardados aqui também para valer no próximo mundo criado). */
let marcados: number[] = [];
let camada: ModoCamada = 'nenhuma';
let crencaCamada = -1;
let ultimaCamada = 0;
const INTERVALO_CAMADA_MS = 1000;
const INTERVALO_TRILHAS_MS = 5000;
const INTERVALO_ALDEIAS_MS = 1500;
let ultimoTrilhas = -1e9;
let ultimoAldeias = -1e9;
let ultimoCorpo = 0;

/** Cores da camada de visualização ativa (e a legenda), de tempos em tempos. */
function enviarCamada(): void {
  if (!sim) return;
  ultimaCamada = performance.now();
  const { cores, legenda } = coresDaCamada(sim, camada, crencaCamada);
  enviar({ tipo: 'camada', modo: camada, cores, legenda, crencas: crencasComuns(sim) }, [cores.buffer]);
}

/** Onde vive quem está em resumo, e quanta gente é. */
let versaoViasEnviada = -1;
let viasDaqui = 0;
let ultimasVias = 0;
/** As estradas que dá para ver do lugar da câmera. */
function viasPerto(s: Simulacao): { rotas: ViaVista[]; trechos: TrechoVisto[] } {
  const l = s.vias.filter(
    (v) => v.feito > 0 && dist(v.pts[0], v.pts[1], olhar.x, olhar.z) < comprimento(v) + 1500,
  );
  return {
    trechos: trechosDe(l),
    rotas: l
      .filter((v) => v.feito >= 1)
      .map((v) => ({
        trem: !!v.trem,
        liso: v.piso === Piso.Asfalto,
        pts: v.pts,
        h: v.h ?? [],
        gente: v.sitio ? Math.min(220, s.tamanho(v.a) * 0.4) : s.tamanho(v.a) + s.tamanho(v.b),
        fios: !!v.sitio && !!(s.temDeNovo(v.a) & 1),
      })),
  };
}

let versaoRuasEnviada = -1;
let ruasDaqui = 0;
let ultimasRuas = 0;
let versaoAterrosEnviada = -1;
let ultimosAterros = 0;
/** As cidades com ruas que dá para ver do lugar da câmera. */
function ruasPerto(s: Simulacao): RuasNaCena[] {
  return s.grupos
    .filter((g) => g.ativo && g.tracado && dist(g.x, g.z, olhar.x, olhar.z) < g.tracado.raio + 1900)
    .map((g) => {
      const t = g.tracado!;
      return {
        g: g.id,
        malha: t.malha,
        praca: t.praca,
        quadras: t.quadras,
        industria: t.industria ?? [],
        gente: s.tamanho(g.id),
        ruas: t.ruas,
        asfalto: t.asfalto,
        abrindo: t.fila[0] ?? -1,
        feito: Math.floor(t.feito * 10) / 10,
        saidas: chegadas(s, g.id),
        moderna: !!(s.temDeNovo(g.id) & 1),
      };
    });
}

function povosDeLonge(s: Simulacao): Float32Array {
  const l: number[] = [];
  for (const g of s.multidao.resumos.keys()) l.push(s.grupos[g].x, s.grupos[g].z, s.tamanho(g));
  return new Float32Array(l);
}

function cidadesComLuz(s: Simulacao): Float32Array {
  const l: number[] = [];
  let satelites = 0;
  for (const g of s.grupos) {
    if (!g.ativo || !g.aldeia) continue;
    if (s.temDeNovo(g.id) & 1) l.push(g.x, g.z, s.tamanho(g.id));
    if (s.temDeNovo(g.id) & 4) satelites += 3;
  }
  // Os satélites vão na frente: a lista tem limite, e eles são poucos.
  for (let k = 1; k <= Math.min(24, satelites); k++) l.unshift(0, 0, -k);
  return new Float32Array(l);
}

/** O pedaço do mundo em que dá para ver as pessoas (do alto, nenhum). */
const vista = () => ({ x: olhar.x, z: olhar.z, raio: olhar.dist < VE_GENTE ? 900 + olhar.dist : 0 });

function enviar(msg: MsgDaSim, transferir: Transferable[] = []): void {
  self.postMessage(msg, transferir);
}

/** Como está o corpo em que o jogador entrou, ou a notícia de que ele morreu. */
function enviarCorpo(): void {
  if (!sim) return;
  ultimoCorpo = performance.now();
  const morte = sim.morteNoCorpo ?? undefined;
  sim.morteNoCorpo = null;
  enviar({ tipo: 'corpo', corpo: corpoVisto(sim), morte });
}

function enviarQuadro(agora: number): void {
  if (!sim) return;
  if (
    sim.versaoAparencia !== versaoAparenciaEnviada &&
    (versaoAparenciaEnviada < 0 || agora - ultimoAparencias > ESPERA_APARENCIAS_MS)
  ) {
    ultimoAparencias = agora;
    const { dados, uids } = sim.aparencias();
    enviar({ tipo: 'aparencias', dados, uids }, [dados.buffer, uids.buffer]);
    versaoAparenciaEnviada = sim.versaoAparencia;
  }
  const posicoes = sim.quadro();
  const transf: Transferable[] = [posicoes.buffer];
  let frutos: Uint8Array | undefined;
  let frutas: Float32Array | undefined;
  if (agora - ultimoFrutos > INTERVALO_FRUTOS_MS) {
    if (sim.recursos instanceof Recursos) {
      frutos = sim.recursos.niveis();
      transf.push(frutos.buffer);
    } else {
      frutas = olhar.dist < 260 ? sim.recursos.frutasPerto(olhar.x, olhar.z, 150) : new Float32Array(0);
      transf.push(frutas.buffer);
    }
    ultimoFrutos = agora;
  }
  const animais = sim.animais.quadro();
  transf.push(animais.buffer);
  let construcoes: Float32Array | undefined;
  let planos: [number, Plano | null][] | undefined;
  let planosTodos = false;
  let montes: Float32Array | undefined;
  let tocos: Float64Array | undefined;
  const desde = agora - ultimoConstrucoes;
  const espera = velocidade > VELOCIDADE_CORRIDA ? ESPERA_CORRIDA_MS : ESPERA_CONSTRUCOES_MS;
  if (
    versaoConstrucoesEnviada < 0 ||
    desde > INTERVALO_CONSTRUCOES_MS ||
    (desde > espera && sim.construcoes.versao !== versaoConstrucoesEnviada)
  ) {
    construcoes = sim.construcoes.quadro(sim.temDeNovo);
    planosTodos = planosDe !== sim;
    planos = sim.construcoes.planosParaTela(planosTodos);
    planosDe = sim;
    montes = sim.montes();
    tocos = tocosPerto(sim, olhar.x, olhar.z, olhar.dist < 800 ? 560 : 0);
    transf.push(construcoes.buffer, montes.buffer, tocos.buffer);
    versaoConstrucoesEnviada = sim.construcoes.versao;
    ultimoConstrucoes = agora;
  }
  let trilhas: Uint8Array | undefined;
  let trilhasTerra: ReturnType<TrilhasTerra['janela']> | undefined;
  if (agora - ultimoTrilhas > INTERVALO_TRILHAS_MS) {
    if (sim.trilhas instanceof Trilhas) {
      trilhas = sim.trilhas.quadro();
      transf.push(trilhas.buffer);
    } else if (olhar.dist < 1200) {
      trilhasTerra = sim.trilhas.janela(olhar.x, olhar.z);
      transf.push(trilhasTerra.dados.buffer);
    }
    ultimoTrilhas = agora;
  }
  let aldeias: AldeiaVista[] | undefined;
  let nuvens: Float32Array | undefined;
  let longe: Float32Array | undefined;
  let luzes: Float32Array | undefined;
  if (agora - ultimoAldeias > INTERVALO_ALDEIAS_MS) {
    aldeias = aldeiasNoMapa(sim);
    nuvens = sim.ceus?.nuvens(sim.tempo);
    longe = povosDeLonge(sim);
    luzes = cidadesComLuz(sim);
    transf.push(longe.buffer, luzes.buffer);
    ultimoAldeias = agora;
  }
  let vias: { rotas: ViaVista[]; trechos: TrechoVisto[] } | undefined;
  const aqui = Math.round(olhar.x / 400) * 1000 + Math.round(olhar.z / 400) + (olhar.dist < 2600 ? 1e9 : 0);
  if (aqui !== viasDaqui || (sim.versaoVias !== versaoViasEnviada && agora - ultimasVias > 1500)) {
    ultimasVias = agora;
    [versaoViasEnviada, viasDaqui] = [sim.versaoVias, aqui];
    vias = olhar.dist < 2600 ? viasPerto(sim) : { rotas: [], trechos: [] };
  }
  let cidades: RuasNaCena[] | undefined;
  if (
    aqui !== ruasDaqui ||
    (sim.versaoRuas + sim.versaoVias !== versaoRuasEnviada && agora - ultimasRuas > 2000)
  ) {
    ultimasRuas = agora;
    [versaoRuasEnviada, ruasDaqui] = [sim.versaoRuas + sim.versaoVias, aqui];
    cidades = olhar.dist < 2600 ? ruasPerto(sim) : [];
  }
  let aterros: Aterro[] | undefined;
  if (
    versaoAterrosEnviada < 0 ||
    (sim.versaoAterros !== versaoAterrosEnviada && agora - ultimosAterros > 3000)
  ) {
    ultimosAterros = agora;
    versaoAterrosEnviada = sim.versaoAterros;
    aterros = sim.aterros;
  }
  const eventos = sim.eventosNovos();
  const baloes = sim.baloesNovos();
  const { efeitos, leituras } = sim;
  if (efeitos.length) sim.efeitos = [];
  if (leituras.length) sim.leituras = [];
  enviar(
    {
      tipo: 'quadro',
      tempo: sim.tempo,
      posicoes,
      populacao: sim.populacao,
      mortes: sim.mortes,
      frutos,
      frutas,
      animais,
      construcoes,
      planos: planos && (planos.length || planosTodos) ? planos : undefined,
      planosTodos,
      montes,
      tocos,
      eventos: eventos.length ? eventos.slice(-30) : undefined,
      baloes: baloes.length ? baloes : undefined,
      clima: sim.ceus && olhar.dist > 2500 ? 'limpo' : sim.climaEm(olhar.x, olhar.z),
      neve: sim.nevaEm(olhar.x, olhar.z),
      nuvens,
      efeitos: efeitos.length ? efeitos : undefined,
      leituras: leituras.length ? leituras : undefined,
      grupos: sim.gruposAtivos(),
      trilhas,
      trilhasTerra,
      vias,
      cidades,
      aterros,
      faixas: aterros && sim.faixas,
      aldeias,
      longe,
      luzes,
    },
    transf,
  );
  ultimoQuadro = agora;
  if (camada !== 'nenhuma' && agora - ultimaCamada > INTERVALO_CAMADA_MS) enviarCamada();
}

/** Manda como a pessoa está. Se ela vivia longe, em resumo, volta a viver por inteiro. */
function mostrarPessoa(s: Simulacao, uid: number): void {
  const longe = s.multidao.registro(uid) >= 0;
  s.acordar({ uid });
  if (longe) {
    // A tela precisa saber onde ela está antes de ir até lá.
    versaoAparenciaEnviada = -1;
    enviarQuadro(performance.now());
  }
  const i = s.pessoas.indiceDoUid(uid);
  const lugar: [number, number] | undefined = i >= 0 ? [s.pessoas.x[i], s.pessoas.z[i]] : undefined;
  enviar({ tipo: 'detalhes', uid, detalhes: s.detalhes(uid), lugar });
}

/** Quem vai ouvir Deus precisa estar vivendo por inteiro. */
function acordarAlvo(s: Simulacao, alvo: AlvoIdeia): void {
  if (alvo.tipo === 'pessoa') s.acordar({ uid: alvo.uid });
  else if (alvo.tipo === 'grupo') s.acordar({ grupo: alvo.id });
}

/** Começa a passar anos de uma vez. */
function pular(anos: number): void {
  pararPulo = false;
  anosPulo = Math.max(1, Math.round(anos));
  ticksPuloTotal = ticksPulo = Math.round((anos * SEGUNDOS_POR_ANO) / (TICK_DT * ESCALA_PULO));
}

/** Conta à tela quem está ouvindo o jogador, para a IA responder por essa pessoa. */
function enviarConversa(uid: number): void {
  const e = sim?.encarnado;
  if (!sim || e?.conversa !== uid) return;
  const ouvinte = sim.detalhes(uid);
  const p = sim.pessoas;
  if (ouvinte)
    enviar({
      tipo: 'conversa',
      ouvinte,
      fala: descreverQuemFala(sim, p.indiceDoUid(e.uid), p.indiceDoUid(uid)),
    });
}

/** Laço principal: roda os ticks devidos dentro do orçamento de tempo. */
function laco(): void {
  const agora = performance.now();
  if (ticksPulo <= 0 && agora - fimDaVolta < FOLGA_MS) return;
  const decorrido = Math.min(0.25, (agora - ultimo) / 1000);
  ultimo = agora;
  if (!sim || segundoPlano) return;
  const fim = agora + ORCAMENTO_MS;

  if (ticksPulo > 0) {
    // Modo "pular anos": roda o máximo possível, avisando o progresso.
    let k = 0;
    // Ninguém está vendo: todos podem viver em passos maiores.
    sim.olhar = { ...vista(), raio: 0, pulo: true };
    if (pararPulo) ticksPulo = 0;
    while (ticksPulo > 0) {
      sim.passo(ESCALA_PULO);
      ticksPulo--;
      // A criança que o jogador vivia não chegou a crescer.
      if (sim.morteNoCorpo) ticksPulo = 0;
      if (++k % 20 === 0 && performance.now() > fim) break;
    }
    enviar({
      tipo: 'progresso',
      fracao: 1 - ticksPulo / ticksPuloTotal,
      anos: anosPulo,
      ano: dataDoTempo(sim.tempo).ano,
    });
    if (ticksPulo === 0) {
      sim.olhar = sim.globo ? vista() : null;
      sim.arrumarMultidao();
      // As ideias dos anos pulados não viram balão (já passaram).
      sim.baloesNovos();
      sim.efeitos = [];
      enviarQuadro(performance.now());
      pararDeCrescer(sim);
      if (sim.encarnado || sim.morteNoCorpo) enviarCorpo();
    }
    return;
  }

  // Chegando num lugar cheio, os povos aparecem em poucas voltas, mesmo com o tempo parado.
  if (sim.faltaTrazer) sim.arrumarMultidao();

  // Acima de 20x, cada tick vale mais tempo (no máximo 200 ticks por segundo real).
  // Num corpo, os passos são mais curtos: ele responde mais rápido ao dedo.
  const sono = dormindoEncarnado(sim);
  const vel = sono && velocidade > 0 ? VELOCIDADE_SONO : velocidade;
  const escala = sim.encarnado && !sono ? 0.5 : Math.max(1, vel / 20);
  const ticksPorSegundo = (vel * TICKS_POR_SEGUNDO) / escala;
  acumulado += decorrido * ticksPorSegundo;
  // Se ficou para trás demais, descarta (melhor desacelerar do que travar).
  const maxPorVolta = Math.max(4, ticksPorSegundo * 0.25);
  if (acumulado > maxPorVolta) acumulado = maxPorVolta;
  let k = 0;
  while (acumulado >= 1) {
    sim.passo(escala);
    acumulado--;
    if (sono !== dormindoEncarnado(sim)) {
      // Adormeceu ou acordou: a velocidade é outra.
      acumulado = 0;
      break;
    }
    if (++k % 5 === 0 && performance.now() > fim) {
      acumulado = 0;
      break;
    }
  }
  if (sim.morteNoCorpo || (sim.encarnado && agora - ultimoCorpo > INTERVALO_CORPO_MS)) enviarCorpo();
  // A tela anda de um quadro ao outro: repetir o mesmo faria as pessoas andarem aos trancos.
  if (agora - ultimoQuadro >= (k > 0 ? INTERVALO_QUADRO_MS : SEM_NOVIDADE_MS)) enviarQuadro(agora);
  fimDaVolta = performance.now();
}

setInterval(laco, 8);

/** Mapa antigo: a tela recebe o terreno e o cenário inteiros. */
function mandarMapa(s: Simulacao, config: ConfigMundo): void {
  // Copia os arrays do terreno para transferir sem perder a cópia do worker.
  const terreno = {
    ...s.terreno,
    alturas: s.terreno.alturas.slice(),
    biomas: s.terreno.biomas.slice(),
    aguaDoce: s.terreno.aguaDoce.slice(),
  };
  const c = s.cenario;
  const cenario = {
    arvores: c.arvores.slice(),
    pedras: c.pedras.slice(),
    arbustos: c.arbustos.slice(),
    cavernas: s.cavernas.slice(),
  };
  enviar({ tipo: 'mundoPronto', config, mapa: { terreno, cenario }, casa: s.casa }, [
    terreno.alturas.buffer,
    terreno.biomas.buffer,
    terreno.aguaDoce.buffer,
    cenario.arvores.buffer,
    cenario.pedras.buffer,
    cenario.arbustos.buffer,
    cenario.cavernas.buffer,
  ]);
}

/** Troca o mundo atual e manda terreno e cenário para a tela montar. */
function comecar(nova: Simulacao, id: string, config: ConfigMundo, criadoEm: number): void {
  sim = nova;
  mundo = { id, config, criadoEm };
  // O jogo fechou com o jogador num corpo: a pessoa segue a vida, com a lembrança.
  soltar(sim);
  for (const u of marcados) sim.marcados.add(u);
  const mais = sim.grupos.reduce((m, g) => (sim!.tamanho(g.id) > sim!.tamanho(m) ? g.id : m), 0);
  const g = sim.grupos[mais];
  const casa: [number, number] = sim.tempo > 0 && g ? [g.x, g.z] : sim.casa;
  if (sim.globo) {
    olhar = { x: casa[0], z: casa[1], dist: 200 };
    sim.olhar = vista();
    sim.arrumarMultidao();
    enviar({ tipo: 'mundoPronto', config, mapa: null, casa });
  } else mandarMapa(sim, config);
  versaoAparenciaEnviada = -1;
  acumulado = 0;
  ticksPulo = 0;
  ultimoFrutos = 0;
  ultimoTrilhas = ultimoAldeias = -1e9;
  versaoConstrucoesEnviada = versaoViasEnviada = versaoRuasEnviada = versaoAterrosEnviada = -1;
  viasDaqui = ruasDaqui = 0;
  sim.eventosNovos();
  sim.baloesNovos();
  enviarQuadro(performance.now());
}

async function abrir(id: string): Promise<void> {
  try {
    const { resumo, foto } = await lerMundo(id);
    comecar(restaurar(resumo.config, foto, terra ?? undefined), id, resumo.config, resumo.criadoEm);
  } catch (e) {
    enviar({ tipo: 'mundoFalhou', mensagem: e instanceof Error ? e.message : String(e) });
  }
}

/** A foto é tirada na hora; a gravação no aparelho termina depois, sem travar a simulação. */
async function salvar(): Promise<void> {
  if (!sim || !mundo) {
    enviar({ tipo: 'salvo' });
    return;
  }
  try {
    const resumo = { ...mundo, tempo: sim.tempo, populacao: sim.populacao, salvoEm: Date.now() };
    await gravarMundo(resumo, fotografar(sim));
    enviar({ tipo: 'salvo' });
  } catch (e) {
    enviar({ tipo: 'salvo', erro: e instanceof Error ? e.message : String(e) });
  }
}

const DE_DEUS = new Set<MsgParaSim['tipo']>([
  'poder',
  'plantarIdeia',
  'plantarFrase',
  'editarMente',
  'pularAnos',
]);

self.onmessage = (ev: MessageEvent<MsgParaSim>) => {
  const msg = ev.data;
  try {
    // Num corpo, Deus não tem poderes.
    if (sim?.encarnado && DE_DEUS.has(msg.tipo)) return;
    switch (msg.tipo) {
      case 'criarMundo':
        comecar(new Simulacao(msg.config, terra ?? undefined), msg.id, msg.config, Date.now());
        break;
      case 'terra':
        terra = new Terra(msg.dados);
        break;
      case 'olhar':
        // Andou bastante: as trilhas do lugar novo vão já.
        if (Math.abs(msg.x - olhar.x) + Math.abs(msg.z - olhar.z) > 150) ultimoTrilhas = -1e9;
        olhar = msg;
        if (!sim || ticksPulo > 0) break;
        sim.olhar = vista();
        // Quem a câmera alcança já aparece vivendo, mesmo com o tempo parado.
        sim.arrumarMultidao();
        break;
      case 'abrirMundo':
        void abrir(msg.id);
        break;
      case 'salvar':
        void salvar();
        break;
      case 'fecharMundo':
        sim = null;
        mundo = null;
        ticksPulo = 0;
        break;
      case 'segundoPlano':
        segundoPlano = msg.valor;
        break;
      case 'velocidade':
        velocidade = msg.valor;
        break;
      case 'pararPulo':
        pararPulo = true;
        break;
      case 'pularAnos':
        if (sim && ticksPulo === 0) pular(msg.anos);
        break;
      case 'detalhes':
        if (sim) mostrarPessoa(sim, msg.uid);
        break;
      case 'construcao':
        if (sim) enviar({ tipo: 'construcao', construcao: verConstrucao(sim, msg.lugar) });
        break;
      case 'estatisticas':
        if (sim) enviar({ tipo: 'estatisticas', dados: sim.stats.vista(sim) });
        break;
      case 'diario':
        if (sim)
          enviar({
            tipo: 'diario',
            ...sim.diarioFiltrado(msg.tipos, msg.busca, msg.soMarcados, msg.limite),
          });
        break;
      case 'camada':
        camada = msg.modo;
        crencaCamada = msg.crenca ?? -1;
        enviarCamada();
        break;
      case 'editarMente':
        if (sim && sim.editarMente(msg.uid, msg.tracos, msg.crencas))
          enviar({ tipo: 'detalhes', uid: msg.uid, detalhes: sim.detalhes(msg.uid) });
        break;
      case 'marcados':
        marcados = msg.uids;
        if (sim) {
          sim.marcados.clear();
          for (const u of marcados) sim.marcados.add(u);
        }
        break;
      case 'debugEnsinar':
        if (sim) for (let i = 0; i < sim.pessoas.usados; i++) sim.aprenderConhecimento(i, msg.k, 'teste');
        break;
      case 'debugAno':
        // Véspera do ano pedido, para ver o que acontece quando ele chega.
        if (sim) sim.tempo = (msg.ano - 1) * SEGUNDOS_POR_ANO - 5;
        break;
      case 'plantarIdeia':
        if (sim) {
          acordarAlvo(sim, msg.alvo);
          const r = plantarIdeia(sim, msg.ideia, msg.alvo);
          enviar({ tipo: 'ideiaPlantada', texto: r.texto, resultados: r.resultados });
        }
        break;
      case 'plantarFrase':
        if (sim) {
          acordarAlvo(sim, msg.alvo);
          const r = plantarResolvida(sim, msg.ideia, msg.alvo, msg.veredito, msg.falas);
          enviar({ tipo: 'ideiaPlantada', texto: r.texto, resultados: r.resultados });
        }
        break;
      case 'poder':
        if (sim) {
          usarPoder(sim, msg.poder, msg.x, msg.z);
          enviarQuadro(performance.now());
        }
        break;
      case 'encarnar':
        if (sim && ticksPulo === 0) {
          sim.acordar({ uid: msg.uid });
          encarnar(sim, msg.uid);
          enviarCorpo();
        }
        break;
      case 'andar':
        if (sim?.encarnado) Object.assign(sim.encarnado, { x: msg.x, z: msg.z, correr: msg.correr });
        break;
      case 'agir':
        if (sim?.encarnado && ticksPulo === 0) {
          if (msg.acao === 'crescer') {
            const anos = crescer(sim);
            if (anos > 0) pular(anos);
          } else agir(sim, msg.acao);
          enviarCorpo();
        }
        break;
      case 'mirar':
        if (sim?.encarnado) {
          sim.encarnado.alvo = msg.uid === sim.encarnado.uid ? 0 : msg.uid;
          enviarCorpo();
        }
        break;
      case 'conversa':
        if (!msg.fim) enviarConversa(msg.uid);
        else if (sim?.encarnado?.conversa === msg.uid) sim.encarnado.conversa = 0;
        break;
      case 'respondeu':
        if (sim) {
          ouvirResposta(sim, msg.uid, msg.resposta);
          enviarCorpo();
          enviarConversa(msg.uid);
        }
        break;
      case 'nascer':
        if (sim && !sim.encarnado && ticksPulo === 0) {
          if (msg.mae) sim.acordar({ uid: msg.mae });
          else if (msg.povo !== undefined && msg.povo >= 0) sim.acordar({ grupo: msg.povo });
          const uid = renascer(sim, msg.mae, msg.povo);
          // A tela precisa conhecer o bebê antes de entrar no corpo dele.
          enviarQuadro(performance.now());
          enviar({ tipo: 'nasceu', uid });
        }
        break;
      case 'desencarnar':
        // Saindo no meio da infância, o tempo volta a andar no passo normal.
        if (sim?.encarnado?.vivendo) pararPulo = true;
        if (sim) soltar(sim);
        enviarCorpo();
        break;
      case 'listaNomes':
        if (sim) {
          const p = sim.pessoas;
          const pessoas: { uid: number; nome: string }[] = [];
          for (let i = 0; i < p.usados; i++) if (p.vivo[i]) pessoas.push({ uid: p.uid[i], nome: p.nomes[i] });
          const m = sim.multidao;
          m.fichas.forEach((f, q) => f && pessoas.push({ uid: m.uid[q], nome: f.nome }));
          const grupos = sim.grupos.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome }));
          enviar({ tipo: 'nomes', pessoas, grupos, ideias: resumoIdeias(sim) });
        }
        break;
      case 'buscarPessoas':
        if (sim) enviar({ tipo: 'pessoasAchadas', busca: buscarPessoas(sim, msg.texto) });
        break;
      case 'descobertas':
        if (sim)
          enviar({
            tipo: 'descobertas',
            lista: sim.descobertas(),

            populacao: sim.populacao,
          });
        break;
    }
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    enviar({ tipo: msg.tipo === 'criarMundo' ? 'mundoFalhou' : 'erro', mensagem });
  }
};
