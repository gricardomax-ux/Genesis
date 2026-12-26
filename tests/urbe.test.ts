import { beforeAll, describe, expect, it } from 'vitest';
import { aparencia, DESENHOS, Urbano } from '../src/render/lugares-geo';
import { Aterros } from '../src/shared/aterros';
import {
  codigo,
  daMalha,
  deCodigo,
  lotesDe,
  type Malha,
  MU,
  MV,
  naMalha,
  postesDe,
  quarteiraoDe,
  QU,
  QV,
  ruasEmVolta,
  trechoDe,
} from '../src/shared/tracado';
import { K, N_CONHECIMENTOS } from '../src/sim/cultura/conhecimentos';
import { ehVolta, TipoConstrucao as T } from '../src/sim/mundo/construcoes';
import { dist } from '../src/sim/mundo/geo';
import { acharLote, avancarCidade, cidadeEm, noLugar, pelaRua, tracadoDe } from '../src/sim/mundo/urbe';
import { Simulacao } from '../src/sim/simulacao';
import { carregarTerra } from './carregar-terra';

const malha: Malha = { x: 1200, z: -900, lx: 1.4, rot: 0.6 };

describe('a malha das ruas', () => {
  it('vai do mapa à malha e volta', () => {
    const [u, v] = naMalha(malha, ...daMalha(malha, 37.5, -81.25));
    expect(u).toBeCloseTo(37.5, 6);
    expect(v).toBeCloseTo(-81.25, 6);
    for (const [i, j] of [
      [0, 0],
      [-7, 12],
      [40, -33],
    ])
      expect(deCodigo(codigo(i, j))).toEqual([i, j]);
  });

  it('quarteirões vizinhos dividem a mesma rua', () => {
    const daqui = new Set(ruasEmVolta(0, 0));
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      expect(ruasEmVolta(i, j).filter((r) => daqui.has(r)).length).toBe(1);
  });

  it('os lotes cabem no quarteirão, sem um passar por cima do outro', () => {
    for (const raio of [3, 4.2, 6.4]) {
      const l = lotesDe(2, 1, raio);
      expect(l.length).toBeGreaterThan(0);
      for (const a of l) {
        expect(Math.abs(a.u - 2 * QU)).toBeLessThan(MU);
        expect(Math.abs(a.v - QV)).toBeLessThan(MV);
      }
    }
  });

  it('os postes ficam na calçada, não na pista', () => {
    for (const r of ruasEmVolta(0, 0)) {
      const m = trechoDe(r);
      for (const p of postesDe(r)) {
        const longe = m.comprida ? Math.abs(p.v - m.a[1]) : Math.abs(p.u - m.a[0]);
        expect(longe).toBeGreaterThan(3);
        expect(longe).toBeLessThan(4.7);
      }
    }
  });
});

describe('a terra que o povo aplaina', () => {
  it('fica no plano no meio e volta ao natural longe dali', () => {
    const a = new Aterros(
      80000,
      () => 1,
      () => 33,
      () => -Infinity,
    );
    a.por([{ g: 0, tipo: 1, x: 0, z: 0, h: 20, gx: 0, gz: 0, raio: 50, feito: 1 }]);
    expect(a.aplicar(5, 5, 33, () => 500, 0)).toBeCloseTo(20, 3);
    expect(a.aplicar(300, 0, 33, () => 500, 0)).toBe(33);
    const rampa = a.aplicar(66, 0, 33, () => 500, 0);
    expect(rampa).toBeGreaterThan(20);
    expect(rampa).toBeLessThan(33);
  });
});

describe('um lago mais alto que a cidade', () => {
  it('não fica pendurado: em volta dele a terra desce devagar, em toda a margem', () => {
    // Um lago comprido a 40 m, num chão que já era baixo a leste.
    const noLago = (x: number, z: number) => Math.abs(x) < 20 && Math.abs(z) < 300;
    const chao = (x: number, z: number) =>
      noLago(x, z) ? 40 : x > 0 ? Math.max(5, 41 - (x - 20) * 0.2) : 41;
    const a = new Aterros(
      80000,
      () => 1,
      chao,
      (x, z) => (noLago(x, z) ? 40 : -Infinity),
    );
    const malhaDali: Malha = { x: 150, z: 0, lx: 1, rot: 0 };
    a.por([
      {
        g: 0,
        tipo: -1,
        x: 150,
        z: 0,
        h: 0,
        gx: 0,
        gz: 0,
        raio: 60,
        feito: 1,
        malha: malhaDali,
        quadras: [codigo(0, 0), codigo(0, 1), codigo(0, -1)],
      },
    ]);
    for (let z = -280; z <= 280; z += 20)
      for (const x of [30, 40, -40]) {
        const h = a.aplicar(x, z, chao(x, z), () => 500, 0);
        expect(40 - h).toBeLessThan(5);
      }
  });
});

