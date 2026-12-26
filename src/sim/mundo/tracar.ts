/**
 * Por onde passa uma estrada nova. Ela sai de uma ponta já virada para o lado certo, só faz curva larga,
 * foge de barranco e de margem, cruza o rio reto e no lugar estreito e, onde já existe estrada, entra nela
 * num entroncamento em vez de correr do lado. A linha do trem usa a mesma conta, com curvas mais abertas.
 */
import type { Simulacao } from '../simulacao';
import { TipoConstrucao } from './construcoes';
import { dist, dx, leste } from './geo';
import { Terreno } from './navegacao';
import { cidadeEm } from './urbe';

export interface Ponta {
  /** Pontos do mapa que a estrada percorre de qualquer jeito, até onde ela fica livre: x, z, x, z... */
  pts: number[];
  /** Para que lado ela sai dali (0 = sul, crescendo para leste), ou null se tanto faz. */
  rumo: number | null;
  /** O quanto se evita esta ponta (m). */
  custo: number;
}

const LADO = 20;
const FINO = 10;
const FOLGA = 170;
/** Vão mais largo que uma ponte vence (m). */
const VAO = 56;
/** Até onde se evita correr ao lado de outra estrada: melhor entrar nela (m). */
const VIZINHA = 60;
const VOLTA = Math.PI * 2;
/** Os 16 rumos: para onde se anda na grade. */
const PASSOS = [
  [0, 1],
  [1, 2],
  [1, 1],
  [2, 1],
  [1, 0],
  [2, -1],
  [1, -1],
  [1, -2],
  [0, -1],
  [-1, -2],
  [-1, -1],
  [-2, -1],
  [-1, 0],
  [-2, 1],
  [-1, 1],
  [-1, 2],
];
const RUMOS = PASSOS.map(([a, b]) => Math.atan2(a, b));
const N = PASSOS.length;
/** Até onde, em volta de uma ponta ou de uma estrada, o traçado livre começa (m). */
const [ENTRA, ENTRA_ATE] = [18, 52];

const giro = (a: number, b: number): number => {
  const d = Math.abs(a - b) % VOLTA;
  return d > Math.PI ? VOLTA - d : d;
};
/** Ângulo entre duas retas, sem importar o sentido (0 a 90 graus). */
const cruza = (a: number, b: number): number => {
  const d = giro(a, b);
  return d > Math.PI / 2 ? Math.PI - d : d;
};

/** Fila em que sai primeiro quem custou menos. */
class Fila {
  private readonly k: number[] = [];
  private readonly v: number[] = [];
  get vazia(): boolean {
    return !this.k.length;
  }
  por(k: number, v: number): void {
    let i = this.k.length;
    this.k.push(k);
    this.v.push(v);
    while (i) {
      const p = (i - 1) >> 1;
      if (this.v[p] <= v) break;
      [this.k[i], this.v[i]] = [this.k[p], this.v[p]];
      i = p;
    }
    [this.k[i], this.v[i]] = [k, v];
  }
  tirar(): [number, number] {
    const r: [number, number] = [this.k[0], this.v[0]];
    const [k, v] = [this.k.pop()!, this.v.pop()!];
    const n = this.k.length;
    if (!n) return r;
    let i = 0;
    for (;;) {
      let f = 2 * i + 1;
      if (f >= n) break;
      if (f + 1 < n && this.v[f + 1] < this.v[f]) f++;
      if (this.v[f] >= v) break;
      [this.k[i], this.v[i]] = [this.k[f], this.v[f]];
      i = f;
    }
    [this.k[i], this.v[i]] = [k, v];
    return r;
  }
}

const aguaEm = (s: Simulacao, x: number, z: number): Terreno =>
  s.globo ? s.globo.aguaEm(x, z) : s.nav.custoEm(x, z);

/** Obra que ninguém derruba para passar uma estrada. */
export const ehGrande = (tipo: number): boolean =>
  tipo >= TipoConstrucao.Ferraria && tipo !== TipoConstrucao.Poste && tipo !== TipoConstrucao.Sobrado;

type P = [number, number];

