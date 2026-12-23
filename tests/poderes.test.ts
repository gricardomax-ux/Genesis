import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { usarPoder } from '../src/sim/deus';
import { fotografar, restaurar } from '../src/sim/salvar';
import { deArquivo, paraArquivo } from '../src/shared/saves';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import type { ConfigMundo } from '../src/shared/tipos';

const config = (semente: string): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 200,
});

function rodarDias(s: Simulacao, dias: number): void {
  const n = Math.round((dias * SEGUNDOS_POR_DIA) / 0.5);
  for (let k = 0; k < n; k++) s.passo(5);
}

/** Uma pessoa viva com bastante gente em volta. */
function noMeio(s: Simulacao): number {
  const p = s.pessoas;
  let melhor = 0;
  let maior = -1;
  for (let i = 0; i < p.usados; i++) {
    let n = 0;
    for (let j = 0; j < p.usados; j++) if (Math.hypot(p.x[i] - p.x[j], p.z[i] - p.z[j]) < 30) n++;
    if (n > maior) {
      maior = n;
      melhor = i;
    }
  }
  return melhor;
}

describe('poderes de Deus', () => {
  it('o raio atinge quem está embaixo e o povo tira conclusões diferentes', () => {
    const s = new Simulacao(config('raio'));
    rodarDias(s, 0.3);
    const i = noMeio(s);
    const uid = s.pessoas.uid[i];
    const saude = s.pessoas.saude[i];
    usarPoder(s, 'raio', s.pessoas.x[i], s.pessoas.z[i]);
    const k = s.pessoas.indiceDoUid(uid);
    expect(k < 0 || s.pessoas.saude[k] < saude).toBe(true);
    expect(s.efeitos.some((e) => e.tipo === 'raio')).toBe(true);
    const r = s.leituras[0];
    expect(r.viram).toBeGreaterThan(5);
    expect(r.leituras.length).toBeGreaterThan(1);
    expect(r.leituras.reduce((a, l) => a + l.n, 0)).toBe(r.viram);
    // As conclusões viram ideias vivas, com gente que acredita.
    const id = s.crencas.lista.find((c) => c.texto === r.leituras[0].texto)!.id;
    expect(s.ideias.get(id)!.crentes.size).toBeGreaterThan(0);
  });

  it('a cura salva da praga; sem ela, a praga se espalha e mata', () => {
    const doentes = (s: Simulacao) => s.pessoas.doente.reduce((a, d) => a + (d > 0 ? 1 : 0), 0);
    const s = new Simulacao(config('praga'));
    rodarDias(s, 0.3);
    const i = noMeio(s);
    const [x, z] = [s.pessoas.x[i], s.pessoas.z[i]];
    usarPoder(s, 'praga', x, z);
    const inicio = doentes(s);
    expect(inicio).toBeGreaterThan(0);
    const outro = restaurar(config('praga'), fotografar(s));
    usarPoder(outro, 'cura', x, z);
    expect(doentes(outro)).toBe(0);
    let pegaram = 0;
    for (let d = 0; d < 12; d++) {
      rodarDias(s, 0.5);
      pegaram = s.pessoas.imuneAte.reduce((a, t) => a + (t > 0 ? 1 : 0), 0);
    }
    expect(pegaram).toBeGreaterThan(inicio);
    // Machuca, mas não acaba com o mundo.
    expect(s.pessoas.vivos).toBeGreaterThan(100);
  });

  it('a seca faz faltar fruta e a chuva traz de volta', () => {
    const frutas = (s: Simulacao) => s.recursos.frutos.reduce((a, b) => a + b, 0);
    const seco = new Simulacao(config('seca'));
    const normal = new Simulacao(config('seca'));
    for (const s of [seco, normal]) s.recursos.frutos.fill(0);
    usarPoder(seco, 'seca');
    rodarDias(seco, 2);
    rodarDias(normal, 2);
    expect(frutas(seco)).toBeLessThan(frutas(normal) * 0.5);
    // O povo repara na seca depois de um tempo.
    expect(seco.leituras.some((l) => l.fenomeno === 'a seca')).toBe(true);
    usarPoder(seco, 'chuva');
    expect(seco.leituras.some((l) => l.fenomeno === 'a chuva')).toBe(true);
    expect(seco.clima.chovendo).toBe(true);
  });

  it('repetir o mesmo milagre impressiona menos', () => {
    const forca = (vezes: number) => {
      const s = new Simulacao(config('costume'));
      for (let k = 0; k < vezes; k++) usarPoder(s, 'sinal', 0, 0);
      return s.costume.get('sinal')!.n;
    };
    expect(forca(4)).toBeGreaterThan(3);
  });

  it('o tempo e as crenças novas sobrevivem ao salvar', () => {
    const s = new Simulacao(config('salvar-poder'));
    usarPoder(s, 'tempestade');
    usarPoder(s, 'sinal', 0, 0);
    rodarDias(s, 0.1);
    const resumo = {
      id: 'a',
      config: config('salvar-poder'),
      tempo: s.tempo,
      populacao: s.pessoas.vivos,
      criadoEm: 1,
      salvoEm: 1,
    };
    const lido = deArquivo(paraArquivo({ resumo, foto: fotografar(s), marcados: [] }));
    const b = restaurar(lido.resumo.config, lido.foto);
    expect(b.clima.tipo).toBe('tempestade');
    rodarDias(s, 3);
    rodarDias(b, 3);
    expect([...b.pessoas.x.slice(0, 50)]).toEqual([...s.pessoas.x.slice(0, 50)]);
    expect(b.ideias.size).toBe(s.ideias.size);
  });
});
