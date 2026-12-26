/**
 * Lugares da escrita em diante, na ordem em que são feitos (ver LUGARES em shared/lugares.ts): o número
 * de cada peça é a etapa em que ela entra. A frente fica para +z.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, tubo } from './formas';
import { Tx } from './materiais';
import { amarra, galho, naFase, pedra, sorte, tora } from './pecas';
import { caixa, coluna, duasAguas, fileira, sala, torre, viga, type Parede } from './predios';

type Geo = THREE.BufferGeometry;
export const PEDRA = '#a59e8f';
export const PEDRA_CLARA = '#c4bba8';
export const TIJOLO = '#b0694a';
export const CAL = '#d3c4a4';
export const PALHA = '#ab9258';
export const TELHA = '#9c5a43';
export const MADEIRA = '#7b5a3c';
const ESCURO = '#4a3728';

/** Embasamento: sai do chão e entra nele, para a encosta não abrir vão. */
export const base = (
  larg: number,
  fundo: number,
  alto: number,
  cor: string,
  q: [number, number],
  tx = Tx.Pedra,
) => caixa([0, -1.3, 0], [larg, alto + 1.3, fundo], cor, tx, q);

export function geoFerraria(telha = false): Geo {
  const l: Geo[] = [];
  // Telheiro aberto de quatro esteios.
  for (const x of [-2.2, 2.2])
    for (const z of [-1.7, 1.7])
      l.push(
        naFase(
          tora([x, -0.8, z], [x, z > 0 ? 2.5 : 2.5, z], 0.13, 0.11),
          0.2 + (x + 3) * 0.1 + (z + 2) * 0.06,
        ),
      );
  for (const z of [-1.7, 1.7]) l.push(naFase(tora([-2.6, 2.55, z], [2.6, 2.55, z], 0.11, 0.1), 0.9));
  for (const x of [-2.2, 2.2]) l.push(naFase(tora([x, 2.64, -2], [x, 2.64, 2], 0.1, 0.09), 0.95));
  // Parede do fundo, de pedra seca, atrás da forja.
  for (let f = 0; f < 5; f++)
    for (let c = 0; c < 9; c++)
      l.push(
        naFase(
          pedra(
            -1.75 + c * 0.42 + (f % 2) * 0.2,
            0.12 + f * 0.3,
            -1.72 + (sorte(f * 9 + c) - 0.5) * 0.08,
            0.25,
            f * 9 + c,
          ),
          1 + (f / 5) * 0.4,
        ),
      );
  // A forja: mesa de pedra com a boca do fogo, e a chaminé larga.
  l.push(caixa([-0.7, -0.4, -1], [1.5, 1.2, 1.15], '#8d8577', Tx.Cantaria, [1.3, 1.6]));
  l.push(naFase(pintar(bola([-0.7, 0.82, -0.9], [0.5, 0.1, 0.38], 9), '#2a211c', Tx.Carvao), 1.6));
  l.push(naFase(pintar(bola([-0.7, 0.86, -0.9], [0.26, 0.09, 0.2], 7), '#ff7a2a', Tx.Liso), 3.95));
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [-0.7, 1.55, -1.15, 0.78, 0.55],
            [-0.7, 2.1, -1.25, 0.42, 0.36],
            [-0.7, 3.9, -1.3, 0.3, 0.28],
          ],
          10,
        ),
        '#857a6b',
        Tx.Pedra,
      ),
      1.8,
    ),
  );
  // Fole de couro, com o cabo.
  l.push(naFase(pintar(bola([0.5, 0.75, -1.05], [0.5, 0.24, 0.32], 9), '#6b4429', Tx.Couro), 1.92));
  l.push(viga([0.9, 0.85, -1.05], [1.55, 1.15, -1.05], 0.03, MADEIRA, 1.95));
  l.push(
    duasAguas({
      larg: 4.9,
      fundo: 4.1,
      y: 2.66,
      alto: 1.15,
      beiral: 0.3,
      cor: telha ? TELHA : PALHA,
      tx: telha ? Tx.Telha : Tx.Palha,
      quando: [2, 3],
    }),
  );
  // Bigorna no toco, tina d'água e ferramentas penduradas.
  l.push(naFase(tora([0.75, -0.2, 0.35], [0.75, 0.52, 0.35], 0.24, 0.23, 10), 3.2));
  l.push(caixa([0.75, 0.52, 0.35], [0.2, 0.14, 0.22], '#4a4744', Tx.Metal, [3.4, 3.5]));
  l.push(caixa([0.75, 0.66, 0.35], [0.56, 0.12, 0.2], '#57534f', Tx.Metal, [3.5, 3.6]));
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [1.03, 0.73, 0.35, 0.055, 0.09],
            [1.3, 0.75, 0.35, 0.012, 0.015],
          ],
          6,
        ),
        '#57534f',
        Tx.Metal,
      ),
      3.6,
    ),
  );
  l.push(torre([1.75, -0.1, -0.7], 0.62, 0.33, 0.36, MADEIRA, Tx.Madeira, [3.6, 3.75]));
  l.push(
    naFase(
      pintar(new THREE.CircleGeometry(0.31, 12).rotateX(-Math.PI / 2).translate(1.75, 0.48, -0.7), '#2c3b40'),
      3.76,
    ),
  );
  l.push(viga([-2.2, 1.75, -1.2], [-2.2, 1.75, 1.2], 0.03, MADEIRA, 3.8));
  for (let k = 0; k < 5; k++) {
    const z = -0.9 + k * 0.45;
    l.push(viga([-2.14, 1.73, z], [-2.12, 1.15, z], 0.018, MADEIRA, 3.85, Tx.Madeira, 4));
    l.push(caixa([-2.12, 1.05, z], [0.05, 0.14, 0.09 + sorte(k) * 0.1], '#5b5652', Tx.Metal, [3.85, 3.9]));
  }
  return juntar(l);
}

