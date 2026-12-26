/**
 * O que as pessoas fazem quando convivem de jeitos novos: fazer coisas para os outros, trocar, dever,
 * presentear, contar histórias, ensinar em roda e ir à feira. Quem ainda não tem o costume só tenta se
 * a situação pedir e se for do jeito dela; o outro lado pode dizer não.
 */
import { acharLote } from '../../mundo/urbe';
import { SEGUNDOS_POR_DIA } from '../../../shared/calendario';
import { Bem, BENS, Co, CONTAS, DE_METAL, N_FEITOS, N_PRONTOS } from '../../../shared/costumes';
import { M } from '../../../shared/materiais';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from '../../cultura/conhecimentos';
import {
  adotar,
  emFesta,
  jeitoDe,
  mostrar,
  ousa,
  passarCostume,
  praticar,
  quantoSeguem,
  recusa,
  SABER_DO_BEM,
  segue,
  tomarOficio,
} from '../../cultura/costumes';
import { experiencia, podeAprender } from '../../cultura/descobertas';
import { TipoConstrucao } from '../../mundo/construcoes';
import { dist, leste, rumoAte } from '../../mundo/geo';
import { guardarCarga } from '../../obras';
import { Acao, Fase, Lamina, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import { chaveGrupos, praiaPerto } from '../../social/aldeias';
import { ajustarRelacaoGrupos, nomeCom, relacaoGrupos } from '../../social/grupos';
import { emGuerra } from '../../social/guerras';
import type { Contexto } from '../contexto';
import { acharFonte, chegarNaFonte, colher, irBuscar, precisaParar, Tarefa } from '../oficio';
import {
  alvoValido,
  distancia,
  envolver,
  fazerAqui,
  irAPessoa,
  irPara,
  irParaAcampamento,
  irParaOutroGrupo,
  terminar,
} from '../util';
import { fogoDaRoda, horaDaRoda, sentarNaRoda } from './sobrevivencia';
import { type DefAcao, falta, frase, IMPOSSIVEL } from './tipos';

const DIA = SEGUNDOS_POR_DIA;

/** De cada quantos dias é a feira. */
const FEIRA_A_CADA = 8;
/** Até onde se vai para ela. */
const LONGE_FEIRA = 450;
/** Uma conta vale isto em comida. */
const VALE_CONTA = BENS[Bem.Contas].vale;
/** Prontos que alguém guarda antes de parar de fazer mais. */
const CHEIO = 7;

const DORME = (s: Simulacao, j: number) =>
  s.pessoas.acao[j] === Acao.Dormir && s.pessoas.fase[j] === Fase.Fazendo;
const LUTA = new Set<number>([Acao.Brigar, Acao.Matar, Acao.Fugir, Acao.Atacar, Acao.Guerrear, Acao.Vingar]);

/** Pode parar o que faz para dar atenção a alguém? */
function livre(s: Simulacao, j: number): boolean {
  const p = s.pessoas;
  const a = p.acao[j];
  return (
    s.encarnado?.uid !== p.uid[j] &&
    (p.fase[j] === Fase.Livre ||
      a === Acao.Descansar ||
      a === Acao.Explorar ||
      a === Acao.IrAFeira ||
      (a === Acao.FazerBem && p.tarefa[j] === Tarefa.Trabalhar))
  );
}

// ---------------------------------------------------------------------------
// Querer e ter
// ---------------------------------------------------------------------------

/** O quanto a pessoa quer um bem pronto: 0 não precisa. */
function quer(s: Simulacao, i: number, b: Bem): number {
  const p = s.pessoas;
  switch (b) {
    case Bem.Ferramenta:
      return p.ferramenta[i] ? 0 : 0.8;
    case Bem.Cobre:
      return p.lamina[i] < Lamina.Cobre && p.idade[i] >= 14 ? 0.6 : 0;
    case Bem.Roupa:
      return p.posses[i * N_FEITOS + b] > 0 ? 0 : s.estacao === 'Inverno' || p.calor[i] < 50 ? 0.9 : 0.4;
    default:
      return p.posses[i * N_FEITOS + b] > 0 ? 0 : 0.7;
  }
}

/** A pessoa passa a usar um bem feito com esta prática. */
function usarBem(s: Simulacao, i: number, b: Bem, pratica: number): void {
  const p = s.pessoas;
  const dura = BENS[b].dura * (0.6 + pratica * 0.8);
  p.posses[i * N_FEITOS + b] = Math.max(p.posses[i * N_FEITOS + b], dura);
  if (b === Bem.Ferramenta || b === Bem.Cobre) {
    p.ferramenta[i] = p.sabe(i, K.Lanca) ? 2 : 1;
    if (b === Bem.Cobre) p.lamina[i] = Math.max(p.lamina[i], Lamina.Cobre);
  }
}

/** Os bens na mão de um: gasta um da reserva. */
const tirar = (s: Simulacao, i: number, b: Bem) => s.pessoas.estoque[i * N_PRONTOS + b]--;
const tem = (s: Simulacao, i: number, b: Bem) => s.pessoas.estoque[i * N_PRONTOS + b];

/** Confia o bastante para negociar? */
function confia(s: Simulacao, i: number, j: number, folga = 0): boolean {
  const p = s.pessoas;
  const r = p.relacao(i, p.uid[j]);
  const c = (r >= 0 ? p.relConfianca[r] + p.relAfeto[r] * 0.3 : 0) + (p.bando[i] === p.bando[j] ? 0.2 : 0.08);
  return c + folga > p.traco(i, T.Desconfianca) * 0.5 - 0.12;
}

// ---------------------------------------------------------------------------
// Negociar
// ---------------------------------------------------------------------------

/** Com o que se paga. */
const enum Paga {
  /** De 0 a 4: outro bem pronto. */
  Contas = 5,
  Comida = 6,
  Fiado = 7,
}
interface Acordo {
  b: Bem;
  paga: number;
  /** Contas, pontos de comida ou o tamanho da dívida. */
  quanto: number;
  /** Alguém está propondo algo que não é costume dela. */
  novo?: Co;
}

/** O que `c` compraria de `v` agora, e como pagaria. */
function acordo(s: Simulacao, c: number, v: number): Acordo | null {
  const p = s.pessoas;
  let b = -1;
  let vontade = 0;
  for (let k = 0; k < N_PRONTOS; k++) {
    if (!tem(s, v, k)) continue;
    const q = quer(s, c, k);
    if (q > vontade) [b, vontade] = [k, q];
  }
  const fome = p.comida[c] < 55 && p.carregando[c] < 15 && p.carregando[v] >= 45;
  if (fome && falta(p.comida[c]) > vontade) b = Bem.Comida;
  if (b < 0) return null;
  // O ganancioso cobra mais; de quem se gosta, menos.
  const preco =
    (b === Bem.Comida ? 30 : BENS[b].vale) *
    (0.85 + p.traco(v, T.Ganancia) * 0.4 - Math.max(0, p.afeto(v, p.uid[c])) * 0.2);
  const contas = Math.max(1, Math.ceil(preco / VALE_CONTA));
  if (p.contas[c] >= contas && segue(s, c, Co.Dinheiro) && segue(s, v, Co.Dinheiro))
    return { b, paga: Paga.Contas, quanto: contas };
  for (let k = 0; k < N_PRONTOS; k++)
    if (k !== b && tem(s, c, k) && quer(s, v, k) > 0) {
      const r = BENS[k].vale / preco;
      if (r > 0.45 && r < 2.2) return { b, paga: k, quanto: 1 };
    }
  if (b !== Bem.Comida && p.carregando[c] >= preco * 0.7) {
    const come = p.oficio[v] > 0 || p.comida[v] < 80 || p.carregando[v] < 20;
    if (come) return { b, paga: Paga.Comida, quanto: Math.min(preco, p.carregando[c]) };
  }
  // Não tem nada que o outro queira. Uns prometem; outros oferecem o que todo mundo acha bonito.
  if (p.contas[c] >= contas && !recusa(s, v, Co.Dinheiro) && !recusa(s, c, Co.Dinheiro)) {
    const costume = segue(s, c, Co.Dinheiro);
    if (costume || ousa(s, c, Co.Dinheiro))
      return { b, paga: Paga.Contas, quanto: contas, novo: Co.Dinheiro };
  }
  if (!p.deve[c] && !recusa(s, v, Co.Fiado) && confia(s, v, c, -0.12)) {
    if (segue(s, v, Co.Fiado)) return { b, paga: Paga.Fiado, quanto: preco };
    if (ousa(s, v, Co.Fiado)) return { b, paga: Paga.Fiado, quanto: preco, novo: Co.Fiado };
  }
  return null;
}

/** O melhor que a pessoa que está decidindo achou em volta (vale só até ela começar). */
const achado = { i: -1, tick: -1, j: -1, compra: false, pagar: false };

/** Hoje é dia da feira de que o povo g participa? */
export function diaDeFeira(s: Simulacao, g: number): boolean {
  const f = s.grupos[g]?.feira ?? -1;
  return f >= 0 && Math.floor(s.tempo / DIA) % FEIRA_A_CADA === f % FEIRA_A_CADA;
}

/** Já dá para pagar o que deve? */
function podePagar(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  if (!p.deve[i]) return false;
  if (p.contas[i] * VALE_CONTA >= p.deve[i] && segue(s, i, Co.Dinheiro)) return true;
  return p.carregando[i] >= p.deve[i] && p.comida[i] > 45;
}

export const negociar: DefAcao = {
  nome: ['Indo negociar', 'Negociando'],
  idadeMin: 14,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (s.ehNoite || c.n <= 1) return IMPOSSIVEL;
    if (podePagar(s, i)) {
      const j = p.indiceDoUid(p.deveA[i]);
      if (j >= 0 && p.bando[j] === p.bando[i] && distancia(s, i, j) < 200) {
        Object.assign(achado, { i, tick: s.tick, j, compra: false, pagar: true });
        return 0.6 + p.traco(i, T.Lealdade) * 0.5 - p.traco(i, T.Desonestidade) * 0.45;
      }
    }
    const costume = segue(s, i, Co.Troca);
    if (!costume) {
      // Nunca trocou: só pensa nisso quem gosta de novidade, e só de vez em quando.
      if (!ousa(s, i, Co.Troca)) return IMPOSSIVEL;
    } else if (!s.rng.chance(0.5)) return IMPOSSIVEL;
    achado.j = -1;
    for (let k = 0; k < c.n; k++) {
      const j = c.viz[k];
      if (j === i || p.idade[j] < 14 || DORME(s, j) || LUTA.has(p.acao[j])) continue;
      if (recusa(s, j, Co.Troca) || s.encarnado?.uid === p.uid[j]) continue;
      if (p.bando[j] !== p.bando[i] && emGuerra(s, p.bando[i], p.bando[j])) continue;
      const compra = acordo(s, i, j) !== null;
      if (!compra && !acordo(s, j, i)) continue;
      if (!confia(s, i, j)) continue;
      Object.assign(achado, { i, tick: s.tick, j, compra, pagar: false });
      break;
    }
    if (achado.j < 0) return IMPOSSIVEL;
    return (
      (costume ? 0.75 : 0.9) +
      (p.oficio[i] ? 0.15 : 0) +
      p.traco(i, T.Extroversao) * 0.12 +
      (diaDeFeira(s, p.bando[i]) ? 0.25 : 0)
    );
  },
  iniciar: (s, i) => {
    if (achado.i !== i || achado.tick !== s.tick || achado.j < 0) return false;
    // 1 = vende, 2 = compra, 3 = paga o que deve, 0 = foi chamado.
    s.pessoas.alvoRecurso[i] = achado.pagar ? 3 : achado.compra ? 2 : 1;
    irAPessoa(s, i, achado.j, 1.7);
    return true;
  },
  chegar: (s, i) => {
    const j = alvoValido(s, i);
    if (j < 0 || DORME(s, j)) return terminar(s, i);
    fazerAqui(s, i, 7);
    if (livre(s, j)) {
      const f = s.pessoas.acao[j] === Acao.IrAFeira;
      envolver(s, j, Acao.Negociar, i, 7.5);
      s.pessoas.alvoRecurso[j] = f ? -2 : 0;
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    const j = alvoValido(s, i);
    if (j >= 0) p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const papel = p.alvoRecurso[i];
    if (j >= 0 && distancia(s, i, j) < 6) {
      if (papel === 3) pagar(s, i, j);
      else if (papel > 0) fechar(s, i, j, papel === 2);
    }
    terminar(s, i);
    // Quem estava na feira segue nela.
    if (papel === -2) ficarNaFeira(s, i);
  },
  pensar: (s, i, indo, alvo) => {
    const papel = s.pessoas.alvoRecurso[i];
    if (papel === 3)
      return indo ? `Devo a ${alvo}. Hoje eu pago.` : `Aqui está, ${alvo}. Não devo mais nada.`;
    if (papel === 1) return indo ? `${alvo} pode querer o que eu fiz.` : `Olha bem, ${alvo}: está bem feito.`;
    if (papel === 2)
      return indo
        ? `${alvo} tem o que eu preciso. O que será que quer em troca?`
        : 'E se eu te der isto, você me dá aquilo?';
    return `O que ${alvo || 'essa pessoa'} me oferece vale a pena?`;
  },
};

/** Devolve o que devia. */
function pagar(s: Simulacao, i: number, j: number): void {
  const p = s.pessoas;
  if (!podePagar(s, i)) return;
  if (p.contas[i] * VALE_CONTA >= p.deve[i] && segue(s, i, Co.Dinheiro)) {
    const n = Math.ceil(p.deve[i] / VALE_CONTA);
    p.contas[i] -= n;
    p.contas[j] += n;
  } else {
    p.carregando[i] -= p.deve[i];
    p.carregando[j] += p.deve[i];
  }
  p.deve[i] = p.deveA[i] = 0;
  p.ajustarRelacao(j, p.uid[i], 0.06, 0.18, 0.04);
  p.registrar(i, `${s.dataCurta()}: pagou o que devia a ${p.nomes[j]}.`);
  praticar(s, p.bando[i], Co.Fiado);
  if (segue(s, j, Co.Marca)) praticar(s, p.bando[j], Co.Marca);
  // Quem devia pagou direito: vale a pena confiar.
  mostrar(s, i, Co.Fiado, p.nomes[j], 0.1);
  mostrar(s, j, Co.Fiado, p.nomes[i], 0.1);
}

/** Fecham negócio, ou não. */
export function fechar(s: Simulacao, i: number, j: number, compra: boolean): boolean {
  const p = s.pessoas;
  const [c, v] = compra ? [i, j] : [j, i];
  const a = acordo(s, c, v);
  if (!a) return false;
  // Quem nunca fez isso pode achar estranho.
  const estranha: [number, Co][] = [];
  for (const q of [i, j]) {
    if (!segue(s, q, Co.Troca)) estranha.push([q, Co.Troca]);
    if (a.paga === Paga.Contas && !segue(s, q, Co.Dinheiro)) estranha.push([q, Co.Dinheiro]);
  }
  for (const [q, co] of estranha) {
    if (q === i) continue;
    const parte = quantoSeguem(s.grupos[p.bando[q]], co);
    const chance = jeitoDe(s, q, co) - 0.15 + parte * 0.4 + Math.max(0, p.afeto(q, p.uid[i])) * 0.3;
    if (confia(s, q, i) && s.rng.chance(Math.max(0.03, Math.min(0.95, chance)))) continue;
    if (jeitoDe(s, q, co) < 0.36) p.recusa[q] |= 1 << co;
    s.balao(
      p.uid[q],
      co === Co.Dinheiro ? 'E o que eu faço com isso? Não se come.' : 'Trocar? Não. Isto é meu e pronto.',
    );
    p.ajustarRelacao(i, p.uid[q], -0.02, -0.02);
    return false;
  }
  entregar(s, c, v, a);
  const gc = p.bando[c];
  const gv = p.bando[v];
  for (const [q, de] of [
    [i, j],
    [j, i],
  ]) {
    if (!segue(s, q, Co.Troca)) {
      if (q === i) {
        adotar(s, q, Co.Troca, `ofereceu uma coisa por outra a ${p.nomes[de]}`, true);
        s.balao(p.uid[q], 'Eu te dou isto, você me dá aquilo. Bom para os dois!');
      } else mostrar(s, q, Co.Troca, p.nomes[de], 0.12);
    }
    if (a.paga === Paga.Contas && !segue(s, q, Co.Dinheiro)) {
      if (q === c && a.novo) {
        const nome = CONTAS[Math.max(0, s.grupos[gc].moeda)].varias;
        adotar(s, q, Co.Dinheiro, `pagou com ${nome}, que todo mundo quer`, true);
        s.balao(p.uid[q], 'Fica com isto. Qualquer um aceita em troca.');
      } else mostrar(s, q, Co.Dinheiro, p.nomes[de], 0.12);
    }
    p.ajustarRelacao(q, p.uid[de], 0.03, 0.05, 0.01);
    praticar(s, p.bando[q], Co.Troca);
  }
  if (a.paga === Paga.Contas) praticar(s, gc, Co.Dinheiro);
  if (a.paga === Paga.Fiado) {
    if (a.novo) {
      adotar(s, v, Co.Fiado, `deixou ${p.nomes[c]} levar agora e pagar depois`, true);
      s.balao(p.uid[v], 'Leva. Quando puder, você me paga.');
    }
    mostrar(s, c, Co.Fiado, p.nomes[v], 0.12);
    praticar(s, gv, Co.Fiado);
  }
  if (s.rng.chance(0.15)) passarCostume(s, i, j);
  if (s.rng.chance(0.15)) passarCostume(s, j, i);
  if (gc !== gv) {
    ajustarRelacaoGrupos(s, gc, gv, 0.01);
    const chave = chaveGrupos(gc, gv);
    s.trocas.set(chave, { n: (s.trocas.get(chave)?.n ?? 0) + 1, ultima: s.tempo });
  }
  contarNegocio(s, c, v, a);
  return true;
}

/** As coisas mudam de mãos. */
function entregar(s: Simulacao, c: number, v: number, a: Acordo): void {
  const p = s.pessoas;
  if (a.b === Bem.Comida) {
    const n = Math.min(35, p.carregando[v]);
    p.carregando[v] -= n;
    p.carregando[c] += n;
  } else {
    tirar(s, v, a.b);
    usarBem(s, c, a.b, p.pratica[v * N_FEITOS + a.b]);
    p.vendas[v] += 1;
  }
  if (a.paga < N_PRONTOS) {
    tirar(s, c, a.paga);
    usarBem(s, v, a.paga, p.pratica[c * N_FEITOS + a.paga]);
    p.vendas[c] += 1;
  } else if (a.paga === Paga.Contas) {
    p.contas[c] -= a.quanto;
    p.contas[v] += a.quanto;
  } else if (a.paga === Paga.Comida) {
    p.carregando[c] -= a.quanto;
    p.carregando[v] += a.quanto;
  } else {
    p.deve[c] = a.quanto;
    p.deveA[c] = p.uid[v];
    p.deveAte[c] = s.tempo + 10 * DIA;
  }
}

/** Fica na história de cada um, e quem vende bem pensa em viver disso. */
function contarNegocio(s: Simulacao, c: number, v: number, a: Acordo): void {
  const p = s.pessoas;
  const g = s.grupos[p.bando[c]];
  const coisa = BENS[a.b].um;
  const contas = CONTAS[Math.max(0, g.moeda)];
  const por =
    a.paga < N_PRONTOS
      ? BENS[a.paga].um
      : a.paga === Paga.Contas
        ? a.quanto === 1
          ? `uma ${contas.uma}`
          : `${a.quanto} ${contas.varias}`
        : a.paga === Paga.Comida
          ? 'comida'
          : 'uma promessa de pagar depois';
  s.eventoPessoal(c, 'troca', `${p.nomes[c]} conseguiu ${coisa} de ${p.nomes[v]} por ${por}.`);
  s.eventoPessoal(v, 'troca', `${p.nomes[v]} trocou ${coisa} por ${por} com ${p.nomes[c]}.`);
  p.status[v] = Math.min(100, p.status[v] + 2);
  for (const [q, b] of [
    [v, a.b],
    [c, a.paga],
  ]) {
    if (b >= N_PRONTOS || p.oficio[q] || p.vendas[q] < 1.8 || p.pratica[q * N_FEITOS + b] < 0.12) continue;
    if (recusa(s, q, Co.Oficio) || jeitoDe(s, q, Co.Oficio) < 0.46) continue;
    if (!segue(s, q, Co.Oficio)) {
      if (!ousa(s, q, Co.Oficio)) continue;
      adotar(
        s,
        q,
        Co.Oficio,
        `viu que pagam bem pelo que faz e parou de caçar para fazer só ${BENS[b].varios}`,
        true,
      );
      s.balao(p.uid[q], 'Todo mundo vem me pedir. Vou viver disto.');
    }
    tomarOficio(s, q, b);
  }
}

// ---------------------------------------------------------------------------
// Presentear
// ---------------------------------------------------------------------------

/** O que i daria a j: um bem pronto, contas (5), comida (6) ou nada (-1). */
function presenteDe(s: Simulacao, i: number, j: number): number {
  const p = s.pessoas;
  for (let b = 0; b < N_PRONTOS; b++) if (tem(s, i, b) && quer(s, j, b)) return b;
  if (p.contas[i] >= 2 && !p.contas[j] && p.idade[j] >= 6) return Bem.Contas;
  if (p.carregando[i] >= 45 && p.comida[j] < 75) return Bem.Comida;
  return -1;
}

export const presentear: DefAcao = {
  nome: ['Levando um presente', 'Dando um presente'],
  idadeMin: 10,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (s.ehNoite || c.amigo < 0 || c.afetoAmigo < 0.25) return IMPOSSIVEL;
    if (segue(s, i, Co.Presente)) {
      if (!s.rng.chance(0.12)) return IMPOSSIVEL;
    } else if (!ousa(s, i, Co.Presente)) return IMPOSSIVEL;
    if (presenteDe(s, i, c.amigo) < 0) return IMPOSSIVEL;
    // Quem vive do que faz não pode dar tudo.
    const vive = p.oficio[i] && !p.ehFamilia(i, p.uid[c.amigo]) ? 0.25 : 0;
    return 0.55 + p.traco(i, T.Amabilidade) * 0.2 + c.afetoAmigo * 0.2 - vive;
  },
  iniciar: (s, i, c) => {
    if (c.amigo < 0) return false;
    irAPessoa(s, i, c.amigo, 1.6);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 4),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    const b = j >= 0 ? presenteDe(s, i, j) : -1;
    if (b < 0) return terminar(s, i);
    if (b < N_PRONTOS) {
      tirar(s, i, b);
      usarBem(s, j, b, p.pratica[i * N_FEITOS + b]);
    } else if (b === Bem.Contas) {
      p.contas[i]--;
      p.contas[j]++;
    } else {
      p.carregando[i] -= 25;
      p.carregando[j] += 25;
    }
    const g = s.grupos[p.bando[i]];
    const oque = b === Bem.Contas ? `uma ${CONTAS[Math.max(0, g.moeda)].uma}` : BENS[b].um;
    p.ajustarRelacao(j, p.uid[i], 0.12, 0.08, 0.03);
    p.ajustarRelacao(i, p.uid[j], 0.04, 0.02);
    p.felicidade[j] = Math.min(1, p.felicidade[j] + 0.06);
    p.lembrar(j, {
      tipo: 'ajudou',
      texto: `${p.nomes[i]} me deu ${oque} sem pedir nada.`,
      uid: p.uid[i],
      forca: 0.5,
      tempo: s.tempo,
    });
    praticar(s, g.id, Co.Presente);
    if (!segue(s, i, Co.Presente)) {
      adotar(s, i, Co.Presente, `deu ${oque} a ${p.nomes[j]} sem pedir nada em troca`, true);
      s.balao(p.uid[i], 'Fica com isto. É seu.');
    }
    mostrar(s, j, Co.Presente, p.nomes[i], 0.14);
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `${alvo} vai gostar disto.` : `Fiz pensando em você, ${alvo}.`),
};

