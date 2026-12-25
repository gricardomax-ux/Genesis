import { dist2 } from '../mundo/geo';
import type { Simulacao } from '../simulacao';
import { Acao, MAX_CRENCAS, N_ACOES } from '../pessoas/pessoas';
import { N_TRACOS, T } from '../pessoas/tracos';
import { C } from './crencas';
import { N_CONHECIMENTOS } from './conhecimentos';
import type { Co } from '../../shared/costumes';
import { inspirar, recusar } from './costumes';
import { ajustarRelacaoGrupos, nomeCom, trocarDeGrupo } from '../social/grupos';
import type { AlvoIdeia, FalasIdeia, ReacaoIdeia, VereditoImposto } from '../../shared/protocolo';
import { darOrdens, tentarPorConta } from '../ia/ordens';
import { SO_ENTENDER } from './ensaios';
import { ehAfirmacao } from '../../ideias/fala';
import { maiuscula, resolver, type IdeiaEscolhida, type IdeiaResolvida } from '../../ideias/gramatica';

/**
 * Ideias plantadas por Deus, dentro da simulação.
 *
 * Cada ideia vira uma crença (com o próprio texto) registrada em `s.crencas`, e os efeitos dela
 * viram dados guardados em `s.ideias`. Quem acredita tem o peso das ações ajustado todo dia
 * (proporcional à força da crença), então a ideia muda o comportamento enquanto durar e se
 * espalha (ou some) pelo mesmo sistema de influência social das outras crenças.
 */

export interface DefIdeia {
  crenca: number;
  texto: string;
  /** Ajuste de peso por ação para quem acredita com força 1. */
  acoes: Float32Array;
  /** Crenças básicas que a ideia puxa. */
  base: [number, number][];
  conhecimentos: number[];
  costumes?: Co[];
  contagio: number;
  /** Quem já passou a acreditar de verdade (uids), para avisar e contar. */
  crentes: Set<number>;
}

type Alvo = AlvoIdeia;
type ResultadoPlantio = ReacaoIdeia;

/** Quanto tempo (segundos de jogo) a reação à ideia fica como pensamento da pessoa. */
const TEMPO_PENSAMENTO = 1800;
/** Ações vitais nunca ficam abaixo disso (uma ideia não faz ninguém morrer de fome de propósito). */
const PISO_VITAL = -0.2;
const VITAIS = [Acao.Comer, Acao.Beber, Acao.Dormir];

/** Registra a ideia (ou reaproveita, se o mesmo texto já existe). */
function registrar(s: Simulacao, r: IdeiaResolvida): DefIdeia {
  const id = s.crencas.criar(r.chave);
  let def = s.ideias.get(id);
  if (!def) {
    def = {
      crenca: id,
      texto: r.chave,
      acoes: new Float32Array(N_ACOES),
      base: [],
      conhecimentos: [],
      contagio: r.contagio,
      crentes: new Set(),
    };
    for (const [a, v] of r.efeito.acoes) def.acoes[a] += v;
    def.base = r.efeito.crencas;
    def.conhecimentos = [...new Set(r.efeito.conhecimentos)];
    def.costumes = r.efeito.costumes;
    // As crenças básicas que a ideia puxa entram na compatibilidade (quem já acredita nelas aceita mais).
    const c = s.crencas.lista[id];
    c.combina = def.base.filter(([, v]) => v > 0).map(([b]) => b);
    c.conflita = def.base.filter(([, v]) => v < 0).map(([b]) => b);
    s.ideias.set(id, def);
  } else def.contagio = Math.max(def.contagio, r.contagio);
  return def;
}

