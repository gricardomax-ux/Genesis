import { describe, expect, it } from 'vitest';
import { Rng } from '../src/shared/rng';
import { HeapMin } from '../src/sim/mundo/campo-fluxo';
import { Construcoes, TipoConstrucao } from '../src/sim/mundo/construcoes';
import { Baldes } from '../src/sim/mundo/terra-chao';

describe('mundo cheio', () => {
  it('os quadrados atualizados aos poucos são iguais aos refeitos do zero', () => {
    const rng = new Rng('quadrados');
    const c = new Construcoes();
    const lugar = () => rng.entre(-300, 300);
    const tipos = [TipoConstrucao.Fogueira, TipoConstrucao.Casa, TipoConstrucao.Roca];
    const lista = () => {
      const r: string[] = [];
      for (const [x, z] of [
        [0, 0],
        [-200, 150],
        [250, -90],
      ]) {
        c.perto(x, z, 160, (i, d2) => r.push(`${i}:${d2}`));
        for (const t of tipos) c.doTipo(t, x, z, 160, (i, d2) => r.push(`${t}/${i}:${d2}`));
      }
      return r;
    };
    for (let k = 0; k < 400; k++) {
      if (rng.chance(0.65)) c.criar(tipos[rng.inteiro(0, 2)], lugar(), lugar(), 0, 5);
      else c.remover(rng.inteiro(0, Math.max(0, c.usados - 1)));
      if (rng.chance(0.2)) c.mudouNaTela();
      const aosPoucos = lista();
      c.refazerQuadrados();
      expect(aosPoucos).toEqual(lista());
    }
  });

  it('a fila por faixas acha as mesmas distâncias que a fila em ordem', () => {
    const rng = new Rng('fila');
    const n = 60;
    const custo = Float64Array.from({ length: n * n }, () =>
      rng.chance(0.2) ? Infinity : rng.entre(1, 2.5),
    );
    const caminhar = (tirar: () => [number, number] | null, por: (v: number, p: number) => void) => {
      const d = new Float32Array(n * n).fill(Infinity);
      d[0] = 0;
      por(0, 0);
      for (let q = tirar(); q; q = tirar()) {
        const [v, p] = q;
        if (p > d[v]) continue;
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const [i, j] = [(v % n) + di, Math.floor(v / n) + dj];
          if (i < 0 || j < 0 || i >= n || j >= n) continue;
          const nd = Math.fround(p + 5 * custo[j * n + i]);
          if (nd < d[j * n + i]) por(j * n + i, (d[j * n + i] = nd));
        }
      }
      return [...d];
    };
    const h = new HeapMin(n * 8);
    const b = new Baldes(5);
    const emOrdem = caminhar(
      () => (h.tamanho ? ([h.topoPrioridade(), h.remover()].reverse() as [number, number]) : null),
      (v, p) => h.inserir(v, p),
    );
    const porFaixas = caminhar(
      () => {
        if (!b.tamanho) return null;
        const v = b.remover();
        return [v, b.prioridade];
      },
      (v, p) => b.inserir(v, p),
    );
    expect(porFaixas).toEqual(emOrdem);
    expect(emOrdem.filter(Number.isFinite).length).toBeGreaterThan(n * n * 0.5);
  });
});
