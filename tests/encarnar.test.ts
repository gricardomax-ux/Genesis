import { beforeAll, describe, expect, it } from 'vitest';
import { agir, acoesPossiveis, corpoVisto, dormindoEncarnado, encarnar, soltar } from '../src/sim/encarnar';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { dist } from '../src/sim/mundo/geo';
import { Acao, Fase } from '../src/sim/pessoas/pessoas';
import { C } from '../src/sim/cultura/crencas';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import type { ConfigMundo } from '../src/shared/tipos';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

const ilha: ConfigMundo = {
  nome: 'T',
  semente: 'corpo',
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 60,
};
const naTerra: ConfigMundo = {
  ...ilha,
  semente: '7',
  tipoTerreno: 'terra',
  populacao: 80,
  lugar: { lat: 5.4, lon: 36.2 },
};
const adulto = (s: Simulacao) =>
  s.pessoas.idade.findIndex((v, i) => s.pessoas.vivo[i] === 1 && v > 20 && v < 40);
const entrar = (s: Simulacao, i = adulto(s)) => {
  expect(encarnar(s, s.pessoas.uid[i])).toBe(true);
  return i;
};
const passar = (s: Simulacao, seg: number) => {
  for (let k = 0; k < seg * 20; k++) s.passo(0.5);
};
const empurrar = (s: Simulacao, x: number, z: number, correr = false) =>
  Object.assign(s.encarnado!, { x, z, correr });

describe.each([
  ['no mapa antigo', ilha],
  ['na Terra', naTerra],
])('encarnar %s', (_, config) => {
  let terra: Terra | undefined;
  beforeAll(async () => {
    terra = config.tipoTerreno === 'terra' ? await carregarTerra() : undefined;
  });
  const novo = () => new Simulacao(config, terra);

  it('a pessoa só anda quando o jogador empurra, e nunca entra na água', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const [x, z] = [p.x[i], p.z[i]];
    passar(s, 20);
    expect(dist(p.x[i], p.z[i], x, z)).toBe(0);
    empurrar(s, 0, -1);
    passar(s, 3);
    expect(dist(p.x[i], p.z[i], x, z)).toBeGreaterThan(3);
    const andando = p.energia[i];
    empurrar(s, 1, 0, true);
    for (let k = 0; k < 120; k++) {
      passar(s, 1);
      if (!p.vivo[i]) break;
      expect(s.nav.passavel(p.x[i], p.z[i])).toBe(true);
    }
    expect(p.energia[i]).toBeLessThan(andando - 15);
  });

  it('bebe, colhe, come e dorme com o que está à mão', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const ids = () => acoesPossiveis(s).map((a) => a.id);
    // Na beira da água.
    const casa = s.campoAgua;
    let [x, z] = [p.x[i], p.z[i]];
    for (let k = 0; k < 400 && casa.distanciaEm(x, z) > 1; k++) {
      const q = casa.proximoPonto(x, z);
      if (!q) break;
      [x, z] = q;
    }
    [p.x[i], p.z[i]] = [x, z];
    p.agua[i] = 30;
    expect(ids()).toContain('beber');
    agir(s, 'beber');
    passar(s, 8);
    expect(p.agua[i]).toBeGreaterThan(95);
    // Ao lado de uma fruta.
    const f = s.recursos.grade.maisProximo(p.x[i], p.z[i], 600, (k) => s.recursos.frutos[k] >= 5);
    expect(f).toBeGreaterThanOrEqual(0);
    [p.x[i], p.z[i]] = [s.recursos.x[f], s.recursos.z[f] + 1.5];
    p.carregando[i] = 0;
    p.comida[i] = 40;
    expect(ids()).toEqual(expect.arrayContaining(['comer', 'colher']));
    agir(s, 'colher');
    passar(s, 7);
    expect(p.carregando[i]).toBeGreaterThan(20);
    agir(s, 'comer');
    passar(s, 6);
    expect(p.comida[i]).toBeGreaterThan(60);
    // Sem fruta para continuar, para de comer em vez de sair andando sozinho.
    agir(s, 'parar');
    expect(corpoVisto(s)!.fazendo).toBe('');
    // Dormir.
    p.energia[i] = 20;
    expect(ids()).toContain('dormir');
    agir(s, 'dormir');
    passar(s, 10);
    expect(dormindoEncarnado(s)).toBe(true);
    const e = p.energia[i];
    passar(s, 10);
    expect(p.energia[i]).toBeGreaterThan(e);
    empurrar(s, 1, 0);
    passar(s, 0.2);
    expect(dormindoEncarnado(s)).toBe(false);
  });

  it('não atravessa parede, mas entra pela porta', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const c = s.construcoes;
    // Longe de tudo, para nada mais estar no caminho.
    let livre: [number, number] | null = null;
    for (let k = 0; k < 4000 && !livre; k++) {
      const [x, z] = [p.x[i] + s.rng.entre(-300, 300), p.z[i] + s.rng.entre(-300, 300)];
      let ok = !s.arvorePerto(x, z, 9);
      c.perto(x, z, 14, () => (ok = false));
      for (let a = 0; a < 12 && ok; a++) ok = s.nav.passavel(x + Math.sin(a) * 7, z + Math.cos(a) * 7);
      if (ok) livre = [x, z];
    }
    const [x, z] = livre!;
    for (const tipo of [TipoConstrucao.Cabana, TipoConstrucao.Casa]) {
      const k = c.criar(tipo, x, z, p.bando[i], 1e6, 0);
      // Pelos fundos.
      [p.x[i], p.z[i]] = [x, z - 6];
      empurrar(s, 0, 1);
      for (let t = 0; t < 40; t++) {
        passar(s, 0.1);
        expect(dist(p.x[i], p.z[i], x, z)).toBeGreaterThan(1.9);
      }
      // Pela porta.
      [p.x[i], p.z[i]] = [x, z + 6];
      empurrar(s, 0, -1);
      let menor = 9;
      for (let t = 0; t < 40; t++) {
        passar(s, 0.1);
        menor = Math.min(menor, dist(p.x[i], p.z[i], x, z));
      }
      expect(menor).toBeLessThan(0.5);
      c.remover(k);
    }
  });

  it('perto do jogador, ninguém fica dentro do corpo de ninguém', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const outros = [...p.uid.keys()].filter((j) => p.vivo[j] && j !== i && p.idade[j] > 10).slice(0, 4);
    for (const j of outros) {
      [p.x[j], p.z[j]] = [p.x[i], p.z[i]];
      p.fase[j] = Fase.Fazendo;
      p.acao[j] = Acao.Descansar;
      p.alvoRecurso[j] = -1;
      p.timer[j] = 60;
    }
    passar(s, 6);
    const juntos = [i, ...outros];
    for (const a of juntos)
      for (const b of juntos) if (a < b) expect(dist(p.x[a], p.z[a], p.x[b], p.z[b])).toBeGreaterThan(0.45);
  });

  it('volta à própria vida achando que foi possuída', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    p.definirCrenca(i, C.Deus, -0.5);
    passar(s, 60);
    const uid = p.uid[i];
    soltar(s);
    expect(s.encarnado).toBeNull();
    expect(p.crenca(i, C.Deus)).toBeGreaterThan(0.5);
    expect(p.memorias[i].some((m) => m.tipo === 'deus')).toBe(true);
    expect(s.detalhes(uid)!.pensamento).toContain('deus');
    passar(s, 5);
    expect(p.fase[i] === Fase.Livre && p.acao[i] === Acao.Explorar).toBe(false);
  });
});

