/**
 * O porto, o trapiche e o cargueiro. A altura zero deles é a superfície da água; a frente (+z) olha para o
 * mar, e a estrada chega por trás.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { MADEIRA, PEDRA, PEDRA_CLARA, TELHA } from './cidade-geo';
import { juntar } from './formas';
import { Tx } from './materiais';
import { naFase, sorte, tora } from './pecas';
import { caixa, duasAguas, fileira, sala, torre, trelica, viga } from './predios';

type Geo = THREE.BufferGeometry;
const ACO = '#7d848a';
const FERRO = '#4d4b4a';
const LATAS = ['#9c3d2e', '#2f5d7c', '#b98a2f', '#4c6b4a', '#8a8d8f', '#7a3f5a'];

/** Altura do piso do cais acima da água, e onde ele acaba. */
const PISO = 1.5;
const [MEIO, FUNDO, FRENTE] = [18, -10, 5.6];

/** Muro de pedra até o fundo, piso calçado e o que serve para amarrar navio. */
function cais(cor: string, tx: Tx): Geo[] {
  const l: Geo[] = [];
  const longo = FRENTE - FUNDO;
  l.push(
    caixa([0, -5, (FRENTE + FUNDO) / 2], [MEIO * 2, 5 + PISO - 0.12, longo], PEDRA, Tx.Cantaria, [1, 2]),
  );
  l.push(caixa([0, PISO - 0.12, (FRENTE + FUNDO) / 2], [MEIO * 2, 0.12, longo], cor, tx, [1.9, 2]));
  l.push(caixa([0, PISO, FRENTE - 0.35], [MEIO * 2, 0.14, 0.7], PEDRA_CLARA, Tx.Cantaria, [1.95, 2]));
  // A rampa de terra firme, por onde a estrada entra.
  const g = new THREE.BoxGeometry(9, 0.5, 9).rotateX(-0.09).translate(0, PISO - 0.72, FUNDO - 4);
  l.push(naFase(pintar(g, cor, tx), 1.95));
  for (let k = 0; k < 9; k++) {
    const x = -MEIO + 1.2 + (k * (MEIO * 2 - 2.4)) / 8;
    // Estacas na frente do muro, contra a batida do casco.
    l.push(
      naFase(tora([x, -4.5, FRENTE + 0.22], [x, PISO + 0.1, FRENTE + 0.22], 0.17, 0.16, 7), 0.2 + k * 0.08),
    );
    if (k % 2 === 0) {
      l.push(torre([x, PISO + 0.1, FRENTE - 0.6], 0.42, 0.17, 0.13, FERRO, Tx.Metal, [2, 2.1], 9));
      l.push(torre([x, PISO + 0.5, FRENTE - 0.6], 0.12, 0.24, 0.22, FERRO, Tx.Metal, [2.1, 2.15], 9));
    }
  }
  return l;
}

function armazem(x: number, cor: string, telha: string): Geo[] {
  const [w, d] = [11, 5.6];
  const z = FUNDO + 3.6;
  return [
    sala(
      [w, d],
      PISO,
      { alto: 3.3, grosso: 0.3, cor, tx: Tx.Tijolo, quando: [2, 2.7] },
      {
        frente: fileira(w, 3, { largo: 2, de: 0, ate: 2.5, com: 'porta' }),
        fundo: fileira(w, 4, { largo: 0.9, de: 1.6, ate: 2.6, com: 'vidro' }),
        esq: fileira(d, 2, { largo: 0.8, de: 1.6, ate: 2.6, com: 'vidro' }),
        dir: fileira(d, 2, { largo: 0.8, de: 1.6, ate: 2.6, com: 'vidro' }),
      },
      [x, z],
    ),
    duasAguas(
      {
        larg: w,
        fundo: d,
        y: PISO + 3.3,
        alto: 1.5,
        beiral: 0.45,
        cor: telha,
        tx: Tx.Telha,
        quando: [2.7, 2.98],
        oitao: [cor, Tx.Tijolo],
      },
      [x, z],
    ),
  ];
}

