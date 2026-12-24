import { describe, expect, it } from 'vitest';
import { astros, DIAS_POR_LUA, horaSolar, nomeDaFase, type Direcao } from '../src/shared/astros';
import { HORA_INICIAL, SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../src/shared/calendario';

/** Altura (seno) de um astro sobre o horizonte de um lugar. */
function altura(d: Direcao, giro: number, lat: number, lon: number): number {
  const la = (lat * Math.PI) / 180;
  const ra = (lon * Math.PI) / 180 + giro;
  return d[0] * Math.cos(la) * Math.sin(ra) + d[1] * Math.sin(la) + d[2] * Math.cos(la) * Math.cos(ra);
}
const as = (hora: number, dia = 0) => (dia + (hora - HORA_INICIAL) / 24) * SEGUNDOS_POR_DIA;
const solEm = (t: number, lat: number, lon: number) => {
  const a = astros(t);
  return altura(a.sol, a.giro, lat, lon);
};

describe('Sol, Lua e estrelas', () => {
  it('o Sol está a pino ao meio-dia e some à noite, na hora certa de cada lugar', () => {
    expect(solEm(as(12), 0, 0)).toBeGreaterThan(0.99);
    expect(solEm(as(24), 0, 0)).toBeLessThan(-0.99);
    expect(solEm(as(12), 0, 180)).toBeLessThan(-0.99);
    // Meio-dia em Londres: manhã em Nova York, tarde em Tóquio.
    expect(horaSolar(as(12), -75)).toBeCloseTo(7, 6);
    expect(horaSolar(as(12), 135)).toBeCloseTo(21, 6);
    // Nasce no leste: às 9h, está mais alto para quem está a leste.
    expect(solEm(as(9), 0, 20)).toBeGreaterThan(solEm(as(9), 0, 0));
  });

  it('as estações são trocadas entre o norte e o sul', () => {
    const verao = as(12, 10);
    expect(solEm(verao, 50, 0)).toBeGreaterThan(0.85);
    expect(solEm(verao, -50, 0)).toBeLessThan(0.35);
    // Sol da meia-noite no Ártico em junho, noite o dia todo em dezembro.
    expect(solEm(as(24, 10), 75, 0)).toBeGreaterThan(0);
    expect(solEm(as(12, 30), 75, 0)).toBeLessThan(0);
  });

  it('as fases da Lua batem com o lugar dela', () => {
    for (let k = 0; k < 40; k++) {
      const a = astros(k * 0.7 * SEGUNDOS_POR_DIA);
      const cos = a.sol[0] * a.lua[0] + a.sol[1] * a.lua[1] + a.sol[2] * a.lua[2];
      expect(cos).toBeCloseTo(Math.cos(a.fase * 2 * Math.PI), 1);
      expect(Math.hypot(...a.lua)).toBeCloseTo(1, 9);
    }
    // Cheia, ela nasce quando o Sol se põe.
    const cheia = astros(0);
    expect(nomeDaFase(cheia.fase)).toBe('Lua cheia');
    expect(nomeDaFase(astros((DIAS_POR_LUA / 2) * SEGUNDOS_POR_DIA).fase)).toBe('Lua nova');
  });

  it('um ano depois o Sol volta ao mesmo lugar', () => {
    const a = astros(1000).sol;
    const b = astros(1000 + SEGUNDOS_POR_ANO).sol;
    a.forEach((v, k) => expect(v).toBeCloseTo(b[k], 9));
  });
});
