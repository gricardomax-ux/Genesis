/** Uma ordem de Deus: o que quem aceitou vai fazer, e o quanto isso passa na frente do resto. */
export type Direcao = 'qualquer' | 'longe' | 'norte' | 'sul' | 'leste' | 'oeste' | 'alvo';

/** 0 = quando der, 1 = importante, 2 = acima de tudo (só sobreviver vem antes). */
export type Prioridade = 0 | 1 | 2;

export interface OrdemPedida {
  /** fazer = uma ação; mudar = ir viver em outro lugar; ir = ir até alguém. */
  tipo: 'fazer' | 'mudar' | 'ir';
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
}

/** Como a ordem aparece na ficha da pessoa. */
export interface OrdemVista {
  texto: string;
  situacao: string;
}