it('sem cuidado, morre; e a tela fica sabendo quem são os filhos', () => {
  const s = new Simulacao(ilha);
  const p = s.pessoas;
  const i = p.filhos.findIndex((f, k) => p.vivo[k] && f.some((u) => p.indiceDoUid(u) >= 0));
  expect(i).toBeGreaterThanOrEqual(0);
  const nome = p.nomes[i];
  entrar(s, i);
  p.agua[i] = p.comida[i] = 0;
  p.saude[i] = 1;
  passar(s, 30);
  expect(s.encarnado).toBeNull();
  expect(s.morteNoCorpo).toMatchObject({ nome, causa: 'de sede' });
  expect(s.morteNoCorpo!.filhos.length).toBeGreaterThan(0);
  expect(encarnar(s, s.morteNoCorpo!.filhos[0].uid)).toBe(true);
});

it('um mundo salvo no meio guarda em quem o jogador estava', () => {
  const s = new Simulacao(ilha);
  const i = entrar(s);
  passar(s, 40);
  const r = restaurar(ilha, fotografar(s));
  expect(r.encarnado?.uid).toBe(s.pessoas.uid[i]);
  soltar(r);
  expect(r.pessoas.memorias[i].some((m) => m.tipo === 'deus')).toBe(true);
});

it('dá para entrar no corpo de uma criança e de um velho', () => {
  const s = new Simulacao(ilha);
  const p = s.pessoas;
  for (const ok of [(v: number) => v < 6, (v: number) => v > 50]) {
    const i = p.idade.findIndex((v, k) => p.vivo[k] === 1 && ok(v));
    if (i < 0) continue;
    entrar(s, i);
    const x = p.x[i];
    empurrar(s, 1, 0);
    passar(s, 2);
    expect(p.x[i]).not.toBe(x);
  }
});
