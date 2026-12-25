/**
 * De que o mundo é feito: os materiais que se tira da natureza e o que cada obra pede. A simulação
 * junta e gasta, e a tela desenha exatamente as mesmas coisas.
 */

/** A ordem vale nos mundos salvos: materiais novos entram no fim. */
export const enum M {
  Tronco,
  Galho,
  Casca,
  Folha,
  Palha,
  Fibra,
  Pedra,
  Silex,
  Barro,
  Pele,
  Osso,
  Ocre,
  Resina,
  Malaquita,
  Carvao,
  Cobre,
}
export const N_MATERIAIS = 16;

export interface DefMaterial {
  um: string;
  varios: string;
  feminino?: boolean;
  /** Quanto um adulto leva por viagem. */
  leva: number;
  /** Segundos para juntar uma carga. */
  juntar: number;
  /** Num cesto cabe bem mais. */
  noCesto?: boolean;
}

export const MATERIAIS: DefMaterial[] = [
  { um: 'tronco', varios: 'troncos', leva: 1, juntar: 4 },
  { um: 'galho', varios: 'galhos', leva: 5, juntar: 8 },
  { um: 'casca de árvore', varios: 'cascas de árvore', feminino: true, leva: 4, juntar: 8 },
  { um: 'folha larga', varios: 'folhas largas', feminino: true, leva: 6, juntar: 8, noCesto: true },
  { um: 'feixe de palha', varios: 'feixes de palha', leva: 6, juntar: 10, noCesto: true },
  { um: 'cipó', varios: 'cipós', leva: 5, juntar: 10, noCesto: true },
  { um: 'pedra', varios: 'pedras', feminino: true, leva: 2, juntar: 6 },
  { um: 'pedra de lascar', varios: 'pedras de lascar', feminino: true, leva: 3, juntar: 8, noCesto: true },
  { um: 'punhado de barro', varios: 'punhados de barro', leva: 3, juntar: 14, noCesto: true },
  { um: 'pele', varios: 'peles', feminino: true, leva: 3, juntar: 10 },
  { um: 'osso', varios: 'ossos', leva: 3, juntar: 5 },
  { um: 'pedra de ocre', varios: 'pedras de ocre', feminino: true, leva: 3, juntar: 10, noCesto: true },
  { um: 'bolota de resina', varios: 'bolotas de resina', feminino: true, leva: 3, juntar: 14, noCesto: true },
  { um: 'pedra verde', varios: 'pedras verdes', feminino: true, leva: 3, juntar: 12, noCesto: true },
  { um: 'pedaço de carvão', varios: 'pedaços de carvão', leva: 4, juntar: 6, noCesto: true },
  { um: 'pedaço de cobre', varios: 'pedaços de cobre', leva: 2, juntar: 3 },
];

/** Como cada material se comporta, de 0 a 1. É disto que saem os inventos, e não de receitas prontas. */
export interface Propriedades {
  /** Aguenta pancada. */
  duro?: number;
  /** Quebra em lascas que cortam, ou já nasce pontudo. */
  corta?: number;
  boia?: number;
  queima?: number;
  /** Dobra sem partir e segura um nó. */
  amarra?: number;
  /** Comprido e reto: serve de cabo, vara ou viga. */
  longo?: number;
  /** Úmido, toma a forma que a mão der. */
  molda?: number;
  /** Gruda nas coisas. */
  cola?: number;
  /** Vira pó que tinge. */
  tinge?: number;
  /** Quente o bastante, solta metal. */
  metal?: number;
}
export const PROPRIEDADES: Propriedades[] = [
  { duro: 0.5, boia: 1, queima: 0.7, longo: 1 },
  { duro: 0.3, boia: 0.8, queima: 1, longo: 0.7 },
  { boia: 0.9, queima: 0.9, amarra: 0.3 },
  { boia: 0.7, queima: 0.7, amarra: 0.2 },
  { boia: 0.8, queima: 1, amarra: 0.3 },
  { boia: 0.5, queima: 0.6, amarra: 1 },
  { duro: 1, corta: 0.4 },
  { duro: 0.9, corta: 1 },
  { molda: 1 },
  { queima: 0.3, amarra: 0.5 },
  { duro: 0.6, corta: 0.5, longo: 0.4 },
  { duro: 0.4, tinge: 1 },
  { queima: 1, cola: 1, boia: 0.5 },
  { duro: 0.6, tinge: 0.7, metal: 1 },
  { queima: 1, boia: 0.6, tinge: 0.8 },
  { duro: 0.7, corta: 0.8, metal: 1 },
];

