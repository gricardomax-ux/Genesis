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

const niveis = new WeakMap<DadosTerreno, Float32Array>();

/** Este vértice tem água doce por cima? */
export const molhado = (t: DadosTerreno, k: number): boolean => t.aguaDoce[k] >= 0.05;

/**
 * Nível da superfície da água doce em cada vértice, com uma beirada de um vértice que entra por
 * baixo da margem (NaN onde não há água). É a mesma superfície que a tela desenha, então a
 * simulação sabe exatamente até onde a água vai.
 */
export function nivelDaAgua(t: DadosTerreno): Float32Array {
  const pronto = niveis.get(t);
  if (pronto) return pronto;
  const { n, aguaDoce, alturas } = t;
  const nivel = new Float32Array(n * n).fill(NaN);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (molhado(t, k)) {
        nivel[k] = aguaDoce[k];
        continue;
      }
      let soma = 0;
      let cont = 0;
      for (let jj = Math.max(0, j - 1); jj <= Math.min(n - 1, j + 1); jj++)
        for (let ii = Math.max(0, i - 1); ii <= Math.min(n - 1, i + 1); ii++) {
          const kk = jj * n + ii;
          if (!molhado(t, kk)) continue;
          soma += aguaDoce[kk];
          cont++;
        }
      // Margem seca: a água continua no nível dela, mas nunca acima do próprio chão.
      if (cont) nivel[k] = Math.min(soma / cont, alturas[k] - 0.15);
    }
  }
  niveis.set(t, nivel);
  return nivel;
}

/** Quanto o chão em (x, z) está acima da água mais alta ali (mar ou água doce). Negativo = debaixo d'água. */
export function acimaDaAgua(t: DadosTerreno, x: number, z: number): number {
  const nivel = nivelDaAgua(t);
  const max = t.n - 1;
  const i = Math.min(max - 1, Math.max(0, Math.floor(paraGrade(t, x))));
  const j = Math.min(max - 1, Math.max(0, Math.floor(paraGrade(t, z))));
  let agua = 0;
  const k = j * t.n + i;
  // O canto mais alto da célula manda: na dúvida, considera molhado.
  for (const c of [k, k + 1, k + t.n, k + t.n + 1]) if (nivel[c] > agua) agua = nivel[c];
  return alturaEm(t, x, z) - agua;
}