export function geoEscola(telha = false): Geo {
  const p: Parede = { alto: 2.6, grosso: 0.24, cor: CAL, tx: Tx.Barro, quando: [1, 2] };
  const l: Geo[] = [base(6.4, 4.8, 0.25, PEDRA, [0, 1])];
  l.push(
    sala([5.9, 4.3], 0.25, p, {
      frente: [
        { em: 2.95, largo: 1.1, de: 0, ate: 2.05, com: 'porta' },
        { em: 1.1, largo: 0.75, de: 1, ate: 1.85, com: 'folha' },
        { em: 4.8, largo: 0.75, de: 1, ate: 1.85, com: 'folha' },
      ],
      esq: fileira(3.8, 2, { largo: 0.7, de: 1, ate: 1.85, com: 'folha' }),
      dir: fileira(3.8, 2, { largo: 0.7, de: 1, ate: 1.85, com: 'folha' }),
    }),
  );
  for (let k = 0; k < 5; k++)
    l.push(naFase(tora([-2.6 + k * 1.3, 2.86, -2.4], [-2.6 + k * 1.3, 2.86, 2.4], 0.08, 0.07), 2.4));
  l.push(
    duasAguas({
      larg: 5.9,
      fundo: 4.3,
      y: 2.86,
      alto: 1.35,
      beiral: 0.4,
      cor: telha ? TELHA : PALHA,
      tx: telha ? Tx.Telha : Tx.Palha,
      quando: [3, 4],
      oitao: [CAL, Tx.Barro],
    }),
  );
  // Alpendre com bancos e as tábuas de argila secando.
  for (const x of [-2.4, 2.4]) {
    l.push(naFase(galho([x, -0.6, 3.2], [x, 2.2, 3.2], 0.07, MADEIRA, x + 7), 2.7));
    l.push(viga([x, 2.2, 3.2], [x, 2.75, 2.1], 0.05, MADEIRA, 2.8));
  }
  l.push(viga([-2.7, 2.2, 3.2], [2.7, 2.2, 3.2], 0.06, MADEIRA, 2.85));
  l.push(caixa([-1.7, 0, 3.05], [1.7, 0.4, 0.35], '#8a6a49', Tx.Madeira, [3.8, 3.9]));
  l.push(caixa([1.75, 0, 3.05], [1.5, 0.62, 0.42], '#8a6a49', Tx.Madeira, [3.8, 3.9]));
  for (let k = 0; k < 6; k++)
    l.push(
      caixa(
        [1.15 + k * 0.23, 0.63, 3.05],
        [0.17, 0.035, 0.24],
        '#b98f66',
        Tx.Barro,
        [3.92, 3.95],
        sorte(k) * 0.3,
      ),
    );
  return juntar(l);
}

