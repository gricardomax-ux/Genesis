/**
 * A rede de estradas e trilhos: a altura do piso em cada ponto, a terra cortada ou aterrada embaixo dela e
 * os trechos que se veem. Duas estradas que seguem juntas guardam os mesmos pontos, e ali só há uma pista.
 */
import type { Faixa } from '../../shared/aterros';
import type { TrechoVisto } from '../../shared/protocolo';
import type { Simulacao } from '../simulacao';
import { TipoConstrucao } from './construcoes';
import { comprimento, Piso, type Via } from './estradas';
import { dist, dx, leste } from './geo';
import { Terreno } from './navegacao';

/** Quanto sobem por metro, no máximo, a estrada e o trem; e numa cabeceira de ponte. */
const [SOBE, SOBE_TREM, SOBE_PONTE] = [0.07, 0.035, 0.1];
/** O mais íngreme que elas aceitam quando não há outro jeito. */
const [LIMITE, LIMITE_TREM] = [0.1, 0.045];
/** Do nível da água até o tabuleiro (m). */
const TABULEIRO = 1.9;
const CASA = 24;
/** Meia largura da terra plana embaixo de cada uma (m). */
const MEIA = 4.4;
const MEIA_TREM = 2.8;

/** Um ponto do mapa num número só. */
const chave = (x: number, z: number): number =>
  (Math.round(x * 64) + 2 ** 23) * 2 ** 24 + Math.round(z * 64) + 2 ** 23;
const perna = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

/** O que já passou por cada quadrado: x, z, até onde vai em x e em z, e o nó de cada ponta. */
class Vizinhas {
  private readonly casas = new Map<number, number[]>();
  por(x0: number, z0: number, x1: number, z1: number, n0: number, n1: number): void {
    const l = leste(z0);
    const vai = dx(x0, z0, x1, z1) * l;
    const [i0, i1] = [Math.min(0, vai) - 9 * l, Math.max(0, vai) + 9 * l].map((v) =>
      Math.floor((x0 + v) / CASA),
    );
    const [j0, j1] = [Math.min(z0, z1) - 9, Math.max(z0, z1) + 9].map((v) => Math.floor(v / CASA));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const c = this.casas.get(i * 1e6 + j);
        if (c) c.push(x0, z0, x1, z1, n0, n1);
        else this.casas.set(i * 1e6 + j, [x0, z0, x1, z1, n0, n1]);
      }
  }
  /** Os dois nós da estrada que passa a menos de `ate` metros daqui, e a que fração do caminho entre eles. */
  em(x: number, z: number, ate: number): [number, number, number] | null {
    const c = this.casas.get(Math.floor(x / CASA) * 1e6 + Math.floor(z / CASA));
    if (!c) return null;
    let perto = ate;
    let h: [number, number, number] | null = null;
    for (let k = 0; k < c.length; k += 6) {
      const [ax, az] = [dx(c[k], c[k + 1], x, z), z - c[k + 1]];
      const [bx, bz] = [dx(c[k], c[k + 1], c[k + 2], c[k + 3]), c[k + 3] - c[k + 1]];
      const f = Math.max(0, Math.min(1, (ax * bx + az * bz) / (bx * bx + bz * bz || 1)));
      const d = Math.hypot(ax - bx * f, az - bz * f);
      if (d < perto) [perto, h] = [d, [c[k + 4], c[k + 5], f]];
    }
    return h;
  }
}

/** A altura do chão sem estradas e, sobre um rio, também a do tabuleiro: medir de novo só o que mudou. */
type Chao = [h: number, tabuleiro: number, x: number, z: number];
const medidos = new WeakMap<Simulacao, Map<number, Chao>>();
function chaoEm(s: Simulacao, guardado: Map<number, Chao>, x: number, z: number): Chao {
  const k = chave(x, z);
  let c = guardado.get(k);
  if (!c) {
    const h = s.globo!.terra.semEstradas(x, z);
    c = [h, s.globo!.aguaEm(x, z) === Terreno.Agua ? h + TABULEIRO : -Infinity, x, z];
    guardado.set(k, c);
  }
  return c;
}

