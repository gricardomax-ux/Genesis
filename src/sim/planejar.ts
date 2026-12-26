/**
 * De onde sai o plano de uma construção. Quase todo mundo copia algo que viu: a casa de quem admira, a
 * própria casa, o que o povo costuma fazer. Mas ninguém copia igual: cada um deixa um toque seu. Só quem
 * tem cabeça para isso arrisca algo que nunca viu, e o que dá certo os outros passam a copiar.
 */
import { M } from '../shared/materiais';
import {
  areaDe,
  efeitosDe,
  Enfeite,
  esteiosBons,
  Fogo,
  Forma,
  PADRAO,
  Parede,
  type Plano,
  raioDoPlano,
  Telhado,
  temPlano,
  TINTAS,
} from '../shared/plano';
import { K } from './cultura/conhecimentos';
import { C } from './cultura/crencas';
import { acharFonte } from './ia/oficio';
import { TipoConstrucao } from './mundo/construcoes';
import { deposito } from './obras';
import { T } from './pessoas/tracos';
import type { Simulacao } from './simulacao';

/** O que se pediu para uma construção: o que muda no plano, e quanto a mais ou a menos. */
export interface Desejo {
  tipo: number;
  muda: Partial<Plano>;
  soma: Partial<Record<'larg' | 'alto' | 'esteios' | 'janelas' | 'camadas' | 'anexos', number>>;
  /** Enfeites pedidos (somados). */
  enfeites: number;
  /** Cada pedido em palavras. */
  partes: string[];
}

/** O que um povo se lembra de já ter feito bem: um modelo por tipo de construção. */
export interface Modelo {
  plano: Plano;
  uid: number;
  valor: number;
}

const casa = (p: Plano) => p.forma === Forma.Reta || p.forma === Forma.Redonda;
const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Mantém o plano dentro do que mãos e varas conseguem. */
export function ajeitar(p: Plano, tipo: number): Plano {
  const q = { ...p };
  if (q.forma === Forma.Tenda) {
    q.larg = q.fundo = entre(q.larg, 3.2, 5.6);
    q.alto = entre(q.alto, 2.3, 3.8);
    q.esteios = entre(q.esteios, 7, 18);
    q.camadas = entre(q.camadas, 2, 5);
  } else if (q.forma === Forma.Mastro) q.camadas = entre(q.camadas, 1, 5);
  else if (q.forma === Forma.Cercado) {
    const n = tipo === TipoConstrucao.Cerca ? 60 : 18;
    q.esteios = entre(q.esteios, n * 0.8, n * 1.7) | 0;
    q.camadas = entre(q.camadas, 1, 4);
    q.alto = entre(q.alto, 1, 2.3);
  } else {
    const celeiro = tipo === TipoConstrucao.Celeiro;
    if (q.forma === Forma.Redonda) {
      q.larg = q.fundo = celeiro ? entre(q.larg, 2.2, 3.4) : entre(q.larg, 3.6, 7);
      q.varanda = 0;
      if (q.telhado !== Telhado.Duas) q.telhado = Telhado.Duas;
    } else {
      q.larg = celeiro ? entre(q.larg, 2.4, 4.5) : entre(q.larg, 3.8, 11);
      q.fundo = celeiro ? entre(q.fundo, 2.2, 3.2) : entre(q.fundo, 3.2, 6);
    }
    q.alto = entre(q.alto, 1.45, 2.7);
    q.esteios = entre(q.esteios, 4, 30);
    q.base = entre(q.base, 0, 3);
    q.portas = entre(q.portas, 1, q.larg < 4.6 ? 1 : 2);
    q.janelas = celeiro ? 0 : entre(q.janelas, 0, 6);
    q.subida = entre(q.subida, 0.9, 3.4);
    q.camadas = entre(q.camadas, 2, 7);
    q.andares = celeiro ? 1 : entre(q.andares, 1, 2);
    q.anexos = celeiro ? 0 : entre(q.anexos, 0, 2);
    // Fogo em cima de um piso de varas é pedir para queimar tudo.
    if (q.piso > 0.3 || celeiro) q.fogo = Fogo.Sem;
    if (q.telhado === Telhado.Reto) q.varanda = 0;
  }
  return q;
}

