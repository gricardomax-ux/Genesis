/**
 * Uma ideia de Deus vira tentativa. Quem aceita vai atrás do material, tenta com as próprias mãos,
 * vê o que deu errado, muda alguma coisa e tenta de novo. Pode acertar, desistir, ou não achar o que
 * precisa. Se falta saber outra coisa antes, começa por ela.
 */
import { LUGARES } from '../../shared/lugares';
import { M, MATERIAIS } from '../../shared/materiais';
import { SEGUNDOS_POR_DIA } from '../../shared/calendario';
import type { Pedido } from '../../shared/ordens';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from '../cultura/conhecimentos';
import { C } from '../cultura/crencas';
import { entender, mente, TENTATIVA } from '../cultura/descobertas';
import { ensaioDoInvento, ENSAIOS, NO_CAMPO, OBRA_DE, proximaMeta, type Ensaio } from '../cultura/ensaios';
import {
  codigoDaProva,
  Jeito,
  nomeDaProva,
  perguntaDaProva,
  type Prova,
  provaDoCodigo,
} from '../cultura/experimentos';
import { TipoConstrucao } from '../mundo/construcoes';
import { dist, leste } from '../mundo/geo';
import { deposito } from '../obras';
import { Acao, Fase } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import type { Simulacao } from '../simulacao';
import { AGUA_PERTO, fornoDoGrupo, lugarDoFogo, verNoQueDeu } from './acoes/inventar';
import { querObra } from './acoes/trabalho';
import type { Contexto } from './contexto';
import { acharFonte } from './oficio';
import { encerrar, type Ordem, tentar } from './ordens';
import { irPara, irParaAcampamento } from './util';

const DIA = SEGUNDOS_POR_DIA;
/** Depois de um erro, a pessoa pensa um pouco antes de tentar de novo. */
const PENSA = 0.3 * DIA;
/** Sem avançar por tanto tempo, a ideia fica para trás. Planta e bicho levam mais. */
export const PRAZO_TENTATIVA = 9 * DIA;
/** Até onde se vai atrás de um material que não há por perto (m). */
const ALCANCE = 900;
const PRAZO_CAMPO = 44 * DIA;
/** Estas só saem no forno. */
const NO_FORNO = new Set<number>([K.Cobre, K.Tijolo, K.Bronze, K.Ferro, K.Vidro, K.Aco]);

export interface Tentativa {
  /** Conhecimento em que está agora, ou -1 (mistura ou coisa que o jogo não conhece). */
  meta: number;
  /** Erros nesta meta e desde o começo. */
  erros: number;
  total: number;
  /** A mistura que está testando agora (código), ou -1. */
  prova: number;
  /** O material que saiu para buscar, ou -1. */
  buscar: number;
  /** Só tenta de novo depois disso. */
  descansa: number;
  /** Rumo da procura longe do acampamento. */
  rumo: number;
}
export const novaTentativa = (): Tentativa => ({
  meta: -2,
  erros: 0,
  total: 0,
  prova: -1,
  buscar: -1,
  descansa: 0,
  rumo: -1,
});

/** O que falta descobrir agora: um conhecimento, -1 se é mistura ou invento, null se já conseguiu tudo. */
export function metaDe(s: Simulacao, i: number, pedido: Pedido): number | null {
  for (const k of pedido.ks) {
    const m = proximaMeta((q) => s.pessoas.sabe(i, q), k);
    if (m >= 0) return m;
  }
  const prova = pedido.invento ?? (pedido.prova === undefined ? null : provaDoCodigo(pedido.prova));
  if (!prova) return null;
  // Sem fogo ou sem uma pedra que corte, algumas coisas nem dá para começar.
  if (prova.jeito === Jeito.Fogo && !s.pessoas.sabe(i, K.Fogo)) return K.Fogo;
  if ((prova.a === M.Tronco || prova.b === M.Tronco) && !s.pessoas.sabe(i, K.Ferramenta)) return K.Ferramenta;
  return -1;
}