// ---------------------------------------------------------------------------
// Fazer para si e para os outros
// ---------------------------------------------------------------------------

const DE_QUE: M[][] = [[M.Silex, M.Pedra], [M.Barro], [M.Palha, M.Fibra], [M.Pele], [M.Cobre], [M.Osso]];
/** Onde fica, em `semFonte`, o que não deu para fazer há pouco. */
const chaveSem = (g: number, b: number) => g * 64 + 50 + b;

/** O que a pessoa mais quer fazer agora. */
function oQueFazer(s: Simulacao, i: number): [number, number] {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  let melhor = -1;
  let nota = 0;
  const carga = p.carga[i] - 1;
  for (let b = 0; b < N_FEITOS; b++) {
    if (!p.sabe(i, SABER_DO_BEM[b])) continue;
    if (carga >= 0 && !DE_QUE[b].includes(carga)) continue;
    if ((s.semFonte.get(chaveSem(g.id, b)) ?? 0) > s.tempo) continue;
    const vive = p.oficio[i] === b + 1;
    let v: number;
    if (b === Bem.Contas) {
      const dinheiro = segue(s, i, Co.Dinheiro);
      const poucas = p.contas[i] < 2;
      v = poucas ? p.traco(i, T.Narcisismo) * 0.2 + p.traco(i, T.Criatividade) * 0.25 : 0;
      if (dinheiro && p.contas[i] < 10) v = Math.max(v, 0.2 + p.traco(i, T.Ambicao) * 0.35);
    } else {
      const pratica = p.pratica[i * N_FEITOS + b];
      const n = tem(s, i, b);
      const falta = b === Bem.Ferramenta || b === Bem.Cobre ? 0 : quer(s, i, b);
      v = falta * (0.6 + p.traco(i, T.Conscienciosidade) * 0.3);
      // Já há quem faça disso o seu ofício: melhor trocar com quem sabe fazer bem.
      if (!vive && g.vendem & (1 << b) && segue(s, i, Co.Troca)) v *= 0.35;
      // De mãos cheias, ainda há o que alisar, afiar e enfeitar.
      if (vive) v = Math.max(v, n < CHEIO ? 1.05 - n * 0.05 : 0.75 + p.traco(i, T.Conscienciosidade) * 0.25);
      // Gosta de fazer e já faz bem: faz mais do que precisa.
      else if (n < 2 && p.oficio[i] === 0 && !(g.vendem & (1 << b)))
        v = Math.max(v, p.traco(i, T.Criatividade) * 0.5 + pratica * 0.4 - p.traco(i, T.Preguica) * 0.15);
    }
    if (v > nota) [melhor, nota] = [b, v];
  }
  return [melhor, nota];
}

