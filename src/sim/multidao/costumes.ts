/**
 * Os costumes de quem vive longe da câmera. O que se espalha, se recusa e se perde usa as mesmas
 * contas de quem vive por inteiro; só o nascer de um costume e os ofícios são contados por chance,
 * medida na simulação completa.
 */
import { DIAS_POR_ANO, SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { Bem, BENS, Co, COSTUMES, DE_METAL, N_COSTUMES, N_FEITOS, N_PRONTOS } from '../../shared/costumes';
import {
  adotar,
  CRIA,
  espalhar,
  type Gente,
  GOSTO,
  jeito,
  praticar,
  SABER_DO_BEM,
  virarCostume,
  VONTADE,
} from '../cultura/costumes';
import { K } from '../cultura/conhecimentos';
import { dist } from '../mundo/geo';
import { T } from '../pessoas/tracos';
import type { Simulacao } from '../simulacao';
import { nomeCom, type Grupo } from '../social/grupos';
import type { Multidao, Resumo } from './multidao';
import { comPessoa } from './trazer';

const ANO = SEGUNDOS_POR_ANO;

/** Um número fixo de cada pessoa e traço, em torno de zero: quem é teimoso hoje é teimoso amanhã. */
function sina(uid: number, t: number): number {
  let h = Math.imul(uid ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(t + 1, 0xc2b2ae35);
  let soma = 0;
  for (let k = 0; k < 3; k++) {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h ^= h >>> 13;
    soma += (h >>> 0) / 4294967296;
  }
  // Três sorteios somados já lembram uma curva normal.
  return (soma - 1.5) * 2;
}

/** De cada vontade de tentar, quantas acham ocasião e dão certo (medido na simulação completa). */
const VINGA = 0.75;

/** O que se vê ao negociar com outro povo, e por isso viaja mais depressa. */
const DE_NEGOCIO = new Set<number>([Co.Fiado, Co.Marca, Co.Dinheiro]);

const COMO: Record<Co, string> = {
  [Co.Presente]: 'deu uma coisa a alguém sem pedir nada em troca',
  [Co.Troca]: 'ofereceu uma coisa por outra',
  [Co.Fiado]: 'deixou alguém levar agora e pagar depois',
  [Co.Marca]: 'riscou num osso o que cada um deve',
  [Co.Meu]: 'disse a todos o que era seu',
  [Co.Heranca]: 'decidiu que o que é seu vai ficar para os filhos',
  [Co.Oficio]: 'viu que pagam bem pelo que faz e passou a viver disso',
  [Co.Aprendiz]: 'chamou uma criança para aprender o que sabe fazer',
  [Co.Feira]: 'combinou com os vizinhos um dia certo para trocar',
  [Co.Dinheiro]: 'pagou com algo que todo mundo quer',
  [Co.Historias]: 'contou em volta do fogo o que viveu, e todos pararam para ouvir',
  [Co.Festa]: 'chamou todos para dançar em volta do fogo e disse: todo ano, neste dia',
  [Co.Casamento]: 'prometeu na frente de todos viver com quem ama',
  [Co.Conselho]: 'juntou os mais ouvidos para decidirem em conjunto',
  [Co.Mercador]: 'passou a viver de levar coisas de um povo a outro',
  [Co.Moeda]: 'bateu pedacinhos de cobre todos iguais para pagar com eles',
  [Co.Escola]: 'juntou as crianças para ensinar todas de uma vez',
};

/** Pessoas do resumo, do jeito que as contas dos costumes as veem. */
function comoGente(s: Simulacao, r: Resumo): Gente {
  const m = s.multidao;
  const traco = (q: number, t: number) =>
    Math.max(0, Math.min(1, r.tracos[t] + sina(m.uid[q], t) * r.desvio));
  return {
    quem: r.gente,
    segue: m.segue,
    recusa: m.recusa,
    idade: (q) => (s.tempo - m.nasc[q]) / ANO,
    jeito: (q, c) => jeito((t) => traco(q, t), c),
    conformismo: (q) => traco(q, T.Conformismo),
  };
}

/** Conta `dt` anos dos costumes do povo. */
export function viverCostumes(s: Simulacao, grupo: Grupo, r: Resumo, dt: number, vizinhos: Grupo[]): void {
  const { multidao: m, rng } = s;
  const g = comoGente(s, r);
  espalhar(s, grupo, g, dt);
  virarCostume(s, grupo, false);
  const adultos = r.gente.filter((q) => g.idade(q) >= 16);
  if (!adultos.length) return;
  const f = grupo.seguem;
  const trocam = vizinhos.filter((o) => (o.seguem[Co.Troca] ?? 0) > 0.1);
  const casa = grupo.feira >= 0 ? s.grupos[grupo.feira] : undefined;
  if (casa && (!casa.ativo || dist(casa.x, casa.z, grupo.x, grupo.z) > 450)) grupo.feira = -1;

  // O que se pratica segue vivo.
  for (let c = 0; c < N_COSTUMES; c++) {
    const n = (f[c] ?? 0) * adultos.length;
    if (n < 1 || (c === Co.Feira && grupo.feira < 0) || (c === Co.Aprendiz && !(f[Co.Oficio] > 0))) continue;
    if (rng.chance(1 - Math.exp(-n * 0.8 * dt))) praticar(s, grupo.id, c);
  }

  const cria = (q: number) =>
    r.tracos[T.Criatividade] +
      r.tracos[T.Abertura] +
      (sina(m.uid[q], T.Criatividade) + sina(m.uid[q], T.Abertura)) * r.desvio >
    CRIA;
  // O que ninguém daqui faz: nasce de alguém, ou vem de um vizinho.
  const situacao = (c: Co): number => {
    switch (c) {
      case Co.Troca:
        return Math.min(1.5, adultos.length / 12 + trocam.length * 0.2);
      case Co.Feira:
        return Math.min(4, trocam.length * 1.3);
      case Co.Meu:
        return grupo.aldeia ? 1.5 : 0.5;
      case Co.Heranca:
        return grupo.aldeia ? 1 : 0.5;
      case Co.Oficio:
        // Leva anos até alguém fazer bem feito e ver que pagam por isso.
        return Math.min(1, adultos.length / 30) * 0.4;
      case Co.Escola:
        return adultos.length > 10 ? 1 : 0;
      case Co.Marca:
        // Quem levou calote também pensa nisso, não só quem gosta de novidade.
        return 4;
      case Co.Dinheiro:
        return Math.min(3, trocam.length);
      case Co.Festa:
        return adultos.length >= 6 ? r.fartura : 0;
      case Co.Conselho:
        return grupo.lideranca && adultos.length >= 8 ? 1 : 0;
      case Co.Mercador:
        return Math.min(2, trocam.length * 0.5);
      case Co.Moeda:
        return adultos.some((q) => m.sabeDe(q, K.Cobre)) ? 1.5 : 0;
      default:
        return 1;
    }
  };
  for (let c = 0; c < N_COSTUMES; c++) {
    if ((f[c] ?? 0) > 0) continue;
    const vez = situacao(c);
    if (!vez) continue;
    const requer = COSTUMES[c].requer;
    const podem = adultos.filter(
      (q) =>
        !(m.recusa[q] & (1 << c)) &&
        requer.every((k) => m.segue[q] & (1 << k)) &&
        g.jeito(q, c) > GOSTO &&
        cria(q),
    );
    if (podem.length && rng.chance(1 - Math.exp(-VONTADE[c] * VINGA * vez * podem.length * dt))) {
      const q = podem[rng.inteiro(0, podem.length - 1)];
      comPessoa(s, q, (i) => adotar(s, i, c, COMO[c as Co], true));
      if (c === Co.Feira && trocam.length) combinar(s, grupo, trocam[rng.inteiro(0, trocam.length - 1)]);
      continue;
    }
    // Quem viaja vê como os outros vivem.
    for (const o of vizinhos) {
      const deles = o.seguem[c] ?? 0;
      if (deles < 0.15) continue;
      const perto = 1 - dist(o.x, o.z, grupo.x, grupo.z) / 500;
      if (!rng.chance(1 - Math.exp(-(DE_NEGOCIO.has(c) ? 0.9 : 0.3) * deles * perto * dt))) continue;
      const q = adultos[rng.inteiro(0, adultos.length - 1)];
      const sabe = m.segue[q] | m.recusa[q];
      if (!requer.every((k) => sabe & (1 << k)) || m.recusa[q] & (1 << c)) continue;
      const v = g.jeito(q, c) + rng.normal() * 0.09;
      if (v > 0.47) m.segue[q] |= 1 << c;
      else if (v < 0.36) m.recusa[q] |= 1 << c;
    }
  }
  if ((f[Co.Feira] ?? 0) > 0 && grupo.feira < 0 && trocam.length && rng.chance(1 - Math.exp(-0.8 * dt)))
    combinar(s, grupo, trocam[rng.inteiro(0, trocam.length - 1)]);
  if ((f[Co.Festa] ?? 0) > 0 && grupo.festa < 0) grupo.festa = rng.inteiro(0, DIAS_POR_ANO - 1);
  if ((f[Co.Moeda] ?? 0) > 0.3) grupo.moeda = DE_METAL;
  oficios(s, grupo, r, adultos, dt);
}

function combinar(s: Simulacao, a: Grupo, b: Grupo): void {
  if (a.feira >= 0 && b.feira >= 0) return;
  a.feira = b.feira = a.feira >= 0 ? a.feira : b.feira >= 0 ? b.feira : a.id;
  praticar(s, a.id, Co.Feira);
  praticar(s, b.id, Co.Feira);
}

/** Uns passam a viver do que fazem, outros desistem; quem usa dinheiro junta ou gasta um pouco. */
function oficios(s: Simulacao, grupo: Grupo, r: Resumo, adultos: number[], dt: number): void {
  const { multidao: m, rng } = s;
  let vivem = 0;
  for (const q of adultos) if (m.oficio[q]) vivem++;
  // Só há quem compre de poucos: o resto precisa buscar comida.
  const cabem = Math.max(1, adultos.length * 0.16) * (0.5 + r.fartura * 0.5);
  if (grupo.moeda < 0 && (grupo.seguem[Co.Dinheiro] ?? 0) > 0) grupo.moeda = 0;
  for (const q of adultos) {
    const b = m.segue[q];
    if (m.oficio[q]) {
      if (rng.chance(1 - Math.exp(-(vivem > cabem ? 0.5 : 0.06) * dt))) {
        m.oficio[q] = 0;
        vivem--;
      }
    } else if (b & (1 << Co.Oficio) && vivem < cabem && rng.chance(1 - Math.exp(-0.35 * dt))) {
      const l: Bem[] = [];
      for (let k = 0; k < N_PRONTOS; k++) if (m.sabeDe(q, SABER_DO_BEM[k])) l.push(k);
      if (!l.length) continue;
      m.oficio[q] = l[rng.inteiro(0, l.length - 1)] + 1;
      vivem++;
    }
    if (b & (1 << Co.Dinheiro) && m.sabeDe(q, K.Ferramenta) && rng.chance(1 - Math.exp(-2 * dt)))
      m.contas[q] = Math.max(0, Math.min(60, m.contas[q] + rng.inteiro(-3, m.oficio[q] ? 6 : 4)));
  }
}

/** O que era de quem morreu longe da câmera. */
export function repartirNoResumo(s: Simulacao, q: number): void {
  const { multidao: m } = s;
  if (!m.contas[q] || !(m.segue[q] & (1 << Co.Heranca))) return;
  const uid = m.uid[q];
  const l = m.resumos.get(m.grupo[q])!.gente.filter((f) => m.mae[f] === uid || m.pai[f] === uid);
  for (const f of l) m.contas[f] = Math.min(60000, m.contas[f] + Math.floor(m.contas[q] / l.length));
}

/** Os costumes da pessoa i vão para o registro q. */
export function guardarCostumes(s: Simulacao, i: number, q: number): void {
  const { pessoas: p, multidao: m } = s;
  m.segue[q] = p.segue[i];
  m.recusa[q] = p.recusa[i];
  m.oficio[q] = p.oficio[i];
  m.contas[q] = p.contas[i];
}

/** E voltam. Quem passou a viver de um ofício enquanto ninguém via já tem prática nele. */
export function trazerCostumes(s: Simulacao, m: Multidao, q: number, i: number): void {
  const { pessoas: p, rng } = s;
  p.segue[i] = m.segue[q];
  p.recusa[i] = m.recusa[q];
  p.contas[i] = m.contas[q];
  const b = m.oficio[q] - 1;
  if (b >= 0 && p.oficio[i] !== b + 1) {
    const o = i * N_FEITOS + b;
    p.pratica[o] = Math.max(p.pratica[o], rng.entre(0.35, 0.8));
    p.estoque[i * N_PRONTOS + b] = rng.inteiro(1, 4);
    p.vendas[i] = 3;
    p.registrar(
      i,
      `${s.dataCurta()}: vive de fazer ${BENS[b].varios} ${nomeCom(s.grupos[p.bando[i]], 'no')}.`,
    );
  }
  p.oficio[i] = b + 1;
}
