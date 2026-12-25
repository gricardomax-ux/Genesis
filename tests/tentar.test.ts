import { describe, expect, it } from 'vitest';
import { interpretar } from '../src/ia/julgamento';
import { codigoDaProva, Jeito } from '../src/shared/provas';
import { M, N_MATERIAIS } from '../src/shared/materiais';
import type { ConfigMundo } from '../src/shared/tipos';
import { CONHECIMENTOS, K } from '../src/sim/cultura/conhecimentos';
import { ENSAIOS, NO_CAMPO, proximaMeta, SO_ENTENDER } from '../src/sim/cultura/ensaios';
import { plantarResolvida } from '../src/sim/cultura/ideias';
import { deposito } from '../src/sim/obras';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';

const cfg: ConfigMundo = {
  nome: 'T',
  semente: 'tentar2',
  tipoTerreno: 'ilha',
  abundancia: 0.7,
  populacao: 80,
};
const NADA = {
  o_que: '',
  jeito: 'nenhum',
  material_1: 'nenhum',
  material_2: 'nenhum',
  funciona: false,
  erros: [],
  final: '',
};
const RODA = {
  o_que: 'Uma roda',
  jeito: 'bater',
  material_1: 'Galho',
  material_2: 'Pedra',
  funciona: true,
  erros: [
    { deu_errado: 'A roda partiu ao meio.', conserto: 'Vou cortar mais grossa.' },
    { deu_errado: 'Ela ficou torta.', conserto: 'Vou gastar a beirada na pedra.' },
  ],
  final: 'A roda girou e levou o peso sozinha.',
};

const julgado = (mais: object, texto = 'frase') =>
  interpretar(
    {
      pensamento: 'Vou tentar.',
      veredito: 'aceitou',
      crenca: 'Devemos tentar coisas novas',
      forca: 'media',
      crencas: [],
      acoes: [],
      tracos: [],
      conhecimentos: [],
      alvo_nome: '',
      alvo_sentimento: 'nenhum',
      ...mais,
    },
    texto,
    () => null,
  );

/** Um mundo com um adulto de cabeça boa e o monte do povo cheio. */
function preparar() {
  const s = new Simulacao(cfg);
  andar(s, 0.1);
  const p = s.pessoas;
  const g = [...s.grupos].sort((a, b) => s.membros[b.id].length - s.membros[a.id].length)[0];
  const i = s.membros[g.id].find((m) => p.idade[m] >= 18 && p.idade[m] < 35)!;
  const dep = deposito(s, g.id, true);
  for (let m = 0; m < N_MATERIAIS; m++) s.construcoes.mexer(dep, m, 40);
  for (const t of [T.Conscienciosidade, T.Teimosia, T.Curiosidade]) p.tracos[i * N_TRACOS + t] = 1;
  for (const j of s.membros[g.id]) {
    p.aprender(j, K.Fogo);
    p.aprender(j, K.Ferramenta);
  }
  return { s, p, i, g, uid: p.uid[i] };
}
function andar(s: Simulacao, dias: number, ate?: () => boolean): void {
  for (let k = 0; k < dias * 1200 && !ate?.(); k++) s.passo(5);
}
const falar = (s: Simulacao, uid: number, mais: object) => {
  const j = julgado(mais);
  plantarResolvida(s, j.ideia, { tipo: 'pessoa', uid }, j.veredito);
};
const historia = (s: Simulacao, uid: number) => s.pessoas.historico[s.pessoas.indiceDoUid(uid)].join('\n');

