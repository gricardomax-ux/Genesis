/** Tipos da encarnação, usados pela simulação e pela tela. */
export interface AcaoPossivel {
  id: 'beber' | 'comer' | 'colher' | 'guardar' | 'fogo' | 'raizes' | 'dormir';
  texto: string;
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
}

/** A pessoa encarnada morreu: por quem o jogador pode continuar. */
export interface MorteNoCorpo {
  nome: string;
  /** 0 = mulher. */
  sexo: number;
  idade: number;
  causa: string;
  filhos: { uid: number; nome: string; sexo: number; idade: number }[];
}
