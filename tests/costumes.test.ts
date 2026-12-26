import { beforeAll, describe, expect, it } from 'vitest';
import { lerEfeito } from '../src/ideias/nomes';
import { interpretar } from '../src/ia/julgamento';
import { SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { BASE_COSTUME, Bem, Co, COSTUMES, N_COSTUMES, N_FEITOS, N_PRONTOS } from '../src/shared/costumes';
import type { ConfigMundo } from '../src/shared/tipos';
import {
  adotar,
  costumesDe,
  costumesDiarios,
  costumesDoPovo,
  inspirar,
  jeitoDe,
  mostrar,
  ousa,
  praticar,
  recusa,
  recusar,
  recusamJuntos,
  repartir,
  segue,
  tomarOficio,
} from '../src/sim/cultura/costumes';
import { fechar } from '../src/sim/ia/acoes/costumes';
import { guardarPovo, trazerPovo } from '../src/sim/multidao/trazer';
import { N_ACOES } from '../src/sim/pessoas/pessoas';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

let terra: Terra;
beforeAll(() => {
  terra = carregarTerra();
});
const config: ConfigMundo = {
  nome: 'T',
  semente: 'costumes',
  tipoTerreno: 'terra',
  abundancia: 0.6,
  populacao: 60,
  lugar: { lat: 34, lon: 42 },
};
const novo = () => new Simulacao(config, terra);
const traco = (s: Simulacao, i: number, t: T, v: number) => {
  s.pessoas.tracos[i * N_TRACOS + t] = v;
};
/** Deixa a pessoa com (ou contra) o jeito que um costume pede. */
const gostar = (s: Simulacao, i: number, co: Co, gosta = true) => {
  for (const t of COSTUMES[co].puxa) traco(s, i, t, gosta ? 0.95 : 0.05);
  for (const t of COSTUMES[co].freia) traco(s, i, t, gosta ? 0.05 : 0.95);
};
const bits = (...l: Co[]) => l.reduce((b, c) => b | (1 << c), 0);
/** Dois adultos do mesmo povo, lado a lado e que se gostam. */
function dupla(s: Simulacao): [number, number] {
  const p = s.pessoas;
  for (const g of s.gruposCheios) {
    const l = s.membros[g.id].filter((i) => p.idade[i] >= 18);
    if (l.length < 2) continue;
    const [a, b] = l;
    p.x[b] = p.x[a] + 1;
    p.z[b] = p.z[a];
    p.ajustarRelacao(a, p.uid[b], 0.5, 0.6, 0.2);
    p.ajustarRelacao(b, p.uid[a], 0.5, 0.6, 0.2);
    return [a, b];
  }
  throw new Error('ninguém');
}
const guardarTodos = (s: Simulacao) => {
  for (const g of [...s.gruposCheios]) guardarPovo(s, g.id);
};

describe('costumes', () => {
  it('ninguém nasce com costume nenhum', () => {
    const s = novo();
    expect(s.pessoas.segue.some((v) => v !== 0)).toBe(false);
    expect(s.grupos.every((g) => !g.costumes)).toBe(true);
    // E o que cada um pede existe antes dele, sem voltas.
    const fundo = (c: Co, n = 0): number =>
      n > N_COSTUMES ? n : Math.max(n, ...COSTUMES[c].requer.map((r) => fundo(r, n + 1)));
    for (let c = 0; c < N_COSTUMES; c++) expect(fundo(c)).toBeLessThan(N_COSTUMES);
  });

  it('quem inventa entra na linha do tempo e na história do mundo', () => {
    const s = novo();
    const [a, b] = dupla(s);
    expect(adotar(s, a, Co.Historias, 'contou uma história', true)).toBe(true);
    expect(adotar(s, a, Co.Historias, 'contou uma história', true)).toBe(false);
    adotar(s, b, Co.Historias, 'aprendeu');
    const l = s.descobertas().filter((d) => d.costume);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({
      nome: COSTUMES[Co.Historias].nome,
      uid: s.pessoas.uid[a],
      tipo: 'descoberta',
    });
    expect(l[0].fracao).toBeGreaterThan(0);
    expect(s.diario.eventos.filter((e) => e.tipo === 'costume' && /antes/.test(e.texto))).toHaveLength(1);
    expect(s.anotarNaLinha(BASE_COSTUME + Co.Historias, b)).toBe('');
  });

  it('um mostra e o outro decide conforme o jeito dele', () => {
    const s = novo();
    const [a] = dupla(s);
    let [sim, nao] = [0, 0];
    for (let k = 0; k < 40; k++) {
      s.pessoas.segue[a] = bits(Co.Presente);
      s.pessoas.recusa[a] = 0;
      gostar(s, a, Co.Troca);
      mostrar(s, a, Co.Troca, 'Ana');
      if (segue(s, a, Co.Troca)) sim++;
      s.pessoas.segue[a] = bits(Co.Presente);
      gostar(s, a, Co.Troca, false);
      mostrar(s, a, Co.Troca, 'Ana');
      if (recusa(s, a, Co.Troca)) nao++;
    }
    expect(sim).toBeGreaterThan(35);
    expect(nao).toBeGreaterThan(35);
    // Sem entender o que vem antes, não dá para copiar.
    s.pessoas.segue[a] = s.pessoas.recusa[a] = 0;
    gostar(s, a, Co.Dinheiro);
    mostrar(s, a, Co.Dinheiro, 'Ana', 1);
    expect(s.pessoas.segue[a] | s.pessoas.recusa[a]).toBe(0);
  });

  it('numa troca as coisas mudam de mãos e nada se cria', () => {
    const s = novo();
    const p = s.pessoas;
    const [a, b] = dupla(s);
    p.segue[a] = p.segue[b] = bits(Co.Presente, Co.Troca);
    p.recusa[a] = p.recusa[b] = bits(Co.Fiado, Co.Dinheiro);
    p.estoque[a * N_PRONTOS + Bem.Pote] = 1;
    p.estoque[b * N_PRONTOS + Bem.Cesto] = 1;
    p.posses.fill(0, a * N_FEITOS, (a + 1) * N_FEITOS);
    p.posses.fill(0, b * N_FEITOS, (b + 1) * N_FEITOS);
    expect(fechar(s, a, b, false)).toBe(true);
    expect(p.estoque[a * N_PRONTOS + Bem.Pote] + p.estoque[b * N_PRONTOS + Bem.Cesto]).toBe(0);
    expect(p.posses[b * N_FEITOS + Bem.Pote]).toBeGreaterThan(0);
    expect(p.posses[a * N_FEITOS + Bem.Cesto]).toBeGreaterThan(0);
  });

  it('dinheiro só passa de mão entre quem aceita; quem recusa não vende por ele', () => {
    const s = novo();
    const p = s.pessoas;
    const [a, b] = dupla(s);
    const preparar = () => {
      p.segue[a] = p.segue[b] = bits(Co.Presente, Co.Troca, Co.Feira, Co.Dinheiro);
      p.recusa[a] = p.recusa[b] = bits(Co.Fiado);
      p.estoque.fill(0, a * N_PRONTOS, (a + 1) * N_PRONTOS);
      p.estoque.fill(0, b * N_PRONTOS, (b + 1) * N_PRONTOS);
      p.estoque[a * N_PRONTOS + Bem.Pote] = 1;
      p.posses.fill(0, b * N_FEITOS, (b + 1) * N_FEITOS);
      p.contas[a] = 0;
      p.contas[b] = 30;
      p.carregando[a] = p.carregando[b] = 0;
      p.comida[a] = p.comida[b] = 90;
      s.grupos[p.bando[a]].moeda = 0;
    };
    preparar();
    expect(fechar(s, a, b, false)).toBe(true);
    expect(p.contas[a]).toBeGreaterThan(0);
    expect(p.contas[a] + p.contas[b]).toBe(30);
    preparar();
    p.segue[a] &= ~bits(Co.Dinheiro);
    p.recusa[a] |= bits(Co.Dinheiro);
    expect(fechar(s, a, b, false)).toBe(false);
    expect(p.contas[b]).toBe(30);
    expect(p.estoque[a * N_PRONTOS + Bem.Pote]).toBe(1);
  });

  it('com fome, quem recusava dinheiro pode ceder, e muda um pouco por dentro', () => {
    const s = novo();
    const p = s.pessoas;
    const [a] = dupla(s);
    const g = s.membros[p.bando[a]];
    for (const i of g) p.segue[i] = bits(Co.Presente, Co.Troca, Co.Feira, Co.Dinheiro);
    p.segue[a] = bits(Co.Presente, Co.Troca, Co.Feira);
    p.recusa[a] = bits(Co.Dinheiro);
    traco(s, a, T.Teimosia, 0.9);
    traco(s, a, T.Conformismo, 0);
    p.comida[a] = 90;
    for (let k = 0; k < 60; k++) costumesDiarios(s);
    expect(recusa(s, a, Co.Dinheiro)).toBe(true);
    p.comida[a] = 10;
    for (let k = 0; k < 80 && recusa(s, a, Co.Dinheiro); k++) costumesDiarios(s);
    expect(segue(s, a, Co.Dinheiro)).toBe(true);
    expect(p.traco(a, T.Teimosia)).toBeLessThan(0.9);
  });

  it('o que ninguém pratica se perde, e o mundo registra', () => {
    const s = novo();
    const p = s.pessoas;
    const [a] = dupla(s);
    const g = p.bando[a];
    for (const i of s.membros[g]) p.segue[i] = 0;
    adotar(s, a, Co.Historias, 'contou', true);
    praticar(s, g, Co.Historias);
    costumesDiarios(s);
    expect(segue(s, a, Co.Historias)).toBe(true);
    s.tempo += 4 * SEGUNDOS_POR_ANO;
    for (let k = 0; k < 2000 && s.membros[g].some((i) => segue(s, i, Co.Historias)); k++) costumesDiarios(s);
    expect(s.membros[g].some((i) => segue(s, i, Co.Historias))).toBe(false);
  });

  it('a herança vai para os filhos só onde é costume', () => {
    const s = novo();
    const p = s.pessoas;
    const [a, b] = dupla(s);
    p.filhos[a] = [p.uid[b]];
    p.parceiro[a] = 0;
    p.contas[a] = 7;
    repartir(s, a);
    expect(p.contas[a] + p.contas[b]).toBe(0);
    p.contas[a] = 7;
    p.segue[a] = bits(Co.Meu, Co.Heranca);
    repartir(s, a);
    expect(p.contas[b]).toBe(7);
  });

  it('a voz só inspira: a pessoa tenta primeiro o que vem antes', () => {
    const s = novo();
    const [a] = dupla(s);
    inspirar(s, a, Co.Dinheiro);
    expect(segue(s, a, Co.Dinheiro)).toBe(false);
    expect(ousa(s, a, Co.Presente)).toBe(true);
    s.pessoas.segue[a] = bits(Co.Presente, Co.Troca, Co.Feira);
    inspirar(s, a, Co.Dinheiro);
    expect(ousa(s, a, Co.Dinheiro)).toBe(true);
    expect(lerEfeito('o:Dinheiro o:Escola').costumes).toEqual([Co.Dinheiro, Co.Escola]);
    expect(() => lerEfeito('o:Celular')).toThrow();
  });

  it('a IA também pode sugerir costumes', () => {
    const bruto = {
      veredito: 'aceitou',
      pensamento: 'Pode ser.',
      crenca: 'Quem dá o que sobra recebe o que falta',
      forca: 'forte',
      crencas: [],
      acoes: [],
      tracos: [],
      conhecimentos: ['Troca', 'Ceramica', 'Teletransporte'],
    };
    const j = interpretar(bruto, 'troquem o que sobra', () => null);
    expect(j.ideia.efeito.costumes).toEqual([Co.Troca]);
    expect(j.ideia.efeito.conhecimentos).toHaveLength(1);
  });

  it('o painel conta ofício, costumes e o motivo de quem recusa', () => {
    const s = novo();
    const p = s.pessoas;
    const [a, b] = dupla(s);
    p.segue[a] = bits(Co.Presente, Co.Troca, Co.Oficio);
    recusar(s, a, Co.Dinheiro);
    recusar(s, b, Co.Dinheiro);
    tomarOficio(s, a, Bem.Pote);
    const d = costumesDe(s, a);
    expect(d.oficio).not.toBe('');
    expect(d.costumes.segue).toHaveLength(3);
    expect(d.costumes.recusa[0].motivo).toBe(COSTUMES[Co.Dinheiro].recusa);
    const g = s.grupos[p.bando[a]];
    g.costumes |= bits(Co.Dinheiro);
    expect(recusamJuntos(s, a, b)).toBe(1);
    expect(costumesDoPovo(s, g).oficios).toContain('potes');
    expect(jeitoDe(s, a, Co.Troca)).toBeGreaterThanOrEqual(0);
  });

  it('ir para longe e voltar não muda os costumes de ninguém', () => {
    const s = novo();
    const p = s.pessoas;
    const [a] = dupla(s);
    const g = p.bando[a];
    const uid = p.uid[a];
    p.segue[a] = bits(Co.Presente, Co.Troca, Co.Oficio);
    p.recusa[a] = bits(Co.Dinheiro);
    p.contas[a] = 12;
    tomarOficio(s, a, Bem.Cesto);
    guardarPovo(s, g);
    trazerPovo(s, g);
    const i = p.indiceDoUid(uid);
    expect([p.segue[i], p.recusa[i], p.contas[i], p.oficio[i]]).toEqual([
      bits(Co.Presente, Co.Troca, Co.Oficio),
      bits(Co.Dinheiro),
      12,
      Bem.Cesto + 1,
    ]);
  });

  it('longe da câmera os costumes também nascem, se espalham e são recusados', () => {
    const s = novo();
    for (let i = 0; i < s.pessoas.usados; i++) for (let k = 0; k < 9; k++) s.pessoas.aprender(i, k);
    guardarTodos(s);
    for (let k = 0; k < (25 * SEGUNDOS_POR_ANO) / 1; k += 10) s.passo(100);
    const m = s.multidao;
    expect(s.populacao).toBeGreaterThan(0);
    let [seguem, recusam] = [0, 0];
    for (const r of m.resumos.values())
      for (const q of r.gente) {
        seguem |= m.segue[q];
        recusam |= m.recusa[q];
      }
    expect(seguem).not.toBe(0);
    expect(recusam).not.toBe(0);
  });
});

describe('mundos salvos e costumes', () => {
  it('salvar e abrir continua igual', () => {
    const s = novo();
    const p = s.pessoas;
    for (let i = 0; i < p.usados; i++) if (p.idade[i] > 15) p.segue[i] = bits(Co.Presente, Co.Troca);
    for (let k = 0; k < 600; k++) s.passo(5);
    const t = restaurar(config, structuredClone(fotografar(s)), terra);
    for (let k = 0; k < 300; k++) {
      s.passo(5);
      t.passo(5);
    }
    expect(t.pessoas.x).toEqual(s.pessoas.x);
    expect(t.pessoas.segue).toEqual(s.pessoas.segue);
    expect(t.pessoas.estoque).toEqual(s.pessoas.estoque);
    expect(t.rng.real()).toBe(s.rng.real());
  });

  it('um mundo de antes abre, e as ideias antigas não travam ninguém', () => {
    const s = novo();
    s.ideias.set(40, {
      crenca: 40,
      texto: 'x',
      acoes: new Float32Array(N_ACOES),
      base: [],
      conhecimentos: [],
      crentes: new Set(),
      contagio: 1,
    } as never);
    const foto = structuredClone(fotografar(s)) as unknown as {
      pessoas: Record<string, unknown>;
      ideias: Map<number, { acoes: Float32Array }>;
    };
    for (const c of [
      'segue',
      'recusa',
      'vontade',
      'oficio',
      'mestre',
      'pratica',
      'posses',
      'estoque',
      'contas',
    ])
      delete foto.pessoas[c];
    foto.ideias.get(40)!.acoes = new Float32Array(50);
    const t = restaurar(config, foto as never, terra);
    expect(t.ideias.get(40)!.acoes).toHaveLength(N_ACOES);
    t.tempo += SEGUNDOS_POR_DIA;
    for (let k = 0; k < 400; k++) t.passo(5);
    expect([...t.pessoas.pesoAcao].some(Number.isNaN)).toBe(false);
  });
});