/** Acerta a altura do piso de todas: rampas leves, pontes acima da água, e cruzamentos no mesmo nível. */
function nivelar(s: Simulacao): void {
  const terra = s.globo!.terra;
  let guardado = medidos.get(s);
  if (!guardado || guardado.size > 60000) medidos.set(s, (guardado = new Map()));
  for (const [k, [, , x, z]] of guardado)
    if (s.mexidos.some(([a, b, r]) => dist(a, b, x, z) < r)) guardado.delete(k);
  s.mexidos.length = 0;
  // A rede inteira: a altura e o mínimo de cada nó, os que não saem do lugar, as pernas e os cruzamentos.
  const nos = new Map<number, number>();
  const [alt, min, fixo]: [number[], number[], boolean[]] = [[], [], []];
  const pernas: { a: number; b: number; lim: number }[] = [];
  const cruzam: { de: number; a: number; b: number; f: number }[] = [];
  const vizinhas = new Vizinhas();
  const c = s.construcoes;
  // O trem primeiro: é ele que não sobe ladeira, e a estrada que o cruza se ajeita.
  for (const v of [...s.vias].sort((a, b) => Number(!!b.trem) - Number(!!a.trem))) {
    const n = v.pts.length / 2;
    const h = new Array<number>(n);
    const preso = new Uint8Array(n);
    const firme = new Uint8Array(n);
    const cruza: ([number, number, number] | null)[] = [];
    const minimo = new Float64Array(n).fill(-Infinity);
    const estacoes = v.trem ? [v.a, v.b].map((g) => estacaoDe(s, g)).filter((k) => k >= 0) : [];
    for (let k = 0; k < n; k++) {
      const [x, z] = [v.pts[k * 2], v.pts[k * 2 + 1]];
      const no = nos.get(chave(x, z));
      const perto = no === undefined ? vizinhas.em(x, z, 6.5) : null;
      cruza.push(perto);
      const ja =
        no !== undefined ? alt[no] : perto && alt[perto[0]] + (alt[perto[1]] - alt[perto[0]]) * perto[2];
      const e = estacoes.find((q) => dist(x, z, c.x[q], c.z[q]) < 34);
      if (ja !== null) [h[k], preso[k]] = [ja, 1];
      else if (e !== undefined) [h[k], preso[k], firme[k]] = [terra.semEstradas(c.x[e], c.z[e]) + 0.1, 1, 1];
      else h[k] = chaoEm(s, guardado, x, z)[0];
      if (k && !preso[k]) {
        const [mx, mz] = [
          x - (dx(v.pts[k * 2 - 2], v.pts[k * 2 - 1], x, z) * leste(z)) / 2,
          (z + v.pts[k * 2 - 1]) / 2,
        ];
        for (const [a, b] of [
          [x, z],
          [mx, mz],
        ]) {
          const alto = chaoEm(s, guardado, a, b)[1];
          if (alto > -Infinity)
            for (const q of [k - 1, k]) if (!preso[q]) minimo[q] = Math.max(minimo[q], alto);
        }
      }
    }
    // A estrada começa na altura da rua de onde sai.
    if (!v.trem) {
      preso[0] = preso[n - 1] = 1;
      if (s.grupos[v.a]?.tracado) firme[0] = 1;
      if (s.grupos[v.b]?.tracado) firme[n - 1] = 1;
    }
    const g = v.trem ? SOBE_TREM : SOBE;
    const m = (k: number) => v.ate[k] - v.ate[k - 1];
    const cima = h.map((a, k) => Math.max(a, minimo[k]));
    const baixo = cima.slice();
    for (let k = 1; k < n; k++) {
      cima[k] = Math.max(cima[k], cima[k - 1] - g * m(k));
      baixo[k] = Math.min(baixo[k], baixo[k - 1] + g * m(k));
    }
    for (let k = n - 2; k >= 0; k--) {
      cima[k] = Math.max(cima[k], cima[k + 1] - g * m(k + 1));
      baixo[k] = Math.min(baixo[k], baixo[k + 1] + g * m(k + 1));
    }
    // Corta um pouco mais do que aterra.
    let p = cima.map((a, k) => (preso[k] ? h[k] : a * 0.4 + baixo[k] * 0.6));
    for (let volta = 0; volta < 6; volta++)
      p = p.map((a, k) => (preso[k] || !k || k === n - 1 ? a : (p[k - 1] + a * 2 + p[k + 1]) / 4));
    const [teto, piso] = [new Float64Array(n).fill(Infinity), minimo.slice()];
    const passo = Math.max(g, SOBE_PONTE);
    for (let k = 0; k < n; k++) if (preso[k]) teto[k] = piso[k] = h[k];
    for (let k = 1; k < n; k++) {
      teto[k] = Math.min(teto[k], teto[k - 1] + passo * m(k));
      piso[k] = Math.max(piso[k], piso[k - 1] - passo * m(k));
    }
    for (let k = n - 2; k >= 0; k--) {
      teto[k] = Math.min(teto[k], teto[k + 1] + passo * m(k + 1));
      piso[k] = Math.max(piso[k], piso[k + 1] - passo * m(k + 1));
    }
    p = p.map((a, k) => (preso[k] ? h[k] : Math.max(minimo[k], Math.min(teto[k], Math.max(piso[k], a)))));
    // As quinas das rampas ficam redondas.
    for (let volta = 0; volta < 2; volta++)
      p = p.map((a, k) =>
        preso[k] || !k || k === n - 1 ? a : Math.max(minimo[k], (p[k - 1] + a * 2 + p[k + 1]) / 4),
      );
    const meus = p.map((a, k) => {
      const c0 = chave(v.pts[k * 2], v.pts[k * 2 + 1]);
      let no = nos.get(c0);
      if (no === undefined) {
        nos.set(c0, (no = alt.length));
        alt.push(a);
        min.push(minimo[k]);
        fixo.push(!!firme[k]);
      } else {
        min[no] = Math.max(min[no], minimo[k]);
        fixo[no] ||= !!firme[k];
      }
      const x = cruza[k];
      if (x && !firme[k]) cruzam.push({ de: no, a: x[0], b: x[1], f: x[2] });
      return no;
    });
    for (let k = 1; k < n; k++) {
      pernas.push({ a: meus[k - 1], b: meus[k], lim: (v.trem ? LIMITE_TREM : LIMITE) * m(k) });
      vizinhas.por(v.pts[k * 2 - 2], v.pts[k * 2 - 1], v.pts[k * 2], v.pts[k * 2 + 1], meus[k - 1], meus[k]);
    }
  }
  ceder(alt, min, fixo, pernas, cruzam);
  for (const v of s.vias) v.h = v.ate.map((_, k) => alt[nos.get(chave(v.pts[k * 2], v.pts[k * 2 + 1]))!]);
}