export function geoTemplo(): Geo {
  const l: Geo[] = [];
  // Três degraus, colunas em volta e a sala fechada no meio.
  for (let k = 0; k < 3; k++)
    l.push(
      caixa(
        [0, k ? k * 0.28 : -1.3, 0],
        [9.6 - k * 0.7, k ? 0.28 : 1.58, 7.2 - k * 0.7],
        PEDRA_CLARA,
        Tx.Cantaria,
        [k / 3, (k + 1) / 3],
      ),
    );
  const topo = 0.84;
  let n = 0;
  const cx = [-3.6, -2.16, -0.72, 0.72, 2.16, 3.6];
  const cz = [-2.4, -0.8, 0.8, 2.4];
  const todas = [
    ...cx.flatMap((x) => [
      [x, -2.4],
      [x, 2.4],
    ]),
    ...cz.slice(1, 3).flatMap((z) => [
      [-3.6, z],
      [3.6, z],
    ]),
  ];
  for (const [x, z] of todas)
    l.push(
      coluna([x, topo, z], 3.1, 0.27, '#cdc4b0', Tx.Cantaria, [1 + n / todas.length, 1 + ++n / todas.length]),
    );
  l.push(
    sala(
      [4.8, 3],
      topo,
      { alto: 3.1, grosso: 0.26, cor: '#b9ae99', tx: Tx.Cantaria, quando: [2, 3] },
      {
        frente: [{ em: 2.4, largo: 1.4, de: 0, ate: 2.5, com: 'porta' }],
      },
    ),
  );
  l.push(caixa([0, topo + 3.1, 0], [8.2, 0.42, 5.7], PEDRA_CLARA, Tx.Cantaria, [3, 3.35]));
  l.push(caixa([0, topo + 3.52, 0], [8.5, 0.16, 6], '#d8cfbb', Tx.Cantaria, [3.35, 3.5]));
  l.push(
    duasAguas({
      larg: 8.1,
      fundo: 5.7,
      y: topo + 3.68,
      alto: 1.35,
      beiral: 0.18,
      cor: '#b5785a',
      tx: Tx.Telha,
      quando: [3.5, 4],
      oitao: ['#d0c6b1', Tx.Cantaria],
    }),
  );
  // Braseiros de pedra dos dois lados da entrada.
  for (const s of [-1, 1]) {
    l.push(coluna([s * 2.9, 0, 4.1], 0.95, 0.18, PEDRA_CLARA, Tx.Cantaria, [3.85, 3.95]));
    l.push(naFase(pintar(bola([s * 2.9, 1, 4.1], [0.32, 0.13, 0.32], 9), '#3a332e', Tx.Metal), 3.96));
  }
  return juntar(l);
}

/** Altura e avanço do eixo das pás do moinho. */
export const EIXO_MOINHO: [number, number, number] = [0, 5.1, 2.2];
export function geoMoinho(): Geo {
  const l: Geo[] = [];
  l.push(torre([0, -1.2, 0], 6.2, 2.45, 1.75, PEDRA_CLARA, Tx.Cantaria, [0, 1], 16));
  // Porta e janelinhas, saltadas da parede inclinada.
  l.push(caixa([0, 0, 2.18], [1.05, 1.95, 0.42], '#5e432e', Tx.Madeira, [0.85, 0.95]));
  l.push(caixa([0, 1.95, 2.12], [1.35, 0.16, 0.5], PEDRA, Tx.Cantaria, [0.9, 0.98]));
  for (const [a, y] of [
    [1.2, 2.9],
    [-1.3, 2.2],
    [2.9, 3.2],
  ]) {
    const r = 2.45 - ((y + 1.2) / 6.2) * 0.7;
    l.push(
      caixa([Math.sin(a) * r, y, Math.cos(a) * r], [0.5, 0.65, 0.2], '#231a14', Tx.Liso, [0.95, 0.98], a),
    );
  }
  // Rodas de dentes à mostra no alto, antes de o capuz cobrir.
  l.push(
    naFase(
      pintar(new THREE.TorusGeometry(0.85, 0.1, 6, 16).translate(0, 5.15, 0.6), MADEIRA, Tx.Madeira),
      1.4,
    ),
  );
  l.push(
    naFase(
      pintar(
        new THREE.TorusGeometry(0.55, 0.09, 6, 14).rotateX(Math.PI / 2).translate(0, 4.7, -0.2),
        MADEIRA,
        Tx.Madeira,
      ),
      1.6,
    ),
  );
  l.push(naFase(tora([0, 5.1, -1.5], [0, 5.1, 2.3], 0.15, 0.17), 1.8));
  l.push(torre([1.6, 0, 1.75], 0.22, 0.55, 0.55, '#8f887a', Tx.Pedra, [2, 3], 14));
  // Capuz de palha em ponta.
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [0, 4.95, 0, 2.05],
            [0, 5.6, 0, 1.75],
            [0, 6.5, 0, 0.95],
            [0, 7.1, 0, 0.12],
          ],
          16,
        ),
        PALHA,
        Tx.Palha,
      ),
      3,
    ),
  );
  // Sacos de farinha na porta.
  for (let k = 0; k < 4; k++)
    l.push(
      naFase(
        pintar(
          bola(
            [-1.5 - (k % 2) * 0.45, 0.28 + (k > 2 ? 0.45 : 0), 2 + (k > 1 ? 0.35 : 0)],
            [0.27, 0.34, 0.24],
            8,
          ),
          '#cbb68b',
          Tx.Pano,
        ),
        4.95,
      ),
    );
  return juntar(l);
}
/** As pás, em volta de (0, 0, 0), viradas para +z. */
export function geoPas(): Geo {
  const l: Geo[] = [];
  for (let k = 0; k < 4; k++) {
    const p: Geo[] = [];
    p.push(naFase(galho([0, 0, 0.12], [0, 4.2, 0.12], 0.075, MADEIRA, k + 3), 3.3));
    for (const x of [0.12, 0.72]) p.push(viga([x, 0.95, 0.1], [x, 4.1, 0.1], 0.022, ESCURO, 3.5));
    for (let r = 0; r < 8; r++)
      p.push(viga([-0.05, 0.95 + r * 0.45, 0.1], [0.76, 0.95 + r * 0.45, 0.1], 0.02, ESCURO, 3.6));
    const pano = new THREE.PlaneGeometry(0.62, 3.1, 1, 6).translate(0.42, 2.52, 0.06);
    p.push(naFase(pintar(pano, '#d9cba8', Tx.Pano), (_x, y) => 4 + (y / 4.2) * 0.9));
    const g = juntar(p);
    g.rotateZ((k * Math.PI) / 2);
    l.push(g);
  }
  l.push(naFase(pintar(bola([0, 0, 0.14], [0.27, 0.27, 0.2], 9), '#5a4632', Tx.Madeira), 3.2));
  return juntar(l);
}

