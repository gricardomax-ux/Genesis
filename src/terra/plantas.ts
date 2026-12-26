/** O que nasce em cada canto da Terra. A tela desenha e a simulação colhe exatamente as mesmas plantas. */
import { LARGURA, type Terra } from './dados';

const RAIO = LARGURA / (2 * Math.PI);
const encolhe = (z: number) => Math.max(0.02, Math.cos(z / RAIO));

/** Lado de cada quadrado de plantas, em metros. */
export const LADO = 64;

export enum Planta {
  Copada,
  Pinheiro,
  Palmeira,
  Acacia,
  Cacto,
  Arbusto,
  /** De longe, a mesma árvore e o mesmo arbusto com bem menos triângulos. */
  CopadaLonge,
  ArbustoLonge,
  Pedra,
}
const N_PLANTAS = 6;
/** Números por planta: x, y, z, tamanho, giro, planta, tom. */
export const CAMPOS_PLANTA = 7;

/** Por clima (código de Köppen-Geiger): plantas por quadrado e a chance de cada uma. */
const FLORA: [quantas: number, ...chances: number[]][] = (() => {
  //            quantas  copada pinh  palm  acácia cacto arbusto
  const selva: [number, ...number[]] = [44, 0.76, 0, 0.12, 0, 0, 0.12];
  const moncao: [number, ...number[]] = [28, 0.72, 0, 0.14, 0, 0, 0.14];
  const savana: [number, ...number[]] = [6, 0.14, 0, 0.02, 0.5, 0, 0.34];
  const deserto: [number, ...number[]] = [0.5, 0, 0, 0.04, 0.06, 0.4, 0.5];
  const deserFrio: [number, ...number[]] = [0.6, 0, 0, 0, 0, 0.1, 0.9];
  const semiarido: [number, ...number[]] = [3, 0.04, 0, 0, 0.36, 0.1, 0.5];
  const estepe: [number, ...number[]] = [2, 0.1, 0.05, 0, 0, 0, 0.85];
  const mediter: [number, ...number[]] = [8, 0.4, 0.15, 0.02, 0, 0, 0.43];
  const temper: [number, ...number[]] = [15, 0.72, 0.13, 0, 0, 0, 0.15];
  const contin: [number, ...number[]] = [15, 0.45, 0.42, 0, 0, 0, 0.13];
  const taiga: [number, ...number[]] = [23, 0.05, 0.87, 0, 0, 0, 0.08];
  const tundra: [number, ...number[]] = [1, 0, 0.04, 0, 0, 0, 0.96];
  const nada: [number, ...number[]] = [0, 0, 0, 0, 0, 0, 0];
  const tres = <X>(x: X) => [x, x, x];
  return [
    nada,
    selva,
    moncao,
    savana,
    deserto,
    deserFrio,
    semiarido,
    estepe,
    ...tres(mediter),
    ...tres(temper),
    ...tres(temper),
    ...[contin, contin, taiga, taiga],
    ...[contin, contin, taiga, taiga],
    ...[contin, contin, taiga, taiga],
    tundra,
    nada,
  ];
})();

//                                   quantas copada pinh palm acácia cacto arbusto
const MATA_DE_RIO: [number, ...number[]] = [15, 0.36, 0, 0.14, 0.16, 0, 0.34];
const MATA_FRIA: [number, ...number[]] = [11, 0.6, 0.05, 0, 0, 0, 0.35];

/** Quem dá fruta: coqueiros e tamareiras, metade das moitas e algumas das árvores copadas. */
export function daFruta(planta: number, tom: number): boolean {
  if (planta === Planta.Arbusto) return tom > 0.5;
  if (planta === Planta.Palmeira) return tom > 0.35;
  return planta === Planta.Copada && tom > 0.86;
}