/** O lugar de trabalhar: a esteira de quem vive disso, ou um canto do acampamento. */
function irTrabalhar(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const g = s.grupos[p.bando[i]];
  p.tarefa[i] = Tarefa.Trabalhar;
  const minha = p.oficio[i] ? esteiraDe(s, i, true) : -1;
  if (minha >= 0) {
    // Senta atrás das coisas, de frente para quem chega.
    const r = c.rot[minha];
    return irPara(
      s,
      i,
      c.x[minha] - Math.sin(r) * 1.05 * leste(c.z[minha]),
      c.z[minha] - Math.cos(r) * 1.05,
      0.5,
    );
  }
  const a = s.rng.entre(0, Math.PI * 2);
  const d = s.rng.entre(4, 9);
  irPara(s, i, g.x + Math.sin(a) * d * leste(g.z), g.z + Math.cos(a) * d, 1.5);
}

/** A esteira onde a pessoa expõe o que faz, ou -1. */
export function esteiraDe(s: Simulacao, i: number, criar = false): number {
  const p = s.pessoas;
  const c = s.construcoes;
  const g = s.grupos[p.bando[i]];
  const k = c.maisProxima(TipoConstrucao.Esteira, g.x, g.z, 30, (q) => c.uid[q] === p.uid[i]);
  if (k >= 0 || !criar) return k;
  if (g.tracado) {
    const l = acharLote(s, g.id, TipoConstrucao.Esteira, 1.7);
    return l ? c.criar(TipoConstrucao.Esteira, l.x, l.z, g.id, 0, l.rot, p.uid[i]) : -1;
  }
  for (let t = 0; t < 14; t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = 5.5 + t * 0.7;
    const [x, z] = [g.x + Math.sin(a) * d * leste(g.z), g.z + Math.cos(a) * d];
    if (!s.nav.passavel(x, z) || !s.cabe(TipoConstrucao.Esteira, x, z, g)) continue;
    return s.erguer(TipoConstrucao.Esteira, x, z, g.id, 0, rumoAte(x, z, g.x, g.z), p.uid[i], 3);
  }
  return -1;
}

