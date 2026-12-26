import { describe, expect, it } from 'vitest';
import { PECAS_MONTE } from '../src/render/montes-geo';
import { DESENHOS } from '../src/render/lugares-geo';
import { LUGARES } from '../src/shared/lugares';
import { MATERIAIS } from '../src/shared/materiais';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from '../src/sim/cultura/conhecimentos';
import { INVENCOES } from '../src/sim/cultura/invencoes';
import {
  NOMES_CONSTRUCAO,
  N_TIPOS_CONSTRUCAO,
  RAIO_CONSTRUCAO,
  TipoConstrucao,
} from '../src/sim/mundo/construcoes';
import { aObra } from '../src/sim/obras';

describe('da eletricidade até hoje', () => {
  it('as listas têm um item para cada coisa', () => {
    expect(CONHECIMENTOS.length).toBe(N_CONHECIMENTOS);
    expect(NOMES_CONSTRUCAO.length).toBe(N_TIPOS_CONSTRUCAO);
    expect(RAIO_CONSTRUCAO.length).toBe(N_TIPOS_CONSTRUCAO);
    expect(PECAS_MONTE.length).toBe(MATERIAIS.length);
  });

  it('cada lugar tem o próprio nome, tamanho e desenho', () => {
    for (const l of LUGARES) {
      expect(NOMES_CONSTRUCAO[l.tipo]).toBe(l.nome);
      expect(RAIO_CONSTRUCAO[l.tipo]).toBe(l.raio);
      expect(aObra(l.tipo)).toBe(l.o);
      // A muralha é montada lance por lance em volta da cidade.
      if (l.tipo !== TipoConstrucao.Muralha)
        expect(DESENHOS[l.tipo as keyof typeof DESENHOS], l.nome).toBeDefined();
    }
  });

  it('dá para chegar a tudo começando do que já se sabe', () => {
    const sabe = new Set<K>();
    for (let k = 0; k < N_CONHECIMENTOS; k++) if (!INVENCOES.some((v) => v.k === k)) sabe.add(k);
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const v of INVENCOES) {
        const lugares = (v.lugares ?? []).every((t) => {
          const l = LUGARES.find((q) => q.tipo === t);
          return !l || sabe.has(l.k);
        });
        if (sabe.has(v.k) || !lugares || !v.requer.every((q) => sabe.has(q))) continue;
        sabe.add(v.k);
        mudou = true;
      }
    }
    expect(sabe.size).toBe(N_CONHECIMENTOS);
  });
});
