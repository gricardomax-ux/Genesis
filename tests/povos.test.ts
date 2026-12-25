import { beforeAll, describe, expect, it } from 'vitest';
import { SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { dist } from '../src/sim/mundo/geo';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import { ANO_DOS_POVOS, type Parte, parteDoMundo } from '../src/sim/social/povos';
import { paraMapa, type Terra } from '../src/terra/dados';
import type { ConfigMundo } from '../src/shared/tipos';
import { carregarTerra } from './carregar-terra';

const config = (lat: number, lon: number, populacao = 60): ConfigMundo => ({
  nome: 'T',
  semente: '7',
  tipoTerreno: 'terra',
  abundancia: 0.5,
  populacao,
  lugar: { lat, lon },
});

/** Leva o mundo para a véspera do dia `dias` do ano 100 e vive até o dia virar. */
function ateOAno100(s: Simulacao, dias = 0): void {
  s.tempo = (ANO_DOS_POVOS - 1) * SEGUNDOS_POR_ANO + dias * SEGUNDOS_POR_DIA - 3;
  for (let k = 0; k < 10; k++) s.passo(5);
}

function gentePorParte(s: Simulacao): Record<Parte, number> {
  const n = { americas: 0, australia: 0, velho: 0 };
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++) if (p.vivo[i]) n[parteDoMundo(p.x[i], p.z[i])]++;
  return n;
}

const surgidos = (s: Simulacao) => s.diario.eventos.filter((e) => e.tipo === 'povo');

describe('povos do ano 100', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
  });

  it('sabe em que parte do mundo fica cada lugar', () => {
    const parte = (lat: number, lon: number) => {
      const p = paraMapa(lat, lon);
      return parteDoMundo(p.x, p.z);
    };
    for (const [lat, lon] of [
      [65, -165],
      [40, -100],
      [-50, -70],
      [-8, -36],
    ])
      expect(parte(lat, lon)).toBe('americas');
    for (const [lat, lon] of [
      [66, 179],
      [66, -171],
      [5, 36],
      [51, 0],
      [35, 138],
      [15, -16],
    ])
      expect(parte(lat, lon)).toBe('velho');
    expect(parte(-25, 134)).toBe('australia');
  });

  it('América e Austrália vazias ganham povos no ano 100, uma vez só, e eles vivem', () => {
    const s = new Simulacao(config(5.4, 36.2), terra);
    s.tempo = (ANO_DOS_POVOS - 2) * SEGUNDOS_POR_ANO - 3;
    for (let k = 0; k < 10; k++) s.passo(5);
    expect(surgidos(s)).toHaveLength(0);
    ateOAno100(s);
    const n = gentePorParte(s);
    expect(n.americas).toBeGreaterThan(200);
    expect(n.australia).toBeGreaterThan(100);
    expect(surgidos(s)).toHaveLength(2);
    expect(surgidos(s)[0].texto).toMatch(
      /^Surgiram povos na América, .*nas planícies do norte, .* e nos campos do sul\. São \d+ pessoas\.$/,
    );
    // Todos em terra firme, perto do seu acampamento e de água doce.
    const p = s.pessoas;
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      const g = s.grupos[p.bando[i]];
      expect(dist(p.x[i], p.z[i], g.x, g.z)).toBeLessThan(400);
      expect(s.nav.passavel(p.x[i], p.z[i])).toBe(true);
      expect(s.campoAgua.distanciaEm(g.x, g.z)).toBeLessThan(500);
      expect(g.nome).not.toBe('');
      expect(p.historico[i].length).toBeGreaterThan(0);
    }
    // Vinte dias depois a maioria continua viva, e ninguém mais apareceu.
    for (let k = 0; k < 20 * 600; k += 1) s.passo(10);
    const m = gentePorParte(s);
    expect(m.americas).toBeGreaterThan(n.americas * 0.85);
    expect(m.australia).toBeGreaterThan(n.australia * 0.75);
    expect(surgidos(s)).toHaveLength(2);
  }, 60000);

  it('onde já vive gente ninguém aparece, e a regra se inverte para quem começou na América', () => {
    const s = new Simulacao(config(19, -99), terra);
    ateOAno100(s);
    const n = gentePorParte(s);
    expect(n.americas).toBeLessThanOrEqual(62);
    expect(n.velho).toBeGreaterThan(200);
    expect(n.australia).toBeGreaterThan(100);
    expect(surgidos(s).some((e) => e.texto.includes('América'))).toBe(false);
  }, 30000);

  it('mundo salvo depois do ano 100 não ganha povos de novo; mundo antigo ganha ao ser aberto', () => {
    const s = new Simulacao(config(5.4, 36.2), terra);
    ateOAno100(s);
    const aberto = restaurar(s.config, structuredClone(fotografar(s)), terra);
    ateOAno100(aberto, 3);
    expect(surgidos(aberto)).toHaveLength(2);
    // Quem salvou no ano 130, antes desta versão, não tem a marca.
    const velho = new Simulacao(config(5.4, 36.2), terra);
    velho.tempo = 130 * SEGUNDOS_POR_ANO;
    const foto = structuredClone(fotografar(velho));
    delete foto.povosSurgidos;
    const v = restaurar(velho.config, foto, terra);
    v.tempo += SEGUNDOS_POR_DIA - 3;
    for (let k = 0; k < 10; k++) v.passo(5);
    expect(surgidos(v)).toHaveLength(2);
  }, 30000);
});