export function geoMercado(): Geo {
  const l: Geo[] = [];
  // Chão de pedras gastas.
  for (let k = 0; k < 46; k++) {
    const a = k * 2.4;
    const r = Math.sqrt(k / 46) * 4.2;
    l.push(
      naFase(
        pintar(
          bola([Math.sin(a) * r, -0.02, Math.cos(a) * r], [0.42, 0.07, 0.36], 7),
          k % 3 ? '#8f8778' : '#7c7567',
          Tx.Pedra,
        ),
        (k / 46) * 0.95,
      ),
    );
  }
  const panos = ['#a8452f', '#c79a3f', '#3f6a72', '#8a3b52', '#6d7d3a'];
  for (let k = 0; k < 5; k++) {
    const b: Geo[] = [];
    const f = 1 + k * 0.18;
    for (const x of [-1, 1])
      for (const z of [-0.65, 0.65])
        b.push(naFase(galho([x, -0.5, z], [x, z > 0 ? 2.05 : 2.4, z], 0.05, MADEIRA, k * 4 + x + z), f));
    b.push(viga([-1.1, 2.4, -0.65], [1.1, 2.4, -0.65], 0.035, MADEIRA, f + 0.06));
    b.push(viga([-1.1, 2.05, 0.65], [1.1, 2.05, 0.65], 0.035, MADEIRA, f + 0.06));
    b.push(caixa([0, 0.72, 0.35], [2, 0.07, 0.8], '#94714c', Tx.Madeira, [f + 0.08, f + 0.1]));
    const pano = new THREE.PlaneGeometry(2.5, 1.75, 8, 4).rotateX(-Math.PI / 2);
    const p = pano.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      p.setY(i, 2.27 - z * 0.27 - Math.cos((x / 2.5) * Math.PI) * 0.09 * Math.cos((z / 1.75) * Math.PI));
    }
    pano.computeVertexNormals();
    b.push(naFase(pintar(pano, panos[k], Tx.Pano), 2 + k * 0.18));
    // O que se vende: cestos, potes, frutas, panos dobrados.
    for (let c = 0; c < 5; c++) {
      const x = -0.8 + c * 0.4;
      const cor = ['#b98f4f', '#a35b38', '#7c2f25', '#8f9a45', '#c9b27c'][(c + k) % 5];
      if ((c + k) % 3 === 0)
        b.push(torre([x, 0.79, 0.35], 0.24, 0.1, 0.13, '#a0643f', Tx.Barro, [2.9, 2.93], 9));
      else if ((c + k) % 3 === 1) {
        b.push(torre([x, 0.79, 0.35], 0.13, 0.15, 0.18, '#a5834e', Tx.Tranca, [2.9, 2.93], 9));
        for (let q = 0; q < 6; q++)
          b.push(
            naFase(
              pintar(
                bola([x + Math.sin(q) * 0.09, 0.94, 0.35 + Math.cos(q) * 0.09], [0.06, 0.055, 0.06], 5),
                cor,
              ),
              2.95,
            ),
          );
      } else
        for (let q = 0; q < 3; q++)
          b.push(
            caixa(
              [x, 0.79 + q * 0.06, 0.35],
              [0.3, 0.055, 0.36],
              panos[(q + k + c) % 5],
              Tx.Pano,
              [2.9, 2.95],
            ),
          );
    }
    const g = juntar(b);
    const a = ((k - 2) / 5) * Math.PI * 1.75 + Math.PI;
    g.rotateY(a + Math.PI);
    g.translate(Math.sin(a) * 3.1, 0, Math.cos(a) * 3.1);
    l.push(g);
  }
  return juntar(l);
}

