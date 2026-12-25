/**
 * Ordens de Deus. Aceitar uma frase que manda fazer algo cria uma ordem, e ela passa na frente da
 * vontade da pessoa: só fica para trás de beber, comer, dormir e se aquecer, e o quanto ela aguenta
 * antes de parar para isso depende da prioridade.
 */
import { dist, dx } from '../mundo/geo';
import type { Simulacao } from '../simulacao';
import type { IdeiaResolvida } from '../../ideias/gramatica';
import { acertarOrdem, CONTRA } from '../../ideias/ordem';
import type { OrdemPedida, OrdemVista, Prioridade } from '../../shared/ordens';
import { SEGUNDOS_POR_DIA } from '../../shared/calendario';
import { Acao, Fase } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import { C } from '../cultura/crencas';
import { K } from '../cultura/conhecimentos';
import { lerObra } from '../../ideias/obra';
import { TipoConstrucao } from '../mundo/construcoes';
import { deixarDeSerAldeia } from '../social/aldeias';
import {
  ajustarRelacaoGrupos,
  criarGrupo,
  escolherAcampamento,
  type Grupo,
  mudarAcampamento,
  nomeCom,
  trocarDeGrupo,
} from '../social/grupos';
import type { Contexto } from './contexto';
import { ACOES } from './acoes';
import { IMPOSSIVEL } from './acoes/tipos';
import { metaDe, novaTentativa, PRAZO_TENTATIVA, type Tentativa, tentarIdeia } from './tentar';
import { obrasDoGrupo, pontoDaObra } from '../obras';
import { querObra } from './acoes/trabalho';
import { SO_ENTENDER } from '../cultura/ensaios';
import { irAPessoa, irParaAcampamento, irParaOutroGrupo, terminar } from './util';

export interface Ordem extends OrdemPedida {
  /** A frase de Deus. */
  texto: string;
  /** Vai para o diário mesmo que a pessoa não esteja marcada. */
  avisar: boolean;
  ate: number;
  situacao: string;
  /** Já fez a ação pelo menos uma vez. */
  fez: boolean;
  /** Mudança: o povo que está andando (-1 = ainda não partiu). */
  grupo: number;
  /** Mudança: de onde saiu, metros que faltam e até quando espera quem ficou para trás. */
  x0: number;
  z0: number;
  falta: number;
  espera: number;
  tentativas: number;
  /** A crença que a frase criou: quem desiste acredita menos nela. */
  crenca: number;
  /** Tentativa: em que pé está, o que o último erro ensinou e o que fazer quando conseguir. */
  passo?: Tentativa;
  licao?: string;
  depois?: OrdemPedida;
  /** O que erguer, quando a ação é construir algo certo. */
  obra?: number;
  /** Já foi contada: termina sem aviso. */
  quieta?: boolean;
}

const DIA = SEGUNDOS_POR_DIA;
/** Abaixo disto (0 a 100) a pessoa para e cuida do corpo, conforme a prioridade. */
const LIMITE = [50, 36, 22];
const PRAZO = { uma_vez: 4 * DIA, alguns_dias: 5 * DIA, sempre: 40 * DIA };
/** Uma casa leva semanas: a ordem de construir espera um ano. */
const PRAZO_OBRA = 40 * DIA;
/** Metros a andar numa direção, e a distância que se quer dos outros povos. */
const CAMINHO = [450, 1300, 3200];
const AFASTAR = [450, 1000, 2200];
/** Maior caminho que se sabe seguir a pé de uma vez (m). */
const LONGE = 5000;
const MUDAR: OrdemPedida = {
  tipo: 'mudar',
  acao: Acao.Migrar,
  comPovo: true,
  separar: false,
  direcao: 'qualquer',
  distancia: 1,
  prioridade: 1,
  dura: 'uma_vez',
};

/** A ordem que uma ideia pronta traz, pela ação que ela mais empurra. */
function ordemDaIdeia(r: IdeiaResolvida): OrdemPedida | undefined {
  if (r.ordem) return r.ordem;
  let acao = -1;
  let maior = 0.19;
  for (const [a, v] of r.efeito.acoes) if (v > maior) [acao, maior] = [a, v];
  if (acao < 0) return undefined;
  return acertarOrdem({
    ...MUDAR,
    tipo: 'fazer',
    acao,
    prioridade: r.forca >= 0.7 ? 1 : 0,
    alvoUid: r.alvoUid,
    alvoGrupo: r.alvoGrupo,
  });
}

