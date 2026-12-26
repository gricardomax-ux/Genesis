/**
 * Lugares da eletricidade em diante, na ordem em que são feitos (ver LUGARES em shared/lugares.ts), e os
 * veículos a motor. A frente fica para +z. Vidro de cor clara (LUZ) fica aceso a noite inteira.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { base, MADEIRA, TIJOLO } from './cidade-geo';
import { bola, tubo } from './formas';
import { ACO, FERRO, montar } from './industria-geo';
import { Tx } from './materiais';
import { naFase, tora, type P3 } from './pecas';
import { caixa, fileira, parede, sala, torre, trelica, viga, type Quando } from './predios';
import { juntar } from './formas';

type Geo = THREE.BufferGeometry;
const CIMENTO = '#a7a49c';
const BRANCO = '#d9d8d2';
const VIDRO = '#51626b';
/** Clara o bastante para o material saber que nunca apaga (ver texturas.ts). */
const LUZ = '#fffaf0';

const deitado = (p: P3, r: number, longo: number, cor: string, q: number, tx = Tx.Chapa): Geo =>
  naFase(
    pintar(new THREE.CylinderGeometry(r, r, longo, 16).rotateX(Math.PI / 2).translate(...p), cor, tx),
    q,
  );
/** Pilar oco que afina no meio: a torre de resfriamento. */
function resfriadora(x: number, z: number, alto: number, r: number, q: Quando): Geo {
  const n = 12;
  const aneis = (f: number): [number, number, number, number][] =>
    Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n;
      return [x, t * alto, z, (r * (0.62 + 0.62 * (t - 0.72) ** 2 * 1.2) + f) as number];
    });
  const fora = tubo(aneis(0), 24);
  return naFase(pintar(fora, '#bdbab2', Tx.Concreto), (_x, y) => q[0] + (y / alto) * (q[1] - q[0]));
}

export function geoUsina(): Geo {
  const l: Geo[] = [base(14, 9.6, 0.3, '#8b8578', [0, 1], Tx.Concreto)];
  const v = { largo: 1, de: 1.2, ate: 4.6, com: 'vidro' } as const;
  l.push(
    sala(
      [9, 7.6],
      0.3,
      { alto: 6, grosso: 0.32, cor: TIJOLO, tx: Tx.Tijolo, quando: [1, 2] },
      {
        frente: [
          ...[1.1, 2.8, 6.2, 7.9].map((em) => ({ em, ...v })),
          { em: 4.5, largo: 1.6, de: 0, ate: 2.9, com: 'porta' },
        ],
        fundo: fileira(9, 5, v),
        esq: fileira(7, 4, v),
        dir: fileira(7, 4, v),
      },
      [2, 0],
    ),
  );
  l.push(caixa([2, 6.3, 0], [9.5, 0.35, 8.1], CIMENTO, Tx.Concreto, [2, 2.2]));
  // Turbinas do lado de fora, com os canos.
  for (const z of [-2.2, 1.6]) {
    l.push(deitado([-4.2, 1.3, z], 0.85, 2.6, '#5e7480', 2.7));
    l.push(torre([-4.2, 2, z], 1.4, 0.24, 0.24, FERRO, Tx.Metal, [2.7, 2.8], 10));
    l.push(viga([-4.2, 3.3, z], [-2.4, 3.3, z], 0.2, FERRO, 2.85, Tx.Metal, 8));
  }
  for (const z of [-2.4, 0, 2.4]) {
    l.push(torre([5.2, 6.6, z], 8.4, 0.62, 0.48, '#9c5f47', Tx.Tijolo, [3, 3.95], 14));
    l.push(torre([5.2, 14.4, z], 0.4, 0.56, 0.56, BRANCO, Tx.Concreto, [3.95, 3.97], 14));
  }
  // A torre de onde partem os fios.
  l.push(trelica([-5.6, 0.3, -4], 8, 0.9, 0.35, 0.05, ACO, [4, 4.6], 5));
  for (const y of [6.2, 7.6]) {
    l.push(viga([-7, y, -4], [-4.2, y, -4], 0.05, ACO, 4.65, Tx.Metal));
    for (const x of [-6.9, -4.3]) {
      l.push(viga([x, y, -4], [x, y - 0.5, -4], 0.06, '#7c4a35', 4.7, Tx.Liso, 6));
      l.push(viga([x, y - 0.5, -4], [x * 0.3 + 1, 6.4, -2.6], 0.018, '#2b2a2c', 4.9, Tx.Liso, 3));
    }
  }
  return juntar(l);
}

export function geoPoste(): Geo {
  const l: Geo[] = [naFase(tora([0, -0.7, 0], [0, 5, 0], 0.11, 0.08, 8), 0.5)];
  l.push(viga([0, 4.6, 0], [0, 4.9, 0.95], 0.035, FERRO, 1.3, Tx.Metal));
  const c = new THREE.ConeGeometry(0.24, 0.18, 12, 1, true).translate(0, 4.93, 0.95);
  l.push(naFase(pintar(c, '#3a4440', Tx.Metal), 1.5));
  l.push(naFase(pintar(bola([0, 4.82, 0.95], [0.12, 0.12, 0.12], 8), LUZ, Tx.Vidraca), 1.6));
  l.push(viga([-0.5, 4.35, 0], [0.5, 4.35, 0], 0.045, MADEIRA, 0.9));
  for (const x of [-0.42, 0.42])
    l.push(caixa([x, 4.39, 0], [0.07, 0.14, 0.07], '#7c4a35', Tx.Liso, [1.1, 1.2]));
  return juntar(l);
}

/** Poste em poucos pontos: a haste, o braço e a luz. */
export function geoPosteLonge(): Geo {
  return juntar([
    caixa([0, -0.7, 0], [0.17, 5.7, 0.17], MADEIRA, Tx.Madeira, [0.4, 0.5]),
    caixa([0, 4.6, 0.5], [0.09, 0.09, 0.9], FERRO, Tx.Metal, [1.3, 1.4]),
    caixa([0, 4.72, 0.95], [0.26, 0.2, 0.26], LUZ, Tx.Vidraca, [1.5, 1.6]),
  ]);
}