/** Onde duas exigências brigam (uma ponte ao lado de um cruzamento), as vizinhas todas cedem um pouco. */
function ceder(
  alt: number[],
  min: number[],
  fixo: boolean[],
  pernas: { a: number; b: number; lim: number }[],
  cruzam: { de: number; a: number; b: number; f: number }[],
): void {
  const desce = (n: number, quanto: number) => {
    if (!fixo[n]) alt[n] = Math.max(min[n], alt[n] - quanto);
  };
  const sobe = (n: number, quanto: number) => {
    if (!fixo[n]) alt[n] += quanto;
  };
  for (let n = 0; n < alt.length; n++) if (!fixo[n]) alt[n] = Math.max(alt[n], min[n]);
  for (let volta = 0; volta < 300; volta++) {
    let pior = 0;
    for (const { a, b, lim } of volta % 2 ? pernas : [...pernas].reverse()) {
      const d = alt[b] - alt[a];
      const sobra = Math.abs(d) - lim;
      if (sobra < 0.01) continue;
      const [alto, baixo] = d > 0 ? [b, a] : [a, b];
      if (fixo[a] && fixo[b]) continue;
      pior = Math.max(pior, sobra);
      const antes = alt[alto];
      desce(alto, fixo[baixo] ? sobra : sobra / 2);
      sobe(baixo, sobra - (antes - alt[alto]));
    }
    // No cruzamento, as duas passam na mesma altura.
    for (const { de, a, b, f } of cruzam) {
      const falta = alt[a] + (alt[b] - alt[a]) * f - alt[de];
      if (Math.abs(falta) < 0.01) continue;
      pior = Math.max(pior, Math.abs(falta));
      if (falta > 0) {
        sobe(de, falta / 2);
        desce(a, falta / 2);
        desce(b, falta / 2);
      } else {
        desce(de, -falta / 2);
        sobe(a, -falta / 2);
        sobe(b, -falta / 2);
      }
    }
    if (pior < 0.02) break;
  }
}