/** Dá a ordem a quem aceitou. Quem jurou obedecer põe a voz acima de tudo. */
export function darOrdens(s: Simulacao, r: IdeiaResolvida, aceitaram: number[]): void {
  if (!aceitaram.length) return;
  const p = s.pessoas;
  const pedida = comoConstruir(r) ?? ordemDaIdeia(r);
  const sozinho = aceitaram.length === 1;
  let quem = darTentativas(s, r, aceitaram, pedida);
  if (!pedida || !quem.length) return;
  aceitaram = quem;
  if (pedida.tipo === 'mudar' && pedida.comPovo && aceitaram.length > 1) {
    // De cada povo, um só conduz: quem lidera, ou o mais respeitado entre os que aceitaram.
    const porPovo = new Map<number, number>();
    const peso = (i: number) =>
      (p.idade[i] < 16 ? -1000 : 0) + (s.grupos[p.bando[i]]?.lider === p.uid[i] ? 1000 : 0) + p.status[i];
    for (const i of aceitaram) {
      const j = porPovo.get(p.bando[i]);
      if (j === undefined || peso(i) > peso(j)) porPovo.set(p.bando[i], i);
    }
    quem = [...porPovo.values()];
  }
  const idadeMin = pedida.tipo === 'fazer' ? ACOES[pedida.acao].idadeMin : pedida.tipo === 'mudar' ? 14 : 8;
  for (const i of quem) if (p.idade[i] >= idadeMin) dar(s, i, r, pedida, sozinho);
}

const CONSTRUIR_PEDE: Partial<Record<number, K>> = {
  [TipoConstrucao.Abrigo]: K.Abrigo,
  [TipoConstrucao.Cabana]: K.Cabana,
  [TipoConstrucao.Casa]: K.Casa,
  [TipoConstrucao.Celeiro]: K.Celeiro,
};

/** A frase diz o que construir, e às vezes como: a ordem é fazer isso. */
function comoConstruir(r: IdeiaResolvida): OrdemPedida | undefined {
  const jeito = lerObra(r.texto);
  if (!jeito) return undefined;
  return {
    ...MUDAR,
    tipo: 'fazer',
    acao: Acao.Construir,
    comPovo: false,
    prioridade: r.ordem?.prioridade ?? (r.forca >= 0.7 ? 1 : 0),
    jeito,
  };
}

/** A partir desta idade já se tenta inventar algo. */
const IDADE_TENTAR = 10;

/**
 * Se a frase ensina algo, ou pede uma coisa nova, alguém de cada povo vai tentar: quem tem mais cabeça
 * para isso. Devolve quem sobrou para a ordem comum (quem já sabe fazer).
 */
function darTentativas(s: Simulacao, r: IdeiaResolvida, aceitaram: number[], depois?: OrdemPedida): number[] {
  const ks = r.efeito.conhecimentos.filter((k) => !SO_ENTENDER.includes(k));
  // Para fazer uma casa é preciso, antes, descobrir como se faz uma.
  const saber = depois?.jeito && CONSTRUIR_PEDE[depois.jeito.tipo];
  if (saber !== undefined) ks.splice(0, ks.length, saber);
  if (!ks.length && !r.tentar) return aceitaram;
  if (depois && (depois.tipo !== 'fazer' || CONTRA.includes(depois.acao))) return aceitaram;
  const p = s.pessoas;
  const pedido = saber === undefined ? { ...r.tentar, ks } : { ks };
  const cabeca = (i: number) =>
    p.traco(i, T.Inteligencia) + p.traco(i, T.Curiosidade) + p.traco(i, T.Conscienciosidade) * 0.5;
  const sobra: number[] = [];
  const porPovo = new Map<number, number>();
  for (const i of aceitaram) {
    if (metaDe(s, i, pedido) === null) sobra.push(i);
    else if (p.idade[i] >= IDADE_TENTAR) {
      const j = porPovo.get(p.bando[i]);
      if (j === undefined || cabeca(i) > cabeca(j)) porPovo.set(p.bando[i], i);
    }
  }
  for (const i of porPovo.values())
    dar(
      s,
      i,
      r,
      { ...MUDAR, tipo: 'tentar', acao: -1, prioridade: depois?.prioridade ?? 1, tentar: pedido },
      aceitaram.length === 1,
      depois,
    );
  return sobra;
}

