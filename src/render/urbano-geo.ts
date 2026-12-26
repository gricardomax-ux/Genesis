/** O que uma cidade tem no lugar do acampamento: coreto, casas caiadas, armazém, bancas de feira, bancos e árvores. */
import * as THREE from 'three';
import { folhagem, pintar, tronco } from './cenario-mesh';
import { base, MADEIRA, PEDRA, PEDRA_CLARA, TELHA, TIJOLO } from './cidade-geo';
import { bola, juntar } from './formas';
import { Tx } from './materiais';
import { naFase, sorte } from './pecas';
import { caixa, coluna, duasAguas, fileira, quatroAguas, sala, torre, viga } from './predios';

type Geo = THREE.BufferGeometry;
const FERRO = '#2f3331';
/** Clara o bastante para ficar acesa a noite inteira (ver texturas.ts). */
const LUZ = '#fffaf0';

/** A lanterna no alto do coreto. */
export const LANTERNA: [number, number, number] = [0, 3.15, 0];

/** Coreto de oito colunas no meio da praça, onde antes ficava a fogueira. */
export function geoCoreto(): Geo {
  const l: Geo[] = [
    torre([0, -0.6, 0], 1.05, 3.1, 3.1, PEDRA, Tx.Cantaria, [0, 0.4], 8),
    torre([0, 0.45, 0], 0.1, 3.2, 3.2, PEDRA_CLARA, Tx.Cantaria, [0.4, 0.5], 8),
    caixa([0, -0.3, 3.3], [1.7, 0.55, 0.7], PEDRA, Tx.Cantaria, [0.3, 0.5]),
    caixa([0, -0.3, 3.9], [1.7, 0.3, 0.6], PEDRA, Tx.Cantaria, [0.3, 0.5]),
  ];
  const canto = (k: number, r: number): [number, number] => {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  };
  for (let k = 0; k < 8; k++) {
    const [x, z] = canto(k, 2.7);
    const [x2, z2] = canto(k + 1, 2.7);
    l.push(coluna([x, 0.55, z], 2.75, 0.12, '#d8d0be', Tx.Liso, [1, 1.6], 8));
    l.push(viga([x, 3.3, z], [x2, 3.3, z2], 0.13, '#d8d0be', 1.7, Tx.Liso));
    // Gradil em volta, menos na escada.
    if (k === 7) continue;
    for (const y of [0.75, 1.4]) l.push(viga([x, y, z], [x2, y, z2], 0.035, FERRO, 1.8, Tx.Metal));
    for (let n = 1; n < 6; n++) {
      const f = n / 6;
      const [a, b] = [x + (x2 - x) * f, z + (z2 - z) * f];
      l.push(viga([a, 0.58, b], [a, 1.4, b], 0.018, FERRO, 1.85, Tx.Metal, 3));
    }
  }
  const teto = new THREE.ConeGeometry(3.6, 1.5, 8, 1, false).rotateY(Math.PI / 8).translate(0, 4.12, 0);
  l.push(naFase(pintar(teto, '#7d4a3a', Tx.Telha), 2.4));
  l.push(naFase(pintar(bola([0, 4.95, 0], [0.16, 0.24, 0.16], 8), '#b08d4a', Tx.Metal), 2.8));
  l.push(viga([0, 3.35, 0], [0, 3.8, 0], 0.02, FERRO, 2.8, Tx.Metal));
  l.push(naFase(pintar(bola(LANTERNA, [0.14, 0.2, 0.14], 8), LUZ, Tx.Vidraca), 2.9));
  return juntar(l);
}

