import type { Desejo } from '../sim/planejar';

/** Uma ordem de Deus: o que quem aceitou vai fazer, e o quanto isso passa na frente do resto. */
export type Direcao = 'qualquer' | 'longe' | 'norte' | 'sul' | 'leste' | 'oeste' | 'alvo';

/** 0 = quando der, 1 = importante, 2 = acima de tudo (só sobreviver vem antes). */
export type Prioridade = 0 | 1 | 2;

/** Algo que o jogo não conhece ("uma roda"), com o que acontece ao tentar. */
export interface Invento {
  /** Com artigo: "uma roda". */
  nome: string;
  jeito: number;
  /** Materiais (b = -1 quando é um só). */
  a: number;
  b: number;
  /** O que dá errado e o que se muda por causa disso. */
  erros: [string, string][];
  /** O que se vê quando dá certo ou, se for impossível, quando fica claro que não dá. */
  certo: string;
  possivel: boolean;
}

/** O que a pessoa vai tentar com as próprias mãos. */
export interface Pedido {
  /** Conhecimentos a descobrir, em ordem. */
  ks: number[];
  /** Uma mistura para testar (código da prova). */
  prova?: number;
  invento?: Invento;
}

export interface OrdemPedida {
  /** fazer = uma ação; mudar = ir viver em outro lugar; ir = ir até alguém; tentar = inventar algo. */
  tipo: 'fazer' | 'mudar' | 'ir' | 'tentar';
  /** Índice da ação, quando o tipo é "fazer". */
  acao: number;
  /** Leva o povo junto? */
  comPovo: boolean;
  /** Funda um povo novo com quem quiser ir, em vez de levar o povo inteiro. */
  separar: boolean;
  direcao: Direcao;
  /** 0 = perto, 1 = longe, 2 = muito longe. */
  distancia: 0 | 1 | 2;
  prioridade: Prioridade;
  dura: 'uma_vez' | 'alguns_dias' | 'sempre';
  alvoUid?: number;
  alvoGrupo?: number;
  /** Só quando o tipo é "tentar". */
  tentar?: Pedido;
  /** Como construir, quando a frase fala disso. */
  jeito?: Desejo;
}

/** Como a ordem aparece na ficha da pessoa. */
export interface OrdemVista {
  texto: string;
  situacao: string;
  /** O que deu errado até agora e o que vai mudar. */
  licao?: string;
}
