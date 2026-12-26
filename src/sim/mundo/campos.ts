/**
 * Onde se abre uma roça nova: encostada nas que o povo já tem, na mesma direção delas, até virarem um campo
 * só. A primeira fica perto de uma estrada, por onde a colheita sai.
 */
import type { Simulacao } from '../simulacao';
import { ehVolta, MAIOR_RAIO, TipoConstrucao as Tc } from './construcoes';
import { naEstrada } from './estradas';
import { dist, dx, leste } from './geo';
import { reservado } from './sitios';
import { cidadeEm, foraDasRuas, tracadoDe } from './urbe';

/** De um canteiro ao vizinho, de lado e de comprido (m). */
const [LARGO, FUNDO] = [6.7, 5.2];
const PASSAGEIRO = new Set<number>([Tc.Corpo, Tc.ArvoreCaida, Tc.Carcaca, Tc.Pintura]);

interface Canteiro {
  x: number;
  z: number;
  rot: number;
}

function cabe(s: Simulacao, { x, z, rot }: Canteiro): boolean {
  if (!s.nav.passavel(x, z) || !s.chaoSeco(x, z, 4) || !s.planoEm(x, z, 3)) return false;
  if (naEstrada(s, x, z, 3) || cidadeEm(s, x, z, 5) >= 0 || reservado(s, x, z, 4, Tc.Roca)) return false;
  const c = s.construcoes;
  const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
  let livre = true;
  c.perto(x, z, 5 + MAIOR_RAIO, (k, d2) => {
    if (!livre || PASSAGEIRO.has(c.tipo[k]) || ehVolta(c.oQueE(k))) return;
    if (c.tipo[k] === Tc.Roca && Math.abs(Math.sin(c.rot[k] - rot)) < 0.03) {
      const [a, b] = [dx(x, z, c.x[k], c.z[k]), c.z[k] - z];
      if (Math.abs(a * cos - b * sen) < LARGO - 0.2 && Math.abs(a * sen + b * cos) < FUNDO - 0.2)
        livre = false;
    } else if (Math.sqrt(d2) < 4.2 + c.raioDe(k)) livre = false;
  });
  return livre;
}

/** O melhor canteiro para o povo g abrir agora, ou null. */
export function lugarDaRoca(s: Simulacao, g: number): Canteiro | null {
  const c = s.construcoes;
  const { x: gx, z: gz } = s.grupos[g];
  const alem = foraDasRuas(s, g);
  const ate = alem + 75;
  let melhor: Canteiro | null = null;
  let nota = Infinity;
  const minhas: number[] = [];
  c.doTipo(Tc.Roca, gx, gz, ate, (k) => {
    if (c.grupo[k] === g) minhas.push(k);
  });
  for (const k of minhas) {
    const [sen, cos] = [Math.sin(c.rot[k]), Math.cos(c.rot[k])];
    for (const [u, v] of [
      [LARGO, 0],
      [-LARGO, 0],
      [0, FUNDO],
      [0, -FUNDO],
    ]) {
      const x = c.x[k] + (u * cos + v * sen) * leste(c.z[k]);
      const q = { x, z: c.z[k] - u * sen + v * cos, rot: c.rot[k] };
      // Quem toca mais canteiros deixa o campo sem buracos.
      let toca = 0;
      for (const o of minhas) if (dist(c.x[o], c.z[o], q.x, q.z) < LARGO + 0.5) toca++;
      const n = dist(gx, gz, q.x, q.z) - toca * 9;
      if (n < nota && cabe(s, q)) [nota, melhor] = [n, q];
    }
  }
  if (melhor) return melhor;
  const t = tracadoDe(s, g);
  for (let n = 0; n < 40; n++) {
    const [r, a] = [alem + s.rng.entre(alem ? 6 : 24, 52), s.rng.entre(0, Math.PI * 2)];
    const q = {
      x: gx + Math.sin(a) * r * leste(gz),
      z: gz + Math.cos(a) * r,
      rot: t ? t.malha.rot : a,
    };
    const v = r + (naEstrada(s, q.x, q.z, 12) ? -30 : 0);
    if (v < nota && cabe(s, q)) [nota, melhor] = [v, q];
  }
  return melhor;
}

/** Mundos em que cada roça ficava num canto: o povo lavra as mesmas, agora lado a lado. */
export function juntarRocas(s: Simulacao): void {
  const c = s.construcoes;
  const de = new Map<number, [valor: number, aux: number, acabamento: number, uid: number][]>();
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || c.tipo[k] !== Tc.Roca || !s.grupos[c.grupo[k]]?.ativo) continue;
    const l = de.get(c.grupo[k]) ?? [];
    l.push([c.valor[k], c.aux[k], c.acabamento[k], c.uid[k]]);
    de.set(c.grupo[k], l);
    c.remover(k);
  }
  for (const [g, l] of de)
    for (const [valor, aux, acabamento, uid] of l) {
      const o = lugarDaRoca(s, g);
      const k = o ? c.criar(Tc.Roca, o.x, o.z, g, valor, o.rot, uid) : -1;
      if (k >= 0) [c.aux[k], c.acabamento[k]] = [aux, acabamento];
    }
}
