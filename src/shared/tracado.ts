/**
 * O traçado de uma cidade: uma malha de ruas em volta da praça, com calçadas, quarteirões e lotes. A
 * simulação escolhe os lotes e abre as ruas; a tela desenha as mesmas ruas, porque a conta é uma só.
 *
 * Na malha, `u` corre ao longo dos quarteirões e `v` atravessa. O quarteirão (i, j) tem o meio em
 * (i * QU, j * QV), e o (0, 0) é onde a malha nasceu.
 */

/** De um quarteirão ao seguinte, de meio a meio (m). */
export const QU = 54;
export const QV = 38;
/** Do meio da rua até o meio-fio, e até onde o quarteirão começa. */
export const MEIO_FIO = 2.9;
export const CALCADA = 4.7;
/** Meio quarteirão, sem a calçada. */
export const MU = QU / 2 - CALCADA;
export const MV = QV / 2 - CALCADA;
/** Lotes em cada lado comprido do quarteirão. */
export const LOTES = 5;
export const LARGURA_LOTE = (2 * MU) / LOTES;

export interface Malha {
  /** Onde ela nasceu, no mapa. */
  x: number;
  z: number;
  /** Metros do mapa para cada metro de verdade a leste, naquela latitude. */
  lx: number;
  rot: number;
}

/** O que a tela precisa para desenhar as ruas de uma cidade. */
export interface RuasNaCena {
  g: number;
  malha: Malha;
  /** Quarteirão da praça. */
  praca: [number, number];
  quadras: number[];
  /** Quais deles são do distrito industrial. */
  industria: number[];
  gente: number;
  /** Ruas abertas, na ordem em que foram feitas, e quantas delas já têm asfalto. */
  ruas: number[];
  asfalto: number;
  /** A que está sendo aberta agora, e até onde (0 a 1). */
  abrindo: number;
  feito: number;
  /** Onde as estradas entram: esquina (u, v) e para que lado elas saem (du, dv). */
  saidas: number[][];
  /** 0 = pedra, 1 = com carros e luz elétrica. */
  moderna: boolean;
}

/** Da malha para o mapa. */
export function daMalha(m: Malha, u: number, v: number): [number, number] {
  const [s, c] = [Math.sin(m.rot), Math.cos(m.rot)];
  return [m.x + (u * c + v * s) * m.lx, m.z - u * s + v * c];
}

/** Do mapa para a malha. `volta`: o quanto o mapa mede de leste a oeste. */
export function naMalha(m: Malha, x: number, z: number, volta = 80000): [number, number] {
  let dx = x - m.x;
  dx -= Math.round(dx / volta) * volta;
  dx /= m.lx;
  const dz = z - m.z;
  const [s, c] = [Math.sin(m.rot), Math.cos(m.rot)];
  return [dx * c - dz * s, dx * s + dz * c];
}

/** O quarteirão em que este ponto da malha cai. */
export const quarteiraoDe = (u: number, v: number): [number, number] => [
  Math.round(u / QU),
  Math.round(v / QV),
];

/** Um quarteirão num número só. */
export const codigo = (i: number, j: number): number => (i + 512) * 1024 + j + 512;
export const deCodigo = (q: number): [number, number] => [Math.floor(q / 1024) - 512, (q % 1024) - 512];

// ---------------------------------------------------------------------------
// Ruas: cada trecho entre duas esquinas tem um número
// ---------------------------------------------------------------------------

/** Trecho ao longo de `u`, no lado +v do quarteirão (i, j). */
export const ruaDaFrente = (i: number, j: number): number => ((i + 512) * 1024 + j + 512) * 2;
/** Trecho ao longo de `v`, no lado +u do quarteirão (i, j). */
export const ruaDoLado = (i: number, j: number): number => ((i + 512) * 1024 + j + 512) * 2 + 1;

export interface Trecho {
  /** Corre ao longo de `u`? */
  comprida: boolean;
  /** As duas esquinas, na malha. */
  a: [number, number];
  b: [number, number];
  metros: number;
}

export function trechoDe(rua: number): Trecho {
  const comprida = rua % 2 === 0;
  const q = Math.floor(rua / 2);
  const [i, j] = [Math.floor(q / 1024) - 512, (q % 1024) - 512];
  return comprida
    ? { comprida, a: [(i - 0.5) * QU, (j + 0.5) * QV], b: [(i + 0.5) * QU, (j + 0.5) * QV], metros: QU }
    : { comprida, a: [(i + 0.5) * QU, (j - 0.5) * QV], b: [(i + 0.5) * QU, (j + 0.5) * QV], metros: QV };
}

