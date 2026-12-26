/**
 * Lugares do vidro ao trem, na ordem em que são feitos (ver LUGARES em shared/lugares.ts): o número de
 * cada peça é a etapa em que ela entra. A frente fica para +z.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { base, CAL, MADEIRA, PALHA, PEDRA, PEDRA_CLARA, TELHA, TIJOLO } from './cidade-geo';
import { bola, juntar, tubo } from './formas';
import { Tx } from './materiais';
import { naFase, pedra, sorte, tora, type P3 } from './pecas';
import {
  caixa,
  coluna,
  duasAguas,
  fileira,
  parede,
  quatroAguas,
  sala,
  torre,
  trelica,
  viga,
  type Parede,
  type Quando,
} from './predios';

type Geo = THREE.BufferGeometry;
const FERRO = '#4d4b4a';
const ACO = '#7d848a';
const TIJOLO_ESCURO = '#8d5440';

/** Disco de pé (eixo z) ou deitado, para rodas, mostradores e tampas. */
function disco(
  [x, y, z]: P3,
  r: number,
  grosso: number,
  cor: string,
  q: number,
  tx = Tx.Liso,
  lados = 20,
): Geo {
  const g = new THREE.CylinderGeometry(r, r, grosso, lados).rotateX(Math.PI / 2).translate(x, y, z);
  return naFase(pintar(g, cor, tx), q);
}

/** Roda de dentes, com raios. O eixo é z e o centro, a origem. */
export function geoEngrenagem(r: number, dentes: number, cor = '#7a6a4a'): Geo {
  const l: Geo[] = [pintar(new THREE.TorusGeometry(r, r * 0.13, 5, 24), cor, Tx.Metal)];
  for (let k = 0; k < dentes; k++) {
    const g = new THREE.BoxGeometry(r * 0.16, r * 0.24, r * 0.2).translate(0, r * 1.18, 0);
    l.push(pintar(g.rotateZ((k / dentes) * Math.PI * 2), cor, Tx.Metal));
  }
  for (let k = 0; k < 3; k++)
    l.push(
      pintar(new THREE.BoxGeometry(r * 2, r * 0.13, r * 0.13).rotateZ((k * Math.PI) / 3), cor, Tx.Metal),
    );
  l.push(
    pintar(new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 0.4, 8).rotateX(Math.PI / 2), cor, Tx.Metal),
  );
  return juntar(l);
}

/** Junta as peças de algo que não passa por obra (a `fase` só serve para as construções). */
export function montar(l: Geo[]): Geo {
  const g = juntar(l.map((p) => (p.getAttribute('fase') ? p : naFase(p, 0))));
  g.deleteAttribute('fase');
  return g;
}

export function geoVidraria(): Geo {
  const l: Geo[] = [base(6.4, 5.2, 0.18, PEDRA, [0, 1])];
  // O forno redondo, de tijolo, com três bocas em brasa.
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [-1.2, 0.1, -0.5, 1.25],
            [-1.2, 1.3, -0.5, 1.2],
            [-1.2, 2.1, -0.5, 0.8],
            [-1.2, 2.7, -0.5, 0.42],
            [-1.2, 5.2, -0.5, 0.34],
          ],
          16,
        ),
        TIJOLO,
        Tx.Tijolo,
      ),
      (_x, y) => 1 + Math.min(0.95, y * 0.18),
    ),
  );
  for (const a of [0.1, 1.2, -1]) {
    const [x, z] = [-1.2 + Math.sin(a) * 1.2, -0.5 + Math.cos(a) * 1.2];
    l.push(naFase(pintar(bola([x, 0.98, z], [0.26, 0.22, 0.26], 8), '#ff8a35'), 3.9));
    l.push(caixa([x, 0.68, z], [0.6, 0.08, 0.4], '#8a7a6a', Tx.Cantaria, [1.9, 1.95], a));
  }
  // Galpão aberto na frente.
  for (const x of [-2.9, 0.4, 2.9]) l.push(naFase(tora([x, -0.6, 2.3], [x, 2.9, 2.3], 0.13, 0.11), 2.2));
  const p: Parede = { alto: 2.8, grosso: 0.22, cor: CAL, tx: Tx.Barro, quando: [2, 2.7] };
  l.push(
    parede(
      [2.95, -2.4],
      [-2.95, -2.4],
      0.18,
      p,
      fileira(5.9, 2, { largo: 0.8, de: 1, ate: 2, com: 'vidro' }),
    ),
  );
  l.push(
    parede([2.95, 2.3], [2.95, -2.4], 0.18, p, fileira(4.7, 2, { largo: 0.8, de: 1, ate: 2, com: 'vidro' })),
  );
  l.push(
    duasAguas({
      larg: 6.1,
      fundo: 5,
      y: 2.98,
      alto: 1.5,
      beiral: 0.3,
      cor: TELHA,
      tx: Tx.Telha,
      quando: [3, 4],
      oitao: [CAL, Tx.Barro],
    }),
  );
  // Bancada com garrafas e potes de vidro, e as canas de soprar.
  l.push(caixa([1.7, 0.18, 1.1], [1.7, 0.75, 0.6], MADEIRA, Tx.Madeira, [3.6, 3.7]));
  for (let k = 0; k < 7; k++) {
    const [x, h, c] = [
      1.02 + k * 0.22,
      0.2 + sorte(k) * 0.2,
      ['#7fb3a8', '#a9c7c9', '#5d8f6a', '#c9a66b'][k % 4],
    ];
    l.push(
      naFase(
        pintar(
          tubo(
            [
              [x, 0.93, 1.1, 0.07],
              [x, 0.93 + h * 0.6, 1.1, 0.075],
              [x, 0.93 + h * 0.75, 1.1, 0.025],
              [x, 0.93 + h, 1.1, 0.028],
            ],
            7,
          ),
          c,
        ),
        3.85,
      ),
    );
  }
  for (let k = 0; k < 3; k++)
    l.push(viga([2.4 + k * 0.14, 0.2, -2.1], [2.5 + k * 0.14, 1.9, -2.28], 0.018, FERRO, 3.8, Tx.Metal));
  return juntar(l);
}

