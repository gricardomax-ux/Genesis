/**
 * Estradas entre povos amigos. Um povo que sabe abrir estrada escolhe um vizinho com quem se dá bem, acha o
 * melhor caminho (desvia de morro, atravessa rio só onde é estreito, com ponte) e a abre aos poucos.
 */
import { K } from '../cultura/saberes';
import type { Simulacao } from '../simulacao';
import { emGuerra } from '../social/guerras';
import { relacaoGrupos, type Grupo } from '../social/grupos';
import { RAIO_MURALHA, TipoConstrucao } from './construcoes';
import type { Campo } from './campo-fluxo';
import { ALCANCE_MURADO, CampoMurado, ENTRE_CIDADES } from './campo-murado';
import { dist, dx, leste } from './geo';
import { Terreno } from './navegacao';
import { limparLugar } from './arvores';
import { daMalha, esquina, lugarDaEsquina, naMalha, trechoDe } from '../../shared/tracado';
import { cidadeEm, tracadoDe, type Tracado } from './urbe';

/** De que ela é feita agora. */
export const enum Piso {
  Pedra = 0,
  Asfalto = 1,
}

export interface Via {
  a: number;
  b: number;
  piso: Piso;
  /** Corre trilho ao lado dela? Até onde já foi posto (0 a 1). */
  trilho: number;
  /** Pontos do caminho: x, z, x, z... */
  pts: number[];
  /** Metros até cada ponto. */
  ate: number[];
  /** Até onde já foi aberta (0 a 1). */
  feito: number;
  /** O que se faz nela agora, depois de aberta. */
  melhora?: 'trilho' | 'asfalto';
  /** Até onde já foi asfaltada (0 a 1). */
  asfalto?: number;
}

