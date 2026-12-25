import { describe, expect, it } from 'vitest';
import { VERBOS } from '../src/ideias/verbos';
import { ALVOS } from '../src/ideias/alvos';
import { MODIFICADORES, INTENSIDADES } from '../src/ideias/partes';
import { PRESETS } from '../src/ideias/presets';
import { lerEfeito } from '../src/ideias/nomes';
import { compativel, contarIdeias, ideiaAleatoria, resolver, textoIdeia } from '../src/ideias/gramatica';
import { BuscaIdeias } from '../src/ideias/busca';

describe('gramática das ideias', () => {
  it('tem partes suficientes e todos os efeitos são válidos', () => {
    expect(INTENSIDADES.length).toBeGreaterThanOrEqual(6);
    expect(VERBOS.length).toBeGreaterThanOrEqual(150);
    expect(ALVOS.length).toBeGreaterThanOrEqual(500);
    expect(MODIFICADORES.length).toBeGreaterThanOrEqual(40);
    expect(PRESETS.length).toBeGreaterThanOrEqual(190);
    for (const v of VERBOS) expect(() => lerEfeito(v.efeito), v.texto).not.toThrow();
    for (const a of ALVOS) expect(() => lerEfeito(a.efeito), a.texto).not.toThrow();
    for (const m of MODIFICADORES) expect(() => lerEfeito(m.efeito), m.texto).not.toThrow();
    for (const p of PRESETS) expect(() => lerEfeito(p.efeito), p.texto).not.toThrow();
    // Todo verbo aceita pelo menos um alvo.
    for (const v of VERBOS)
      expect(
        ALVOS.some((a) => compativel(v, a)),
        v.texto,
      ).toBe(true);
  });

  it('conta centenas de milhares de ideias', () => {
    expect(contarIdeias(300, 5)).toBeGreaterThan(300_000);
  });

  it('compatibilidade: comer só o que é comestível', () => {
    const comer = VERBOS.find((v) => v.texto === 'comer')!;
    const fogo = ALVOS.find((a) => a.texto === 'o fogo')!;
    expect(compativel(comer, fogo)).toBe(false);
    expect(
      ALVOS.filter((a) => compativel(comer, a)).every(
        (a) => a.etiquetas.has('comestivel') || a.etiquetas.has('comida'),
      ),
    ).toBe(true);
  });

  it('frase e contração', () => {
    const v = VERBOS.findIndex((x) => x.texto === 'ter medo de');
    const a = ALVOS.findIndex((x) => x.texto === 'o fogo');
    expect(textoIdeia({ tipo: 'gerada', verbo: v, alvo: a, int: 3, mod: -1 })).toBe(
      'Tenham muito medo do fogo',
    );
    const r = resolver({ tipo: 'gerada', verbo: v, alvo: a, int: 5, mod: 0 });
    expect(r.chave).toBe('Devemos ter medo do fogo');
    expect(r.contagio).toBe(2);
  });

  it('frases naturais', () => {
    const v = (t: string) => VERBOS.findIndex((x) => x.texto === t);
    const a = (t: string) => ALVOS.findIndex((x) => x.texto === t);
    expect(textoIdeia({ tipo: 'gerada', verbo: v('amar'), alvo: a('Deus'), int: 6, mod: -1 })).toBe(
      'Amem a Deus acima de tudo',
    );
    expect(textoIdeia({ tipo: 'gerada', verbo: v('ter medo de'), alvo: a('o fogo'), int: 1, mod: -1 })).toBe(
      'Tenham um pouco de medo do fogo',
    );
    expect(textoIdeia({ tipo: 'gerada', verbo: v('caçar'), alvo: a('o mamute'), int: 4, mod: -1 })).toBe(
      'Cacem o mamute todo dia',
    );
    const pa = PRESETS.findIndex((p) => p.texto.startsWith('Inventar a agricultura'));
    expect(textoIdeia({ tipo: 'preset', id: pa, int: 3 })).toBe(
      'Inventem a agricultura: façam um risco no chão, ponham a semente, cubram e reguem',
    );
    expect(resolver({ tipo: 'preset', id: pa, int: 3 }).chave).toBe('Devemos inventar a agricultura');
  });

  it('ideia aleatória é sempre coerente', () => {
    let s = 1;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) expect(() => resolver(ideiaAleatoria(rand))).not.toThrow();
  });
});

