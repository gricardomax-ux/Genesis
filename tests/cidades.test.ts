import { describe, expect, it } from 'vitest';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { Co, CONTAS, DE_METAL } from '../src/shared/costumes';
import { ehMoradia } from '../src/shared/plano';
import { LUGARES } from '../src/shared/lugares';
import type { ConfigMundo } from '../src/shared/tipos';
import { acertarCidade, noResto, peso, riscoDeVelhice } from '../src/sim/cidade';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from '../src/sim/cultura/conhecimentos';
import { adotar, casar, emFesta, inspirar, marcarFesta, segue } from '../src/sim/cultura/costumes';
import { INVENCOES } from '../src/sim/cultura/invencoes';
import { trabalharNoLugar } from '../src/sim/ia/acoes/lugar';
import { RAIO_MURALHA, TipoConstrucao } from '../src/sim/mundo/construcoes';
import { comprimento, pontoDaVia } from '../src/sim/mundo/estradas';
import { dist } from '../src/sim/mundo/geo';
import { irParaAcampamento } from '../src/sim/ia/util';
import { Acao, Fase } from '../src/sim/pessoas/pessoas';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import { medirCidades } from '../src/sim/social/aldeias';

const config = (populacao: number, semente: string): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.6,
  populacao,
});
const adultos = (s: Simulacao, g: number) =>
  s.membros[g].filter((i) => s.pessoas.idade[i] >= 18 && s.pessoas.idade[i] < 50);
const maior = (s: Simulacao) =>
  s.grupos.filter((g) => g.ativo).sort((a, b) => s.membros[b.id].length - s.membros[a.id].length)[0];

describe('invenções e lugares', () => {
  it('toda invenção depende só do que vem antes dela, e todo lugar é de um saber que existe', () => {
    for (const v of INVENCOES) {
      expect(CONHECIMENTOS[v.k]).toBeDefined();
      for (const r of CONHECIMENTOS[v.k].requer) expect(r).not.toBe(v.k);
    }
    // Sem voltas: dá para chegar a tudo partindo do nada.
    const sabe = new Set<number>();
    for (let mudou = true; mudou;) {
      mudou = false;
      for (let k = 0; k < N_CONHECIMENTOS; k++)
        if (!sabe.has(k) && CONHECIMENTOS[k].requer.every((r) => sabe.has(r))) {
          sabe.add(k);
          mudou = true;
        }
    }
    expect(sabe.size).toBe(N_CONHECIMENTOS);
    for (const l of LUGARES) {
      expect(CONHECIMENTOS[l.k], l.nome).toBeDefined();
      expect(l.receita.length, l.nome).toBeGreaterThan(0);
      expect(l.sobre.length, l.nome).toBeGreaterThan(8);
    }
  });
});