const PERTO = 80;
const LONGE = 620;
const LADO = 10;
/** Vão mais largo que uma ponte vence (m). */
const VAO = 45;
/** Quantos caminhos saem de cada povo. */
const POR_POVO = 3;
/** Quem já chega lá por outras estradas, sem dar muita volta, não abre mais uma. */
const VOLTA = 1.6;
const PERNAS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** O melhor caminho a pé de a até b, ou null se não há. */
function tracar(s: Simulacao, a: Grupo, b: Grupo): number[] | null {
  const lx = leste((a.z + b.z) / 2);
  const [vx, vz] = [dx(a.x, a.z, b.x, b.z), b.z - a.z];
  const folga = 130;
  const [x0, x1] = [Math.min(0, vx) - folga, Math.max(0, vx) + folga];
  const [z0, z1] = [Math.min(0, vz) - folga, Math.max(0, vz) + folga];
  const L = Math.ceil((x1 - x0) / LADO);
  const A = Math.ceil((z1 - z0) / LADO);
  const onde = (k: number): [number, number] => [
    a.x + (x0 + (k % L) * LADO) * lx,
    a.z + z0 + Math.floor(k / L) * LADO,
  ];
  const casa = (x: number, z: number) => Math.round((z - z0) / LADO) * L + Math.round((x - x0) / LADO);
  const custo = new Float32Array(L * A).fill(-1);
  const alto = new Float32Array(L * A);
  // Aproveita o que já foi aberto por perto.
  const jaTem = new Set<number>();
  for (const v of s.vias)
    if (dist(v.pts[0], v.pts[1], a.x, a.z) < 900)
      for (let m = 0; m < comprimento(v); m += LADO / 2) {
        const [x, z] = pontoDaVia(v, m);
        const [i, j] = [Math.round((dx(a.x, a.z, x, z) - x0) / LADO), Math.round((z - a.z - z0) / LADO)];
        if (i >= 0 && i < L && j >= 0 && j < A) jaTem.add(j * L + i);
      }
  const pesar = (k: number): number => {
    if (custo[k] >= 0) return custo[k];
    const [x, z] = onde(k);
    const t = s.nav.custoEm(x, z);
    alto[k] = s.nav.altura(x, z);
    let c = t === Terreno.Bloqueado ? Infinity : t === Terreno.Agua ? 9 : t === Terreno.Ingreme ? 5 : 1;
    if (c < 9)
      s.construcoes.perto(x, z, 8, (q) => {
        if (s.construcoes.tipo[q] !== TipoConstrucao.Muralha) c += 3;
      });
    if (c < 2 && jaTem.has(k)) c = 0.35;
    return (custo[k] = c);
  };
  const [de, para] = [casa(0, 0), casa(vx, vz)];
  const d = new Float32Array(L * A).fill(Infinity);
  const veio = new Int32Array(L * A).fill(-1);
  const falta = (k: number) => {
    const [i, j] = [(para % L) - (k % L), Math.floor(para / L) - Math.floor(k / L)];
    return Math.hypot(i, j) * LADO * 0.35;
  };
  const fila: [number, number][] = [[falta(de), de]];
  d[de] = 0;
  while (fila.length) {
    let m = 0;
    for (let q = 1; q < fila.length; q++) if (fila[q][0] < fila[m][0]) m = q;
    const [nota, k] = fila[m];
    fila[m] = fila[fila.length - 1];
    fila.pop();
    if (k === para) break;
    if (nota > d[k] + falta(k) + 0.01) continue;
    const [i, j] = [k % L, Math.floor(k / L)];
    for (const [di, dj] of PERNAS) {
      if (i + di < 0 || i + di >= L || j + dj < 0 || j + dj >= A) continue;
      const u = k + dj * L + di;
      const c = pesar(u);
      if (c === Infinity) continue;
      const nd = Math.fround(d[k] + LADO * (di && dj ? Math.SQRT2 : 1) * c + Math.abs(alto[u] - alto[k]) * 6);
      if (nd < d[u]) {
        d[u] = nd;
        veio[u] = k;
        fila.push([nd + falta(u), u]);
      }
    }
  }
  if (d[para] === Infinity) return null;
  const nos: [number, number][] = [];
  let agua = 0;
  for (let k = para; k >= 0; k = veio[k]) {
    agua = custo[k] === 9 ? agua + LADO : 0;
    if (agua > VAO) return null;
    nos.push(onde(k));
  }
  nos.reverse();
  nos[0] = [a.x, a.z];
  nos[nos.length - 1] = [b.x, b.z];
  // Sem os degraus da grade: curvas largas, que ainda passam por onde o caminho passou.
  let l = nos.filter((_, k) => k % 3 === 0 || k === nos.length - 1);
  for (let v = 0; v < 3; v++) {
    const n: [number, number][] = [l[0]];
    for (let k = 0; k + 1 < l.length; k++) {
      const [p, q] = [l[k], l[k + 1]];
      n.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
      n.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    n.push(l[l.length - 1]);
    l = n;
  }
  for (const [x, z] of l) if (s.nav.custoEm(x, z) === Terreno.Bloqueado) return null;
  // Começa e termina na beira da praça, e não em cima da fogueira.
  const fica = l.filter(([x, z]) => dist(x, z, a.x, a.z) > 9 && dist(x, z, b.x, b.z) > 9);
  return fica.length > 3 ? fica.flat() : null;
}

/** Metros de um povo a outro pelas estradas que já existem, ou Infinity. */
export function porEstrada(s: Simulacao, a: number, b: number): number {
  const d = new Map<number, number>([[a, 0]]);
  const fila = [a];
  while (fila.length) {
    const g = fila.shift()!;
    for (const v of s.vias) {
      const o = v.a === g ? v.b : v.b === g ? v.a : -1;
      if (o < 0) continue;
      const nd = d.get(g)! + comprimento(v);
      if (nd < (d.get(o) ?? 2500)) {
        d.set(o, nd);
        fila.push(o);
      }
    }
  }
  return d.get(b) ?? Infinity;
}

/** Já é coisa de todo dia naquele povo? */
export const povoSabe = (s: Simulacao, g: number, k: K = K.Estrada): boolean => {
  const r = s.multidao.resumos.get(g);
  const n = r ? r.gente.length : (s.membros[g]?.length ?? 0);
  if (!n) return false;
  if (!r) return s.saberDoGrupo(g)[k] / n > 0.15;
  let sabem = 0;
  for (const q of r.gente) if (s.multidao.sabeDe(q, k)) sabem++;
  return sabem / n > 0.15;
};

/** Lugar da via a tantos metros do começo: [x, z, para que lado ela vai]. */
export function pontoDaVia(v: Via, metros: number): [number, number, number] {
  const n = v.ate.length;
  let k = 1;
  while (k < n - 1 && v.ate[k] < metros) k++;
  const t = Math.max(0, Math.min(1, (metros - v.ate[k - 1]) / Math.max(0.01, v.ate[k] - v.ate[k - 1])));
  const [x0, z0, x1, z1] = [v.pts[k * 2 - 2], v.pts[k * 2 - 1], v.pts[k * 2], v.pts[k * 2 + 1]];
  return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(dx(x0, z0, x1, z1), z1 - z0)];
}
export const comprimento = (v: Via): number => v.ate[v.ate.length - 1];