/** O mesmo plano, no tamanho de sempre, quando o lugar é apertado. */
export function caber(p: Plano, tipo: number): Plano {
  const d = PADRAO[tipo];
  const q = ajeitar({ ...p, anexos: 0, varanda: 0 }, tipo);
  if (raioDoPlano(q) <= raioDoPlano(d)) return q;
  if (q.forma === d.forma) return { ...q, larg: Math.min(q.larg, d.larg), fundo: Math.min(q.fundo, d.fundo) };
  return ajeitar({ ...q, larg: d.larg * 0.8, fundo: d.fundo * 0.8 }, tipo);
}

/** O que se muda depois que a casa caiu, e o que se diz disso. */
export function reforcar(p: Plano, tipo: number): { plano: Plano; licao: string } {
  const bons = esteiosBons(p);
  if (p.piso > 0.5 && p.parede === Parede.Pedra)
    return { plano: { ...p, parede: Parede.Tranca }, licao: 'Pedra em cima de estaca pesa demais.' };
  if (p.quedas > 2 && p.andares > 1)
    return { plano: { ...p, andares: 1 }, licao: 'Um andar em cima do outro, eu ainda não sei segurar.' };
  if (p.andares > 1 && p.base < 2)
    return {
      plano: ajeitar({ ...p, base: 2, esteios: Math.max(p.esteios + 3, bons) }, tipo),
      licao: 'Para subir tanto, precisa de pedra embaixo e mais esteios.',
    };
  if (p.esteios < bons * 1.25)
    return {
      plano: ajeitar({ ...p, esteios: Math.max(p.esteios + 3, bons) }, tipo),
      licao: 'Faltou esteio. Desta vez vão mais.',
    };
  if (p.alto > 2.1) return { plano: { ...p, alto: 2 }, licao: 'Ficou alta demais. Vou fazer mais baixa.' };
  if (p.telhado === Telhado.Reto)
    return { plano: { ...p, telhado: Telhado.Duas }, licao: 'Barro no teto pesa demais.' };
  return {
    plano: ajeitar({ ...p, larg: p.larg * 0.85, andares: 1 }, tipo),
    licao: 'Era grande demais para o que segurava.',
  };
}

// ---------------------------------------------------------------------------
// O que nunca se viu
// ---------------------------------------------------------------------------

interface Novidade {
  id: string;
  /** Como o povo conta: "uma casa com janela". */
  nome: string;
  tem: (p: Plano) => boolean;
  /** Dá para imaginar isso aqui? */
  vale?: (s: Simulacao, i: number, p: Plano, tipo: number) => boolean;
  por: (p: Plano, s: Simulacao) => Partial<Plano>;
}

/** Há tijolo queimado no monte para começar uma casa. */
const TIJOLOS = 20;
const temTijolo = (s: Simulacao, i: number) =>
  s.construcoes.quantos(deposito(s, s.pessoas.bando[i]), M.Tijolo) >= TIJOLOS;
const ha = (s: Simulacao, i: number, m: M) => acharFonte(s, i, m) !== null;
const moradia = (tipo: number) => tipo === TipoConstrucao.Cabana || tipo === TipoConstrucao.Casa;

