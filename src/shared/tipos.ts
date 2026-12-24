/** Tipos compartilhados entre a simulação (worker) e a interface. */

/** Os três primeiros só existem em mundos criados antes da Terra. */
export type TipoTerreno = 'ilha' | 'vale' | 'litoral' | 'terra';

/** Omo Kibish, na Etiópia: os fósseis mais antigos da nossa espécie. */
export const BERCO = { lat: 5.4, lon: 36.2 };

export interface ConfigMundo {
  nome: string;
  semente: string;
  tipoTerreno: TipoTerreno;
  /** Onde a civilização nasce (só na Terra). */
  lugar?: { lat: number; lon: number };
  /** 0 a 1: quanto recurso o mapa tem. */
  abundancia: number;
  /** População inicial (50 a 800). */
  populacao: number;
  /** 0 a 1: quão maus tendem a ser os traços (padrão 0,5). */
  maldade?: number;
  /** 0 a 1: o quanto as pessoas variam entre si (padrão 0,5). */
  diversidade?: number;
}

/** Biomas de cada célula do terreno. */
export const enum Bioma {
  Mar = 0,
  AguaDoce = 1,
  Praia = 2,
  Campo = 3,
  Floresta = 4,
  Morro = 5,
  Rocha = 6,
}

/** Terreno como grade regular de N x N vértices. */
export interface DadosTerreno {
  /** Vértices por lado. */
  n: number;
  /** Tamanho do lado em metros. */
  tamanho: number;
  /** Altura de cada vértice em metros (o mar fica em 0). */
  alturas: Float32Array;
  /** Bioma de cada vértice. */
  biomas: Uint8Array;
  /** Nível da água doce no vértice, ou NaN se não houver rio/lago. */
  aguaDoce: Float32Array;
}

/** Elementos fixos do cenário gerados junto com o terreno. */
export interface DadosCenario {
  /** Árvores: [x, z, escala, tipo] por árvore. tipo 0 = comum, 1 = frutífera, 2 = pinheiro. */
  arvores: Float32Array;
  /** Pedras: [x, z, escala, rotação] por pedra. */
  pedras: Float32Array;
  /** Arbustos: [x, z, escala, temFruta] por arbusto. */
  arbustos: Float32Array;
  /** Entradas de cavernas: [x, z, rotação (para onde a entrada olha)] por caverna. */
  cavernas: Float32Array;
}