/** Meio do balancim da bomba, que sobe e desce. */
export const BALANCIM: P3 = [2.6, 2.9, 0.6];
export function geoTorreDePetroleo(): Geo {
  const l: Geo[] = [base(8.2, 6, 0.25, '#8b8578', [0, 1], Tx.Concreto)];
  l.push(trelica([-1.6, 0.25, -0.4], 11, 1.7, 0.55, 0.08, FERRO, [1, 2], 7));
  l.push(caixa([-1.6, 11.2, -0.4], [1.5, 0.25, 1.5], FERRO, Tx.Chapa, [2, 2.05]));
  l.push(viga([-1.6, 11.2, -0.4], [-1.6, 0.2, -0.4], 0.09, ACO, 2.6, Tx.Metal, 8));
  l.push(caixa([-1.6, 0.25, -0.4], [1.2, 0.6, 1.2], '#6a3a30', Tx.Chapa, [2.7, 2.8]));
  // Bomba de cavalete.
  for (const s of [-0.45, 0.45])
    for (const d of [-0.7, 0.7])
      l.push(viga([2.6 + d, 0.25, 0.6 + s], [2.6, 2.85, 0.6 + s * 0.4], 0.07, '#8c3b2e', 3.2, Tx.Metal));
  l.push(caixa([1.1, 0.25, 0.6], [1, 1, 0.8], '#8c3b2e', Tx.Chapa, [3.3, 3.5]));
  // Tanques.
  for (const [x, z] of [
    [2.4, -1.8],
    [0.6, -2],
  ]) {
    l.push(torre([x, 0.25, z], 1.7, 0.8, 0.8, '#b9b5aa', Tx.Chapa, [3.5, 3.8], 16));
    l.push(
      naFase(
        pintar(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 16).translate(x, 1.97, z), '#a39f94', Tx.Chapa),
        3.85,
      ),
    );
  }
  return juntar(l);
}
export function geoBalancim(): Geo {
  const l: Geo[] = [caixa([0.1, -0.12, 0], [3.4, 0.24, 0.26], '#c2542f', Tx.Chapa, [3.4, 3.5])];
  // A cabeça de cavalo, curva, de onde desce a haste.
  const g = new THREE.CylinderGeometry(0.75, 0.75, 0.3, 14, 1, false, 0, Math.PI)
    .rotateX(Math.PI / 2)
    .translate(1.5, 0, 0);
  l.push(naFase(pintar(g, '#c2542f', Tx.Chapa), 3.6));
  l.push(caixa([-1.55, -0.75, 0], [0.6, 0.9, 0.5], '#6d2f22', Tx.Chapa, [3.6, 3.7]));
  return juntar(l);
}

export function geoPosto(): Geo {
  const l: Geo[] = [base(10, 9, 0.14, '#6f6e6a', [0, 1], Tx.Concreto)];
  for (const x of [-2.2, 1.4]) {
    l.push(caixa([x, 0.14, 1.6], [0.9, 0.16, 2.6], BRANCO, Tx.Concreto, [1, 1.1]));
    for (const z of [0.9, 2.3]) {
      l.push(caixa([x, 0.3, z], [0.55, 1.45, 0.4], '#b5382c', Tx.Chapa, [1.2, 1.6]));
      l.push(caixa([x, 1.2, z], [0.4, 0.36, 0.42], LUZ, Tx.Vidraca, [1.6, 1.65]));
      l.push(viga([x + 0.28, 1.2, z], [x + 0.34, 0.5, z + 0.1], 0.03, '#1d1c1e', 1.8, Tx.Liso, 5));
    }
  }
  for (const x of [-3.6, 2.8]) l.push(torre([x, 0.14, 1.6], 4, 0.14, 0.14, BRANCO, Tx.Metal, [2, 2.4], 10));
  l.push(caixa([-0.4, 4.1, 1.6], [8.2, 0.55, 5], BRANCO, Tx.Chapa, [2.4, 2.8]));
  l.push(caixa([-0.4, 4.2, 1.6], [8.26, 0.2, 5.06], '#b5382c', Tx.Chapa, [2.8, 2.9]));
  for (const x of [-2.2, 1.4]) l.push(caixa([x, 4.05, 1.6], [0.5, 0.06, 2.2], LUZ, Tx.Vidraca, [2.9, 2.95]));
  l.push(
    sala(
      [6, 3],
      0.14,
      { alto: 2.9, grosso: 0.2, cor: BRANCO, tx: Tx.Concreto, quando: [3, 3.7], madeira: '#5c666b' },
      {
        frente: [
          { em: 1.4, largo: 2, de: 0.5, ate: 2.4, com: 'vidro' },
          { em: 3.4, largo: 1, de: 0, ate: 2.3, com: 'porta' },
          { em: 4.9, largo: 1.4, de: 0.5, ate: 2.4, com: 'vidro' },
        ],
        esq: fileira(2.6, 1, { largo: 1, de: 0.9, ate: 2.2, com: 'vidro' }),
      },
      [0, -2.8],
    ),
  );
  l.push(caixa([0, 3.04, -2.8], [6.4, 0.24, 3.4], '#8b8f90', Tx.Concreto, [3.7, 3.9]));
  return juntar(l);
}

