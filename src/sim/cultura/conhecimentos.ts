/**
 * O que um povo pode descobrir, e o que é preciso saber antes. Não há data nem época: cada coisa nasce
 * quando alguém que tem as peças precisa dela e insiste. A ordem vale nos mundos salvos: o que é novo
 * entra no fim.
 */
export const enum K {
  Fogo,
  Ferramenta,
  Lanca,
  Armadilha,
  Pesca,
  Cesto,
  Abrigo,
  Cabana,
  Roupa,
  Pintura,
  Enterro,
  Ritual,
  Musica,
  Arco,
  Agricultura,
  Domesticacao,
  Ceramica,
  Casa,
  Celeiro,
  Cola,
  Machado,
  Jangada,
  Forno,
  Cobre,
  Moer,
  Fiar,
  Tear,
  Leite,
  Poco,
  Arado,
  Rega,
  Tijolo,
  Canoa,
  Roda,
  Bronze,
}

export const N_CONHECIMENTOS = 35;
/** Quantos números de 32 bits guardam o que uma pessoa sabe. */
export const PALAVRAS = Math.ceil(N_CONHECIMENTOS / 32);

export interface DefConhecimento {
  id: K;
  nome: string;
  /** Conhecimentos necessários antes. */
  requer: K[];
  /** Dificuldade de descobrir por acaso (0 fácil, 1 muito difícil). */
  dificuldade: number;
  /**
   * Ideia rara: a chance de um adulto, que já sabe o que vem antes, ter este estalo em um ano. Nada
   * aqui tem data: num mundo com pouca gente pode levar séculos, ou nunca acontecer.
   */
  raro?: number;
}

/** O quanto um saber passa de um povo a outro numa visita: ver uma roda não é saber fazer uma. */
export const passaFacil = (k: number): number => (CONHECIMENTOS[k].raro ? 0.3 : 1);

export const CONHECIMENTOS: DefConhecimento[] = [
  { id: K.Fogo, nome: 'Controlar o fogo', requer: [], dificuldade: 0.4 },
  { id: K.Ferramenta, nome: 'Ferramenta de pedra', requer: [], dificuldade: 0.3 },
  { id: K.Lanca, nome: 'Lança', requer: [K.Ferramenta], dificuldade: 0.45 },
  { id: K.Armadilha, nome: 'Armadilha', requer: [K.Ferramenta], dificuldade: 0.55 },
  { id: K.Pesca, nome: 'Pesca', requer: [], dificuldade: 0.45 },
  { id: K.Cesto, nome: 'Cesto', requer: [], dificuldade: 0.5 },
  { id: K.Abrigo, nome: 'Abrigo de galhos', requer: [], dificuldade: 0.3 },
  { id: K.Cabana, nome: 'Cabana', requer: [K.Abrigo, K.Ferramenta], dificuldade: 0.6 },
  { id: K.Roupa, nome: 'Roupa de pele', requer: [K.Ferramenta], dificuldade: 0.5 },
  { id: K.Pintura, nome: 'Pintura', requer: [], dificuldade: 0.65 },
  { id: K.Enterro, nome: 'Enterro', requer: [], dificuldade: 0.5 },
  { id: K.Ritual, nome: 'Ritual', requer: [], dificuldade: 0.5 },
  { id: K.Musica, nome: 'Música', requer: [], dificuldade: 0.6 },
  { id: K.Arco, nome: 'Arco e flecha', requer: [K.Lanca], dificuldade: 0.7 },
  {
    id: K.Agricultura,
    nome: 'Agricultura inicial',
    requer: [K.Ferramenta, K.Cesto],
    dificuldade: 0.86,
  },
  {
    id: K.Domesticacao,
    nome: 'Domesticação',
    requer: [K.Armadilha, K.Lanca],
    dificuldade: 0.86,
  },
  { id: K.Ceramica, nome: 'Cerâmica', requer: [K.Fogo, K.Cesto], dificuldade: 0.84 },
  { id: K.Casa, nome: 'Casa de barro', requer: [K.Abrigo, K.Ceramica], dificuldade: 0.8 },
  {
    id: K.Celeiro,
    nome: 'Celeiro',
    requer: [K.Agricultura, K.Ceramica],
    dificuldade: 0.8,
  },
  { id: K.Cola, nome: 'Cola de resina', requer: [K.Fogo], dificuldade: 0.5 },
  { id: K.Machado, nome: 'Machado com cabo', requer: [K.Ferramenta], dificuldade: 0.5 },
  { id: K.Jangada, nome: 'Jangada', requer: [K.Ferramenta], dificuldade: 0.65 },
  { id: K.Forno, nome: 'Forno de barro', requer: [K.Ceramica], dificuldade: 0.86 },
  { id: K.Cobre, nome: 'Cobre', requer: [K.Forno], dificuldade: 0.94 },
  { id: K.Moer, nome: 'Moer o grão', requer: [K.Ferramenta, K.Agricultura], dificuldade: 0.7, raro: 2e-4 },
  { id: K.Fiar, nome: 'Fiar', requer: [K.Ferramenta], dificuldade: 0.68, raro: 2e-4 },
  { id: K.Tear, nome: 'Tear', requer: [K.Fiar, K.Cesto], dificuldade: 0.82, raro: 1.2e-4 },
  { id: K.Leite, nome: 'Tirar leite', requer: [K.Domesticacao, K.Ceramica], dificuldade: 0.76, raro: 1.6e-4 },
  { id: K.Poco, nome: 'Poço', requer: [K.Ferramenta, K.Ceramica], dificuldade: 0.82, raro: 1.2e-4 },
  { id: K.Arado, nome: 'Arado', requer: [K.Agricultura, K.Machado], dificuldade: 0.85, raro: 1e-4 },
  { id: K.Rega, nome: 'Regar a roça', requer: [K.Agricultura, K.Ceramica], dificuldade: 0.85, raro: 1.2e-4 },
  { id: K.Tijolo, nome: 'Tijolo', requer: [K.Casa, K.Forno], dificuldade: 0.84, raro: 1e-4 },
  { id: K.Canoa, nome: 'Canoa', requer: [K.Machado, K.Fogo], dificuldade: 0.74, raro: 1.6e-4 },
  { id: K.Roda, nome: 'Roda', requer: [K.Machado], dificuldade: 0.9, raro: 0.3e-4 },
  { id: K.Bronze, nome: 'Bronze', requer: [K.Cobre], dificuldade: 0.95, raro: 0.5e-4 },
];

/** Soma em `n` o que a pessoa i sabe (um a mais em cada coisa). */
export function somarSaber(bits: Uint32Array, i: number, n: Uint16Array | number[]): void {
  for (let w = 0; w < PALAVRAS; w++)
    for (let b = bits[i * PALAVRAS + w]; b; b &= b - 1) n[w * 32 + 31 - Math.clz32(b & -b)]++;
}

/** Algo que i sabe e j ainda não, ou -1. */
export function saberAMais(bits: Uint32Array, i: number, j: number): number {
  for (let w = 0; w < PALAVRAS; w++) {
    const b = bits[i * PALAVRAS + w] & ~bits[j * PALAVRAS + w];
    if (b) return w * 32 + 31 - Math.clz32(b & -b);
  }
  return -1;
}

/** Chance inicial (população recém-criada) de já saber cada conhecimento. */
export const CHANCE_INICIAL: Partial<Record<K, number>> = {
  [K.Fogo]: 0.35,
  [K.Ferramenta]: 0.5,
  [K.Abrigo]: 0.35,
  [K.Lanca]: 0.12,
  [K.Pesca]: 0.08,
};