/** A esteira mostra o que há para trocar. */
function arrumarEsteira(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const k = p.oficio[i] ? esteiraDe(s, i) : -1;
  if (k < 0) return;
  const [b, n] = [p.oficio[i] - 1, Math.max(0, tem(s, i, p.oficio[i] - 1) || 0)];
  if (c.aux[k] === b && c.valor[k] === n) return;
  c.aux[k] = b;
  c.valor[k] = n;
  c.versao++;
}

/** Recolhe as esteiras de quem morreu, mudou de vida ou de lugar. */
export function recolherEsteiras(s: Simulacao): void {
  const p = s.pessoas;
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || c.tipo[k] !== TipoConstrucao.Esteira) continue;
    const i = p.indiceDoUid(c.uid[k]);
    const g = s.grupos[c.grupo[k]];
    // O povo está longe da câmera: a esteira espera por ele.
    if (i < 0 && s.multidao.registro(c.uid[k]) >= 0) continue;
    if (i < 0 || !p.oficio[i] || p.bando[i] !== c.grupo[k] || dist(g.x, g.z, c.x[k], c.z[k]) > 30)
      c.remover(k);
    else arrumarEsteira(s, i);
  }
}

/** Já tem bastante pronto: agora é dar acabamento no que fez. */
const caprichando = (s: Simulacao, i: number): boolean =>
  s.pessoas.oficio[i] > 0 && tem(s, i, s.pessoas.oficio[i] - 1) >= CHEIO;

