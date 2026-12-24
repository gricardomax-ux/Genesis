import { beforeAll, describe, expect, it } from 'vitest';
import { ClimaTerra, neva } from '../src/sim/mundo/clima-terra';
import { usarGeometria } from '../src/sim/mundo/geo';
import { RAIO_TERRA } from '../src/sim/mundo/terra-chao';
import { usarPoder } from '../src/sim/deus';
import { Simulacao } from '../src/sim/simulacao';
import { dataDoTempo, SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { Rng } from '../src/shared/rng';
import { paraMapa, type Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

const DIA = SEGUNDOS_POR_DIA;

describe('tempo na Terra', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
    usarGeometria(RAIO_TERRA);
  });

  it('chove num lugar e não em outro, conforme o clima de cada um', () => {
    const rng = new Rng('tempo');
    const c = new ClimaTerra((x, z) => terra.clima(x, z), 0, 'Primavera', rng);
    const lugares = {
      amazonia: [-3, -62],
      saara: [23, 12],
      etiopia: [5.4, 36.2],
      franca: [46, 2],
      india: [20, 78],
      mediterraneo: [38, -5],
    } as Record<string, number[]>;
    const chuva: Record<string, number> = {};
    const seca: Record<string, number> = {};
    let diferentes = 0;
    let n = 0;
    for (let t = 0; t < 400 * DIA; t += DIA / 8) {
      if (t % DIA === 0) c.diario(t, dataDoTempo(t).estacao, rng);
      n++;
      const agora = new Set<string>();
      for (const [nome, [lat, lon]] of Object.entries(lugares)) {
        const p = paraMapa(lat, lon);
        const tipo = c.em(p.x, p.z, t);
        agora.add(tipo);
        if (tipo === 'chuva' || tipo === 'tempestade') chuva[nome] = (chuva[nome] ?? 0) + 1;
        if (tipo === 'seca') seca[nome] = (seca[nome] ?? 0) + 1;
      }
      if (agora.size > 1) diferentes++;
    }
    const pct = (o: Record<string, number>, k: string) => (100 * (o[k] ?? 0)) / n;
    expect(pct(chuva, 'amazonia')).toBeGreaterThan(pct(chuva, 'saara') * 5);
    expect(pct(chuva, 'etiopia')).toBeGreaterThan(2);
    expect(pct(seca, 'saara')).toBe(0);
    expect(diferentes / n).toBeGreaterThan(0.25);
  });

  it('Deus muda só a região, e a chuva acaba com a seca de lá', () => {
    const s = new Simulacao(
      {
        nome: 'T',
        semente: '7',
        tipoTerreno: 'terra',
        abundancia: 0.5,
        populacao: 60,
        lugar: { lat: 5.4, lon: 36.2 },
      },
      terra,
    );
    const [x, z] = s.casa;
    const la = paraMapa(-15, -50);
    const longe = s.climaEm(la.x, la.z);
    usarPoder(s, 'seca', x, z);
    expect(s.climaEm(x, z)).toBe('seca');
    expect(s.climaEm(la.x, la.z)).toBe(longe);
    usarPoder(s, 'chuva', x, z);
    expect(s.climaEm(x, z)).toBe('chuva');
    expect(s.ceus!.nuvens(s.tempo + 60).length).toBeGreaterThan(4);
    usarPoder(s, 'limpar', x, z);
    expect(s.climaEm(x, z)).toBe('limpo');
  });

  it('neva onde é frio', () => {
    expect(neva(27, 'Inverno')).toBe(true);
    expect(neva(27, 'Verão')).toBe(false);
    expect(neva(3, 'Inverno')).toBe(false);
    expect(neva(30, 'Verão')).toBe(true);
  });
});
