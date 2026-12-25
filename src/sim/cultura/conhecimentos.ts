/**
 * Conhecimentos e descobertas. Ficam numa lista com era e pré-requisitos,
 * pronta para eras futuras. A descoberta e a difusão completas chegam no marco 4;
 * no marco 3 já existem ensinar e imitar.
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
}

export const N_CONHECIMENTOS = 24;

export type Era = 'Paleolítico' | 'Mesolítico' | 'Neolítico' | 'Calcolítico';

export interface DefConhecimento {
  id: K;
  nome: string;
  era: Era;
  /** Conhecimentos necessários antes. */
  requer: K[];
  /** Dificuldade de descobrir por acaso (0 fácil, 1 muito difícil). */
  dificuldade: number;
}

export const CONHECIMENTOS: DefConhecimento[] = [
  { id: K.Fogo, nome: 'Controlar o fogo', era: 'Paleolítico', requer: [], dificuldade: 0.4 },
  { id: K.Ferramenta, nome: 'Ferramenta de pedra', era: 'Paleolítico', requer: [], dificuldade: 0.3 },
  { id: K.Lanca, nome: 'Lança', era: 'Paleolítico', requer: [K.Ferramenta], dificuldade: 0.45 },
  { id: K.Armadilha, nome: 'Armadilha', era: 'Paleolítico', requer: [K.Ferramenta], dificuldade: 0.55 },
  { id: K.Pesca, nome: 'Pesca', era: 'Paleolítico', requer: [], dificuldade: 0.45 },
  { id: K.Cesto, nome: 'Cesto', era: 'Paleolítico', requer: [], dificuldade: 0.5 },
  { id: K.Abrigo, nome: 'Abrigo de galhos', era: 'Paleolítico', requer: [], dificuldade: 0.3 },
  { id: K.Cabana, nome: 'Cabana', era: 'Paleolítico', requer: [K.Abrigo, K.Ferramenta], dificuldade: 0.6 },
  { id: K.Roupa, nome: 'Roupa de pele', era: 'Paleolítico', requer: [K.Ferramenta], dificuldade: 0.5 },
  { id: K.Pintura, nome: 'Pintura', era: 'Paleolítico', requer: [], dificuldade: 0.65 },
  { id: K.Enterro, nome: 'Enterro', era: 'Paleolítico', requer: [], dificuldade: 0.5 },
  { id: K.Ritual, nome: 'Ritual', era: 'Paleolítico', requer: [], dificuldade: 0.5 },
  { id: K.Musica, nome: 'Música', era: 'Paleolítico', requer: [], dificuldade: 0.6 },
  { id: K.Arco, nome: 'Arco e flecha', era: 'Mesolítico', requer: [K.Lanca], dificuldade: 0.7 },
  {
    id: K.Agricultura,
    nome: 'Agricultura inicial',
    era: 'Neolítico',
    requer: [K.Ferramenta, K.Cesto],
    dificuldade: 0.86,
  },
  {
    id: K.Domesticacao,
    nome: 'Domesticação',
    era: 'Neolítico',
    requer: [K.Armadilha, K.Lanca],
    dificuldade: 0.86,
  },
  { id: K.Ceramica, nome: 'Cerâmica', era: 'Neolítico', requer: [K.Fogo, K.Cesto], dificuldade: 0.84 },
  { id: K.Casa, nome: 'Casa de barro', era: 'Neolítico', requer: [K.Abrigo, K.Ceramica], dificuldade: 0.8 },
  {
    id: K.Celeiro,
    nome: 'Celeiro',
    era: 'Neolítico',
    requer: [K.Agricultura, K.Ceramica],
    dificuldade: 0.8,
  },
  { id: K.Cola, nome: 'Cola de resina', era: 'Paleolítico', requer: [K.Fogo], dificuldade: 0.5 },
  { id: K.Machado, nome: 'Machado com cabo', era: 'Mesolítico', requer: [K.Ferramenta], dificuldade: 0.5 },
  { id: K.Jangada, nome: 'Jangada', era: 'Mesolítico', requer: [K.Ferramenta], dificuldade: 0.65 },
  { id: K.Forno, nome: 'Forno de barro', era: 'Neolítico', requer: [K.Ceramica], dificuldade: 0.86 },
  { id: K.Cobre, nome: 'Cobre', era: 'Calcolítico', requer: [K.Forno], dificuldade: 0.94 },
];

/** Chance inicial (população recém-criada) de já saber cada conhecimento. */
export const CHANCE_INICIAL: Partial<Record<K, number>> = {
  [K.Fogo]: 0.35,
  [K.Ferramenta]: 0.5,
  [K.Abrigo]: 0.35,
  [K.Lanca]: 0.12,
  [K.Pesca]: 0.08,
};