/** Alguém que acredita na ideia resolve, por conta própria, tentar também. */
export function tentarPorConta(s: Simulacao, i: number, k: number, crenca: number, texto: string): void {
  const p = s.pessoas;
  if (p.idade[i] < 13 || s.ordens.has(p.uid[i])) return;
  for (const j of s.membros[p.bando[i]] ?? []) if (s.ordens.get(p.uid[j])?.tentar?.ks.includes(k)) return;
  criar(
    s,
    i,
    { ...MUDAR, tipo: 'tentar', acao: -1, prioridade: 0, tentar: { ks: [k] } },
    texto,
    crenca,
    false,
  );
}

/** Põe a ordem na cabeça de alguém, no lugar da que houver. */
function dar(
  s: Simulacao,
  i: number,
  r: IdeiaResolvida,
  pedida: OrdemPedida,
  avisar: boolean,
  depois?: OrdemPedida,
): void {
  const p = s.pessoas;
  const fe = s.devotos.has(p.uid[i]) ? 2 : p.crenca(i, C.Deus) > 0.6 ? 1 : 0;
  const prioridade = Math.min(2, pedida.prioridade + fe) as Prioridade;
  criar(s, i, { ...pedida, prioridade }, r.texto, s.crencas.criar(r.chave), avisar, depois);
}

function criar(
  s: Simulacao,
  i: number,
  pedida: OrdemPedida,
  texto: string,
  crenca: number,
  avisar: boolean,
  depois?: OrdemPedida,
): void {
  const p = s.pessoas;
  const uid = p.uid[i];
  esquecer(s, uid);
  s.ordens.set(uid, {
    ...pedida,
    texto,
    crenca,
    avisar,
    depois,
    passo: pedida.tipo === 'tentar' ? novaTentativa() : undefined,
    ate:
      s.tempo + (pedida.tipo === 'tentar' ? PRAZO_TENTATIVA : pedida.jeito ? PRAZO_OBRA : PRAZO[pedida.dura]),
    situacao: pedida.tipo === 'tentar' ? 'Pensando em como fazer' : 'Vai começar',
    fez: false,
    grupo: -1,
    x0: p.x[i],
    z0: p.z[i],
    falta: CAMINHO[pedida.distancia],
    espera: 0,
    tentativas: 0,
    obra: pedida.jeito?.tipo,
  });
  // Larga o que está fazendo, a não ser que esteja lutando pela vida.
  if (p.acao[i] !== Acao.Fugir && p.acao[i] !== Acao.Brigar) terminar(s, i);
  p.proximaDecisao[i] = s.tick;
}

/** Tira a ordem da pessoa e, se ela conduzia uma mudança, o povo para onde está. */
export function esquecer(s: Simulacao, uid: number): void {
  const o = s.ordens.get(uid);
  if (!o) return;
  s.ordens.delete(uid);
  if (o.grupo >= 0 && s.marchas.get(o.grupo) === uid) s.marchas.delete(o.grupo);
}

export function encerrar(s: Simulacao, i: number, o: Ordem, cumpriu: boolean, como: string): void {
  const p = s.pessoas;
  esquecer(s, p.uid[i]);
  if (o.quieta) return;
  p.registrar(i, `${s.dataCurta()}: ${como}.`);
  const frase = `${p.nomes[i]} ${como}.`;
  if (o.avisar) s.evento('ideia', frase, [p.uid[i]]);
  else s.eventoPessoal(i, 'ideia', frase);
  if (!cumpriu) return;
  p.sentido[i] = Math.min(100, p.sentido[i] + 30);
  p.definirCrenca(i, C.Deus, p.crenca(i, C.Deus) + 0.03);
}

/** Uma ação comum, se der para fazer agora. */
export function tentar(s: Simulacao, i: number, c: Contexto, a: number): boolean {
  if (s.pessoas.idade[i] < ACOES[a].idadeMin || ACOES[a].pontuar(s, i, c) === IMPOSSIVEL) return false;
  return s.comecar(i, a);
}