describe('o que a cidade mostra', () => {
  it('fogueira, celeiro e casa de barro têm outra cara na cidade', () => {
    expect(aparencia(T.Fogueira, false, 0.5)).toBe(T.Fogueira);
    expect(aparencia(T.Fogueira, true, 0.5)).toBe(Urbano.Coreto);
    expect(aparencia(T.Celeiro, true, 0.5)).toBe(Urbano.Armazem);
    const desenhos = DESENHOS as Record<number, { geo: () => { dispose(): void } } | undefined>;
    for (let t = 0; t < 70; t++)
      for (const n of [0, 0.4, 0.99]) {
        const a = aparencia(t, true, n);
        if (a !== t) expect(desenhos[a], `${t} → ${a}`).toBeDefined();
      }
    for (const id of Object.values(Urbano)) desenhos[id]!.geo().dispose();
  });
});

describe('uma aldeia vira cidade', () => {
  let s: Simulacao;
  let g = 0;
  beforeAll(() => {
    s = new Simulacao(
      {
        nome: 'T',
        semente: '7',
        tipoTerreno: 'terra',
        abundancia: 0.5,
        populacao: 150,
        lugar: { lat: 46, lon: 2 },
      },
      carregarTerra(),
    );
    g = [...s.grupos].sort((a, b) => s.tamanho(b.id) - s.tamanho(a.id))[0].id;
    const grupo = s.grupos[g];
    const c = s.construcoes;
    grupo.aldeia = true;
    grupo.fora = 400;
    s.erguer(T.Totem, grupo.x + 6, grupo.z, g, 0);
    s.erguer(T.Cabana, grupo.x + 14, grupo.z + 5, g, 0);
    for (const i of s.membros[g])
      for (let k = 0; k < N_CONHECIMENTOS; k++)
        if ([K.Rua, K.Casa, K.Terraplenagem, K.Tijolo].includes(k)) s.pessoas.aprender(i, k);
    for (let n = 0; n < 6; n++) {
      avancarCidade(s, g, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 10 });
      const l = acharLote(s, g, T.Casa, 3);
      if (l) c.criar(T.Casa, l.x, l.z, g, 0, l.rot);
    }
  });

  it('abre a praça e as ruas em volta, e deixa o totem para trás', () => {
    const t = tracadoDe(s, g)!;
    expect(t).not.toBeNull();
    expect(t.quadras.length).toBeGreaterThan(1);
    expect(t.fila.length).toBe(0);
    for (const q of t.quadras) for (const r of ruasEmVolta(...deCodigo(q))) expect(t.ruas).toContain(r);
    const c = s.construcoes;
    for (let k = 0; k < c.usados; k++)
      if (c.ativo[k] && c.grupo[k] === g) expect(c.tipo[k]).not.toBe(T.Totem);
  });

  it('nada fica em cima de nada, e tudo está no lote', () => {
    const c = s.construcoes;
    const t = tracadoDe(s, g)!;
    const l: number[] = [];
    for (let k = 0; k < c.usados; k++)
      if (c.ativo[k] && !ehVolta(c.oQueE(k)) && cidadeEm(s, c.x[k], c.z[k]) === g) l.push(k);
    expect(l.length).toBeGreaterThan(4);
    for (const a of l) {
      expect(noLugar(s, t, a)).toBe(true);
      for (const b of l)
        if (a < b)
          expect(dist(c.x[a], c.z[a], c.x[b], c.z[b])).toBeGreaterThan((c.raioDe(a) + c.raioDe(b)) * 0.9);
    }
  });

  it('o chão da cidade é um plano só', () => {
    const t = tracadoDe(s, g)!;
    const { terra } = s.globo!;
    for (const q of t.quadras) {
      const [i, j] = deCodigo(q);
      const [a, b] = [-0.4, 0.4].map((d) => terra.altura(...daMalha(t.malha, (i + d) * QU, j * QV)));
      expect(Math.abs(a - b) / (QU * 0.8)).toBeLessThan(0.12);
    }
  });

  it('quem atravessa a cidade vai pela calçada até o outro quarteirão', () => {
    const t = tracadoDe(s, g)!;
    const p = s.pessoas;
    const i = s.membros[g][0];
    const de = deCodigo(t.quadras[0]);
    const para = deCodigo(t.quadras[t.quadras.length - 1]);
    [p.x[i], p.z[i]] = daMalha(t.malha, de[0] * QU + 5, de[1] * QV + 3);
    const fim = daMalha(t.malha, para[0] * QU + 4, para[1] * QV + 2);
    for (let n = 0; n < 80; n++) {
      const q = pelaRua(s, i, ...fim);
      if (!q) break;
      [p.x[i], p.z[i]] = q;
      expect(n).toBeLessThan(40);
    }
    const [i2, j2] = quarteiraoDe(...naMalha(t.malha, p.x[i], p.z[i]));
    expect(Math.abs(i2 - para[0]) + Math.abs(j2 - para[1])).toBeLessThanOrEqual(1);
  });
});