const NOVIDADES: Novidade[] = [
  {
    id: 'janela',
    nome: 'com janela',
    tem: (p) => p.janelas > 0,
    vale: (_s, _i, _p, t) => moradia(t),
    por: (_p, s) => ({ janelas: s.rng.inteiro(1, 2) }),
  },
  {
    id: 'duas-portas',
    nome: 'com duas portas',
    tem: (p) => p.portas > 1,
    vale: (_s, _i, p, t) => moradia(t) && p.larg > 4.7,
    por: () => ({ portas: 2 }),
  },
  {
    id: 'reta',
    nome: 'de cantos',
    tem: (p) => p.forma === Forma.Reta,
    vale: (_s, _i, p) => casa(p),
    por: (p) =>
      p.larg < 3.5
        ? { forma: Forma.Reta, larg: 3.2, fundo: 2.5 }
        : { forma: Forma.Reta, larg: p.larg * 1.05, fundo: Math.max(3.4, p.larg * 0.8) },
  },
  {
    id: 'redonda',
    nome: 'redonda',
    tem: (p) => p.forma === Forma.Redonda,
    vale: (_s, _i, p) => casa(p),
    por: (p) => ({ forma: Forma.Redonda, larg: Math.min(6.4, Math.sqrt(areaDe(p) * 1.27)), subida: 2.4 }),
  },
  {
    id: 'pedra',
    nome: 'de pedra',
    tem: (p) => p.parede === Parede.Pedra,
    vale: (s, i, p) => casa(p) && p.piso < 0.5 && ha(s, i, M.Pedra),
    por: (p) => ({ parede: Parede.Pedra, base: Math.max(1, p.base) }),
  },
  {
    id: 'tronco',
    nome: 'de troncos',
    tem: (p) => p.parede === Parede.Tronco,
    vale: (s, i, p) => casa(p) && s.pessoas.ferramenta[i] > 0 && ha(s, i, M.Tronco),
    por: () => ({ parede: Parede.Tronco }),
  },
  {
    id: 'tijolo',
    nome: 'de tijolo',
    tem: (p) => p.parede === Parede.Tijolo,
    vale: (s, i, p) => casa(p) && p.piso < 0.5 && temTijolo(s, i),
    por: (p) => ({ parede: Parede.Tijolo, base: Math.max(1, p.base) }),
  },
  {
    id: 'palha',
    nome: 'de palha',
    tem: (p) => p.parede === Parede.Palha,
    vale: (s, i, p) => casa(p) && ha(s, i, M.Palha),
    por: () => ({ parede: Parede.Palha }),
  },
  {
    id: 'comodo',
    nome: 'com um cômodo a mais',
    tem: (p) => p.anexos > 0,
    vale: (_s, _i, _p, t) => moradia(t),
    por: (p) => ({ anexos: p.anexos + 1 }),
  },
  {
    id: 'varanda',
    nome: 'com varanda',
    tem: (p) => p.varanda > 0,
    vale: (_s, _i, p, t) => moradia(t) && p.forma === Forma.Reta && p.telhado !== Telhado.Reto,
    por: (p) => ({ varanda: 1, alto: Math.max(1.95, p.alto) }),
  },
  {
    id: 'estacas',
    nome: 'sobre estacas',
    tem: (p) => p.piso > 0.5,
    vale: (_s, _i, p, t) => moradia(t) && p.parede !== Parede.Pedra,
    por: (p) => ({
      piso: 1,
      base: 0,
      fogo: Fogo.Sem,
      parede: p.parede === Parede.Barro ? Parede.Tranca : p.parede,
      esteios: p.esteios + 2,
    }),
  },
  {
    id: 'andar',
    nome: 'de dois andares',
    tem: (p) => p.andares > 1,
    vale: (s, i, p, t) => t === TipoConstrucao.Casa && p.piso < 0.5 && s.pessoas.ferramenta[i] > 0,
    por: () => ({ andares: 2 }),
  },
  {
    id: 'fogo',
    nome: 'com o fogo dentro',
    tem: (p) => p.fogo > 0,
    vale: (s, i, p, t) => moradia(t) && p.piso < 0.3 && s.pessoas.sabe(i, K.Fogo),
    por: () => ({ fogo: Fogo.Chao }),
  },
  {
    id: 'chamine',
    nome: 'com chaminé',
    tem: (p) => p.fogo === Fogo.Chamine,
    vale: (s, i, p, t) =>
      moradia(t) &&
      p.piso < 0.3 &&
      (s.pessoas.sabe(i, K.Forno) || (s.pessoas.sabe(i, K.Ceramica) && p.fogo > 0)) &&
      ha(s, i, M.Barro),
    por: () => ({ fogo: Fogo.Chamine }),
  },
  {
    id: 'quatro-aguas',
    nome: 'com telhado de quatro águas',
    tem: (p) => p.telhado === Telhado.Quatro,
    vale: (_s, _i, p) => p.forma === Forma.Reta,
    por: () => ({ telhado: Telhado.Quatro }),
  },
  {
    id: 'uma-agua',
    nome: 'com telhado caindo para um lado só',
    tem: (p) => p.telhado === Telhado.Uma,
    vale: (_s, _i, p) => p.forma === Forma.Reta && p.andares === 1,
    por: () => ({ telhado: Telhado.Uma, varanda: 0 }),
  },
  {
    id: 'teto-reto',
    nome: 'com teto reto de barro',
    tem: (p) => p.telhado === Telhado.Reto,
    vale: (s, i, p) => p.forma === Forma.Reta && p.larg < 8 && ha(s, i, M.Barro),
    por: (p) => ({ telhado: Telhado.Reto, varanda: 0, esteios: p.esteios + 1 }),
  },
  {
    id: 'comprida',
    nome: 'bem comprida, para muita gente',
    tem: (p) => p.forma === Forma.Reta && p.larg > 8.4,
    vale: (_s, _i, p, t) => t === TipoConstrucao.Casa && p.forma === Forma.Reta,
    por: (p) => ({ larg: 9.6, esteios: p.esteios + 4 }),
  },
  {
    id: 'base',
    nome: 'com pedra no pé da parede',
    tem: (p) => p.base > 0,
    vale: (s, i, p) => casa(p) && p.piso < 0.5 && ha(s, i, M.Pedra),
    por: () => ({ base: 1 }),
  },
  {
    id: 'rostos',
    nome: 'com cinco rostos',
    tem: (p) => p.camadas > 4,
    vale: (_s, _i, p) => p.forma === Forma.Mastro,
    por: () => ({ camadas: 5 }),
  },
  {
    id: 'chifres',
    nome: 'com chifres no alto',
    tem: (p) => (p.enfeites & Enfeite.Chifres) > 0,
    vale: (_s, _i, p) => p.forma === Forma.Mastro,
    por: (p) => ({ enfeites: p.enfeites | Enfeite.Chifres }),
  },
  {
    id: 'cerca-alta',
    nome: 'alta e fechada, que ninguém pula',
    tem: (p) => p.alto > 1.9,
    vale: (_s, _i, p, t) => p.forma === Forma.Cercado && t === TipoConstrucao.Cerca,
    por: (p) => ({ alto: 2.1, esteios: p.esteios * 1.5 }),
  },
];