/** Os pontos do que já foi aberto. */
export function abertos(v: Via): number[] {
  if (v.feito >= 1) return v.pts;
  const ate = v.feito * comprimento(v);
  let n = v.ate.findIndex((d) => d > ate);
  if (n < 0) n = v.ate.length;
  const [x, z] = pontoDaVia(v, ate);
  return [...v.pts.slice(0, n * 2), x, z];
}

/** Onde a obra parou, `antes` metros para trás. Ela sai sempre da ponta `a`. */
export const frenteDaVia = (v: Via, antes: number): [number, number, number] =>
  pontoDaVia(v, Math.max(1, ondeParou(v) * comprimento(v) - antes));

/** A via que falta abrir de um povo, ou -1. */
export const viaEmObra = (s: Simulacao, g: number): number =>
  s.vias.findIndex(
    (v) =>
      (v.feito < 1 && (v.a === g || (v.b === g && v.feito > 0.5))) ||
      (v.feito >= 1 && !!v.melhora && (v.a === g || (v.b === g && ondeParou(v) > 0.5))),
  );

/** Até onde vai a obra de agora (0 a 1). */
const ondeParou = (v: Via): number =>
  v.feito < 1 ? v.feito : v.melhora === 'trilho' ? v.trilho : v.melhora ? (v.asfalto ?? 0) : 1;

/** A gente que trabalhou nela adiantou tantos metros. */
export function adiantarVia(s: Simulacao, v: Via, metros: number): void {
  if (v.feito >= 1) {
    if (v.melhora) melhorarVia(s, v, metros);
    return;
  }
  const antes = v.feito;
  v.feito = Math.min(1, v.feito + metros / comprimento(v));
  abrirFaixa(s, v, antes * comprimento(v), v.feito * comprimento(v));
  bater(s, v, antes * comprimento(v), v.feito * comprimento(v));
  s.versaoVias++;
  if (v.feito >= 1)
    s.evento('descoberta', `A estrada entre ${s.grupos[v.a].nome} e ${s.grupos[v.b].nome} ficou pronta.`);
}

function melhorarVia(s: Simulacao, v: Via, metros: number): void {
  const ate = Math.min(1, ondeParou(v) + metros / comprimento(v));
  const [a, b] = [s.grupos[v.a].nome, s.grupos[v.b].nome];
  if (v.melhora === 'trilho') {
    abrirFaixa(s, v, v.trilho * comprimento(v), ate * comprimento(v));
    v.trilho = ate;
  } else v.asfalto = ate;
  if (ate >= 1) {
    s.evento(
      'descoberta',
      v.melhora === 'trilho'
        ? `O trem já vai de ${a} a ${b}.`
        : `A estrada entre ${a} e ${b} está toda asfaltada.`,
    );
    if (v.melhora === 'asfalto') v.piso = Piso.Asfalto;
    v.melhora = undefined;
  }
  s.versaoVias++;
}

/** Do meio da estrada ao meio do trilho que corre do lado dela, e o que ele ocupa. */
const LADO_TRILHO = 6.5;
const FAIXA = LADO_TRILHO + 1.6;

/** O que cresce ou foi erguido no caminho da estrada (e do trilho) sai antes de ela passar. */
export function abrirFaixa(s: Simulacao, v: Via, de = 0, ate = comprimento(v)): void {
  const c = s.construcoes;
  const largo = v.trilho > 0 || v.melhora === 'trilho' ? FAIXA : 3.6;
  for (let m = de; m <= ate + 3; m += 3.5) {
    const [x, z] = pontoDaVia(v, m);
    if (cidadeEm(s, x, z) >= 0) continue;
    limparLugar(s, x, z, largo + 1.6, true);
    c.perto(x, z, largo + 6, (k, d2) => {
      const t = c.oQueE(k);
      if (t >= TipoConstrucao.Ferraria && t !== TipoConstrucao.Poste && t !== TipoConstrucao.Sobrado) return;
      if (t === TipoConstrucao.Pintura || t === TipoConstrucao.Cerca || t === TipoConstrucao.Fogueira) return;
      if (t === TipoConstrucao.Deposito || t === TipoConstrucao.Celeiro || t === TipoConstrucao.Pilha) return;
      if (Math.sqrt(d2) < largo + c.raioDe(k) * 0.8) c.remover(k);
    });
  }
}