/** Andares e cores de cada jeito de prédio: parede, laje e guarda-corpo das sacadas. */
const PREDIOS = [
  { andares: 12, cor: '#c9bfae', tx: Tx.Concreto, laje: '#b4b1a8', sacada: '#7f959c' },
  { andares: 6, cor: '#a4674c', tx: Tx.Tijolo, laje: '#cdc4b2', sacada: '#3a4440' },
  { andares: 8, cor: '#a9b1ad', tx: Tx.Concreto, laje: '#d3d1c9', sacada: '#6d7f78' },
];
export function geoPredio(n = 0): Geo {
  const jeito = PREDIOS[n];
  const l: Geo[] = [base(11, 9, 0.35, CIMENTO, [0, 1], Tx.Concreto)];
  const ANDARES = jeito.andares;
  const H = 2.9;
  const [W, D] = [9.4, 7.4];
  const y0 = 0.35 + 3.6;
  const topo = y0 + ANDARES * H;
  // Térreo recuado, de vidro, com a marquise.
  l.push(caixa([0, 0.35, -0.2], [W - 1.6, 3.6, D - 1.6], VIDRO, Tx.Vidraca, [3, 3.2]));
  for (const x of [-W / 2 + 0.35, -1.6, 1.6, W / 2 - 0.35])
    for (const z of [-D / 2 + 0.35, D / 2 - 0.35])
      l.push(caixa([x, 0.35, z], [0.5, topo - 0.35, 0.5], CIMENTO, Tx.Concreto, [1, 1.9]));
  l.push(caixa([0, 3.2, D / 2 + 0.7], [3.4, 0.2, 2], '#6f7577', Tx.Concreto, [3.3, 3.4]));
  // Um miolo de vidro só, e por cima dele lajes, peitoris e montantes: de longe, janelas; de perto, relevo.
  for (let k = 0; k < ANDARES; k++) {
    const y = y0 + k * H;
    const q: Quando = [1.1 + (k / ANDARES) * 0.85, 1.15 + (k / ANDARES) * 0.85];
    l.push(caixa([0, y - 0.15, 0], [W + 0.3, 0.3, D + 0.3], jeito.laje, Tx.Concreto, q));
    const v: Quando = [3.2 + (k / ANDARES) * 0.7, 3.25 + (k / ANDARES) * 0.7];
    const p: Quando = [2 + (k / ANDARES) * 0.9, 2.05 + (k / ANDARES) * 0.9];
    // Cada janela é um pedaço, para umas acenderem e outras não.
    for (let j = 0; j < 6; j++)
      for (const s of [-1, 1]) {
        const x = -W / 2 + 0.95 + j * 1.5;
        l.push(
          caixa([x, y + 1.05, s * (D / 2 - 0.12)], [1.2, 1.5, 0.08], VIDRO, Tx.Vidraca, [
            v[0] + j * 0.004 + (s > 0 ? 0.002 : 0),
            v[1],
          ]),
        );
      }
    for (let j = 0; j < 4; j++)
      for (const s of [-1, 1]) {
        const z = -D / 2 + 1.25 + j * 1.63;
        l.push(
          caixa([s * (W / 2 - 0.12), y + 1.05, z], [0.08, 1.5, 1.2], VIDRO, Tx.Vidraca, [
            v[0] + j * 0.005 + (s > 0 ? 0.003 : 0),
            v[1],
          ]),
        );
      }
    const { cor } = jeito;
    for (const s of [-1, 1]) {
      l.push(caixa([0, y + 0.15, s * (D / 2 - 0.06)], [W, 0.9, 0.2], cor, jeito.tx, p));
      l.push(caixa([s * (W / 2 - 0.06), y + 0.15, 0], [0.2, 0.9, D], cor, jeito.tx, p));
      l.push(caixa([0, y + 2.55, s * (D / 2 - 0.06)], [W, 0.25, 0.2], cor, jeito.tx, p));
      l.push(caixa([s * (W / 2 - 0.06), y + 2.55, 0], [0.2, 0.25, D], cor, jeito.tx, p));
    }
    // Sacadas na frente.

    for (const x of [-2.8, 1.7]) {
      l.push(caixa([x, y, D / 2 + 0.6], [2.2, 0.12, 1.1], jeito.laje, Tx.Concreto, p));
      l.push(caixa([x, y + 0.12, D / 2 + 1.12], [2.2, 0.85, 0.05], jeito.sacada, Tx.Liso, v));
    }
  }
  for (const s of [-1, 1])
    for (let j = 0; j <= 6; j++)
      l.push(
        caixa(
          [-W / 2 + 0.2 + j * 1.5, y0, s * (D / 2 - 0.05)],
          [0.3, ANDARES * H, 0.22],
          jeito.cor,
          jeito.tx,
          [2, 2.95],
        ),
      );
  l.push(caixa([0, topo - 0.15, 0], [W + 0.4, 0.35, D + 0.4], jeito.laje, Tx.Concreto, [2.95, 3]));
  l.push(caixa([-1.6, topo + 0.2, -0.8], [3.2, 2.3, 2.8], '#a7a49c', Tx.Concreto, [4, 4.5]));
  l.push(torre([2.6, topo + 0.2, 1], 1.7, 0.95, 0.95, '#7f8b8f', Tx.Chapa, [4.5, 4.7], 14));
  l.push(viga([-1.6, topo + 2.5, -0.8], [-1.6, topo + 5.6, -0.8], 0.05, ACO, 4.9, Tx.Metal));
  return juntar(l);
}

/** O prédio visto de outro bairro: o mesmo corpo de vidro com as faixas dos andares, em poucos pontos. */
export function geoPredioLonge(n = 0): Geo {
  const { andares, cor, tx, laje } = PREDIOS[n];
  const topo = 3.95 + andares * 2.9;
  const l: Geo[] = [caixa([0, 0.35, 0], [9.2, 3.6, 7.2], VIDRO, Tx.Vidraca, [3, 3.2])];
  for (let k = 0; k < andares; k++) {
    const y = 3.95 + k * 2.9;
    const v = 3.2 + (k / andares) * 0.7;
    l.push(
      caixa([0, y - 0.15, 0], [9.6, 1.25, 7.6], cor, tx, [
        1.1 + (k / andares) * 0.85,
        1.15 + (k / andares) * 0.85,
      ]),
    );
    for (let j = 0; j < 3; j++)
      l.push(
        caixa([-3.1 + j * 3.1, y + 1.1, 0], [3.1, 1.65, 7.3], VIDRO, Tx.Vidraca, [v + j * 0.007, v + 0.05]),
      );
  }
  l.push(caixa([0, topo - 0.1, 0], [9.8, 0.5, 7.8], laje, Tx.Concreto, [2.95, 3]));
  l.push(caixa([-1.6, topo + 0.3, -0.8], [3.2, 2.3, 2.8], '#a7a49c', Tx.Concreto, [4, 4.5]));
  return juntar(l);
}

export function geoAntena(): Geo {
  const l: Geo[] = [base(6, 5, 0.3, '#8b8578', [0, 1], Tx.Concreto)];
  l.push(trelica([-0.8, 0.3, -0.6], 26, 1.5, 0.25, 0.07, '#b5382c', [1, 1.95], 13));
  // Faixas brancas, para os aviões verem.
  for (const y of [4.5, 12, 19.5])
    l.push(
      trelica(
        [-0.8, y, -0.6],
        3.6,
        1.55 - y * 0.047,
        1.4 - (y + 3.6) * 0.047,
        0.085,
        BRANCO,
        [1.95, 1.97],
        2,
      ),
    );
  l.push(viga([-0.8, 26.2, -0.6], [-0.8, 30, -0.6], 0.06, ACO, 2.1, Tx.Metal));
  l.push(naFase(pintar(bola([-0.8, 30.1, -0.6], [0.2, 0.2, 0.2], 8), '#fff0ea', Tx.Vidraca), 2.5));
  for (const [y, a] of [
    [16, 0.6],
    [18.5, 2.6],
    [21, -1.6],
  ]) {
    const g = new THREE.SphereGeometry(0.75, 14, 5, 0, Math.PI * 2, 0, 0.9)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, -0.95)
      .rotateY(a);
    l.push(naFase(pintar(g.translate(-0.8, y, -0.6), BRANCO, Tx.Metal), 2.4));
  }
  l.push(
    sala(
      [2.4, 2.4],
      0.3,
      { alto: 2.5, grosso: 0.2, cor: BRANCO, tx: Tx.Concreto, quando: [2, 2.6], madeira: '#5c666b' },
      {
        frente: [{ em: 1.2, largo: 0.85, de: 0, ate: 2.05, com: 'porta' }],
        dir: [{ em: 1, largo: 0.9, de: 0.9, ate: 1.9, com: 'vidro' }],
      },
      [1.7, 0.6],
    ),
  );
  l.push(caixa([1.7, 2.8, 0.6], [2.7, 0.18, 2.7], '#8b8f90', Tx.Concreto, [2.6, 2.7]));
  return juntar(l);
}

