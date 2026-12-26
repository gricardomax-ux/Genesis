import { beforeAll, describe, expect, it } from 'vitest';
import { codigo, daMalha, deCodigo, MU, MV, naMalha, QU, QV } from '../src/shared/tracado';
import { K } from '../src/sim/cultura/conhecimentos';
import { TipoConstrucao as T } from '../src/sim/mundo/construcoes';
import { aoLado, cortarNaCidade, saidas, type Via } from '../src/sim/mundo/estradas';
import { dist, dx } from '../src/sim/mundo/geo';
import { acertarEstradas, trechosDe } from '../src/sim/mundo/rede';
import { type Ponta, tracar } from '../src/sim/mundo/tracar';
import { avancarCidade, cidadeEm, tracadoDe } from '../src/sim/mundo/urbe';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import { carregarTerra } from './carregar-terra';

const medidas = (pts: number[]): number[] => {
  const ate = [0];
  for (let k = 2; k < pts.length; k += 2)
    ate.push(ate[ate.length - 1] + dist(pts[k - 2], pts[k - 1], pts[k], pts[k + 1]));
  return ate;
};

describe('a rede de estradas', () => {
  let s: Simulacao;
  let g = 0;
  const estradas: Via[] = [];

  /** Abre, já pronta, uma estrada da cidade até um lugar. */
  const abrir = (x: number, z: number): Via | null => {
    const fim: Ponta = { pts: [x, z], rumo: null, custo: 0 };
    const pts = tracar(s, saidas(s, g), [fim], false);
    if (!pts) return null;
    const outro = s.grupos.find((o) => o.id !== g)?.id ?? g;
    const v: Via = { a: g, b: outro, piso: 1, pts, ate: medidas(pts), feito: 1 };
    s.vias.push(v);
    acertarEstradas(s);
    return v;
  };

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
    grupo.aldeia = true;
    grupo.fora = 400;
    for (const i of s.membros[g]) for (const k of [K.Rua, K.Casa, K.Terraplenagem]) s.pessoas.aprender(i, k);
    for (let n = 0; n < 6; n++)
      avancarCidade(s, g, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 10 });
    for (let a = 0; a < 8; a++) {
      const r = a * (Math.PI / 4);
      const v = abrir(grupo.x + Math.sin(r) * 480, grupo.z + Math.cos(r) * 480);
      if (v) estradas.push(v);
    }
  });

  it('acha caminho para quase todo lado', () => {
    expect(tracadoDe(s, g)!.quadras.length).toBeGreaterThan(1);
    expect(estradas.length).toBeGreaterThanOrEqual(4);
  });

  it('começa numa esquina e sai no rumo da rua', () => {
    const t = tracadoDe(s, g)!;
    for (const { pts } of estradas) {
      const [u, v] = naMalha(t.malha, pts[0], pts[1]);
      // As esquinas ficam a meio quarteirão do centro de cada um.
      expect(Math.abs(u / QU - 0.5 - Math.round(u / QU - 0.5)) * QU).toBeLessThan(0.6);
      expect(Math.abs(v / QV - 0.5 - Math.round(v / QV - 0.5)) * QV).toBeLessThan(0.6);
      let k = 2;
      while (dist(pts[0], pts[1], pts[k], pts[k + 1]) < 7) k += 2;
      const [u2, v2] = naMalha(t.malha, pts[k], pts[k + 1]);
      const [du, dv] = [Math.abs(u2 - u), Math.abs(v2 - v)];
      expect(Math.min(du, dv) / Math.max(du, dv)).toBeLessThan(0.15);
    }
  });

  it('não atravessa quarteirão', () => {
    for (const { pts } of estradas)
      for (let k = 0; k < pts.length; k += 2) {
        const t = tracadoDe(s, g)!;
        const [u, v] = naMalha(t.malha, pts[k], pts[k + 1]);
        const [i, j] = [Math.round(u / QU), Math.round(v / QV)];
        const dentro = Math.abs(u - i * QU) < MU && Math.abs(v - j * QV) < MV;
        expect(dentro && t.quadras.includes(codigo(i, j))).toBe(false);
      }
  });

  it('não tem quina: de um ponto ao outro ela vira pouco', () => {
    for (const { pts } of estradas)
      for (let k = 2; k + 3 < pts.length; k += 2) {
        const z = pts[k + 1];
        const a = Math.atan2(dx(pts[k - 2], pts[k - 1], pts[k], z), z - pts[k - 1]);
        const b = Math.atan2(dx(pts[k], z, pts[k + 2], pts[k + 3]), pts[k + 3] - z);
        const vira = Math.abs(((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        expect(vira).toBeLessThan(0.75);
      }
  });

  it('o piso nunca é um degrau', () => {
    for (const v of estradas) {
      expect(v.h?.length).toBe(v.ate.length);
      for (let k = 1; k < v.ate.length; k++)
        if (v.ate[k] - v.ate[k - 1] > 2)
          expect(Math.abs(v.h![k] - v.h![k - 1]) / (v.ate[k] - v.ate[k - 1])).toBeLessThan(0.13);
    }
  });

  it('onde duas estradas vão juntas, só uma é desenhada', () => {
    const metros = (l: number[]) => medidas(l).at(-1)!;
    const vistos = trechosDe(s.vias).reduce((m, t) => m + metros(t.pts), 0);
    const total = s.vias.reduce((m, v) => m + v.ate.at(-1)!, 0);
    expect(vistos).toBeLessThanOrEqual(total + 1);
    const pernas = new Set<string>();
    for (const { pts } of trechosDe(s.vias))
      for (let k = 2; k < pts.length; k += 2) {
        const [a, b] = [pts.slice(k - 2, k).join(), pts.slice(k, k + 2).join()];
        const p = a < b ? a + b : b + a;
        expect(pernas.has(p)).toBe(false);
        pernas.add(p);
      }
  });

  it('nenhuma corre muito tempo colada a outra', () => {
    const juntas = estradas.map((v) => aoLado(s, v));
    expect(juntas.filter((m) => m > 0).length).toBeLessThanOrEqual(1);
    // E a conta enxerga uma que corre: a mesma estrada, 25 m para o lado.
    const v = estradas[0];
    const o: Via = { ...v, pts: v.pts.map((p) => p + 18) };
    s.vias.push(o);
    expect(aoLado(s, o)).toBeGreaterThan(100);
    s.vias.pop();
  });

  it('a cidade cresce por cima e a estrada recua para a esquina nova', () => {
    s.grupos[g].fora = 1500;
    for (let n = 0; n < 6; n++)
      avancarCidade(s, g, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 40 });
    cortarNaCidade(s, g);
    for (const { pts } of s.vias)
      for (let k = 2; k + 2 < pts.length; k += 2)
        if (dist(pts[k], pts[k + 1], pts[0], pts[1]) > 12)
          expect(cidadeEm(s, pts[k], pts[k + 1])).not.toBe(g);
  });

  it('o mundo salvo volta com as mesmas estradas e as mesmas alturas', () => {
    const cfg = {
      nome: 'T',
      semente: '7',
      tipoTerreno: 'terra' as const,
      abundancia: 0.5,
      populacao: 150,
      lugar: { lat: 46, lon: 2 },
    };
    acertarEstradas(s);
    // Uma que ainda não tem altura não faz o mundo todo ser riscado de novo.
    s.vias[0].h = undefined;
    const volta = restaurar(cfg, structuredClone(fotografar(s)), carregarTerra());
    expect(volta.vias.map((v) => v.pts)).toEqual(s.vias.map((v) => v.pts));
    volta.vias.forEach((v, n) =>
      v.h!.forEach((h, k) => expect(n && Math.abs(h - s.vias[n].h![k])).toBeLessThan(0.05)),
    );
  });
});

