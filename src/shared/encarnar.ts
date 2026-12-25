/** Tipos da encarnação, usados pela simulação e pela tela. */
export interface AcaoPossivel {
  /** Ex.: "beber", "construir:2" ou "p:ensinar:0" (as que começam com "p:" são com uma pessoa). */
  id: string;
  texto: string;
  /** Fica dentro deste menu, e não direto na tela. */
  menu?: 'construir' | 'juntar' | 'inventar';
}

/** Quem está ao alcance da pessoa encarnada. */
export interface PessoaPerto {
  uid: number;
  nome: string;
  /** O que é da pessoa encarnada ("sua mãe", "do Povo do Rio") ou vazio. */
  papel: string;
  dormindo: boolean;
  acoes: AcaoPossivel[];
}

export interface CorpoVisto {
  uid: number;
  indice: number;
  nome: string;
  idade: number;
  povo: string;
  /** Saúde, comida, água, energia e calor (0 a 100). */
  necessidades: number[];
  carregando: number;
  /** O que está fazendo, ou vazio se está livre. */
  fazendo: string;
  dormindo: boolean;
  acoes: AcaoPossivel[];
  perto: PessoaPerto | null;
  /** Com quem está conversando com as próprias palavras (uid), ou 0. */
  conversa: number;
  /** No que deu a última ação, para mostrar uma vez. */
  aviso: string;
}

/** A pessoa encarnada morreu: por quem o jogador pode continuar. */
export interface MorteNoCorpo {
  nome: string;
  /** 0 = mulher. */
  sexo: number;
  idade: number;
  causa: string;
  filhos: { uid: number; nome: string; sexo: number; idade: number }[];
  povo: number;
  /** Alguém no mundo espera um bebê: dá para nascer de novo. */
  podeNascer: boolean;
}

/** Como quem ouviu ficou, em relação a quem falou. */
export const REACOES = ['odiou', 'nao_gostou', 'indiferente', 'gostou', 'adorou', 'assustou'] as const;
/** O que quem ouviu faz depois de responder. */
export const ATITUDES = [
  'nenhuma',
  'ir_embora',
  'dar_comida',
  'cacar_junto',
  'viver_junto',
  'atacar',
] as const;

/** A resposta de alguém ao que o jogador disse, já conferida. */
export interface RespostaConversa {
  fala: string;
  reacao: (typeof REACOES)[number];
  atitude: (typeof ATITUDES)[number];
  /** O que a pessoa vai lembrar da conversa, ou vazio. */
  lembranca: string;
  /** Técnica explicada na conversa (K), ou -1. */
  conhecimento: number;
}