/** O que os outros contam de uma novidade: "casa com janela". */
export function nomeDaNovidade(id: string, tipo: number): string {
  const nome =
    { 1: 'abrigo', 2: 'cabana', 3: 'cerca', 4: 'totem', 10: 'curral', 11: 'casa', 12: 'celeiro' }[tipo] ?? '';
  const n = NOVIDADES.find((q) => q.id === id)?.nome ?? '';
  return `${nome} ${/^(abrigo|totem|curral|celeiro)$/.test(nome) ? n.replace(/^redonda/, 'redondo') : n}`;
}

// ---------------------------------------------------------------------------
// O toque de cada um
// ---------------------------------------------------------------------------

type Toque = [texto: string, peso: number, por: (p: Plano, s: Simulacao) => Partial<Plano> | null];

function toquesDe(s: Simulacao, i: number): Toque[] {
  const p = s.pessoas;
  const t = (k: T) => p.traco(i, k);
  const capricho = t(T.Conscienciosidade);
  const vaidade = Math.max(t(T.Narcisismo), t(T.Ambicao));
  const medo = Math.max(t(T.Desconfianca), t(T.Neuroticismo));
  const por = (e: number) => (q: Plano) => (q.enfeites & e ? null : { enfeites: q.enfeites | e });
  const reta = (q: Plano) => q.forma === Forma.Reta;
  return [
    [
      'pôs a porta mais para o lado',
      0.8,
      (q, w) =>
        reta(q) && q.portas === 1 ? { portaX: (w.rng.chance(0.5) ? 1 : -1) * w.rng.entre(0.5, 1.6) } : null,
    ],
    [
      'fez um pouco maior',
      0.3 + vaidade * 0.9,
      (q) => (casa(q) || q.forma === Forma.Tenda ? { larg: q.larg * 1.08 } : null),
    ],
    [
      'fez um pouco menor',
      0.15 + t(T.Preguica) * 0.6,
      (q) => (casa(q) || q.forma === Forma.Tenda ? { larg: q.larg * 0.93 } : null),
    ],
    [
      'subiu mais a parede',
      0.2 + vaidade * 0.7,
      (q) => (q.forma === Forma.Mastro ? null : { alto: q.alto * 1.08 }),
    ],
    ['deixou o telhado mais em pé', 0.35, (q) => (casa(q) ? { subida: q.subida * 1.15 } : null)],
    ['deixou o telhado mais baixo', 0.25, (q) => (casa(q) ? { subida: q.subida * 0.86 } : null)],
    [
      'engrossou a cobertura',
      0.2 + capricho * 0.8,
      (q) => (casa(q) || q.forma === Forma.Tenda ? { camadas: q.camadas + 1 } : null),
    ],
    [
      'cobriu com menos camadas',
      t(T.Preguica) * 0.8,
      (q) => ((casa(q) || q.forma === Forma.Tenda) && q.camadas > 2 ? { camadas: q.camadas - 1 } : null),
    ],
    [
      'pôs mais esteios',
      0.15 + (capricho + medo) * 0.5,
      (q) => (q.forma === Forma.Mastro || q.forma === Forma.Cercado ? null : { esteios: q.esteios + 2 }),
    ],
    [
      'poupou um esteio',
      t(T.Preguica) * 0.5 + t(T.Impulsividade) * 0.3,
      (q) => (casa(q) && q.esteios > 5 ? { esteios: q.esteios - 1 } : null),
    ],
    [
      'pôs mais uma fiada de pedra',
      capricho * 0.5,
      (q) => (casa(q) && q.base > 0 && q.base < 3 ? { base: q.base + 1 } : null),
    ],
    [
      'abriu mais uma janela',
      0.2 + t(T.Extroversao) * 0.6,
      (q) => (q.janelas > 0 ? { janelas: q.janelas + 1 } : null),
    ],
    ['fechou uma janela', medo * 0.7, (q) => (q.janelas > 0 ? { janelas: q.janelas - 1 } : null)],
    [
      'pintou uma faixa',
      p.sabe(i, K.Pintura) ? 0.5 + t(T.Criatividade) : t(T.Criatividade) * 0.25,
      (q, w) =>
        casa(q) ? { enfeites: q.enfeites | Enfeite.Faixa, cor: w.rng.inteiro(0, TINTAS.length - 1) } : null,
    ],
    [
      'deixou as mãos da família na parede',
      (p.sabe(i, K.Pintura) ? 0.4 : 0.05) + p.filhos[i].length * 0.12,
      (q) => (casa(q) ? por(Enfeite.Maos)(q) : null),
    ],
    [
      'pendurou chifres na entrada',
      0.15 + t(T.Coragem) * 0.35 + vaidade * 0.25,
      (q) => (q.forma === Forma.Mastro || q.forma === Forma.Cercado ? null : por(Enfeite.Chifres)(q)),
    ],
    [
      'fincou um crânio na porta',
      Math.max(0, p.crenca(i, C.Espiritos)) * 0.4 + t(T.Agressividade) * 0.3,
      (q) => (q.forma === Forma.Mastro || q.forma === Forma.Cercado ? null : por(Enfeite.Cranio)(q)),
    ],
    [
      'arrumou pedras claras no caminho',
      capricho * 0.4 + t(T.Amabilidade) * 0.2,
      (q) => (casa(q) ? por(Enfeite.Pedras)(q) : null),
    ],
    [
      'pôs um banco do lado de fora',
      t(T.Extroversao) * 0.5 + t(T.Amabilidade) * 0.2,
      (q) => (casa(q) ? por(Enfeite.Banco)(q) : null),
    ],
    [
      'tirou os enfeites',
      (1 - vaidade) * 0.2,
      (q) => (q.enfeites && q.forma !== Forma.Mastro ? { enfeites: 0 } : null),
    ],
    [
      'trocou a tinta',
      0.4,
      (q, w) =>
        q.enfeites & 3 || q.forma === Forma.Mastro ? { cor: w.rng.inteiro(0, TINTAS.length - 1) } : null,
    ],
    [
      'entalhou mais um rosto',
      0.4 + vaidade,
      (q) => (q.forma === Forma.Mastro && q.camadas < 4 ? { camadas: q.camadas + 1 } : null),
    ],
    ['virou os rostos para os lados', 0.5, (q) => (q.forma === Forma.Mastro ? por(Enfeite.Faixa)(q) : null)],
    ['deixou sem asas', 0.3, (q) => (q.forma === Forma.Mastro ? por(Enfeite.Banco)(q) : null)],
    [
      'passou mais uma vara',
      0.3 + medo * 0.5,
      (q) => (q.forma === Forma.Cercado ? { camadas: q.camadas + 1 } : null),
    ],
    [
      'fincou os mourões mais juntos',
      0.3 + medo * 0.6,
      (q) => (q.forma === Forma.Cercado ? { esteios: Math.round(q.esteios * 1.12) } : null),
    ],
  ];
}

