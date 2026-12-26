import { beforeAll, describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { buscarPessoas } from '../src/sim/busca-pessoas';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';
import { K } from '../src/sim/cultura/conhecimentos';

describe('procurar pessoas', () => {
  let s: Simulacao;
  const idx = (uid: number) => s.pessoas.indiceDoUid(uid);
  const achar = (t: string) => {
    const r = buscarPessoas(s, t, 1000);
    return { ...r, is: r.lista.map((x) => idx(x.uid)) };
  };
  beforeAll(() => {
    s = new Simulacao({ nome: 'T', semente: 'busca', tipoTerreno: 'ilha', abundancia: 0.5, populacao: 200 });
    const p = s.pessoas;
    p.nomes[0] = 'Zubarê';
    p.nomes[1] = 'Zubarela';
    // Só ela fica no máximo.
    for (let i = 0; i < p.usados; i++) p.tracos[i * N_TRACOS + T.Coragem] *= 0.98;
    p.idade[0] = 33.7;
    p.sexo[0] = 0;
    p.tracos[0 * N_TRACOS + T.Coragem] = 1;
    p.aprender(0, K.Pesca);
    s.crencas.criar('Devemos temer a lagoa funda');
    p.definirCrenca(5, s.crencas.lista.length - 1, 0.8);
  });

  it('por nome: sem acento, pedaço e uma letra errada', () => {
    expect(achar('zubare').is).toEqual([0, 1]);
    expect(achar('ZUBARÊ').lista[0].nome).toBe('Zubarê');
    expect(achar('barel').is).toEqual([1]);
    expect(achar('zubaro').is).toEqual([0]);
    expect(achar('xqzw').total).toBe(0);
  });

  it('por atributos, juntando vários', () => {
    const r = achar('mulheres corajosas');
    expect(r.filtros).toEqual(['mulher', 'coragem alta']);
    expect(r.is[0]).toBe(0);
    expect(r.lista[0].detalhes).toEqual(['Coragem 100%']);
    for (const i of r.is) expect(s.pessoas.sexo[i]).toBe(0);
    expect(achar('mulher corajosa que sabe pescar, zubarê').is).toEqual([0]);
    expect(achar('homem que sabe pescar').is).not.toContain(0);
    for (const i of achar('covarde').is) expect(s.pessoas.traco(i, T.Coragem)).toBeLessThanOrEqual(0.38);
  });

  it('por idade, liderança, povo e crença', () => {
    expect(achar('33 anos').is).toContain(0);
    for (const i of achar('mais de 40 anos').is) expect(s.pessoas.idade[i]).toBeGreaterThan(40);
    for (const i of achar('entre 20 e 30 anos').is) expect(Math.floor(s.pessoas.idade[i])).toBeLessThan(31);
    const velhos = achar('mais velhos').is.map((i) => s.pessoas.idade[i]);
    expect(velhos).toEqual([...velhos].sort((a, b) => b - a));
    const g = s.grupos.find((x) => x.ativo)!;
    expect(achar(g.nome).total).toBeGreaterThanOrEqual(s.membros[g.id].length);
    expect(achar('lagoa').is).toEqual([5]);
    expect(achar('lagoa').lista[0].detalhes[0]).toMatch(/lagoa/);
  });

  it('completa enquanto digita e mostra todos sem texto', () => {
    expect(achar('intelig').filtros).toEqual(['inteligência alta']);
    expect(achar('generoso').filtros).toEqual(['egoísmo baixo']);
    expect(achar('extrovertida').filtros).toEqual(['extroversão alta']);
    expect(achar('  ').total).toBe(s.pessoas.vivos);
    expect(buscarPessoas(s, '', 60).lista).toHaveLength(60);
  });
});
