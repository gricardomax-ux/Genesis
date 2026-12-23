/** Os poderes de Deus: o que a tela oferece e a simulação executa. */
export type Poder =
  'raio' | 'cura' | 'fartura' | 'praga' | 'sinal' | 'chuva' | 'tempestade' | 'seca' | 'limpar';

export type TipoClima = 'limpo' | 'chuva' | 'tempestade' | 'seca';

export interface DefPoder {
  id: Poder;
  nome: string;
  /** O que faz, numa linha. */
  resumo: string;
  /** Precisa tocar num lugar do mapa (senão vale para o mundo todo). */
  noMapa: boolean;
  /** Alcance em metros (para desenhar o círculo). */
  raio: number;
  grupo: 'Milagres' | 'Castigos' | 'Tempo';
}

export const PODERES: DefPoder[] = [
  { id: 'cura', nome: 'Curar', resumo: 'Cura todos em volta', noMapa: true, raio: 25, grupo: 'Milagres' },
  {
    id: 'fartura',
    nome: 'Fartura',
    resumo: 'Frutas e comida brotam',
    noMapa: true,
    raio: 70,
    grupo: 'Milagres',
  },
  {
    id: 'sinal',
    nome: 'Sinal no céu',
    resumo: 'Uma luz que todos veem',
    noMapa: true,
    raio: 60,
    grupo: 'Milagres',
  },
  { id: 'raio', nome: 'Raio', resumo: 'Fere, mata e queima', noMapa: true, raio: 7, grupo: 'Castigos' },
  {
    id: 'praga',
    nome: 'Praga',
    resumo: 'Doença que passa de um para outro',
    noMapa: true,
    raio: 15,
    grupo: 'Castigos',
  },
  {
    id: 'chuva',
    nome: 'Chuva',
    resumo: 'As plantas crescem mais',
    noMapa: false,
    raio: 0,
    grupo: 'Tempo',
  },
  {
    id: 'tempestade',
    nome: 'Tempestade',
    resumo: 'Chuva forte, frio e raios',
    noMapa: false,
    raio: 0,
    grupo: 'Tempo',
  },
  {
    id: 'seca',
    nome: 'Seca',
    resumo: 'Quase nada cresce por dias',
    noMapa: false,
    raio: 0,
    grupo: 'Tempo',
  },
  {
    id: 'limpar',
    nome: 'Céu limpo',
    resumo: 'Acaba com o tempo ruim',
    noMapa: false,
    raio: 0,
    grupo: 'Tempo',
  },
];

/** Algo que a tela deve mostrar num lugar (raio, cura...), vindo de Deus ou da natureza. */
export interface EfeitoVisto {
  tipo: 'raio' | 'cura' | 'fartura' | 'praga' | 'sinal' | 'incendio';
  x: number;
  z: number;
}

/** Como o povo entendeu algo que Deus fez. */
export interface LeituraDoPovo {
  fenomeno: string;
  /** Quantas pessoas viram. */
  viram: number;
  mortos: number;
  /** O que concluíram, da ideia mais aceita para a menos. */
  leituras: { texto: string; n: number }[];
  /** Quem começou a pregar o que viu, se alguém começou. */
  profeta?: { uid: number; nome: string; texto: string };
}