/** Quanto o veleiro afunda na água, e a altura do convés. */
export const CALADO_VELEIRO = 0.45;
export const CONVES_VELEIRO = 0.72;
export function geoVeleiro(): Geo {
  const [meio, longo] = [1.05, 3.4];
  const largo = (t: number) => meio * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.4), 0.7);
  const borda = (t: number) => 0.95 + Math.abs(t) ** 2.4 * 0.62;
  const quilha = (t: number) => Math.abs(t) ** 3 * 0.55;
  const casco = (folga: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 10, 26);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.PI * p.getX(i);
      const t = p.getY(i) * 2 * (1 - folga * 0.3);
      const y0 = quilha(t) + folga;
      p.setXYZ(
        i,
        Math.sin(a) * Math.max(0, largo(t) - folga),
        y0 + (1 - Math.cos(a) ** 0.7) * (borda(t) - y0),
        t * longo,
      );
    }
    g.computeVertexNormals();
    return g.toNonIndexed();
  };
  const l: Geo[] = [];
  l.push(naFase(pintar(casco(0), '#7a583b', Tx.Madeira), (_x, y) => 0.25 + y * 0.45));
  l.push(naFase(pintar(casco(0.07), '#5d4330', Tx.Madeira), (_x, y) => 1.05 + y * 0.5));
  // Cavernas, bordas e o convés de tábuas.
  for (let k = 0; k < 7; k++) {
    const t = -0.75 + k * 0.25;
    const w = largo(t) - 0.05;
    l.push(
      viga([-w, borda(t) - 0.12, t * longo], [w, borda(t) - 0.12, t * longo], 0.05, MADEIRA, 0.1 + k * 0.02),
    );
  }
  for (const s of [-1, 1]) {
    const aneis: [number, number, number, number][] = [];
    for (let k = 0; k <= 20; k++) {
      const t = (k / 20) * 1.96 - 0.98;
      aneis.push([s * Math.max(0.01, largo(t)), borda(t), t * longo, 0.055]);
    }
    l.push(naFase(pintar(tubo(aneis, 5), '#94704a', Tx.Madeira), 0.95));
  }
  for (let k = 0; k < 6; k++)
    l.push(
      caixa(
        [-0.72 + k * 0.288, CONVES_VELEIRO - 0.06, -0.1],
        [0.27, 0.05, 4.2 - Math.abs(k - 2.5) * 0.55],
        k % 2 ? '#9b7850' : '#8b6a46',
        Tx.Madeira,
        [1.8, 1.9],
      ),
    );
  // Mastro, verga e a vela cheia de vento.
  l.push(naFase(tora([0, 0.3, 0.35], [0, 5.3, 0.25], 0.09, 0.055), 2.3));
  l.push(naFase(galho([-1.75, 4.75, 0.4], [1.75, 4.75, 0.4], 0.05, MADEIRA, 5), 2.8));
  const vela = new THREE.PlaneGeometry(3.3, 3.3, 10, 8);
  const p = vela.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) / 1.65, p.getY(i) / 1.65];
    p.setXYZ(
      i,
      p.getX(i) * (1 - (1 - v) * 0.05),
      3.05 + p.getY(i),
      0.42 + (1 - u * u) * (1 - v * v * 0.7) * 0.62,
    );
  }
  vela.computeVertexNormals();
  l.push(naFase(pintar(vela, '#ddd0ac', Tx.Pano), (_x, y) => 3.95 - (y - 1.4) * 0.22));
  for (const s of [-1, 1]) {
    l.push(viga([s * 1.6, 1.42, 0.42], [s * 0.7, 1.2, -1.9], 0.013, '#b79a5f', 3.9, Tx.Corda, 3));
    l.push(viga([0, 5.2, 0.25], [s * 0.95, 1, -0.6], 0.013, '#b79a5f', 2.9, Tx.Corda, 3));
  }
  l.push(viga([0, 5.2, 0.25], [0, 1.5, 3.2], 0.013, '#b79a5f', 2.9, Tx.Corda, 3));
  // Leme.
  l.push(viga([0.25, 1.75, -3], [0.25, 0.1, -3.5], 0.04, MADEIRA, 1.95));
  l.push(caixa([0.25, 0, -3.5], [0.05, 0.7, 0.42], MADEIRA, Tx.Madeira, [1.95, 1.97]));
  l.push(naFase(amarra(0, 4.74, 0.33, 0.1, 3), 2.95));
  return juntar(l);
}

