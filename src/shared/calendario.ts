/**
 * Calendário do mundo. O tempo da simulação é contado em segundos de jogo.
 * Em velocidade 1x, 1 segundo real = 1 segundo de jogo.
 */
export const SEGUNDOS_POR_DIA = 600; // um dia dura 10 minutos em 1x
export const DIAS_POR_ESTACAO = 10;
export const ESTACOES = ['Primavera', 'Verão', 'Outono', 'Inverno'] as const;
export const DIAS_POR_ANO = DIAS_POR_ESTACAO * ESTACOES.length;
export const SEGUNDOS_POR_ANO = SEGUNDOS_POR_DIA * DIAS_POR_ANO;

/** O mundo começa às 7h da manhã do primeiro dia. */
export const HORA_INICIAL = 7;

export interface DataMundo {
  ano: number;
  estacao: (typeof ESTACOES)[number];
  /** Dia dentro da estação (1 a DIAS_POR_ESTACAO). */
  dia: number;
  hora: number;
  minuto: number;
  /** Fração do dia (0 = meia-noite, 0,5 = meio-dia). */
  fracaoDia: number;
  /** Fração do ano (0 = início da primavera). */
  fracaoAno: number;
}

export function dataDoTempo(segundos: number): DataMundo {
  const total = segundos + (HORA_INICIAL / 24) * SEGUNDOS_POR_DIA;
  const diaAbs = Math.floor(total / SEGUNDOS_POR_DIA);
  const fracaoDia = (total % SEGUNDOS_POR_DIA) / SEGUNDOS_POR_DIA;
  const ano = Math.floor(diaAbs / DIAS_POR_ANO) + 1;
  const diaAno = diaAbs % DIAS_POR_ANO;
  const minutosDia = Math.floor(fracaoDia * 24 * 60);
  return {
    ano,
    estacao: ESTACOES[Math.floor(diaAno / DIAS_POR_ESTACAO)],
    dia: (diaAno % DIAS_POR_ESTACAO) + 1,
    hora: Math.floor(minutosDia / 60),
    minuto: minutosDia % 60,
    fracaoDia,
    fracaoAno: (total % SEGUNDOS_POR_ANO) / SEGUNDOS_POR_ANO,
  };
}

export function formatarData(d: DataMundo): string {
  const hh = String(d.hora).padStart(2, '0');
  const mm = String(d.minuto).padStart(2, '0');
  return `Ano ${d.ano} · ${d.estacao}, dia ${d.dia} · ${hh}:${mm}`;
}
