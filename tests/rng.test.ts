import { describe, expect, it } from 'vitest';
import { Rng, hashTexto } from '../src/shared/rng';

describe('Rng (gerador determinístico)', () => {
  it('mesma semente gera a mesma sequência', () => {
    const a = new Rng('ilha-123');
    const b = new Rng('ilha-123');
    for (let i = 0; i < 1000; i++) expect(a.proximoU32()).toBe(b.proximoU32());
  });

  it('sementes diferentes geram sequências diferentes', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const iguais = Array.from({ length: 100 }, () => a.proximoU32() === b.proximoU32()).filter(Boolean);
    expect(iguais.length).toBeLessThan(3);
  });

  it('real() fica em [0, 1) e é bem distribuído', () => {
    const r = new Rng(42);
    const baldes = new Array(10).fill(0);
    for (let i = 0; i < 100000; i++) {
      const v = r.real();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      baldes[Math.floor(v * 10)]++;
    }
    for (const b of baldes) expect(Math.abs(b - 10000)).toBeLessThan(500);
  });

  it('inteiro() respeita os limites inclusivos', () => {
    const r = new Rng(7);
    const vistos = new Set<number>();
    for (let i = 0; i < 2000; i++) vistos.add(r.inteiro(3, 6));
    expect([...vistos].sort()).toEqual([3, 4, 5, 6]);
  });

  it('salvar e restaurar o estado continua a mesma sequência', () => {
    const r = new Rng('x');
    for (let i = 0; i < 50; i++) r.real();
    const estado = r.estado();
    const esperado = [r.real(), r.real(), r.real()];
    const r2 = new Rng('outra');
    r2.restaurar(estado);
    expect([r2.real(), r2.real(), r2.real()]).toEqual(esperado);
  });

  it('hashTexto é estável', () => {
    expect(hashTexto('genesis')).toBe(hashTexto('genesis'));
    expect(hashTexto('genesis')).not.toBe(hashTexto('Genesis'));
  });
});