const CORES_DE_CASA = [
  { parede: '#d8cbb0', telha: TELHA, porta: '#4d6b5a' },
  { parede: '#c98f6b', telha: '#8a4d39', porta: '#6d4c33' },
  { parede: '#b9c2b4', telha: '#7a5145', porta: '#7a3b2e' },
];
/** Casa baixa de cidade, caiada, com telhado de barro cozido e porta para a calçada. */
export const geoCasinha = (n: number) => (): Geo => {
  const { parede, telha, porta } = CORES_DE_CASA[n];
  const jan = { largo: 0.8, de: 0.95, ate: 2, com: 'vidro' } as const;
  const [w, d] = n === 1 ? [5.6, 5.2] : [6, 4.8];
  const l: Geo[] = [
    base(w + 0.5, d + 0.5, 0.22, PEDRA, [0, 1]),
    sala(
      [w, d],
      0.22,
      { alto: 2.7, grosso: 0.24, cor: parede, tx: Tx.Barro, quando: [1, 2], madeira: porta },
      {
        frente: [
          { em: 1.2, ...jan },
          { em: w / 2, largo: 0.95, de: 0, ate: 2.1, com: 'porta' },
          { em: w - 1.2, ...jan },
        ],
        fundo: fileira(w, 2, jan),
        esq: fileira(d - 0.5, 2, jan),
        dir: fileira(d - 0.5, 2, jan),
      },
    ),
    caixa([0, 2.9, 0], [w + 0.12, 0.14, d + 0.12], PEDRA_CLARA, Tx.Barro, [2, 2.1]),
    caixa([0, -0.1, d / 2 + 0.45], [1.5, 0.22, 0.6], PEDRA, Tx.Cantaria, [0.8, 1]),
  ];
  const t = { larg: w, fundo: d, y: 3, alto: 1.5, beiral: 0.4, cor: telha, tx: Tx.Telha };
  l.push(
    n === 2
      ? quatroAguas({ ...t, quando: [2.2, 3] })
      : duasAguas({ ...t, quando: [2.2, 3], oitao: [parede, Tx.Barro] }),
  );
  l.push(caixa([w * 0.28, 3.4, -d * 0.2], [0.5, 1.7, 0.5], TIJOLO, Tx.Tijolo, [2.8, 2.9]));
  return juntar(l);
};

/** Armazém de tijolo, com portão largo: guarda a comida e o material da cidade. */
export function geoArmazem(): Geo {
  const alta = { largo: 0.9, de: 2.3, ate: 3, com: 'vidro' } as const;
  const [w, d] = [7, 5.2];
  const l: Geo[] = [
    base(w + 0.5, d + 0.5, 0.3, PEDRA, [0, 1]),
    sala(
      [w, d],
      0.3,
      { alto: 3.4, grosso: 0.28, cor: '#a4674c', tx: Tx.Tijolo, quando: [1, 2], madeira: '#5a4331' },
      {
        frente: [
          { em: 1.1, ...alta },
          { em: w / 2, largo: 2.4, de: 0, ate: 2.7, com: 'porta' },
          { em: w - 1.1, ...alta },
        ],
        fundo: fileira(w, 3, alta),
        esq: fileira(d - 0.6, 2, alta),
        dir: fileira(d - 0.6, 2, alta),
      },
    ),
    duasAguas({
      larg: w,
      fundo: d,
      y: 3.7,
      alto: 1.35,
      beiral: 0.35,
      cor: '#6f5b50',
      tx: Tx.Telha,
      quando: [2.2, 3],
      oitao: ['#a4674c', Tx.Tijolo],
    }),
  ];
  // Caixotes e barris na porta.
  for (const [x, y, e, n] of [
    [-2.6, 0, 0.75, 0],
    [-1.75, 0, 0.6, 1],
    [-2.4, 0.75, 0.55, 2],
  ])
    l.push(
      caixa(
        [x, 0.05 + y, d / 2 + 0.6],
        [e, e, e],
        n % 2 ? '#8b6a47' : MADEIRA,
        Tx.Madeira,
        [2.9, 3],
        n * 0.3,
      ),
    );
  l.push(torre([2.5, 0.05, d / 2 + 0.6], 0.85, 0.32, 0.32, '#7a5538', Tx.Madeira, [2.9, 3], 10));
  return juntar(l);
}

/** Altura da mesa da banca, para o que se vende ficar em cima. */
export const MESA = 0.86;
/** Banca de feira com toldo listrado. */
export function geoBanca(): Geo {
  const l: Geo[] = [caixa([0, MESA - 0.08, 0], [2.7, 0.08, 1.25], MADEIRA, Tx.Madeira, [0.2, 0.4])];
  l.push(caixa([0, 0.1, 0.56], [2.66, MESA - 0.18, 0.05], '#94714d', Tx.Madeira, [0.2, 0.4]));
  for (const x of [-1.32, 1.32]) {
    l.push(viga([x, 0, 0.6], [x, 2.15, 0.6], 0.045, MADEIRA, 0.1));
    l.push(viga([x, 0, -0.75], [x, 2.55, -0.75], 0.045, MADEIRA, 0.1));
  }
  for (let k = 0; k < 7; k++) {
    const t = new THREE.BoxGeometry(0.43, 0.04, 1.75).rotateX(0.27).translate(-1.29 + k * 0.43, 2.36, 0.02);
    l.push(naFase(pintar(t, k % 2 ? '#d9d0bb' : '#a8432f', Tx.Pano), 0.5));
  }
  return juntar(l);
}

