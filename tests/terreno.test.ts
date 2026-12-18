import { describe, expect, it } from 'vitest';
import { Rng } from '../src/shared/rng';
import { RuidoSimplex } from '../src/shared/ruido';
import { Bioma, type ConfigMundo, type TipoTerreno } from '../src/shared/tipos';
import { gerarCenario, gerarTerreno, N_TERRENO } from '../src/sim/mundo/terreno';
import { alturaEm } from '../src/shared/terreno-util';
import { dataDoTempo, SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../src/shared/calendario';

const config = (tipo: TipoTerreno, semente = 'teste'): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: tipo,
  abundancia: 0.5,
  populacao: 100,
});

function contarBiomas(biomas: Uint8Array): Record<number, number> {
  const c: Record<number, number> = {};
  for (const b of biomas) c[b] = (c[b] ?? 0) + 1;
  return c;
}

describe('Ruído simplex', () => {
  it('é determinístico e fica em [-1, 1]', () => {
    const a = new RuidoSimplex(new Rng(5));
    const b = new RuidoSimplex(new Rng(5));
    for (let i = 0; i < 500; i++) {
      const x = i * 0.37;
      const y = i * -0.21;
      const v = a.ruido(x, y);
      expect(v).toBe(b.ruido(x, y));
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
  });
});

describe('Gerador de terreno', () => {
  it('mesma semente gera exatamente o mesmo terreno', () => {
    const a = gerarTerreno(config('ilha', 'abc'));
    const b = gerarTerreno(config('ilha', 'abc'));
    expect(a.alturas).toEqual(b.alturas);
    expect(a.biomas).toEqual(b.biomas);
  });

  it('sementes diferentes geram terrenos diferentes', () => {
    const a = gerarTerreno(config('ilha', 'abc'));
    const b = gerarTerreno(config('ilha', 'xyz'));
    expect(a.alturas).not.toEqual(b.alturas);
  });

  for (const tipo of ['ilha', 'vale', 'litoral'] as TipoTerreno[]) {
    it(`${tipo}: tem terra, água doce e biomas variados`, () => {
      const t = gerarTerreno(config(tipo));
      expect(t.alturas.length).toBe(N_TERRENO * N_TERRENO);
      const c = contarBiomas(t.biomas);
      const total = t.biomas.length;
      const terra = total - (c[Bioma.Mar] ?? 0) - (c[Bioma.AguaDoce] ?? 0);
      expect(terra / total).toBeGreaterThan(0.25);
      expect(c[Bioma.AguaDoce] ?? 0).toBeGreaterThan(20);
      expect(c[Bioma.Campo] ?? 0).toBeGreaterThan(0);
      expect(c[Bioma.Floresta] ?? 0).toBeGreaterThan(0);
      if (tipo !== 'vale') expect(c[Bioma.Mar] ?? 0).toBeGreaterThan(total * 0.1);
    });
  }

  it('ilha: as bordas do mapa são mar', () => {
    const t = gerarTerreno(config('ilha'));
    expect(alturaEm(t, -799, -799)).toBeLessThan(0);
    expect(alturaEm(t, 799, 0)).toBeLessThan(0);
  });

  it('cenário: árvores ficam em terra e são determinísticas', () => {
    const t = gerarTerreno(config('ilha'));
    const c1 = gerarCenario(t, config('ilha'));
    const c2 = gerarCenario(t, config('ilha'));
    expect(c1.arvores).toEqual(c2.arvores);
    expect(c1.arvores.length / 4).toBeGreaterThan(100);
    for (let i = 0; i < c1.arvores.length; i += 4) {
      expect(alturaEm(t, c1.arvores[i], c1.arvores[i + 1])).toBeGreaterThan(-2);
    }
  });
});

describe('Calendário', () => {
  it('começa no ano 1, primavera, de manhã', () => {
    const d = dataDoTempo(0);
    expect(d.ano).toBe(1);
    expect(d.estacao).toBe('Primavera');
    expect(d.hora).toBe(7);
  });
  it('avança dias e anos', () => {
    expect(dataDoTempo(SEGUNDOS_POR_DIA).dia).toBe(2);
    expect(dataDoTempo(SEGUNDOS_POR_ANO).ano).toBe(2);
  });
});

describe('Sanidade das alturas', () => {
  it('nenhuma altura é NaN ou infinita, em vários tipos e sementes', () => {
    for (const tipo of ['ilha', 'vale', 'litoral'] as TipoTerreno[]) {
      for (const s of ['a', 'b', 'c', 'teste']) {
        const t = gerarTerreno(config(tipo, s));
        for (const h of t.alturas) expect(Number.isFinite(h)).toBe(true);
      }
    }
  });
});
