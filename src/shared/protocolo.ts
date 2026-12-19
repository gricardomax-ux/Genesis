import type { ConfigMundo, DadosCenario, DadosTerreno } from './tipos';
import type { IdeiaEscolhida } from '../ideias/gramatica';

/** Em quem plantar uma ideia. */
export type AlvoIdeia =
  | { tipo: 'pessoa'; uid: number }
  | { tipo: 'grupo'; id: number }
  | { tipo: 'raio'; x: number; z: number; r: number };

/** Como cada pessoa reagiu: 0 rejeitou, 1 ficou em dúvida, 2 aceitou. */
export interface ReacaoIdeia {
  uid: number;
  resultado: 0 | 1 | 2;
  frase: string;
}

/** Uma relação mostrada no painel. */
export interface RelacaoVista {
  uid: number;
  nome: string;
  /** "Mãe", "Pai", "Parceira", "Filho"... ou vazio. */
  papel: string;
  afeto: number;
  confianca: number;
  respeito: number;
  medo: number;
  vivo: boolean;
}

/** Detalhes de uma pessoa, pedidos sob demanda pelo painel. */
export interface DetalhesPessoa {
  uid: number;
  indice: number;
  nome: string;
  sexo: string;
  idade: number;
  bando: string;
  lider: boolean;
  liderNome: string;
  /** Para que o bando se uniu ("caçar juntos"...), ou vazio. */
  objetivoBando: string;
  acao: string;
  pensamento: string;
  /** Necessidades (0 a 100) na ordem de NOMES_NECESSIDADES. */
  necessidades: number[];
  emocoes: { felicidade: number; medo: number; raiva: number; tristeza: number };
  /** Traços (0 a 1) na ordem da lista de traços. */
  tracos: number[];
  crencas: { texto: string; forca: number }[];
  conhecimentos: string[];
  relacoes: RelacaoVista[];
  memorias: { texto: string; forca: number; quando: string }[];
  historico: string[];
  parceiro: string;
  filhos: number;
  gravida: boolean;
  carregando: number;
  ferramenta: string;
}

/** Nomes das necessidades para a interface (mesma ordem de NECESSIDADES na simulação). */
export const NOMES_NECESSIDADES = [
  'Comida',
  'Água',
  'Energia',
  'Saúde',
  'Calor',
  'Segurança',
  'Companhia',
  'Reprodução',
  'Status',
  'Sentido',
  'Curiosidade',
];

/** Um acontecimento do diário enviado à tela. */
export interface EventoVisto {
  tempo: number;
  tipo: string;
  texto: string;
  uids: number[];
}

/** Uma descoberta na linha do tempo da sociedade. */
export interface DescobertaVista {
  nome: string;
  tempo: number;
  /** inicio = já se sabia quando o mundo começou; esquecido = ninguém vivo sabe mais. */
  tipo: 'inicio' | 'descoberta' | 'redescoberta' | 'esquecido';
  quem: string;
  uid: number;
  grupo: string;
  /** Parte da população viva que conhece hoje (0 a 1). */
  fracao: number;
}

/** Mensagens da interface para o worker da simulação. */
export type MsgParaSim =
  | { tipo: 'criarMundo'; config: ConfigMundo }
  | { tipo: 'velocidade'; valor: number }
  | { tipo: 'pularAno' }
  | { tipo: 'detalhes'; uid: number }
  | { tipo: 'marcados'; uids: number[] }
  | { tipo: 'descobertas' }
  | { tipo: 'plantarIdeia'; ideia: IdeiaEscolhida; alvo: AlvoIdeia }
  /** Pede os nomes de pessoas vivas e bandos (para a busca de ideias) e o resumo das ideias. */
  | { tipo: 'listaNomes' }
  /** Só para testes automatizados (?debug): ensina um conhecimento a todos. */
  | { tipo: 'debugEnsinar'; k: number };

/** Mensagens do worker para a interface. */
export type MsgDaSim =
  | { tipo: 'mundoPronto'; config: ConfigMundo; terreno: DadosTerreno; cenario: DadosCenario }
  | {
      tipo: 'quadro';
      tempo: number;
      /** [x, z, rumo, visual, animação] por espaço de pessoa; visual -1 = espaço vazio. */
      posicoes: Float32Array;
      populacao: number;
      mortes: number;
      /** Nível de frutas (0 a 255) por fonte, enviado de vez em quando. */
      frutos?: Uint8Array;
      /** [x, z, rumo, tipo] por animal vivo. */
      animais: Float32Array;
      /** Construções [tipo, x, z, valor, rot, grupo], enviadas de vez em quando. */
      construcoes?: Float32Array;
      /** Acontecimentos novos do diário. */
      eventos?: EventoVisto[];
      /** Alguém teve uma ideia: balão sobre a cabeça. */
      baloes?: { uid: number; texto: string }[];
      /** Quantos grupos ativos existem. */
      grupos: number;
    }
  | { tipo: 'aparencias'; dados: Float32Array; uids: Uint32Array }
  | { tipo: 'detalhes'; detalhes: DetalhesPessoa | null; uid: number }
  | { tipo: 'descobertas'; lista: DescobertaVista[]; populacao: number }
  | { tipo: 'ideiaPlantada'; texto: string; resultados: ReacaoIdeia[] }
  | {
      tipo: 'nomes';
      pessoas: { uid: number; nome: string }[];
      grupos: { id: number; nome: string }[];
      ideias: { texto: string; crentes: number }[];
    }
  | { tipo: 'progresso'; fracao: number }
  | { tipo: 'erro'; mensagem: string };