/** O melhor caminho de uma das pontas `de` até uma das pontas `para`, em pontos do mapa, ou null. */
export function tracar(s: Simulacao, de: Ponta[], para: Ponta[], trem: boolean): number[] | null {
  if (!de.length || !para.length) return null;
  const fim = (p: Ponta): P => [p.pts[p.pts.length - 2], p.pts[p.pts.length - 1]];
  const [ox, oz] = fim(de[0]);
  const lx = leste((oz + fim(para[0])[1]) / 2);
  const fechado = leste(oz) / lx;
  /** Metros a partir da primeira ponta. */
  const local = (x: number, z: number): P => [dx(ox, oz, x, z) * fechado, z - oz];
  const mapa = (p: P): P => [ox + p[0] * lx, oz + p[1]];
  const [des, paras] = [de.map((p) => local(...fim(p))), para.map((p) => local(...fim(p)))];
  const todas = [...des, ...paras];
  const [x0, x1] = [Math.min(...todas.map((p) => p[0])) - FOLGA, Math.max(...todas.map((p) => p[0])) + FOLGA];
  const [z0, z1] = [Math.min(...todas.map((p) => p[1])) - FOLGA, Math.max(...todas.map((p) => p[1])) + FOLGA];
  const [L, A] = [Math.ceil((x1 - x0) / LADO) + 1, Math.ceil((z1 - z0) / LADO) + 1];
  const onde = (k: number): P => [x0 + (k % L) * LADO, z0 + Math.floor(k / L) * LADO];

  // O chão, medido só onde a procura passa.
  const [fl, fa] = [Math.ceil((x1 - x0) / FINO) + 2, Math.ceil((z1 - z0) / FINO) + 2];
  const chao = new Float32Array(fl * fa).fill(-1);
  const alto = new Float32Array(fl * fa);
  const casaFina = (x: number, z: number): number => {
    const i = Math.max(0, Math.min(fl - 1, Math.round((x - x0) / FINO)));
    return Math.max(0, Math.min(fa - 1, Math.round((z - z0) / FINO))) * fl + i;
  };
  const margem = trem ? 13 : 9;
  const AGUA = 7;
  const pesar = (f: number): number => {
    if (chao[f] >= 0) return chao[f];
    const [x, z] = mapa([x0 + (f % fl) * FINO, z0 + Math.floor(f / fl) * FINO]);
    alto[f] = s.globo ? s.globo.terra.semEstradas(x, z) : s.nav.altura(x, z);
    const t = aguaEm(s, x, z);
    let c =
      t === Terreno.Bloqueado || cidadeEm(s, x, z, margem) >= 0 ? Infinity : t === Terreno.Agua ? AGUA : 1;
    if (c === 1) {
      // Nem colada na margem, nem por cima da casa dos outros.
      if (s.globo && s.globo.beira(x, z) < 16) c += 0.9;
      s.construcoes.perto(x, z, 20, (q, d2) => {
        const tipo = s.construcoes.oQueE(q);
        const folga = Math.sqrt(d2) - s.construcoes.raioDe(q);
        if (tipo === TipoConstrucao.Muralha || folga > 9) return;
        // Uma casinha sai da frente; uma fábrica, não.
        const fica = ehGrande(tipo);
        if (fica && folga < 5) c = Infinity;
        else if (fica || folga < 6) c += fica ? 3 : 1.2;
      });
    }
    return (chao[f] = c);
  };

  // As estradas que já existem: por onde seguir (as do mesmo tipo) e por onde não correr do lado.
  const no = new Map<string, number>();
  const nos: { p: P; m: P; sai: number[] }[] = [];
  const pernas: { q: number; p: number; metros: number; rumo: number }[] = [];
  const marca = new Float32Array(fl * fa).fill(NaN);
  const doTrem = new Uint8Array(fl * fa);
  /** A quantos metros está a estrada anotada em `marca`. */
  const perto = new Float32Array(fl * fa).fill(Infinity);
  const cabe = (p: P) => p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1;
  for (const v of s.vias) {
    let antes = -1;
    for (let k = 0; k < v.pts.length; k += 2) {
      const m: P = [v.pts[k], v.pts[k + 1]];
      const p = local(...m);
      if (!cabe(p)) {
        antes = -1;
        continue;
      }
      const chave = `${m[0]}:${m[1]}:${v.trem ? 1 : 0}`;
      let n = no.get(chave);
      if (n === undefined) no.set(chave, (n = nos.push({ p, m, sai: [] }) - 1));
      if (antes >= 0 && antes !== n) {
        const q = nos[antes].p;
        const rumo = Math.atan2(p[0] - q[0], p[1] - q[1]);
        const metros = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (!!v.trem === trem && !nos[antes].sai.some((e) => pernas[e].p === n)) {
          nos[antes].sai.push(pernas.push({ q: antes, p: n, metros, rumo }) - 1);
          nos[n].sai.push(pernas.push({ q: n, p: antes, metros, rumo: rumo + Math.PI }) - 1);
        }
        const R = trem ? 2 : VIZINHA / FINO;
        const [ci, cj] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        for (let a = -R; a <= R; a++)
          for (let b = -R; b <= R; b++) {
            const [mx, mz] = [ci + a * FINO, cj + b * FINO];
            const longe = Math.hypot(a, b) * FINO;
            if (longe > (R + 0.3) * FINO || !cabe([mx, mz])) continue;
            const f = casaFina(mx, mz);
            if (longe > perto[f]) continue;
            perto[f] = longe;
            marca[f] = rumo;
            doTrem[f] = v.trem ? 1 : 0;
          }
      }
      antes = n;
    }
  }
  /** Custo de ir reto de `a` até `b`; `solto`: está entrando numa estrada, e pode chegar perto dela. */
  const reto = (a: P, b: P, solto: boolean, pula = 0): number => {
    const metros = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (metros < 0.1) return 0;
    const rumo = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(metros / 8));
    let soma = 0;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      if (f * metros < pula) {
        soma += 1;
        continue;
      }
      const c = casaFina(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      let v = pesar(c);
      if (v === Infinity) return Infinity;
      if (!solto && !Number.isNaN(marca[c])) {
        const lado = cruza(marca[c], rumo) < 0.8;
        if (perto[c] < 23) v = lado ? v * 4 : v + (doTrem[c] || trem ? 1.6 : 1);
        else if (lado && !doTrem[c]) v *= 2.2;
      }
      soma += v;
    }
    const [fa2, fb] = [casaFina(...a), casaFina(...b)];
    pesar(fa2);
    pesar(fb);
    const sobe = Math.abs(alto[fb] - alto[fa2]) / metros / (trem ? 0.045 : 0.08);
    return (soma / n) * metros + metros * Math.min(9, sobe * sobe);
  };
  const molhada = (p: P) => pesar(casaFina(...p)) === AGUA;

  // Estados: cada quadrado com cada rumo, e cada perna de estrada existente percorrida num sentido.
  const G = L * A * N;
  const FIM = G + pernas.length;
  const d = new Float64Array(FIM + 1).fill(Infinity);
  const veio = new Int32Array(FIM + 1).fill(-1);
  const fila = new Fila();
  const ir = (k: number, custo: number, por: number): void => {
    if (custo >= d[k]) return;
    d[k] = custo;
    veio[k] = por;
    fila.por(k, custo);
  };
  const casasEm = (p: P, ate: number, f: (k: number, q: P, metros: number) => void): void => {
    const r = Math.ceil(ate / LADO);
    const [ci, cj] = [Math.round((p[0] - x0) / LADO), Math.round((p[1] - z0) / LADO)];
    for (let j = Math.max(1, cj - r); j <= Math.min(A - 2, cj + r); j++)
      for (let i = Math.max(1, ci - r); i <= Math.min(L - 2, ci + r); i++) {
        const q = onde(j * L + i);
        const metros = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (metros <= ate) f(j * L + i, q, metros);
      }
  };
  /** De `p`, saindo no rumo dado: em que quadrados, e virado para onde, o traçado livre pode começar. */
  const sair = (p: P, rumo: number | null, porta: boolean, f: (k: number, custo: number) => void): void => {
    const [de2, ate] = rumo === null ? [0, 30] : porta ? [34, 78] : [ENTRA, ENTRA_ATE];
    casasEm(p, ate, (c, q, metros) => {
      if (metros < de2) return;
      const vai = Math.atan2(q[0] - p[0], q[1] - p[1]);
      if (rumo !== null && giro(vai, rumo) > (porta ? 0.24 : 0.42)) return;
      const v = reto(p, q, true, porta ? 16 : 0);
      if (v === Infinity) return;
      for (let h = 0; h < N; h++) {
        // A curva continua para o mesmo lado: nada de zigue-zague na saída.
        if (rumo !== null && (giro(RUMOS[h], vai) > 0.42 || giro(RUMOS[h], rumo) > (porta ? 0.42 : 0.62)))
          continue;
        f(c * N + h, v + (rumo === null ? 0 : giro(RUMOS[h], rumo) * 12));
      }
    });
  };

  const SEGUE = 0.28;
  de.forEach((ponta, n) => {
    const p = des[n];
    const { rumo } = ponta;
    for (let e = 0; e < pernas.length; e++) {
      const { q, metros, rumo: r } = pernas[e];
      const longe = Math.hypot(nos[q].p[0] - p[0], nos[q].p[1] - p[1]);
      if (rumo === null ? longe < 26 : longe < 0.5 && giro(r, rumo) < 0.5)
        ir(G + e, ponta.custo + longe + metros * SEGUE, -2 - n);
    }
    sair(p, rumo, rumo !== null, (k, c) => ir(k, ponta.custo + 25 + c, -2 - n));
  });
  // Quem pode terminar: de cada quadrado e rumo, quanto falta até uma ponta de chegada.
  const chega = new Map<number, [number, number]>();
  const chegou = (k: number, custo: number, n: number) => {
    if (custo < (chega.get(k)?.[0] ?? Infinity)) chega.set(k, [custo, n]);
  };
  const contrario = (k: number) => k - (k % N) + (((k % N) + N / 2) % N);
  para.forEach((ponta, n) => {
    const p = paras[n];
    const { rumo } = ponta;
    for (let e = 0; e < pernas.length; e++) {
      const q = nos[pernas[e].p].p;
      const longe = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (rumo === null ? longe < 26 : longe < 0.5 && giro(pernas[e].rumo + Math.PI, rumo) < 0.5)
        chegou(G + e, ponta.custo + longe, n);
    }
    sair(p, rumo, rumo !== null, (k, c) => chegou(contrario(k), ponta.custo + 25 + c, n));
  });
  // De que quadrados se entra em cada estrada que já existe.
  const entra = new Map<number, [number, number][]>();
  pernas.forEach(({ q, rumo, metros }, e) => {
    if (e % 6 > 1) return;
    sair(nos[q].p, rumo + Math.PI, false, (k, c) => {
      const l = entra.get(contrario(k));
      const v: [number, number] = [G + e, c + metros * SEGUE + 14];
      if (l) l.push(v);
      else entra.set(contrario(k), [v]);
    });
  });

  const CURVA = trem ? 34 : 13;
  let chegada = -1;
  while (!fila.vazia) {
    const [k, v] = fila.tirar();
    if (k === FIM) break;
    if (v > d[k]) continue;
    const fecha = chega.get(k);
    if (fecha && v + fecha[0] < d[FIM]) {
      chegada = fecha[1];
      ir(FIM, v + fecha[0], k);
    }
    if (k >= G) {
      const e = pernas[k - G];
      for (const o of nos[e.p].sai) {
        const r = pernas[o];
        if (r.p !== e.q && giro(r.rumo, e.rumo) < (trem ? 0.22 : 0.36)) ir(G + o, v + r.metros * SEGUE, k);
      }
      if ((k - G) % 6 < 2) sair(nos[e.p].p, e.rumo, false, (q, c) => ir(q, v + c + 14, k));
      continue;
    }
    for (const [q, c] of entra.get(k) ?? []) ir(q, v + c, k);
    const [c, h] = [Math.floor(k / N), k % N];
    const aqui = onde(c);
    const [i, j] = [c % L, Math.floor(c / L)];
    const naAgua = molhada(aqui);
    for (const vira of naAgua ? [0] : [0, 1, -1]) {
      const h2 = (h + vira + N) % N;
      const [a, b] = PASSOS[h2];
      if (i + a < 1 || i + a > L - 2 || j + b < 1 || j + b > A - 2) continue;
      const u = c + b * L + a;
      const custo = reto(aqui, onde(u), false);
      if (custo < Infinity) ir(u * N + h2, v + custo + (vira ? CURVA : 0), k);
    }
  }
  if (d[FIM] === Infinity) return null;

  // Do fim para o começo, e depois com curvas no lugar dos cantos.
  const estados: number[] = [];
  let k = veio[FIM];
  for (; k >= 0; k = veio[k]) estados.push(k);
  estados.reverse();
  const [sai, che] = [de[-2 - k], para[chegada]];
  const pts: P[] = [];
  const par = (l: number[]) => {
    for (let q = 0; q < l.length; q += 2) pts.push([l[q], l[q + 1]]);
  };
  const vetor = (r: number | null): P | null => (r === null ? null : [Math.sin(r), Math.cos(r)]);
  let solto: P[] = [];
  let ancora: [P, P | null] | null = null;
  const naRede = estados[0] >= G;
  // No meio de uma aldeia sem ruas, a estrada que já existe basta.
  if (!naRede || sai.rumo !== null) par(sai.pts);
  if (!naRede) ancora = [des[-2 - k], vetor(sai.rumo)];
  const fechar = (b: P, tb: P | null) => {
    pts.push(
      ...curva(
        ancora![0],
        ancora![1],
        solto,
        b,
        tb,
        (p) => !molhada(p) && pesar(casaFina(...p)) < 4,
        (p) => pesar(casaFina(...p)) < Infinity,
        trem ? 60 : 32,
      ).map(mapa),
    );
    solto = [];
    ancora = null;
  };
  estados.forEach((e, n) => {
    if (e < G) {
      if (!ancora) {
        const a = pernas[estados[n - 1] - G];
        ancora = [nos[a.p].p, vetor(a.rumo)];
      }
      solto.push(onde(Math.floor(e / N)));
      return;
    }
    const a = pernas[e - G];
    if (ancora) {
      fechar(nos[a.q].p, vetor(a.rumo));
      pts.push(nos[a.q].m);
    } else if (!n && !(pts.length && igual(pts[pts.length - 1], nos[a.q].m))) pts.push(nos[a.q].m);
    pts.push(nos[a.p].m);
  });
  const volta: P[] = [];
  for (let q = che.pts.length - 2; q >= 0; q -= 2) volta.push([che.pts[q], che.pts[q + 1]]);
  if (ancora) {
    const t = vetor(che.rumo);
    fechar(paras[chegada], t && [-t[0], -t[1]]);
    pts.push(...volta);
  } else if (che.rumo !== null) pts.push(...volta.slice(igual(pts[pts.length - 1], volta[0]) ? 1 : 0));

  // Dar a volta no mundo para chegar ao vizinho não compensa.
  let longo = 0;
  for (let q = 1; q < pts.length; q++) longo += dist(...pts[q - 1], ...pts[q]);
  if (longo > 160 + dist(...pts[0], ...pts[pts.length - 1]) * (trem ? 1.45 : 1.8)) return null;
  let agua = 0;
  for (let q = 1; q < pts.length; q++) {
    const m = dist(...pts[q - 1], ...pts[q]);
    const t = aguaEm(s, (pts[q][0] + pts[q - 1][0]) / 2, (pts[q][1] + pts[q - 1][1]) / 2);
    if (t === Terreno.Bloqueado) return null;
    agua = t === Terreno.Agua ? agua + m : 0;
    if (agua > VAO) return null;
  }
  return pts.flat();
}