/** Índices das pessoas atingidas. */
export function pessoasDoAlvo(s: Simulacao, alvo: Alvo): number[] {
  const p = s.pessoas;
  if (alvo.tipo === 'pessoa') {
    const i = p.indiceDoUid(alvo.uid);
    return i >= 0 ? [i] : [];
  }
  if (alvo.tipo === 'grupo') return [...(s.membros[alvo.id] ?? [])].filter((i) => p.idade[i] >= 4);
  const r2 = alvo.r * alvo.r;
  const lista: number[] = [];
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i] || p.idade[i] < 4) continue;
    if (dist2(p.x[i], p.z[i], alvo.x, alvo.z) <= r2) lista.push(i);
  }
  return lista;
}

/** Planta a ideia em várias pessoas e devolve como cada uma reagiu. */
export function plantarIdeia(
  s: Simulacao,
  escolha: IdeiaEscolhida,
  alvo: Alvo,
): { texto: string; resultados: ResultadoPlantio[] } {
  return plantarResolvida(s, resolver(escolha), alvo);
}

/**
 * Planta uma ideia já resolvida. A IA pode mandar junto o veredito (uma pessoa só) ou
 * pensamentos prontos para cada reação (várias pessoas, que decidem pelas regras de sempre).
 */
export function plantarResolvida(
  s: Simulacao,
  r: IdeiaResolvida,
  alvo: Alvo,
  veredito?: VereditoImposto,
  falas?: FalasIdeia,
): { texto: string; resultados: ResultadoPlantio[] } {
  const def = registrar(s, r);
  const imposto = alvo.tipo === 'pessoa' ? veredito : undefined;
  const ouvintes = pessoasDoAlvo(s, alvo);
  const resultados = ouvintes.map((i) => plantarEm(s, i, r, def, imposto, falas));
  const aceitaram = ouvintes.filter((_, k) => resultados[k].resultado === 2);
  if (r.juramento) for (const i of aceitaram) s.devotos.add(s.pessoas.uid[i]);
  // Quem aceitou age já: a vontade muda na hora, e a ordem passa na frente do resto.
  for (const i of ouvintes) pesarAcoes(s, i);
  darOrdens(s, r, aceitaram);
  return { texto: r.texto, resultados };
}

/** Pontos de aceitação (acima de 0.42 aceita, entre 0.27 e 0.42 fica em dúvida). */
export function aceitacao(s: Simulacao, i: number, r: IdeiaResolvida, def: DefIdeia): number {
  const p = s.pessoas;
  const forcaDe = (c: number) => p.crenca(i, c);
  const compat = s.crencas.compatibilidade(def.crenca, forcaDe);
  const jaTem = p.crenca(i, def.crenca);
  // Desespero: gente infeliz, com fome ou doente se agarra a qualquer coisa.
  const desespero =
    Math.max(0, 0.5 - p.felicidade[i]) * 0.6 +
    (p.comida[i] < 30 ? 0.12 : 0) +
    (p.saude[i] < 40 ? 0.12 : 0) +
    p.medo[i] * 0.1;
  return (
    0.25 +
    p.traco(i, T.Sugestionabilidade) * 0.45 +
    p.traco(i, T.Fe) * 0.15 +
    p.traco(i, T.Abertura) * 0.2 -
    p.traco(i, T.Teimosia) * 0.35 -
    p.traco(i, T.Tradicao) * 0.1 +
    compat * 0.35 +
    jaTem * 0.3 +
    (s.devotos.has(p.uid[i]) ? 0.4 : 0) +
    desespero +
    Math.max(-0.3, p.crenca(i, C.Deus)) * 0.25 -
    // Ideias extremas são mais difíceis de engolir.
    (r.forca - 0.5) * 0.3 +
    (s.rng.real() - 0.5) * 0.3
  );
}

