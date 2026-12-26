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
  Fio,
  Tecido,
  Tijolo,
  Estanho,
  Bronze,
  Ferro,
  Areia,
  Vidro,
  Papel,
  Hulha,
  Aco,
  Polvora,
  Peca,
  Cimento,
  Petroleo,
  Plastico,
  Eletronica,
}
/** No máximo 58: o quadro guarda o material em poucos bits (ver anim.ts). */
export const N_MATERIAIS = 33;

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
  { um: 'novelo de fio', varios: 'novelos de fio', leva: 4, juntar: 3, noCesto: true },
  { um: 'pano', varios: 'panos', leva: 2, juntar: 3 },
  { um: 'tijolo', varios: 'tijolos', leva: 8, juntar: 4 },
  {
    um: 'pedra escura pesada',
    varios: 'pedras escuras pesadas',
    feminino: true,
    leva: 3,
    juntar: 12,
    noCesto: true,
  },
  { um: 'pedaço de bronze', varios: 'pedaços de bronze', leva: 2, juntar: 3 },
  { um: 'barra de ferro', varios: 'barras de ferro', feminino: true, leva: 2, juntar: 3 },
  { um: 'punhado de areia', varios: 'punhados de areia', leva: 3, juntar: 10, noCesto: true },
  { um: 'chapa de vidro', varios: 'chapas de vidro', feminino: true, leva: 2, juntar: 20 },
  { um: 'maço de papel', varios: 'maços de papel', leva: 5, juntar: 20 },
  {
    um: 'pedaço de carvão de pedra',
    varios: 'pedaços de carvão de pedra',
    leva: 3,
    juntar: 14,
    noCesto: true,
  },
  { um: 'barra de aço', varios: 'barras de aço', feminino: true, leva: 2, juntar: 20 },
  { um: 'barril de pólvora', varios: 'barris de pólvora', leva: 1, juntar: 20 },
  { um: 'peça de máquina', varios: 'peças de máquina', feminino: true, leva: 2, juntar: 20 },
  { um: 'saco de cimento', varios: 'sacos de cimento', leva: 2, juntar: 20 },
  { um: 'barril de petróleo', varios: 'barris de petróleo', leva: 1, juntar: 20 },
  { um: 'peça de plástico', varios: 'peças de plástico', feminino: true, leva: 4, juntar: 20 },
  { um: 'peça eletrônica', varios: 'peças eletrônicas', feminino: true, leva: 3, juntar: 20 },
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
  { boia: 0.6, queima: 0.9, amarra: 0.9 },
  { boia: 0.4, queima: 0.8, amarra: 0.5 },
  { duro: 0.8 },
  { duro: 0.7, metal: 1 },
  { duro: 0.9, corta: 0.95, metal: 1 },
  { duro: 1, corta: 1, metal: 1 },
  {},
  { duro: 0.6, corta: 0.9 },
  { boia: 0.6, queima: 1 },
  { duro: 0.5, queima: 1, tinge: 0.8 },
  { duro: 1, corta: 1, metal: 1 },
  { queima: 1, tinge: 0.7 },
  { duro: 1, metal: 1 },
  { cola: 1 },
  { queima: 1, boia: 0.6, tinge: 0.9, cola: 0.4 },
  { duro: 0.4, boia: 0.7, queima: 0.8 },
  { duro: 0.4 },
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
  /** Abrindo buraco no chão. */
  Cavar,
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

/**
 * O que pede cada obra que ainda é sempre igual (chave: TipoConstrucao). As outras saem do plano de
 * quem constrói (ver plano.ts).
 */