export function geoAeroporto(): Geo {
  const l: Geo[] = [];
  // Pista com a faixa no meio.
  l.push(caixa([0, -0.7, 5.6], [54, 0.86, 6.4], '#55565a', Tx.Asfalto, [0, 1]));
  for (let k = 0; k < 19; k++)
    l.push(caixa([-22.5 + k * 2.5, 0.16, 5.6], [1.2, 0.02, 0.2], '#e4e1d4', Tx.Liso, [0.95, 1]));
  // As zebras das cabeceiras.
  for (const s of [-1, 1])
    for (let k = 0; k < 6; k++)
      l.push(caixa([s * 25.2, 0.16, 3.4 + k * 0.88], [2, 0.02, 0.42], '#e4e1d4', Tx.Liso, [0.95, 1]));
  for (let k = 0; k < 14; k++)
    for (const z of [2.6, 8.6])
      l.push(caixa([-26 + k * 4, 0.16, z], [0.12, 0.14, 0.12], LUZ, Tx.Vidraca, [4.2, 4.3]));
  l.push(base(20, 8, 0.2, '#8b8578', [0, 1], Tx.Concreto).translate(0, 0, -3.4));
  // Hangar em arco.
  const arco = new THREE.CylinderGeometry(3.6, 3.6, 6.4, 18, 1, true, -Math.PI / 2, Math.PI)
    .rotateX(-Math.PI / 2)
    .toNonIndexed();
  arco.computeVertexNormals();
  l.push(naFase(pintar(arco.translate(-5.4, 0.9, -3.4), '#9aa3a6', Tx.Chapa), 1.7));
  for (const s of [-1, 1])
    l.push(caixa([-5.4 + s * 3.58, 0.2, -3.4], [0.14, 0.75, 6.4], '#9aa3a6', Tx.Chapa, [1.1, 1.3]));
  const fundo = new THREE.CircleGeometry(3.55, 18, 0, Math.PI)
    .toNonIndexed()
    .rotateY(Math.PI)
    .translate(-5.4, 0.9, -6.5);
  l.push(naFase(pintar(fundo, '#838c90', Tx.Chapa), 1.8));
  // Terminal de vidro e torre de controle.
  l.push(caixa([3.4, 0.2, -4], [8, 3.4, 4.4], VIDRO, Tx.Vidraca, [3, 3.4]));
  for (let k = 0; k < 7; k++)
    l.push(caixa([-0.6 + k * 1.33, 0.2, -1.76], [0.12, 3.4, 0.12], BRANCO, Tx.Metal, [2, 2.4]));
  l.push(caixa([3.4, 1.8, -4], [8.1, 0.2, 4.5], BRANCO, Tx.Concreto, [2.4, 2.5]));
  l.push(caixa([3.4, 3.6, -3.8], [8.8, 0.3, 5.4], BRANCO, Tx.Concreto, [2.6, 2.8]));
  l.push(torre([8.6, 0.2, -5], 8.2, 0.95, 0.8, CIMENTO, Tx.Concreto, [2, 2.9], 14));
  l.push(torre([8.6, 8.4, -5], 0.5, 0.9, 1.75, CIMENTO, Tx.Concreto, [2.9, 2.95], 8));
  l.push(torre([8.6, 8.9, -5], 1.5, 1.6, 1.95, VIDRO, Tx.Vidraca, [3.5, 3.7], 8));
  l.push(torre([8.6, 10.4, -5], 0.28, 2.1, 1.9, BRANCO, Tx.Concreto, [3.7, 3.8], 8));
  l.push(
    naFase(
      pintar(new THREE.CylinderGeometry(1.9, 1.9, 0.08, 8).translate(8.6, 10.7, -5), BRANCO, Tx.Concreto),
      3.85,
    ),
  );
  // O avião estacionado.
  const a = geoAviao(4.5)
    .rotateY(-Math.PI / 2 + 0.25)
    .scale(0.55, 0.55, 0.55)
    .translate(-4.6, 0.72, 1.2);
  l.push(a);
  return juntar(l);
}

