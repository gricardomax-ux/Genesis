import { beforeAll, describe, expect, it } from 'vitest';
import type { ConfigMundo } from '../src/shared/tipos';
import { buscarPessoas } from '../src/sim/busca-pessoas';
import { tirarObras } from '../src/sim/multidao/erguer';
import { CHEIA, comPessoa, guardarPovo, trazerPovo } from '../src/sim/multidao/trazer';
import { fotografar, restaurar } from '../src/sim/salvar';
import { PALAVRAS } from '../src/sim/cultura/conhecimentos';
import { Simulacao } from '../src/sim/simulacao';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

let terra: Terra;
beforeAll(() => {
  terra = carregarTerra();
});

const config = (populacao: number, semente = 'multidao'): ConfigMundo => ({
  nome: 'T',
  semente,
  tipoTerreno: 'terra',
  abundancia: 0.5,
  populacao,
  lugar: { lat: 34, lon: 42 },
});

function mundo(populacao: number, semente?: string): Simulacao {
  const s = new Simulacao(config(populacao, semente), terra);
  // O básico, para o povo não depender da sorte do primeiro inverno.
  for (let i = 0; i < s.pessoas.usados; i++) for (const k of SABEM) s.pessoas.aprender(i, k);
  return s;
}

/** Do fogo à casa de barro. */
const SABEM = [0, 1, 2, 5, 6, 7, 8, 14, 15, 16, 17, 18];

const andar = (s: Simulacao, dias: number, escala = 10) => {
  for (let k = 0; k < (dias * 6000) / escala; k++) s.passo(escala);
};
const guardarTodos = (s: Simulacao) => {
  for (const g of [...s.gruposCheios]) guardarPovo(s, g.id);
};
const trazerTodos = (s: Simulacao) => {
  for (const g of [...s.multidao.resumos.keys()]) trazerPovo(s, g);
};

/** Cada pessoa existe num lugar só, num povo vivo, e as contas batem. */
function conferir(s: Simulacao): void {
  const { pessoas: p, multidao: m } = s;
  const vistos = new Set<number>();
  let n = 0;
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    n++;
    vistos.add(p.uid[i]);
    expect(s.grupos[p.bando[i]].ativo).toBe(true);
  }
  expect(n).toBe(p.vivos);
  let longe = 0;
  for (const [g, r] of m.resumos) {
    expect(s.grupos[g].ativo).toBe(true);
    expect(s.membros[g].length).toBe(0);
    for (const q of r.gente) {
      longe++;
      vistos.add(m.uid[q]);
      expect(m.grupo[q]).toBe(g);
      expect(m.registro(m.uid[q])).toBe(q);
    }
  }
  expect(longe).toBe(m.total);
  expect(vistos.size).toBe(s.populacao);
  // Ninguém é casado com quem já morreu.
  for (let q = 0; q < m.usados; q++) if (m.uid[q] && m.par[q]) expect(vistos.has(m.par[q])).toBe(true);
}

