import { beforeAll, describe, expect, it } from 'vitest';
import { K } from '../src/sim/cultura/conhecimentos';
import {
  codigoDaProva,
  escolherProva,
  Jeito,
  nomeDaProva,
  oQueViram,
  perguntaDaProva,
  possiveis,
  type Prova,
  provaDoCodigo,
  resultado,
  type Situacao,
} from '../src/sim/cultura/experimentos';
import { ACOES } from '../src/sim/ia/acoes';
import { verNoQueDeu } from '../src/sim/ia/acoes/inventar';
import {
  embarcar,
  jangadaLivre,
  lancarNaAgua,
  lugarDaJangada,
  naJangada,
  recolherJangadas,
} from '../src/sim/ia/jangada';
import { Tarefa } from '../src/sim/ia/oficio';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { dist } from '../src/sim/mundo/geo';
import { deposito } from '../src/sim/obras';
import { Acao, Fase, Lamina } from '../src/sim/pessoas/pessoas';
import { Simulacao } from '../src/sim/simulacao';
import { M, MATERIAIS, N_MATERIAIS, PROPRIEDADES, RECEITAS } from '../src/shared/materiais';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

const leigo: Situacao = { novo: () => true, sabe: () => false, viuBoiar: false, muitoQuente: false };
const tudo = { tem: () => 5, fogo: true, agua: true };
const p = (jeito: Jeito, a: number, b = -1): Prova => ({ jeito, a, b });

describe('experimentos: o que acontece sai das propriedades', () => {
  it('todo material tem nome e propriedades', () => {
    expect(MATERIAIS.length).toBe(N_MATERIAIS);
    expect(PROPRIEDADES.length).toBe(N_MATERIAIS);
  });

  it('o código guarda a mistura, em qualquer ordem', () => {
    for (const q of possiveis(tudo)) {
      const c = codigoDaProva(q);
      expect(codigoDaProva(provaDoCodigo(c))).toBe(c);
      expect(codigoDaProva({ ...q, a: q.b < 0 ? q.a : q.b, b: q.b < 0 ? -1 : q.a })).toBe(c);
    }
  });

  it('toda mistura possível conta algo em português, e a maioria não serve para nada', () => {
    const l = possiveis(tudo);
    let boas = 0;
    for (const q of l) {
      const r = resultado(q, leigo);
      expect(r.texto).toMatch(/^[A-ZÀ-Ú].*[.!]$/);
      expect(r.texto + nomeDaProva(q) + perguntaDaProva(q)).not.toMatch(/undefined|NaN/);
      if (r.quanto > 0) boas++;
    }
    expect(boas).toBeGreaterThan(20);
    expect(boas / l.length).toBeLessThan(0.5);
  });

  it('tronco boia, pedra afunda, e só depois de ver boiar é que juntar troncos faz pensar em jangada', () => {
    expect(resultado(p(Jeito.Agua, M.Tronco), leigo).k).toBe(K.Jangada);
    expect(resultado(p(Jeito.Agua, M.Pedra), leigo).texto).toMatch(/afunda/);
    expect(resultado(p(Jeito.Amarrar, M.Tronco, M.Tronco), leigo).k).toBe(-1);
    expect(resultado(p(Jeito.Amarrar, M.Tronco, M.Tronco), { ...leigo, viuBoiar: true }).k).toBe(K.Jangada);
  });

  it('pedra verde na fogueira só escurece; no forno com carvão, vira cobre', () => {
    expect(resultado(p(Jeito.Fogo, M.Malaquita), leigo).k).toBe(K.Forno);
    expect(resultado(p(Jeito.Fogo, M.Malaquita), { ...leigo, muitoQuente: true }).k).toBe(K.Cobre);
    expect(resultado(p(Jeito.Fogo, M.Pedra), { ...leigo, muitoQuente: true }).k).not.toBe(K.Cobre);
  });

  it('o que já se sabe não ensina de novo', () => {
    const sabido = { ...leigo, novo: () => false };
    for (const q of possiveis(tudo)) expect(resultado(q, sabido).quanto).toBe(0);
  });

  it('sem cipó só se amarra o que já serve de corda, e sem fogo nada queima', () => {
    const l = possiveis({ tem: (m) => (m === M.Galho || m === M.Pedra ? 3 : 0), fogo: false, agua: false });
    expect(l.some((q) => q.jeito === Jeito.Amarrar || q.jeito === Jeito.Fogo || q.jeito === Jeito.Agua)).toBe(
      false,
    );
    expect(l.length).toBeGreaterThan(0);
  });
});