/** Guindaste de madeira, com a lança sobre a água. */
function guindaste(x: number): Geo[] {
  const z = FRENTE - 2.2;
  const y = PISO;
  return [
    caixa([x, y, z], [1.7, 0.4, 1.7], MADEIRA, Tx.Madeira, [3, 3.1]),
    viga([x, y + 0.3, z], [x, y + 5, z], 0.2, MADEIRA, 3.3, Tx.Madeira, 7),
    viga([x, y + 1, z], [x + 0.6, y + 6.6, z + 4.6], 0.14, '#7a5a3c', 3.6, Tx.Madeira, 6),
    viga([x, y + 5, z], [x + 0.6, y + 6.6, z + 4.6], 0.045, '#a48b62', 3.7),
    viga([x, y + 5, z], [x - 0.2, y + 0.4, z - 1.6], 0.09, MADEIRA, 3.5),
    viga([x + 0.6, y + 6.5, z + 4.6], [x + 0.6, y + 2.6, z + 4.6], 0.035, '#a48b62', 3.8),
    caixa([x + 0.6, y + 1.8, z + 4.6], [0.9, 0.8, 0.9], '#8a6a42', Tx.Madeira, [3.85, 3.9]),
    // A roda em que se anda por dentro para puxar a corda.
    naFase(
      pintar(
        new THREE.TorusGeometry(0.95, 0.1, 5, 16).rotateY(Math.PI / 2).translate(x - 0.5, y + 1.4, z - 0.5),
        '#6b4d33',
        Tx.Madeira,
      ),
      3.4,
    ),
  ];
}

/** Carga à espera de navio ou de carroça. */
function carga(xs: [number, number][]): Geo[] {
  const l: Geo[] = [];
  xs.forEach(([x, z], n) => {
    for (let k = 0; k < 5; k++) {
      const e = 0.75 + sorte(n * 7 + k) * 0.3;
      l.push(
        caixa(
          [x + ((k % 3) - 1) * 1.05, PISO + (k > 2 ? 0.85 : 0), z + (k > 2 ? 0.15 : 0)],
          [e, 0.85, e],
          k % 2 ? '#94713f' : '#7d5d38',
          Tx.Madeira,
          [3.9, 3.95],
          sorte(n + k * 3) * 0.3,
        ),
      );
    }
  });
  return l;
}

export function geoPorto(): Geo {
  return juntar([
    ...cais('#a0967f', Tx.Cantaria),
    ...armazem(-10.6, '#a8684a', TELHA),
    ...armazem(10.6, '#b39a78', '#8d4d36'),
    ...guindaste(-8),
    ...guindaste(8),
    ...carga([
      [-14, 1],
      [2.4, 1.6],
      [14, 0.6],
    ]),
  ]);
}

/** Um contêiner, deitado ao longo de x. */
const lata = (x: number, y: number, z: number, n: number, q: number): Geo =>
  caixa([x, y, z], [4.1, 1.55, 1.6], LATAS[Math.floor(sorte(n) * LATAS.length)], Tx.Chapa, [q, q + 0.05]);

