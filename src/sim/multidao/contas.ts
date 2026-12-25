/** Quem vive em resumo também entra nas contas da sociedade. */
import type { Simulacao } from '../simulacao';
import type { Resumo } from './multidao';

/** O quanto a crença varia de uma pessoa para outra do mesmo povo. */
const VARIA = 0.22;

/** Quantos do povo sentem a crença com pelo menos esta força, pela força média. */
export const quantosSentem = (r: Resumo, media: number, forca: number): number =>
  r.gente.length / (1 + Math.exp((-1.7 * (media - forca)) / VARIA));

/** Soma em `n` quanta gente de longe acredita em cada coisa. */
export function somarCrentes(s: Simulacao, n: Map<number, number>, forca: number): void {
  const soma = new Map<number, number>();
  for (const r of s.multidao.resumos.values())
    for (const [id, media] of Object.entries(r.crencas))
      soma.set(+id, (soma.get(+id) ?? 0) + quantosSentem(r, media, forca));
  for (const [id, v] of soma) if (Math.round(v)) n.set(id, (n.get(id) ?? 0) + Math.round(v));
}
