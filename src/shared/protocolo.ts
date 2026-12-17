import type { ConfigMundo, DadosCenario, DadosTerreno } from './tipos';

/** Mensagens da interface para o worker da simulação. */
export type MsgParaSim = { tipo: 'criarMundo'; config: ConfigMundo } | { tipo: 'velocidade'; valor: number };

/** Mensagens do worker para a interface. */
export type MsgDaSim =
  | { tipo: 'mundoPronto'; config: ConfigMundo; terreno: DadosTerreno; cenario: DadosCenario }
  | { tipo: 'quadro'; tempo: number }
  | { tipo: 'erro'; mensagem: string };