export const RECEITAS: Record<number, Etapa[]> = {
  // Jangada
  17: [
    { fazendo: 'alinhando os troncos', opcoes: [[M.Tronco, 6]], trabalho: 50, gesto: Gesto.Assentar },
    { fazendo: 'passando as travessas', opcoes: [[M.Galho, 6]], trabalho: 25, gesto: Gesto.Fincar },
    {
      fazendo: 'amarrando tudo',
      opcoes: [
        [M.Fibra, 6],
        [M.Pele, 3],
      ],
      trabalho: 60,
      gesto: Gesto.Trancar,
    },
  ],
  // Forno
  18: [
    { fazendo: 'assentando a base de pedra', opcoes: [[M.Pedra, 8]], trabalho: 45, gesto: Gesto.Assentar },
    { fazendo: 'subindo as paredes de barro', opcoes: [[M.Barro, 12]], trabalho: 90, gesto: Gesto.Barrear },
    { fazendo: 'alisando a boca e a chaminé', opcoes: [[M.Barro, 3]], trabalho: 30, gesto: Gesto.Barrear },
  ],
  // Tear
  20: [
    { fazendo: 'fincando os dois esteios', opcoes: [[M.Galho, 4]], trabalho: 30, gesto: Gesto.Fincar },
    { fazendo: 'prendendo as travessas', opcoes: [[M.Galho, 3]], trabalho: 25, gesto: Gesto.Trancar },
    {
      fazendo: 'esticando os fios com pesos',
      opcoes: [
        [M.Fio, 4],
        [M.Fibra, 5],
      ],
      trabalho: 40,
      gesto: Gesto.Trancar,
    },
  ],
  // Pedra de moer
  21: [
    { fazendo: 'assentando a pedra de baixo', opcoes: [[M.Pedra, 3]], trabalho: 25, gesto: Gesto.Assentar },
    {
      fazendo: 'alisando a pedra',
      opcoes: [
        [M.Silex, 1],
        [M.Pedra, 1],
      ],
      trabalho: 55,
      gesto: Gesto.Entalhar,
    },
  ],
  // Poço
  22: [
    { fazendo: 'cavando até a água', opcoes: [[M.Galho, 4]], trabalho: 170, gesto: Gesto.Cavar },
    { fazendo: 'forrando o buraco de pedra', opcoes: [[M.Pedra, 14]], trabalho: 110, gesto: Gesto.Assentar },
    { fazendo: 'armando a trave da corda', opcoes: [[M.Galho, 5]], trabalho: 30, gesto: Gesto.Fincar },
    {
      fazendo: 'torcendo a corda do balde',
      opcoes: [
        [M.Fio, 3],
        [M.Fibra, 4],
      ],
      trabalho: 30,
      gesto: Gesto.Trancar,
    },
  ],
  // Carrinho
  23: [
    {
      fazendo: 'cortando duas rodas do tronco',
      opcoes: [[M.Tronco, 2]],
      trabalho: 120,
      gesto: Gesto.Entalhar,
    },
    { fazendo: 'encaixando o eixo', opcoes: [[M.Galho, 2]], trabalho: 45, gesto: Gesto.Fincar },
    { fazendo: 'armando o caixote', opcoes: [[M.Galho, 6]], trabalho: 40, gesto: Gesto.Trancar },
  ],
  // Arado
  24: [
    { fazendo: 'talhando a ponta do arado', opcoes: [[M.Tronco, 1]], trabalho: 80, gesto: Gesto.Entalhar },
    {
      fazendo: 'amarrando a vara de puxar',
      opcoes: [
        [M.Fibra, 3],
        [M.Pele, 1],
      ],
      trabalho: 35,
      gesto: Gesto.Trancar,
    },
  ],
  // Canoa
  25: [
    { fazendo: 'deitando o tronco grosso', opcoes: [[M.Tronco, 3]], trabalho: 40, gesto: Gesto.Assentar },
    { fazendo: 'queimando o miolo', opcoes: [[M.Galho, 5]], trabalho: 90, gesto: Gesto.Entalhar },
    {
      fazendo: 'raspando por dentro',
      opcoes: [
        [M.Silex, 2],
        [M.Pedra, 2],
      ],
      trabalho: 110,
      gesto: Gesto.Entalhar,
    },
  ],
};

/** O que há numa pedra solta. Depende só do lugar: a tela e a simulação veem a mesma. */
export const enum Rocha {
  Comum,
  Silex,
  Ocre,
  /** Com veios verdes de cobre: só existe em algumas regiões. */
  Malaquita,
  /** Escura e pesada, com estanho: só onde não há cobre, e em poucos lugares. */
  Estanho,
}
/** Lado (m) das regiões em que há, ou não, metal no chão. */
export const REGIAO_DE_METAL = 900;
/** O metal da região de (x, z): Malaquita, Estanho ou Comum. */
export function metalDaRegiao(x: number, z: number): Rocha {
  const r =
    Math.imul(Math.floor(x / REGIAO_DE_METAL), 0x1b873593) ^
    Math.imul(Math.floor(z / REGIAO_DE_METAL), 0x2545f491);
  const v = ((r ^ (r >>> 13)) >>> 0) % 100;
  return v < 50 ? Rocha.Malaquita : v < 68 ? Rocha.Estanho : Rocha.Comum;
}
export function rochaEm(x: number, z: number): Rocha {
  const h = Math.imul(Math.round(x * 4) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(z * 4) | 0, 0x165667b1);
  const v = ((h ^ (h >>> 15)) >>> 0) % 100;
  if (v < 36) return v < 24 ? Rocha.Silex : Rocha.Ocre;
  if (v >= 56) return Rocha.Comum;
  return metalDaRegiao(x, z);
}

/** Tamanho (0 a 1) de uma árvore cortada há tantos anos: toco, broto e, aos poucos, árvore de novo. */
export const rebrota = (anos: number): number => (anos < 0.5 ? 0 : Math.min(1, (anos - 0.5) / 5.5));
/** A partir daqui já dá para cortar de novo. */
export const ARVORE_BOA = 0.7;