export function geoPapelaria(): Geo {
  const l: Geo[] = [base(6.4, 5, 0.18, PEDRA, [0, 1])];
  const p: Parede = { alto: 2.6, grosso: 0.24, cor: CAL, tx: Tx.Barro, quando: [1, 2] };
  l.push(
    sala(
      [4.2, 4.4],
      0.18,
      p,
      {
        frente: [
          { em: 1, largo: 0.7, de: 0.95, ate: 1.9, com: 'folha' },
          { em: 2.7, largo: 1.1, de: 0, ate: 2.05, com: 'porta' },
        ],
        esq: fileira(3.9, 2, { largo: 0.7, de: 0.95, ate: 1.9, com: 'folha' }),
        dir: fileira(3.9, 2, { largo: 0.7, de: 0.95, ate: 1.9, com: 'folha' }),
        fundo: fileira(4.2, 2, { largo: 0.7, de: 0.95, ate: 1.9, com: 'folha' }),
      },
      [-1, 0],
    ),
  );
  l.push(
    duasAguas(
      {
        larg: 4.4,
        fundo: 4.6,
        y: 2.78,
        alto: 1.7,
        beiral: 0.35,
        cor: TELHA,
        tx: Tx.Telha,
        quando: [3, 4],
        oitao: [CAL, Tx.Barro],
      },
      [-1, 0],
    ),
  );
  // Tanque de papa de fibra, e o varal com as folhas secando.
  l.push(caixa([2.1, -0.2, 1.4], [1.5, 0.95, 1], MADEIRA, Tx.Madeira, [2.1, 2.3]));
  l.push(caixa([2.1, 0.66, 1.4], [1.32, 0.05, 0.82], '#d9d2ba', Tx.Liso, [2.4, 2.45]));
  for (const z of [0.2, -2.1])
    for (const x of [1.45, 3.05]) l.push(naFase(tora([x, -0.5, z], [x, 2.1, z], 0.06, 0.05, 6), 2.5));
  for (let f = 0; f < 3; f++) {
    const x = 1.55 + f * 0.7;
    l.push(viga([x, 2, 0.2], [x, 2, -2.1], 0.012, '#b79a5f', 2.7, Tx.Corda, 3));
    for (let k = 0; k < 6; k++) {
      const g = new THREE.PlaneGeometry(0.3, 0.42, 1, 3)
        .rotateY(Math.PI / 2)
        .rotateZ((sorte(f * 7 + k) - 0.5) * 0.3);
      l.push(naFase(pintar(g.translate(x, 1.78, 0 - k * 0.37), k % 2 ? '#ece5d1' : '#e0d7bd', Tx.Pano), 3.9));
    }
  }
  return juntar(l);
}

export function geoTipografia(): Geo {
  const l: Geo[] = [base(7, 5.6, 0.25, PEDRA, [0, 1])];
  const v = { largo: 1.15, de: 0.85, ate: 2.35, com: 'vidro' } as const;
  l.push(
    sala(
      [6.4, 5],
      0.25,
      { alto: 3.1, grosso: 0.28, cor: TIJOLO, tx: Tx.Tijolo, quando: [1, 2] },
      {
        frente: [
          { em: 1.2, ...v },
          { em: 3.2, largo: 1.4, de: 0, ate: 2.45, com: 'porta' },
          { em: 5.2, ...v },
        ],
        esq: fileira(4.4, 2, v),
        dir: fileira(4.4, 2, v),
        fundo: fileira(6.4, 3, v),
      },
    ),
  );
  l.push(caixa([0, 3.35, 0], [6.7, 0.16, 5.3], PEDRA_CLARA, Tx.Cantaria, [2.1, 2.2]));
  l.push(
    duasAguas({
      larg: 6.4,
      fundo: 5,
      y: 3.5,
      alto: 1.7,
      beiral: 0.32,
      cor: TELHA,
      tx: Tx.Telha,
      quando: [2.2, 3],
      oitao: [TIJOLO, Tx.Tijolo],
    }),
  );
  // Placa com uma letra grande e a prensa de prova na porta.
  l.push(caixa([0, 2.95, 2.62], [1.7, 0.62, 0.08], '#2d3b36', Tx.Madeira, [3.9, 3.95]));
  l.push(viga([-0.14, 3.06, 2.68], [0, 3.46, 2.68], 0.026, '#e6d59a', 3.96));
  l.push(viga([0.14, 3.06, 2.68], [0, 3.46, 2.68], 0.026, '#e6d59a', 3.96));
  l.push(viga([-0.08, 3.2, 2.68], [0.08, 3.2, 2.68], 0.02, '#e6d59a', 3.96));
  for (const s of [-1, 1])
    l.push(caixa([2.2 + s * 0.42, 0, 3.15], [0.14, 1.7, 0.2], MADEIRA, Tx.Madeira, [3.1, 3.4]));
  l.push(caixa([2.2, 1.6, 3.15], [1.05, 0.2, 0.26], MADEIRA, Tx.Madeira, [3.4, 3.5]));
  l.push(caixa([2.2, 0.62, 3.15], [0.72, 0.1, 0.62], FERRO, Tx.Metal, [3.5, 3.55]));
  l.push(viga([2.2, 0.74, 3.15], [2.2, 1.62, 3.15], 0.055, ACO, 3.6, Tx.Metal, 8));
  l.push(caixa([2.2, 0.72, 3.15], [0.6, 0.02, 0.5], '#ece5d1', Tx.Pano, [3.9, 3.95]));
  return juntar(l);
}