/** O chão da estrada é firme: quem passa anda melhor, e prefere ir por ela. */
function bater(s: Simulacao, v: Via, de: number, ate: number): void {
  for (let m = de; m <= ate; m += 2.4) {
    const [x, z] = pontoDaVia(v, m);
    s.trilhas.pisar(x, z, 700);
  }
}

/** Uma vez por dia: povos escolhem para onde abrir, e as obras andam. */
export function estradasDiarias(s: Simulacao): void {
  const dia = Math.floor(s.tempo / 600);
  for (const g of s.grupos) {
    if (!g.ativo || !g.aldeia || (g.id * 7 + dia) % 20 || !povoSabe(s, g.id)) continue;
    const minhas = s.vias.filter((v) => v.a === g.id || v.b === g.id);
    if (minhas.length >= POR_POVO || minhas.some((v) => v.feito < 1)) continue;
    let melhor: Grupo | null = null;
    let nota = Infinity;
    for (const o of s.gruposPerto(g.x, g.z, LONGE)) {
      if (o.id === g.id || !o.aldeia || minhas.some((v) => v.a === o.id || v.b === o.id)) continue;
      const d = dist(g.x, g.z, o.x, o.z);
      if (d < PERTO || emGuerra(s, g.id, o.id) || ruasSeTocam(g.tracado, o.tracado)) continue;
      const r = relacaoGrupos(s, g.id, o.id);
      if (minhas.length && porEstrada(s, g.id, o.id) < d * VOLTA) continue;
      if (r < -0.1 || (s.semFonte.get(chaveDe(g.id, o.id)) ?? 0) > s.tempo) continue;
      const v = d * (1.2 - r);
      if (v < nota) [nota, melhor] = [v, o];
    }
    if (!melhor) continue;
    const pts = tracar(s, g, melhor);
    if (!pts) {
      s.semFonte.set(chaveDe(g.id, melhor.id), s.tempo + 24000 * 30);
      continue;
    }
    const ate = [0];
    for (let k = 2; k < pts.length; k += 2)
      ate.push(ate[ate.length - 1] + dist(pts[k - 2], pts[k - 1], pts[k], pts[k + 1]));
    s.vias.push({ a: g.id, b: melhor.id, piso: Piso.Pedra, trilho: 0, pts, ate, feito: 0 });
    s.versaoVias++;
    cortarNaCidade(s, g.id);
    cortarNaCidade(s, melhor.id);
  }
  for (let k = s.vias.length - 1; k >= 0; k--) {
    const v = s.vias[k];
    const [a, b] = [s.grupos[v.a], s.grupos[v.b]];
    if (!a?.ativo || !b?.ativo || emGuerra(s, v.a, v.b)) {
      // Sem ninguém numa das pontas, o mato engole a estrada em alguns anos.
      if (!s.rng.chance(a?.ativo && b?.ativo ? 0 : 0.01)) continue;
      s.vias.splice(k, 1);
      s.versaoVias++;
      continue;
    }
    // De longe, as duas pontas trabalham; de perto, quem trabalha é a gente que se vê (e a cidade em volta).
    const abre = (g: number) => (s.multidao.resumos.has(g) ? s.tamanho(g) * 0.05 : s.grupos[g].fora * 0.05);
    if (v.feito >= 1 && !v.melhora && (k * 7 + dia) % 20 === 0) {
      const sabem = (q: K) => povoSabe(s, v.a, q) && povoSabe(s, v.b, q);
      if (v.piso !== Piso.Asfalto && sabem(K.Carro)) v.melhora = 'asfalto';
      // Quem já tem carro não abre mais linha de trem em toda parte.
      else if (v.trilho < 1 && sabem(K.Trem)) v.melhora = 'trilho';
    }
    if (v.feito < 1 || v.melhora) adiantarVia(s, v, Math.min(30, abre(v.a) + abre(v.b)));
    else if (dia % 10 === 0 && !(s.multidao.resumos.has(v.a) && s.multidao.resumos.has(v.b)))
      bater(s, v, 0, comprimento(v));
  }
}