/** Toques que se desmentem. */
const OPOSTOS = [
  ['fez um pouco maior', 'fez um pouco menor'],
  ['deixou o telhado mais em pé', 'deixou o telhado mais baixo'],
  ['engrossou a cobertura', 'cobriu com menos camadas'],
  ['pôs mais esteios', 'poupou um esteio'],
  ['abriu mais uma janela', 'fechou uma janela', 'fez com janela'],
  ['tirou os enfeites', 'pintou uma faixa', 'trocou a tinta', 'pendurou chifres na entrada'],
];

/** Escolhe um dos toques, com mais chance para os de mais peso. */
function tocar(s: Simulacao, i: number, p: Plano, tipo: number, presos: Set<string>): Plano {
  const l = toquesDe(s, i).filter(
    ([t]) => !p.toques.some((q) => q === t || OPOSTOS.some((o) => o.includes(q) && o.includes(t))),
  );
  for (let v = 0; v < 12; v++) {
    let r = s.rng.real() * l.reduce((a, [, w]) => a + Math.max(0, w), 0);
    const q = l.find(([, w]) => (r -= Math.max(0, w)) <= 0);
    const muda = q?.[2](p, s);
    if (!q || !muda) continue;
    // O que foi pedido não se mexe.
    if (Object.keys(muda).some((c) => presos.has(c))) continue;
    const novo = ajeitar({ ...p, ...muda }, tipo);
    const igual = Object.keys(muda).every((c) => novo[c as keyof Plano] === p[c as keyof Plano]);
    if (igual) continue;
    return { ...novo, toques: [...p.toques, q[0]] };
  }
  return p;
}