function ensaioDe(o: Ordem): Ensaio | undefined {
  const { prova, invento } = o.tentar!;
  if (o.passo!.meta >= 0) return ENSAIOS[o.passo!.meta as K];
  if (invento) return ensaioDoInvento(invento);
  return prova === undefined ? undefined : { provas: [provaDoCodigo(prova)], erros: [], certo: '' };
}

/** O que a pessoa precisa ter no monte para esta tentativa e ainda não tem, ou -1. */
function materialQueFalta(s: Simulacao, dep: number, p: Prova, meta: number): number {
  const c = s.construcoes;
  if (c.quantos(dep, p.a) < (p.a === p.b ? 2 : 1)) return p.a;
  if (p.b >= 0 && c.quantos(dep, p.b) < 1) return p.b;
  // Metal só escorre, e tijolo só endurece, com carvão.
  return NO_FORNO.has(meta) && c.quantos(dep, M.Carvao) < 1 ? M.Carvao : -1;
}

/** Um passo da tentativa. Devolve true se começou a fazer algo; senão, a pessoa cuida da vida. */
export function tentarIdeia(s: Simulacao, i: number, o: Ordem, c: Contexto): boolean {
  const p = s.pessoas;
  const t = o.passo!;
  t.prova = t.buscar = -1;
  const meta = metaDe(s, i, o.tentar!);
  if (meta === null) {
    conseguiu(s, i, o);
    return false;
  }
  if (meta !== t.meta) {
    t.meta = meta;
    t.erros = 0;
    o.licao = undefined;
    o.ate = Math.max(o.ate, s.tempo + (NO_CAMPO.includes(meta) ? PRAZO_CAMPO : PRAZO_TENTATIVA));
  }
  const g = s.grupos[p.bando[i]];
  const longe = dist(g.x, g.z, p.x[i], p.z[i]) > 200;
  const voltar = () => {
    o.situacao = 'Voltando para tentar';
    p.acao[i] = Acao.Migrar;
    return irParaAcampamento(s, i, 12, 5000);
  };
  if (p.carga[i]) return longe ? voltar() : s.comecar(i, Acao.Juntar);
  if (s.tempo < t.descansa) {
    if (t.erros) o.situacao = 'Pensando no que deu errado';
    return false;
  }
  if (longe && (NO_CAMPO.includes(meta) || NO_FORNO.has(meta)) && t.rumo < 0) return voltar();
  if (NO_CAMPO.includes(meta)) return noCampo(s, i, o, c, meta);
  const ensaio = ensaioDe(o);
  const dep = deposito(s, g.id, true);
  if (!ensaio || dep < 0) return false;
  if (NO_FORNO.has(meta) && fornoDoGrupo(s, g.id) < 0) {
    o.situacao = 'Precisa de um forno antes';
    return querObra(s, i, TipoConstrucao.Forno);
  }
  // Serve a primeira maneira que dá para fazer já; senão, a que falta menos procurar.
  const falta = (q: Prova) => materialQueFalta(s, dep, q, meta);
  const prova =
    ensaio.provas.find((q) => falta(q) < 0) ??
    ensaio.provas.find((q) => acharFonte(s, i, falta(q), false, true)) ??
    ensaio.provas[0];
  const m = falta(prova);
  if (m >= 0) return buscarPara(s, i, o, c, m);
  t.rumo = -1;
  if (longe) return voltar();
  if (prova.jeito === Jeito.Fogo && lugarDoFogo(s, g.id).k < 0) {
    o.situacao = 'Precisa de fogo aceso';
    return tentar(s, i, c, Acao.FazerFogo);
  }
  if (
    prova.jeito === Jeito.Agua &&
    s.campoAgua.distanciaEm(s.construcoes.x[dep], s.construcoes.z[dep]) > AGUA_PERTO * 2
  ) {
    o.situacao = 'Não há água por perto para tentar';
    return false;
  }
  t.prova = codigoDaProva(prova);
  if (!s.comecar(i, Acao.Experimentar)) return false;
  s.pensamentosDeus.delete(p.uid[i]);
  const que = o.tentar!.invento?.nome ?? '';
  o.situacao = `${t.erros + 1}ª tentativa: ${que && meta < 0 ? `fazer ${que}` : nomeDaProva(prova).toLowerCase()}`;
  return true;
}

