/** As árvores como coisas que se cortam: qual está mais perto, qual já caiu e quando volta a crescer. */
import { ARVORE_BOA, rebrota } from '../../shared/materiais';
import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { daFruta, Planta } from '../../terra/plantas';
import type { Simulacao } from '../simulacao';
import { dist2 } from './geo';

export interface Arvore {
  x: number;
  z: number;
  /** Tamanho em relação à árvore comum, já contando o quanto rebrotou. */
  tam: number;
  planta: Planta;
  fruta: boolean;
  /** Identidade dela no mundo. */
  chave: number;
}

/** Quanto da árvore está de pé (1 = inteira, 0 = só o toco). */
export function dePe(s: Simulacao, chave: number): number {
  const corte = s.derrubadas.get(chave);
  return corte === undefined ? 1 : rebrota((s.tempo - corte) / SEGUNDOS_POR_ANO);
}

/** A árvore ou moita que serve mais perto do ponto, até `raio`. Tocos e brotos não contam. */
export function plantaProxima(
  s: Simulacao,
  x: number,
  z: number,
  raio: number,
  serve: (planta: Planta, fruta: boolean) => boolean,
): Arvore | null {
  let melhor: Arvore | null = null;
  let d2m = raio * raio;
  const ver = (ax: number, az: number, tam: number, planta: Planta, fruta: boolean, chave: number) => {
    const d2 = dist2(ax, az, x, z);
    if (d2 >= d2m || !serve(planta, fruta)) return;
    const pe = dePe(s, chave);
    if (pe < ARVORE_BOA) return;
    d2m = d2;
    melhor = { x: ax, z: az, tam: tam * pe, planta, fruta, chave };
  };
  if (s.natureza) {
    s.natureza.cadaPlanta(x, z, raio, (l, k, chave) => {
      if (l[k + 5] <= Planta.Arbusto)
        ver(l[k], l[k + 2], l[k + 3], l[k + 5], daFruta(l[k + 5], l[k + 6]), chave);
    });
    return melhor;
  }
  const a = s.cenario.arvores;
  for (let k = 0; k < a.length; k += 4)
    if (Math.abs(a[k] - x) < raio && Math.abs(a[k + 1] - z) < raio)
      ver(a[k], a[k + 1], a[k + 2], a[k + 3] === 2 ? Planta.Pinheiro : Planta.Copada, a[k + 3] === 1, k / 4);
  return melhor;
}

/** Procura perto primeiro; só varre longe se for preciso. */
export function plantaMaisPerto(
  s: Simulacao,
  x: number,
  z: number,
  raio: number,
  serve: (planta: Planta, fruta: boolean) => boolean,
): Arvore | null {
  for (const r of [45, 130, raio]) {
    const a = plantaProxima(s, x, z, Math.min(r, raio), serve);
    if (a || r >= raio) return a;
  }
  return null;
}

export const ehArvore = (p: Planta) => p <= Planta.Acacia;
export const ehMata = (p: Planta) => p <= Planta.Acacia || p === Planta.Arbusto;
/** Pinheiro escorre resina; acácia, goma. */
export const daResina = (p: Planta) => p === Planta.Pinheiro || p === Planta.Acacia;
export const temFolhaLarga = (p: Planta) => p === Planta.Copada || p === Planta.Palmeira;

/** Broto menor que isto se arranca com a mão. */
const BROTO = 0.3;

/** Há árvore, pé de fruta ou pedra grande no caminho de uma construção? */
export function temObstaculo(s: Simulacao, x: number, z: number, raio: number): boolean {
  let ha = false;
  if (s.natureza)
    s.natureza.cadaPlanta(x, z, raio + 1, (l, k, chave) => {
      const planta = l[k + 5];
      if (ha || (planta === Planta.Arbusto && !daFruta(planta, l[k + 6]))) return;
      const largo = planta === Planta.Pedra ? l[k + 3] * 0.8 : 0.3;
      if (dist2(l[k], l[k + 2], x, z) > (raio + largo) ** 2) return;
      ha = dePe(s, chave) >= BROTO;
    });
  else {
    const a = s.cenario.arvores;
    for (let k = 0; k < a.length && !ha; k += 4)
      ha = dist2(a[k], a[k + 1], x, z) < raio * raio && dePe(s, k / 4) >= BROTO;
  }
  return ha;
}

/** Limpa o chão da obra: moitas, brotos e raízes dali não voltam a crescer (com `pedras`, tira também as grandes). */
export function limparLugar(s: Simulacao, x: number, z: number, raio: number, pedras = false): void {
  const nunca = s.tempo + 1000 * SEGUNDOS_POR_ANO;
  if (s.natureza)
    s.natureza.cadaPlanta(x, z, raio, (l, k, chave) => {
      if (
        (l[k + 5] <= Planta.Arbusto || (pedras && l[k + 5] === Planta.Pedra)) &&
        dist2(l[k], l[k + 2], x, z) < raio * raio
      )
        s.derrubadas.set(chave, nunca);
    });
  else {
    const a = s.cenario.arvores;
    for (const k of [...s.derrubadas.keys()])
      if (dist2(a[k * 4], a[k * 4 + 1], x, z) < raio * raio) s.derrubadas.set(k, nunca);
  }
}

/** Tocos e brotos em volta do ponto, para a tela: [chave, tamanho]. */
export function tocosPerto(s: Simulacao, x: number, z: number, raio: number): Float64Array {
  const out: number[] = [];
  if (!s.derrubadas.size) return new Float64Array(0);
  if (s.natureza)
    s.natureza.cadaPlanta(x, z, raio, (_l, _k, chave) => {
      const corte = s.derrubadas.get(chave);
      // Onde se construiu nem o toco fica.
      if (corte !== undefined) out.push(chave, corte > s.tempo ? -1 : dePe(s, chave));
    });
  else for (const k of s.derrubadas.keys()) out.push(k, dePe(s, k));
  return Float64Array.from(out);
}

/** Uma vez por dia: quem já cresceu de novo deixa de ser lembrado. */
export function rebrotar(s: Simulacao): void {
  for (const k of s.derrubadas.keys()) if (dePe(s, k) >= 1) s.derrubadas.delete(k);
}