export function geoUniversidade(): Geo {
  const l: Geo[] = [base(13, 7.6, 0.5, PEDRA_CLARA, [0, 1], Tx.Cantaria)];
  const v = { largo: 0.95, de: 0.9, ate: 2.5, com: 'vidro' } as const;
  const p = (cor: string, quando: Quando): Parede => ({
    alto: 3.3,
    grosso: 0.32,
    cor,
    tx: Tx.Tijolo,
    quando,
  });
  for (const [y, q] of [
    [0.5, [1, 2]],
    [3.95, [2, 3]],
  ] as [number, Quando][]) {
    const porta = y < 1 ? [{ em: 6, largo: 1.8, de: 0, ate: 2.8, com: 'porta' as const }] : [{ em: 6, ...v }];
    l.push(
      sala([12, 6.4], y, p(TIJOLO, q), {
        frente: [...[1, 2.6, 4.1, 7.9, 9.4, 11].map((em) => ({ em, ...v })), ...porta],
        fundo: fileira(12, 6, v),
        esq: fileira(5.8, 3, v),
        dir: fileira(5.8, 3, v),
      }),
    );
    l.push(caixa([0, y + 3.3, 0], [12.3, 0.16, 6.7], PEDRA_CLARA, Tx.Cantaria, [q[1] - 0.05, q[1]]));
  }
  // Pórtico de colunas na entrada.
  for (const x of [-2.1, -0.95, 0.95, 2.1])
    l.push(coluna([x, 0.5, 4.2], 6.2, 0.26, PEDRA_CLARA, Tx.Cantaria, [2, 3]));
  for (let k = 0; k < 3; k++)
    l.push(caixa([0, -1, 4.6 + k * 0.35], [5.4, 1.5 - k * 0.16, 0.9], PEDRA_CLARA, Tx.Cantaria, [0.8, 1]));
  l.push(caixa([0, 6.7, 3.75], [5.4, 0.4, 1.7], PEDRA_CLARA, Tx.Cantaria, [3, 3.2]));
  const f = duasAguas({
    larg: 1.7,
    fundo: 5.3,
    y: 0,
    alto: 1.2,
    beiral: 0.1,
    cor: TELHA,
    tx: Tx.Telha,
    quando: [4, 4.4],
    oitao: [PEDRA_CLARA, Tx.Cantaria],
  });
  l.push(f.rotateY(Math.PI / 2).translate(0, 7.1, 3.75));
  l.push(
    quatroAguas(
      { larg: 12, fundo: 6.4, y: 7.4, alto: 1.9, beiral: 0.4, cor: TELHA, tx: Tx.Telha, quando: [4, 4.9] },
      [0, 0],
      0.35,
    ),
  );
  // Lanternim de vidro no alto.
  l.push(torre([0, 9, 0], 1, 0.75, 0.7, '#51626b', Tx.Vidraca, [4.9, 4.93], 8));
  l.push(naFase(pintar(bola([0, 10, 0], [0.85, 0.65, 0.85], 10), '#6f9482', Tx.Metal), 4.95));
  return juntar(l);
}

/** Meio da cúpula do observatório, que gira. */
export const CUPULA: P3 = [0, 4.9, 0];
export function geoObservatorio(): Geo {
  const l: Geo[] = [torre([0, -1.2, 0], 6, 2.5, 2.35, '#b5ab98', Tx.Cantaria, [0, 1], 20)];
  l.push(torre([0, 4.7, 0], 0.24, 2.6, 2.6, PEDRA_CLARA, Tx.Cantaria, [0.96, 0.99], 20));
  l.push(caixa([0, 0, 2.35], [1, 2.1, 0.35], '#6d4c33', Tx.Madeira, [0.9, 0.95]));
  l.push(caixa([0, 2.1, 2.36], [1.3, 0.2, 0.42], PEDRA_CLARA, Tx.Cantaria, [0.95, 0.97]));
  for (const a of [1.3, -1.3, Math.PI]) {
    const [x, z] = [Math.sin(a) * 2.38, Math.cos(a) * 2.38];
    l.push(caixa([x, 2.6, z], [0.6, 1.2, 0.2], '#51626b', Tx.Vidraca, [0.97, 0.98], a));
  }
  return juntar(l);
}
export function geoCupula(): Geo {
  const l: Geo[] = [];
  // Meia esfera de cobre envelhecido, com uma fenda por onde sai a luneta.
  const g = new THREE.SphereGeometry(2.35, 26, 9, 0.2, Math.PI * 2 - 0.4, 0, Math.PI / 2).rotateY(
    -Math.PI / 2,
  );
  l.push(naFase(pintar(g.toNonIndexed(), '#6f9482', Tx.Chapa), (_x, y) => 1.1 + y * 0.3));
  const cano: P3[] = [
    [0, 0.5, 0.2],
    [0, 1.9, 2.4],
    [0, 2.35, 3.1],
  ];
  l.push(
    viga(cano[0], cano[1], 0.2, '#b08a3e', 2.7, Tx.Metal, 10),
    viga(cano[1], cano[2], 0.26, '#8f6f33', 2.85, Tx.Metal, 10),
  );
  return juntar(l);
}

export const MOSTRADOR: P3 = [0, 8.35, 1.62];
export function geoTorreDoRelogio(): Geo {
  const l: Geo[] = [base(3.8, 3.8, 0.35, PEDRA, [0, 0.1], Tx.Cantaria)];
  const p: Parede = { alto: 6.4, grosso: 0.3, cor: '#b3a88f', tx: Tx.Cantaria, quando: [0.1, 0.75] };
  l.push(
    sala([3, 3], 0.35, p, {
      frente: [
        { em: 1.5, largo: 1, de: 0, ate: 2.1, com: 'porta' },
        { em: 1.5, largo: 0.45, de: 3.6, ate: 4.8, com: 'vidro' },
      ].slice(0, 1) as never,
      esq: [{ em: 1.2, largo: 0.5, de: 3.6, ate: 4.8, com: 'vidro' }],
      dir: [{ em: 1.2, largo: 0.5, de: 3.6, ate: 4.8, com: 'vidro' }],
    }),
  );
  l.push(caixa([0, 6.75, 0], [3.4, 0.22, 3.4], PEDRA_CLARA, Tx.Cantaria, [0.75, 0.8]));
  l.push(caixa([0, 6.97, 0], [3.1, 2.8, 3.1], '#bdb29a', Tx.Cantaria, [0.8, 1]));
  l.push(caixa([0, 9.77, 0], [3.5, 0.22, 3.5], PEDRA_CLARA, Tx.Cantaria, [2.8, 2.85]));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const m: Geo[] = [
      disco([0, 8.35, 1.57], 1.12, 0.1, '#8a6a35', 2.1, Tx.Metal, 28),
      disco([0, 8.35, 1.6], 0.98, 0.1, '#efe7d2', 2.2, Tx.Liso, 28),
    ];
    for (let h = 0; h < 12; h++) {
      const g = new THREE.BoxGeometry(h % 3 ? 0.04 : 0.08, 0.16, 0.02)
        .translate(0, 0.84, 0)
        .rotateZ((h * Math.PI) / 6);
      m.push(naFase(pintar(g.translate(0, 8.35, 1.66), '#2b2622'), 2.3));
    }
    l.push(juntar(m).rotateY(a));
    // Vãos do sino.
    l.push(caixa([s * 1.3, 10, c * 1.3], [0.3, 1.3, 0.3], PEDRA_CLARA, Tx.Cantaria, [2.85, 2.9], a));
    l.push(
      caixa(
        [s * 1.3 + c * 1.3, 10, c * 1.3 - s * 1.3],
        [0.34, 1.5, 0.34],
        PEDRA_CLARA,
        Tx.Cantaria,
        [2.85, 2.9],
      ),
    );
  }
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [0, 10.35, 0, 0.55],
            [0, 10.55, 0, 0.42],
            [0, 11, 0, 0.3],
            [0, 11.12, 0, 0.05],
          ],
          14,
        ),
        '#a97b36',
        Tx.Metal,
      ),
      2.95,
    ),
  );
  l.push(
    quatroAguas({
      larg: 3,
      fundo: 3,
      y: 11.45,
      alto: 3,
      beiral: 0.28,
      cor: '#5f7f70',
      tx: Tx.Chapa,
      quando: [3, 4],
    }),
  );
  l.push(viga([0, 14.3, 0], [0, 15.4, 0], 0.035, '#a97b36', 3.98, Tx.Metal));
  return juntar(l);
}
/** Ponteiro que aponta para cima; gira em volta do meio do mostrador. */
export const geoPonteiro = (longo: number, largo: number) => (): Geo =>
  naFase(pintar(new THREE.BoxGeometry(largo, longo, 0.03).translate(0, longo * 0.42, 0.08), '#2b2622'), 2.6);

