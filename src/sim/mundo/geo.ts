/**
 * Distâncias no mapa. Nos mundos antigos o mapa é um quadrado plano. Na Terra, x e z continuam em
 * metros ao longo do equador e do meridiano, mas o globo afina para os polos: um passo para leste
 * na Sibéria anda mais no mapa que um passo na Etiópia. Quem mede ou anda passa por aqui.
 */
let raio = 0;

/** `raioDoGlobo`: 0 para um mapa plano. A simulação chama isto antes de cada passo. */
export function usarGeometria(raioDoGlobo: number): void {
  raio = raioDoGlobo;
}

/** Quanto mede de verdade 1 m do mapa na direção leste-oeste. */
export const estreito = (z: number): number => (raio ? Math.max(0.05, Math.cos(z / raio)) : 1);

/** Quantos metros do mapa valem 1 m de verdade para leste. */
export const leste = (z: number): number => (raio ? 1 / Math.max(0.05, Math.cos(z / raio)) : 1);

/** Diferença leste-oeste de a até b, em metros de verdade, pelo lado mais curto do globo. */
export function dx(ax: number, az: number, bx: number, bz: number): number {
  const d = bx - ax;
  if (!raio) return d;
  const volta = 2 * Math.PI * raio;
  return (d - Math.round(d / volta) * volta) * estreito((az + bz) / 2);
}

export const dist = (ax: number, az: number, bx: number, bz: number): number =>
  Math.hypot(dx(bx, bz, ax, az), az - bz);

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const d = dx(bx, bz, ax, az);
  return d * d + (az - bz) * (az - bz);
}

/** Rumo de a para b (0 = sul, crescendo para leste). */
export const rumoAte = (ax: number, az: number, bx: number, bz: number): number =>
  Math.atan2(dx(ax, az, bx, bz), bz - az);
