import { Co } from '../src/shared/costumes';
import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { fotografar, restaurar } from '../src/sim/salvar';
import { K } from '../src/sim/cultura/conhecimentos';
import { RAIO_CONSTRUCAO, TipoConstrucao } from '../src/sim/mundo/construcoes';
import { Trilhas } from '../src/sim/mundo/trilhas';
import { relacaoGrupos, type Grupo } from '../src/sim/social/grupos';
import { aldeiasNoMapa, descreverObras, parceirosDeTroca, rotinaAldeias } from '../src/sim/social/aldeias';
import { acabarGuerra, declararGuerra, emGuerra, rotinaGuerras } from '../src/sim/social/guerras';
import { SEGUNDOS_POR_ANO } from '../src/shared/calendario';
import { acimaDaAgua } from '../src/shared/terreno-util';
import type { ConfigMundo } from '../src/shared/tipos';

const config: ConfigMundo = {
  nome: 'T',
  semente: 'aldeias',
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 200,
};

/** Povo que já sabe viver da terra. */
const NEOLITICO = [
  K.Ferramenta,
  K.Fogo,
  K.Abrigo,
  K.Cabana,
  K.Lanca,
  K.Ceramica,
  K.Agricultura,
  K.Domesticacao,
  K.Casa,
  K.Celeiro,
];
function mundoNeolitico(semente: string): Simulacao {
  const s = new Simulacao({ ...config, semente });
  for (const k of NEOLITICO)
    for (let i = 0; i < s.pessoas.usados; i++) if (s.pessoas.idade[i] > 8) s.pessoas.aprender(i, k);
  return s;
}

/** Junta gente num grupo até ele ter n pessoas. */
function maiorGrupo(s: Simulacao, n: number): Grupo {
  const g = [...s.grupos].sort((a, b) => s.membros[b.id].length - s.membros[a.id].length)[0];
  for (let i = 0; i < s.pessoas.usados && s.membros[g.id].length < n; i++) {
    if (!s.pessoas.vivo[i] || s.pessoas.bando[i] === g.id) continue;
    s.membros[s.pessoas.bando[i]] = s.membros[s.pessoas.bando[i]].filter((j) => j !== i);
    s.pessoas.bando[i] = g.id;
    s.membros[g.id].push(i);
  }
  return g;
}