export const fazerBem: DefAcao = {
  nome: ['Buscando material para trabalhar', 'Trabalhando com as mãos'],
  idadeMin: 12,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || precisaParar(s, i)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 160) return IMPOSSIVEL;
    const [b, v] = oQueFazer(s, i);
    return b < 0 ? IMPOSSIVEL : v;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const [b] = oQueFazer(s, i);
    if (b < 0) return false;
    const g = s.grupos[p.bando[i]];
    p.alvoRecurso[i] = b;
    if (p.carga[i] || caprichando(s, i)) {
      irTrabalhar(s, i);
      return true;
    }
    if (b === Bem.Contas) {
      const praia = g.moeda === 1 || g.moeda < 0 ? praiaPerto(s, g.x, g.z) : null;
      if (g.moeda < 0) g.moeda = praia ? 1 : 0;
      if (praia) {
        p.tarefa[i] = Tarefa.Marcar;
        irPara(s, i, praia[0], praia[1], 3);
        return true;
      }
    }
    for (const m of b === Bem.Contas && g.moeda === DE_METAL
      ? [M.Cobre, M.Osso]
      : b === Bem.Contas && g.moeda === 2
        ? [M.Malaquita, M.Osso]
        : DE_QUE[b]) {
      const a = acharFonte(s, i, m);
      if (!a) continue;
      irBuscar(s, i, m, a);
      return true;
    }
    s.semFonte.set(chaveSem(g.id, b), s.tempo + 900);
    return false;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const b = p.alvoRecurso[i];
    if (p.tarefa[i] === Tarefa.Marcar) return fazerAqui(s, i, 25);
    if (p.tarefa[i] !== Tarefa.Trabalhar) {
      if (!chegarNaFonte(s, i)) terminar(s, i);
      return;
    }
    const k = p.oficio[i] ? esteiraDe(s, i) : -1;
    if (k >= 0) p.rumo[i] = s.construcoes.rot[k];
    fazerAqui(s, i, BENS[b].tempo * (p.carga[i] ? 1.35 - p.pratica[i * N_FEITOS + b] * 0.6 : 1.5));
    // O aprendiz senta ao lado para ver.
    if (p.oficio[i])
      for (const j of s.membros[p.bando[i]])
        if (p.mestre[j] === p.uid[i] && livre(s, j) && distancia(s, i, j) < 60) chamar(s, j, i, 1.6);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const b = p.alvoRecurso[i];
    if (p.tarefa[i] !== Tarefa.Trabalhar && p.tarefa[i] !== Tarefa.Marcar) {
      const r = colher(s, i, dt);
      if (r === 'falhou') terminar(s, i);
      else if (r === 'pronto') irTrabalhar(s, i);
      return;
    }
    p.visual[i] = p.tarefa[i] === Tarefa.Marcar || !p.oficio[i] ? Visual.Agachado : Visual.Sentado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (p.tarefa[i] === Tarefa.Trabalhar) {
      if (!p.carga[i]) {
        if (caprichando(s, i)) {
          const o = i * N_FEITOS + b;
          p.pratica[o] = Math.min(1, p.pratica[o] + 0.004 * (1 - p.pratica[o]));
          p.sentido[i] = Math.min(100, p.sentido[i] + 4);
          if (!s.ehNoite && !precisaParar(s, i) && s.rng.chance(0.65))
            return fazerAqui(s, i, BENS[b].tempo * 1.5);
        }
        return terminar(s, i);
      }
      if (--p.cargaQtd[i] <= 0) p.carga[i] = p.cargaQtd[i] = 0;
    }
    ficouPronto(s, i, b);
    // Com material sobrando, quem vive disso continua.
    if (p.carga[i] && p.oficio[i] === b + 1 && !precisaParar(s, i) && tem(s, i, b) < CHEIO)
      return fazerAqui(s, i, BENS[b].tempo * (1.35 - p.pratica[i * N_FEITOS + b] * 0.6));
    if (p.carga[i] && s.rng.chance(0.5)) guardarCarga(s, i);
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    const b = p.alvoRecurso[i];
    const coisa = BENS[b]?.um ?? 'alguma coisa';
    if (p.tarefa[i] === Tarefa.Marcar) return 'As mais bonitas ficam na beira, onde a onda bate.';
    if (indo)
      return b === Bem.Contas
        ? 'Com isso dá para fazer um colar.'
        : `Quero fazer ${coisa}. Falta o material.`;
    if (!p.carga[i] && caprichando(s, i))
      return frase(s, i, [
        'Só falta alisar esta beirada.',
        'Um risco aqui, outro ali. Assim sabem que fui eu que fiz.',
        'Se é para levar o meu nome, tem que ficar direito.',
      ]);
    if (p.oficio[i] === b + 1)
      return frase(s, i, [
        'Cada vez fica melhor.',
        'Já me pediram mais. Não posso parar.',
        'Quem usa o que eu faço volta para buscar outro.',
      ]);
    return b === Bem.Contas
      ? 'Furar sem quebrar, essa é a parte difícil.'
      : `Se eu acertar, vai ser ${coisa} e tanto.`;
  },
};