/** "3 troncos", "1 pele". */
export const quantos = (m: number, n: number): string =>
  `${Math.ceil(n)} ${Math.ceil(n) === 1 ? MATERIAIS[m].um : MATERIAIS[m].varios}`;

/** O que as mãos fazem em cada parte da obra. */
export const enum Gesto {
  Fincar,
  Trancar,
  Barrear,
  Cobrir,
  Assentar,
  Entalhar,
}

export interface Etapa {
  /** "fincando os esteios". */
  fazendo: string;
  /** Materiais que servem, do preferido ao quebra-galho, com quanto se gasta de cada um. */
  opcoes: [M, number][];
  /** Segundos de trabalho de uma pessoa. */
  trabalho: number;
  gesto: Gesto;
}

const cobertura = (palha: number, trabalho: number): Etapa => ({
  fazendo: 'cobrindo o telhado',
  opcoes: [
    [M.Palha, palha],
    [M.Folha, Math.round(palha * 0.9)],
    [M.Casca, Math.round(palha * 0.5)],
    [M.Pele, Math.round(palha * 0.35)],
    [M.Galho, palha],
  ],
  trabalho,
  gesto: Gesto.Cobrir,
});
const amarra = (n: number, trabalho: number): Etapa => ({
  fazendo: 'amarrando tudo',
  opcoes: [
    [M.Fibra, n],
    [M.Pele, Math.max(1, Math.round(n / 2))],
  ],
  trabalho,
  gesto: Gesto.Trancar,
});