function plantarEm(
  s: Simulacao,
  i: number,
  r: IdeiaResolvida,
  def: DefIdeia,
  veredito?: VereditoImposto,
  falas?: FalasIdeia,
): ResultadoPlantio {
  const p = s.pessoas;
  const pontos = veredito ? veredito.resultado * 0.25 : aceitacao(s, i, r, def);
  const resultado: 0 | 1 | 2 = veredito?.resultado ?? (pontos > 0.42 ? 2 : pontos > 0.27 ? 1 : 0);
  const prontas = falas?.[resultado] ?? [];
  const frase =
    veredito?.frase ??
    (prontas.length ? prontas[s.rng.inteiro(0, prontas.length - 1)] : fraseReacao(s, i, r, def, resultado));
  const uid = p.uid[i];

  const atual = p.crenca(i, def.crenca);
  if (resultado === 0) {
    // Rejeição forte deixa a pessoa um pouco contra a ideia.
    if (pontos < 0.12) p.definirCrenca(i, def.crenca, Math.min(atual, -0.15 * r.forca));
    p.definirCrenca(i, C.Deus, p.crenca(i, C.Deus) - 0.01);
  } else {
    const f = r.forca * (resultado === 2 ? 1 : 0.5);
    p.definirCrenca(i, def.crenca, Math.max(atual, f));
    for (const [c, v] of def.base) p.definirCrenca(i, c, p.crenca(i, c) + v * f);
    const ot = i * N_TRACOS;
    for (const [t, v] of r.efeito.tracos) {
      if (t === T.Libido && p.idade[i] < 18) continue;
      p.tracos[ot + t] = Math.max(0, Math.min(1, p.tracos[ot + t] + v * f));
    }
    for (const k of def.conhecimentos) {
      // Um costume basta entender. Uma técnica, não: a voz dá a ideia, e as mãos é que descobrem como.
      if (resultado === 2 && SO_ENTENDER.includes(k)) aprenderCostume(s, i, k, frase);
      else {
        const e = i * N_CONHECIMENTOS + k;
        p.entendimento[e] = Math.max(p.entendimento[e], Math.min(0.9, p.entendimento[e] + 0.17 * resultado));
      }
    }
    // A voz só inspira: a pessoa sai com vontade de tentar, e ainda depende dos outros.
    if (resultado === 2) {
      for (const co of r.efeito.costumes ?? []) inspirar(s, i, co);
      for (const co of r.efeito.recusas ?? []) recusar(s, i, co);
    }
    relacaoComAlvo(s, i, r, f);
    // Ideias sobre líder trazem a própria ideia de ter um líder para quem ainda não tinha.
    const grupo = s.grupos[p.bando[i]];
    if (resultado === 2 && /l[íi]der/i.test(r.chave) && grupo && !grupo.lideranca) grupo.lideranca = true;
    // Ouvir uma voz que faz sentido aumenta a crença em Deus.
    p.definirCrenca(i, C.Deus, p.crenca(i, C.Deus) + (resultado === 2 ? 0.04 : 0.015));
    if (resultado === 2 && f >= 0.4) def.crentes.add(uid);
  }
  const verbo = ['rejeitou', 'ficou em dúvida sobre', 'aceitou'][resultado];
  p.registrar(
    i,
    `${s.dataCurta()}: ouviu uma voz (“${r.texto}”) e ${verbo === 'aceitou' ? 'aceitou' : verbo === 'rejeitou' ? 'rejeitou' : 'ficou em dúvida'}.`,
  );
  p.lembrar(i, { tipo: 'deus', texto: `Uma voz me disse: “${r.texto}”`, forca: 0.6, tempo: s.tempo });
  s.eventoPessoal(i, 'ideia', `${p.nomes[i]} ${verbo} a ideia “${r.texto}”.`);
  // Por último: aprender algo novo também deixa um pensamento, e o que vale é a reação à voz.
  s.pensamentosDeus.set(uid, { texto: frase, ate: s.tempo + TEMPO_PENSAMENTO });
  return { uid, resultado, frase };
}

/** Um costume (enterrar os mortos, rezar junto) se entende só de ouvir. */
function aprenderCostume(s: Simulacao, i: number, k: number, frase: string): void {
  // O balão mostra a reação à voz.
  s.aprenderConhecimento(i, k, 'ouviu uma voz explicar', true, frase);
}