/** Embaixo, em cima, telhado e madeiramento de cada jeito de sobrado. */
const SOBRADOS = [
  [TIJOLO, Tx.Tijolo, CAL, TELHA],
  ['#c9b48c', Tx.Barro, '#d9cfb8', '#80503f'],
  [PEDRA, Tx.Cantaria, '#b98363', '#5f5650'],
] as const;
export function geoSobrado(n = 0): Geo {
  const [baixo, txBaixo, alto, telha] = SOBRADOS[n];
  const l: Geo[] = [base(6.9, 5.3, 0.22, PEDRA, [0, 1])];
  const p: Parede = { alto: 2.5, grosso: 0.26, cor: baixo, tx: txBaixo, quando: [1, 2] };
  const jan = { largo: 0.72, de: 0.95, ate: 1.95, com: 'folha' } as const;
  l.push(
    sala([6.4, 4.8], 0.22, p, {
      frente: [
        { em: 1.1, ...jan },
        { em: 2.5, largo: 0.95, de: 0, ate: 2.05, com: 'porta' },
        { em: 3.9, largo: 0.95, de: 0, ate: 2.05, com: 'porta' },
        { em: 5.3, ...jan },
      ],
      esq: fileira(4.3, 2, jan),
      dir: fileira(4.3, 2, jan),
      fundo: fileira(6.4, 3, jan),
    }),
  );
  // Chão de cima: as pontas das vigas aparecem por fora.
  for (let k = 0; k < 9; k++)
    l.push(
      naFase(
        tora([-2.9 + k * 0.725, 2.84, -2.62], [-2.9 + k * 0.725, 2.84, 2.75], 0.09, 0.09, 7),
        2.1 + k * 0.05,
      ),
    );
  l.push(caixa([0, 2.9, 0.05], [6.5, 0.1, 5.1], '#8a6846', Tx.Madeira, [2.6, 2.8]));
  // O andar de cima, caiado e um pouco para fora.
  const cima: Parede = { alto: 2.35, grosso: 0.24, cor: alto, tx: Tx.Barro, quando: [3, 4] };
  l.push(
    sala([6.6, 5], 3, cima, {
      frente: fileira(6.6, 4, jan),
      esq: fileira(4.5, 2, jan),
      dir: fileira(4.5, 2, jan),
      fundo: fileira(6.6, 3, jan),
    }),
  );
  // Madeiramento aparente, ou só as faixas entre os andares.
  if (n) {
    for (const y of [2.95, 5.22])
      l.push(caixa([0, y, 0], [6.8, 0.16, 5.2], PEDRA_CLARA, Tx.Cantaria, [3.9, 3.95]));
  } else
    for (const s of [-1, 1]) {
      for (const x of [-3.24, -1.65, 0, 1.65, 3.24])
        l.push(caixa([x, 3, s * 2.5], [0.13, 2.35, 0.07], ESCURO, Tx.Madeira, [3.5, 3.9]));
      l.push(caixa([0, 5.25, s * 2.5], [6.66, 0.13, 0.09], ESCURO, Tx.Madeira, [3.9, 3.95]));
      l.push(caixa([0, 3.0, s * 2.5], [6.66, 0.13, 0.09], ESCURO, Tx.Madeira, [3.4, 3.5]));
    }
  l.push(
    duasAguas({
      larg: 6.6,
      fundo: 5,
      y: 5.35,
      alto: 1.9,
      beiral: 0.42,
      cor: telha,
      tx: Tx.Telha,
      quando: [4, 5],
      oitao: [alto, Tx.Barro],
    }),
  );
  l.push(caixa([1.9, 5.4, -1], [0.62, 2.5, 0.55], TIJOLO, Tx.Tijolo, [4.6, 4.9]));
  l.push(caixa([1.9, 7.9, -1], [0.76, 0.14, 0.7], '#8a5238', Tx.Tijolo, [4.9, 4.95]));
  return juntar(l);
}