/** O corpo não aguenta esperar: cuida dele primeiro. Devolve o que falta, ou vazio. */
function cuidarDoCorpo(s: Simulacao, i: number, c: Contexto, limite: number): [string, boolean] {
  const p = s.pessoas;
  if (p.agua[i] < limite) return ['Parou para beber água', tentar(s, i, c, Acao.Beber)];
  if (p.comida[i] < limite)
    return [
      'Parou para comer',
      [Acao.Comer, Acao.Forragear, Acao.Pescar, Acao.Cacar].some((a) => tentar(s, i, c, a)),
    ];
  if (p.energia[i] < limite * 0.8) return ['Parou para dormir', tentar(s, i, c, Acao.Dormir)];
  if (p.calor[i] < limite * 0.6)
    return ['Parou para se aquecer', [Acao.Aquecer, Acao.FazerFogo].some((a) => tentar(s, i, c, a))];
  return ['', false];
}

/**
 * Antes de decidir por conta própria: quem tem uma ordem, ou cujo povo está de mudança, faz isso.
 * Devolve true se já começou algo.
 */
export function seguirOrdem(s: Simulacao, i: number, c: Contexto): boolean {
  const p = s.pessoas;
  const o = s.ordens.get(p.uid[i]);
  const guia = s.marchas.get(p.bando[i]);
  const daMarcha = guia === undefined ? undefined : s.ordens.get(guia);
  const prioridade = o?.prioridade ?? daMarcha?.prioridade;
  if (prioridade === undefined) return false;
  if (o?.fez && o.tipo === 'fazer' && o.dura === 'uma_vez' && o.acao !== Acao.Matar) {
    encerrar(s, i, o, true, `cumpriu a ordem da voz: “${o.texto}”`);
    return false;
  }
  const [falta, comecou] = cuidarDoCorpo(s, i, c, LIMITE[prioridade]);
  if (falta) {
    if (o) o.situacao = falta;
    return comecou;
  }
  if (s.ehNoite && (prioridade < 2 || p.energia[i] < 40) && o?.acao !== Acao.FazerFogo) {
    if (o) o.situacao = 'Espera amanhecer';
    return false;
  }
  if (o?.passo) return tentarIdeia(s, i, o, c);
  if (o && o.tipo !== 'mudar') return o.tipo === 'ir' ? irAte(s, i, o) : fazer(s, i, o, c);
  if (o && o.grupo < 0) partir(s, i, o);
  return acompanhar(s, i);
}

function fazer(s: Simulacao, i: number, o: Ordem, c: Contexto): boolean {
  const p = s.pessoas;
  if (o.alvoUid !== undefined && CONTRA.includes(o.acao)) {
    const j = p.indiceDoUid(o.alvoUid);
    if (j < 0) {
      encerrar(s, i, o, true, `ficou sem quem procurar: “${o.texto}”`);
      return false;
    }
    if (dist(p.x[i], p.z[i], p.x[j], p.z[j]) > 300) {
      o.situacao = `Procurando ${p.nomes[j]}`;
      return caminharAoPovo(s, i, p.bando[j]);
    }
    c.inimigo = j;
    c.afetoInimigo = -1;
    o.situacao = 'Cumprindo agora';
    return s.comecar(i, o.acao);
  }
  // Uma ordem que dura dias deixa um tempo para o resto da vida.
  if ((o.dura !== 'uma_vez' || o.obra !== undefined) && o.prioridade < 2 && !s.rng.chance(0.6)) return false;
  if (o.obra !== undefined ? querObra(s, i, o.obra, o.jeito) : tentar(s, i, c, o.acao)) {
    o.situacao = o.obra !== undefined ? emQuePe(s, i, o.obra, 'Escolhendo o lugar') : 'Cumprindo agora';
    if (p.fase[i] === Fase.Livre && o.obra === undefined) o.fez = true;
    return true;
  }
  o.situacao =
    o.obra !== undefined
      ? emQuePe(s, i, o.obra, 'Não acha chão plano e seco perto do povo')
      : o.fez
        ? 'Faz sempre que pode'
        : 'Ainda não achou como';
  return false;
}