/** Pórtico de aço que anda pelo cais e pega a carga no convés. */
function portico(x: number): Geo[] {
  const l: Geo[] = [];
  const cor = '#c2562d';
  const y = PISO;
  for (const s of [-1, 1])
    for (const z of [FRENTE - 1.1, FRENTE - 6.3]) {
      l.push(caixa([x + s * 2.2, y, z], [0.8, 0.45, 0.8], FERRO, Tx.Metal, [3, 3.1]));
      l.push(viga([x + s * 2.2, y + 0.3, z], [x + s * 1.9, y + 9, z], 0.2, cor, 3.3, Tx.Metal, 5));
    }
  for (const s of [-1, 1]) {
    l.push(
      viga([x + s * 1.9, y + 5, FRENTE - 1.1], [x + s * 1.9, y + 5, FRENTE - 6.3], 0.15, cor, 3.4, Tx.Metal),
    );
    l.push(
      viga(
        [x + s * 0.7, y + 9.2, FRENTE - 8],
        [x + s * 0.7, y + 9.2, FRENTE + 7.6],
        0.18,
        cor,
        3.6,
        Tx.Metal,
      ),
    );
    l.push(viga([x, y + 12.4, FRENTE - 2.6], [x + s * 0.7, y + 9.3, FRENTE + 7], 0.06, FERRO, 3.8, Tx.Metal));
    l.push(viga([x + s * 1.9, y + 9, FRENTE - 1.1], [x, y + 12.4, FRENTE - 2.6], 0.12, cor, 3.7, Tx.Metal));
    l.push(viga([x + s * 1.9, y + 9, FRENTE - 6.3], [x, y + 12.4, FRENTE - 2.6], 0.12, cor, 3.7, Tx.Metal));
    l.push(viga([x + s * 0.4, y + 9, FRENTE + 3.4], [x + s * 0.4, y + 5.6, FRENTE + 3.4], 0.03, FERRO, 3.85));
  }
  l.push(caixa([x, y + 9, FRENTE - 3.7], [2.2, 0.35, 6.2], cor, Tx.Metal, [3.5, 3.55]));
  l.push(caixa([x, y + 9.4, FRENTE - 6.6], [1.7, 1.4, 2], '#d8d5cc', Tx.Chapa, [3.8, 3.85]));
  l.push(lata(x, y + 4, FRENTE + 3.4, x + 4, 3.9));
  return l;
}

export function geoPortoModerno(): Geo {
  const l: Geo[] = [
    ...cais('#8f8c84', Tx.Concreto),
    ...armazem(-11, '#9aa0a2', '#6f7c84'),
    ...portico(-7.5),
    ...portico(8),
  ];
  // O pátio de contêineres.
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k <= sorte(i * 5 + j * 3) * 3; k++)
        l.push(lata(3.4 + i * 4.5, PISO + k * 1.57, FUNDO + 1.4 + j * 1.9, i * 9 + j * 3 + k, 3.9));
  return juntar(l);
}

/** Estrado de tábuas sobre estacas, da terra até onde o barco não encalha. */
export function geoTrapiche(): Geo {
  const l: Geo[] = [];
  const [de, ate, y] = [-3, 10, 0.95];
  for (let k = 0; k < 6; k++) {
    const z = -1 + k * 2.1;
    for (const s of [-1, 1])
      l.push(
        naFase(
          tora([s * 1.05, -4, z], [s * 1.02, y + (k % 2 ? 0.85 : 0.1), z], 0.13, 0.12, 7),
          0.2 + k * 0.1,
        ),
      );
    l.push(viga([-1.2, y - 0.12, z], [1.2, y - 0.12, z], 0.08, MADEIRA, 1.05 + k * 0.02));
  }
  const n = 32;
  for (let k = 0; k < n; k++)
    l.push(
      caixa(
        [(sorte(k) - 0.5) * 0.08, y - 0.04, de + ((k + 0.5) * (ate - de)) / n],
        [2.35 + sorte(k + 9) * 0.12, 0.07, (ate - de) / n - 0.035],
        ['#8a6b48', '#7b5d3e', '#977853'][k % 3],
        Tx.Madeira,
        [1.2 + k * 0.02, 1.25 + k * 0.02],
      ),
    );
  l.push(caixa([0.7, y, 8.8], [0.6, 0.5, 0.6], '#94713f', Tx.Madeira, [1.9, 1.95]));
  l.push(viga([-0.5, y + 0.25, 6.4], [-0.8, y + 0.02, 7.6], 0.05, '#a48b62', 1.95));
  return juntar(l);
}