/** O sobrado visto de longe: os dois andares, as janelas e o telhado. */
export function geoSobradoLonge(n = 0): Geo {
  const [baixo, txBaixo, alto, telha] = SOBRADOS[n];
  const l: Geo[] = [
    caixa([0, 0, 0], [6.4, 2.85, 4.8], baixo, txBaixo, [1, 2]),
    caixa([0, 2.85, 0], [6.65, 2.5, 5.05], alto, Tx.Barro, [3, 4]),
    caixa([1.9, 5.4, -1], [0.62, 2.55, 0.55], TIJOLO, Tx.Tijolo, [4.6, 4.9]),
    duasAguas({
      larg: 6.6,
      fundo: 5,
      y: 5.35,
      alto: 1.9,
      beiral: 0.42,
      cor: telha,
      tx: Tx.Telha,
      quando: [4, 5],
      oitao: [alto, Tx.Barro],
    }),
  ];
  const vao = (x: number, y: number, z: number, lx: number, h: number, lz: number, q: number) =>
    l.push(caixa([x, y, z], [lx, h, lz], '#3c4a52', Tx.Vidraca, [q, q + 0.05]));
  for (const s of [-1, 1]) {
    for (const x of [-2.4, -0.8, 0.8, 2.4]) {
      vao(x, 3.95, s * 2.5, 0.72, 1, 0.12, 3.9 + x * 0.01);
      vao(
        x,
        s > 0 && Math.abs(x) < 1 ? 0.22 : 1.17,
        s * 2.38,
        0.75,
        s > 0 && Math.abs(x) < 1 ? 2.05 : 1,
        0.12,
        1.9 + x * 0.01,
      );
    }
    for (const z of [-1.2, 1.2]) {
      vao(s * 3.3, 3.95, z, 0.12, 1, 0.72, 3.85);
      vao(s * 3.18, 1.17, z, 0.12, 1, 0.72, 1.85);
    }
  }
  return juntar(l);
}

export function geoFonte(): Geo {
  const l: Geo[] = [];
  for (let k = 0; k < 7; k++)
    l.push(
      caixa([0, -0.44, -2.2 - k * 0.5], [0.62, 0.42, 0.49], k % 2 ? '#a8643f' : '#9c5c3a', Tx.Tijolo, [
        k / 7,
        (k + 1) / 7,
      ]),
    );
  // Tanque de oito lados e a coluna com as duas bacias.
  const anel = (
    y0: number,
    y1: number,
    r: number,
    r2: number,
    cor: string,
    q: [number, number],
    lados = 8,
  ) => {
    const s = new THREE.LatheGeometry(
      [
        new THREE.Vector2(r, y0),
        new THREE.Vector2(r, y1),
        new THREE.Vector2(r2, y1),
        new THREE.Vector2(r2, y0),
      ],
      lados,
    )
      .rotateY(Math.PI / 8)
      .toNonIndexed();
    s.deleteAttribute('uv');
    s.computeVertexNormals();
    return naFase(pintar(s, cor, Tx.Cantaria), (_x, _y, z) => q[0] + ((z + r) / (2 * r)) * (q[1] - q[0]));
  };
  l.push(torre([0, -1, 0], 1.05, 2.35, 2.35, PEDRA, Tx.Cantaria, [1, 1.3], 8));
  l.push(anel(-0.1, 0.62, 2.05, 1.72, PEDRA_CLARA, [1.3, 1.9]));
  l.push(coluna([0, 0, 0], 1.45, 0.24, PEDRA_CLARA, Tx.Cantaria, [2, 2.4]));
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [0, 1.3, 0, 0.2],
            [0, 1.45, 0, 0.75],
            [0, 1.6, 0, 0.88],
            [0, 1.6, 0, 0.7],
            [0, 1.52, 0, 0.1],
          ],
          14,
        ),
        '#cfc6b3',
        Tx.Cantaria,
      ),
      2.6,
    ),
  );
  l.push(coluna([0, 1.5, 0], 0.7, 0.13, PEDRA_CLARA, Tx.Cantaria, [2.7, 2.8]));
  // A água: no tanque, na bacia e os fios que caem.
  const agua = '#4d7f8c';
  l.push(
    naFase(pintar(new THREE.CircleGeometry(1.8, 16).rotateX(-Math.PI / 2).translate(0, 0.42, 0), agua), 2.97),
  );
  l.push(
    naFase(
      pintar(new THREE.CircleGeometry(0.76, 14).rotateX(-Math.PI / 2).translate(0, 1.57, 0), agua),
      2.97,
    ),
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    l.push(
      naFase(
        pintar(
          tubo(
            [
              [s * 0.84, 1.6, c * 0.84, 0.022],
              [s * 1.02, 1.42, c * 1.02, 0.02],
              [s * 1.12, 0.42, c * 1.12, 0.03],
            ],
            4,
          ),
          '#a9ccd2',
        ),
        2.98,
      ),
    );
  }
  return juntar(l);
}