describe('busca da lupa', () => {
  const busca = new BuscaIdeias();
  it.each(['temer fogo', 'temer o fogo', 'temer o fógo', 'tmer fogo', 'TEMER FOGO', 'temer fgo'])(
    'acha "%s" rápido',
    (q) => {
      busca.buscar('aquecer'); // aquece o JIT
      const t0 = performance.now();
      const r = busca.buscar(q);
      const dt = performance.now() - t0;
      expect(r[0].texto).toMatch(/^Temam muito o fogo/);
      expect(dt).toBeLessThan(50);
    },
  );

  it('acha intensidade, modificador, ideia pronta e nomes', () => {
    expect(busca.buscar('adorar sol obsessivamente')[0].texto).toBe('Adorem o sol do fundo da alma');
    expect(busca.buscar('temer fogo muito so a noite')[0].texto).toBe('Temam muito o fogo, só à noite');
    expect(busca.buscar('agricultura').some((r) => r.ideia.tipo === 'preset')).toBe(true);
    busca.definirNomes([
      { uid: 7, nome: 'Ayla' },
      { grupo: 2, nome: 'Bando do Rio' },
    ]);
    expect(busca.buscar('amar ayla')[0].texto).toBe('Amem muito Ayla');
    expect(busca.buscar('xyzzy qwrt')[0].ideia.tipo).toBe('livre');
  });
});

import { Simulacao } from '../src/sim/simulacao';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { aceitacao, plantarIdeia } from '../src/sim/cultura/ideias';
import { T, N_TRACOS } from '../src/sim/pessoas/tracos';
import { Acao, N_ACOES } from '../src/sim/pessoas/pessoas';
import { K } from '../src/sim/cultura/conhecimentos';

const cfg = (semente: string) => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha' as const,
  abundancia: 0.5,
  populacao: 120,
});
const buscar1 = (q: string) => new BuscaIdeias().buscar(q)[0].ideia;