function ficouPronto(s: Simulacao, i: number, b: Bem): void {
  const p = s.pessoas;
  const o = i * N_FEITOS + b;
  if (b === Bem.Contas) {
    p.contas[i] = Math.min(60000, p.contas[i] + 3);
    p.status[i] = Math.min(100, p.status[i] + 1);
    return;
  }
  p.pratica[o] = Math.min(
    1,
    p.pratica[o] + 0.03 * (0.5 + p.traco(i, T.Inteligencia)) * (1 - p.pratica[o] * 0.7),
  );
  p.sentido[i] = Math.min(100, p.sentido[i] + 3);
  if (quer(s, i, b) > 0) usarBem(s, i, b, p.pratica[o]);
  else p.estoque[i * N_PRONTOS + b] = Math.min(9, tem(s, i, b) + 1);
  experiencia(s, i, SABER_DO_BEM[b], 0.02);
  arrumarEsteira(s, i);
}

// ---------------------------------------------------------------------------
// Histórias, aulas e aprendizes
// ---------------------------------------------------------------------------

/** j vem para perto de i, senta e presta atenção. */
function chamar(s: Simulacao, j: number, i: number, raio: number): void {
  const p = s.pessoas;
  p.acao[j] = Acao.Ouvir;
  p.alvoRecurso[j] = -1;
  irAPessoa(s, j, i, raio);
}

export const ouvir: DefAcao = {
  nome: ['Indo ouvir', 'Prestando atenção'],
  idadeMin: 3,
  pontuar: () => IMPOSSIVEL,
  iniciar: () => false,
  chegar: (s, i) => fazerAqui(s, i, 100),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Sentado;
    p.timer[i] -= dt;
    const j = alvoValido(s, i);
    const a = j >= 0 ? p.acao[j] : -1;
    if (
      p.timer[i] <= 0 ||
      p.fase[j] === Fase.Livre ||
      (a !== Acao.Contar && a !== Acao.DarAula && a !== Acao.FazerBem)
    )
      return terminar(s, i);
    p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.companhia[i] = Math.min(100, p.companhia[i] + dt);
  },
  pensar: (s, i, indo, alvo) => {
    const j = alvoValido(s, i);
    const a = j >= 0 ? s.pessoas.acao[j] : -1;
    if (indo) return `${alvo} vai começar. Quero ouvir.`;
    if (a === Acao.FazerBem) return `Os dedos de ${alvo} nem param para pensar.`;
    if (a === Acao.DarAula)
      return frase(s, i, [
        'Então é por isso!',
        'Será que eu consigo fazer igual?',
        'Vou perguntar uma coisa.',
      ]);
    return frase(s, i, [
      'E depois, o que aconteceu?',
      'Essa eu nunca tinha ouvido.',
      'Vou lembrar desta para contar um dia.',
    ]);
  },
};

