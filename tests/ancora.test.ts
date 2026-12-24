import { expect, it } from 'vitest';
import { Ancora } from '../src/terra/ancora';
import { LARGURA, paraMapa } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

it('troca pontos entre o mapa e a cena em volta da âncora', () => {
  const terra = carregarTerra();
  const a = new Ancora(terra);
  // Na Etiópia, perto do polo e em cima da emenda do mapa (30° O).
  for (const [lat, lon] of [
    [5.4, 36.2],
    [66, 100],
    [70, -30],
  ]) {
    const o = paraMapa(lat, lon);
    a.mudar(o.x, o.z);
    for (const [dx, dz] of [
      [0, 0],
      [300, -200],
      [-650, 700],
      [1500, 900],
    ]) {
      const [x, z] = [o.x + dx, o.z + dz];
      const p = a.naCena(x, z);
      const [mx, mz] = a.noMapa(p.x, p.y, p.z);
      expect(Math.abs((((mx - x) % LARGURA) + LARGURA * 1.5) % LARGURA) - LARGURA / 2).toBeCloseTo(0, 2);
      expect(mz).toBeCloseTo(z, 2);
      // O chão achado pela cena é o mesmo em que a pessoa está.
      expect(Math.abs(a.altura(p.x, p.z) - p.y)).toBeLessThan(0.7);
      expect(a.pisada(p.x, p.z)).toBeLessThanOrEqual(a.altura(p.x, p.z));
    }
  }
});

it('ao mudar de âncora, o que estava na cena continua no mesmo lugar da Terra', () => {
  const terra = carregarTerra();
  const a = new Ancora(terra);
  const o = paraMapa(5.4, 36.2);
  a.mudar(o.x, o.z);
  const antes = a.naCena(o.x + 100, o.z + 50);
  const m = a.mudar(o.x + 240, o.z - 30);
  const depois = a.naCena(o.x + 100, o.z + 50);
  expect(antes.applyMatrix4(m).distanceTo(depois)).toBeLessThan(0.01);
});