// ---------------------------------------------------------------------------
// Copiar
// ---------------------------------------------------------------------------

/** Até onde se repara no que os outros fizeram (m). */
const VISTA = 260;

/** O que a pessoa toma por modelo: o que viu e achou melhor, ou o jeito mais simples que existe. */
function modeloPara(s: Simulacao, i: number, tipo: number): { plano: Plano; uid: number } {
  const p = s.pessoas;
  const c = s.construcoes;
  const eu = p.uid[i];
  let melhor: { plano: Plano; uid: number } = { plano: PADRAO[tipo], uid: 0 };
  let maior = 0.15;
  const ver = (plano: Plano, uid: number, extra: number) => {
    const j = uid ? p.indiceDoUid(uid) : -1;
    const e = efeitosDe(plano, tipo);
    const gosto =
      Math.min(1, e.firmeza) * 0.25 +
      e.graca * (0.35 + p.traco(i, T.Inveja) * 0.4) +
      (uid === eu ? 0.45 + p.traco(i, T.Tradicao) * 0.3 : 0) +
      (j >= 0 ? (p.status[j] / 100) * (0.3 + p.traco(i, T.Conformismo) * 0.4) + p.afeto(i, uid) * 0.25 : 0) +
      extra +
      s.rng.real() * 0.3;
    if (gosto > maior) [melhor, maior] = [{ plano, uid }, gosto];
  };
  c.doTipo(tipo, p.x[i], p.z[i], VISTA, (k) => {
    const plano = c.planos.get(k);
    if (plano) ver(plano, c.uid[k], c.grupo[k] === p.bando[i] ? 0.1 : -0.1);
  });
  const lembrado = s.grupos[p.bando[i]]?.modelos[tipo];
  if (lembrado) ver(lembrado.plano, lembrado.uid, 0.1);
  return melhor;
}