export const contar: DefAcao = {
  nome: ['Indo para a roda contar uma história', 'Contando uma história'],
  idadeMin: 16,
  pontuar: (s, i, c: Contexto) => {
    const p = s.pessoas;
    if (!horaDaRoda(s) || c.acoes[Acao.Contar] || c.n < 4 || c.acoes[Acao.Descansar] < 2) return IMPOSSIVEL;
    const costume = segue(s, i, Co.Historias);
    if (!costume && !ousa(s, i, Co.Historias)) return IMPOSSIVEL;
    if (costume && !s.rng.chance(0.25)) return IMPOSSIVEL;
    if (fogoDaRoda(s, i) < 0) return IMPOSSIVEL;
    return 0.55 + p.traco(i, T.Extroversao) * 0.25 + Math.min(0.2, p.idade[i] / 300);
  },
  iniciar: (s, i) => {
    const f = fogoDaRoda(s, i);
    if (f < 0) return false;
    sentarNaRoda(s, i, f);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const f = p.alvoRecurso[i];
    if (f >= 0) p.rumo[i] = rumoAte(p.x[i], p.z[i], s.construcoes.x[f], s.construcoes.z[f]);
    fazerAqui(s, i, s.rng.entre(50, 80));
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 11, s.bufTemp);
    for (const j of [...s.bufTemp.subarray(0, n)])
      if (j !== i && p.vivo[j] && p.idade[j] >= 3 && p.acao[j] === Acao.Descansar && livre(s, j))
        envolver(s, j, Acao.Ouvir, i, 100);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const roda = quemOuve(s, i, 12);
    if (roda.length >= 2) {
      praticar(s, p.bando[i], Co.Historias);
      if (!segue(s, i, Co.Historias)) {
        adotar(s, i, Co.Historias, 'contou em volta do fogo o que viveu, e todos pararam para ouvir', true);
        s.balao(p.uid[i], 'Sentem aqui, que eu conto como foi.');
      }
      p.status[i] = Math.min(100, p.status[i] + 3);
      for (const j of roda) {
        p.sentido[j] = Math.min(100, p.sentido[j] + 14);
        p.curiosidade[j] = Math.min(100, p.curiosidade[j] + 12);
        p.ajustarRelacao(j, p.uid[i], 0.03, 0.01, 0.03);
        mostrar(s, j, Co.Historias, p.nomes[i], 0.06);
        if (s.rng.chance(0.08)) passarCostume(s, i, j);
      }
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    indo
      ? 'Hoje eu tenho uma boa para contar.'
      : frase(s, i, [
          'E então, no escuro, dois olhos brilharam...',
          'Meu avô contava que o rio passava longe daqui.',
          'Foi no inverno mais frio que eu já vivi...',
          'Ninguém acreditou, mas eu vi.',
        ]),
};

/** Quem está sentado ouvindo i. */
function quemOuve(s: Simulacao, i: number, raio: number): number[] {
  const p = s.pessoas;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], raio, s.bufTemp);
  return [...s.bufTemp.subarray(0, n)].filter(
    (j) => j !== i && p.vivo[j] && p.acao[j] === Acao.Ouvir && p.alvoUid[j] === p.uid[i],
  );
}

/** Crianças do povo que podem vir para a aula. */
function criancas(s: Simulacao, i: number): number[] {
  const p = s.pessoas;
  return s.membros[p.bando[i]].filter(
    (j) =>
      p.vivo[j] &&
      p.idade[j] >= 5 &&
      p.idade[j] < 15 &&
      distancia(s, i, j) < 45 &&
      p.comida[j] > 25 &&
      p.agua[j] > 25 &&
      livre(s, j),
  );
}

export const darAula: DefAcao = {
  nome: ['Chamando as crianças', 'Ensinando as crianças'],
  idadeMin: 22,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (s.hora < 7 || s.hora > 13 || c.n < 4) return IMPOSSIVEL;
    const costume = segue(s, i, Co.Escola);
    if (costume ? !s.rng.chance(0.3) : !ousa(s, i, Co.Escola) || p.idade[i] < 28) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (s.tempo - g.ultimaAula < DIA * 0.8 || dist(g.x, g.z, p.x[i], p.z[i]) > 50) return IMPOSSIVEL;
    if (criancas(s, i).length < 3) return IMPOSSIVEL;
    return 0.9 + p.traco(i, T.Paciencia) * 0.25 + Math.min(0.15, p.idade[i] / 400);
  },
  iniciar: (s, i) => {
    const g = s.grupos[s.pessoas.bando[i]];
    const l = s.lugarSeco(g.x + s.rng.entre(-9, 9), g.z + s.rng.entre(-9, 9), 3, 12);
    if (!l) return false;
    g.ultimaAula = s.tempo;
    irPara(s, i, l[0], l[1], 1);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    fazerAqui(s, i, 75);
    // Em meia-lua, na frente de quem ensina.
    criancas(s, i)
      .slice(0, 12)
      .forEach((j, n) => {
        const a = p.rumo[i] + ((n % 6) - 2.5) * 0.42;
        const r = 2.3 + Math.floor(n / 6) * 1.1;
        p.acao[j] = Acao.Ouvir;
        irAPessoa(s, j, i, r);
        // Vai até o lugar dela na roda, e não até quem fala.
        irPara(s, j, p.x[i] + Math.sin(a) * r * leste(p.z[i]), p.z[i] + Math.cos(a) * r, 0.5);
      });
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const turma = quemOuve(s, i, 9);
    if (turma.length >= 2) {
      const g = s.grupos[p.bando[i]];
      praticar(s, g.id, Co.Escola);
      if (!segue(s, i, Co.Escola)) {
        adotar(s, i, Co.Escola, `juntou ${turma.length} crianças para ensinar todas de uma vez`, true);
        s.balao(p.uid[i], 'Todos juntos é mais fácil. Prestem atenção.');
      }
      for (const j of turma) {
        const novos: number[] = [];
        for (let k = 0; k < N_CONHECIMENTOS; k++)
          if (p.sabe(i, k) && !p.sabe(j, k) && podeAprender(s, j, k)) novos.push(k);
        if (novos.length && s.rng.chance(0.3 + p.traco(j, T.Inteligencia) * 0.4)) {
          const k = novos[s.rng.inteiro(0, novos.length - 1)];
          s.aprenderConhecimento(j, k, `aprendeu na roda de ${p.nomes[i]}`);
        }
        p.curiosidade[j] = Math.min(100, p.curiosidade[j] + 20);
        p.ajustarRelacao(j, p.uid[i], 0.03, 0.03, 0.06);
        mostrar(s, j, Co.Escola, p.nomes[i], 0.1);
        if (s.rng.chance(0.2)) passarCostume(s, i, j);
      }
      p.status[i] = Math.min(100, p.status[i] + 5);
      p.sentido[i] = Math.min(100, p.sentido[i] + 15);
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    if (indo) return 'Onde estão as crianças? Hoje vão aprender comigo.';
    const p = s.pessoas;
    const sabe: number[] = [];
    for (let k = 0; k < N_CONHECIMENTOS; k++) if (p.sabe(i, k)) sabe.push(k);
    const k = sabe[(p.uid[i] + Math.floor(s.tempo / DIA)) % Math.max(1, sabe.length)];
    return `Olhem com calma: ${CONHECIMENTOS[k]?.nome.toLowerCase() ?? 'é assim'}. Agora vocês.`;
  },
};

// ---------------------------------------------------------------------------
// Feira
// ---------------------------------------------------------------------------