/** O que falta na obra que a pessoa recebeu a ordem de erguer. */
function emQuePe(s: Simulacao, i: number, tipo: number, semObra: string): string {
  const c = s.construcoes;
  const p = s.pessoas;
  const k = obrasDoGrupo(s, p.bando[i]).find((q) => c.aux[q] === tipo && c.uid[q] === p.uid[i]);
  return (k !== undefined && pontoDaObra(s, k)) || semObra;
}

/** A pessoa está mesmo fazendo (e não só indo): a ordem conta como cumprida quando terminar. */
export function marcarFeita(s: Simulacao, i: number): void {
  const o = s.ordens.get(s.pessoas.uid[i]);
  if (o && o.tipo === 'fazer' && o.obra === undefined && o.acao === s.pessoas.acao[i]) o.fez = true;
}

/** Quem recebeu a ordem de construir só cumpre quando a obra fica de pé. */
export function obraDaOrdem(s: Simulacao, uid: number, tipo: number): void {
  const o = s.ordens.get(uid);
  if (o?.tipo === 'fazer' && o.obra === tipo) o.fez = true;
}

function caminharAoPovo(s: Simulacao, i: number, g: number): boolean {
  s.pessoas.acao[i] = Acao.Explorar;
  return g === s.pessoas.bando[i] ? irParaAcampamento(s, i, 10, LONGE) : irParaOutroGrupo(s, i, g, 10, LONGE);
}

function irAte(s: Simulacao, i: number, o: Ordem): boolean {
  const p = s.pessoas;
  const j = o.alvoUid === undefined ? -1 : p.indiceDoUid(o.alvoUid);
  const g = j >= 0 ? p.bando[j] : (o.alvoGrupo ?? -1);
  if (!s.grupos[g]?.ativo) {
    encerrar(s, i, o, false, `não achou mais quem procurava: “${o.texto}”`);
    return false;
  }
  const [x, z] = j >= 0 ? [p.x[j], p.z[j]] : [s.grupos[g].x, s.grupos[g].z];
  const d = dist(p.x[i], p.z[i], x, z);
  const nome = j >= 0 ? p.nomes[j] : nomeCom(s.grupos[g], 'o');
  if (d < (j >= 0 ? 6 : 25)) {
    encerrar(s, i, o, true, `chegou até ${nome}, como a voz mandou`);
    return false;
  }
  o.situacao = `A caminho de ${nome}`;
  if (j >= 0 && d < 200) {
    p.acao[i] = Acao.Conversar;
    irAPessoa(s, i, j, 2.5);
    return true;
  }
  if (caminharAoPovo(s, i, g)) return true;
  o.situacao = `Não sabe o caminho até ${nome}`;
  return false;
}

/** Quanto alguém topa largar tudo e ir com quem ouviu a voz. */
function topaIr(s: Simulacao, j: number, i: number): boolean {
  const p = s.pessoas;
  const r = p.relacao(j, p.uid[i]);
  const laco = r < 0 ? 0 : p.relAfeto[r] * 0.5 + p.relRespeito[r] * 0.4;
  return (
    0.3 +
      laco +
      (p.ehFamilia(i, p.uid[j]) ? 0.35 : 0) +
      p.traco(j, T.Conformismo) * 0.2 -
      p.traco(j, T.Teimosia) * 0.2 +
      p.traco(i, T.Extroversao) * 0.1 +
      s.rng.entre(-0.15, 0.15) >
    0.48
  );
}