export function geoMina(): Geo {
  const l: Geo[] = [];
  // O morrinho de terra e pedra que o túnel abre.
  const g = new THREE.SphereGeometry(1, 22, 12);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = 1 + Math.sin(x * 7 + z * 4) * 0.05 + Math.cos(z * 9 + y * 5) * 0.04;
    p.setXYZ(i, x * 4.4 * r, Math.max(-1, y * 3.5 * r), Math.min(1.3, z * 4 * r - 1.6));
  }
  g.computeVertexNormals();
  l.push(naFase(pintar(g.toNonIndexed(), '#7d6b4f', Tx.Terra), (_x, y) => Math.max(0, y) * 0.25));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI;
    const [x, y] = [Math.cos(a) * (2.2 + sorte(k) * 1.4), Math.sin(a) * (1.9 + sorte(k + 3) * 1.1)];
    l.push(naFase(pedra(x, y, 1.15, 0.35 + sorte(k + 7) * 0.3, k), 0.5 + sorte(k) * 0.4));
  }
  // A boca escura, escorada.
  l.push(caixa([0, -0.5, 1.28], [2, 2.75, 0.12], '#0d0a08', Tx.Liso, [0.9, 0.95]));
  for (let k = 0; k < 3; k++) {
    const z = 1.45 + k * 0.55;
    for (const s of [-1, 1])
      l.push(naFase(tora([s * 1.1, -0.6, z], [s * 0.98, 2.3, z], 0.15, 0.13), 1.1 + k * 0.2));
    l.push(naFase(tora([-1.35, 2.36, z], [1.35, 2.36, z], 0.16, 0.15), 1.3 + k * 0.2));
  }
  for (let k = 0; k < 6; k++)
    l.push(
      caixa(
        [-1 + k * 0.4, 2.5, 2],
        [0.36, 0.07, 1.5],
        k % 2 ? '#7b5a3c' : '#6b4d33',
        Tx.Madeira,
        [1.85, 1.95],
      ),
    );
  // Trilhos e o monte de carvão ao lado.
  for (const s of [-0.38, 0.38]) l.push(caixa([s, 0.08, 3], [0.06, 0.08, 3.4], FERRO, Tx.Metal, [2.4, 2.6]));
  for (let k = 0; k < 6; k++)
    l.push(caixa([0, -0.1, 1.6 + k * 0.56], [1.2, 0.18, 0.2], '#5a4433', Tx.Madeira, [2, 2.4]));
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4;
    const r = Math.sqrt(k / 26) * 0.95;
    l.push(
      naFase(
        pintar(
          bola([2.8 + Math.sin(a) * r, 0.12 + (1 - r) * 0.42, 3 + Math.cos(a) * r], [0.2, 0.17, 0.2], 5),
          k % 2 ? '#1c1b1f' : '#2a282c',
          Tx.Silex,
        ),
        2.8,
      ),
    );
  }
  return juntar(l);
}
/** Carrinho de mina, que entra e sai do túnel. */
export function geoVagonete(): Geo {
  const l: Geo[] = [
    caixa([0, 0.32, 0], [0.8, 0.5, 1.1], '#5d5a57', Tx.Chapa, [2.7, 2.8]),
    naFase(pintar(bola([0, 0.8, 0], [0.36, 0.16, 0.5], 7), '#1c1b1f', Tx.Silex), 2.9),
  ];
  for (const x of [-0.38, 0.38])
    for (const z of [-0.35, 0.35])
      l.push(
        naFase(
          pintar(
            new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12).rotateZ(Math.PI / 2).translate(x, 0.27, z),
            FERRO,
            Tx.Metal,
          ),
          2.75,
        ),
      );
  return juntar(l);
}