/** Alguém que troca muito com um vizinho combina um dia para todos virem. */
export function combinarFeira(s: Simulacao, i: number, outro: number): void {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const o = s.grupos[outro];
  if (!o?.ativo || g.id === outro) return;
  if (g.feira >= 0 && o.feira >= 0) return;
  const costume = segue(s, i, Co.Feira);
  if (costume ? !s.rng.chance(0.5) : !ousa(s, i, Co.Feira)) return;
  const casa = g.feira >= 0 ? g.feira : o.feira >= 0 ? o.feira : g.id;
  g.feira = o.feira = casa;
  praticar(s, g.id, Co.Feira);
  praticar(s, o.id, Co.Feira);
  if (!costume) {
    adotar(s, i, Co.Feira, `combinou um dia certo para trocar com ${nomeCom(o, 'o')}`, true);
    s.balao(p.uid[i], 'De tantos em tantos dias, todos no mesmo lugar!');
  }
}

/** Fica por ali, olhando o que os outros trouxeram. */
function ficarNaFeira(s: Simulacao, i: number): void {
  s.pessoas.acao[i] = Acao.IrAFeira;
  fazerAqui(s, i, 20);
}

export const festejar: DefAcao = {
  nome: ['Indo para a festa', 'Dançando na festa'],
  idadeMin: 4,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.hora < 16 || !emFesta(s, s.grupos[p.bando[i]]) || recusa(s, i, Co.Festa)) return IMPOSSIVEL;
    if (p.energia[i] < 25 || p.comida[i] < 25 || p.saude[i] < 40 || fogoDaRoda(s, i) < 0) return IMPOSSIVEL;
    return 0.75 + p.traco(i, T.Extroversao) * 0.35 + (segue(s, i, Co.Festa) ? 0.2 : 0);
  },
  iniciar: (s, i) => {
    const f = fogoDaRoda(s, i);
    if (f < 0) return false;
    // Uma roda larga: quem está sentado fica por dentro.
    const a = s.rng.entre(0, Math.PI * 2);
    const c = s.construcoes;
    irPara(s, i, c.x[f] + Math.sin(a) * 6 * leste(c.z[f]), c.z[f] + Math.cos(a) * 6, 1);
    s.pessoas.alvoRecurso[i] = f;
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const f = p.alvoRecurso[i];
    if (f >= 0) p.rumo[i] = rumoAte(p.x[i], p.z[i], s.construcoes.x[f], s.construcoes.z[f]);
    fazerAqui(s, i, s.rng.entre(40, 80));
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.sentido[i] = Math.min(100, p.sentido[i] + dt * 0.25);
    p.companhia[i] = Math.min(100, p.companhia[i] + dt * 0.4);
    p.raiva[i] *= 1 - dt * 0.01;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const g = s.grupos[p.bando[i]];
    if (g.festa >= 0) praticar(s, g.id, Co.Festa);
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 9, s.bufTemp);
    for (const j of [...s.bufTemp.subarray(0, n)])
      if (j !== i && p.vivo[j] && p.acao[j] === Acao.Festejar) {
        p.ajustarRelacao(i, p.uid[j], 0.03, 0.01, 0.02);
        if (segue(s, j, Co.Festa)) mostrar(s, i, Co.Festa, p.nomes[j], 0.06);
        break;
      }
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    indo
      ? 'Já dá para ouvir as palmas daqui.'
      : frase(s, i, [
          'Mais uma volta, só mais uma!',
          'Amanhã as pernas vão reclamar.',
          'Fazia tempo que eu não ria assim.',
        ]),
};
export const irAFeira: DefAcao = {
  nome: ['Indo à feira', 'Na feira'],
  idadeMin: 14,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    if (g.feira < 0 || g.feira === g.id || s.hora < 6 || s.hora > 12 || !diaDeFeira(s, g.id))
      return IMPOSSIVEL;
    if (recusa(s, i, Co.Feira) || !segue(s, i, Co.Troca) || p.gravidez[i] > 0) return IMPOSSIVEL;
    if (p.comida[i] < 40 || p.agua[i] < 45 || p.energia[i] < 40) return IMPOSSIVEL;
    const casa = s.grupos[g.feira];
    if (!casa?.ativo || emGuerra(s, g.id, casa.id) || dist(casa.x, casa.z, g.x, g.z) > LONGE_FEIRA)
      return IMPOSSIVEL;
    let leva = p.contas[i] ? 1 : 0;
    for (let b = 0; b < N_PRONTOS; b++) leva += tem(s, i, b);
    if (!leva && p.carregando[i] < 30) return IMPOSSIVEL;
    return (
      0.7 +
      (segue(s, i, Co.Feira) ? 0.2 : 0) +
      p.traco(i, T.Extroversao) * 0.2 +
      (p.oficio[i] ? 0.2 : 0) +
      relacaoGrupos(s, g.id, casa.id) * 0.2
    );
  },
  iniciar: (s, i) => irParaOutroGrupo(s, i, s.grupos[s.pessoas.bando[i]].feira, s.rng.entre(5, 11)),
  chegar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    if (p.alvoRecurso[i] !== g.feira || g.feira < 0) return terminar(s, i);
    praticar(s, g.id, Co.Feira);
    praticar(s, g.feira, Co.Feira);
    mostrar(s, i, Co.Feira, nomeCom(s.grupos[g.feira], 'o'), 0.08);
    ficarNaFeira(s, i);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const embora = s.hora > 15 || s.ehNoite || p.agua[i] < 35 || p.comida[i] < 25;
    if (embora) {
      if (!irParaAcampamento(s, i, 8)) terminar(s, i);
      p.alvoRecurso[i] = -1;
      return;
    }
    // Procura entre os que estão ali alguém com quem valha a pena.
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 24, s.bufTemp);
    for (const j of [...s.bufTemp.subarray(0, n)]) {
      if (j === i || !p.vivo[j] || p.idade[j] < 14 || !livre(s, j) || recusa(s, j, Co.Troca)) continue;
      const compra = acordo(s, i, j) !== null;
      if ((!compra && !acordo(s, j, i)) || !confia(s, i, j, 0.1)) continue;
      p.acao[i] = Acao.Negociar;
      irAPessoa(s, i, j, 1.7);
      p.alvoRecurso[i] = compra ? 2 : 1;
      return;
    }
    p.companhia[i] = Math.min(100, p.companhia[i] + 5);
    fazerAqui(s, i, 20);
  },
  pensar: (s, i, indo) =>
    s.pessoas.alvoRecurso[i] < 0 && indo
      ? 'O sol já desce. Hora de voltar para casa.'
      : indo
        ? 'Hoje é dia de feira. Quero ver o que vão trazer.'
        : frase(s, i, [
            'Quanta gente que eu nunca vi!',
            'Vou olhar tudo antes de escolher.',
            'Alguém aqui há de querer o que eu trouxe.',
          ]),
};
