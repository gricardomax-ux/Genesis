import type { Rng } from '../../shared/rng';

/** Paletas de aparência (RGB 0 a 1). */
const PELES: [number, number, number][] = [
  [0.96, 0.8, 0.66],
  [0.89, 0.7, 0.53],
  [0.78, 0.57, 0.4],
  [0.66, 0.45, 0.3],
  [0.52, 0.34, 0.22],
  [0.4, 0.26, 0.17],
];
const CABELOS: [number, number, number][] = [
  [0.08, 0.06, 0.05],
  [0.15, 0.1, 0.07],
  [0.28, 0.18, 0.1],
  [0.42, 0.28, 0.15],
];
const CABELO_RUIVO: [number, number, number] = [0.62, 0.27, 0.12];
const CABELO_LOIRO: [number, number, number] = [0.8, 0.66, 0.38];
const ROUPAS: [number, number, number][] = [
  [0.55, 0.38, 0.22],
  [0.45, 0.3, 0.18],
  [0.66, 0.5, 0.32],
  [0.36, 0.26, 0.18],
  [0.7, 0.6, 0.45],
  [0.5, 0.42, 0.3],
];

export interface Aparencia {
  pele: [number, number, number];
  cabelo: [number, number, number];
  roupa: [number, number, number];
  /** Altura relativa de adulto (0,9 a 1,1). */
  altura: number;
}

const variar = (c: [number, number, number], rng: Rng, q: number): [number, number, number] => {
  const v = rng.entre(-q, q);
  return [
    Math.min(1, Math.max(0, c[0] + v)),
    Math.min(1, Math.max(0, c[1] + v)),
    Math.min(1, Math.max(0, c[2] + v)),
  ];
};

/** Aparência aleatória; `tomPele` (0 a 5) aproxima membros de um mesmo bando. */
export function gerarAparencia(rng: Rng, tomPele: number): Aparencia {
  const t = Math.min(PELES.length - 1, Math.max(0, Math.round(tomPele + rng.normal() * 0.7)));
  const r = rng.real();
  const cabelo = r < 0.04 ? CABELO_RUIVO : r < 0.08 ? CABELO_LOIRO : rng.escolher(CABELOS);
  return {
    pele: variar(PELES[t], rng, 0.03),
    cabelo: variar(cabelo, rng, 0.03),
    roupa: variar(rng.escolher(ROUPAS), rng, 0.05),
    altura: Math.min(1.12, Math.max(0.88, 1 + rng.normal() * 0.05)),
  };
}

/** Escala visual pela idade: criança pequena ~45%, adulto 100%. */
export function escalaPorIdade(idade: number, altura: number): number {
  return (0.45 + 0.55 * Math.min(1, idade / 16)) * altura;
}

/** Cabelo vai ficando grisalho depois dos 40 anos. */
export function cabeloPorIdade(c: [number, number, number], idade: number): [number, number, number] {
  const g = Math.min(1, Math.max(0, (idade - 40) / 20));
  return [c[0] + (0.75 - c[0]) * g, c[1] + (0.73 - c[1]) * g, c[2] + (0.7 - c[2]) * g];
}

/** Lã e fibra cruas; quem conhece as tintas da terra veste também ocre, ferrugem e carvão. */
const PANOS: [number, number, number][] = [
  [0.82, 0.76, 0.64],
  [0.72, 0.65, 0.52],
  [0.6, 0.53, 0.42],
  [0.72, 0.42, 0.2],
  [0.6, 0.26, 0.18],
  [0.78, 0.6, 0.28],
  [0.33, 0.33, 0.32],
];
/** Tinta de fábrica: cor que a terra não dá. */
const PANOS_DE_FABRICA: [number, number, number][] = [
  [0.92, 0.91, 0.88],
  [0.85, 0.86, 0.88],
  [0.36, 0.48, 0.66],
  [0.24, 0.32, 0.5],
  [0.62, 0.2, 0.2],
  [0.3, 0.46, 0.38],
  [0.86, 0.74, 0.42],
  [0.55, 0.38, 0.52],
  [0.42, 0.42, 0.45],
  [0.8, 0.52, 0.42],
];
/** A cor da roupa de pano: sempre a mesma para a mesma pessoa. */
export const corDoPano = (uid: number, tinge: boolean, fabrica = false): [number, number, number] =>
  fabrica
    ? PANOS_DE_FABRICA[(Math.imul(uid, 0x9e3779b1) >>> 8) % PANOS_DE_FABRICA.length]
    : PANOS[(Math.imul(uid, 0x9e3779b1) >>> 8) % (tinge ? PANOS.length : 3)];