export function geoSiderurgica(): Geo {
  const l: Geo[] = [base(13.4, 9, 0.25, '#8b8578', [0, 1], Tx.Concreto)];
  // O alto-forno: um vaso de tijolo cintado de ferro, com a rampa que leva o minério até a boca.
  const vaso: [number, number, number, number][] = [
    [-3.8, 0.2, -0.6, 1.9],
    [-3.8, 1.6, -0.6, 1.8],
    [-3.8, 3.4, -0.6, 2.15],
    [-3.8, 7.6, -0.6, 1.45],
    [-3.8, 9.2, -0.6, 1.3],
  ];
  l.push(naFase(pintar(tubo(vaso, 18), TIJOLO_ESCURO, Tx.Tijolo), (_x, y) => 1 + Math.min(0.97, y * 0.1)));
  for (const [y, r] of [
    [1.5, 1.86],
    [3.4, 2.2],
    [5.2, 1.92],
    [7, 1.6],
    [9, 1.38],
  ])
    l.push(torre([-3.8, y, -0.6], 0.2, r, r, FERRO, Tx.Chapa, [1.95, 1.97], 18));
  for (const s of [-0.5, 0.5])
    l.push(viga([-3.8 + s, 9.3, -1.6], [-3.8 + s, 0.3, -7 + 2.8], 0.09, FERRO, 2.3, Tx.Metal));
  for (let k = 0; k < 9; k++)
    l.push(
      viga([-4.3, 0.9 + k, -4 + k * 0.27], [-3.3, 0.9 + k, -4 + k * 0.27], 0.05, FERRO, 2.35, Tx.Metal, 3),
    );
  l.push(caixa([-3.8, 0.2, 1.5], [0.9, 0.5, 1], '#3a302a', Tx.Tijolo, [1.9, 1.95]));
  l.push(caixa([-3.8, 0.42, 2.4], [0.34, 0.12, 3], '#ff7a2a', Tx.Liso, [3.95, 3.97]));
  // Chaminés dos fornos de ar.
  for (const [x, z] of [
    [-0.9, -3.2],
    [0.4, -3.2],
  ]) {
    l.push(torre([x, 0.2, z], 5.4, 0.62, 0.62, ACO, Tx.Chapa, [2.2, 2.6], 14));
    l.push(naFase(pintar(bola([x, 5.6, z], [0.62, 0.5, 0.62], 10), ACO, Tx.Chapa), 2.62));
  }
  l.push(torre([1.8, 0.2, -3.2], 11, 0.6, 0.42, TIJOLO_ESCURO, Tx.Tijolo, [1.2, 1.9]));
  // O galpão, de vigas e chapa.
  for (const x of [-0.6, 2.1, 4.4, 6.2])
    for (const z of [-1.7, 3.8]) l.push(viga([x, 0.2, z], [x, 4.6, z], 0.11, FERRO, 2.4, Tx.Metal));
  const p: Parede = { alto: 4.4, grosso: 0.14, cor: '#7f7467', tx: Tx.Chapa, quando: [3, 3.6] };
  l.push(parede([6.3, -1.75], [-0.7, -1.75], 0.25, p));
  l.push(
    parede(
      [6.25, 3.85],
      [6.25, -1.75],
      0.25,
      p,
      fileira(5.6, 2, { largo: 1.4, de: 2.2, ate: 3.4, com: 'vidro' }),
    ),
  );
  l.push(
    parede([2.3, 3.85], [6.3, 3.85], 0.25, p, fileira(4, 2, { largo: 1.2, de: 2.2, ate: 3.4, com: 'vidro' })),
  );
  l.push(
    duasAguas(
      {
        larg: 7.2,
        fundo: 5.8,
        y: 4.65,
        alto: 1.7,
        beiral: 0.25,
        cor: '#6d665e',
        tx: Tx.Chapa,
        quando: [3.4, 4],
        oitao: ['#7f7467', Tx.Chapa],
      },
      [2.8, 1.05],
    ),
  );
  // Vigas prontas, empilhadas.
  for (let k = 0; k < 6; k++)
    l.push(
      caixa(
        [0.6 + (k % 3) * 0.24, 0.25 + Math.floor(k / 3) * 0.2, 2.6],
        [0.18, 0.18, 2.2],
        '#99a1a7',
        Tx.Metal,
        [3.9, 3.95],
      ),
    );
  return juntar(l);
}

export function geoFabrica(): Geo {
  const l: Geo[] = [base(13.4, 9.6, 0.25, '#8b8578', [0, 1], Tx.Concreto)];
  const v = { largo: 1.35, de: 1, ate: 3, com: 'vidro' } as const;
  l.push(
    sala(
      [12.4, 8],
      0.25,
      { alto: 4.1, grosso: 0.32, cor: TIJOLO_ESCURO, tx: Tx.Tijolo, quando: [1, 2] },
      {
        frente: [
          { em: 1.6, ...v },
          { em: 3.8, ...v },
          { em: 6.2, largo: 2.2, de: 0, ate: 3, com: 'porta' },
          { em: 8.6, ...v },
          { em: 10.8, ...v },
        ],
        fundo: fileira(12.4, 5, v),
        esq: fileira(7.4, 3, v),
        dir: fileira(7.4, 3, v),
      },
    ),
  );
  for (const x of [-6.2, -3.1, 3.1, 6.2])
    l.push(caixa([x, 0.25, 4.02], [0.42, 4.4, 0.24], '#7a4735', Tx.Tijolo, [1.6, 1.98]));
  l.push(caixa([0, 4.35, 0], [12.7, 0.2, 8.3], PEDRA, Tx.Cantaria, [2, 2.1]));
  // Telhado em dentes de serra: a parte de pé é de vidro e recebe a luz.
  const N = 4;
  const w = 12.4 / N;
  for (let k = 0; k < N; k++) {
    const x0 = -6.2 + k * w;
    const cai = Math.atan2(1.9, w);
    const t = new THREE.BoxGeometry(Math.hypot(w, 1.9) + 0.1, 0.12, 8.3)
      .rotateZ(cai)
      .translate(x0 + w / 2, 5.55, 0);
    l.push(naFase(pintar(t, '#6d665e', Tx.Chapa), 2.3 + k * 0.15));
    l.push(
      caixa([x0 + w - 0.05, 4.6, 0], [0.08, 1.75, 7.9], '#51626b', Tx.Vidraca, [
        3.2 + k * 0.15,
        3.3 + k * 0.15,
      ]),
    );
    for (let j = 0; j < 7; j++)
      l.push(caixa([x0 + w, 4.55, -3.9 + j * 1.3], [0.12, 1.85, 0.08], FERRO, Tx.Metal, [2.9, 2.95]));
    for (const s of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      const z = s * 3.95;
      const pts = [x0, 4.55, z, x0 + w, 4.55, z, x0 + w, 6.45, z];
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          s > 0 ? pts : [...pts.slice(3, 6), ...pts.slice(0, 3), ...pts.slice(6)],
          3,
        ),
      );
      g.computeVertexNormals();
      l.push(naFase(pintar(g, TIJOLO_ESCURO, Tx.Tijolo), 2.25));
    }
  }
  // Casa da caldeira e a chaminé.
  l.push(
    sala(
      [3, 3],
      0.25,
      { alto: 2.8, grosso: 0.26, cor: TIJOLO, tx: Tx.Tijolo, quando: [4, 4.4] },
      { frente: [{ em: 1.5, largo: 1.2, de: 0, ate: 2.1, com: 'porta' }] },
      [-4.4, -5.4],
    ),
  );
  l.push(caixa([-4.4, 3.05, -5.4], [3.3, 0.18, 3.3], '#6d665e', Tx.Chapa, [4.4, 4.45]));
  l.push(torre([-2, -0.6, -5.4], 14, 0.95, 0.6, '#9c5f47', Tx.Tijolo, [4, 4.95]));
  l.push(torre([-2, 13, -5.4], 0.35, 0.74, 0.74, '#6e4030', Tx.Tijolo, [4.95, 4.98]));
  return juntar(l);
}

