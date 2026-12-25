import { dist } from '../mundo/geo';
import type { Simulacao } from '../simulacao';
import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { Acao, Fase } from '../pessoas/pessoas';
import { C } from '../cultura/crencas';
import { ajustarRelacaoGrupos, nomeCom } from './grupos';

/** Dois povos em guerra. */
export interface Guerra {
  a: number;
  b: number;
  desde: number;
  motivo: string;
  /** Mortos de cada lado. */
  mortesA: number;
  mortesB: number;
  /** Quando foi o último ataque (ou a declaração). */
  ultimo: number;
}

/** Um grupo de guerreiros a caminho (ou no meio) de um ataque. */
export interface Ataque {
  de: number;
  contra: number;
  inicio: number;
  /** Quando chegaram no lugar (0 = ainda a caminho). */
  chegou: number;
  /** uids de quem foi atacar. */
  lutadores: number[];
  mortesDe: number;
  mortesContra: number;
  saque: number;
  queimadas: number;
  /** Povos aliados que correram para defender. */
  ajuda: number[];
}

/** alvoRecurso de quem já está voltando para casa. */
export const VOLTANDO = -2;
/** Tempo máximo de luta dentro de uma aldeia (segundos). */
const DURACAO_LUTA = 110;

export function guerraEntre(s: Simulacao, a: number, b: number): Guerra | undefined {
  return s.guerras.find((g) => (g.a === a && g.b === b) || (g.a === b && g.b === a));
}

export function emGuerra(s: Simulacao, a: number, b: number): boolean {
  return guerraEntre(s, a, b) !== undefined;
}

export function guerrasDe(s: Simulacao, g: number): Guerra[] {
  return s.guerras.filter((w) => w.a === g || w.b === g);
}

export function declararGuerra(s: Simulacao, a: number, b: number, motivo: string): Guerra {
  const w: Guerra = { a, b, desde: s.tempo, motivo, mortesA: 0, mortesB: 0, ultimo: s.tempo };
  s.guerras.push(w);
  return w;
}

export function acabarGuerra(s: Simulacao, w: Guerra): void {
  const k = s.guerras.indexOf(w);
  if (k >= 0) s.guerras.splice(k, 1);
}

/** Alguém matou alguém de outro povo: conta na guerra e no ataque, se houver. */
export function contarBaixa(s: Simulacao, morto: number, assassino: number): void {
  const p = s.pessoas;
  const [m, a] = [p.bando[morto], p.bando[assassino]];
  const w = guerraEntre(s, m, a);
  if (w) {
    if (w.a === m) w.mortesA++;
    else w.mortesB++;
  }
  for (const at of s.ataques) {
    if (!at.chegou) continue;
    if (at.lutadores.includes(p.uid[morto])) at.mortesDe++;
    else if (at.lutadores.includes(p.uid[assassino])) at.mortesContra++;
  }
}

/** Soma os mortos de um ataque contado em resumo; `g` é um dos lados. */
export function ajustarBaixas(w: Guerra, g: number, nossos: number, deles: number): void {
  w.mortesA += w.a === g ? nossos : deles;
  w.mortesB += w.a === g ? deles : nossos;
}

/** O ataque de que i participa (atacando ou defendendo), se houver. */
export function ataqueDe(s: Simulacao, i: number): Ataque | undefined {
  const p = s.pessoas;
  return s.ataques.find(
    (a) => a.lutadores.includes(p.uid[i]) || (a.contra === p.alvoRecurso[i] && a.chegou > 0),
  );
}