function buscarPara(s: Simulacao, i: number, o: Ordem, c: Contexto, m: number): boolean {
  const nome = MATERIAIS[m].varios;
  o.situacao = `Procurando ${nome}`;
  if (m === M.Tronco && !s.pessoas.ferramenta[i]) {
    o.situacao = 'Fazendo uma pedra que corte tronco';
    return tentar(s, i, c, Acao.FazerFerramenta);
  }
  // O que ninguém acha no chão, alguém tem de fazer.
  if (m === M.Cobre || m === M.Fio) {
    o.situacao = m === M.Fio ? 'Fiando para a tentativa' : 'Tirando cobre para a tentativa';
    if (tentar(s, i, c, m === M.Fio ? Acao.Fiar : Acao.Fundir)) return true;
    if (m === M.Cobre) return buscarPara(s, i, o, c, M.Malaquita);
  }
  if (LUGARES.some((l) => l.trabalho?.sai.que === 'material' && l.trabalho.sai.m === m)) {
    o.situacao = `Trabalhando para ter ${nome}`;
    if (tentar(s, i, c, Acao.Trabalhar)) return true;
  }
  o.passo!.buscar = m;
  if (tentar(s, i, c, Acao.Juntar)) return true;
  o.passo!.buscar = -1;
  if ((m === M.Pele || m === M.Osso) && tentar(s, i, c, Acao.Cacar)) {
    o.situacao = `Caçando para conseguir ${nome}`;
    return true;
  }
  if (procurarLonge(s, i, o.passo!)) {
    o.situacao = `Andando longe atrás de ${nome}`;
    return true;
  }
  o.situacao = `Não achou ${nome} por perto`;
  return false;
}

/** Anda num rumo, cada vez mais longe do acampamento, olhando em volta; depois tenta outro lado. */
function procurarLonge(s: Simulacao, i: number, t: Tentativa): boolean {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  if (t.rumo < 0 || dist(g.x, g.z, p.x[i], p.z[i]) > ALCANCE) t.rumo = s.rng.entre(0, Math.PI * 2);
  for (let k = 0; k < 8; k++) {
    const d = s.rng.entre(110, 190);
    const x = p.x[i] + Math.sin(t.rumo) * d * leste(p.z[i]);
    const z = p.z[i] + Math.cos(t.rumo) * d;
    if (s.nav.passavel(x, z) && dist(g.x, g.z, x, z) < ALCANCE + 200) {
      p.acao[i] = Acao.Explorar;
      irPara(s, i, x, z, 4);
      return true;
    }
    t.rumo = (t.rumo + s.rng.entre(0.6, 1.4)) % (Math.PI * 2);
  }
  return false;
}

/** Plantar e domar não se testam numa tarde: é fazer, cuidar e esperar para ver. */
function noCampo(s: Simulacao, i: number, o: Ordem, c: Contexto, meta: number): boolean {
  const p = s.pessoas;
  const e = i * N_CONHECIMENTOS + meta;
  p.entendimento[e] = Math.max(p.entendimento[e], TENTATIVA);
  const planta = meta === K.Agricultura;
  if (tentar(s, i, c, planta ? Acao.Plantar : Acao.Domesticar)) {
    o.passo!.descansa = s.tempo + 0.45 * DIA;
    o.situacao = planta ? 'Plantou e está vendo se cresce' : 'Tentando prender um bicho vivo';
    return true;
  }
  o.situacao = planta
    ? s.estacao === 'Inverno'
      ? 'Esperando o frio passar para plantar'
      : 'Procurando onde plantar'
    : 'Procurando um bicho para prender';
  return false;
}

/** A pessoa está testando o que a voz mandou (e não uma ideia dela)? */
export function emTentativa(s: Simulacao, i: number): Ordem | undefined {
  const o = s.ordens.get(s.pessoas.uid[i]);
  return o?.passo && o.passo.prova >= 0 ? o : undefined;
}