describe('multidão', () => {
  it('ir para longe e voltar não muda quem a pessoa é', () => {
    const s = mundo(80);
    andar(s, 3);
    const p = s.pessoas;
    const quem = () => {
      const l: unknown[] = [];
      for (let i = 0; i < p.usados; i++)
        if (p.vivo[i])
          l.push([
            p.uid[i],
            p.nomes[i],
            p.sexo[i],
            p.idade[i].toFixed(3),
            p.mae[i],
            p.pai[i],
            p.parceiro[i],
            p.bando[i],
            [...p.conheceBits.subarray(i * PALAVRAS, (i + 1) * PALAVRAS)],
            p.gravidez[i].toFixed(1),
            p.aparencias[i],
            [...p.filhos[i]],
            [...p.historico[i]],
            Array.from({ length: 32 }, (_, t) => p.traco(i, t)),
            s.detalhes(p.uid[i])!.crencas,
          ]);
      return (l as [number][]).sort((a, b) => a[0] - b[0]);
    };
    const antes = structuredClone(quem());
    guardarTodos(s);
    expect(p.vivos).toBe(0);
    expect(s.populacao).toBe(antes.length);
    conferir(s);
    tirarObras(s, new Map(s.multidao.resumos));
    // Sem obras no meio, que alguém terminaria nesse tempo.
    for (const r of s.multidao.resumos.values()) r.fazer = [];
    trazerTodos(s);
    expect(s.multidao.total).toBe(0);
    conferir(s);
    expect(quem()).toEqual(antes);
  });

  it('as construções vão e voltam para o mesmo lugar', () => {
    const s = mundo(80);
    andar(s, 12);
    const c = s.construcoes;
    const FIRMES = new Set([1, 2, 3, 4, 8]);
    const casas = () => {
      const l: string[] = [];
      for (let k = 0; k < c.usados; k++)
        if (c.ativo[k] && s.grupos[c.grupo[k]]?.ativo && FIRMES.has(c.tipo[k]))
          l.push([c.tipo[k], c.x[k], c.z[k], c.rot[k], c.planos.get(k)?.semente].join());
      return l.sort();
    };
    const antes = casas();
    expect(antes.length).toBeGreaterThan(5);
    guardarTodos(s);
    const m = new Map(s.multidao.resumos);
    for (const r of m.values()) r.fazer = [];
    tirarObras(s, m);
    expect(casas()).toEqual([]);
    for (const r of m.values()) r.fazer = [];
    trazerTodos(s);
    expect(casas()).toEqual(antes);
  });

  it('longe, o povo nasce, cresce, aprende e continua', () => {
    const s = mundo(300);
    guardarTodos(s);
    const antes = s.populacao;
    andar(s, 40 * 12);
    conferir(s);
    // Na simulação completa, o povo cresce de 2% a 4% por ano.
    expect(s.populacao).toBeGreaterThan(antes * 1.1);
    expect(s.populacao).toBeLessThan(antes * 1.8);
    expect(s.nascimentos).toBeGreaterThan(60);
    expect(s.mortes).toBeGreaterThan(20);
    expect(s.grupos.some((g) => g.ativo && g.aldeia)).toBe(true);
    // Quem nasceu lá ainda não tem nome; quem lidera ou descobre algo, tem.
    const m = s.multidao;
    expect(m.fichas.filter((f, q) => !f && m.uid[q]).length).toBeGreaterThan(50);
    for (const g of s.grupos) if (g.ativo && g.lider) expect(s.nomeConhecido(g.lider)).not.toBe('');
    // De perto, todos ganham nome, rosto e família.
    trazerTodos(s);
    conferir(s);
    const p = s.pessoas;
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      expect(p.nomes[i].length).toBeGreaterThan(1);
      expect(p.aparencias[i]).not.toBeNull();
      const mae = p.indiceDoUid(p.mae[i]);
      if (mae >= 0) expect(p.filhos[mae]).toContain(p.uid[i]);
    }
    andar(s, 5);
    conferir(s);
    expect(s.populacao).toBeGreaterThan(antes);
  });

  it('a câmera decide quem vive por inteiro, sem perder ninguém', () => {
    const s = mundo(CHEIA * 2);
    const povos = s.grupos.filter((g) => g.ativo);
    const longe = povos.reduce((a, g) => (g.x > a.x ? g : a));
    const antes = s.populacao;
    s.olhar = { x: longe.x + 3000, z: longe.z, raio: 0 };
    for (let k = 0; k < 60; k++) s.arrumarMultidao();
    conferir(s);
    expect(s.populacao).toBe(antes);
    expect(s.pessoas.vivos).toBeLessThanOrEqual(CHEIA);
    expect(s.pessoas.vivos).toBeGreaterThan(CHEIA * 0.7);
    // Chegando perto de quem vive em resumo, ele já está lá.
    const g = [...s.multidao.resumos.keys()][0];
    s.olhar = { x: s.grupos[g].x, z: s.grupos[g].z, raio: 300 };
    s.arrumarMultidao();
    expect(s.membros[g].length).toBeGreaterThan(0);
    conferir(s);
  });

  it('num mundo pequeno todos vivem por inteiro', () => {
    const s = mundo(200);
    s.olhar = { x: 0, z: 0, raio: 0 };
    s.arrumarMultidao();
    expect(s.multidao.resumos.size).toBe(0);
  });

  it('o mundo salvo com gente longe continua igual', () => {
    const s = mundo(120);
    guardarTodos(s);
    tirarObras(s, new Map([...s.multidao.resumos].slice(0, 4)));
    andar(s, 60);
    trazerPovo(s, [...s.multidao.resumos.keys()][0]);
    const t = restaurar(config(120), structuredClone(fotografar(s)), terra);
    conferir(t);
    andar(s, 30);
    andar(t, 30);
    expect(t.populacao).toBe(s.populacao);
    expect(t.multidao.total).toBe(s.multidao.total);
    expect(t.diario.eventos).toEqual(s.diario.eventos);
    expect(t.rng.real()).toBe(s.rng.real());
  });

  it('quem ganha nome longe fica com ele, e a busca acha', () => {
    const s = mundo(120);
    guardarTodos(s);
    andar(s, 80);
    const m = s.multidao;
    const q = m.fichas.findIndex((f, k) => !f && m.uid[k]);
    const uid = m.uid[q];
    const nome = comPessoa(s, q, (i) => s.pessoas.nomes[i])!;
    expect(s.nomeConhecido(uid)).toBe(nome);
    const busca = buscarPessoas(s, nome);
    expect(busca.lista.map((l) => l.uid)).toContain(uid);
    expect(busca.semNome).toBeGreaterThan(0);
    expect(s.pessoas.vivos).toBe(0);
    trazerPovo(s, m.grupo[q]);
    expect(s.pessoas.nomes[s.pessoas.indiceDoUid(uid)]).toBe(nome);
  });

  it('os marcados seguem vivendo por inteiro mesmo longe', () => {
    const s = mundo(CHEIA * 2);
    const povos = s.grupos.filter((g) => g.ativo);
    const olhado = povos.reduce((a, g) => (g.x > a.x ? g : a));
    const outro = povos.reduce((a, g) => (g.x < a.x ? g : a));
    const uid = s.pessoas.uid[s.membros[outro.id][0]];
    s.marcados.add(uid);
    s.olhar = { x: olhado.x, z: olhado.z, raio: 0 };
    for (let k = 0; k < 60; k++) s.arrumarMultidao();
    expect(s.multidao.total).toBeGreaterThan(0);
    expect(s.pessoas.indiceDoUid(uid)).toBeGreaterThanOrEqual(0);
  });
});