/** Vontade e cabeça para fazer o que nunca viu, de 0 a 1. */
export function ousadia(s: Simulacao, i: number): number {
  const t = (k: T) => s.pessoas.traco(i, k);
  const v =
    t(T.Criatividade) * 0.6 +
    t(T.Abertura) * 0.25 +
    t(T.Curiosidade) * 0.2 +
    t(T.Coragem) * 0.1 -
    t(T.Tradicao) * 0.25 -
    t(T.Conformismo) * 0.2;
  return entre((v - 0.36) * 2.6, 0, 1);
}

/** Muita obra para pouca gente: ninguém começa. */
const cabeNoPovo = (s: Simulacao, i: number, p: Plano) => {
  const gente = s.membros[s.pessoas.bando[i]]?.length ?? 1;
  const pesada = p.parede === Parede.Pedra || p.parede === Parede.Tronco || p.andares > 1;
  return gente >= (pesada ? 9 : 5) || !pesada;
};

/** Quem pensa bem confere se aquilo para de pé antes de começar. */
function conferir(s: Simulacao, i: number, p: Plano, tipo: number): Plano {
  if (!casa(p) || !s.rng.chance(0.1 + s.pessoas.traco(i, T.Inteligencia) * 0.65)) return p;
  let q = p;
  for (let v = 0; v < 6 && efeitosDe(q, tipo).firmeza < 0.68; v++)
    q = ajeitar(
      v % 2 || q.piso > 0.5
        ? { ...q, esteios: q.esteios + 2 }
        : { ...q, base: q.base + 1, esteios: q.esteios + 1 },
      tipo,
    );
  return q;
}

/** O plano que a pessoa i faz para uma construção, com o que lhe pediram, se pediram. */
export function planejar(s: Simulacao, i: number, tipo: number, desejo?: Desejo): Plano {
  const p = s.pessoas;
  const { plano: visto, uid } = modeloPara(s, i, tipo);
  let plano: Plano = {
    ...visto,
    semente: s.rng.inteiro(1, 9999),
    origem: uid === p.uid[i] ? 0 : uid,
    toques: [],
    novidade: '',
    quedas: 0,
  };
  // Sem tijolo guardado, copia o resto e faz a parede do jeito de sempre; com ele, para que barro cru?
  const tijolo = temTijolo(s, i);
  if (plano.parede === Parede.Tijolo && !tijolo) plano.parede = Parede.Barro;
  else if (casa(plano) && plano.parede === Parede.Barro && tijolo && s.rng.chance(0.75))
    plano = { ...plano, parede: Parede.Tijolo, toques: ['fez de tijolo'] };
  const presos = new Set<string>();
  if (desejo) {
    for (const [k, v] of Object.entries(desejo.muda)) {
      presos.add(k);
      plano = { ...plano, [k]: v };
    }
    for (const [k, v] of Object.entries(desejo.soma)) {
      presos.add(k);
      plano = { ...plano, [k]: (plano[k as keyof Plano] as number) + v };
    }
    if (desejo.enfeites) {
      presos.add('enfeites');
      plano.enfeites |= desejo.enfeites;
    }
    // Trocar a forma muda também as medidas.
    if (desejo.muda.forma !== undefined && desejo.muda.forma !== visto.forma) {
      const n = NOVIDADES.find((q) => q.id === (desejo.muda.forma === Forma.Reta ? 'reta' : 'redonda'))!;
      if (casa(visto)) plano = { ...plano, ...n.por(visto, s), ...desejo.muda };
    }
    plano = ajeitar(plano, tipo);
    const novas = NOVIDADES.filter((q) => q.tem(plano) && !q.tem(visto));
    if (novas.length) plano = { ...plano, novidade: novas[0].id, toques: novas.map((q) => `fez ${q.nome}`) };
  } else if (s.rng.chance(ousadia(s, i) * 0.75)) {
    const l = NOVIDADES.filter(
      (n) =>
        !n.tem(plano) &&
        (n.id !== 'redonda' || tipo !== TipoConstrucao.Cabana) &&
        (n.vale?.(s, i, plano, tipo) ?? true) &&
        cabeNoPovo(s, i, { ...plano, ...n.por(plano, s) }),
    );
    if (l.length) {
      const n = l[s.rng.inteiro(0, l.length - 1)];
      plano = ajeitar({ ...plano, ...n.por(plano, s), novidade: n.id, toques: [`fez ${n.nome}`] }, tipo);
    }
  }
  // Mesmo quem só copia não faz igual.
  const n =
    1 +
    (s.rng.chance(0.35 + p.traco(i, T.Criatividade) * 0.6) ? 1 : 0) +
    (s.rng.chance(ousadia(s, i)) ? 1 : 0);
  for (let k = 0; k < n; k++) plano = tocar(s, i, plano, tipo, presos);
  return conferir(s, i, plano, tipo);
}