/** O que passa pela cabeça na hora de tentar: a pergunta, ou o que vai mudar desta vez. */
export function antesDeTentar(o: Ordem): string {
  const t = o.passo!;
  const conserto = t.erros ? o.licao?.split(' → ')[1] : undefined;
  const nome = t.meta < 0 ? o.tentar!.invento?.nome : undefined;
  return conserto ?? (nome ? `Será que dá para fazer ${nome}?` : perguntaDaProva(provaDoCodigo(t.prova)));
}

/** Quem está em volta vê e entende um pouco também. */
function ensinarEmVolta(s: Simulacao, i: number, k: number, quanto: number): void {
  const p = s.pessoas;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], 10, s.bufTemp);
  for (const j of Array.from(s.bufTemp.subarray(0, n)))
    if (j !== i && p.vivo[j] && p.idade[j] >= 6 && !(p.acao[j] === Acao.Dormir && p.fase[j] === Fase.Fazendo))
      entender(s, j, k, quanto);
}

/** O pensamento da pessoa passa a ser sobre a tentativa, e não mais sobre a voz. */
const pensarEm = (s: Simulacao, i: number, texto: string): void =>
  void s.pensamentosDeus.set(s.pessoas.uid[i], { texto, ate: s.tempo + 0.25 * DIA });

const vezes = (n: number) => (n === 1 ? '1 vez' : `${n} vezes`);

/** Fez a tentativa: deu certo ou não? Devolve o que se viu, e se o material se perdeu. */
export function verTentativa(
  s: Simulacao,
  i: number,
  o: Ordem,
  quente: boolean,
): { texto: string; gasta: boolean } {
  const p = s.pessoas;
  const t = o.passo!;
  const { prova: pedida, invento } = o.tentar!;
  const prova = provaDoCodigo(t.prova);
  t.prova = -1;
  p.provouEm[i] = s.tempo;
  if (t.meta < 0 && !invento) {
    const r = verNoQueDeu(s, i, provaDoCodigo(pedida!), quente, 1.5);
    encerrar(s, i, o, true, `fez o que a voz disse e viu: ${r.texto.replace(/[.!]$/, '')}`);
    return r;
  }
  const ensaio = ensaioDe(o)!;
  const g = s.grupos[p.bando[i]];
  const k = t.meta;
  const gasta = prova.jeito === Jeito.Fogo || prova.jeito === Jeito.Misturar;
  // Os erros que o povo já viu também contam: ninguém recomeça do zero.
  const passo = Math.max(t.erros, k >= 0 ? (g.errosVistos[k] ?? 0) : 0);
  const viuFeito = k >= 0 && s.membros[g.id].some((j) => j !== i && p.sabe(j, k));
  const chance =
    0.15 +
    Math.min(1, mente(s, i)) * 0.35 +
    passo * 0.22 -
    (k >= 0 ? CONHECIMENTOS[k].dificuldade : 0.5) * 0.3 +
    (viuFeito ? 0.3 : 0);
  const acertou =
    invento && k < 0 && !invento.possivel ? false : s.rng.chance(Math.max(0.04, Math.min(0.95, chance)));
  if (acertou) {
    s.balao(p.uid[i], ensaio.certo);
    pensarEm(s, i, ensaio.certo);
    if (k < 0) {
      inventou(s, i, o, ensaio.certo);
      return { texto: ensaio.certo, gasta };
    }
    s.aprenderConhecimento(
      i,
      k,
      t.erros ? `errou ${vezes(t.erros)} e acertou` : 'acertou de primeira',
      true,
      ensaio.certo,
    );
    ensinarEmVolta(s, i, k, 0.5 * (1.05 - CONHECIMENTOS[k].dificuldade));
    if (metaDe(s, i, o.tentar!) === null) conseguiu(s, i, o);
    return { texto: ensaio.certo, gasta };
  }
  t.erros++;
  t.total++;
  if (invento && k < 0 && !invento.possivel && t.erros >= Math.max(1, ensaio.erros.length)) {
    s.balao(p.uid[i], ensaio.certo);
    g.inventos = [...g.inventos, ensaio.certo].slice(-6);
    encerrar(s, i, o, false, `tentou fazer ${invento.nome} ${vezes(t.erros)} e viu que não dá`);
    return { texto: ensaio.certo, gasta: true };
  }
  const [deu, conserto] = ensaio.erros[Math.min(passo, ensaio.erros.length - 1)] ?? [
    'Não deu certo.',
    'Vou tentar de outro jeito.',
  ];
  o.licao = `${deu} → ${conserto}`;
  o.situacao = 'Deu errado';
  o.ate = Math.max(o.ate, s.tempo + PRAZO_TENTATIVA);
  t.descansa = s.tempo + PENSA * s.rng.entre(0.7, 1.3);
  p.registrar(i, `${s.dataCurta()}: tentou e errou. ${deu}`);
  s.balao(p.uid[i], deu);
  pensarEm(s, i, `${deu} ${conserto}`);
  if (k >= 0) {
    g.errosVistos = { ...g.errosVistos, [k]: Math.max(g.errosVistos[k] ?? 0, passo + 1) };
    const e = i * N_CONHECIMENTOS + k;
    p.entendimento[e] = Math.min(0.9, p.entendimento[e] + 0.12);
    ensinarEmVolta(s, i, k, 0.12 * (1.05 - CONHECIMENTOS[k].dificuldade));
  }
  if (s.rng.chance(desanimo(s, i, o))) {
    p.definirCrenca(i, o.crenca, p.crenca(i, o.crenca) - 0.35);
    p.definirCrenca(i, C.Deus, p.crenca(i, C.Deus) - 0.04);
    pensarEm(s, i, `${deu} Chega, não vou mais tentar isso.`);
    s.balao(p.uid[i], `${deu} Chega, não vou mais tentar isso.`);
    encerrar(s, i, o, false, `desistiu depois de errar ${vezes(t.total)}: “${o.texto}”`);
  }
  return { texto: deu, gasta };
}

