import type { DadosTerreno } from './tipos';

/** Converte coordenada do mundo (metros, centro do mapa = 0) para índice fracionário da grade. */
export function paraGrade(t: DadosTerreno, coord: number): number {
  return ((coord + t.tamanho / 2) / t.tamanho) * (t.n - 1);
}

/** Altura do terreno em (x, z), com interpolação bilinear. Fora do mapa, retorna a borda. */
export function alturaEm(t: DadosTerreno, x: number, z: number): number {
  const max = t.n - 1;
  const gx = Math.min(max, Math.max(0, paraGrade(t, x)));
  const gz = Math.min(max, Math.max(0, paraGrade(t, z)));
  const x0 = Math.min(max - 1, Math.floor(gx));
  const z0 = Math.min(max - 1, Math.floor(gz));
  const fx = gx - x0;
  const fz = gz - z0;
  const a = t.alturas;
  const i = z0 * t.n + x0;
  const h0 = a[i] + (a[i + 1] - a[i]) * fx;
  const h1 = a[i + t.n] + (a[i + t.n + 1] - a[i + t.n]) * fx;
  return h0 + (h1 - h0) * fz;
}

/** Índice do vértice mais próximo de (x, z). */
export function indiceMaisProximo(t: DadosTerreno, x: number, z: number): number {
  const max = t.n - 1;
  const gx = Math.min(max, Math.max(0, Math.round(paraGrade(t, x))));
  const gz = Math.min(max, Math.max(0, Math.round(paraGrade(t, z))));
  return gz * t.n + gx;
}