export function geoUsinaNuclear(): Geo {
  const l: Geo[] = [base(19, 13, 0.3, '#8b8578', [0, 1], Tx.Concreto)];
  // O reator, na cúpula de concreto.
  l.push(torre([4.6, 0.3, 2.4], 6, 3, 3, '#c4c1b8', Tx.Concreto, [1, 1.7], 26));
  const g = new THREE.SphereGeometry(3, 26, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    .toNonIndexed()
    .translate(4.6, 6.3, 2.4);
  l.push(naFase(pintar(g, '#c4c1b8', Tx.Concreto), 1.85));
  l.push(torre([4.6, 6.1, 2.4], 0.3, 3.1, 3.1, '#8f8c84', Tx.Concreto, [1.9, 1.95], 26));
  l.push(caixa([-0.6, 0.3, 3.2], [5.4, 4, 4.2], BRANCO, Tx.Concreto, [3, 3.5]));
  l.push(caixa([-0.6, 2.6, 5.32], [4.6, 0.8, 0.08], VIDRO, Tx.Vidraca, [3.6, 3.7]));
  l.push(caixa([-0.6, 4.3, 3.2], [5.7, 0.25, 4.5], '#7f8b8f', Tx.Concreto, [3.5, 3.6]));
  l.push(viga([1.6, 3.4, 2.6], [2.4, 3.4, 2.5], 0.35, ACO, 3.8, Tx.Metal, 10));
  l.push(resfriadora(-5, -2.4, 15, 5, [2, 2.95]), resfriadora(4.4, -3.6, 15, 5, [2, 2.95]));
  l.push(torre([7.9, 0.3, -0.2], 14, 0.4, 0.3, BRANCO, Tx.Concreto, [3.7, 3.9], 12));
  return juntar(l);
}

export function geoCentroDeComputacao(): Geo {
  const l: Geo[] = [base(12.4, 8.8, 0.35, CIMENTO, [0, 1], Tx.Concreto)];
  const [W, D] = [11, 7];
  for (let k = 0; k <= 5; k++)
    for (const s of [-1, 1])
      l.push(
        caixa([-W / 2 + 0.2 + k * 2.12, 0.35, s * (D / 2 - 0.2)], [0.26, 7.6, 0.26], ACO, Tx.Metal, [1, 1.6]),
      );
  for (let k = 0; k < 3; k++) {
    const y = 0.35 + k * 2.55;
    if (k)
      l.push(
        caixa([0, y - 0.12, 0], [W + 0.3, 0.3, D + 0.3], BRANCO, Tx.Concreto, [1.6 + k * 0.1, 1.7 + k * 0.1]),
      );
    for (let j = 0; j < 5; j++)
      for (const s of [-1, 1])
        l.push(
          caixa(
            [-W / 2 + 1.26 + j * 2.12, y + 0.18, s * (D / 2 - 0.25)],
            [1.96, 2.2, 0.08],
            '#47616e',
            Tx.Vidraca,
            [2 + k * 0.3 + j * 0.03, 2.1 + k * 0.3 + j * 0.03],
          ),
        );
    for (let j = 0; j < 3; j++)
      for (const s of [-1, 1])
        l.push(
          caixa(
            [s * (W / 2 - 0.2), y + 0.18, -D / 2 + 1.35 + j * 2.15],
            [0.08, 2.2, 1.95],
            '#47616e',
            Tx.Vidraca,
            [2.1 + k * 0.3 + j * 0.03, 2.2 + k * 0.3 + j * 0.03],
          ),
        );
  }
  l.push(caixa([0, 7.95, 0], [W + 0.5, 0.4, D + 0.5], BRANCO, Tx.Concreto, [1.9, 2]));
  // Ventiladores e uma antena parabólica em cima.
  for (let k = 0; k < 4; k++) {
    l.push(caixa([-4 + k * 1.9, 8.35, -1.5], [1.3, 0.9, 1.3], '#8f999c', Tx.Chapa, [3.2, 3.5]));
    l.push(
      naFase(
        pintar(
          new THREE.CylinderGeometry(0.48, 0.48, 0.06, 14).translate(-4 + k * 1.9, 9.28, -1.5),
          '#33383a',
        ),
        3.55,
      ),
    );
  }
  l.push(viga([4, 8.3, 1], [4, 9.4, 1], 0.09, ACO, 3.6, Tx.Metal, 8));
  const p = new THREE.SphereGeometry(1.2, 18, 5, 0, Math.PI * 2, 0, 0.85)
    .translate(0, -1.2, 0)
    .rotateX(2.4)
    .translate(4, 9.7, 1);
  l.push(naFase(pintar(p, BRANCO, Tx.Metal), 3.8));
  l.push(caixa([0, 0.35, D / 2 + 0.02], [1.9, 2.3, 0.12], '#2f4650', Tx.Vidraca, [3.8, 3.85]));
  l.push(caixa([0, 2.75, D / 2 + 0.6], [2.8, 0.14, 1.4], ACO, Tx.Metal, [3.8, 3.9]));
  return juntar(l);
}

export const FOGUETE: P3 = [1.2, 1.5, 0];
export function geoPlataforma(): Geo {
  const l: Geo[] = [base(16, 14, 0.3, '#8b8578', [0, 1], Tx.Concreto)];
  l.push(caixa([1.2, 0.3, 0], [6.4, 0.7, 6.4], CIMENTO, Tx.Concreto, [0.9, 1]));
  l.push(caixa([1.2, 0.32, 5], [2.6, 0.1, 5], '#3a3836', Tx.Concreto, [0.95, 1]));
  for (const x of [-0.9, 0.9])
    for (const z of [-0.9, 0.9])
      l.push(caixa([1.2 + x, 1, z], [0.3, 0.55, 0.3], FERRO, Tx.Metal, [1.1, 1.2]));
  // A torre de serviço, com os braços que seguram o foguete.
  l.push(trelica([-2.2, 0.3, 0], 22, 1.2, 1.2, 0.1, '#a8452f', [1.1, 1.95], 11));
  for (const y of [7, 13, 18.5]) {
    l.push(viga([-1.1, y, 0.35], [0.4, y, 0.2], 0.1, FERRO, 1.97, Tx.Metal));
    l.push(viga([-1.1, y, -0.35], [0.4, y, -0.2], 0.1, FERRO, 1.97, Tx.Metal));
  }
  // Tanques redondos e para-raios.
  for (const [x, z, r] of [
    [-5.4, -4, 1.7],
    [-5.2, 3.9, 1.4],
  ]) {
    for (let k = 0; k < 4; k++)
      l.push(
        viga(
          [x + Math.sin(k * 1.57) * r * 0.7, 0.2, z + Math.cos(k * 1.57) * r * 0.7],
          [x + Math.sin(k * 1.57) * r * 0.7, r, z + Math.cos(k * 1.57) * r * 0.7],
          0.08,
          FERRO,
          3.2,
          Tx.Metal,
        ),
      );
    l.push(naFase(pintar(bola([x, r + 0.7, z], [r, r, r], 18), BRANCO, Tx.Chapa), 3.5));
    l.push(viga([x, 0.6, z], [0.2, 0.7, z * 0.3], 0.1, ACO, 3.7, Tx.Metal, 8));
  }
  for (const s of [-1, 1]) l.push(trelica([6.4, 0.3, s * 5.4], 17, 0.6, 0.12, 0.05, ACO, [1.3, 1.95], 9));
  return juntar(l);
}
/** O foguete, de pé, com o bico em cima. */
export function geoFoguete(): Geo {
  const perfil: [number, number][] = [
    [0, 0.98],
    [0.3, 1],
    [11, 1],
    [11.6, 0.78],
    [16.2, 0.78],
    [17.2, 0.62],
    [18.6, 0.32],
    [19.3, 0.04],
  ];
  const l: Geo[] = [
    naFase(
      pintar(
        tubo(
          perfil.map(([y, r]) => [0, y, 0, r] as [number, number, number, number]),
          22,
        ),
        '#e6e4de',
        Tx.Metal,
      ),
      (_x, y) => 2.05 + y * 0.045,
    ),
  ];
  for (const [y, h, r] of [
    [2.2, 0.9, 1.012],
    [8.2, 0.5, 1.012],
    [10.4, 0.6, 1.012],
    [15.2, 0.6, 0.79],
  ])
    l.push(torre([0, y, 0], h, r, r, '#26272b', Tx.Metal, [2.95, 2.97], 22));
  for (let k = 0; k < 4; k++) {
    const g = new THREE.BoxGeometry(0.09, 2.2, 1.3).translate(0, 1.1, 1.45);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 1.5 && p.getY(i) > 1) p.setY(i, 0.9);
    g.computeVertexNormals();
    l.push(naFase(pintar(g.rotateY((k * Math.PI) / 2), '#b5382c', Tx.Metal), 2.98));
  }
  for (const [x, z] of [
    [0, 0],
    [0.5, 0],
    [-0.5, 0],
    [0, 0.5],
    [0, -0.5],
  ])
    l.push(
      naFase(
        pintar(
          new THREE.CylinderGeometry(0.13, 0.27, 0.55, 12, 1, true).translate(x, -0.2, z),
          '#3a3a3e',
          Tx.Metal,
        ),
        2.3,
      ),
    );
  return juntar(l);
}

/** Meio de cada fileira de placas, que acompanham o Sol. */
export const FILEIRAS: P3[] = [-4.4, -1.5, 1.4, 4.3].map((z) => [0, 1.55, z]);
export function geoParqueSolar(): Geo {
  const l: Geo[] = [];
  for (const [, , z] of FILEIRAS)
    for (let k = 0; k < 5; k++)
      l.push(viga([-5.6 + k * 2.8, -0.6, z], [-5.6 + k * 2.8, 1.5, z], 0.07, ACO, k * 0.15, Tx.Metal, 8));
  l.push(caixa([6.9, -0.2, 0], [0.9, 1.5, 1.4], '#8f999c', Tx.Chapa, [2, 2.4]));
  for (const [, , z] of FILEIRAS)
    l.push(viga([5.6, 0.12, z], [6.9, 0.2, 0], 0.04, '#26272b', 2.6, Tx.Liso, 5));
  return juntar(l);
}
export function geoPlacas(): Geo {
  const l: Geo[] = [viga([-6, 0, 0], [6, 0, 0], 0.06, ACO, 1.1, Tx.Metal, 8)];
  for (let k = 0; k < 8; k++) {
    const x = -5.25 + k * 1.5;
    l.push(caixa([x, 0.06, 0], [1.42, 0.05, 2.1], '#b9bcbd', Tx.Metal, [1.1 + k * 0.08, 1.2 + k * 0.08]));
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      l.push(
        caixa([x + i * 0.345, 0.115, j * 0.51], [0.66, 0.012, 0.98], '#16233f', Tx.Liso, [
          1.2 + k * 0.08,
          1.25 + k * 0.08,
        ]),
      );
  }
  return juntar(l);
}

