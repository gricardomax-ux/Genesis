import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { plantarIdeia } from '../src/sim/cultura/ideias';
import { VERBOS } from '../src/ideias/verbos';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';

const cfg = (semente: string) => ({
  nome: 'T',
  semente,
  tipoTerreno: 'ilha' as const,
  abundancia: 0.5,
  populacao: 150,
});

describe('liderança que nasce de alguém', () => {
  it('começa sem líderes e alguém une famílias e vira líder', () => {
    const s = new Simulacao(cfg('lider'));
    expect(s.grupos.every((g) => !g.lider && !g.lideranca)).toBe(true);
    for (let k = 0; k < 600 * 30 && !s.grupos.some((g) => g.lider); k++) s.passo(10);
    const g = s.grupos.find((x) => x.lider && x.lideranca);
    expect(g).toBeDefined();
    expect(s.diario.eventos.some((e) => e.tipo === 'lider')).toBe(true);
  }, 60000);

  it('Deus pode mandar seguir alguém', () => {
    const s = new Simulacao(cfg('seguir'));
    const p = s.pessoas;
    const [a, b] = [s.membros[0][0], s.membros[1][0]];
    p.tracos[a * N_TRACOS + T.Sugestionabilidade] = 1;
    p.tracos[a * N_TRACOS + T.Teimosia] = 0;
    const verbo = VERBOS.findIndex((v) => v.texto === 'seguir');
    for (let k = 0; k < 30 && p.bando[a] !== p.bando[b]; k++)
      plantarIdeia(
        s,
        { tipo: 'gerada', verbo, alvo: -1, int: 6, mod: -1, alvoUid: p.uid[b], alvoNome: p.nomes[b] },
        { tipo: 'pessoa', uid: p.uid[a] },
      );
    expect(p.bando[a]).toBe(p.bando[b]);
    expect(s.grupos[p.bando[b]].lider).toBe(p.uid[b]);
  });
});