describe('a terra em volta da cidade', () => {
  it('não sobra morro no meio: todo quarteirão e a borda ficam no mesmo nível', () => {
    const s = new Simulacao(
      {
        nome: 'T',
        semente: '11',
        tipoTerreno: 'terra',
        abundancia: 0.5,
        populacao: 120,
        lugar: { lat: 45, lon: 3 },
      },
      carregarTerra(),
    );
    const grupo = [...s.grupos].sort((a, b) => s.tamanho(b.id) - s.tamanho(a.id))[0];
    grupo.aldeia = true;
    grupo.fora = 1200;
    s.erguer(T.Cabana, grupo.x + 14, grupo.z + 5, grupo.id, 0);
    for (const i of s.membros[grupo.id])
      for (const k of [K.Rua, K.Casa, K.Terraplenagem]) s.pessoas.aprender(i, k);
    for (let n = 0; n < 8; n++)
      avancarCidade(s, grupo.id, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 60 });
    const t = tracadoDe(s, grupo.id)!;
    expect(t.quadras.length).toBeGreaterThan(3);
    const terra = s.globo!.terra;
    // Os quarteirões inteiros, com as ruas em volta: em lugar nenhum o chão sobe mais que uma ladeira leve.
    const PASSO = 6;
    // Só junto de um lago mais alto que a cidade a terra sobe mais, até a margem dele.
    const pertoDeLago = (x: number, z: number) =>
      [0, 45, 90, 135, 180].some((r) =>
        [0, 1, 2, 3, 4, 5, 6, 7].some((n) =>
          terra.temLago(x + Math.sin(n * 0.785) * r, z + Math.cos(n * 0.785) * r),
        ),
      );
    let longe = 0;
    for (const q of t.quadras) {
      const [i, j] = deCodigo(q);
      const em = (u: number, v: number) => terra.altura(...daMalha(t.malha, i * QU + u, j * QV + v));
      for (let u = -QU / 2; u < QU / 2; u += PASSO)
        for (let v = -QV / 2; v < QV / 2; v += PASSO) {
          const h = em(u, v);
          const sobe = Math.hypot(em(u + PASSO, v) - h, em(u, v + PASSO) - h) / PASSO;
          const lago = pertoDeLago(...daMalha(t.malha, i * QU + u, j * QV + v));
          if (!lago) longe++;
          expect(sobe).toBeLessThan(lago ? 0.14 : 0.075);
        }
    }
    expect(longe).toBeGreaterThan(100);
  });
});