/** Verbos que, aceitos com força, levam a pessoa a ir viver com o alvo ("Sigam Ayla", "Sirvam o Bando de Ayla"). */
const SEGUIR = new Set(['seguir', 'servir', 'se submeter a', 'ser leal a']);

function seguirAlvo(s: Simulacao, i: number, r: IdeiaResolvida): void {
  const p = s.pessoas;
  let g = -1;
  let lider = -1;
  if (r.alvoUid !== undefined) {
    lider = p.indiceDoUid(r.alvoUid);
    if (lider < 0 || lider === i) return;
    g = p.bando[lider];
  } else if (r.alvoGrupo !== undefined && s.grupos[r.alvoGrupo]?.ativo) g = r.alvoGrupo;
  if (g < 0) return;
  const grupo = s.grupos[g];
  if (lider >= 0 && grupo.lider !== p.uid[lider]) {
    // Deus apontou alguém: essa pessoa passa a liderar o próprio grupo.
    const nova = !grupo.lideranca;
    grupo.lider = p.uid[lider];
    grupo.lideranca = true;
    if (grupo.nome.startsWith('Família')) grupo.nome = `Bando de ${p.nomes[lider]}`;
    if (nova)
      s.evento(
        'lider',
        `Por uma voz do céu, ${p.nomes[i]} passou a seguir ${p.nomes[lider]}, que agora lidera ${nomeCom(grupo, 'o')}.`,
        [p.uid[lider]],
      );
  }
  if (p.bando[i] !== g) {
    trocarDeGrupo(s, i, g);
    p.registrar(i, `${s.dataCurta()}: foi viver com ${nomeCom(grupo, 'o')}.`);
  }
}

function relacaoComAlvo(s: Simulacao, i: number, r: IdeiaResolvida, f: number): void {
  const p = s.pessoas;
  if (f >= 0.4 && SEGUIR.has(r.verboTexto)) seguirAlvo(s, i, r);
  const sinal = r.val >= 0 ? 1 : -1;
  if (r.alvoUid !== undefined) {
    const u = r.alvoUid;
    switch (r.rel) {
      case 'medo':
        return p.ajustarRelacao(i, u, -0.1 * f, -0.2 * f, 0.1 * f, 0.5 * f);
      case 'respeito':
        return p.ajustarRelacao(i, u, 0.1 * f, 0.2 * f, 0.4 * f);
      case 'raiva':
        return p.ajustarRelacao(i, u, -0.5 * f, -0.3 * f);
      case 'desprezo':
        return p.ajustarRelacao(i, u, -0.3 * f, -0.2 * f, -0.3 * f);
      default:
        return p.ajustarRelacao(i, u, 0.4 * f * sinal, 0.2 * f * sinal);
    }
  }
  if (r.alvoGrupo !== undefined) ajustarRelacaoGrupos(s, p.bando[i], r.alvoGrupo, 0.03 * f * sinal);
}

/** Versão curta da ideia para caber num pensamento ("Inventar a agricultura: fazer..." → "Inventar a agricultura"). */
export function encurtar(t: string, max = 44): string {
  let c = t.split(/[:;]/)[0].trim();
  if (c.length <= max) return c;
  c = c.slice(0, max);
  return c.slice(0, c.lastIndexOf(' ')) + '…';
}

/** "ter medo do fogo" → "vou ter medo do fogo"; "banhar-se no rio" → "vou me banhar no rio"; "nunca comer" → "nunca mais vou comer". */
function vouFazer(acao: string): string {
  const a = acao.replace(/^se /, 'me ').replace(/^(\S+)-se\b/, 'me $1');
  if (a.startsWith('nunca ')) return `nunca mais vou ${a.slice(6)}`;
  if (a.startsWith('não ')) return `não vou ${a.slice(4)}`;
  return `vou ${a}`;
}