/** Cômodo a mais numa casa que já existe: quem já viu um, ou tem cabeça para imaginar. */
export function planoAmpliado(s: Simulacao, i: number, k: number): Plano | null {
  const c = s.construcoes;
  const p = c.planoDe(k);
  const tipo = c.tipo[k];
  if (!p || !casa(p) || p.anexos >= 2 || !moradia(tipo)) return null;
  let viu = p.anexos > 0;
  const g = s.pessoas.bando[i];
  if (!viu)
    for (const t of [TipoConstrucao.Cabana, TipoConstrucao.Casa])
      viu ||= (s.grupos[g]?.modelos[t]?.plano.anexos ?? 0) > 0;
  if (!viu && !s.rng.chance(ousadia(s, i) * 0.5)) return null;
  const novo = ajeitar({ ...p, anexos: p.anexos + 1, novidade: viu ? '' : 'comodo' }, tipo);
  const raio = raioDoPlano(novo);
  if (!s.chaoSeco(c.x[k], c.z[k], raio) || !s.cabe(tipo, c.x[k], c.z[k], undefined, raio, k)) return null;
  return novo;
}

/** A obra terminou: o povo guarda na memória o que ficou bom. */
export function guardarModelo(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const plano = c.planos.get(k);
  const tipo = c.tipo[k];
  const g = s.grupos[c.grupo[k]];
  if (!plano || !g || !temPlano(tipo)) return;
  const i = s.pessoas.indiceDoUid(c.uid[k]);
  const e = efeitosDe(plano, tipo);
  const valor = e.graca + Math.min(1, e.firmeza) * 0.4 + (i >= 0 ? s.pessoas.status[i] / 150 : 0);
  const velho = g.modelos[tipo];
  // A lembrança do que foi feito há mais tempo vai perdendo a graça.
  if (velho && velho.valor * 0.93 > valor)
    g.modelos = { ...g.modelos, [tipo]: { ...velho, valor: velho.valor * 0.93 } };
  else g.modelos = { ...g.modelos, [tipo]: { plano, uid: c.uid[k], valor } };
}

/** Pequenas diferenças para as construções de um mundo de antes dos planos: nenhuma vira cópia da outra. */
export function planoAntigo(tipo: number, x: number, z: number, cobre: number): Plano {
  const h = (n: number) => {
    const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  const d = PADRAO[tipo];
  const p: Plano = { ...d, semente: 1 + Math.floor(h(0) * 9998), cor: Math.floor(h(1) * TINTAS.length) };
  if (cobre > 0) p.cobre = cobre - 1;
  if (casa(p) && tipo !== TipoConstrucao.Celeiro) {
    p.larg = d.larg * (0.96 + h(2) * 0.07);
    p.fundo = d.forma === Forma.Redonda ? p.larg : d.fundo;
    p.subida = d.subida * (0.9 + h(3) * 0.2);
    p.portaX = d.forma === Forma.Reta ? (h(4) - 0.5) * 2 : 0;
    p.enfeites = h(5) < 0.25 ? Enfeite.Chifres : h(5) < 0.45 ? Enfeite.Pedras : 0;
  }
  return p;
}
