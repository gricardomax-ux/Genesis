/// <reference lib="webworker" />
/**
 * Worker da simulação: é a "fonte da verdade" do mundo.
 * Roda ticks fixos (TICK_DT) na velocidade pedida e manda para a tela,
 * no máximo ~30 vezes por segundo, só o necessário em arrays transferíveis.
 */
import type { AldeiaVista, ModoCamada, MsgDaSim, MsgParaSim } from '../shared/protocolo';
import { coresDaCamada, crencasComuns } from './social/camadas';
import { aldeiasNoMapa } from './social/aldeias';
import { SEGUNDOS_POR_ANO } from '../shared/calendario';
import { TICK_DT, TICKS_POR_SEGUNDO } from './constantes';
import { Simulacao } from './simulacao';
import { fotografar, restaurar } from './salvar';
import { gravarMundo, lerMundo } from '../shared/saves';
import type { ConfigMundo } from '../shared/tipos';
import { usarPoder } from './deus';
import { buscarPessoas } from './busca-pessoas';
import { plantarIdeia, plantarResolvida, resumoIdeias } from './cultura/ideias';

declare const self: DedicatedWorkerGlobalScope;

/** Tempo máximo de cálculo por volta do laço (ms), para o worker continuar respondendo. */
const ORCAMENTO_MS = 12;
const INTERVALO_QUADRO_MS = 33;
const INTERVALO_FRUTOS_MS = 700;
const INTERVALO_CONSTRUCOES_MS = 1500;
/** No "pular 1 ano", cada tick vale 10 ticks normais. */
const ESCALA_PULO = 10;

let sim: Simulacao | null = null;
/** Identidade do mundo atual, para salvar. */
let mundo: { id: string; config: ConfigMundo; criadoEm: number } | null = null;
let segundoPlano = false;
let velocidade = 1;
let acumulado = 0;
let ultimo = performance.now();
let ultimoQuadro = 0;
let ultimoFrutos = 0;
let ultimoConstrucoes = 0;
let versaoConstrucoesEnviada = -1;
let versaoAparenciaEnviada = -1;
let ticksPulo = 0; // ticks restantes de "pular 1 ano"
let ticksPuloTotal = 0;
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

/** Cores da camada de visualização ativa (e a legenda), de tempos em tempos. */
function enviarCamada(): void {
  if (!sim) return;
  ultimaCamada = performance.now();
  const { cores, legenda } = coresDaCamada(sim, camada, crencaCamada);
  enviar({ tipo: 'camada', modo: camada, cores, legenda, crencas: crencasComuns(sim) }, [cores.buffer]);
}

function enviar(msg: MsgDaSim, transferir: Transferable[] = []): void {
  self.postMessage(msg, transferir);
}

function enviarQuadro(agora: number): void {
  if (!sim) return;
  if (sim.versaoAparencia !== versaoAparenciaEnviada) {
    const { dados, uids } = sim.aparencias();
    enviar({ tipo: 'aparencias', dados, uids }, [dados.buffer, uids.buffer]);
    versaoAparenciaEnviada = sim.versaoAparencia;
  }
  const posicoes = sim.quadro();
  const transf: Transferable[] = [posicoes.buffer];
  let frutos: Uint8Array | undefined;
  if (agora - ultimoFrutos > INTERVALO_FRUTOS_MS) {
    frutos = sim.recursos.niveis();
    transf.push(frutos.buffer);
    ultimoFrutos = agora;
  }
  const animais = sim.animais.quadro();
  transf.push(animais.buffer);
  let construcoes: Float32Array | undefined;
  if (
    sim.construcoes.versao !== versaoConstrucoesEnviada ||
    agora - ultimoConstrucoes > INTERVALO_CONSTRUCOES_MS
  ) {
    construcoes = sim.construcoes.quadro();
    transf.push(construcoes.buffer);
    versaoConstrucoesEnviada = sim.construcoes.versao;
    ultimoConstrucoes = agora;
  }
  let trilhas: Uint8Array | undefined;
  if (agora - ultimoTrilhas > INTERVALO_TRILHAS_MS) {
    trilhas = sim.trilhas.quadro();
    transf.push(trilhas.buffer);
    ultimoTrilhas = agora;
  }
  let aldeias: AldeiaVista[] | undefined;
  if (agora - ultimoAldeias > INTERVALO_ALDEIAS_MS) {
    aldeias = aldeiasNoMapa(sim);
    ultimoAldeias = agora;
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
      populacao: sim.pessoas.vivos,
      mortes: sim.mortes,
      frutos,
      animais,
      construcoes,
      eventos: eventos.length ? eventos.slice(-30) : undefined,
      baloes: baloes.length ? baloes : undefined,
      clima: sim.clima.tipo,
      efeitos: efeitos.length ? efeitos : undefined,
      leituras: leituras.length ? leituras : undefined,
      grupos: sim.gruposAtivos(),
      trilhas,
      aldeias,
    },
    transf,
  );
  ultimoQuadro = agora;
  if (camada !== 'nenhuma' && agora - ultimaCamada > INTERVALO_CAMADA_MS) enviarCamada();
}

