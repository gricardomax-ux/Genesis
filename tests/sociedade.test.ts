import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import type { ConfigMundo } from '../src/shared/tipos';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { ACOES } from '../src/sim/ia/acoes';
import { MAX_CRENCAS, N_ACOES } from '../src/sim/pessoas/pessoas';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';

const config = (populacao: number, semente: string, extra: Partial<ConfigMundo> = {}): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao,
  ...extra,
});

/** Avança `dias` dias no modo rápido (como o "+1 ano"). */
function avancar(s: Simulacao, dias: number): void {
  const ticks = Math.round((dias * SEGUNDOS_POR_DIA) / 1);
  for (let t = 0; t < ticks; t++) s.passo(10);
}

describe('Ações', () => {
  it('todas as 40 ações estão registradas com nome', () => {
    expect(ACOES.length).toBe(N_ACOES);
    for (const a of ACOES) {
      expect(a.nome[0].length).toBeGreaterThan(3);
      expect(a.nome[1].length).toBeGreaterThan(3);
    }
  });
});

describe('População inicial', () => {
  const s = new Simulacao(config(200, 'pop'));
  const p = s.pessoas;

  it('cada pessoa tem traços variados, incluindo traços ruins', () => {
    let somaEgo = 0;
    let maxCruel = 0;
    let minCruel = 1;
    for (let i = 0; i < p.usados; i++) {
      for (let t = 0; t < N_TRACOS; t++) {
        expect(p.traco(i, t)).toBeGreaterThanOrEqual(0);
        expect(p.traco(i, t)).toBeLessThanOrEqual(1);
      }
      somaEgo += p.traco(i, T.Egoismo);
      maxCruel = Math.max(maxCruel, p.traco(i, T.Crueldade));
      minCruel = Math.min(minCruel, p.traco(i, T.Crueldade));
    }
    expect(somaEgo / p.usados).toBeGreaterThan(0.2);
    expect(maxCruel - minCruel).toBeGreaterThan(0.3);
  });

  it('há famílias, casais e crenças', () => {
    let casais = 0;
    let comMae = 0;
    let comCrenca = 0;
    for (let i = 0; i < p.usados; i++) {
      if (p.parceiro[i]) casais++;
      if (p.mae[i]) comMae++;
      if (p.crencaId[i * MAX_CRENCAS] >= 0) comCrenca++;
    }
    expect(casais).toBeGreaterThan(20);
    expect(comMae).toBeGreaterThan(20);
    expect(comCrenca).toBeGreaterThan(150);
    // No começo ninguém lidera: são só famílias. A liderança nasce depois, de alguém.
    expect(s.grupos.length).toBeGreaterThan(20);
  });

  it('maldade alta gera pessoas mais egoístas e cruéis', () => {
    const boa = new Simulacao(config(150, 'm', { maldade: 0.1 }));
    const ma = new Simulacao(config(150, 'm', { maldade: 0.9 }));
    const media = (sim: Simulacao, t: number) => {
      let soma = 0;
      for (let i = 0; i < sim.pessoas.usados; i++) soma += sim.pessoas.traco(i, t);
      return soma / sim.pessoas.usados;
    };
    expect(media(ma, T.Egoismo)).toBeGreaterThan(media(boa, T.Egoismo) + 0.15);
    expect(media(ma, T.Empatia)).toBeLessThan(media(boa, T.Empatia));
  });
});

describe('Vida em sociedade', () => {
  it('morte deixa corpo e luto em quem amava', () => {
    const s = new Simulacao(config(80, 'luto'));
    const p = s.pessoas;
    let mae = -1;
    for (let i = 0; i < p.usados && mae < 0; i++) if (p.filhos[i].length) mae = i;
    expect(mae).toBeGreaterThanOrEqual(0);
    const filho = p.indiceDoUid(p.filhos[mae][0]);
    s.morrer(mae, 'de teste');
    expect(p.vivo[mae]).toBe(0);
    expect(s.construcoes.contar(TipoConstrucao.Corpo, p.x[mae], p.z[mae], 1)).toBe(1);
    expect(p.tristeza[filho]).toBeGreaterThan(0.3);
    expect(p.memorias[filho].some((m) => m.tipo === 'morte')).toBe(true);
  });

  it('em um ano nascem pessoas, há conflitos, casais e a sociedade não colapsa', () => {
    const s = new Simulacao(config(150, 'ano'));
    avancar(s, 40);
    const c = s.diario.contagem;
    expect(c.nascimento).toBeGreaterThan(5);
    expect(c.casal).toBeGreaterThan(2);
    expect(c.violencia + c.roubo).toBeGreaterThan(0);
    expect(s.pessoas.vivos).toBeGreaterThan(110);
    expect(s.gruposAtivos()).toBeGreaterThanOrEqual(2);
    // Construções surgiram (fogueiras, abrigos, pilhas...).
    expect(s.construcoes.quadro().length / 6).toBeGreaterThan(10);
  }, 60000);

  it('é determinística também no modo rápido', () => {
    const a = new Simulacao(config(60, 'det2'));
    const b = new Simulacao(config(60, 'det2'));
    avancar(a, 3);
    avancar(b, 3);
    expect(a.quadro()).toEqual(b.quadro());
    expect(a.diario.eventos.map((e) => e.texto)).toEqual(b.diario.eventos.map((e) => e.texto));
  });
});