describe('cidades vizinhas', () => {
  it('quem risca as ruas perto de outra cidade não passa por cima dela', () => {
    const s = new Simulacao(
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
    const [a, b] = [...s.grupos].sort((x, y) => s.tamanho(y.id) - s.tamanho(x.id));
    const f = { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 30 };
    for (const g of [a, b]) {
      g.aldeia = true;
      g.fora = 700;
      for (const i of s.membros[g.id])
        for (const k of [K.Rua, K.Casa, K.Terraplenagem]) s.pessoas.aprender(i, k);
    }
    for (let n = 0; n < 6; n++) avancarCidade(s, a.id, f);
    const t = tracadoDe(s, a.id)!;
    // O outro povo mora na beira da cidade, quase dentro dela.
    [b.x, b.z] = daMalha(t.malha, t.praca[0] * QU + t.raio * 0.8, t.praca[1] * QV + t.raio * 0.5);
    for (let n = 0; n < 6; n++) avancarCidade(s, b.id, f);
    const u = tracadoDe(s, b.id);
    for (const q of u?.quadras ?? []) {
      const [i, j] = deCodigo(q);
      for (const [p, o] of [
        [0, 0],
        [0.4, 0.4],
        [-0.4, 0.4],
      ]) {
        const [x, z] = daMalha(u!.malha, (i + p) * QU, (j + o) * QV);
        const [c, d] = naMalha(t.malha, x, z);
        expect(t.quadras).not.toContain(codigo(Math.round(c / QU), Math.round(d / QV)));
      }
    }
  });
});