// ---------------------------------------------------------------------------
// Onde a estrada encontra as ruas
// ---------------------------------------------------------------------------

/** As ruas das duas cidades já se encontram: não falta estrada entre elas. */
function ruasSeTocam(a: Tracado | null, b: Tracado | null): boolean {
  if (!a || !b || a.malha.x !== b.malha.x || a.malha.z !== b.malha.z) return false;
  const cantos = (t: Tracado) =>
    new Set(t.ruas.flatMap((r) => [esquina(...trechoDe(r).a), esquina(...trechoDe(r).b)]));
  const de = cantos(a);
  for (const e of cantos(b)) if (de.has(e)) return true;
  return false;
}

/** A esquina da cidade mais perto deste ponto. */
function esquinaPerto(t: Tracado, x: number, z: number): [number, number] | null {
  const [u, v] = naMalha(t.malha, x, z);
  let melhor: [number, number] | null = null;
  let d = Infinity;
  for (const r of [...t.ruas, ...t.fila]) {
    const m = trechoDe(r);
    for (const p of [m.a, m.b]) {
      const q = Math.hypot(p[0] - u, p[1] - v);
      if (q < d) [d, melhor] = [q, lugarDaEsquina(esquina(...p))];
    }
  }
  return melhor && daMalha(t.malha, ...melhor);
}

const medir = (pts: number[]): number[] => {
  const ate = [0];
  for (let k = 2; k < pts.length; k += 2)
    ate.push(ate[ate.length - 1] + dist(pts[k - 2], pts[k - 1], pts[k], pts[k + 1]));
  return ate;
};

/**
 * Dentro da cidade quem leva são as ruas: a estrada para na esquina mais próxima. A que só passava por ela
 * vira duas, uma de cada lado.
 */
export function cortarNaCidade(s: Simulacao, g: number): void {
  const t = tracadoDe(s, g);
  if (!t) return;
  const { x: gx, z: gz } = s.grupos[g];
  for (let n = s.vias.length - 1; n >= 0; n--) {
    const v = s.vias[n];
    if (dist(v.pts[0], v.pts[1], gx, gz) > comprimento(v) + t.raio + 20) continue;
    const pontos: [number, number][] = [];
    for (let k = 0; k < v.pts.length; k += 2) pontos.push([v.pts[k], v.pts[k + 1]]);
    const dentro = pontos.map(([x, z]) => dist(x, z, gx, gz) < t.raio + 12 && cidadeEm(s, x, z, 3) === g);
    if (v.a === g) dentro[0] = true;
    if (v.b === g) dentro[dentro.length - 1] = true;
    if (!dentro.includes(true)) continue;
    // Os trechos que sobram do lado de fora, na ordem em que a estrada ia.
    const fora: [number, number][][] = [[]];
    dentro.forEach((d, k) => {
      if (!d) fora[fora.length - 1].push(pontos[k]);
      else if (fora[fora.length - 1].length) fora.push([]);
    });
    const comeca = !dentro[0];
    const acaba = !dentro[dentro.length - 1];
    const pedacos = fora.filter((l) => l.length > 2);
    const novas: Via[] = [];
    const por = (a: number, b: number, l: [number, number][], daCidade: boolean, paraCidade: boolean) => {
      const p = daCidade ? esquinaPerto(t, ...l[0]) : null;
      const q = paraCidade ? esquinaPerto(t, ...l[l.length - 1]) : null;
      const pts = [...(p ? [p] : []), ...l, ...(q ? [q] : [])].flat();
      const ate = medir(pts);
      if (a === b || ate[ate.length - 1] < 25) return;
      if (s.vias.some((o) => o !== v && ((o.a === a && o.b === b) || (o.a === b && o.b === a)))) return;
      novas.push({ ...v, a, b, pts, ate });
    };
    if (pedacos.length) {
      if (v.a === g) por(g, v.b, pedacos[pedacos.length - 1], true, dentro[dentro.length - 1] && v.b === g);
      else if (v.b === g) por(v.a, g, pedacos[0], false, true);
      else {
        if (comeca) por(v.a, g, pedacos[0], false, true);
        if (acaba) por(g, v.b, pedacos[pedacos.length - 1], true, false);
      }
    }
    s.vias.splice(n, 1, ...novas);
    s.versaoVias++;
  }
}