describe('muita gente', () => {
  let terra: Terra;
  beforeAll(() => {
    terra = carregarTerra();
  });

  it('abre um mundo salvo quando o limite era de 1024 pessoas', () => {
    const s = new Simulacao(config(5.4, 36.2, 100), terra);
    for (let k = 0; k < 200; k++) s.passo(5);
    const p = s.pessoas;
    const foto = structuredClone(fotografar(s));
    // Refaz a foto como era: todos os arrays com 1024 lugares, o limite e a busca por uid guardados.
    const gente = foto.pessoas as Record<string, unknown>;
    const esticar = (o: Record<string, unknown>, k: string) => {
      const v = o[k] as Float32Array;
      const novo = new (v.constructor as Float32ArrayConstructor)((v.length / p.usados) * 1024);
      novo.set(v);
      o[k] = novo;
    };
    for (const k of Object.keys(gente)) if (ArrayBuffer.isView(gente[k])) esticar(gente, k);
    for (const k of ['calorAlvo', 'vizinhosPerto', 'ultimoParto', 'cama']) esticar(foto, k);
    gente.cap = 1024;
    gente.mapaUid = new Map([[1, 0]]);
    const v = restaurar(s.config, foto, terra);
    expect(v.pessoas.cap).toBe(p.cap);
    expect(v.pessoas.cap).toBeGreaterThan(1024);
    for (let i = 0; i < p.usados; i++) {
      expect(v.pessoas.x[i]).toBe(p.x[i]);
      expect(v.pessoas.indiceDoUid(p.uid[i])).toBe(p.vivo[i] ? i : -1);
    }
    expect(v.pessoas.tracos).toEqual(p.tracos);
    expect(v.pessoas.relUid).toEqual(p.relUid);
    // E segue igual ao original.
    for (let k = 0; k < 300; k++) {
      s.passo(5);
      v.passo(5);
    }
    expect(v.pessoas.x).toEqual(p.x);
    expect(v.pessoas.vivos).toBe(p.vivos);
  }, 30000);

  it('mil e quinhentas pessoas vivem, e as longe da câmera vivem o mesmo tempo que as de perto', () => {
    const s = new Simulacao(config(5.4, 36.2, 1500), terra);
    const p = s.pessoas;
    expect(p.vivos).toBe(1500);
    const [uid, idade] = [p.uid[0], p.idade[0]];
    // A câmera olha outro continente: uns vivem em passos maiores, os outros em resumo.
    s.olhar = { x: 30000, z: 0, raio: 0 };
    for (let k = 0; k < 1200; k++) s.passo(4);
    const [i, q] = [p.indiceDoUid(uid), s.multidao.registro(uid)];
    const agora = i >= 0 ? p.idade[i] : (s.tempo - s.multidao.nasc[q]) / SEGUNDOS_POR_ANO;
    expect(agora - idade).toBeCloseTo((1200 * 0.4) / SEGUNDOS_POR_ANO, 3);
    expect(s.populacao).toBeGreaterThan(1480);
    expect(p.vivos).toBeGreaterThan(300);
    expect(s.multidao.total).toBeGreaterThan(800);
    let com = 0;
    for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.agua[i] > 15) com++;
    expect(com).toBeGreaterThan(p.vivos * 0.95);
  }, 40000);
});