/** As quatro ruas em volta do quarteirão: frente, fundo, direita e esquerda. */
export const ruasEmVolta = (i: number, j: number): [number, number, number, number] => [
  ruaDaFrente(i, j),
  ruaDaFrente(i, j - 1),
  ruaDoLado(i, j),
  ruaDoLado(i - 1, j),
];

/** Número de uma esquina: o canto +u +v do quarteirão (i, j). */
export const esquina = (u: number, v: number): number =>
  (Math.round(u / QU - 0.5) + 512) * 1024 + Math.round(v / QV - 0.5) + 512;
export const lugarDaEsquina = (e: number): [number, number] => [
  (Math.floor(e / 1024) - 512 + 0.5) * QU,
  ((e % 1024) - 512 + 0.5) * QV,
];

/** Um a cada tantos quarteirões fica verde: vira parque. */
export function ehParque(i: number, j: number): boolean {
  const n = Math.imul(i * 7 + 13, 0x5f356495) ^ Math.imul(j * 5 + 7, 0x1f123bb5);
  return ((n ^ (n >>> 13)) >>> 0) % 11 === 0;
}

// ---------------------------------------------------------------------------
// Lotes
// ---------------------------------------------------------------------------

export interface Lote {
  u: number;
  v: number;
  /** Para onde olha, somado ao rumo da malha. */
  vira: number;
}

/** Até este raio, a construção cabe num lote só; até o outro, em meio quarteirão de fundo. */
const UM_LOTE = 4.7;
const MEIO_FUNDO = 6.7;

/** Os lugares do quarteirão (i, j) em que cabe algo desse raio, todos de frente para a rua. */
export function lotesDe(i: number, j: number, raio: number): Lote[] {
  const [cu, cv] = [i * QU, j * QV];
  const l: Lote[] = [];
  const n = raio <= UM_LOTE ? 1 : raio <= 2 * UM_LOTE ? 2 : 3;
  // Rente à calçada, com um passo de entrada.
  const v = raio <= MEIO_FUNDO ? MV - raio * 0.8 - 0.9 : 0;
  for (let k = 0; k + n <= LOTES; k++) {
    const u = cu - MU + (k + n / 2) * LARGURA_LOTE;
    l.push({ u, v: cv + v, vira: 0 });
    l.push({ u, v: cv - v, vira: Math.PI });
  }
  return l;
}

/** No distrito industrial cabem duas obras grandes por quarteirão, com um pátio na frente de cada uma. */
export const PATIO = 3;
export function lotesDaIndustria(i: number, j: number): Lote[] {
  return [-1, 1].map((k) => ({ u: i * QU + k * (MU / 2), v: j * QV - PATIO, vira: 0 }));
}

/** O fundo dos lotes, no meio do quarteirão: poço, tear, carrinho, e outras coisas pequenas. */
export function quintaisDe(i: number, j: number): Lote[] {
  const l: Lote[] = [];
  for (let k = 0; k < LOTES * 2; k++)
    l.push({ u: i * QU - MU + (k + 0.5) * (LARGURA_LOTE / 2), v: j * QV, vira: k % 2 ? Math.PI : 0 });
  return l;
}

/** Postes de um trecho: dos dois lados, desencontrados, junto do meio-fio. `vira` olha para a rua. */
export function postesDe(rua: number): Lote[] {
  const { comprida, a, b } = trechoDe(rua);
  const onde = comprida ? [0.22, 0.5, 0.78] : [0.3, 0.7];
  return onde.map((f, k) => {
    const lado = (k + (rua >> 1)) % 2 ? 1 : -1;
    const [u, v] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const s = lado * (MEIO_FIO + 0.45);
    return comprida
      ? { u, v: v + s, vira: lado > 0 ? Math.PI : 0 }
      : { u: u + s, v, vira: lado > 0 ? -Math.PI / 2 : Math.PI / 2 };
  });
}

/** Metros deste ponto da malha até o meio do trecho mais próximo dele. */
export function ateARua(rua: number, u: number, v: number): number {
  const { a, b } = trechoDe(rua);
  const du = Math.max(a[0] - u, 0, u - b[0]);
  const dv = Math.max(a[1] - v, 0, v - b[1]);
  return Math.hypot(du, dv);
}
