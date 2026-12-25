import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { N_TRACOS } from '../src/sim/pessoas/tracos';
import { coresDaCamada } from '../src/sim/social/camadas';

const mundo = (semente: string) =>
  new Simulacao({ nome: 'T', semente, tipoTerreno: 'ilha', abundancia: 0.5, populacao: 150 });

describe('observar e mexer (marco 6)', () => {
  it('editar a mente muda traços e crenças, dentro dos limites', () => {
    const s = mundo('mente');
    const p = s.pessoas;
    const uid = p.uid[0];
    expect(s.editarMente(uid, [[0, 1.7]], [[3, -0.8]])).toBe(true);
    expect(p.tracos[0 * N_TRACOS]).toBe(1);
    expect(p.crenca(0, 3)).toBeCloseTo(-0.8);
    expect(s.editarMente(999999, [[0, 0.5]])).toBe(false);
  });

  it('estatísticas tiram uma amostra por dia e contam nascimentos e mortes', () => {
    const s = mundo('stats');
    for (let k = 0; k < 600 * 12; k++) s.passo(10);
    const v = s.stats.vista(s);
    expect(v.dias.length).toBeGreaterThanOrEqual(11);
    expect(v.populacao.length).toBe(v.dias.length);
    // Alguém pode nascer ou morrer no mesmo instante da última amostra.
    expect(Math.abs(v.populacao[v.populacao.length - 1] - s.pessoas.vivos)).toBeLessThanOrEqual(2);
    expect(v.totalMortes).toBe(s.mortes);
    expect(v.grupos.length).toBeGreaterThan(0);
    for (const c of v.crencas) expect(c.serie.length).toBe(v.dias.length);
  });

  it('o diário filtra por tipo e por nome, do mais novo para o mais antigo', () => {
    const s = mundo('diario');
    for (let k = 0; k < 600 * 10; k++) s.passo(10);
    const tudo = s.diarioFiltrado([], '', false, 5000);
    expect(tudo.total).toBeGreaterThan(0);
    for (let k = 1; k < tudo.eventos.length; k++)
      expect(tudo.eventos[k].tempo).toBeLessThanOrEqual(tudo.eventos[k - 1].tempo);
    const tipo = tudo.eventos[0].tipo;
    const so = s.diarioFiltrado([tipo], '', false, 5000);
    expect(so.eventos.every((e) => e.tipo === tipo)).toBe(true);
    expect(so.total).toBe(tudo.contagem[tipo]);
    // Quem morreu já não está na lista: procura o nome de alguém vivo.
    const vivo = tudo.eventos.flatMap((e) => e.uids).find((u) => s.pessoas.indiceDoUid(u) >= 0);
    const nome = s.pessoas.nomes[s.pessoas.indiceDoUid(vivo ?? s.pessoas.uid[0])];
    const busca = s.diarioFiltrado([], nome.toUpperCase(), false, 5000);
    expect(busca.eventos.every((e) => e.texto.toLowerCase().includes(nome.toLowerCase()))).toBe(true);
    expect(s.diarioFiltrado([], '', true, 50).total).toBe(0); // ninguém marcado
  });

  it('camadas dão uma cor a cada pessoa viva e uma legenda', () => {
    const s = mundo('camadas');
    for (let k = 0; k < 600 * 3; k++) s.passo(10);
    const p = s.pessoas;
    for (const modo of ['grupo', 'humor', 'crenca', 'forca'] as const) {
      const { cores, legenda } = coresDaCamada(s, modo, 0);
      expect(cores.length).toBe(p.usados);
      expect(legenda.length).toBeGreaterThan(1);
      for (let i = 0; i < p.usados; i++) if (p.vivo[i]) expect(cores[i]).toBeGreaterThan(0);
    }
    expect(coresDaCamada(s, 'nenhuma').cores.every((c) => c === 0)).toBe(true);
  });
});