describe('ideias viram tentativas', () => {
  it('toda técnica tem como ser tentada, com erros que ensinam algo', () => {
    for (const { id } of CONHECIMENTOS) {
      if (SO_ENTENDER.includes(id) || NO_CAMPO.includes(id)) continue;
      const e = ENSAIOS[id]!;
      expect(e.provas.length).toBeGreaterThan(0);
      expect(e.erros.length).toBeGreaterThanOrEqual(2);
      for (const t of [e.certo, ...e.erros.flat()]) expect(t).toMatch(/^[A-ZÀ-Ú].{5,85}[.!]$/);
    }
  });

  it('começa pelo que falta saber antes', () => {
    const sabe = new Set<number>([K.Fogo]);
    expect(proximaMeta((k) => sabe.has(k), K.Cobre)).toBe(K.Cesto);
    sabe.add(K.Cesto).add(K.Ceramica);
    expect(proximaMeta((k) => sabe.has(k), K.Cobre)).toBe(K.Forno);
    sabe.add(K.Forno).add(K.Cobre);
    expect(proximaMeta((k) => sabe.has(k), K.Cobre)).toBe(-1);
  });

  it('a pessoa não aprende na hora: tenta, e o resultado fica na história dela', () => {
    const { s, p, i, uid } = preparar();
    falar(s, uid, { conhecimentos: ['Arco'] });
    const sabia = p.sabe(i, K.Arco);
    expect(sabia).toBe(false);
    expect(s.detalhes(uid)!.ordem?.situacao).toBe('Pensando em como fazer');
    andar(s, 12, () => !s.ordens.get(uid)?.passo);
    expect(historia(s, uid)).toMatch(/conseguiu o que a voz disse|desistiu depois de errar/);
  });

  it('cada erro fica com o povo, e a tentativa continua depois de salvar', () => {
    const { s, i, g, uid, p } = preparar();
    // Quem quase não aproveita o que vive erra mais.
    for (const t of [T.Curiosidade, T.Inteligencia, T.Criatividade]) p.tracos[i * N_TRACOS + t] = 0;
    p.aprender(i, K.Cesto);
    p.aprender(i, K.Ceramica);
    falar(s, uid, { conhecimentos: ['Forno'] });
    andar(s, 12, () => !!s.ordens.get(uid)?.licao || !s.ordens.get(uid)?.passo);
    const o = s.ordens.get(uid)!;
    expect(o.licao).toMatch(/→ Vou/);
    expect(Object.keys(s.grupos[g.id].errosVistos).length).toBeGreaterThan(0);
    const s2 = restaurar(cfg, structuredClone(fotografar(s)));
    expect(s2.ordens.get(uid)).toEqual(o);
    andar(s, 1);
    andar(s2, 1);
    expect(historia(s2, uid)).toBe(historia(s, uid));
  });

  it('testa a mistura que a voz pediu e vê o que acontece', () => {
    const { s, g, uid } = preparar();
    falar(s, uid, {
      tentativa: { ...NADA, jeito: 'misturar', material_1: 'Barro', material_2: 'Palha' },
    });
    andar(s, 6, () => !s.ordens.has(uid));
    expect(historia(s, uid)).toMatch(/fez o que a voz disse e viu: O barro com palha seca sem rachar/);
    expect(s.grupos[g.id].provas).toContain(codigoDaProva({ jeito: Jeito.Misturar, a: M.Barro, b: M.Palha }));
  });

  it('coisa nova que é possível uma hora sai; a impossível, a pessoa vê que não dá', () => {
    const { s, g, uid } = preparar();
    falar(s, uid, { tentativa: RODA });
    s.ordens.get(uid)!.prioridade = 2;
    andar(s, 12, () => !s.ordens.has(uid));
    expect(historia(s, uid)).toMatch(/conseguiu fazer uma roda|desistiu/);
    s.grupos[g.id].inventos = [];
    falar(s, uid, {
      tentativa: { ...RODA, o_que: 'asas para voar', funciona: false, final: 'Pulou com as asas e caiu.' },
    });
    andar(s, 12, () => !s.ordens.has(uid));
    expect(historia(s, uid)).not.toMatch(/conseguiu fazer asas/);
    expect(historia(s, uid)).toMatch(/tentou fazer asas para voar 2 vezes e viu que não dá|desistiu/);
  });

  it('falando com muita gente, uma pessoa de cada povo tenta', () => {
    const { s, p } = preparar();
    const { ideia } = julgado({ conhecimentos: ['Musica'] });
    const g0 = s.grupos[0];
    plantarResolvida(s, { ...ideia, forca: 0.1 }, { tipo: 'raio', x: g0.x, z: g0.z, r: 5000 });
    const povos = [...s.ordens]
      .filter(([, o]) => o.tipo === 'tentar')
      .map(([u]) => p.bando[p.indiceDoUid(u)]);
    expect(povos.length).toBeGreaterThan(1);
    expect(new Set(povos).size).toBe(povos.length);
  });

  it('confere o que a IA diz da tentativa', () => {
    const t = (v: unknown) => julgado({ tentativa: v }).ideia.tentar;
    expect(t(undefined)).toBeUndefined();
    expect(t(NADA)).toBeUndefined();
    expect(t({ ...NADA, jeito: 'por_no_fogo', material_1: 'PedraVerde', material_2: 'Galho' })).toEqual({
      prova: codigoDaProva({ jeito: Jeito.Fogo, a: M.Malaquita, b: -1 }),
    });
    expect(t({ ...NADA, jeito: 'explodir', material_1: 'Uranio' })).toBeUndefined();
    expect(t({ ...RODA, final: '' })).toBeUndefined();
    expect(t(RODA)?.invento).toMatchObject({ nome: 'uma roda', a: M.Galho, b: M.Pedra, possivel: true });
    expect(t({ ...RODA, erros: 'x' })?.invento?.erros).toEqual([]);
  });
});