/** Dois números viram uma chave que não se confunde com as de `semFonte` (que são povo*64 + material). */
const chaveDe = (a: number, b: number): number => -1 - (Math.min(a, b) * 65536 + Math.max(a, b));

/** Passa uma estrada por aqui? (Para ninguém construir em cima dela.) */
export function naEstrada(s: Simulacao, x: number, z: number, folga: number): boolean {
  const perto = folga + FAIXA;
  const casas = casasDasVias(s);
  // O leste encolhe perto dos polos: procura uma casa a mais para os lados.
  const li = Math.ceil(perto / leste(z) / CASA_VIA);
  const lj = Math.ceil(perto / CASA_VIA);
  const [ci, cj] = [Math.floor(x / CASA_VIA), Math.floor(z / CASA_VIA)];
  for (let j = cj - lj; j <= cj + lj; j++)
    for (let i = ci - li; i <= ci + li; i++) {
      const l = casas.get(i * 1e6 + j);
      if (l) for (let k = 0; k < l.length; k += 2) if (dist(x, z, l[k], l[k + 1]) < perto) return true;
    }
  return false;
}

const CASA_VIA = 16;
/** Os pontos de todas as estradas, por quadrado do mapa. Refeito quando surge estrada nova. */
const casasDe = new WeakMap<Simulacao, { versao: string; casas: Map<number, number[]> }>();
function casasDasVias(s: Simulacao): Map<number, number[]> {
  const guardadas = casasDe.get(s);
  let pontos = 0;
  for (const v of s.vias) pontos += v.pts.length;
  const versao = `${s.vias.length}:${pontos}`;
  if (guardadas?.versao === versao) return guardadas.casas;
  const casas = new Map<number, number[]>();
  for (const { pts } of s.vias)
    for (let k = 0; k < pts.length; k += 2) {
      const chave = Math.floor(pts[k] / CASA_VIA) * 1e6 + Math.floor(pts[k + 1] / CASA_VIA);
      const l = casas.get(chave);
      if (l) l.push(pts[k], pts[k + 1]);
      else casas.set(chave, [pts[k], pts[k + 1]]);
    }
  casasDe.set(s, { versao, casas });
  return casas;
}

/** Metros do meio da rua até o poste, e de um poste ao outro. */
const BEIRA = 4.2;
const ENTRE_POSTES = 13;
/** Um lugar na beira das estradas do povo g, dentro da cidade, longe dos outros postes. */
export function beiraDaEstrada(s: Simulacao, g: number, ate: number): [number, number] | null {
  const { x: gx, z: gz } = s.grupos[g];
  const minhas = s.vias.filter((v) => v.feito >= 1 && (v.a === g || v.b === g));
  if (!minhas.length) return null;
  const c = s.construcoes;
  for (let t = 0; t < 24; t++) {
    const v = minhas[s.rng.inteiro(0, minhas.length - 1)];
    const n = v.pts.length / 2;
    if (n < 2) continue;
    // Os pontos do lado do povo: a ponta dele é o começo ou o fim do caminho.
    const k = v.a === g ? s.rng.inteiro(0, n - 2) : n - 2 - s.rng.inteiro(0, n - 2);
    const [ax, az, bx, bz] = [v.pts[k * 2], v.pts[k * 2 + 1], v.pts[k * 2 + 2], v.pts[k * 2 + 3]];
    const longo = Math.hypot(bx - ax, bz - az);
    if (longo < 0.5) continue;
    const f = s.rng.real();
    const lado = s.rng.chance(0.5) ? BEIRA : -BEIRA;
    const x = ax + (bx - ax) * f + ((bz - az) / longo) * lado;
    const z = az + (bz - az) * f - ((bx - ax) / longo) * lado;
    if (dist(x, z, gx, gz) > ate || !s.nav.passavel(x, z)) continue;
    let livre = true;
    c.perto(x, z, ENTRE_POSTES, (q) => {
      if (c.oQueE(q) === TipoConstrucao.Poste) livre = false;
    });
    if (livre && s.cabe(TipoConstrucao.Poste, x, z, s.grupos[g])) return [x, z];
  }
  return null;
}