export function geoEstacao(): Geo {
  const l: Geo[] = [base(13.6, 6.6, 0.75, PEDRA, [0, 1], Tx.Cantaria)];
  const v = { largo: 1, de: 0.8, ate: 2.5, com: 'vidro' } as const;
  l.push(
    sala(
      [9.4, 3.8],
      0.75,
      { alto: 3.4, grosso: 0.28, cor: '#b87a55', tx: Tx.Tijolo, quando: [1, 2] },
      {
        frente: [
          { em: 1.1, ...v },
          { em: 2.8, largo: 1.2, de: 0, ate: 2.5, com: 'porta' },
          { em: 4.7, ...v },
          { em: 6.6, largo: 1.2, de: 0, ate: 2.5, com: 'porta' },
          { em: 8.3, ...v },
        ],
        fundo: fileira(9.4, 5, v),
        esq: fileira(3.2, 1, v),
        dir: fileira(3.2, 1, v),
      },
      [0, -1.1],
    ),
  );
  l.push(caixa([0, 4.15, -1.1], [9.8, 0.2, 4.2], PEDRA_CLARA, Tx.Cantaria, [2, 2.1]));
  l.push(
    quatroAguas(
      {
        larg: 9.4,
        fundo: 3.8,
        y: 4.35,
        alto: 1.8,
        beiral: 0.35,
        cor: '#59636b',
        tx: Tx.Telha,
        quando: [2.1, 2.5],
      },
      [0, -1.1],
      0.25,
    ),
  );
  // Cobertura da plataforma, em arcos de aço.
  for (let k = 0; k < 6; k++) {
    const x = -6 + k * 2.4;
    l.push(viga([x, 0.7, 2.7], [x, 3.9, 2.7], 0.08, '#3f5a50', 2.5, Tx.Metal, 8));
    l.push(viga([x, 3.9, 2.7], [x, 4.25, 0.9], 0.06, '#3f5a50', 2.7, Tx.Metal));
    for (const s of [-1, 1])
      l.push(viga([x, 3.1, 2.7], [x + s * 0.65, 3.85, 2.7], 0.035, '#3f5a50', 2.75, Tx.Metal));
  }
  const t = new THREE.BoxGeometry(13.2, 0.09, 2.9).rotateX(-0.12).translate(0, 4.12, 2);
  l.push(naFase(pintar(t, '#6d767c', Tx.Chapa), 2.9));
  // Relógio da estação e bancos.
  l.push(caixa([0, 4.9, 0.85], [1.7, 1.7, 0.34], '#b87a55', Tx.Tijolo, [2.5, 2.7]));
  l.push(disco([0, 5.75, 1.04], 0.62, 0.06, '#efe7d2', 3.7, Tx.Liso, 24));
  l.push(
    viga([0, 5.75, 1.09], [0, 6.2, 1.09], 0.025, '#2b2622', 3.8),
    viga([0, 5.75, 1.09], [0.28, 5.62, 1.09], 0.03, '#2b2622', 3.8),
  );
  for (const x of [-4.8, 4.8]) {
    l.push(caixa([x, 1.1, 1.3], [1.6, 0.08, 0.45], MADEIRA, Tx.Madeira, [3.85, 3.9]));
    l.push(caixa([x, 1.18, 1.1], [1.6, 0.5, 0.06], MADEIRA, Tx.Madeira, [3.85, 3.9]));
    for (const s of [-0.65, 0.65])
      l.push(caixa([x + s, 0.75, 1.3], [0.08, 0.36, 0.4], FERRO, Tx.Metal, [3.8, 3.85]));
  }
  return juntar(l);
}

export function geoHospital(): Geo {
  const l: Geo[] = [base(12.2, 7.4, 0.4, PEDRA, [0, 1], Tx.Cantaria)];
  const v = { largo: 0.95, de: 0.9, ate: 2.3, com: 'vidro' } as const;
  for (const [y, q] of [
    [0.4, [1, 2]],
    [3.6, [2, 3]],
  ] as [number, Quando][]) {
    l.push(
      sala(
        [11.2, 6.2],
        y,
        { alto: 3.05, grosso: 0.3, cor: '#dcd5c5', tx: Tx.Barro, quando: q, madeira: '#6f7f7a' },
        {
          frente: [
            ...[1, 2.6, 4.1, 7.1, 8.6, 10.2].map((em) => ({ em, ...v })),
            y < 1 ? { em: 5.6, largo: 1.6, de: 0, ate: 2.4, com: 'porta' as const } : { em: 5.6, ...v },
          ],
          fundo: fileira(11.2, 6, v),
          esq: fileira(5.6, 3, v),
          dir: fileira(5.6, 3, v),
        },
      ),
    );
    l.push(caixa([0, y + 3.05, 0], [11.5, 0.15, 6.5], '#b9b1a0', Tx.Cantaria, [q[1] - 0.05, q[1]]));
  }
  l.push(
    quatroAguas(
      {
        larg: 11.2,
        fundo: 6.2,
        y: 6.8,
        alto: 1.7,
        beiral: 0.35,
        cor: TELHA,
        tx: Tx.Telha,
        quando: [3.3, 3.9],
      },
      [0, 0],
      0.4,
    ),
  );
  // Uma folha verde na placa: aqui se cura.
  l.push(caixa([0, 6.5, 3.2], [1.9, 1.5, 0.16], '#efeadd', Tx.Liso, [3.9, 3.93]));
  l.push(naFase(pintar(bola([0, 7.3, 3.3], [0.26, 0.5, 0.05], 10), '#4d8a55'), 3.95));
  l.push(viga([0, 6.65, 3.34], [0, 7.7, 3.34], 0.022, '#356340', 3.96));
  l.push(caixa([0, 3.1, 3.7], [2.6, 0.14, 1.2], '#b9b1a0', Tx.Cantaria, [2.9, 2.95]));
  for (const x of [-1.1, 1.1]) l.push(coluna([x, 0.4, 4.1], 2.7, 0.13, '#dcd5c5', Tx.Cantaria, [2.8, 2.9]));
  return juntar(l);
}