/** Laço principal: roda os ticks devidos dentro do orçamento de tempo. */
function laco(): void {
  const agora = performance.now();
  const decorrido = Math.min(0.25, (agora - ultimo) / 1000);
  ultimo = agora;
  if (!sim || segundoPlano) return;
  const fim = agora + ORCAMENTO_MS;

  if (ticksPulo > 0) {
    // Modo "pular 1 ano": roda o máximo possível, avisando o progresso.
    let k = 0;
    while (ticksPulo > 0) {
      sim.passo(ESCALA_PULO);
      ticksPulo--;
      if (++k % 200 === 0 && performance.now() > fim) break;
    }
    enviar({ tipo: 'progresso', fracao: 1 - ticksPulo / ticksPuloTotal });
    if (ticksPulo === 0) {
      // As ideias do ano pulado não viram balão (já passaram).
      sim.baloesNovos();
      sim.efeitos = [];
      enviarQuadro(performance.now());
    }
    return;
  }

  // Acima de 20x, cada tick vale mais tempo (no máximo 200 ticks por segundo real).
  const escala = Math.max(1, velocidade / 20);
  const ticksPorSegundo = (velocidade * TICKS_POR_SEGUNDO) / escala;
  acumulado += decorrido * ticksPorSegundo;
  // Se ficou para trás demais, descarta (melhor desacelerar do que travar).
  const maxPorVolta = Math.max(4, ticksPorSegundo * 0.25);
  if (acumulado > maxPorVolta) acumulado = maxPorVolta;
  let k = 0;
  while (acumulado >= 1) {
    sim.passo(escala);
    acumulado--;
    if (++k % 50 === 0 && performance.now() > fim) {
      acumulado = 0;
      break;
    }
  }
  if (agora - ultimoQuadro >= INTERVALO_QUADRO_MS) enviarQuadro(agora);
}

setInterval(laco, 8);

/** Troca o mundo atual e manda terreno e cenário para a tela montar. */
function comecar(nova: Simulacao, id: string, config: ConfigMundo, criadoEm: number): void {
  sim = nova;
  mundo = { id, config, criadoEm };
  for (const u of marcados) sim.marcados.add(u);
  // Copia os arrays do terreno para transferir sem perder a cópia do worker.
  const t = {
    ...sim.terreno,
    alturas: sim.terreno.alturas.slice(),
    biomas: sim.terreno.biomas.slice(),
    aguaDoce: sim.terreno.aguaDoce.slice(),
  };
  const c = sim.cenario;
  const cenario = {
    arvores: c.arvores.slice(),
    pedras: c.pedras.slice(),
    arbustos: c.arbustos.slice(),
    cavernas: sim.cavernas.slice(),
  };
  enviar({ tipo: 'mundoPronto', config, terreno: t, cenario }, [
    t.alturas.buffer,
    t.biomas.buffer,
    t.aguaDoce.buffer,
    cenario.arvores.buffer,
    cenario.pedras.buffer,
    cenario.arbustos.buffer,
    cenario.cavernas.buffer,
  ]);
  versaoAparenciaEnviada = -1;
  acumulado = 0;
  ticksPulo = 0;
  ultimoFrutos = 0;
  ultimoTrilhas = ultimoAldeias = -1e9;
  versaoConstrucoesEnviada = -1;
  sim.eventosNovos();
  sim.baloesNovos();
  enviarQuadro(performance.now());
}

async function abrir(id: string): Promise<void> {
  try {
    const { resumo, foto } = await lerMundo(id);
    comecar(restaurar(resumo.config, foto), id, resumo.config, resumo.criadoEm);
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
    const resumo = { ...mundo, tempo: sim.tempo, populacao: sim.pessoas.vivos, salvoEm: Date.now() };
    await gravarMundo(resumo, fotografar(sim));
    enviar({ tipo: 'salvo' });
  } catch (e) {
    enviar({ tipo: 'salvo', erro: e instanceof Error ? e.message : String(e) });
  }
}

self.onmessage = (ev: MessageEvent<MsgParaSim>) => {
  const msg = ev.data;
  try {
    switch (msg.tipo) {
      case 'criarMundo':
        comecar(new Simulacao(msg.config), msg.id, msg.config, Date.now());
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
      case 'pularAno':
        if (sim && ticksPulo === 0) {
          ticksPuloTotal = ticksPulo = Math.round(SEGUNDOS_POR_ANO / (TICK_DT * ESCALA_PULO));
        }
        break;
      case 'detalhes':
        if (sim) enviar({ tipo: 'detalhes', uid: msg.uid, detalhes: sim.detalhes(msg.uid) });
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
      case 'plantarIdeia':
        if (sim) {
          const r = plantarIdeia(sim, msg.ideia, msg.alvo);
          enviar({ tipo: 'ideiaPlantada', texto: r.texto, resultados: r.resultados });
        }
        break;
      case 'plantarFrase':
        if (sim) {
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
      case 'listaNomes':
        if (sim) {
          const p = sim.pessoas;
          const pessoas: { uid: number; nome: string }[] = [];
          for (let i = 0; i < p.usados; i++) if (p.vivo[i]) pessoas.push({ uid: p.uid[i], nome: p.nomes[i] });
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

            populacao: sim.pessoas.vivos,
          });
        break;
    }
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    enviar({ tipo: msg.tipo === 'criarMundo' ? 'mundoFalhou' : 'erro', mensagem });
  }
};