/** Para que lado fica a estrada mais próxima, para o poste iluminar a rua. */
export function rumoDaEstrada(s: Simulacao, x: number, z: number): number | null {
  let melhor = 12;
  let rumo: number | null = null;
  for (const v of s.vias) {
    if (dist(x, z, v.pts[0], v.pts[1]) > comprimento(v) + 12) continue;
    for (let k = 0; k + 3 < v.pts.length; k += 2) {
      const [ax, az] = [v.pts[k], v.pts[k + 1]];
      const [dx, dz] = [v.pts[k + 2] - ax, v.pts[k + 3] - az];
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const [px, pz] = [ax + dx * f, az + dz * f];
      const d = dist(x, z, px, pz);
      if (d < melhor) [melhor, rumo] = [d, Math.atan2(px - x, pz - z)];
    }
  }
  return rumo;
}

/** Quantos portões tem a muralha, em cruz. */
export const PORTOES = 4;

/**
 * O caminho `campo` para quem está perto de uma cidade murada: passa pelos portões. `qual` diz que caminho
 * é (o povo a que ele leva, ou -1 para a água).
 */
export function porPortoes(s: Simulacao, i: number, campo: Campo, qual: number): Campo {
  const p = s.pessoas;
  const c = s.construcoes;
  // A cidade mais próxima manda: na divisa entre duas, ninguém fica indo e voltando.
  let k = -1;
  let menor = ALCANCE_MURADO;
  for (const q of s.muralhas) {
    const d = dist(p.x[i], p.z[i], c.x[q], c.z[q]);
    if (d < menor) [menor, k] = [d, q];
  }
  if (k < 0) return campo;
  const chave = k * 65536 + qual + 1;
  let m = s.murados.get(chave);
  if (m && m.base === campo && m.conferido === s.tick) return m;
  const muradas = [k, ...vizinhasMuradas(s, k)].map((q) => ({
    cx: c.x[q],
    cz: c.z[q],
    portoes: portoesDe(s, q),
  }));
  const mudou = () =>
    m!.muradas.length !== muradas.length ||
    m!.muradas.some(
      (a, n) =>
        a.cx !== muradas[n].cx ||
        (a.portoes !== muradas[n].portoes && a.portoes.join() !== muradas[n].portoes.join()),
    );
  if (!m || m.base !== campo || mudou()) {
    m = new CampoMurado(s.nav, campo, c.x[k], c.z[k], muradas);
    s.murados.set(chave, m);
  }
  m.conferido = s.tick;
  return m;
}

/**
 * Pedra não se atravessa. Quem vai para o outro lado anda junto da muralha até o portão que encurta o
 * caminho, e passa por ele. Quem só ia cortar por dentro dá a volta. Devolve verdadeiro se desviou.
 */
export function pelaMuralha(s: Simulacao, i: number, x0: number, z0: number, passo: number): boolean {
  const p = s.pessoas;
  const c = s.construcoes;
  const R = RAIO_MURALHA;
  const junto = Math.max(2.5, passo + 1);
  for (const k of s.muralhas) {
    const [cx, cz] = [c.x[k], c.z[k]];
    const d0 = dist(x0, z0, cx, cz);
    if (Math.abs(d0 - R) > junto) continue;
    const dentro = d0 < R;
    const [ax, az] = [p.alvoX[i], p.alvoZ[i]];
    const la = dist(ax, az, cx, cz);
    if (s.muralhas.some((q) => q !== k && dist(x0, z0, c.x[q], c.z[q]) < ENTRE_CIDADES)) continue;
    // O que fica bem na linha dela se alcança dos dois lados; e a beira da água a interrompe.
    if (Math.abs(la - R) < 3 || s.campoAgua.distanciaEm(x0, z0) < 8) continue;
    const cruza = dentro !== la < R;
    if (!cruza && dentro === dist(p.x[i], p.z[i], cx, cz) < R) continue;
    const eu = Math.atan2(dx(cx, cz, x0, z0), z0 - cz);
    const ate = (a: number) => Math.atan2(Math.sin(a - eu), Math.cos(a - eu));
    let [vira, r] = [0, d0];
    if (cruza) {
      let menor = Infinity;
      for (const a of portoesDe(s, k)) {
        const m = Math.abs(ate(a)) * R + dist(cx + Math.sin(a) * R * leste(cz), cz + Math.cos(a) * R, ax, az);
        if (m < menor) [menor, vira] = [m, ate(a)];
      }
      // Sem portão por onde se passe, há vãos: segue.
      if (menor === Infinity) return false;
      // No portão, atravessa reto.
      if (Math.abs(vira) * R < 1.6) [vira, r] = [0, d0 + (dentro ? passo : -passo)];
    } else vira = ate(Math.atan2(dx(cx, cz, ax, az), az - cz));
    if (r === d0) r = dentro ? Math.min(d0, R - 1.4) : Math.max(d0, R + 1.4);
    const a = eu + Math.sign(vira) * Math.min(Math.abs(vira), passo / R);
    const [nx, nz] = [cx + Math.sin(a) * r * leste(cz), cz + Math.cos(a) * r];
    if (!s.nav.passavel(nx, nz)) return false;
    p.rumo[i] = Math.atan2(dx(x0, z0, nx, nz), nz - z0);
    [p.x[i], p.z[i]] = [nx, nz];
    p.travado[i] = 0;
    return true;
  }
  return false;
}