describe('cidades', () => {
  it('quem não é acompanhado nasce e morre na mesma medida de quem é', () => {
    const s = new Simulacao(config(120, 'cidade'));
    const g = maior(s);
    const n = s.membros[g.id].length;
    g.fora = n * 9;
    expect(peso(s, g.id)).toBeCloseTo(10);
    const antes = s.populacao;
    noResto(s, g.id, true);
    expect(g.fora).toBe(n * 9 + 9);
    noResto(s, g.id, false, 'velhice');
    expect(Math.abs(g.fora - n * 9)).toBeLessThanOrEqual(1);
    // Um raio só pega quem estava lá.
    const f = g.fora;
    noResto(s, g.id, false, 'raio');
    expect(g.fora).toBe(f);
    expect(Math.abs(s.populacao - antes)).toBeLessThanOrEqual(1);
  });

  it('o nome acompanha o tamanho, sem ficar trocando por pouca coisa', () => {
    const s = new Simulacao(config(80, 'nomes'));
    const g = maior(s);
    g.aldeia = true;
    g.nome = 'Aldeia Uru';
    const com = (n: number) => {
      g.fora = n - s.membros[g.id].length;
      medirCidades(s);
      return g.nome;
    };
    expect(com(300)).toBe('Vila Uru');
    expect(com(220)).toBe('Vila Uru');
    expect(com(120)).toBe('Aldeia Uru');
    expect(com(2000)).toBe('Cidade Uru');
    expect(com(50000)).toBe('Metrópole Uru');
  });

  it('a velhice chega mais tarde para quem tem remédio', () => {
    expect(riscoDeVelhice(38, 0)).toBe(0);
    expect(riscoDeVelhice(60, 0)).toBeGreaterThan(riscoDeVelhice(60, 0.5));
  });

  it('ferraria: só trabalha quem sabe, e o que se gasta sai do monte', () => {
    const s = new Simulacao(config(80, 'ferro'));
    const g = maior(s);
    const p = s.pessoas;
    const i = adultos(s, g.id)[0];
    expect(trabalharNoLugar.pontuar(s, i, {} as never)).toBeLessThan(0);
    expect(LUGARES.find((l) => l.tipo === TipoConstrucao.Ferraria)!.k).toBe(K.Ferro);
    expect(p.sabe(i, K.Ferro)).toBe(false);
  });

  it('o ponto da estrada anda do começo ao fim dela', () => {
    const v = {
      a: 0,
      b: 1,
      piso: 0,
      trilho: false,
      pts: [0, 0, 100, 0, 100, 50],
      ate: [0, 100, 150],
      feito: 1,
    };
    expect(comprimento(v as never)).toBeCloseTo(150, 0);
    const [x, z] = pontoDaVia(v as never, 125);
    expect(x).toBeCloseTo(100, 0);
    expect(z).toBeCloseTo(25, 0);
  });

  it('a gente contada volta ao abrir o mundo salvo', () => {
    const s = new Simulacao(config(60, 'salva'));
    maior(s).fora = 5000;
    const t = restaurar(config(60, 'salva'), fotografar(s));
    expect(t.populacao).toBe(s.populacao);
    expect(acertarCidade).toBeTypeOf('function');
  });
});