/** O que cada obra pede, na ordem em que sobe do chão (chave: TipoConstrucao). */
export const RECEITAS: Record<number, Etapa[]> = {
  // Abrigo
  1: [
    {
      fazendo: 'armando as varas',
      opcoes: [
        [M.Galho, 9],
        [M.Osso, 6],
      ],
      trabalho: 30,
      gesto: Gesto.Fincar,
    },
    amarra(2, 14),
    {
      fazendo: 'cobrindo as varas',
      opcoes: [
        [M.Pele, 4],
        [M.Folha, 12],
        [M.Palha, 12],
        [M.Casca, 6],
        [M.Galho, 12],
      ],
      trabalho: 30,
      gesto: Gesto.Cobrir,
    },
  ],
  // Cabana
  2: [
    {
      fazendo: 'fincando os esteios',
      opcoes: [
        [M.Tronco, 5],
        [M.Osso, 8],
        [M.Galho, 14],
      ],
      trabalho: 55,
      gesto: Gesto.Fincar,
    },
    { fazendo: 'trançando as paredes', opcoes: [[M.Galho, 12]], trabalho: 50, gesto: Gesto.Trancar },
    { fazendo: 'barreando as paredes', opcoes: [[M.Barro, 6]], trabalho: 40, gesto: Gesto.Barrear },
    amarra(4, 20),
    cobertura(14, 60),
  ],
  // Cerca
  3: [
    {
      fazendo: 'fincando os mourões',
      opcoes: [
        [M.Galho, 30],
        [M.Tronco, 15],
      ],
      trabalho: 120,
      gesto: Gesto.Fincar,
    },
    { fazendo: 'passando as varas', opcoes: [[M.Galho, 25]], trabalho: 80, gesto: Gesto.Trancar },
  ],
  // Totem
  4: [
    { fazendo: 'erguendo o tronco', opcoes: [[M.Tronco, 2]], trabalho: 40, gesto: Gesto.Fincar },
    { fazendo: 'calçando com pedras', opcoes: [[M.Pedra, 4]], trabalho: 20, gesto: Gesto.Assentar },
    {
      fazendo: 'entalhando os rostos',
      opcoes: [
        [M.Silex, 2],
        [M.Pedra, 1],
      ],
      trabalho: 110,
      gesto: Gesto.Entalhar,
    },
    {
      fazendo: 'pintando os rostos',
      opcoes: [
        [M.Ocre, 2],
        [M.Barro, 2],
      ],
      trabalho: 30,
      gesto: Gesto.Barrear,
    },
  ],
  // Curral
  10: [
    {
      fazendo: 'fincando os mourões',
      opcoes: [
        [M.Galho, 14],
        [M.Tronco, 6],
      ],
      trabalho: 50,
      gesto: Gesto.Fincar,
    },
    { fazendo: 'passando as varas', opcoes: [[M.Galho, 12]], trabalho: 40, gesto: Gesto.Trancar },
  ],
  // Casa de barro
  11: [
    { fazendo: 'assentando a base de pedra', opcoes: [[M.Pedra, 10]], trabalho: 60, gesto: Gesto.Assentar },
    {
      fazendo: 'fincando os esteios',
      opcoes: [
        [M.Tronco, 7],
        [M.Galho, 20],
      ],
      trabalho: 70,
      gesto: Gesto.Fincar,
    },
    { fazendo: 'trançando as paredes', opcoes: [[M.Galho, 14]], trabalho: 50, gesto: Gesto.Trancar },
    { fazendo: 'barreando as paredes', opcoes: [[M.Barro, 18]], trabalho: 110, gesto: Gesto.Barrear },
    amarra(4, 20),
    cobertura(18, 90),
  ],
  // Celeiro
  12: [
    {
      fazendo: 'fincando as estacas',
      opcoes: [
        [M.Tronco, 6],
        [M.Galho, 18],
      ],
      trabalho: 60,
      gesto: Gesto.Fincar,
    },
    { fazendo: 'armando o piso alto', opcoes: [[M.Galho, 10]], trabalho: 40, gesto: Gesto.Trancar },
    { fazendo: 'barreando o cesto', opcoes: [[M.Barro, 9]], trabalho: 60, gesto: Gesto.Barrear },
    cobertura(10, 50),
  ],
  // Jangada
  17: [
    { fazendo: 'alinhando os troncos', opcoes: [[M.Tronco, 6]], trabalho: 50, gesto: Gesto.Assentar },
    { fazendo: 'passando as travessas', opcoes: [[M.Galho, 6]], trabalho: 25, gesto: Gesto.Fincar },
    amarra(6, 60),
  ],
  // Forno
  18: [
    { fazendo: 'assentando a base de pedra', opcoes: [[M.Pedra, 8]], trabalho: 45, gesto: Gesto.Assentar },
    { fazendo: 'subindo as paredes de barro', opcoes: [[M.Barro, 12]], trabalho: 90, gesto: Gesto.Barrear },
    { fazendo: 'alisando a boca e a chaminé', opcoes: [[M.Barro, 3]], trabalho: 30, gesto: Gesto.Barrear },
  ],
};

/** O que há numa pedra solta. Depende só do lugar: a tela e a simulação veem a mesma. */
export const enum Rocha {
  Comum,
  Silex,
  Ocre,
  /** Com veios verdes de cobre: só existe em algumas regiões. */
  Malaquita,
}
/** Lado (m) das regiões em que há, ou não, cobre no chão. */
const REGIAO_DE_COBRE = 900;
export function rochaEm(x: number, z: number): Rocha {
  const h = Math.imul(Math.round(x * 4) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(z * 4) | 0, 0x165667b1);
  const v = ((h ^ (h >>> 15)) >>> 0) % 100;
  if (v < 36) return v < 24 ? Rocha.Silex : Rocha.Ocre;
  if (v >= 56) return Rocha.Comum;
  const r =
    Math.imul(Math.floor(x / REGIAO_DE_COBRE), 0x1b873593) ^
    Math.imul(Math.floor(z / REGIAO_DE_COBRE), 0x2545f491);
  return ((r ^ (r >>> 13)) >>> 0) % 100 < 50 ? Rocha.Malaquita : Rocha.Comum;
}

/** Tamanho (0 a 1) de uma árvore cortada há tantos anos: toco, broto e, aos poucos, árvore de novo. */
export const rebrota = (anos: number): number => (anos < 0.5 ? 0 : Math.min(1, (anos - 0.5) / 5.5));
/** A partir daqui já dá para cortar de novo. */
export const ARVORE_BOA = 0.7;
