import type { ConfigMundo, DadosCenario, DadosTerreno } from './tipos';

/** Detalhes de uma pessoa, pedidos sob demanda pelo painel. */
export interface DetalhesPessoa {
  uid: number;
  indice: number;
  nome: string;
  sexo: string;
  idade: number;
  bando: string;
  acao: string;
  pensamento: string;
  necessidades: { comida: number; agua: number; energia: number; saude: number };
}

/** Mensagens da interface para o worker da simulação. */
export type MsgParaSim =
  | { tipo: 'criarMundo'; config: ConfigMundo }
  | { tipo: 'velocidade'; valor: number }
  | { tipo: 'pularAno' }
  | { tipo: 'detalhes'; uid: number };

/** Mensagens do worker para a interface. */
export type MsgDaSim =
  | { tipo: 'mundoPronto'; config: ConfigMundo; terreno: DadosTerreno; cenario: DadosCenario }
  | {
      tipo: 'quadro';
      tempo: number;
      /** [x, z, rumo, visual] por espaço de pessoa; visual -1 = espaço vazio. */
      posicoes: Float32Array;
      populacao: number;
      mortes: number;
      /** Nível de frutas (0 a 255) por fonte, enviado de vez em quando. */
      frutos?: Uint8Array;
    }
  | { tipo: 'aparencias'; dados: Float32Array; uids: Uint32Array }
  | { tipo: 'detalhes'; detalhes: DetalhesPessoa | null; uid: number }
  | { tipo: 'progresso'; fracao: number }
  | { tipo: 'erro'; mensagem: string };