export function geoLoja(): Geo {
  const l: Geo[] = [base(9.4, 6.6, 0.18, CIMENTO, [0, 1], Tx.Concreto)];
  const p = {
    alto: 3.4,
    grosso: 0.24,
    cor: '#d6d2c6',
    tx: Tx.Concreto,
    quando: [1, 1.95] as Quando,
    madeira: '#33383a',
  };
  const [x, z] = [4.2, 2.7];
  l.push(
    parede([x, -z], [-x, -z], 0.18, p),
    parede([-x, -z], [-x, z], 0.18, p),
    parede([x, z], [x, -z], 0.18, p),
  );
  // A frente inteira de vidro, com o que se vende à mostra.
  for (let k = 0; k < 4; k++)
    l.push(
      caixa([-3.1 + k * 2.07, 0.3, z - 0.1], [1.95, 2.5, 0.06], VIDRO, Tx.Vidraca, [
        2 + k * 0.1,
        2.1 + k * 0.1,
      ]),
    );
  for (let k = 0; k <= 4; k++)
    l.push(caixa([-4.13 + k * 2.07, 0.18, z - 0.08], [0.12, 2.75, 0.14], '#33383a', Tx.Metal, [1.9, 1.98]));
  l.push(caixa([0, 2.9, z + 0.02], [8.5, 0.75, 0.3], '#24566b', Tx.Chapa, [3, 3.2]));
  for (let k = 0; k < 6; k++)
    l.push(caixa([-1.5 + k * 0.6, 3.05, z + 0.2], [0.36, 0.42, 0.06], LUZ, Tx.Vidraca, [3.4, 3.5]));
  l.push(caixa([0, 3.58, 0], [8.7, 0.3, 5.7], '#8b8f90', Tx.Concreto, [1.95, 2]));
  const t = new THREE.BoxGeometry(8.4, 0.06, 1.3).rotateX(0.32).translate(0, 2.72, z + 0.65);
  l.push(naFase(pintar(t, '#b5382c', Tx.Pano), 3.3));
  l.push(caixa([-2.4, 3.88, -1], [1.3, 0.8, 1], '#8f999c', Tx.Chapa, [3.6, 3.8]));
  return juntar(l);
}

export const FORNO_DO_CIMENTO: P3 = [0.4, 2.7, 0.8];
export function geoCimenteira(): Geo {
  const l: Geo[] = [base(12.2, 8, 0.25, '#8b8578', [0, 1], Tx.Concreto)];
  for (const x of [-2.4, 0.6, 3.4])
    l.push(caixa([x, 0.25, 0.8], [0.9, 1.9 - (x + 2.4) * 0.12, 1.7], CIMENTO, Tx.Concreto, [1, 1.3]));
  for (const x of [-4.4, -2.2]) {
    l.push(torre([x, 0.25, -2.2], 7, 1, 1, '#c1bdb2', Tx.Concreto, [2, 2.8], 18));
    const c = new THREE.ConeGeometry(1.05, 0.9, 18).translate(x, 7.7, -2.2);
    l.push(naFase(pintar(c, '#8f999c', Tx.Chapa), 2.9));
  }
  l.push(
    sala(
      [3, 3.2],
      0.25,
      { alto: 3.6, grosso: 0.26, cor: TIJOLO, tx: Tx.Tijolo, quando: [2.2, 2.9] },
      {
        frente: [{ em: 1.5, largo: 1.2, de: 0, ate: 2.4, com: 'porta' }],
        dir: fileira(2.8, 2, { largo: 0.7, de: 1.2, ate: 2.4, com: 'vidro' }),
      },
      [1.8, -2.2],
    ),
  );
  l.push(caixa([1.8, 3.85, -2.2], [3.3, 0.2, 3.5], '#7f8b8f', Tx.Chapa, [2.9, 2.95]));
  l.push(torre([4.8, -0.4, -2.4], 13, 0.7, 0.46, '#9c5f47', Tx.Tijolo, [3, 3.95]));
  l.push(viga([-3.6, 3.6, 0.8], [-3.6, 7.2, -1.6], 0.16, '#7f8b8f', 2.95, Tx.Chapa, 6));
  for (let k = 0; k < 9; k++)
    l.push(
      naFase(
        pintar(
          bola(
            [-3.4 + (k % 3) * 0.55, 0.42 + Math.floor(k / 6) * 0.3, 2.9 + (Math.floor(k / 3) % 2) * 0.42],
            [0.3, 0.17, 0.2],
            7,
          ),
          '#cbc8be',
          Tx.Pano,
        ),
        3.97,
      ),
    );
  return juntar(l);
}
/** O forno: um cano enorme, inclinado, que gira. */
export function geoFornoQueGira(): Geo {
  const g = new THREE.CylinderGeometry(0.85, 0.85, 7.6, 20).rotateZ(Math.PI / 2);
  const l: Geo[] = [naFase(pintar(g, '#8a7466', Tx.Chapa), 1.6)];
  for (const x of [-3, 0, 2.8])
    l.push(
      naFase(
        pintar(
          new THREE.CylinderGeometry(1, 1, 0.3, 20).rotateZ(Math.PI / 2).translate(x, 0, 0),
          FERRO,
          Tx.Metal,
        ),
        1.8,
      ),
    );
  for (let k = 0; k < 6; k++)
    l.push(
      caixa([1.4, 0.78, 0], [0.5, 0.22, 0.25], '#5a4a42', Tx.Metal, [1.8, 1.9]).rotateX((k * Math.PI) / 3),
    );
  return juntar(l);
}

/** O fogo que sai dos bicos, só durante a subida. */
export function geoJato(): Geo {
  const fora = new THREE.ConeGeometry(0.75, 5.5, 14, 1, true).rotateX(Math.PI).translate(0, -3.1, 0);
  const dentro = new THREE.ConeGeometry(0.4, 3.6, 12, 1, true).rotateX(Math.PI).translate(0, -2.1, 0);
  return juntar([naFase(pintar(fora, '#ff9a3c'), 3), naFase(pintar(dentro, LUZ, Tx.Vidraca), 3)]);
}