/** Sorteio que só depende do lugar: a mesma árvore está sempre no mesmo ponto. */
export function sorteio(i: number, j: number, sal = 0x3c6ef372): () => number {
  let s = (Math.imul(i, 0x1f123bb5) ^ Math.imul(j, 0x5f356495) ^ sal) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Largura, no mapa, dos quadrados da fila j: maior perto dos polos, para medir sempre o mesmo. */
export const larguraQuadro = (j: number, lado = LADO) => lado / encolhe((j + 0.5) * lado);

/** Quanto o chão sobe em volta do ponto, somando os dois lados, a cada 3 m. */
const ladeira = (t: Terra, x: number, z: number, h: number) =>
  Math.abs(t.natural(x + 3 / encolhe(z), z) - h) + Math.abs(t.natural(x, z + 3) - h);

/** As plantas e pedras do quadrado (i, j), em sequência de CAMPOS_PLANTA números. */
export function sortearPlantas(terra: Terra, i: number, j: number): Float32Array {
  const r = sorteio(i, j);
  const larg = larguraQuadro(j);
  const x0 = i * larg;
  const z0 = j * LADO;
  const clima = terra.clima(x0 + larg / 2, z0 + LADO / 2);
  // Em terra seca, a beira do rio e do lago tem uma mata própria.
  const cx = x0 + larg / 2;
  const cz = z0 + LADO / 2;
  const ribeira =
    clima >= 3 &&
    clima <= 7 &&
    (terra.rio(cx, cz) > -58 || (terra.temLago(cx, cz) && terra.costa(cx, cz) < 58));
  const [quantas, ...chances] = ribeira
    ? clima === 5 || clima === 7
      ? MATA_FRIA
      : MATA_DE_RIO
    : FLORA[clima];
  const s: number[] = [];
  // O número de tentativas varia: clareiras e moitas mais fechadas.
  for (let n = quantas * (0.45 + r() * 1.1) + r(); n >= 1; n--) {
    const x = x0 + r() * larg;
    const z = z0 + r() * LADO;
    let q = r();
    const tam = r();
    const giro = r() * Math.PI * 2;
    const tom = r();
    let planta = 0;
    while (planta < N_PLANTAS - 1 && (q -= chances[planta]) > 0) planta++;
    if (terra.costa(x, z) < 5 || terra.rio(x, z) > -3) continue;
    const h = terra.natural(x, z);
    // Paredão não segura árvore.
    if (ladeira(terra, x, z, h) > 4.2) continue;
    s.push(x, h - 0.25, z, 0.72 + tam * 0.6, giro, planta, tom);
  }
  // Pedras soltas: mais na serra, no deserto e na tundra do que na mata.
  const p = sorteio(i, j, 0x51ed270b);
  const alto = Math.max(0, terra.altitude(x0 + larg / 2, z0 + LADO / 2));
  let n = clima === 30 ? 0 : Math.min(1.6, 0.18 + alto / 2500 + (quantas < 4 ? 0.3 : 0)) + p() * 0.8;
  for (; n >= 1; n--) {
    const x = x0 + p() * larg;
    const z = z0 + p() * LADO;
    const [tam, giro, tom] = [0.5 + p() ** 2 * 1.9, p() * Math.PI * 2, p()];
    if (terra.costa(x, z) < 5 || terra.rio(x, z) > -3) continue;
    s.push(x, terra.natural(x, z), z, tam, giro, Planta.Pedra, tom);
  }
  return Float32Array.from(s);
}

/** Lado dos quadrados em que se procura uma caverna. */
export const LADO_CAVERNA = 640;

/** A caverna do quadrado (i, j): [x, z, rumo para onde a boca olha], no pé de uma encosta. */
export function caverna(terra: Terra, i: number, j: number): [number, number, number] | null {
  const r = sorteio(i, j, 0x2f6e2b1);
  const larg = larguraQuadro(j, LADO_CAVERNA);
  for (let t = 0; t < 24; t++) {
    let x = (i + r()) * larg;
    let z = (j + r()) * LADO_CAVERNA;
    if (terra.costa(x, z) < 20) continue;
    const inclina = (): [number, number, number] => {
      const lx = 1 / encolhe(z);
      const gx = (terra.natural(x + 5 * lx, z) - terra.natural(x - 5 * lx, z)) / 10;
      const gz = (terra.natural(x, z + 5) - terra.natural(x, z - 5)) / 10;
      return [gx, gz, Math.hypot(gx, gz)];
    };
    const [gx, gz, g] = inclina();
    if (g < 0.32) continue;
    // Desce até o chão ficar mais plano: a boca fica no pé da encosta, olhando morro abaixo.
    for (let passo = 0; passo < 14; passo++) {
      x -= (gx / g) * 3.5 * (1 / encolhe(z));
      z -= (gz / g) * 3.5;
      if (terra.costa(x, z) < 12 || terra.rio(x, z) > -10) break;
      if (inclina()[2] < 0.2) return [x, z, Math.atan2(-gx, -gz)];
    }
  }
  return null;
}