/** Comida em caixotes e sacos, debaixo de um telheiro. */
export function geoCaixotes(): Geo {
  const l: Geo[] = [];
  for (const x of [-1.25, 1.25])
    for (const z of [-0.8, 0.8]) l.push(viga([x, -0.2, z], [x, 2.2, z], 0.06, MADEIRA, 0));
  const teto = new THREE.BoxGeometry(3, 0.09, 2.3).rotateX(0.14).translate(0, 2.3, 0);
  l.push(naFase(pintar(teto, TELHA, Tx.Telha), 0));
  for (let k = 0; k < 6; k++) {
    const [x, z] = [-0.85 + (k % 3) * 0.85, k < 3 ? -0.4 : 0.35];
    l.push(caixa([x, 0, z], [0.7, 0.42, 0.6], '#8b6a47', Tx.Madeira, [0, 0.1]));
    for (let n = 0; n < 5; n++)
      l.push(
        naFase(
          pintar(
            bola([x - 0.2 + (n % 3) * 0.2, 0.45, z - 0.12 + (n > 2 ? 0.24 : 0)], [0.1, 0.09, 0.1], 6),
            ['#a8432f', '#c79a35', '#6f8a3a'][Math.floor(sorte(k * 3 + 2) * 3)],
          ),
          0,
        ),
      );
  }
  return juntar(l);
}

/** Banco de praça, de ripas e pés de ferro. */
export function geoBanco(): Geo {
  const l: Geo[] = [];
  for (const z of [-0.14, 0.02, 0.18])
    l.push(caixa([0, 0.43, z], [1.7, 0.05, 0.13], '#86603f', Tx.Madeira, [0, 0]));
  for (const y of [0.62, 0.8]) l.push(caixa([0, y, -0.27], [1.7, 0.13, 0.05], '#86603f', Tx.Madeira, [0, 0]));
  for (const x of [-0.7, 0.7]) {
    l.push(caixa([x, 0, 0], [0.07, 0.43, 0.45], FERRO, Tx.Metal, [0, 0]));
    l.push(caixa([x, 0.4, -0.3], [0.06, 0.55, 0.05], FERRO, Tx.Metal, [0, 0]));
  }
  return semFase(juntar(l));
}

/** Canteiro de pedra com flores. */
export function geoCanteiro(): Geo {
  const l: Geo[] = [
    caixa([0, 0, 0], [2.4, 0.42, 1], PEDRA_CLARA, Tx.Cantaria, [0, 0]),
    caixa([0, 0.4, 0], [2.15, 0.06, 0.78], '#4e3a28', Tx.Terra, [0, 0]),
  ];
  const f: Geo[] = [];
  for (let k = 0; k < 22; k++) {
    const [x, z] = [(sorte(k) - 0.5) * 2, (sorte(k + 40) - 0.5) * 0.65];
    f.push(pintar(bola([x, 0.52, z], [0.15, 0.12, 0.15], 5), '#4f7a35', Tx.Folhas));
    f.push(pintar(bola([x, 0.64, z], [0.06, 0.05, 0.06], 5), ['#c2453a', '#d9b23c', '#d9d3e6'][k % 3]));
  }
  return juntar([...l.map(semFase), ...f]);
}

const semFase = (g: Geo): Geo => {
  g.deleteAttribute('fase');
  return g;
};

/** Árvore podada, de copa redonda, que cabe na calçada. */
export function geoArvoreDaRua(): Geo {
  return juntar([
    tronco(
      3.2,
      [
        [0.6, 3.6, 0.3],
        [-0.6, 3.7, -0.2],
      ],
      Tx.Casca,
      '#6f5a45',
    ).scale(0.7, 1, 0.7),
    folhagem(
      [
        [0, 4.7, 0, 1.45],
        [1, 3.9, 0.4, 1.1],
        [-0.95, 4, -0.4, 1.15],
        [0.1, 3.9, -1, 1.05],
        [-0.2, 3.9, 1.05, 1.05],
      ],
      '#5a8a3c',
      0.5,
    ),
  ]);
}
export function geoArvoreDaRuaLonge(): Geo {
  return juntar([
    tronco(3.2, [], Tx.Casca, '#6f5a45', 4).scale(0.7, 1, 0.7),
    folhagem([[0, 4.3, 0, 1.95]], '#5a8a3c', 0.5, 1),
  ]);
}