const igual = (a: P, b: P): boolean => a[0] === b[0] && a[1] === b[1];

/**
 * Uma curva macia de `a` a `b` passando perto dos pontos do meio, sem `a` nem `b`. `ta` e `tb`: para que
 * lado ela vai em cada ponta. `livre`: dá para puxar um canto para cá?
 * `serve`: dá para passar aqui? `aberta`: o menor raio de curva (m).
 */
export function curva(
  a: P,
  ta: P | null,
  meio: P[],
  b: P,
  tb: P | null,
  livre: (p: P) => boolean,
  serve = livre,
  aberta = 32,
): P[] {
  const longe = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const l: P[] = [a];
  const primeiro = meio[0] ?? b;
  const ultimo = meio[meio.length - 1] ?? a;
  if (ta) {
    const m = longe(a, primeiro) * 0.45;
    l.push([a[0] + ta[0] * m, a[1] + ta[1] * m]);
  }
  l.push(...meio);
  if (tb) {
    const m = longe(b, ultimo) * 0.45;
    l.push([b[0] - tb[0] * m, b[1] - tb[1] * m]);
  }
  l.push(b);
  // Alisa os cantos da grade, sem tirar a estrada do lugar.
  const [ini, fim] = [ta ? 2 : 1, l.length - (tb ? 2 : 1)];
  for (let n = 0; n < 12; n++)
    for (let k = ini; k < fim; k++) {
      const p: P = [
        l[k][0] * 0.5 + (l[k - 1][0] + l[k + 1][0]) * 0.25,
        l[k][1] * 0.5 + (l[k - 1][1] + l[k + 1][1]) * 0.25,
      ];
      if (livre(l[k]) && livre(p)) l[k] = p;
    }
  const alem = (p: P, q: P): P => [2 * p[0] - q[0], 2 * p[1] - q[1]];
  const c = [alem(l[0], l[1]), ...l, alem(l[l.length - 1], l[l.length - 2])];
  const out: P[] = [];
  for (let k = 0; k + 3 < c.length; k++) {
    const n = Math.max(1, Math.round(longe(c[k + 1], c[k + 2]) / 7));
    for (let q = 0; q < n; q++) {
      const t = q / n;
      const w = [
        (1 - t) ** 3 / 6,
        (3 * t ** 3 - 6 * t * t + 4) / 6,
        (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
        t ** 3 / 6,
      ];
      const p: P = [0, 0];
      for (let o = 0; o < 4; o++) {
        p[0] += c[k + o][0] * w[o];
        p[1] += c[k + o][1] * w[o];
      }
      if (k || q) out.push(p);
    }
  }
  // Curva ainda fechada demais abre aos poucos, empurrando os vizinhos.
  const fixos = [
    ta ? [a[0] - ta[0] * 7, a[1] - ta[1] * 7] : null,
    a,
    ...out,
    b,
    tb ? [b[0] + tb[0] * 7, b[1] + tb[1] * 7] : null,
  ];
  const r = fixos.filter((p): p is P => !!p);
  const de = ta ? 2 : 1;
  for (let n = 0; n < 400; n++) {
    let fechada = false;
    for (let k = de - 1; k <= de + out.length; k++) {
      const [p, q, o] = [r[k - 1], r[k], r[k + 1]];
      if (!p || !o) continue;
      const vira = giro(Math.atan2(q[0] - p[0], q[1] - p[1]), Math.atan2(o[0] - q[0], o[1] - q[1]));
      if ((vira * 2) / (longe(p, q) + longe(q, o) || 1) < 1 / aberta) continue;
      fechada = true;
      for (const m of [k, k - 1, k + 1]) {
        if (m < de || m >= de + out.length) continue;
        const meioDe: P = [(r[m - 1][0] + r[m + 1][0]) / 2, (r[m - 1][1] + r[m + 1][1]) / 2];
        const novo: P = [r[m][0] * 0.4 + meioDe[0] * 0.6, r[m][1] * 0.4 + meioDe[1] * 0.6];
        if (serve(novo)) r[m] = novo;
      }
    }
    if (!fechada) break;
  }
  return r.slice(de, de + out.length);
}