/** A lâmpada do poste. */
export const LAMPADA: P3 = [0, 4.82, 0.95];
export const TOCHA: P3 = [5.4, 13.2, -2.6];
export function geoRefinaria(): Geo {
  const l: Geo[] = [base(13.4, 9, 0.25, '#8b8578', [0, 1], Tx.Concreto)];
  // Torres de destilação com as escadas e os patamares.
  for (const [x, z, h, r] of [
    [-3.8, -1.6, 11, 0.95],
    [-1.4, -2, 8.4, 0.75],
    [0.7, -1.6, 9.6, 0.6],
  ]) {
    l.push(torre([x, 0.25, z], h, r, r, '#b9bcbd', Tx.Chapa, [1, 1.8], 16));
    l.push(naFase(pintar(bola([x, h + 0.25, z], [r, r * 0.6, r], 12), '#b9bcbd', Tx.Chapa), 1.85));
    for (let k = 1; k < 5; k++)
      l.push(torre([x, (h * k) / 5, z], 0.1, r + 0.5, r + 0.5, FERRO, Tx.Metal, [1.9, 1.95], 16));
    for (let k = 0; k < 12; k++)
      l.push(
        caixa([x, 0.6 + (k * h) / 12.5, z + r + 0.28], [0.4, 0.04, 0.05], '#c9a63a', Tx.Metal, [1.95, 1.98]),
      );
    for (const s of [-0.2, 0.2])
      l.push(viga([x + s, 0.25, z + r + 0.28], [x + s, h, z + r + 0.28], 0.025, '#c9a63a', 1.96, Tx.Metal));
  }
  // O emaranhado de canos.
  for (let k = 0; k < 7; k++) {
    const y = 1 + (k % 4) * 0.55;
    const z = 0.7 + (k % 3) * 0.35;
    l.push(
      viga(
        [-5.4, y, z],
        [3.4, y, z],
        0.1,
        ['#8f999c', '#a8452f', '#c9a63a', '#6f8f84'][k % 4],
        2.1 + k * 0.08,
        Tx.Metal,
        8,
      ),
    );
    l.push(
      viga(
        [-3.8 + k * 1.05, y, z],
        [-3.8 + (k % 3) * 2.2, y + 1.4, -1],
        0.08,
        '#8f999c',
        2.5 + k * 0.05,
        Tx.Metal,
        8,
      ),
    );
  }
  for (const x of [-5, -2.2, 0.6, 3.2]) l.push(viga([x, 0.25, 1.05], [x, 3, 1.05], 0.08, FERRO, 2, Tx.Metal));
  for (const [x, z] of [
    [4.4, 2.2],
    [2, 3],
    [-0.9, 3],
  ]) {
    l.push(torre([x, 0.25, z], 2.2, 1.15, 1.15, BRANCO, Tx.Chapa, [3, 3.7], 20));
    l.push(
      naFase(
        pintar(new THREE.CylinderGeometry(1.15, 1.2, 0.12, 20).translate(x, 2.5, z), '#b9bcbd', Tx.Chapa),
        3.8,
      ),
    );
  }
  l.push(trelica([5.4, 0.25, -2.6], 12, 0.75, 0.22, 0.05, FERRO, [1.4, 1.95], 8));
  l.push(viga([5.4, 0.25, -2.6], [5.4, 13, -2.6], 0.12, ACO, 1.97, Tx.Metal, 8));
  return juntar(l);
}

// ---------------------------------------------------------------------------
// Veículos
// ---------------------------------------------------------------------------