export function geoCanhao(): Geo {
  const l: Geo[] = [];
  const cano = tubo(
    [
      [0, 0.86, -0.95, 0.06],
      [0, 0.87, -0.82, 0.19],
      [0, 0.92, -0.2, 0.175],
      [0, 0.99, 0.75, 0.13],
      [0, 1.01, 0.98, 0.165],
      [0, 1.02, 1.05, 0.15],
    ],
    12,
  );
  l.push(naFase(pintar(cano, '#7a6236', Tx.Metal), (_x, _y, z) => (z + 1) * 0.45));
  l.push(disco([0, 1.02, 1.055], 0.085, 0.01, '#0d0a08', 0.95));
  for (const s of [-1, 1]) {
    const roda = new THREE.TorusGeometry(0.5, 0.05, 6, 22)
      .rotateY(Math.PI / 2)
      .translate(s * 0.52, 0.55, 0.05);
    l.push(naFase(pintar(roda, '#5a4029', Tx.Madeira), 1.3));
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI) / 5;
      l.push(
        viga(
          [s * 0.52, 0.55 + Math.sin(a) * 0.48, 0.05 + Math.cos(a) * 0.48],
          [s * 0.52, 0.55 - Math.sin(a) * 0.48, 0.05 - Math.cos(a) * 0.48],
          0.028,
          MADEIRA,
          1.35,
        ),
      );
    }
    l.push(viga([s * 0.24, 0.74, 0.35], [s * 0.2, 0.12, -1.75], 0.075, MADEIRA, 1.1));
  }
  l.push(viga([-0.62, 0.55, 0.05], [0.62, 0.55, 0.05], 0.05, FERRO, 1.25, Tx.Metal, 8));
  // Balas em pirâmide.
  for (const [x, y, z] of [
    [0, 0, 0],
    [0.24, 0, 0],
    [0.12, 0, 0.21],
    [0.12, 0.19, 0.07],
  ])
    l.push(
      naFase(pintar(bola([1.05 + x, 0.12 + y, -0.6 + z], [0.12, 0.12, 0.12], 9), '#343234', Tx.Metal), 1.9),
    );
  return juntar(l);
}

export const CALADO_CARAVELA = 1.1;
export function geoCaravela(): Geo {
  const [meio, longo] = [2.3, 7];
  const largo = (t: number) => meio * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), 0.6);
  const borda = (t: number) => 2.5 + (t > 0 ? t ** 2 * 0.9 : t ** 2 * 1.5);
  const quilha = (t: number) => Math.abs(t) ** 4 * 1.4;
  const l: Geo[] = [];
  const casco = (folga: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 12, 30);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.PI * p.getX(i);
      const t = p.getY(i) * 2 * (1 - folga * 0.1);
      const y0 = quilha(t) + folga;
      p.setXYZ(
        i,
        Math.sin(a) * Math.max(0, largo(t) - folga),
        y0 + (1 - Math.cos(a) ** 0.6) * (borda(t) - y0),
        t * longo,
      );
    }
    g.computeVertexNormals();
    return g.toNonIndexed();
  };
  for (let k = 0; k < 9; k++) {
    const t = -0.8 + k * 0.2;
    const w = largo(t) - 0.08;
    for (const s of [-1, 1])
      l.push(
        viga([0, quilha(t) + 0.05, t * longo], [s * w, borda(t) * 0.6, t * longo], 0.09, MADEIRA, k * 0.1),
      );
    l.push(viga([-w, borda(t) - 0.75, t * longo], [w, borda(t) - 0.75, t * longo], 0.08, MADEIRA, k * 0.1));
  }
  l.push(naFase(pintar(casco(0), '#6f4c30', Tx.Madeira), (_x, y) => 1 + Math.min(0.95, y * 0.27)));
  l.push(naFase(pintar(casco(0.1), '#5a3f2a', Tx.Madeira), (_x, y) => 1 + Math.min(0.97, y * 0.27)));
  // Frisos e o convés.
  for (const [dy, cor] of [
    [0, '#8f6a42'],
    [-0.55, '#a5803f'],
  ] as [number, string][])
    for (const s of [-1, 1]) {
      const a: [number, number, number, number][] = [];
      for (let k = 0; k <= 22; k++) {
        const t = (k / 22) * 1.96 - 0.98;
        a.push([s * Math.max(0.02, largo(t) * (dy ? 1.005 : 1)), borda(t) + dy, t * longo, 0.075]);
      }
      l.push(naFase(pintar(tubo(a, 5), cor, Tx.Madeira), 1.97));
    }
  for (let k = 0; k < 9; k++)
    l.push(
      caixa(
        [-1.72 + k * 0.43, 1.75, 0],
        [0.41, 0.07, 10.4 - Math.abs(k - 4) * 0.9],
        k % 2 ? '#a07c52' : '#91704a',
        Tx.Madeira,
        [1.9, 1.95],
      ),
    );
  // Castelo da popa, com janelas.
  l.push(
    sala(
      [3.2, 2.7],
      1.8,
      { alto: 1.7, grosso: 0.14, cor: '#7a5636', tx: Tx.Madeira, quando: [1.9, 1.97] },
      {
        frente: [{ em: 1.6, largo: 0.8, de: 0, ate: 1.5, com: 'porta' }],
        fundo: fileira(3.2, 3, { largo: 0.5, de: 0.6, ate: 1.2, com: 'vidro' }),
      },
      [0, -4.8],
    ),
  );
  l.push(caixa([0, 3.5, -4.8], [3.5, 0.1, 3], '#91704a', Tx.Madeira, [1.97, 1.98]));
  // Três mastros com velas quadradas e o gurupés.
  const vela = (y: number, z: number, w: number, h: number, q: number) => {
    const g = new THREE.PlaneGeometry(w, h, 8, 6);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [u, v] = [(p.getX(i) / w) * 2, (p.getY(i) / h) * 2];
      p.setXYZ(
        i,
        p.getX(i) * (1 + (1 - v) * 0.05),
        y + p.getY(i),
        z + 0.18 + (1 - u * u) * (1 - v * v * 0.7) * w * 0.17,
      );
    }
    g.computeVertexNormals();
    l.push(naFase(pintar(g, '#e2d7b8', Tx.Pano), q));
    l.push(
      viga(
        [-w * 0.54, y + h / 2, z + 0.1],
        [w * 0.54, y + h / 2, z + 0.1],
        0.07,
        MADEIRA,
        q - 0.6 > 3 ? 3.9 : 3.9,
      ),
    );
  };
  for (const [z, alto, w] of [
    [3.4, 9.2, 3.8],
    [0, 11, 4.7],
    [-3.6, 8.6, 3],
  ]) {
    l.push(naFase(tora([0, 0.4, z], [0, 1.6 + alto, z], 0.17, 0.09), 3.2));
    const y0 = z < -3 ? 5.4 : 4.6;
    vela(y0 + 1.1, z, w, 2.6, 4.4);
    vela(y0 + 3.7, z, w * 0.78, 2, 4.7);
    for (const s of [-1, 1])
      for (const d of [-0.7, 0.7])
        l.push(
          viga(
            [0, alto * 0.9, z],
            [s * (largo(z / longo) - 0.05), borda(z / longo) - 0.05, z + d],
            0.018,
            '#b79a5f',
            3.95,
            Tx.Corda,
            3,
          ),
        );
  }
  l.push(naFase(tora([0, 2.9, 5.9], [0, 4.5, 9.3], 0.12, 0.06), 3.4));
  l.push(viga([0, 4.4, 9.1], [0, 10, 3.4], 0.02, '#b79a5f', 3.95, Tx.Corda, 3));
  l.push(caixa([0, 0.1, -6.95], [0.1, 2.6, 0.7], '#5a3f2a', Tx.Madeira, [1.95, 1.97]));
  return juntar(l);
}