/** O que a pessoa pensa ao ouvir a ideia. */
function fraseReacao(s: Simulacao, i: number, r: IdeiaResolvida, def: DefIdeia, resultado: number): string {
  const p = s.pessoas;
  const rng = s.rng;
  const curta = encurtar(r.pensamento);
  const min = curta.charAt(0).toLowerCase() + curta.slice(1);
  const pegar = (l: string[]) => l[rng.inteiro(0, l.length - 1)];
  // A ideia é uma ação ("ter medo do fogo") ou uma afirmação ("o sol é o pai de todos")?
  const acao = r.verboTexto !== '' || r.alvoTexto === '' ? true : !ehAfirmacao(r.pensamento);
  const vou = vouFazer(min);
  if (resultado === 2) {
    if (!acao)
      return pegar([
        `${curta}... Sempre senti que era assim.`,
        `${curta}. Agora eu entendo!`,
        `Uma voz me disse que ${min}. É verdade!`,
      ]);
    if (p.felicidade[i] < 0.3 || p.comida[i] < 30) return `Não tenho mais nada a perder... ${vou}.`;
    if (p.crenca(i, C.Deus) > 0.4) return `É Deus falando comigo! ${maiuscula(vou)}.`;
    return pegar([
      `${curta}... Como não pensei nisso antes?`,
      `É isso! A partir de hoje ${vou}.`,
      `Uma voz me disse pra ${min}. Faz sentido.`,
    ]);
  }
  if (resultado === 1)
    return acao
      ? pegar([
          `${curta}? Talvez... vou pensar nisso.`,
          `Hmm... ${min}? Pode ser.`,
          `${curta}? Não sei não...`,
        ])
      : pegar([`${curta}? Será?`, `Hmm... será que ${min}?`, `${curta}? Não sei não...`]);
  // Rejeitou: tenta achar o motivo mais forte.
  const conflito = crencaQueConflita(s, i, def);
  if (conflito) return `${curta}? Mas ${conflito}... não.`;
  const contra = motivoPratico(def);
  if (contra) return `${curta}? Mas ${contra}... não.`;
  if (p.traco(i, T.Teimosia) > 0.65) return 'Ninguém vai me dizer o que pensar.';
  if (p.traco(i, T.Fe) < 0.3 && p.crenca(i, C.Deus) <= 0.1) return 'Vozes na minha cabeça? Bobagem.';
  if (p.traco(i, T.Tradicao) > 0.65) return `${curta}? Não é assim que os antigos faziam.`;
  return pegar([
    `${curta}? Isso não faz sentido pra mim.`,
    `${curta}? Que ideia estranha... não.`,
    'Não. Melhor esquecer isso.',
  ]);
}

/** Crença da pessoa que vai contra a ideia (em minúsculas), se houver. */
function crencaQueConflita(s: Simulacao, i: number, def: DefIdeia): string {
  const p = s.pessoas;
  let melhor = '';
  let maior = 0.15;
  for (const [c, v] of def.base) {
    const minha = p.crenca(i, c);
    const choque = -Math.sign(v) * minha;
    if (choque > maior) {
      maior = choque;
      const t = s.crencas.texto(c);
      melhor =
        minha > 0
          ? t.charAt(0).toLowerCase() + t.slice(1)
          : `não acho que ${t.charAt(0).toLowerCase() + t.slice(1)}`;
    }
  }
  return melhor;
}

/** Ações de que a pessoa depende e que a ideia atrapalha. */
const PRATICO: [Acao, string][] = [
  [Acao.FazerFogo, 'o fogo me aquece'],
  [Acao.Aquecer, 'o fogo me aquece'],
  [Acao.Cacar, 'eu preciso caçar para comer'],
  [Acao.Pescar, 'o peixe me alimenta'],
  [Acao.Coletar, 'eu preciso colher para comer'],
  [Acao.Comer, 'eu preciso comer'],
  [Acao.Beber, 'eu preciso de água'],
  [Acao.Dormir, 'eu preciso dormir'],
  [Acao.Conversar, 'eu gosto de conversar'],
  [Acao.CuidarFilho, 'eu cuido dos meus filhos'],
  [Acao.Plantar, 'a roça me dá comida'],
];