/** Rodas de borracha nos dois lados. */
function rodas(l: Geo[], meio: number, zs: number[], r: number): void {
  for (const s of [-1, 1])
    for (const z of zs) {
      l.push(
        pintar(
          new THREE.CylinderGeometry(r, r, 0.22, 16).rotateZ(Math.PI / 2).translate(s * meio, r, z),
          '#1d1c1e',
        ),
      );
      l.push(
        pintar(
          new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.24, 10)
            .rotateZ(Math.PI / 2)
            .translate(s * meio, r, z),
          '#b9bcbd',
          Tx.Metal,
        ),
      );
    }
}
/** Corpo em fatias: [z, largura, altura de baixo, altura de cima]. */
function casco(fatias: [number, number, number, number][], cor: string, tx = Tx.Liso, cima = 0.86): Geo {
  const pos: number[] = [];
  const canto = ([z, w, a, b]: [number, number, number, number]): P3[] => [
    [-w / 2, a, z],
    [-w / 2, a + (b - a) * 0.55, z],
    [(-w / 2) * cima, b, z],
    [(w / 2) * cima, b, z],
    [w / 2, a + (b - a) * 0.55, z],
    [w / 2, a, z],
  ];
  const tri = (a: P3, b: P3, c: P3) => pos.push(...a, ...b, ...c);
  for (let k = 0; k + 1 < fatias.length; k++) {
    const [p, q] = [canto(fatias[k]), canto(fatias[k + 1])];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      tri(p[i], q[i], q[j]);
      tri(p[i], q[j], p[j]);
    }
  }
  const [p, q] = [canto(fatias[0]), canto(fatias[fatias.length - 1])];
  for (let i = 1; i < 5; i++) {
    tri(p[0], p[i], p[i + 1]);
    tri(q[0], q[i + 1], q[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return pintar(g, cor, tx);
}
const farois = (l: Geo[], x: number, y: number, frente: number, tras: number) => {
  for (const s of [-1, 1]) {
    l.push(caixa([s * x, y, frente], [0.28, 0.16, 0.06], LUZ, Tx.Vidraca, [0, 0.1]));
    l.push(caixa([s * x, y, tras], [0.24, 0.13, 0.05], '#a1201a', Tx.Liso, [0, 0.1]));
  }
};

/** Carro de passeio. */
export function geoCarro(cor = '#d9d8d2'): Geo {
  const l: Geo[] = [
    casco(
      [
        [-2.1, 1.5, 0.38, 0.82],
        [-1.9, 1.72, 0.3, 0.98],
        [0.75, 1.76, 0.28, 0.98],
        [1.85, 1.66, 0.3, 0.84],
        [2.1, 1.4, 0.36, 0.7],
      ],
      cor,
    ),
    casco(
      [
        [-1.65, 1.42, 0.92, 1.0],
        [-1.05, 1.4, 0.92, 1.44],
        [0.15, 1.4, 0.92, 1.46],
        [0.85, 1.44, 0.92, 1.0],
      ],
      '#26343c',
      Tx.Liso,
      0.8,
    ),
    casco(
      [
        [-1.02, 1.42, 1.38, 1.49],
        [0.12, 1.42, 1.38, 1.51],
      ],
      cor,
      Tx.Liso,
      0.8,
    ),
  ];
  rodas(l, 0.8, [-1.3, 1.3], 0.33);
  farois(l, 0.6, 0.6, 2.05, -2.08);
  l.push(caixa([0, 0.32, 2.08], [1.4, 0.12, 0.08], '#8f999c', Tx.Metal, [0, 0.1]));
  return montar(l);
}

/** Caminhão com baú. */
export function geoCaminhao(): Geo {
  const l: Geo[] = [
    caixa([0, 0.55, -0.5], [1.5, 0.22, 6.4], '#2b2a2c', Tx.Metal, [0, 0.1]),
    caixa([0, 0.8, -1.3], [2.2, 2.4, 4.9], '#d9d8d2', Tx.Chapa, [0, 0.1]),
    casco(
      [
        [1.35, 2.05, 0.5, 2.35],
        [2.5, 2.05, 0.5, 2.35],
        [2.95, 1.98, 0.5, 1.5],
        [3.1, 1.9, 0.5, 1.4],
      ],
      '#2f6a86',
    ),
    casco(
      [
        [2.42, 1.86, 1.5, 2.2],
        [2.92, 1.84, 1.5, 1.56],
      ],
      '#26343c',
    ),
  ];
  for (const s of [-1, 1])
    l.push(caixa([s * 1.0, 1.45, 1.95], [0.08, 0.6, 0.8], '#26343c', Tx.Liso, [0, 0.1]));
  rodas(l, 0.95, [-2.9, -2, 2.2], 0.46);
  farois(l, 0.75, 0.75, 3.08, -3.76);
  return montar(l);
}

/** Avião: o bico é +z. `fase`: etapa em que aparece quando faz parte de uma obra. */
export function geoAviao(fase = 0): Geo {
  const l: Geo[] = [];
  const corpo: [number, number, number, number][] = [
    [0, 0.35, -8.6, 0.12],
    [0, 0.2, -6.5, 0.6],
    [0, 0, -4, 1],
    [0, 0, 4.6, 1],
    [0, -0.08, 6.2, 0.82],
    [0, -0.2, 7.3, 0.42],
    [0, -0.24, 7.7, 0.06],
  ];
  const tuboZ = tubo(corpo, 16);
  l.push(pintar(tuboZ, '#e9e8e3', Tx.Metal));
  const asa = (raiz: P3, ponta: P3, c0: number, c1: number, g: number, cor: string) => {
    const pos: number[] = [];
    const s = (p: P3, c: number, e: number): P3[] => [
      [p[0], p[1] - e, p[2]],
      [p[0], p[1] + e, p[2] + c * 0.65],
      [p[0], p[1] - e * 0.3, p[2] + c],
    ];
    const [a, b] = [s(raiz, c0, g), s(ponta, c1, g * 0.4)];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      pos.push(...a[i], ...b[i], ...b[j], ...a[i], ...b[j], ...a[j]);
    }
    pos.push(...b[0], ...b[1], ...b[2]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    l.push(pintar(geo, cor, Tx.Metal));
  };
  for (const s of [-1, 1]) {
    asa([s * 0.8, -0.35, -1.6], [s * 8.4, 0.25, -4.2], 3.4, 1.1, 0.16, '#d5d6d3');
    asa([s * 0.4, 0.4, -8], [s * 3.1, 0.6, -8.9], 1.6, 0.7, 0.08, '#d5d6d3');
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.48, 0.4, 1.9, 14).rotateX(Math.PI / 2).translate(s * 3.2, -0.72, 0),
        '#c9cac7',
        Tx.Metal,
      ),
    );
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.4, 0.4, 0.04, 14).rotateX(Math.PI / 2).translate(s * 3.2, -0.72, 0.96),
        '#26272b',
      ),
    );
    for (let k = 0; k < 14; k++)
      l.push(caixa([s * 0.965, 0.12, -3.7 + k * 0.6], [0.05, 0.26, 0.2], '#26343c', Tx.Liso, [0, 0.1]));
    l.push(viga([s * 0.9, -0.6, -1], [s * 0.9, -1.25, -1], 0.06, ACO, 0, Tx.Metal));
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.26, 0.26, 0.24, 12).rotateZ(Math.PI / 2).translate(s * 0.9, -1.25, -1),
        '#1d1c1e',
      ),
    );
  }
  l.push(viga([0, -0.6, 5.2], [0, -1.25, 5.2], 0.05, ACO, 0, Tx.Metal));
  l.push(
    pintar(
      new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12).rotateZ(Math.PI / 2).translate(0, -1.27, 5.2),
      '#1d1c1e',
    ),
  );
  // Leme.
  asa([0, 0.7, -8.4], [0, 3.6, -9.2], 2.6, 1.1, 0.01, '#2f6a86');
  l.push(caixa([0, 0.7, -8.1], [0.14, 2.5, 1.5], '#2f6a86', Tx.Metal, [0, 0.1]));
  l.push(caixa([0, 0.28, 6.55], [1.05, 0.3, 0.5], '#26343c', Tx.Liso, [0, 0.1]));
  const g = montar(l);
  return fase ? naFase(g, fase) : g;
}

/** Trator com o arado atrás. */
export function geoTrator(): Geo {
  const l: Geo[] = [
    caixa([0, 0.75, 0.75], [0.75, 0.65, 1.7], '#b5382c', Tx.Chapa, [0, 0.1]),
    caixa([0, 0.6, -0.5], [1, 0.4, 0.9], '#b5382c', Tx.Chapa, [0, 0.1]),
    caixa([0, 2.1, -0.4], [1.4, 0.08, 1.5], '#b5382c', Tx.Chapa, [0, 0.1]),
    viga([0.25, 1.4, 1.2], [0.25, 2.1, 1.2], 0.05, '#2b2a2c', 0, Tx.Metal, 8),
    viga([0, 0.6, -0.9], [0, 0.4, -1.9], 0.07, FERRO, 0, Tx.Metal),
    viga([-1, 0.45, -1.9], [1, 0.45, -1.9], 0.07, FERRO, 0, Tx.Metal),
  ];
  for (const x of [-0.65, 0.65])
    for (const z of [-1.05, 0.25]) l.push(viga([x, 0.9, z], [x, 2.1, z], 0.035, '#2b2a2c', 0, Tx.Metal));
  for (let k = 0; k < 5; k++)
    l.push(viga([-0.9 + k * 0.45, 0.45, -1.9], [-0.9 + k * 0.45, 0.02, -1.7], 0.05, ACO, 0, Tx.Metal));
  for (const s of [-1, 1]) {
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.72, 0.72, 0.4, 18).rotateZ(Math.PI / 2).translate(s * 0.85, 0.72, -0.45),
        '#1d1c1e',
      ),
    );
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.4, 0.4, 0.42, 12).rotateZ(Math.PI / 2).translate(s * 0.85, 0.72, -0.45),
        '#c9a63a',
        Tx.Metal,
      ),
    );
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.4, 0.4, 0.26, 16).rotateZ(Math.PI / 2).translate(s * 0.62, 0.4, 1.25),
        '#1d1c1e',
      ),
    );
  }
  return montar(l);
}
