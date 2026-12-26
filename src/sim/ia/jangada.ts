/**
 * A jangada e a canoa: ficam amarradas na beira da água e levam um pescador até o meio, onde o peixe é maior.
 */
import { ehBarco, TipoConstrucao } from '../mundo/construcoes';
import { dist, leste, rumoAte } from '../mundo/geo';
import { CAIS, fundo, lado, vagaNoCais } from '../mundo/sitios';
import { Bioma } from '../../shared/tipos';
import { Acao, Fase, Visual } from '../pessoas/pessoas';
import type { Simulacao } from '../simulacao';
import { Tarefa } from './oficio';
import { fazerAqui, irPara, terminar } from './util';

/** Até onde do acampamento se deixa uma jangada. */
export const RAIO_JANGADA = 180;
/** O mais longe que alguém se afasta da margem. */
const LARGO = [24, 42, 70];
/** Menos água que isto não vale uma jangada. */
const ESTREITO = 6;
const VELOCIDADE = [1.1, 1.9, 3.4];
/** Da mais lenta à mais rápida. */
const BARCOS = [TipoConstrucao.Jangada, TipoConstrucao.Canoa, TipoConstrucao.Veleiro];
/** Qual dos barcos é: 0 = jangada, 1 = canoa, 2 = veleiro. */
const qual = (s: Simulacao, k: number): number => Math.max(0, BARCOS.indexOf(s.construcoes.tipo[k]));
/** Metros entre a margem e o meio da jangada amarrada. */
const AMARRADA = 2.3;

const molhado = (s: Simulacao, x: number, z: number): boolean => {
  if (s.globo) return s.globo.beira(x, z) < -0.3;
  const b = s.nav.bioma(x, z);
  return b === Bioma.AguaDoce || b === Bioma.Mar;
};

/** Para que lado, a partir da margem, há mais água à frente: [rumo, metros]. */
function aguaAberta(s: Simulacao, x: number, z: number, rumo: number, largo = LARGO[0]): [number, number] {
  let melhor: [number, number] = [rumo, 0];
  for (const d of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) {
    const r = rumo + d;
    let n = 2;
    while (n < largo && molhado(s, x + Math.sin(r) * n * leste(z), z + Math.cos(r) * n)) n++;
    // Pára antes da outra margem.
    if (n - 2.5 > melhor[1]) melhor = [r, n - 2.5];
  }
  return melhor;
}

/** Onde o povo pode montar uma jangada: terra seca ao lado de água larga. Null se não houver. */
export function lugarDaJangada(s: Simulacao, g: number): [number, number] | null {
  const grupo = s.grupos[g];
  const chave = g * 64 + 63;
  if (!grupo || (s.semFonte.get(chave) ?? 0) > s.tempo) return null;
  let [x, z] = [grupo.x, grupo.z];
  for (let n = 0; n < 60 && s.campoAgua.distanciaEm(x, z) > 4; n++) {
    const q = s.campoAgua.proximoPonto(x, z);
    if (!q || dist(q[0], q[1], grupo.x, grupo.z) > RAIO_JANGADA - 25) break;
    [x, z] = q;
  }
  const beira = s.campoAgua.distanciaEm(x, z) <= 8 ? s.beiraDaAgua(x, z) : null;
  if (beira && aguaAberta(s, ...beira)[1] >= ESTREITO) {
    const l = s.lugarSeco(beira[0], beira[1], 1.9, 12);
    if (l && s.cabe(TipoConstrucao.Jangada, l[0], l[1])) return l;
  }
  s.semFonte.set(chave, s.tempo + 6000);
  return null;
}

/** Pronta, a jangada é empurrada para a água e amarrada na margem. Falso se não há água ali. */
export function lancarNaAgua(s: Simulacao, k: number): boolean {
  const c = s.construcoes;
  // Barco grande só encosta onde há cais.
  if (CAIS[c.tipo[k]]) {
    const v = vagaNoCais(s, c.grupo[k], c.tipo[k], k);
    if (!v) return false;
    [c.x[k], c.z[k], c.rot[k]] = v;
    let n = 6;
    while (n < LARGO[2] && fundo(s, ...lado({ x: v[0], z: v[1], rot: v[2] }, 0, n)) > 3) n++;
    c.aux[k] = n - 4;
    c.versao++;
    return true;
  }
  // Onde já há um barco amarrado não cabe outro: procura mais adiante na margem.
  const ocupado = ([x, z]: [number, number, number]) => {
    let sim = false;
    c.perto(x, z, 14, (q, d2) => {
      if (q !== k && ehBarco(c.tipo[q]) && Math.sqrt(d2) < c.raioDe(q) + c.raioDe(k) + 1.5) sim = true;
    });
    return sim;
  };
  let beira = s.beiraDaAgua(c.x[k], c.z[k]);
  for (let n = 1; n < 25 && (!beira || ocupado(beira)); n++) {
    const [a, r] = [n * 2.4, 4 + n * 2];
    const l = s.beiraDaAgua(c.x[k] + Math.sin(a) * r * leste(c.z[k]), c.z[k] + Math.cos(a) * r);
    if (l && !ocupado(l)) beira = l;
  }
  if (!beira || ocupado(beira)) return false;
  const [rumo, metros] = aguaAberta(s, ...beira, LARGO[qual(s, k)]);
  const longe = AMARRADA;
  c.x[k] = beira[0] + Math.sin(rumo) * longe * leste(beira[1]);
  c.z[k] = beira[1] + Math.cos(rumo) * longe;
  c.rot[k] = rumo;
  c.aux[k] = Math.max(1, metros - AMARRADA);
  c.versao++;
  return true;
}

