import { beforeAll, describe, expect, it } from 'vitest';
import { interpretar } from '../src/ia/julgamento';
import { dist, usarGeometria } from '../src/sim/mundo/geo';
import { RAIO_TERRA } from '../src/sim/mundo/terra-chao';
import { plantarResolvida } from '../src/sim/cultura/ideias';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import type { ConfigMundo } from '../src/shared/tipos';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

const ilha: ConfigMundo = {
  nome: 'T',
  semente: 'ordens',
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 80,
};
const naTerra: ConfigMundo = {
  ...ilha,
  semente: '7',
  tipoTerreno: 'terra',
  populacao: 150,
  lugar: { lat: 5.4, lon: 36.2 },
};

/** Uma frase aceita, como a IA devolveria. */
function falar(s: Simulacao, i: number, ordem: Record<string, string>, mais = {}): void {
  const uid = s.pessoas.uid[i];
  const j = interpretar(
    {
      pensamento: 'Vou fazer isso.',
      veredito: 'aceitou',
      crenca: 'Devemos partir',
      forca: 'media',
      crencas: [],
      acoes: [],
      tracos: [],
      conhecimentos: [],
      alvo_nome: '',
      alvo_sentimento: 'nenhum',
      ordem: {
        acao: 'Nenhuma',
        quem: 'com_o_povo',
        direcao: 'tanto_faz',
        distancia: 'longe',
        prioridade: 'importante',
        duracao: 'uma_vez',
        ...ordem,
      },
      ...mais,
    },
    'frase',
    (n) => ({ alvoUid: Number(n) }),
  );
  plantarResolvida(s, j.ideia, { tipo: 'pessoa', uid }, j.veredito);
}

const andar = (s: Simulacao, dias: number) => {
  for (let k = 0; k < dias * 1200; k++) s.passo(5);
};
/** Um adulto do maior povo, que passa a liderar. */
function chefe(s: Simulacao): number {
  const p = s.pessoas;
  const g = [...s.grupos].sort((a, b) => s.membros[b.id].length - s.membros[a.id].length)[0];
  const i = s.membros[g.id].find((m) => p.idade[m] >= 20 && p.idade[m] < 40)!;
  g.lider = p.uid[i];
  g.lideranca = true;
  return i;
}

describe('ordens de Deus', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
  });

  it('o líder que aceita leva o povo para longe dos outros', () => {
    const s = new Simulacao(naTerra, terra);
    andar(s, 0.1);
    const i = chefe(s);
    const g = s.grupos[s.pessoas.bando[i]];
    const [x, z] = [g.x, g.z];
    const vizinho = () => {
      usarGeometria(RAIO_TERRA);
      return Math.min(
        ...s.grupos.filter((o) => o.ativo && o.id !== g.id).map((o) => dist(o.x, o.z, g.x, g.z)),
      );
    };
    const antes = vizinho();
    const uids = s.membros[g.id].map((m) => s.pessoas.uid[m]);
    falar(s, i, { tipo: 'mudar_de_lugar', direcao: 'longe_dos_outros_povos' });
    expect(s.detalhes(s.pessoas.uid[i])!.ordem?.texto).toBe('frase');
    andar(s, 8);
    const vivos = uids.map((u) => s.pessoas.indiceDoUid(u)).filter((m) => m >= 0);
    const la = vivos.filter((m) => dist(s.pessoas.x[m], s.pessoas.z[m], g.x, g.z) < 200);
      'longe',
      antes,
      vizinho(),
      dist(x, z, g.x, g.z),
      vivos.length,
      la.length,
      uids.length,
      s.tempo / 600,
    );
    expect(vizinho()).toBeGreaterThan(Math.max(700, antes * 2));
    expect(la.length).toBeGreaterThanOrEqual(vivos.length * 0.7);
    expect(vivos.length).toBeGreaterThanOrEqual(uids.length * 0.8);
  });

  it('respeita o rumo, e a viagem continua depois de salvar e abrir', () => {
    let s = new Simulacao(naTerra, terra);
    andar(s, 0.1);
    const i = chefe(s);
    const g = s.pessoas.bando[i];
    const z = s.grupos[g].z;
    falar(s, i, { tipo: 'mudar_de_lugar', direcao: 'sul', distancia: 'longe' });
    andar(s, 1);
    s = restaurar(naTerra, structuredClone(fotografar(s)), terra);
    expect(s.marchas.size).toBe(1);
    andar(s, 9);
    expect(s.grupos[g].z - z).toBeGreaterThan(800);
    expect(s.ordens.size).toBe(0);
  });

  it('quem não lidera convence os outros, ou parte só com quem topa', () => {
    const s = new Simulacao(naTerra, terra);
    andar(s, 0.1);
    const i = chefe(s);
    const j = s.membros[s.pessoas.bando[i]].find((m) => m !== i && s.pessoas.idade[m] >= 16)!;
    falar(s, j, { tipo: 'mudar_de_lugar', quem: 'sozinho', distancia: 'perto' });
    andar(s, 4);
    expect(s.pessoas.bando[j]).not.toBe(s.pessoas.bando[i]);
  });

  it('nos mapas antigos também se muda', () => {
    const s = new Simulacao(ilha);
    andar(s, 0.1);
    const i = chefe(s);
    const g = s.grupos[s.pessoas.bando[i]];
    const [x, z] = [g.x, g.z];
    falar(s, i, { tipo: 'mudar_de_lugar', distancia: 'perto' });
    andar(s, 4);
    expect(dist(x, z, g.x, g.z)).toBeGreaterThan(200);
  });

  it('faz a ação mandada e vai até quem a voz disse', () => {
    const s = new Simulacao(ilha);
    andar(s, 0.1);
    const p = s.pessoas;
    const i = chefe(s);
    falar(s, i, { tipo: 'fazer', acao: 'Cacar' });
    andar(s, 1);
    expect(s.ordens.size).toBe(0);
    expect(p.historico[i].some((h) => /cumpriu a ordem/.test(h))).toBe(true);
    const j = Array.from({ length: p.usados }, (_, k) => k).find(
      (k) => p.idade[k] > 18 && p.idade[k] < 40 && dist(p.x[k], p.z[k], p.x[i], p.z[i]) > 150,
    )!;
    falar(s, i, { tipo: 'ir_ate_alguem' }, { alvo_nome: String(p.uid[j]) });
    andar(s, 1.5);
    expect(p.historico[i].some((h) => /chegou até/.test(h))).toBe(true);
  });

  it('quem jura obedecer põe a voz acima de tudo; dúvida não vira ordem', () => {
    const s = new Simulacao(ilha);
    const i = chefe(s);
    falar(s, i, { tipo: 'nenhuma' }, { jura_obedecer: true });
    expect(s.ordens.size).toBe(0);
    expect(s.detalhes(s.pessoas.uid[i])!.devoto).toBe(true);
    falar(s, i, { tipo: 'fazer', acao: 'Construir', prioridade: 'quando_der' });
    expect(s.ordens.get(s.pessoas.uid[i])!.prioridade).toBe(2);
    falar(s, i + 1, { tipo: 'fazer', acao: 'Construir' }, { veredito: 'duvida' });
    expect(s.ordens.size).toBe(1);
    // Coisas de cada um não se mandam.
    falar(s, i, { tipo: 'fazer', acao: 'Acasalar' });
    expect(s.ordens.get(s.pessoas.uid[i])!.acao).not.toBe(19);
  });
});