/** A estação do povo, fora das ruas, ou -1. */
export function estacaoDe(s: Simulacao, g: number): number {
  const c = s.construcoes;
  const { x, z } = s.grupos[g];
  let achou = -1;
  c.doTipo(TipoConstrucao.Estacao, x, z, 700, (k) => {
    if (c.grupo[k] === g && (achou < 0 || k < achou)) achou = k;
  });
  return achou;
}

/** O que há em cada perna da rede, somando as estradas que passam por ela. */
const enum Tem {
  Terra = 1,
  Asfalto = 2,
}
function estado(vias: Via[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of vias) {
    const [ate, liso] = [v.feito, v.piso === Piso.Asfalto ? 1 : (v.asfalto ?? 0)].map(
      (f) => f * comprimento(v),
    );
    let antes = chave(v.pts[0], v.pts[1]);
    for (let k = 1; k < v.ate.length && v.ate[k - 1] < ate; k++) {
      const eu = chave(v.pts[k * 2], v.pts[k * 2 + 1]);
      const p = perna(antes, eu) + (v.trem ? 't' : '');
      const tem = (v.ate[k] <= ate + 0.01 ? Tem.Terra : 0) | (v.ate[k] <= liso + 0.01 ? Tem.Asfalto : 0);
      m.set(p, (m.get(p) ?? 0) | tem);
      antes = eu;
    }
  }
  return m;
}

/** Os trechos abertos, cada um uma vez só. */
export function trechosDe(vias: Via[]): TrechoVisto[] {
  const tem = estado(vias);
  const vistas = new Set<string>();
  const out: TrechoVisto[] = [];
  for (const v of vias) {
    const abriu = v.feito * comprimento(v);
    let agora: TrechoVisto | null = null;
    let antes = chave(v.pts[0], v.pts[1]);
    for (let k = 1; k < v.ate.length; k++) {
      const eu = chave(v.pts[k * 2], v.pts[k * 2 + 1]);
      const p = perna(antes, eu) + (v.trem ? 't' : '');
      antes = eu;
      const e = tem.get(p) ?? 0;
      const meio = !(e & Tem.Terra) && v.ate[k - 1] < abriu - 0.5;
      if (vistas.has(p) || !(e & Tem.Terra || meio)) {
        agora = null;
        continue;
      }
      if (!meio) vistas.add(p);
      const liso = !!(e & Tem.Asfalto);
      if (!agora || agora.liso !== liso) {
        agora = {
          trem: !!v.trem,
          liso,
          pts: [v.pts[k * 2 - 2], v.pts[k * 2 - 1]],
          h: v.h ? [v.h[k - 1]] : [],
        };
        out.push(agora);
      }
      const f = meio ? (abriu - v.ate[k - 1]) / (v.ate[k] - v.ate[k - 1]) : 1;
      const [x0, z0, x1, z1] = v.pts.slice(k * 2 - 2, k * 2 + 2);
      agora.pts.push(x0 + dx(x0, z0, x1, z1) * leste((z0 + z1) / 2) * f, z0 + (z1 - z0) * f);
      if (f === 1) [agora.pts[agora.pts.length - 2], agora.pts[agora.pts.length - 1]] = [x1, z1];
      if (v.h) agora.h.push(v.h[k - 1] + (v.h[k] - v.h[k - 1]) * f);
      if (meio) agora = null;
    }
  }
  return out;
}

