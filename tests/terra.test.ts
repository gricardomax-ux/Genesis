import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ALTURA,
  ARQUIVOS,
  LARGURA,
  montar,
  NOMES_CLIMA,
  paraGlobo,
  paraMapa,
  Terra,
  type Arquivo,
} from '../src/terra/dados';

describe('a Terra', () => {
  let t: Terra;
  const em = (lat: number, lon: number) => paraMapa(lat, lon);
  beforeAll(() => {
    const b = {} as Record<Arquivo, Uint8Array>;
    for (const a of ARQUIVOS) b[a] = new Uint8Array(gunzipSync(readFileSync(`public/terra/${a}.bin`)));
    t = new Terra(montar(b));
  });

  it('vai e volta entre o mapa e o globo', () => {
    for (const [lat, lon] of [
      [0, 0],
      [5.4, 36.2],
      [-33.9, 151.2],
      [65, -169],
      [40, -74],
    ]) {
      const { x, z } = em(lat, lon);
      expect(paraGlobo(x, z).lat).toBeCloseTo(lat, 6);
      expect(paraGlobo(x, z).lon).toBeCloseTo(lon, 6);
    }
  });

  it('tem terra e mar nos lugares certos', () => {
    const terra: [number, number][] = [
      [5.4, 36.2], // Etiópia
      [41.9, 12.7], // Roma
      [-15.8, -47.9], // Brasília
      [36, 138.5], // Japão
      [-20, 46.5], // Madagascar
      [-25, 134], // Austrália
      [65, -165], // Alasca
      [-80, 0], // Antártida
    ];
    const agua: [number, number][] = [
      [0, -20],
      [35, 18], // Mediterrâneo
      [20, 38.5], // Mar Vermelho
      [65.8, -168.6], // Estreito de Bering
      [42, 51], // Mar Cáspio
      [-1, 33], // Lago Vitória
      [40, 5],
    ];
    for (const [a, o] of terra) expect(t.costa(em(a, o).x, em(a, o).z), `${a},${o}`).toBeGreaterThan(0);
    for (const [a, o] of agua) expect(t.costa(em(a, o).x, em(a, o).z), `${a},${o}`).toBeLessThan(0);
  });

  it('tem o relevo, os rios e os climas de verdade', () => {
    const alt = (a: number, o: number) => t.altitude(em(a, o).x, em(a, o).z);
    expect(alt(27.99, 86.93)).toBeGreaterThan(5000); // Everest
    expect(alt(-3, -60)).toBeLessThan(150); // Manaus
    expect(alt(0, -20)).toBeLessThan(-2000);
    const clima = (a: number, o: number) => NOMES_CLIMA[t.clima(em(a, o).x, em(a, o).z)];
    expect(clima(23, 10)).toBe('Deserto quente');
    expect(clima(-3, -65)).toBe('Floresta tropical');
    expect(clima(62, 105)).toBe('Taiga');
    expect(clima(75, -40)).toBe('Gelo eterno');
    expect(NOMES_CLIMA).toHaveLength(31);
    // O Nilo passa por Luxor.
    let nilo = -99;
    for (let d = -1; d <= 1; d += 0.02) nilo = Math.max(nilo, t.rio(em(25.7, 32.65 + d).x, em(25.7, 0).z));
    expect(nilo).toBeGreaterThan(0);
  });

  it('a água fica lisa e o chão nunca fica abaixo dela', () => {
    for (let k = 0; k < 4000; k++) {
      const x = ((k * 7919.7) % LARGURA) - LARGURA / 2;
      const z = ((k * 3571.3) % (ALTURA - 1000)) - ALTURA / 2 + 500;
      const h = t.altura(x, z);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeCloseTo(t.altura(x + LARGURA, z), 3);
      if (t.costa(x, z) <= 0 && t.altitude(x, z) < -200) expect(h).toBe(0);
    }
    const v = em(-1, 33);
    expect(t.altura(v.x, v.z)).toBeCloseTo(t.altura(v.x + 60, v.z + 40), 6);
    expect(t.altura(v.x, v.z)).toBeGreaterThan(20);
  });
});
