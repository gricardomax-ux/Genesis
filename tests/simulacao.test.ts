import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { GeradorNomes } from '../src/sim/pessoas/nomes';
import { Rng } from '../src/shared/rng';
import { Bioma, type ConfigMundo } from '../src/shared/tipos';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { TICK_DT } from '../src/sim/constantes';

const config = (populacao = 120, semente = 'sim'): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao,
});

const TICKS_POR_DIA = Math.round(SEGUNDOS_POR_DIA / TICK_DT);

describe('Gerador de nomes', () => {
  it('gera centenas de nomes sem repetir', () => {
    const g = new GeradorNomes(new Rng('nomes'));
    const nomes = Array.from({ length: 800 }, (_, i) => g.gerar(i % 2 === 0));
    expect(new Set(nomes).size).toBe(800);
    for (const n of nomes) expect(n.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Simulação', () => {
  it('cria a população pedida, em bandos, em terra firme', () => {
    const s = new Simulacao(config(150));
    expect(s.pessoas.vivos).toBe(150);
    expect(s.grupos.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < s.pessoas.usados; i++) {
      expect(s.nav.passavel(s.pessoas.x[i], s.pessoas.z[i])).toBe(true);
    }
  });

  it('é determinística: mesma semente, mesmas posições depois de muitos ticks', () => {
    const a = new Simulacao(config(80, 'det'));
    const b = new Simulacao(config(80, 'det'));
    for (let t = 0; t < 3000; t++) {
      a.passo();
      b.passo();
    }
    expect(a.quadro()).toEqual(b.quadro());
  });

  it('as pessoas sobrevivem a vários dias sozinhas e ninguém entra no mar', () => {
    const s = new Simulacao(config(120, 'vida'));
    for (let t = 0; t < TICKS_POR_DIA * 6; t++) s.passo();
    expect(s.pessoas.vivos).toBeGreaterThan(110);
    for (let i = 0; i < s.pessoas.usados; i++) {
      if (!s.pessoas.vivo[i]) continue;
      expect(s.nav.bioma(s.pessoas.x[i], s.pessoas.z[i])).not.toBe(Bioma.Mar);
    }
    // Ninguém deve estar em estado crítico generalizado.
    let somaComida = 0;
    let somaAgua = 0;
    for (let i = 0; i < s.pessoas.usados; i++) {
      if (!s.pessoas.vivo[i]) continue;
      somaComida += s.pessoas.comida[i];
      somaAgua += s.pessoas.agua[i];
    }
    expect(somaComida / s.pessoas.vivos).toBeGreaterThan(30);
    expect(somaAgua / s.pessoas.vivos).toBeGreaterThan(30);
  });

  it('à noite a maioria dorme', () => {
    const s = new Simulacao(config(100, 'noite'));
    // Avança até ~1h da manhã do dia 2 (o mundo começa às 7h).
    const ticksAte = Math.round(((18 / 24) * SEGUNDOS_POR_DIA) / TICK_DT);
    for (let t = 0; t < ticksAte; t++) s.passo();
    expect(s.ehNoite).toBe(true);
    const det = Array.from({ length: s.pessoas.usados }, (_, i) => s.detalhes(s.pessoas.uid[i]));
    const dormindo = det.filter((d) => d && d.acao.startsWith('Dormindo')).length;
    expect(dormindo / det.length).toBeGreaterThan(0.6);
  });

  it('detalhes de uma pessoa trazem nome, necessidades e pensamento', () => {
    const s = new Simulacao(config(50));
    for (let t = 0; t < 100; t++) s.passo();
    const d = s.detalhes(s.pessoas.uid[0])!;
    expect(d.nome.length).toBeGreaterThan(2);
    expect(d.pensamento.length).toBeGreaterThan(3);
    expect(d.necessidades[3]).toBeGreaterThan(0);
    expect(d.tracos.length).toBe(32);
  });
});