/** As outras muralhas que tocam o pedaço de mapa em volta da muralha k. */
function vizinhasMuradas(s: Simulacao, k: number): number[] {
  if (s.muralhas.length < 2) return [];
  const c = s.construcoes;
  return s.muralhas.filter((q) => q !== k && dist(c.x[q], c.z[q], c.x[k], c.z[k]) < ALCANCE_MURADO * 2.1);
}

/** Ângulos em que se passa pela muralha k: os portões e onde uma estrada a cruza. */
function portoesDe(s: Simulacao, k: number): number[] {
  const c = s.construcoes;
  const guardados = s.portoes.get(k);
  if (guardados) return guardados;
  const [cx, cz] = [c.x[k], c.z[k]];
  const l: number[] = [];
  for (let n = 0; n < PORTOES; n++) {
    const a = c.rot[k] + (n / PORTOES) * Math.PI * 2;
    const em = (r: number) => s.nav.custoEm(cx + Math.sin(a) * r * leste(cz), cz + Math.cos(a) * r);
    if ([-4, 0, 4].every((r) => em(RAIO_MURALHA + r) !== Terreno.Bloqueado)) l.push(a);
  }
  for (const v of s.vias)
    if (v.feito >= 1 && (v.a === c.grupo[k] || v.b === c.grupo[k]))
      for (let n = 2; n < v.pts.length; n += 2) {
        const [x, z] = [v.pts[n], v.pts[n + 1]];
        const antes = dist(v.pts[n - 2], v.pts[n - 1], cx, cz) < RAIO_MURALHA;
        if (antes !== dist(x, z, cx, cz) < RAIO_MURALHA) l.push(Math.atan2(dx(cx, cz, x, z), z - cz));
      }
  s.portoes.set(k, l);
  return l;
}

/** Vai de um povo a outro pela estrada que os liga: o próximo ponto dela, ou null se não há. */
export function pelaEstrada(s: Simulacao, i: number, g: number): [number, number] | null {
  const p = s.pessoas;
  const v = s.vias.find(
    (v) => v.feito >= 1 && ((v.a === g && v.b === p.bando[i]) || (v.b === g && v.a === p.bando[i])),
  );
  if (!v) return null;
  let melhor = -1;
  // Quem sai do meio de uma cidade grande procura a estrada onde as ruas acabam.
  let d = 60 + Math.max(tracadoDe(s, g)?.raio ?? 0, tracadoDe(s, p.bando[i])?.raio ?? 0);
  for (let k = 0; k < v.ate.length; k++) {
    const e = dist(p.x[i], p.z[i], v.pts[k * 2], v.pts[k * 2 + 1]);
    if (e < d) [d, melhor] = [e, k];
  }
  if (melhor < 0) return null;
  const passo = v.b === g ? 1 : -1;
  // O ponto uns 8 m à frente; no fim dela, segue como antes.
  const quer = v.ate[melhor] + passo * 8;
  if (quer <= 0 || quer >= comprimento(v)) return null;
  const [x, z] = pontoDaVia(v, quer);
  return [x, z];
}