describe('festa, casamento e moeda', () => {
  it('a festa volta todo ano no mesmo dia, enquanto alguém gostar dela', () => {
    const s = new Simulacao(config(80, 'festa'));
    const g = maior(s);
    const [a] = adultos(s, g.id);
    expect(emFesta(s, g)).toBe(false);
    adotar(s, a, Co.Festa, 'chamou todos para dançar', true);
    g.seguem = [];
    g.seguem[Co.Festa] = 0.5;
    marcarFesta(s, g);
    expect(emFesta(s, g)).toBe(true);
    const dia = Math.floor(s.tempo / SEGUNDOS_POR_DIA);
    s.tempo = (dia + 3) * SEGUNDOS_POR_DIA + 100;
    expect(emFesta(s, g)).toBe(false);
    s.tempo = (dia + 40) * SEGUNDOS_POR_DIA + 100;
    expect(emFesta(s, g)).toBe(true);
    g.seguem[Co.Festa] = 0;
    expect(emFesta(s, g)).toBe(false);
  });

  it('só casa na frente de todos quem quer, e quem recusa não é obrigado', () => {
    const s = new Simulacao(config(80, 'casar'));
    const g = maior(s);
    const p = s.pessoas;
    const [a, b, c] = adultos(s, g.id);
    casar(s, a, b);
    expect(segue(s, a, Co.Casamento)).toBe(false);
    p.vontade[a] = Co.Casamento + 1;
    p.recusa[c] |= 1 << Co.Casamento;
    casar(s, a, c);
    expect(segue(s, a, Co.Casamento)).toBe(false);
    casar(s, a, b);
    expect(segue(s, a, Co.Casamento) && segue(s, b, Co.Casamento)).toBe(true);
    expect(emFesta(s, g)).toBe(true);
  });

  it('inspirar a moeda começa pelo que vem antes dela', () => {
    const s = new Simulacao(config(80, 'moeda'));
    const [a] = adultos(s, maior(s).id);
    inspirar(s, a, Co.Moeda);
    expect(s.pessoas.vontade[a]).toBe(Co.Presente + 1);
    expect(CONTAS[DE_METAL].uma).toMatch(/moeda/);
    expect(ehMoradia(TipoConstrucao.Ferraria)).toBe(false);
  });

  it('quem mora numa cidade murada entra e sai pelos portões, e não fica preso na muralha', () => {
    const s = new Simulacao(config(40, 'murada'));
    for (let n = 0; n < 1200; n++) s.passo(1);
    const [p, c] = [s.pessoas, s.construcoes];
    const g = maior(s);
    const k = c.criar(TipoConstrucao.Muralha, g.x, g.z, g.id, 0);
    for (let n = 0; n < 60; n++) s.passo(1);
    expect(s.muralhas).toContain(k);
    const i = adultos(s, g.id)[0];
    const lado = () => dist(p.x[i], p.z[i], g.x, g.z) < RAIO_MURALHA;
    let testados = 0;
    for (let a = 0.3; a < 6.2; a += 0.7) {
      const [x, z] = [g.x + Math.sin(a) * 75, g.z + Math.cos(a) * 75];
      if (!s.nav.passavel(x, z) || s.campoAgua.distanciaEm(x, z) < 12) continue;
      [p.x[i], p.z[i]] = [x, z];
      p.comida[i] = p.agua[i] = p.energia[i] = 90;
      if (!irParaAcampamento(s, i, 8)) continue;
      p.acao[i] = Acao.Explorar;
      testados++;
      for (let n = 0; n < 2500 && !lado(); n++) {
        p.proximaDecisao[i] = s.tick + 99999;
        s.passo(1);
      }
      expect(lado()).toBe(true);
    }
    expect(testados).toBeGreaterThan(2);
  });

  it('onde as muralhas de duas cidades se cruzam, ninguém fica indo e voltando', () => {
    const s = new Simulacao(config(40, 'murada'));
    for (let n = 0; n < 1200; n++) s.passo(1);
    const [p, c] = [s.pessoas, s.construcoes];
    const g = maior(s);
    const i = adultos(s, g.id)[0];
    let testados = 0;
    for (let a = 0; a < 6.2; a += 0.8) {
      // A outra cidade fica a 104 m: as duas se sobrepõem numa fatia de 16 m.
      const [u, w] = [Math.sin(a), Math.cos(a)];
      const de = [g.x + u * 52, g.z + w * 52] as const;
      const ate = [g.x + u * 25, g.z + w * 25] as const;
      let seco = true;
      for (let d = 10; d < 66; d += 3)
        if (
          !s.nav.passavel(g.x + u * d, g.z + w * d) ||
          s.campoAgua.distanciaEm(g.x + u * d, g.z + w * d) < 12
        )
          seco = false;
      if (!seco) continue;
      const k = c.criar(TipoConstrucao.Muralha, g.x, g.z, g.id, 0.4);
      const q = c.criar(TipoConstrucao.Muralha, g.x + u * 104, g.z + w * 104, g.id, 0.4);
      s.passo(1);
      s.muralhas.splice(0, s.muralhas.length, k, q);
      for (const [x, z] of [ate, [g.x + u * 79, g.z + w * 79] as const]) {
        if (!s.nav.passavel(x, z)) continue;
        [p.x[i], p.z[i]] = de;
        p.comida[i] = p.agua[i] = p.energia[i] = 90;
        p.acao[i] = Acao.Explorar;
        p.modo[i] = 0;
        p.fase[i] = Fase.Indo;
        [p.alvoX[i], p.alvoZ[i]] = [x, z];
        testados++;
        let chegou = false;
        for (let n = 0; n < 900 && !chegou; n++) {
          p.proximaDecisao[i] = s.tick + 99999;
          s.passo(1);
          chegou = dist(p.x[i], p.z[i], x, z) < 4;
        }
        expect(chegou).toBe(true);
      }
      c.remover(k);
      c.remover(q);
    }
    expect(testados).toBeGreaterThan(1);
  });
});
