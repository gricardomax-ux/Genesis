import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { paraGlobo, paraMapa } from '../../terra/dados';
import { acharBerco } from '../mundo/terra-chao';
import type { Simulacao } from '../simulacao';

/** Em que ano as partes do mundo ainda vazias ganham seus povos. */
export const ANO_DOS_POVOS = 100;

export type Parte = 'americas' | 'australia' | 'velho';

/** Em que parte do mundo fica um ponto: a do outro lado de Bering, a Austrália ou o Velho Mundo. */
export function parteDoMundo(x: number, z: number): Parte {
  const { lat, lon } = paraGlobo(x, z);
  if (lon > -169 && lon < -30) return 'americas';
  if (lat < -10 && lat > -45 && lon > 110 && lon < 156) return 'australia';
  return 'velho';
}

/** Onde os povos aparecem em cada parte: perto de água doce, em terras boas de viver. */
const TERRAS: Record<Parte, { nome: string; lugares: { onde: string; lat: number; lon: number }[] }> = {
  americas: {
    nome: 'na América',
    lugares: [
      { onde: 'nas planícies do norte', lat: 38.5, lon: -92 },
      { onde: 'nos vales do México', lat: 19, lon: -99 },
      { onde: 'na beira da Amazônia', lat: -5, lon: -61 },
      { onde: 'nos campos do sul', lat: -31, lon: -59 },
    ],
  },
  australia: {
    nome: 'na Austrália',
    lugares: [
      { onde: 'no norte', lat: -15, lon: 131.5 },
      { onde: 'nos rios do sul', lat: -34.8, lon: 143 },
    ],
  },
  velho: {
    nome: 'do outro lado do mar',
    lugares: [
      { onde: 'na África', lat: 5.4, lon: 36.2 },
      { onde: 'no Oriente Médio', lat: 34, lon: 42 },
      { onde: 'na China', lat: 34.5, lon: 110 },
      { onde: 'na Europa', lat: 45, lon: 1 },
    ],
  },
};

/**
 * No começo do ano 100, cada parte do mundo em que ninguém chegou a viver ganha povos próprios.
 * Acontece uma vez só; onde já mora gente, nada aparece.
 */
export function surgirPovos(s: Simulacao): void {
  if (!s.globo || s.povosSurgidos || s.tempo < (ANO_DOS_POVOS - 1) * SEGUNDOS_POR_ANO) return;
  s.povosSurgidos = true;
  const p = s.pessoas;
  const habitadas = new Set<Parte>();
  for (let i = 0; i < p.usados; i++) if (p.vivo[i]) habitadas.add(parteDoMundo(p.x[i], p.z[i]));
  for (const g of s.multidao.resumos.keys()) habitadas.add(parteDoMundo(s.grupos[g].x, s.grupos[g].z));
  for (const parte of ['americas', 'australia', 'velho'] as const) {
    if (habitadas.has(parte)) continue;
    const { nome, lugares } = TERRAS[parte];
    const novos: number[] = [];
    const ondes: string[] = [];
    for (const { onde, lat, lon } of lugares) {
      const total = Math.min(s.rng.inteiro(60, 90), p.cap - p.vivos);
      if (total < 10) break;
      const m = paraMapa(lat, lon);
      novos.push(...s.semearGente(total, acharBerco(s.globo, m.x, m.z), true));
      ondes.push(onde);
    }
    if (!novos.length) break;
    const lista = ondes.length > 1 ? `${ondes.slice(0, -1).join(', ')} e ${ondes.at(-1)}` : ondes[0];
    s.evento(
      'povo',
      `Surgiram povos ${nome}, onde não vivia ninguém: ${lista}. São ${novos.length} pessoas.`,
      [p.uid[novos[0]]],
    );
  }
  s.versaoAparencia++;
}
