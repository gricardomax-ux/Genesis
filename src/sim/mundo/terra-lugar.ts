/** Como é cada lugar da Terra para quem mora lá: calor, estações, fartura e o dia de verdade. */
import { LARGURA } from '../../terra/dados';

/** Sempre quente: no lugar do inverno, só uma estação mais seca. */
const QUENTE = new Set([1, 2, 3, 4, 6]);
const OPOSTA: Record<string, string> = {
  Primavera: 'Outono',
  Verão: 'Inverno',
  Outono: 'Primavera',
  Inverno: 'Verão',
};

/** A estação num lugar, dada a do hemisfério norte. */
export function estacaoNoLugar(norte: string, clima: number, z: number): string {
  const e = z > 0 ? OPOSTA[norte] : norte;
  return QUENTE.has(clima) && e === 'Inverno' ? 'Outono' : e;
}

/** Quanto o clima do lugar esquenta ou esfria, em pontos da necessidade de calor. */
export function calorDoClima(clima: number): number {
  if (clima === 30) return -50;
  if (clima === 29) return -25;
  if (clima <= 6 && clima !== 5) return 10;
  if ([19, 20, 23, 24, 27, 28].includes(clima)) return -12;
  return clima >= 17 ? -5 : 0;
}

/** Quanto a terra dá de comer a quem cata raízes e folhas (1 = mata farta). */
export function fertilidade(clima: number): number {
  if (clima === 30) return 0;
  if (clima === 4 || clima === 5) return 0.35;
  if (clima === 29) return 0.5;
  return clima === 6 || clima === 7 ? 0.8 : 1;
}

/** Quanta caça o lugar sustenta (0 a 1). */
export function caca(clima: number): number {
  return clima === 30 ? 0 : clima === 4 || clima === 5 ? 0.3 : clima === 29 ? 0.7 : 1;
}

/** Faz frio bastante para mamutes? No resto do mundo, o bicho grande é o elefante. */
export const terraDeMamute = (clima: number) => clima >= 17 && clima !== 30;

const RAIO = LARGURA / (2 * Math.PI);

/** Hora solar (0 a 24) em x; `hora` é a do calendário, na longitude 0. */
export function horaEm(hora: number, x: number): number {
  // O meio do mapa fica em 150° L, dez horas à frente.
  return (((hora + 10 + (x * 24) / LARGURA) % 24) + 24) % 24;
}

/**
 * É noite para o povo? O escuro vem do Sol de verdade, que no verão do norte se põe mais tarde; mas
 * nos polos, onde ele passa meses sem se pôr, as pessoas ainda dormem de madrugada. `altoSol` é
 * quanto o Sol está ao norte do equador hoje.
 */
export function noiteEm(altoSol: number, hora: number, z: number): boolean {
  if (hora >= 22 || hora < 4) return true;
  if (hora >= 8 && hora < 17) return false;
  const sd = altoSol;
  const lat = -z / RAIO;
  const alto = Math.sin(lat) * sd - Math.cos(lat) * Math.sqrt(1 - sd * sd) * Math.cos((hora / 12) * Math.PI);
  return alto < -0.1;
}