describe('experimentos no mundo', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
  });
  const novo = (semente: string) => {
    const s = new Simulacao(
      { nome: 'T', semente, tipoTerreno: 'terra', abundancia: 0.6, populacao: 60 },
      terra,
    );
    s.olhar = { x: 0, z: 0, raio: 0 };
    return s;
  };
  const adulto = (s: Simulacao, g?: number) => {
    const q = s.pessoas;
    for (let i = 0; i < q.usados; i++)
      if (q.vivo[i] && q.idade[i] > 18 && q.idade[i] < 45 && (g === undefined || q.bando[i] === g)) return i;
    return -1;
  };

  it('o povo lembra do que testou, e não repete o que não deu em nada', () => {
    const s = novo('lembra');
    const i = adulto(s);
    const g = s.grupos[s.pessoas.bando[i]];
    const pedraNaAgua = p(Jeito.Agua, M.Pedra);
    verNoQueDeu(s, i, pedraNaAgua, false);
    verNoQueDeu(s, i, pedraNaAgua, false);
    expect(g.provas.filter((c) => c === codigoDaProva(pedraNaAgua))).toHaveLength(1);
    expect(oQueViram(s, g.id, 5)[0]).toMatch(/afunda/);
    // Outro povo não sabe de nada disso.
    expect(s.grupos.filter((o) => o !== g).every((o) => !o.provas.length)).toBe(true);
    const so = { tem: (m: number) => (m === M.Pedra ? 1 : 0), fogo: false, agua: true };
    expect(escolherProva(s, so, { ...leigo, novo: () => false }, 0.5, g.provas)).toBeNull();
    expect(escolherProva(s, so, { ...leigo, novo: () => false }, 0.5, [])).not.toBeNull();
  });

  it('em dois anos, tentando por conta própria, o povo testa muita coisa e descobre algo', () => {
    const s = novo('tentam');
    const antes = s.descobertas().length;
    for (let k = 0; k < 4800; k++) s.passo(10);
    expect(s.grupos.reduce((n, g) => n + g.provas.length, 0)).toBeGreaterThan(20);
    expect(s.descobertas().length).toBeGreaterThan(antes);
  });

  it('a jangada nasce em terra, vai para a água, leva quem pesca e volta', () => {
    const s = novo('jangada');
    const q = s.pessoas;
    const c = s.construcoes;
    const g = s.grupos.find((o) => o.ativo && adulto(s, o.id) >= 0 && lugarDaJangada(s, o.id));
    expect(g).toBeDefined();
    const lugar = lugarDaJangada(s, g!.id)!;
    expect(s.nav.passavel(...lugar)).toBe(true);
    const k = s.erguer(TipoConstrucao.Jangada, lugar[0], lugar[1], g!.id, 0);
    expect(lancarNaAgua(s, k)).toBe(true);
    expect(s.globo!.beira(c.x[k], c.z[k])).toBeLessThan(-0.5);
    const i = adulto(s, g!.id);
    [q.x[i], q.z[i]] = lugar;
    q.aprender(i, K.Jangada);
    expect(jangadaLivre(s, i)).toBe(k);
    q.fonte[i] = k;
    expect(embarcar(s, i)).toBe(true);
    // Com alguém em cima, ninguém mais a pega.
    expect(jangadaLivre(s, i)).toBe(-1);
    let longe = 0;
    for (let t = 0; t < 3000 && naJangada(s, i); t++) {
      q.agua[i] = q.comida[i] = q.energia[i] = q.calor[i] = q.saude[i] = 90;
      ACOES[Acao.Pescar].fazer(s, i, 0.1);
      longe = Math.max(longe, dist(q.x[i], q.z[i], ...lugar));
    }
    expect(longe).toBeGreaterThan(5);
    expect(q.fase[i]).toBe(Fase.Livre);
    expect(q.tarefa[i]).toBe(Tarefa.Nada);
    expect(s.globo!.beira(q.x[i], q.z[i])).toBeGreaterThan(-0.5);
    expect(c.valor[k]).toBe(0);
    // Quem larga a jangada no meio não a tranca para sempre, nem fica na água.
    expect(embarcar(s, i)).toBe(true);
    for (let t = 0; t < 60; t++) ACOES[Acao.Pescar].fazer(s, i, 0.1);
    q.fase[i] = Fase.Livre;
    recolherJangadas(s);
    expect(c.valor[k]).toBe(0);
    expect(s.globo!.beira(q.x[i], q.z[i])).toBeGreaterThan(-0.5);
  });

  it('pedra verde e carvão viram cobre no forno, e o cobre vira lâmina', () => {
    const s = novo('cobre');
    const q = s.pessoas;
    const c = s.construcoes;
    const i = adulto(s);
    const g = s.grupos[q.bando[i]];
    for (const k of [K.Ferramenta, K.Lanca, K.Fogo, K.Forno, K.Cobre]) q.aprender(i, k);
    [q.x[i], q.z[i]] = [g.x, g.z];
    const dep = deposito(s, g.id, true);
    c.mexer(dep, M.Malaquita, 4);
    c.mexer(dep, M.Carvao, 4);
    const forno = s.erguer(TipoConstrucao.Forno, g.x + 9, g.z, g.id, 0);
    const fazer = (a: Acao, pronto: () => boolean) => {
      s.contexto.calcular(s, i);
      q.acao[i] = a;
      expect(ACOES[a].iniciar(s, i, s.contexto)).toBe(true);
      for (let t = 0; t < 6000 && !pronto(); t++) {
        q.agua[i] = q.comida[i] = q.energia[i] = q.calor[i] = q.saude[i] = 90;
        if (q.fase[i] === Fase.Indo) s.mover(i, 0.1);
        else if (q.fase[i] === Fase.Fazendo) ACOES[a].fazer(s, i, 0.1);
        else break;
      }
      expect(pronto()).toBe(true);
    };
    expect(ACOES[Acao.Fundir].pontuar(s, i, s.contexto)).toBeGreaterThan(0);
    fazer(Acao.Fundir, () => c.quantos(dep, M.Cobre) >= 1);
    expect(c.valor[forno]).toBeGreaterThan(0);
    expect(c.quantos(dep, M.Carvao)).toBe(2);
    expect(c.quantos(dep, M.Malaquita)).toBeLessThan(4);
    q.fase[i] = Fase.Livre;
    q.carga[i] = q.cargaQtd[i] = 0;
    fazer(Acao.FazerFerramenta, () => q.lamina[i] === Lamina.Cobre);
  });

  it('jangada e forno têm receita', () => {
    for (const t of [TipoConstrucao.Jangada, TipoConstrucao.Forno])
      expect(RECEITAS[t]?.length).toBeGreaterThan(1);
  });
});