/** Locomotiva a vapor: a frente é +z e o chão, o topo do trilho. */
export const CHAMINE_TREM: P3 = [0, 2.75, 2.1];
export function geoLocomotiva(): Geo {
  const l: Geo[] = [];
  const cx = (p: P3, t: P3, cor: string, tx = Tx.Chapa) => l.push(caixa(p, t, cor, tx, [0, 0.1]));
  cx([0, 0.62, 0], [1.7, 0.24, 6.2], '#2c2b2d');
  l.push(
    pintar(
      new THREE.CylinderGeometry(0.72, 0.72, 3.9, 16).rotateX(Math.PI / 2).translate(0, 1.6, 0.9),
      '#2f3b36',
      Tx.Chapa,
    ),
  );
  l.push(
    pintar(
      new THREE.CylinderGeometry(0.76, 0.76, 0.18, 16).rotateX(Math.PI / 2).translate(0, 1.6, 2.8),
      '#1f1e20',
      Tx.Metal,
    ),
  );
  for (const z of [-0.4, 0.8, 1.9])
    l.push(
      pintar(
        new THREE.CylinderGeometry(0.74, 0.74, 0.08, 16).rotateX(Math.PI / 2).translate(0, 1.6, z),
        '#a97b36',
        Tx.Metal,
      ),
    );
  l.push(torre([0, 2.2, 2.1], 0.75, 0.17, 0.27, '#1f1e20', Tx.Metal, [0, 0.1], 12));
  l.push(pintar(bola([0, 2.36, 0.4], [0.3, 0.34, 0.3], 9), '#a97b36', Tx.Metal));
  // Cabine e o carvão atrás dela.
  cx([0, 0.86, -1.7], [1.8, 0.95, 1.5], '#7c2f27');
  for (const x of [-0.83, 0.83]) for (const z of [-2.38, -1.02]) cx([x, 1.8, z], [0.1, 0.85, 0.1], '#7c2f27');
  cx([0, 2.65, -1.7], [2.05, 0.1, 1.9], '#1f1e20');
  cx([0, 0.86, -2.8], [1.7, 0.8, 0.7], '#2c2b2d');
  l.push(pintar(bola([0, 1.66, -2.8], [0.7, 0.2, 0.3], 7), '#1c1b1f', Tx.Silex));
  // Rodas grandes com a biela, e a grade da frente.
  for (const s of [-1, 1]) {
    for (const [z, r] of [
      [-1.5, 0.52],
      [-0.2, 0.52],
      [1.1, 0.52],
      [2.4, 0.3],
    ])
      l.push(
        pintar(
          new THREE.CylinderGeometry(r, r, 0.12, 18).rotateZ(Math.PI / 2).translate(s * 0.74, r, z),
          '#6b2a22',
          Tx.Metal,
        ),
      );
    l.push(viga([s * 0.84, 0.5, -1.5], [s * 0.84, 0.5, 1.2], 0.05, '#a7adb2', 0, Tx.Metal));
    cx([s * 0.78, 0.6, 2.1], [0.34, 0.4, 0.8], '#2c2b2d');
    for (let k = 0; k < 3; k++)
      l.push(
        viga(
          [s * (0.1 + k * 0.25), 0.7, 3.1],
          [s * (0.15 + k * 0.32), 0.12, 3.65],
          0.035,
          '#7c2f27',
          0,
          Tx.Metal,
        ),
      );
  }
  l.push(
    pintar(
      new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10).rotateX(Math.PI / 2).translate(0, 2.45, 2.85),
      '#f3dc9a',
    ),
  );
  return montar(l);
}
export function geoVagao(): Geo {
  const l: Geo[] = [];
  l.push(caixa([0, 0.55, 0], [1.8, 0.22, 6.2], '#2c2b2d', Tx.Chapa, [0, 0.1]));
  const v = { largo: 0.72, de: 0.75, ate: 1.45, com: 'vidro' } as const;
  l.push(
    sala(
      [1.95, 5.8],
      0.77,
      { alto: 1.75, grosso: 0.1, cor: '#6b2f28', tx: Tx.Madeira, quando: [0, 0.1], madeira: '#a97b36' },
      {
        esq: fileira(5.6, 5, v),
        dir: fileira(5.6, 5, v),
        frente: [{ em: 0.97, largo: 0.6, de: 0, ate: 1.5, com: 'porta' }],
        fundo: [{ em: 0.97, largo: 0.6, de: 0, ate: 1.5, com: 'porta' }],
      },
    ),
  );
  const teto = new THREE.CylinderGeometry(1.35, 1.35, 6.3, 12, 1, false, -0.85, 1.7)
    .rotateX(Math.PI / 2)
    .rotateZ(Math.PI);
  teto.computeBoundingBox();
  l.push(pintar(teto.translate(0, 2.86 - teto.boundingBox!.max.y, 0), '#3b3a3c', Tx.Chapa));
  for (const s of [-1, 1])
    for (const z of [-2.2, -1.4, 1.4, 2.2])
      l.push(
        pintar(
          new THREE.CylinderGeometry(0.33, 0.33, 0.1, 14).rotateZ(Math.PI / 2).translate(s * 0.74, 0.33, z),
          '#3a3638',
          Tx.Metal,
        ),
      );
  return montar(l);
}

/** Torre de treliça de poço ou antena, para quem precisar (reexporta com as cores daqui). */
export const torreDeFerro = (p: P3, alto: number, b: number, t: number, q: Quando, andares: number): Geo =>
  trelica(p, alto, b, t, 0.06, FERRO, q, andares);
export { FERRO, ACO, PALHA };