/** Uma vez por segundo de jogo: ataques terminam quando ninguém mais está lutando ou demora demais. */
export function passoAtaques(s: Simulacao): void {
  if (!s.ataques.length) return;
  const p = s.pessoas;
  for (const at of [...s.ataques]) {
    let ativos = 0;
    for (const u of at.lutadores) {
      const i = p.indiceDoUid(u);
      if (i < 0 || !p.vivo[i] || p.acao[i] !== Acao.Atacar || p.fase[i] === Fase.Livre) continue;
      if (p.alvoRecurso[i] !== VOLTANDO) ativos++;
    }
    const cansou = at.chegou ? s.tempo - at.chegou > DURACAO_LUTA : s.tempo - at.inicio > 520;
    if (ativos && !cansou) continue;
    s.ataques.splice(s.ataques.indexOf(at), 1);
    if (at.chegou) contarAtaque(s, at);
  }
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O ataque acabou: o que aconteceu vai para o diário e muda o que cada povo sente. */
function contarAtaque(s: Simulacao, at: Ataque): void {
  const p = s.pessoas;
  const [de, contra] = [s.grupos[at.de], s.grupos[at.contra]];
  const venceu = at.saque > 0 || at.queimadas > 0 || at.mortesContra > at.mortesDe;
  const feitos: string[] = [];
  if (at.mortesContra) feitos.push(`mataram ${plural(at.mortesContra, 'pessoa', 'pessoas')}`);
  if (at.saque > 5) feitos.push('levaram comida');
  if (at.queimadas) feitos.push(`queimaram ${plural(at.queimadas, 'casa', 'casas')}`);
  const perdas = at.mortesDe ? ` Perderam ${plural(at.mortesDe, 'guerreiro', 'guerreiros')}.` : '';
  const quem = plural(at.lutadores.length, 'guerreiro', 'guerreiros');
  const ajuda = at.ajuda.length
    ? ` ${juntar(at.ajuda.map((a, k) => nomeCom(s.grupos[a], k ? 'o' : 'O')))} ${at.ajuda.length > 1 ? 'correram' : 'correu'} para ajudar.`
    : '';
  s.evento(
    'guerra',
    venceu
      ? `${quem} ${nomeCom(de, 'do')} atacaram ${nomeCom(contra, 'o')}: ${juntar(feitos)}.${perdas}${ajuda}`
      : `${nomeCom(contra, 'O')} resistiu ao ataque de ${quem} ${nomeCom(de, 'do')}.${perdas}${ajuda}`,
    at.lutadores.slice(0, 1),
  );
  ajustarRelacaoGrupos(s, at.de, at.contra, -0.12);
  const chefe = p.indiceDoUid(de.lider);
  if (chefe >= 0) p.status[chefe] = Math.max(0, Math.min(100, p.status[chefe] + (venceu ? 15 : -20)));
  const vencedor = p.indiceDoUid(contra.lider);
  if (vencedor >= 0 && !venceu) p.status[vencedor] = Math.min(100, p.status[vencedor] + 15);
  // Quem foi atacado passa a temer estranhos e a confiar mais nos seus.
  for (const i of s.membros[at.contra]) {
    if (p.idade[i] < 5) continue;
    p.definirCrenca(i, C.EstranhosPerigosos, p.crenca(i, C.EstranhosPerigosos) + 0.12);
    p.definirCrenca(i, C.TriboPrimeiro, p.crenca(i, C.TriboPrimeiro) + 0.06);
    p.registrar(i, `${s.dataCurta()}: viveu o ataque ${nomeCom(de, 'do')}.`);
  }
}

function juntar(l: string[]): string {
  if (!l.length) return 'espalharam o medo';
  return l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

/** Uma vez por dia: rixas esfriam com o tempo e guerras sem luta são esquecidas. */
export function rotinaGuerras(s: Simulacao): void {
  for (const [k, v] of s.relGrupos)
    // O que já quase não se sente deixa de ser lembrado.
    if (Math.abs(v) < 0.004) s.relGrupos.delete(k);
    else s.relGrupos.set(k, v * 0.996);
  for (const w of [...s.guerras]) {
    const [a, b] = [s.grupos[w.a], s.grupos[w.b]];
    if (!a.ativo || !b.ativo) {
      acabarGuerra(s, w);
      continue;
    }
    const longe = dist(a.x, a.z, b.x, b.z) > 800;
    if (!longe && s.tempo - w.ultimo < SEGUNDOS_POR_ANO * 1.5) continue;
    acabarGuerra(s, w);
    s.evento('guerra', `A guerra entre ${nomeCom(a, 'o')} e ${nomeCom(b, 'o')} foi ficando para trás.`);
  }
}