/** Define quem vai junto e põe o povo na estrada. */
function partir(s: Simulacao, i: number, o: Ordem): void {
  const p = s.pessoas;
  const eu = p.uid[i];
  let g = s.grupos[p.bando[i]];
  const adultos = s.membros[g.id].filter((j) => j !== i && p.idade[j] >= 14);
  const lider = g.lider === eu;
  let contar: string;
  const vao = !o.comPovo ? [] : lider && !o.separar ? adultos : adultos.filter((j) => topaIr(s, j, i));
  if (o.comPovo && !o.separar && vao.length * 2 >= adultos.length) {
    // O povo inteiro vai; quem convenceu a maioria passa a conduzir.
    if (!lider && adultos.length >= 2) {
      g.lider = eu;
      g.lideranca = true;
      p.status[i] = Math.min(100, p.status[i] + 20);
      if (g.nome.startsWith('Família')) g.nome = `Bando de ${p.nomes[i]}`;
      contar = `convenceu ${nomeCom(g, 'o')} a partir e agora conduz todos`;
    } else contar = `juntou ${nomeCom(g, 'o')} e partiu, como a voz mandou`;
    if (g.aldeia) deixarDeSerAldeia(s, g);
  } else {
    const antigo = g;
    const nome = vao.length ? `Bando de ${p.nomes[i]}` : `Acampamento de ${p.nomes[i]}`;
    g = s.grupos[criarGrupo(s, nome, antigo.x, antigo.z)];
    antigo.ultimaDivisao = s.tempo;
    for (const j of [i, ...vao]) trocarDeGrupo(s, j, g.id);
    if (vao.length) {
      g.lider = eu;
      g.lideranca = true;
      ajustarRelacaoGrupos(s, g.id, antigo.id, -0.1);
    }
    const n = vao.length;
    contar = n
      ? `deixou ${nomeCom(antigo, 'o')} com ${n} ${n === 1 ? 'pessoa' : 'pessoas'} e partiu, como a voz mandou`
      : o.comPovo
        ? `não convenceu ninguém e partiu sem ${nomeCom(antigo, 'o')}`
        : `deixou ${nomeCom(antigo, 'o')} e partiu, como a voz mandou`;
  }
  o.grupo = g.id;
  s.marchas.set(g.id, eu);
  o.ate = s.tempo + (6 + o.distancia * 8) * DIA;
  p.registrar(i, `${s.dataCurta()}: ${contar}.`);
  s.evento('grupo', `${p.nomes[i]} ${contar}.`, [eu]);
  s.balao(eu, vao.length ? 'Peguem tudo. Vamos embora daqui.' : 'Vou embora daqui.');
  proximaParada(s, i, o, g);
  for (const j of s.membros[g.id])
    if (j !== i && p.fase[j] !== Fase.Livre && p.acao[j] !== Acao.Dormir && p.acao[j] !== Acao.Brigar)
      terminar(s, j);
}

/** Vai com o povo até o próximo acampamento. */
function acompanhar(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const guia = s.marchas.get(g.id);
  if (guia === undefined || dist(p.x[i], p.z[i], g.x, g.z) < 25) return false;
  const j = p.indiceDoUid(guia);
  p.acao[i] = Acao.Migrar;
  p.alvoPessoa[i] = j === i ? -1 : j;
  p.alvoUid[i] = j === i ? 0 : guia;
  return irParaAcampamento(s, i, s.rng.entre(4, 14), LONGE);
}

/** Metros até o acampamento de outro povo mais perto do ponto. */
function vizinhoMaisPerto(s: Simulacao, x: number, z: number, menos: number): number {
  let m = Infinity;
  for (const g of s.grupos)
    if (g.ativo && g.id !== menos && s.membros[g.id].length) m = Math.min(m, dist(g.x, g.z, x, z));
  return m;
}

function destino(s: Simulacao, o: Ordem): [number, number] | null {
  const j = o.alvoUid === undefined ? -1 : s.pessoas.indiceDoUid(o.alvoUid);
  if (j >= 0) return [s.pessoas.x[j], s.pessoas.z[j]];
  const g = s.grupos[o.alvoGrupo ?? -1];
  return g?.ativo ? [g.x, g.z] : null;
}

/** Já andou o que a voz pediu? */
function jaBasta(s: Simulacao, o: Ordem, g: Grupo): boolean {
  if (o.direcao === 'longe') return vizinhoMaisPerto(s, g.x, g.z, g.id) >= AFASTAR[o.distancia];
  if (o.direcao === 'alvo') {
    const d = destino(s, o);
    return !d || dist(d[0], d[1], g.x, g.z) < 160;
  }
  return o.falta <= 100;
}