export function geoCasaDeCura(telha = false): Geo {
  const l: Geo[] = [];
  for (const x of [-2.4, 0, 2.4])
    for (const z of [-1.8, 1.8])
      l.push(naFase(tora([x, -0.9, z], [x, 2.35, z], 0.1, 0.09), 0.2 + (x + 3) * 0.1));
  l.push(
    sala(
      [5.1, 3.9],
      0,
      { alto: 2.35, grosso: 0.2, cor: '#c9b08a', tx: Tx.Barro, quando: [1, 2] },
      {
        frente: [
          { em: 1.7, largo: 1, de: 0, ate: 1.95, com: 'porta' },
          { em: 3.7, largo: 1.1, de: 0.85, ate: 1.75, com: 'folha' },
        ],
        esq: fileira(3.5, 1, { largo: 0.7, de: 0.9, ate: 1.7, com: 'folha' }),
        dir: fileira(3.5, 1, { largo: 0.7, de: 0.9, ate: 1.7, com: 'folha' }),
      },
    ),
  );
  l.push(caixa([0, -1.2, 0], [5.4, 1.25, 4.2], PEDRA, Tx.Pedra, [0, 0.4]));
  l.push(
    duasAguas({
      larg: 5.1,
      fundo: 3.9,
      y: 2.35,
      alto: 1.6,
      beiral: 0.55,
      cor: telha ? TELHA : PALHA,
      tx: telha ? Tx.Telha : Tx.Palha,
      quando: [2, 3],
      oitao: ['#c9b08a', Tx.Barro],
    }),
  );
  // Ervas penduradas no beiral, bancada com potes e um banco para quem espera.
  l.push(viga([-2.4, 2.05, 2.3], [2.4, 2.05, 2.3], 0.02, '#b79a5f', 3.2, Tx.Corda, 3));
  const cores = ['#6d7d3a', '#8a9148', '#a8a05c', '#5d6b34', '#93705f'];
  for (let k = 0; k < 13; k++) {
    const x = -2.3 + k * 0.38;
    l.push(
      naFase(
        pintar(
          tubo(
            [
              [x, 2.03, 2.3, 0.02],
              [x, 1.86, 2.3, 0.08],
              [x, 1.68, 2.3, 0.05],
            ],
            6,
            0.04,
          ),
          cores[k % 5],
          Tx.Folhas,
        ),
        3.3 + k * 0.04,
      ),
    );
  }
  l.push(caixa([1.35, 0, 2.55], [1.7, 0.66, 0.5], '#8a6a49', Tx.Madeira, [3.8, 3.9]));
  for (let k = 0; k < 4; k++)
    l.push(
      torre(
        [0.8 + k * 0.36, 0.66, 2.55],
        0.17 + sorte(k) * 0.12,
        0.07,
        0.1,
        k % 2 ? '#a0643f' : '#8c5136',
        Tx.Barro,
        [3.92, 3.95],
        9,
      ),
    );
  l.push(caixa([-1.9, 0, 2.6], [1.2, 0.38, 0.32], '#8a6a49', Tx.Madeira, [3.8, 3.9]));
  return juntar(l);
}

/** Um pedaço de muralha de 3 m, com a base em y = 0, ao longo de x. */
export const LANCE = 3;
export const ALTO_MURALHA = 4;
export function geoLance(): Geo {
  const l = [
    caixa([0, -2.4, 0], [LANCE * 1.03, ALTO_MURALHA + 2.4, 1.15], '#a0988a', Tx.Cantaria, [0, 1]),
    caixa([0, ALTO_MURALHA, 0], [LANCE * 1.03, 0.14, 1.45], '#8f8779', Tx.Cantaria, [1, 1.1]),
  ];
  for (const x of [-0.75, 0.75])
    l.push(caixa([x, ALTO_MURALHA + 0.14, 0.55], [0.85, 0.75, 0.32], '#a59d8e', Tx.Cantaria, [1.1, 1.3]));
  return juntar(l);
}
/** Torre da muralha, com ameias em volta. */
export function geoTorreao(): Geo {
  const l = [
    torre([0, -2.4, 0], ALTO_MURALHA + 4.2, 1.75, 1.6, '#9a9284', Tx.Cantaria, [0, 1], 12),
    torre([0, ALTO_MURALHA + 1.8, 0], 0.3, 1.85, 1.95, '#8f8779', Tx.Cantaria, [1, 1.1], 12),
  ];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    l.push(
      caixa(
        [Math.sin(a) * 1.72, ALTO_MURALHA + 2.1, Math.cos(a) * 1.72],
        [0.85, 0.75, 0.3],
        '#a59d8e',
        Tx.Cantaria,
        [1.1, 1.3],
        a,
      ),
    );
  }
  return juntar(l);
}