/** A chance de largar mão depois de um erro. */
function desanimo(s: Simulacao, i: number, o: Ordem): number {
  const p = s.pessoas;
  const v =
    0.24 -
    p.traco(i, T.Conscienciosidade) * 0.14 -
    p.traco(i, T.Teimosia) * 0.1 -
    Math.max(0, p.crenca(i, C.Deus)) * 0.08 -
    o.prioridade * 0.05;
  return Math.max(0.01, v) * (o.passo!.erros > 1 ? 1 : 0.3);
}

function inventou(s: Simulacao, i: number, o: Ordem, certo: string): void {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  g.inventos = [...g.inventos, certo].slice(-6);
  p.status[i] = Math.min(100, p.status[i] + 10);
  const { total } = o.passo!;
  encerrar(
    s,
    i,
    o,
    true,
    `conseguiu fazer ${o.tentar!.invento!.nome}${total ? `, depois de errar ${vezes(total)}` : ' de primeira'}`,
  );
}

/** Já sabe tudo o que a voz falou: conta, e agora faz de verdade. */
function conseguiu(s: Simulacao, i: number, o: Ordem): void {
  const p = s.pessoas;
  const { total } = o.passo!;
  const k = o.tentar!.ks.at(-1)!;
  encerrar(
    s,
    i,
    o,
    true,
    `conseguiu o que a voz disse${total ? `, depois de errar ${vezes(total)}` : ''}: ${CONHECIMENTOS[k].nome.toLowerCase()}`,
  );
  const obra = OBRA_DE[k as K];
  if (obra === undefined && !o.depois) return;
  s.ordens.set(p.uid[i], {
    ...o,
    ...o.depois,
    prioridade: o.prioridade,
    tipo: 'fazer',
    acao: obra === undefined ? o.depois!.acao : Acao.Construir,
    obra,
    tentar: undefined,
    passo: undefined,
    licao: undefined,
    depois: undefined,
    quieta: true,
    fez: false,
    situacao: 'Vai fazer de verdade',
    ate: s.tempo + 3 * DIA,
  });
}
