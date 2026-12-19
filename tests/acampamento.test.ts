import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { Acao, Fase, Visual } from '../src/sim/pessoas/pessoas';

describe('vida no acampamento', () => {
  it('de noite dormem dentro dos abrigos (sem passar da lotação) e no fim do dia sentam no fogo', () => {
    const s = new Simulacao({
      nome: 'T',
      semente: 'acampa',
      tipoTerreno: 'ilha',
      abundancia: 0.5,
      populacao: 200,
    });
    const p = s.pessoas;
    for (let k = 0; k < 600 * 15; k++) s.passo(10);
    // Fim de tarde: tem gente sentada em volta do fogo.
    while (s.hora < 20) s.passo(10);
    let sentados = 0;
    for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.visual[i] === Visual.Sentado) sentados++;
    expect(sentados).toBeGreaterThan(10);
    // Madrugada: a maioria dorme numa vaga de abrigo, e nenhuma vaga tem duas pessoas.
    while (s.hora < 2 || s.hora > 3) s.passo(10);
    let dormindo = 0;
    let naCama = 0;
    const vagas = new Set<number>();
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i] || p.acao[i] !== Acao.Dormir || p.fase[i] !== Fase.Fazendo) continue;
      dormindo++;
      if (s.cama[i] < 0) continue;
      naCama++;
      expect(vagas.has(s.cama[i])).toBe(false);
      vagas.add(s.cama[i]);
    }
    expect(dormindo).toBeGreaterThan(100);
    expect(naCama / dormindo).toBeGreaterThan(0.6);
  }, 60000);
});