describe('aldeias', () => {
  it('um povo que ergue casas, planta e fica no lugar vira aldeia; sem casas, deixa de ser', () => {
    const s = new Simulacao(config);
    const g = maiorGrupo(s, 14);
    const casas = [0, 1].map((k) =>
      s.construcoes.criar(TipoConstrucao.Casa, g.x + 12 * (k ? 1 : -1), g.z, g.id, 0),
    );
    s.construcoes.criar(TipoConstrucao.Roca, g.x, g.z + 25, g.id, 50);
    rotinaAldeias(s);
    expect(g.aldeia).toBe(false); // Acabou de chegar ali.
    g.fundado = s.tempo - SEGUNDOS_POR_ANO * 1.5;
    rotinaAldeias(s);
    expect(g.aldeia).toBe(true);
    expect(g.nome).toMatch(/^Aldeia /);
    expect(aldeiasNoMapa(s).map((a) => a.nome)).toEqual([g.nome]);
    expect(descreverObras(s, g.id)).toEqual(['2 casas de barro', '1 roça']);
    for (const k of casas) s.construcoes.remover(k);
    rotinaAldeias(s);
    expect(g.aldeia).toBe(false);
    expect(g.nome).not.toMatch(/^Aldeia /);
  });

  it('a comida do acampamento passa para o celeiro, onde quase não estraga', () => {
    const s = new Simulacao(config);
    const g = s.grupos[0];
    const pilha = s.pilhaDoGrupo(g.id, true);
    s.construcoes.valor[pilha] = 500;
    const cel = s.construcoes.criar(TipoConstrucao.Celeiro, g.x + 10, g.z, g.id, 0);
    s.obraPronta(cel);
    expect(s.pilhaDoGrupo(g.id, true)).toBe(cel);
    expect(s.construcoes.valor[cel]).toBe(500);
    expect(s.construcoes.ativo[pilha]).toBe(0);
  });

  it('as trilhas aparecem onde muita gente pisa e o mato volta quando ninguém passa', () => {
    const t = new Trilhas(1600);
    for (let k = 0; k < 3000; k++) t.pisar(10, 10, 1);
    expect(t.desgaste(10, 10)).toBeGreaterThan(0.9);
    expect(t.desgaste(60, 60)).toBe(0);
    for (let d = 0; d < 120; d++) t.diario();
    expect(t.desgaste(10, 10)).toBe(0);
  });

  it('guerras têm começo e fim, e são esquecidas quando ninguém mais luta', () => {
    const s = new Simulacao(config);
    const [a, b] = s.grupos;
    b.x = a.x + 100;
    b.z = a.z;
    const w = declararGuerra(s, a.id, b.id, 'por rixas antigas');
    expect(emGuerra(s, b.id, a.id)).toBe(true);
    rotinaGuerras(s);
    expect(emGuerra(s, a.id, b.id)).toBe(true);
    w.ultimo = s.tempo - SEGUNDOS_POR_ANO * 2;
    rotinaGuerras(s);
    expect(emGuerra(s, a.id, b.id)).toBe(false);
    acabarGuerra(s, w); // Acabar duas vezes não quebra nada.
    expect(s.guerras.length).toBe(0);
  });

  it('um mundo salvo antes das aldeias abre e continua', () => {
    const a = new Simulacao(config);
    for (let k = 0; k < 600 * 3; k++) a.passo(10);
    const inteira = fotografar(a) as unknown as Record<string, unknown>;
    for (const campo of ['trilhas', 'guerras', 'ataques', 'trocas', 'negocios', 'viagens']) {
      expect(inteira).toHaveProperty(campo);
      delete inteira[campo];
    }
    for (const g of inteira.grupos as Partial<Grupo>[]) {
      delete g.aldeia;
      delete g.aldeiaDesde;
      delete g.ultimoAtaque;
      delete g.ataqueSofrido;
      delete g.potesAte;
    }
    const b = restaurar(config, inteira as unknown as ReturnType<typeof fotografar>);
    expect(b.grupos.every((g) => g.aldeia === false && Number.isFinite(g.ultimoAtaque))).toBe(true);
    for (let k = 0; k < 600 * 3; k++) b.passo(10);
    expect(b.pessoas.vivos).toBeGreaterThan(150);
  });
});

describe('povos vivendo da terra', () => {
  it('surgem casas, trocas e aldeias, sem nada em cima da água', () => {
    const s = mundoNeolitico('vizinhos');
    // Já trocam: sem ninguém que tenha inventado isso, poderia nem acontecer.
    s.pessoas.segue.fill((1 << Co.Presente) | (1 << Co.Troca));
    for (let d = 0; d < 40 * 5; d++) {
      for (let k = 0; k < 600; k++) s.passo(10);
    }
    const c = s.construcoes;
    let casas = 0;
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k] || (c.tipo[k] !== TipoConstrucao.Casa && c.tipo[k] !== TipoConstrucao.Celeiro))
        continue;
      casas++;
      const r = RAIO_CONSTRUCAO[c.tipo[k]] * 0.7;
      for (let q = 0; q < 8; q++) {
        const [x, z] = [c.x[k] + Math.sin(q * 0.785) * r, c.z[k] + Math.cos(q * 0.785) * r];
        expect(acimaDaAgua(s.terreno, x, z)).toBeGreaterThan(0);
      }
    }
    expect(casas).toBeGreaterThan(5);
    expect(s.grupos.some((g) => g.ativo && g.aldeia)).toBe(true);
    expect((s.trilhas as Trilhas).quadro().some((v) => v > 100)).toBe(true);
    expect([...s.trocas.values()].some((h) => h.n > 0)).toBe(true);
    // Quem troca muito não fica se odiando à toa.
    const amigos = s.grupos.flatMap((g) => parceirosDeTroca(s, g.id).map((o) => relacaoGrupos(s, g.id, o)));
    if (amigos.length) expect(amigos.reduce((a, b) => a + b, 0) / amigos.length).toBeGreaterThan(-0.2);
    // O mundo com tudo isso salva e abre igual.
    const b = restaurar(s.config, fotografar(s));
    for (let k = 0; k < 600; k++) {
      s.passo(10);
      b.passo(10);
    }
    expect(fotografar(b)).toEqual(fotografar(s));
  }, 90000);
});
