import { beforeAll, describe, expect, it } from 'vitest';
import { LUGARES, lugarDe } from '../src/shared/lugares';
import { codigo, naMalha, QU, QV } from '../src/shared/tracado';
import { K } from '../src/sim/cultura/conhecimentos';
import { faltaLugar } from '../src/sim/cidade';
import { lugarDaRoca } from '../src/sim/mundo/campos';
import { TipoConstrucao as T } from '../src/sim/mundo/construcoes';
import { comprimento, estradasDiarias, type Via } from '../src/sim/mundo/estradas';
import { dist } from '../src/sim/mundo/geo';
import {
  abrirSitio,
  acessos,
  CAIS,
  fundo,
  lado,
  lugarDoTrapiche,
  portaoDe,
  sitioLivre,
  vagaNoCais,
} from '../src/sim/mundo/sitios';
import { acharLote, avancarCidade, cidadeEm, tracadoDe } from '../src/sim/mundo/urbe';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import { carregarTerra } from './carregar-terra';

const TUDO = Array.from({ length: 84 }, (_, k) => k as K);

describe('o que precisa de rua, estrada ou cais', () => {
  let s: Simulacao;
  let g = 0;

  beforeAll(() => {
    s = new Simulacao(
      {
        nome: 'T',
        semente: '7',
        tipoTerreno: 'terra',
        abundancia: 0.5,
        populacao: 150,
        lugar: { lat: 46, lon: 2 },
      },
      carregarTerra(),
    );
    g = [...s.grupos].sort((a, b) => s.tamanho(b.id) - s.tamanho(a.id))[0].id;
    s.grupos[g].aldeia = true;
    s.grupos[g].fora = 1500;
    for (const i of s.membros[g]) for (const k of TUDO) s.pessoas.aprender(i, k);
    for (let n = 0; n < 8; n++)
      avancarCidade(s, g, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes: 10 });
  });

  it('indústria só em quarteirão de indústria, e nele nada mais', () => {
    const t = tracadoDe(s, g)!;
    expect(t.industria?.length ?? 0).toBeGreaterThan(0);
    const quadra = (o: { x: number; z: number }) => {
      const [u, v] = naMalha(t.malha, o.x, o.z);
      return codigo(Math.round(u / QU), Math.round(v / QV));
    };
    const fabrica = acharLote(s, g, T.Fabrica, 6);
    expect(fabrica).not.toBeNull();
    expect(t.industria).toContain(quadra(fabrica!));
    const casa = acharLote(s, g, T.Sobrado, 4);
    if (casa) expect(t.industria).not.toContain(quadra(casa));
  });

  it('sem ruas, estrada nem cais ninguém pensa em erguer essas coisas', () => {
    const quer = (urbana: boolean, cabem: number) => {
      const tem = new Map<number, number>();
      const l: number[] = [];
      for (let n = 0; n < 400; n++) {
        const t = faltaLugar(
          () => true,
          5000,
          (q) => tem.get(q) ?? 0,
          () => cabem,
          urbana,
        );
        if (t < 0) break;
        tem.set(t, (tem.get(t) ?? 0) + 1);
        l.push(t);
      }
      return l.map((t) => lugarDe(t)!);
    };
    expect(quer(false, 9).filter((l) => l.industria || l.pedeRuas)).toEqual([]);
    expect(quer(true, 0).filter((l) => l.fora || l.naAgua)).toEqual([]);
    expect(quer(true, 9).some((l) => l.industria)).toBe(true);
    expect(quer(true, 9)[0].fora).toBeDefined();
  });

  it('a mina e a usina só têm lugar quando a estrada até o portão fica pronta', () => {
    for (const tipo of [T.Mina, T.UsinaNuclear]) {
      expect(sitioLivre(s, g, tipo)).toBeNull();
      expect(abrirSitio(s, g, tipo)).toBe(true);
      expect(sitioLivre(s, g, tipo)).toBeNull();
      const v = acessos(s).find((q) => q.sitio!.tipo === tipo)!;
      v.feito = 1;
      const o = sitioLivre(s, g, tipo)!;
      expect(o).not.toBeNull();
      const [x, z] = portaoDe(v.sitio!);
      const n = v.pts.length;
      expect(dist(v.pts[n - 2], v.pts[n - 1], x, z)).toBeLessThan(2);
      expect(cidadeEm(s, o.x, o.z, lugarDe(tipo)!.raio)).toBeLessThan(0);
      expect(comprimento(v)).toBeLessThanOrEqual(900);
    }
  });

  it('dois lugares nunca ficam um em cima do outro', () => {
    for (let n = 0; n < 6; n++) abrirSitio(s, g, n % 2 ? T.Mina : T.TorreDePetroleo);
    const l = acessos(s).map((v) => v.sitio!);
    expect(l.length).toBeGreaterThan(3);
    for (const a of l)
      for (const b of l)
        if (a !== b)
          expect(dist(a.x, a.z, b.x, b.z)).toBeGreaterThan(lugarDe(a.tipo)!.raio + lugarDe(b.tipo)!.raio);
  });

  it('o lugar guardado não é tomado por outra coisa', () => {
    const o = acessos(s)[0].sitio!;
    expect(s.cabe(T.Casa, o.x, o.z)).toBe(false);
    expect(s.cabe(o.tipo, o.x, o.z)).toBe(true);
  });

  it('as roças ficam uma ao lado da outra', () => {
    const l: { x: number; z: number }[] = [];
    for (let n = 0; n < 8; n++) {
      const o = lugarDaRoca(s, g);
      if (!o) break;
      s.construcoes.criar(T.Roca, o.x, o.z, g, 0, o.rot);
      l.push(o);
    }
    expect(l.length).toBe(8);
    for (const a of l)
      expect(Math.min(...l.filter((b) => b !== a).map((b) => dist(a.x, a.z, b.x, b.z)))).toBeLessThan(9);
  });

  it('barco grande só encosta em cais, com água funda embaixo', () => {
    for (const tipo of [T.Veleiro, T.Caravela, T.Cargueiro]) {
      expect(CAIS[tipo]).toBeDefined();
      expect(vagaNoCais(s, g, tipo)).toBeNull();
    }
    const cais = s.grupos.map((q) => (q.ativo ? lugarDoTrapiche(s, q.id) : null)).find((q) => q);
    if (!cais) return;
    s.construcoes.criar(T.Trapiche, cais.x, cais.z, g, 0, cais.rot);
    const v = vagaNoCais(s, g, T.Veleiro);
    if (v) expect(fundo(s, v[0], v[1])).toBeGreaterThan(0);
    expect(fundo(s, ...lado(cais, 0, 13))).toBeGreaterThanOrEqual(5);
  });

  it('o mundo salvo de antes perde as obras soltas no mato e os navios do rio', () => {
    const { x, z } = s.grupos[g];
    s.construcoes.criar(T.Siderurgica, x + 420, z, 1, 0, 0);
    s.construcoes.criar(T.Caravela, x + 430, z + 60, g, 0, 0);
    const foto = structuredClone(fotografar(s));
    foto.vias = (foto.vias as Via[]).filter((v) => !v.sitio);
    delete (foto as { comAcessos?: number }).comAcessos;
    const v = restaurar(s.config, foto, carregarTerra());
    const c = v.construcoes;
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k]) continue;
      const l = LUGARES.find((q) => q.tipo === c.oQueE(k));
      if (l?.fora)
        expect(acessos(v).some((a) => dist(a.sitio!.x, a.sitio!.z, c.x[k], c.z[k]) < 5)).toBe(true);
      expect(c.oQueE(k)).not.toBe(T.Caravela);
      if (l?.industria) expect(v.grupos[c.grupo[k]].tracado).toBeTruthy();
    }
  });

  it('a estrada de acesso continua no mundo salvo, e dias passam sem erro', () => {
    const v = restaurar(s.config, structuredClone(fotografar(s)), carregarTerra());
    expect(acessos(v).length).toBe(acessos(s).length);
    for (let n = 0; n < 60; n++) {
      v.tempo += 600;
      estradasDiarias(v);
    }
    expect(acessos(v).filter((a) => a.feito >= 1).length).toBeGreaterThan(0);
  });
});