/** Que outras estradas passam por cada perna de `v`, e a quantos metros do começo delas a perna acaba. */
const divididas = new WeakMap<Via, { versao: number; pernas: { via: Via; ate: number }[][] }>();
function quemDivide(s: Simulacao, v: Via): { via: Via; ate: number }[][] {
  const d = divididas.get(v);
  if (d?.versao === s.versaoRede && d.pernas.length === v.ate.length) return d.pernas;
  const minhas = new Map<string, number>();
  const cada = (o: Via, f: (p: string, k: number) => void) => {
    let antes = chave(o.pts[0], o.pts[1]);
    for (let k = 1; k < o.ate.length; k++) {
      const eu = chave(o.pts[k * 2], o.pts[k * 2 + 1]);
      f(perna(antes, eu), k);
      antes = eu;
    }
  };
  cada(v, (p, k) => minhas.set(p, k));
  const pernas = v.ate.map((): { via: Via; ate: number }[] => []);
  for (const o of s.vias) {
    if (o === v || !!o.trem !== !!v.trem) continue;
    if (dist(o.pts[0], o.pts[1], v.pts[0], v.pts[1]) > comprimento(o) + comprimento(v)) continue;
    cada(o, (p, k) => {
      const n = minhas.get(p);
      if (n !== undefined) pernas[n].push({ via: o, ate: o.ate[k] });
    });
  }
  divididas.set(v, { versao: s.versaoRede, pernas });
  return pernas;
}

/** Até onde a obra de `v`, que está em `m` metros, pode pular: ali outra estrada já fez o serviço. */
export function jaFeito(s: Simulacao, v: Via, m: number, asfalto: boolean): number {
  const pernas = quemDivide(s, v);
  let k = 1;
  while (k < v.ate.length && v.ate[k] <= m + 0.01) k++;
  const pronta = ({ via, ate }: { via: Via; ate: number }) =>
    ate <=
    comprimento(via) * (!asfalto ? via.feito : via.piso === Piso.Asfalto ? 1 : (via.asfalto ?? 0)) + 0.01;
  for (; k < v.ate.length && pernas[k].some(pronta); k++) m = v.ate[k];
  return m;
}

/** Uma estrada nasceu, sumiu ou mudou de lugar: as alturas são acertadas uma vez por dia. */
export function redeMudou(s: Simulacao): void {
  s.versaoRede++;
  s.versaoVias++;
  s.terraMexida = true;
}

/** A rede mudou, ou a terra embaixo dela: refaz as alturas, os cortes e os aterros. */
export function acertarEstradas(s: Simulacao): void {
  s.versaoVias++;
  s.versaoRede++;
  s.terraMexida = false;
  if (!s.globo) return;
  nivelar(s);
  porCortes(s);
}

/** A terra só é mexida até onde a obra já chegou. */
export function porCortes(s: Simulacao): void {
  s.cortar = false;
  if (!s.globo) return;
  s.faixas = trechosDe(s.vias).map((t): Faixa => ({ pts: t.pts, h: t.h, meia: t.trem ? MEIA_TREM : MEIA }));
  s.globo.terra.aterros.porFaixas(s.faixas);
  s.versaoAterros++;
}