function motivoPratico(def: DefIdeia): string {
  let pior = -0.05;
  let txt = '';
  for (const [a, t] of PRATICO) {
    if (def.acoes[a] < pior) {
      pior = def.acoes[a];
      txt = t;
    }
  }
  return txt;
}

/** Soma na vontade de cada ação o que as ideias da pessoa pedem. */
function pesarAcoes(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const oa = i * N_ACOES;
  p.pesoAcao.fill(0, oa, oa + N_ACOES);
  const oc = i * MAX_CRENCAS;
  for (let k = 0; k < MAX_CRENCAS; k++) {
    const def = s.ideias.get(p.crencaId[oc + k]);
    if (!def) continue;
    const f = p.crencaForca[oc + k];
    if (Math.abs(f) < 0.05) continue;
    // Quem é contra a ideia tende ao contrário, mas com metade da força.
    const peso = f > 0 ? f : f * 0.5;
    for (let a = 0; a < N_ACOES; a++) if (def.acoes[a] !== 0) p.pesoAcao[oa + a] += def.acoes[a] * peso;
    // Quem acredita forte quer falar disso.
    if (f > 0.5) p.pesoAcao[oa + Acao.Conversar] += 0.08 * f;
  }
  for (const a of VITAIS) if (p.pesoAcao[oa + a] < PISO_VITAL) p.pesoAcao[oa + a] = PISO_VITAL;
}

/**
 * Uma vez por dia: recalcula o peso das ações de quem acredita em ideias, reforça as crenças
 * básicas ligadas a elas, ajuda a entender os conhecimentos que elas ensinam e avisa quando
 * uma pessoa marcada passa a acreditar de verdade.
 */
export function efeitosDiarios(s: Simulacao): void {
  if (s.ideias.size === 0) return;
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    pesarAcoes(s, i);
    const oc = i * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const def = s.ideias.get(p.crencaId[oc + k]);
      if (!def) continue;
      const f = p.crencaForca[oc + k];
      if (Math.abs(f) < 0.05) continue;
      if (f > 0.3) {
        for (const [c, v] of def.base) p.definirCrenca(i, c, p.crenca(i, c) + v * f * 0.01);
        if (def.costumes && f > 0.45 && !p.vontade[i] && s.rng.chance(0.2 * f))
          inspirar(s, i, def.costumes[s.rng.inteiro(0, def.costumes.length - 1)]);
        for (const kk of def.conhecimentos) {
          if (p.sabe(i, kk)) continue;
          const o = i * N_CONHECIMENTOS + kk;
          if (p.entendimento[o] < 0.6) p.entendimento[o] += 0.03 * f;
          // Quem acredita de verdade uma hora resolve tentar.
          if (!SO_ENTENDER.includes(kk) && f > 0.45 && s.rng.chance(0.04 * f * p.traco(i, T.Curiosidade)))
            tentarPorConta(s, i, kk, def.crenca, maiuscula(def.texto));
        }
      }
      const uid = p.uid[i];
      if (f >= 0.4 && !def.crentes.has(uid)) {
        def.crentes.add(uid);
        s.eventoPessoal(i, 'ideia', `${p.nomes[i]} passou a acreditar: “${maiuscula(def.texto)}”.`);
      } else if (f < 0.2) def.crentes.delete(uid);
    }
  }
  // Limpa quem morreu da contagem.
  for (const def of s.ideias.values()) for (const u of def.crentes) if (!s.vive(u)) def.crentes.delete(u);
}

/** Quantas pessoas vivas acreditam em cada ideia (para a tela). */
export function resumoIdeias(s: Simulacao): { texto: string; crentes: number }[] {
  return [...s.ideias.values()]
    .map((d) => ({ texto: maiuscula(d.texto), crentes: d.crentes.size }))
    .sort((a, b) => b.crentes - a.crentes);
}