/** Uma jangada ou canoa do povo, amarrada e sem ninguém, ou -1. */
export function jangadaLivre(s: Simulacao, i: number, raio = RAIO_JANGADA): number {
  const p = s.pessoas;
  const c = s.construcoes;
  const livre = (k: number) => c.grupo[k] === p.bando[i] && c.valor[k] === 0 && c.aux[k] > 2;
  // Quem tem mais de um barco sai com o que vai mais longe e mais depressa.
  for (let b = BARCOS.length - 1; b >= 0; b--) {
    const k = c.maisProxima(BARCOS[b], p.x[i], p.z[i], raio, livre);
    if (k >= 0) return k;
  }
  return -1;
}

/** Vai até a margem, ao lado da jangada. */
export function irAJangada(s: Simulacao, i: number, k: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  p.tarefa[i] = Tarefa.Embarcar;
  p.fonte[i] = k;
  // O veleiro fica na ponta do trapiche; quem vai nele espera no começo do estrado.
  const d = c.tipo[k] === TipoConstrucao.Veleiro ? 7.2 : AMARRADA + 0.4;
  irPara(s, i, c.x[k] - Math.sin(c.rot[k]) * d * leste(c.z[k]), c.z[k] - Math.cos(c.rot[k]) * d, 1);
}

/** Sobe na jangada e sai. Falso se outra pessoa a levou antes. */
export function embarcar(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const c = s.construcoes;
  const k = p.fonte[i];
  if (k < 0 || !c.ativo[k] || !ehBarco(c.tipo[k]) || c.valor[k]) return false;
  p.acao[i] = Acao.Pescar;
  p.tarefa[i] = Tarefa.Navegar;
  c.valor[k] = p.uid[i];
  c.versao++;
  [p.fonteX[i], p.fonteZ[i]] = [p.x[i], p.z[i]];
  [p.x[i], p.z[i]] = [c.x[k], c.z[k]];
  const longe = c.aux[k];
  p.alvoX[i] = c.x[k] + Math.sin(c.rot[k]) * longe * leste(c.z[k]);
  p.alvoZ[i] = c.z[k] + Math.cos(c.rot[k]) * longe;
  p.alvoRecurso[i] = 3 + qual(s, k);
  fazerAqui(s, i, 0);
  return true;
}

export const naJangada = (s: Simulacao, i: number): boolean =>
  s.pessoas.tarefa[i] === Tarefa.Navegar &&
  s.pessoas.acao[i] === Acao.Pescar &&
  s.pessoas.fase[i] === Fase.Fazendo;

/** Parada no lugar de pescar (e não a caminho)? */
export const pescandoNoMeio = (s: Simulacao, i: number): boolean => s.pessoas.timer[i] > 0;

/** Desiste de pescar e rema de volta. */
export function voltarParaMargem(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  p.timer[i] = p.alvoRecurso[i] = 0;
  [p.alvoX[i], p.alvoZ[i]] = [c.x[p.fonte[i]], c.z[p.fonte[i]]];
}

/** Desliza até o alvo. Verdadeiro quando chega. */
function deslizar(s: Simulacao, i: number, dt: number): boolean {
  const p = s.pessoas;
  const d = dist(p.x[i], p.z[i], p.alvoX[i], p.alvoZ[i]);
  if (d < 0.3) return true;
  const r = rumoAte(p.x[i], p.z[i], p.alvoX[i], p.alvoZ[i]);
  const v = Math.min(d, VELOCIDADE[qual(s, p.fonte[i])] * dt);
  p.rumo[i] = r;
  p.x[i] += Math.sin(r) * v * leste(p.z[i]);
  p.z[i] += Math.cos(r) * v;
  return d - v < 0.3;
}

/** Um passo em cima da jangada: vai, pesca (`pescou` a cada tentativa) e volta. */
export function navegar(s: Simulacao, i: number, dt: number, pescou: () => boolean): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const k = p.fonte[i];
  if (k < 0 || c.valor[k] !== p.uid[i]) return terminar(s, i);
  p.visual[i] = Visual.Parado;
  if (p.timer[i] > 0) {
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (!pescou() && --p.alvoRecurso[i] > 0) p.timer[i] = 12;
    else voltarParaMargem(s, i);
    return;
  }
  if (!deslizar(s, i, dt)) return;
  if (p.alvoRecurso[i] > 0) {
    p.timer[i] = 12;
    return;
  }
  // De volta à margem: amarra a jangada e desce.
  c.valor[k] = 0;
  c.versao++;
  [p.x[i], p.z[i]] = [p.fonteX[i], p.fonteZ[i]];
  p.tarefa[i] = Tarefa.Nada;
  terminar(s, i);
}

/**
 * Uma vez por segundo: jangada de quem morreu, fugiu ou desistiu volta sozinha para a margem, puxada
 * pelo cipó.
 */
export function recolherJangadas(s: Simulacao): void {
  const p = s.pessoas;
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || !ehBarco(c.tipo[k]) || !c.valor[k]) continue;
    const i = p.indiceDoUid(c.valor[k]);
    if (i >= 0 && p.vivo[i] && naJangada(s, i) && p.fonte[i] === k) continue;
    // Quem largou a jangada no meio da água nada até a margem.
    if (i >= 0 && p.vivo[i] && molhado(s, p.x[i], p.z[i]) && dist(p.x[i], p.z[i], c.x[k], c.z[k]) < 40)
      [p.x[i], p.z[i]] = [p.fonteX[i], p.fonteZ[i]];
    c.valor[k] = 0;
    c.versao++;
  }
}