/** Quanto o ponto avança no rumo pedido (m); negativo ou pouco = não serve. */
function avanco(s: Simulacao, o: Ordem, g: Grupo, x: number, z: number): number {
  switch (o.direcao) {
    case 'norte':
      return g.z - z;
    case 'sul':
      return z - g.z;
    case 'leste':
      return dx(g.x, g.z, x, z);
    case 'oeste':
      return -dx(g.x, g.z, x, z);
    case 'longe': {
      const antes = vizinhoMaisPerto(s, g.x, g.z, g.id);
      return antes === Infinity ? 1000 : vizinhoMaisPerto(s, x, z, g.id) - antes;
    }
    case 'alvo': {
      const d = destino(s, o);
      return d ? dist(d[0], d[1], g.x, g.z) - dist(d[0], d[1], x, z) : -1;
    }
    default:
      return dist(o.x0, o.z0, x, z) - dist(o.x0, o.z0, g.x, g.z);
  }
}

/** Escolhe o próximo acampamento do caminho, perto da água. */
function proximaParada(s: Simulacao, i: number, o: Ordem, g: Grupo): boolean {
  const longe = o.direcao === 'longe' || o.direcao === 'alvo' ? 600 : Math.max(280, Math.min(600, o.falta));
  const lugar = escolherAcampamento(s, g.x, g.z, 180, longe, g.id, (x, z) => {
    const a = avanco(s, o, g, x, z);
    return a < 60 ? -Infinity : a * 0.2;
  });
  if (!lugar) return false;
  o.falta -= Math.max(0, avanco(s, o, g, ...lugar));
  mudarAcampamento(s, g.id, lugar[0], lugar[1]);
  g.fundado = s.tempo;
  o.espera = s.tempo + 1.3 * DIA;
  o.tentativas = 0;
  o.situacao = s.membros[g.id].length > 1 ? 'Conduzindo o povo' : 'A caminho';
  s.pessoas.proximaDecisao[i] = s.tick;
  return true;
}

/** Uma vez por segundo do mundo: prazos, e o povo em marcha segue para a próxima parada. */
export function passoOrdens(s: Simulacao): void {
  if (!s.ordens.size) return;
  const p = s.pessoas;
  for (const [uid, o] of [...s.ordens]) {
    const i = p.indiceDoUid(uid);
    if (i < 0) {
      esquecer(s, uid);
      continue;
    }
    const g = o.grupo >= 0 ? s.grupos[o.grupo] : null;
    if (s.tempo > o.ate) {
      if (g) encerrar(s, i, o, true, `parou de andar e ficou ${nomeCom(g, 'no')}`);
      else if (o.fez) encerrar(s, i, o, true, `cumpriu a ordem da voz: “${o.texto}”`);
      else encerrar(s, i, o, false, `não conseguiu cumprir a ordem da voz: “${o.texto}”`);
      continue;
    }
    if (!g) continue;
    if (!g.ativo || p.bando[i] !== g.id) {
      esquecer(s, uid);
      continue;
    }
    s.situar(g.x, g.z);
    if (s.ehNoite && o.prioridade < 2) continue;
    let perto = 0;
    const membros = s.membros[g.id];
    for (const j of membros) if (dist(p.x[j], p.z[j], g.x, g.z) < 90) perto++;
    const euCheguei = dist(p.x[i], p.z[i], g.x, g.z) < 60;
    if (!(euCheguei && perto >= membros.length * 0.6) && s.tempo < o.espera) continue;
    if (jaBasta(s, o, g)) {
      const km = dist(o.x0, o.z0, g.x, g.z);
      const total = membros.length;
      encerrar(
        s,
        i,
        o,
        true,
        total > 1
          ? `levou ${total} pessoas para um lugar novo, a ${Math.round(km / 10) * 10} metros de onde viviam`
          : `chegou a um lugar novo, a ${Math.round(km / 10) * 10} metros de onde vivia`,
      );
    } else if (!proximaParada(s, i, o, g) && ++o.tentativas >= 4) {
      const parou = dist(o.x0, o.z0, g.x, g.z) > 150;
      encerrar(
        s,
        i,
        o,
        parou,
        parou
          ? 'não achou caminho para ir mais longe e ficou por ali'
          : 'não achou para onde levar o povo: em volta não há água ou não há passagem',
      );
    }
  }
  s.situarEmCasa();
}

/** Texto da ordem para a ficha. */
export function ordemVista(s: Simulacao, i: number): OrdemVista | undefined {
  const o = s.ordens.get(s.pessoas.uid[i]);
  if (o) return { texto: o.texto, situacao: o.situacao, licao: o.licao };
  return undefined;
}