describe('ideias na simulação', () => {
  it('sugestionáveis aceitam mais que teimosos', () => {
    const s = new Simulacao(cfg('aceite'));
    const p = s.pessoas;
    const ideia = buscar1('temer fogo');
    let sug = 0;
    let teim = 0;
    const n = 40;
    for (let k = 0; k < n; k++) {
      const a = k * 2;
      const b = k * 2 + 1;
      p.tracos[a * N_TRACOS + T.Sugestionabilidade] = 0.9;
      p.tracos[a * N_TRACOS + T.Teimosia] = 0.1;
      p.tracos[b * N_TRACOS + T.Sugestionabilidade] = 0.1;
      p.tracos[b * N_TRACOS + T.Teimosia] = 0.9;
      sug += plantarIdeia(s, ideia, { tipo: 'pessoa', uid: p.uid[a] }).resultados[0].resultado === 2 ? 1 : 0;
      teim += plantarIdeia(s, ideia, { tipo: 'pessoa', uid: p.uid[b] }).resultados[0].resultado === 2 ? 1 : 0;
    }
    expect(sug).toBeGreaterThan(teim + 10);
  });

  it('aceitação média fica num meio-termo', () => {
    const s = new Simulacao(cfg('media'));
    const r = plantarIdeia(s, buscar1('adorar o sol'), { tipo: 'raio', x: 0, z: 0, r: 1e5 }).resultados;
    const aceitos = r.filter((x) => x.resultado === 2).length / r.length;
    const rejeitos = r.filter((x) => x.resultado === 0).length / r.length;
    expect(aceitos).toBeGreaterThan(0.25);
    expect(aceitos).toBeLessThan(0.8);
    expect(rejeitos).toBeGreaterThan(0.05);
    expect(r.every((x) => x.frase.length > 3)).toBe(true);
  });

  it('a ideia aceita vira crença, muda o peso das ações e se espalha', () => {
    // Num mundo só pode calhar de a ideia morrer com quem ouviu: soma oito mundos.
    const ideia = buscar1('temer fogo');
    let antes = 0;
    let depois = 0;
    let vivos = 0;
    for (let n = 1; n <= 8; n++) {
      const semente = `espalha${n}`;
      const s = new Simulacao(cfg(semente));
      const p = s.pessoas;
      // Planta no mais velho de uma família, bem sugestionável.
      const g = s.grupos.find((x) => x.ativo)!;
      let i = s.membros[g.id][0];
      for (const j of s.membros[g.id]) if (p.idade[j] > p.idade[i]) i = j;
      const uid = p.uid[i];
      p.tracos[i * N_TRACOS + T.Sugestionabilidade] = 1;
      p.tracos[i * N_TRACOS + T.Teimosia] = 0;
      let r;
      do r = plantarIdeia(s, { ...ideia, int: 6 } as typeof ideia, { tipo: 'pessoa', uid });
      while (r.resultados[0].resultado !== 2);
      const id = s.crencas.lista.findIndex((c) => c.texto === 'Devemos temer o fogo');
      expect(id).toBeGreaterThan(0);
      expect(p.crenca(i, id)).toBeGreaterThan(0.5);
      const contar = () => {
        let n = 0;
        for (let j = 0; j < p.usados; j++) if (p.vivo[j] && p.crenca(j, id) > 0.1) n++;
        return n;
      };
      antes += contar();
      for (let k = 0; k < Math.round((20 * SEGUNDOS_POR_DIA) / 1); k++) s.passo(10);
      // O mais velho da família pode ter morrido nesses dias.
      if (p.vivo[i] && p.uid[i] === uid) {
        vivos++;
        expect(p.pesoAcao[i * N_ACOES + Acao.FazerFogo]).toBeLessThan(0);
      }
      depois += contar();
    }
    expect(vivos).toBeGreaterThan(0);
    expect(depois).toBeGreaterThan(antes);
  });

  it('ideia de técnica não ensina na hora: vira tentativa', () => {
    const s = new Simulacao(cfg('agri'));
    const p = s.pessoas;
    const preset = new BuscaIdeias()
      .buscar('inventar agricultura semente')
      .find((r) => r.ideia.tipo === 'preset')!.ideia;
    p.tracos[0 * N_TRACOS + T.Sugestionabilidade] = 1;
    p.idade[0] = 25;
    for (let k = 0; k < 20 && !s.ordens.size; k++) plantarIdeia(s, preset, { tipo: 'pessoa', uid: p.uid[0] });
    expect(p.sabe(0, K.Agricultura)).toBe(false);
    expect(s.ordens.get(p.uid[0])).toMatchObject({ tipo: 'tentar', tentar: { ks: [K.Agricultura] } });
  });

  it('pontos de aceitação dependem do desespero', () => {
    const s = new Simulacao(cfg('desespero'));
    const p = s.pessoas;
    const ideia = buscar1('adorar a lua');
    const r = resolver(ideia);
    plantarIdeia(s, ideia, { tipo: 'pessoa', uid: 999999 }); // registra sem ninguém
    const def = s.ideias.values().next().value!;
    let calmo = 0;
    let desesperado = 0;
    for (let k = 0; k < 200; k++) {
      p.felicidade[1] = 0.9;
      p.comida[1] = 90;
      calmo += aceitacao(s, 1, r, def);
      p.felicidade[1] = 0.05;
      p.comida[1] = 10;
      desesperado += aceitacao(s, 1, r, def);
    }
    expect(desesperado).toBeGreaterThan(calmo);
  });
});