/** Quanto o cargueiro afunda na água. */
export const CALADO_CARGUEIRO = 1.7;
export const CHAMINE_CARGUEIRO: [number, number, number] = [0, 9.7, -9.4];
/** Navio de aço, com a casa de comando na popa e a carga no convés. */
export function geoCargueiro(): Geo {
  const l: Geo[] = [];
  const [meio, longo] = [2.7, 13.5];
  const largo = (t: number) => meio * (t > 0.55 ? 1 - ((t - 0.55) / 0.45) ** 2 * 0.98 : t < -0.88 ? 0.86 : 1);
  const borda = (t: number) => 3.9 + (t > 0.7 ? ((t - 0.7) / 0.3) ** 2 * 1.2 : 0);
  // O costado em faixas: vermelho embaixo da linha d'água, escuro em cima.
  const faixa = (y0: number, y1: number, f0: number, f1: number, cor: string, q: number) => {
    const pos: number[] = [];
    const N = 34;
    for (const s of [-1, 1])
      for (let k = 0; k < N; k++) {
        const [a, b] = [-1 + (2 * k) / N, -1 + (2 * (k + 1)) / N];
        const p = (t: number, y: number, f: number) => {
          const alto = y > 3.8 ? borda(t) : y;
          return [s * largo(t) * f, alto, t * longo + (t > 0.9 ? (alto / 5) * 0.7 : 0)];
        };
        const [A, B, C, D] = [p(a, y0, f0), p(b, y0, f0), p(a, y1, f1), p(b, y1, f1)];
        pos.push(...A, ...B, ...C, ...B, ...D, ...C);
      }
    // A popa é reta.
    const w = largo(-1);
    const q4 = [
      [-w * f0, y0],
      [w * f0, y0],
      [-w * f1, y1],
      [w * f1, y1],
    ].map(([x, y]) => [x, y, -longo]);
    pos.push(...q4[0], ...q4[1], ...q4[2], ...q4[1], ...q4[3], ...q4[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    l.push(naFase(pintar(g, cor, Tx.Chapa), q));
  };
  faixa(0, 1.8, 0.72, 0.98, '#7c2f27', 0.6);
  faixa(1.8, 3.9, 0.98, 1, '#2c3a45', 0.9);
  for (let k = 0; k < 24; k++) {
    const t = -0.98 + k * 0.08;
    const w = Math.min(largo(t), largo(Math.min(1, t + 0.08))) * 2 - 0.1;
    if (w > 0.2)
      l.push(caixa([0, 3.35, (t + 0.04) * longo], [w, 0.1, 0.09 * longo], '#6d4a3f', Tx.Chapa, [0.95, 0.99]));
  }
  // Contêineres no convés.
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k <= 0.6 + sorte(i * 4 + j) * 1.8; k++) {
        const g = lata(0, 0, 0, i * 11 + j * 5 + k * 3, 1.9);
        l.push(g.rotateY(Math.PI / 2).translate((j - 1) * 1.66, 3.45 + k * 1.57, 6.6 - i * 4.3));
      }
  // Casa de comando.
  const branco = '#dedbd2';
  l.push(caixa([0, 3.4, -10], [4.6, 1.9, 4.2], branco, Tx.Chapa, [2, 2.4]));
  l.push(caixa([0, 5.3, -9.9], [4.2, 1.8, 3.4], branco, Tx.Chapa, [2.4, 2.7]));
  l.push(caixa([0, 7.1, -9.4], [5.2, 1.2, 2], branco, Tx.Chapa, [2.7, 2.8]));
  l.push(caixa([0, 7.45, -8.42], [4.8, 0.55, 0.1], '#33454f', Tx.Vidraca, [2.8, 2.85]));
  for (const y of [4.1, 6])
    for (let k = 0; k < 4; k++)
      l.push(
        caixa([-1.5 + k, y, y > 5 ? -8.18 : -7.88], [0.45, 0.5, 0.06], '#33454f', Tx.Vidraca, [2.8, 2.85]),
      );
  l.push(torre([0, 7, -11.1], 2.5, 0.62, 0.55, '#b4472f', Tx.Chapa, [2.7, 2.8], 12));
  l.push(trelica([0, 8.3, -9.4], 2.6, 0.5, 0.2, 0.03, ACO, [2.85, 2.9], 3));
  l.push(viga([0, 4.4, 11.6], [0, 7.4, 11.6], 0.09, ACO, 2.9, Tx.Metal, 6));
  return juntar(l);
}
