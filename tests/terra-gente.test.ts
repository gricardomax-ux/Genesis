import { beforeAll, describe, expect, it } from 'vitest';
import { fotografar, restaurar } from '../src/sim/salvar';
import { dist, dx, usarGeometria } from '../src/sim/mundo/geo';
import { acharBerco, CampoTerra, ChaoTerra, RAIO_TERRA } from '../src/sim/mundo/terra-chao';
import { estacaoNoLugar, horaEm, noiteEm } from '../src/sim/mundo/terra-lugar';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { Simulacao } from '../src/sim/simulacao';
import { LARGURA, paraGlobo, paraMapa, type Terra } from '../src/terra/dados';
import type { ConfigMundo } from '../src/shared/tipos';
import { carregarTerra } from './carregar-terra';

const config = (lat: number, lon: number): ConfigMundo => ({
  nome: 'T',
  semente: '7',
  tipoTerreno: 'terra',
  abundancia: 0.5,
  populacao: 150,
  lugar: { lat, lon },
});

describe('gente na Terra', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
  });

  it('mede distâncias no globo', () => {
    usarGeometria(RAIO_TERRA);
    const a = paraMapa(60, 100);
    const b = paraMapa(60, 101);
    expect(dist(a.x, a.z, b.x, b.z)).toBeCloseTo(LARGURA / 360 / 2, 0);
    // A emenda do mapa não separa ninguém.
    expect(dx(LARGURA / 2 - 10, 0, -LARGURA / 2 + 10, 0)).toBeCloseTo(20, 3);
  });

  it('leva o berço para um lugar habitável', () => {
    usarGeometria(RAIO_TERRA);
    const chao = new ChaoTerra(terra);
    for (const [lat, lon, graus] of [
      [5.4, 36.2, 1],
      [46, 2, 2],
      [23, 10, 15],
      [-25, 134, 8],
    ]) {
      const p = paraMapa(lat, lon);
      const [x, z] = acharBerco(chao, p.x, p.z);
      const g = paraGlobo(x, z);
      expect(Math.hypot(g.lat - lat, g.lon - lon)).toBeLessThan(graus);
      expect(chao.passavel(x, z)).toBe(true);
      expect(chao.agua.distanciaEm(x, z)).toBeLessThan(90);
    }
  });

  it('acha o caminho de longe contornando o mar', () => {
    usarGeometria(RAIO_TERRA);
    const chao = new ChaoTerra(terra);
    const p = paraMapa(41.9, 12.7);
    const roma = acharBerco(chao, p.x, p.z);
    const campo = new CampoTerra(chao, ...roma);
    const veneza = paraMapa(45.6, 11.6);
    let [x, z] = [veneza.x, veneza.z];
    for (let k = 0; k < 400 && campo.distanciaEm(x, z) > 5; k++) {
      const q = campo.proximoPonto(x, z);
      expect(q).not.toBeNull();
      [x, z] = q!;
      expect(chao.passavel(x, z)).toBe(true);
    }
    expect(dist(x, z, ...roma)).toBeLessThan(10);
    // Da Sardenha não se chega a pé.
    const s = paraMapa(40, 9);
    expect(campo.distanciaEm(s.x, s.z)).toBe(Infinity);
  });

  it('tem hora, noite e estação de cada lugar', () => {
    expect(horaEm(12, paraMapa(0, 0).x)).toBeCloseTo(12, 5);
    expect(horaEm(12, paraMapa(0, 90).x)).toBeCloseTo(18, 5);
    expect(estacaoNoLugar('Inverno', 15, paraMapa(-35, 0).z)).toBe('Verão');
    expect(estacaoNoLugar('Inverno', 1, 0)).toBe('Outono');
    // No solstício de verão do norte, às 20 h ainda é dia na Escandinávia e já é noite no Cabo.
    const sol = Math.sin((23.4 * Math.PI) / 180);
    expect(noiteEm(sol, 20, paraMapa(62, 0).z)).toBe(false);
    expect(noiteEm(sol, 20, paraMapa(-34, 0).z)).toBe(true);
  });

  it('vive na Etiópia sem ninguém no mar, e continua igual depois de salvar', () => {
    const c = config(5.4, 36.2);
    const s = new Simulacao(c, terra);
    expect(s.grupos.length).toBeGreaterThan(10);
    for (let k = 0; k < 9000; k++) s.passo(10);
    expect(s.pessoas.vivos).toBeGreaterThan(90);
    const { pessoas: p, construcoes: o } = s;
    for (let i = 0; i < p.usados; i++)
      if (p.vivo[i]) expect(terra.costa(p.x[i], p.z[i])).toBeGreaterThan(-10);
    for (let k = 0; k < o.usados; k++)
      if (o.ativo[k] && [TipoConstrucao.Cabana, TipoConstrucao.Abrigo].includes(o.tipo[k]))
        expect(s.globo!.beira(o.x[k], o.z[k])).toBeGreaterThan(2);
    const r = restaurar(c, structuredClone(fotografar(s)), terra);
    for (let k = 0; k < 1500; k++) {
      s.passo(10);
      r.passo(10);
    }
    expect(r.pessoas.vivos).toBe(p.vivos);
    expect([...r.pessoas.x.slice(0, 80)]).toEqual([...p.x.slice(0, 80)]);
    expect(r.recursos.quantidade).toBe(s.recursos.quantidade);
    expect(r.cavernas.length).toBe(s.cavernas.length);
  }, 60000);
});
