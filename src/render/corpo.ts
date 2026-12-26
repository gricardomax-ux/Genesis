/**
 * O corpo das pessoas: geometria (dois níveis de detalhe) e o shader que dobra ombros, cotovelos,
 * quadris e joelhos, muda o corpo por sexo e idade e põe objetos na mão.
 */
import * as THREE from 'three';
import { bola, constante, corDe, juntar, moldar, recortar, tubo, type Anel } from './formas';
import { GLSL_MATERIAIS, PILHA, Tx, vestir } from './materiais';
import { M } from '../shared/materiais';
import { sorte } from './pecas';

// Eixos do esqueleto na pose de repouso (em pé, braços ao longo do corpo), em metros.
const OMBRO = 1.38;
const COTOVELO = 1.12;
const QUADRIL = 0.88;
const JOELHO = 0.47;
const PESCOCO = 1.46;
const MAO_X = 0.205;
const MAO_Y = 0.83;

// De que cor é a peça.
const PELE = 0;
const ROUPA = 1;
const CABELO = 2;
const FIXA = 3; // usa corObj
const POVO = 4; // cor do povo (enfeite do líder)

// Objetos na mão (1 a 9), detalhes que só algumas pessoas têm (10 a 19) e material carregado (20 a 49).
const VARA = 1;
const LANCA = 2;
const PEDRA = 3;
const GRAVETO = 4;
const TROUXA = 5;
const BEBE = 6;
const MACHADO = 7;
const MACHADO_COBRE = 8;
const LANCA_COBRE = 9;
const BARBA = 10;
const CABELO_LONGO = 11;
const COCAR = 12;
/** Carga: CARGA + material + 1. O cesto serve a tudo que é miúdo. */
const CARGA = 20;
const CESTO = 50;
/** O que se segura enquanto trabalha: vara, feixe ou punhado de barro. */
const PUNHADO = 51;
/** A vara comprida de quem empurra a jangada. */
const REMO = 54;
/** Remo curto, de quem vai na canoa. */
const PA = 55;
const FUSO = 56;
const POTE = 57;
const MACHADO_BRONZE = 60;
const LANCA_BRONZE = 61;

interface Tipo {
  cor: number;
  /** Lado do balanço: perna esquerda e braço direito +1, os outros -1. */
  balanco?: number;
  pivo?: number;
  so?: number;
  tinta?: string;
  /** De que é feita (sem isso, vale o da cor: pele lisa, roupa de couro, cabelo). */
  tx?: Tx;
}

function peca(g: THREE.BufferGeometry, t: Tipo): THREE.BufferGeometry {
  if (g.index) g = g.toNonIndexed();
  vestir(g, t.tx ?? (t.cor === ROUPA ? Tx.Couro : t.cor === CABELO ? Tx.Pelo : Tx.Liso));
  g.deleteAttribute('uv');
  constante(g, 'peca', [t.cor, t.balanco ?? 0, t.pivo ?? 0, t.so ?? 0]);
  return corDe(g, 'corObj', t.tinta ?? '#ffffff');
}

/** Ponto da mão direita com ombro `a` e cotovelo `c` dobrados (negativo = para a frente). */
function mao(a: number, c: number): [number, number, number] {
  const v = new THREE.Vector3(0, MAO_Y - COTOVELO, 0).applyAxisAngle(EIXO_X, c);
  v.y += COTOVELO - OMBRO;
  v.applyAxisAngle(EIXO_X, a);
  return [MAO_X, v.y + OMBRO, v.z];
}
const EIXO_X = new THREE.Vector3(1, 0, 0);

/** Objeto desenhado na pose final: desfaz ombro e cotovelo, que o shader refaz com o braço. */
function naMao(g: THREE.BufferGeometry, a: number, c: number, so: number, tinta: string, tx: Tx = Tx.Liso) {
  // O material é posto antes de girar: o veio fica no comprido da peça.
  g.translate(0, -OMBRO, 0).rotateX(-a);
  g.translate(0, OMBRO - COTOVELO, 0).rotateX(-c);
  g.translate(0, COTOVELO, 0);
  return peca(g, { cor: FIXA, balanco: 1, pivo: OMBRO, so, tinta, tx });
}

function objetos(lados: number): THREE.BufferGeometry[] {
  const l: THREE.BufferGeometry[] = [];
  {
    // Vara de pescar, com a linha caindo da ponta até o chão.
    const [a, c] = [-0.5, -0.8];
    const [x, y, z] = mao(a, c);
    l.push(
      naMao(
        tubo(
          [
            [x, y - 0.12, z - 0.35, 0.02],
            [x, y + 0.5, z + 1.2, 0.014],
            [x, y + 0.95, z + 2.4, 0.007],
          ],
          4,
        ),
        a,
        c,
        VARA,
        '#7b5b33',
      ),
      naMao(
        tubo(
          [
            [x, y + 0.95, z + 2.4, 0.005],
            [x, 0, z + 2.45, 0.005],
          ],
          3,
        ),
        a,
        c,
        VARA,
        '#ddd6c4',
      ),
    );
  }
  // Lança com ponta de pedra amarrada, ou de cobre.
  for (const [so, ponta, tx] of [
    [LANCA, '#6f6d6a', Tx.Silex],
    [LANCA_COBRE, '#c9713e', Tx.Metal],
    [LANCA_BRONZE, '#c99a4a', Tx.Metal],
  ] as const) {
    const [a, c] = [-0.15, -1.2];
    const [x, y, z] = mao(a, c);
    l.push(
      naMao(
        tubo(
          [
            [x, y - 0.1, z - 0.85, 0.016],
            [x, y + 0.12, z + 1.1, 0.018],
          ],
          5,
        ),
        a,
        c,
        so,
        '#80613a',
        Tx.Madeira,
      ),
      naMao(
        tubo(
          [
            [x, y + 0.115, z + 1.06, 0.026],
            [x, y + 0.13, z + 1.2, 0.045, 0.014],
            [x, y + 0.155, z + 1.42, 0.002],
          ],
          4,
        ),
        a,
        c,
        so,
        ponta,
        tx,
      ),
    );
  }
  l.push(
    peca(bola([MAO_X, MAO_Y - 0.06, 0.02], [0.06, 0.07, 0.05], 6), {
      cor: FIXA,
      balanco: 1,
      pivo: OMBRO,
      so: PEDRA,
      tinta: '#9d9a92',
      tx: Tx.Pedra,
    }),
  );
  {
    const [a, c] = [-0.9, -0.5];
    const [, y, z] = mao(a, c);
    l.push(
      naMao(
        tubo(
          [
            [0.1, y + 0.22, z + 0.02, 0.012],
            [0.1, y - 0.32, z + 0.05, 0.015],
          ],
          4,
        ),
        a,
        c,
        GRAVETO,
        '#9a7a4c',
        Tx.Madeira,
      ),
    );
  }
  {
    // Feixe nos braços.
    const [a, c] = [-0.5, -1.0];
    const [, y, z] = mao(a, c);
    for (const [dy, dz, r] of [
      [0.05, 0, 0.07],
      [0.12, 0.09, 0.06],
      [0.15, -0.05, 0.055],
    ])
      l.push(
        naMao(
          tubo(
            [
              [-0.42, y + dy, z + dz, r * 0.8],
              [0, y + dy + 0.02, z + dz, r],
              [0.42, y + dy, z + dz + 0.03, r * 0.8],
            ],
            lados > 6 ? 6 : 4,
          ),
          a,
          c,
          TROUXA,
          '#8a6a3a',
          Tx.Casca,
        ),
      );
  }
  {
    // Bebê enrolado numa pele.
    const [a, c] = [-0.45, -1.55];
    const [, y, z] = mao(a, c);
    l.push(
      naMao(
        tubo(
          [
            [-0.2, y + 0.03, z, 0.05],
            [-0.08, y + 0.03, z, 0.085],
            [0.1, y + 0.05, z, 0.08],
            [0.18, y + 0.06, z, 0.05],
          ],
          6,
        ),
        a,
        c,
        BEBE,
        '#b9a27c',
        Tx.Pelo,
      ),
      naMao(bola([0.24, y + 0.07, z], [0.062, 0.062, 0.062], 6), a, c, BEBE, '#c08a63'),
    );
  }
  l.push(...cargas(lados > 6));
  return l;
}

/** Machado e tudo que se carrega: cada material do seu jeito, no ombro, nos braços ou no cesto. */
function cargas(perto: boolean): THREE.BufferGeometry[] {
  const l: THREE.BufferGeometry[] = [];
  const L = perto ? 7 : 4;
  {
    // Machado de pedra polida, amarrada no cabo.
    const [a, c] = [-0.95, -0.45];
    const [x, y, z] = mao(a, c);
    const m = (g: THREE.BufferGeometry, cor: string, tx: Tx) => l.push(naMao(g, a, c, MACHADO, cor, tx));
    m(
      tubo(
        [
          [x - 0.02, y - 0.1, z - 0.12, 0.018],
          [x - 0.1, y + 0.18, z + 0.5, 0.021],
        ],
        5,
      ),
      '#a07a4a',
      Tx.Madeira,
    );
    m(
      tubo(
        [
          [x - 0.1, y + 0.25, z + 0.4, 0.03, 0.03],
          [x - 0.095, y + 0.13, z + 0.47, 0.05, 0.035],
          [x - 0.09, y + 0.03, z + 0.52, 0.065, 0.008],
        ],
        6,
      ),
      '#7d7f80',
      Tx.Pedra,
    );
    m(bola([x - 0.095, y + 0.155, z + 0.445], [0.036, 0.045, 0.045], 6), '#b99c62', Tx.Corda);
    // O mesmo machado com lâmina de cobre ou de bronze: fina, larga no fio.
    for (const [so, metal] of [
      [MACHADO_COBRE, '#c9713e'],
      [MACHADO_BRONZE, '#c99a4a'],
    ] as const) {
      const mc = (g: THREE.BufferGeometry, cor: string, tx: Tx) => l.push(naMao(g, a, c, so, cor, tx));
      mc(
        tubo(
          [
            [x - 0.02, y - 0.1, z - 0.12, 0.018],
            [x - 0.1, y + 0.2, z + 0.5, 0.021],
          ],
          5,
        ),
        '#a07a4a',
        Tx.Madeira,
      );
      mc(
        tubo(
          [
            [x - 0.1, y + 0.24, z + 0.4, 0.014, 0.026],
            [x - 0.095, y + 0.13, z + 0.47, 0.014, 0.04],
            [x - 0.09, y + 0.0, z + 0.53, 0.004, 0.085],
          ],
          6,
        ),
        metal,
        Tx.Metal,
      );
      mc(bola([x - 0.095, y + 0.165, z + 0.445], [0.034, 0.04, 0.042], 6), '#6b4a2c', Tx.Couro);
    }
  }
  {
    // Vara da jangada, quase em pé, com a ponta dentro da água.
    const [a, c] = [-1.2, -0.7];
    const [x, y, z] = mao(a, c);
    l.push(
      naMao(
        tubo(
          [
            [x - 0.08, y + 0.95, z - 0.12, 0.02],
            [x - 0.02, y - 0.2, z + 0.04, 0.024],
            [x + 0.06, y - 1.75, z + 0.3, 0.02],
          ],
          5,
        ),
        a,
        c,
        REMO,
        '#96704a',
        Tx.Madeira,
      ),
    );
  }
  {
    // Remo da canoa: cabo curto e a pá dentro da água.
    const [a, c] = [-0.95, -0.75];
    const [x, y, z] = mao(a, c);
    const r = (g: THREE.BufferGeometry) => l.push(naMao(g, a, c, PA, '#a88256', Tx.Madeira));
    r(
      tubo(
        [
          [x - 0.2, y + 0.5, z - 0.05, 0.018],
          [x + 0.02, y - 0.05, z + 0.02, 0.02],
          [x + 0.2, y - 0.5, z + 0.08, 0.018],
        ],
        5,
      ),
    );
    r(
      tubo(
        [
          [x + 0.19, y - 0.45, z + 0.08, 0.02, 0.014],
          [x + 0.24, y - 0.62, z + 0.1, 0.085, 0.014],
          [x + 0.29, y - 0.8, z + 0.12, 0.05, 0.01],
        ],
        6,
      ),
    );
  }
  {
    // Fuso pendurado no fio que sai da mão de cima.
    const [a, c] = [-1.75, -0.9];
    const [x, y, z] = mao(a, c);
    const f = (g: THREE.BufferGeometry, cor: string, tx: Tx) => l.push(naMao(g, a, c, FUSO, cor, tx));
    f(
      tubo(
        [
          [x, y, z, 0.005],
          [x, y - 0.55, z + 0.02, 0.005],
        ],
        3,
      ),
      '#e0d3b2',
      Tx.Liso,
    );
    f(
      tubo(
        [
          [x, y - 0.5, z + 0.02, 0.009],
          [x, y - 0.82, z + 0.02, 0.009],
        ],
        4,
      ),
      '#8a6844',
      Tx.Madeira,
    );
    f(bola([x, y - 0.66, z + 0.02], [0.034, 0.075, 0.034], 7), '#e0d3b2', Tx.Corda);
    f(bola([x, y - 0.77, z + 0.02], [0.05, 0.014, 0.05], 8), '#9a5f3e', Tx.Barro);
  }
  {
    // Pote de água, seguro pelas duas mãos.
    const [a, c] = [-0.5, -1.0];
    const [, y, z] = mao(a, c);
    const v = (g: THREE.BufferGeometry, cor: string, tx: Tx) => l.push(naMao(g, a, c, POTE, cor, tx));
    v(
      tubo(
        [
          [0, y - 0.14, z + 0.08, 0.07],
          [0, y - 0.03, z + 0.08, 0.15],
          [0, y + 0.08, z + 0.08, 0.145],
          [0, y + 0.16, z + 0.08, 0.075],
          [0, y + 0.2, z + 0.08, 0.095],
        ],
        perto ? 12 : 7,
      ),
      '#a8623e',
      Tx.Barro,
    );
    v(bola([0, y + 0.2, z + 0.08], [0.078, 0.008, 0.078], 8), '#37505a', Tx.Liso);
  }
  {
    // Panos dobrados sobre os braços.
    const [a, c] = [-0.5, -1.0];
    const [, y, z] = mao(a, c);
    for (let k = 0; k < 2; k++)
      l.push(
        naMao(
          bola([0, y + 0.03 + k * 0.05, z + 0.05], [0.27, 0.035, 0.17], 9),
          a,
          c,
          CARGA + M.Tecido + 1,
          k ? '#b98a4e' : '#dccfae',
          Tx.Pano,
        ),
      );
    // Tijolos empilhados contra o peito.
    for (let k = 0; k < 6; k++)
      l.push(
        naMao(
          new THREE.BoxGeometry(0.25, 0.08, 0.12)
            .toNonIndexed()
            .translate(((k % 2) - 0.5) * 0.265, y - 0.02 + Math.floor(k / 2) * 0.083, z + 0.07),
          a,
          c,
          CARGA + M.Tijolo + 1,
          ['#a65738', '#b4643f', '#964b30'][k % 3],
          Tx.Barro,
        ),
      );
  }
  /** Peça presa ao tronco da pessoa (ombro), sem seguir o braço. */
  const ombro = (g: THREE.BufferGeometry, material: M, tinta: string, tx: Tx) =>
    l.push(peca(g, { cor: FIXA, so: CARGA + material + 1, tinta, tx }));
  // Tronco no ombro, com os topos claros.
  const [tx, ty] = [0.2, 1.54];
  ombro(
    tubo(
      [
        [tx, ty + 0.05, -0.95, 0.105],
        [tx, ty, 0.1, 0.11],
        [tx, ty - 0.04, 1.05, 0.1],
      ],
      perto ? 9 : 6,
      0,
      true,
    ),
    M.Tronco,
    '#7d5b3e',
    Tx.Casca,
  );
  for (const [z, y, giro] of [
    [-0.95, ty + 0.05, Math.PI],
    [1.05, ty - 0.04, 0],
  ])
    ombro(new THREE.CircleGeometry(0.103, 9).rotateY(giro).translate(tx, y, z), M.Tronco, '#cfa56c', Tx.Topo);
  // Rolo de cipó atravessado no peito.
  ombro(
    new THREE.TorusGeometry(0.27, 0.035, 5, 16)
      .scale(0.85, 1.2, 1)
      .rotateY(Math.PI / 2)
      .scale(1, 1, 0.75)
      .rotateZ(0.75)
      .translate(0.02, 1.2, 0),
    M.Fibra,
    '#a58a52',
    Tx.Corda,
  );
  // Pele enrolada no ombro.
  ombro(
    tubo(
      [
        [0.2, 1.52, -0.42, 0.09, 0.08],
        [0.2, 1.53, 0, 0.1, 0.085],
        [0.2, 1.5, 0.42, 0.09, 0.08],
      ],
      L + 1,
      0.1,
    ),
    M.Pele,
    '#7f5a38',
    Tx.Pelo,
  );
  // Nos braços: feixe de galhos, casca, folhas e palha.
  const [a, c] = [-0.5, -1.0];
  const [, y, z] = mao(a, c);
  const nosBracos = (g: THREE.BufferGeometry, so: number, cor: string, tx: Tx) =>
    l.push(naMao(g, a, c, so, cor, tx));
  for (let k = 0; k < (perto ? 9 : 5); k++) {
    const [dy, dz] = [0.03 + Math.floor(k / 3) * 0.06, ((k % 3) - 1) * 0.07];
    const t = 0.55 + sorte(k) * 0.2;
    nosBracos(
      tubo(
        [
          [-t, y + dy + (sorte(k + 9) - 0.5) * 0.08, z + dz, 0.02],
          [0, y + dy + 0.02, z + dz, 0.027],
          [t, y + dy + (sorte(k + 5) - 0.5) * 0.08, z + dz + 0.03, 0.017],
        ],
        4,
      ),
      CARGA + M.Galho + 1,
      k % 2 ? '#80603f' : '#6a4d33',
      Tx.Casca,
    );
  }
  for (let k = 0; k < 4; k++)
    nosBracos(
      new THREE.CylinderGeometry(0.17, 0.17, 0.75, 6, 1, true, -0.9, 1.8)
        .rotateZ(Math.PI / 2)
        .rotateX(-Math.PI / 2 - 0.2)
        .translate((sorte(k) - 0.5) * 0.12, y - 0.08 + k * 0.035, z),
      CARGA + M.Casca + 1,
      k % 2 ? '#80583a' : '#96704c',
      Tx.Casca,
    );
  const feixe = (so: number, cor: string, tx: Tx, solto: number) => {
    nosBracos(
      tubo(
        [
          [-0.5, y + 0.1, z + 0.02, 0.15 + solto, 0.13 + solto],
          [-0.02, y + 0.09, z, 0.1, 0.095],
          [0.5, y + 0.1, z + 0.02, 0.16 + solto, 0.14 + solto],
        ],
        L + 1,
        0.14,
      ),
      so,
      cor,
      tx,
    );
    nosBracos(
      tubo(
        [
          [-0.05, y + 0.09, z, 0.113, 0.108],
          [0.02, y + 0.09, z, 0.113, 0.108],
        ],
        L + 1,
        0,
        true,
      ),
      so,
      '#a58a52',
      Tx.Corda,
    );
  };
  feixe(CARGA + M.Folha + 1, '#4f8a35', Tx.Folhas, 0.03);
  feixe(CARGA + M.Palha + 1, '#d3b06e', Tx.Palha, 0);
  // Cesto de varas com o que é miúdo ou pesado.
  nosBracos(
    tubo(
      [
        [0, y - 0.1, z + 0.08, 0.13],
        [0, y + 0.04, z + 0.08, 0.19],
        [0, y + 0.14, z + 0.08, 0.2],
      ],
      perto ? 12 : 7,
    ),
    CESTO,
    '#a57e4f',
    Tx.Tranca,
  );
  const noCesto: [M, string, Tx, number][] = [
    [M.Pedra, '#97917f', Tx.Pedra, 0.085],
    [M.Silex, '#47464e', Tx.Silex, 0.07],
    [M.Barro, '#84573a', Tx.Barro, 0.1],
    [M.Osso, '#e6dbc0', Tx.Osso, 0.05],
    [M.Ocre, '#b04a22', Tx.Terra, 0.075],
    [M.Resina, '#c9771c', Tx.Resina, 0.065],
    [M.Malaquita, '#2a8059', Tx.Malaquita, 0.08],
    [M.Carvao, '#1d1b1c', Tx.Carvao, 0.07],
    [M.Cobre, '#c4703f', Tx.Metal, 0.05],
    [M.Fio, '#dccfae', Tx.Corda, 0.07],
    [M.Estanho, '#3a2e2a', Tx.Silex, 0.075],
    [M.Bronze, '#c99a4a', Tx.Metal, 0.05],
    [M.Ferro, '#57575b', Tx.Metal, 0.05],
    [M.Areia, '#cdb98a', Tx.Areia, 0.09],
    [M.Vidro, '#a9c7c9', Tx.Liso, 0.075],
    [M.Papel, '#e4dcc6', Tx.Pano, 0.08],
    [M.Hulha, '#1c1b1f', Tx.Silex, 0.08],
    [M.Aco, '#8d959c', Tx.Metal, 0.055],
    [M.Polvora, '#6d4c33', Tx.Madeira, 0.09],
    [M.Peca, '#7d8389', Tx.Metal, 0.07],
    [M.Cimento, '#cbc8be', Tx.Pano, 0.11],
    [M.Petroleo, '#2f4a5c', Tx.Chapa, 0.1],
    [M.Plastico, '#c2542f', Tx.Liso, 0.08],
    [M.Eletronica, '#2f6b48', Tx.Liso, 0.07],
  ];
  for (const [m, cor, tx, r] of noCesto)
    for (let k = 0; k < (perto ? 6 : 3); k++) {
      const g = k * 2.4;
      const d = k ? 0.1 : 0;
      nosBracos(
        bola(
          [Math.sin(g) * d, y + 0.15 + (k ? 0 : 0.05), z + 0.08 + Math.cos(g) * d],
          m === M.Osso ? [0.03, 0.03, 0.15] : [r, r * 0.8, r],
          6,
        ),
        // Os últimos não cabem na faixa de números dos outros.
        (m >= M.Cimento ? 70 : CARGA) + m + 1,
        cor,
        tx,
      );
    }
  // Na mão, enquanto trabalha.
  const punho = (g: THREE.BufferGeometry, n: number, tinta: string, tx: Tx) =>
    l.push(peca(g, { cor: FIXA, balanco: 1, pivo: OMBRO, so: PUNHADO + n, tinta, tx }));
  punho(
    tubo(
      [
        [MAO_X - 0.4, MAO_Y - 0.03, 0.03, 0.012],
        [MAO_X + 0.35, MAO_Y - 0.05, 0.03, 0.017],
      ],
      4,
    ),
    0,
    '#80603f',
    Tx.Casca,
  );
  punho(
    tubo(
      [
        [MAO_X, MAO_Y + 0.12, 0.03, 0.04],
        [MAO_X, MAO_Y - 0.02, 0.03, 0.035],
        [MAO_X, MAO_Y - 0.36, 0.05, 0.1, 0.06],
      ],
      L,
      0.1,
    ),
    1,
    '#d0ad6c',
    Tx.Palha,
  );
  punho(bola([MAO_X, MAO_Y - 0.05, 0.03], [0.07, 0.055, 0.06], 6), 2, '#84573a', Tx.Barro);
  return l;
}

/** Pessoa de cerca de 1,7 m. `perto` = corpo detalhado, com rosto; senão, versão leve. */
export function geometriaPessoa(perto: boolean): THREE.BufferGeometry {
  const L = perto ? 9 : 5;
  /** De longe usa um anel sim, um não. */
  const an = (l: Anel[]) => (perto ? l : l.filter((_, i) => i % 2 === 0 || i === l.length - 1));
  const p: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.092;
    p.push(
      peca(
        tubo(
          an([
            [x, 0.93, 0, 0.09, 0.1],
            [x, 0.76, 0.005, 0.082, 0.09],
            [x, 0.6, 0.008, 0.066, 0.072],
            [x, 0.48, 0.012, 0.052, 0.057],
            [x, 0.38, -0.012, 0.053, 0.062],
            [x, 0.24, -0.006, 0.04, 0.045],
            [x, 0.11, 0, 0.031, 0.034],
            [x, 0.03, 0, 0.036, 0.04],
          ]),
          L,
        ),
        { cor: PELE, balanco: -s, pivo: QUADRIL },
      ),
      peca(
        tubo(
          [
            [x, 0.035, -0.055, 0.03, 0.03],
            [x, 0.04, 0.04, 0.04, 0.036],
            [x * 1.08, 0.025, 0.14, 0.044, 0.022],
            [x * 1.08, 0.018, 0.18, 0.026, 0.012],
          ],
          perto ? 6 : 4,
        ),
        { cor: PELE, balanco: -s, pivo: QUADRIL },
      ),
      peca(
        tubo(
          an([
            [s * 0.165, 1.415, 0, 0.045, 0.05],
            [s * 0.2, 1.37, 0, 0.055, 0.058],
            [s * 0.207, 1.26, 0, 0.046, 0.05],
            [s * 0.206, 1.12, 0, 0.034, 0.038],
            [s * 0.206, 1.04, 0, 0.038, 0.04],
            [s * 0.205, 0.9, 0, 0.024, 0.029],
            [s * 0.204, 0.85, 0.004, 0.02, 0.038],
            [s * 0.2, 0.76, 0.012, 0.012, 0.024],
          ]),
          perto ? 7 : 4,
        ),
        { cor: PELE, balanco: s, pivo: OMBRO },
      ),
    );
    if (perto)
      p.push(
        // Polegar.
        peca(
          tubo(
            [
              [s * 0.195, 0.86, 0.03, 0.012],
              [s * 0.185, 0.805, 0.052, 0.009],
            ],
            4,
          ),
          { cor: PELE, balanco: s, pivo: OMBRO },
        ),
      );
  }
  // Tronco e pescoço.
  p.push(
    peca(
      tubo(
        an([
          [0, 0.9, 0, 0.135, 0.1],
          [0, 1.02, 0.004, 0.122, 0.092],
          [0, 1.16, 0.008, 0.145, 0.1],
          [0, 1.29, 0.006, 0.168, 0.107],
          [0, 1.38, -0.004, 0.158, 0.09],
          [0, 1.43, -0.008, 0.082, 0.066],
          [0, 1.47, -0.004, 0.05, 0.054],
          [0, 1.53, 0.004, 0.048, 0.052],
        ]),
        L + 1,
      ),
      { cor: PELE },
    ),
    // Túnica de pele, com as mangas curtas do próprio corte.
    peca(
      tubo(
        an([
          [0, 1.425, -0.006, 0.125, 0.084],
          [0, 1.385, -0.004, 0.188, 0.106],
          [0, 1.29, 0.006, 0.186, 0.122],
          [0, 1.15, 0.008, 0.162, 0.115],
          [0, 0.99, 0.004, 0.15, 0.112],
        ]),
        L + 3,
        0,
        true,
      ),
      { cor: ROUPA },
    ),
    // Cinto de couro.
    peca(
      tubo(
        [
          [0, 1.015, 0.004, 0.156, 0.118],
          [0, 0.975, 0.004, 0.158, 0.12],
        ],
        L + 3,
        0,
        true,
      ),
      { cor: FIXA, tinta: '#4a311d', tx: Tx.Couro },
    ),
  );
  {
    // Saia: acompanha as pernas (o lado de cada vértice diz qual perna).
    const saia = tubo(
      an([
        [0, 1.0, 0.004, 0.15, 0.112],
        [0, 0.9, 0.002, 0.172, 0.132],
        [0, 0.76, 0, 0.185, 0.148],
        [0, 0.6, 0, 0.198, 0.165],
      ]),
      L + 3,
      0.12,
      true,
    );
    peca(saia, { cor: ROUPA, pivo: QUADRIL });
    const pos = saia.getAttribute('position');
    const pc = saia.getAttribute('peca') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pc.setY(i, Math.max(-1, Math.min(1, -pos.getX(i) / 0.12)));
    p.push(saia);
  }
  // Cabeça: crânio, queixo mais fino, nariz, olhos, sobrancelhas, boca e orelhas.
  const cab = (g: THREE.BufferGeometry, cor: number, so = 0, tinta?: string) =>
    p.push(peca(g, { cor, pivo: PESCOCO, so, tinta }));
  const cranio = (r: number, lados: number) => {
    const g = bola([0, 0, 0], [0.078 + r, 0.116 + r, 0.097 + r], lados);
    moldar(g, (v) => {
      if (v.y < 0) {
        const q = Math.min(1, -v.y / 0.116);
        v.x *= 1 - q * 0.28;
        v.z = v.z * (1 - q * 0.22) + q * 0.022;
      } else v.z -= v.y * 0.12;
    });
    g.translate(0, 1.592, 0.012);
    return g;
  };
  cab(cranio(0, perto ? 14 : 7), PELE);
  if (perto) {
    cab(
      tubo(
        [
          [0, 1.622, 0.1, 0.009, 0.01],
          [0, 1.592, 0.116, 0.014, 0.014],
          [0, 1.572, 0.112, 0.019, 0.012],
          [0, 1.564, 0.1, 0.01, 0.006],
        ],
        5,
      ),
      PELE,
    );
    cab(bola([0, 1.536, 0.094], [0.024, 0.0065, 0.012], 6), FIXA, 0, '#7d3f33');
    for (const s of [-1, 1]) {
      cab(bola([s * 0.03, 1.612, 0.09], [0.0135, 0.0085, 0.012], 7), FIXA, 0, '#e9e2d4');
      cab(bola([s * 0.03, 1.612, 0.0985], [0.0062, 0.0072, 0.005], 6), FIXA, 0, '#23150d');
      cab(
        tubo(
          [
            [s * 0.013, 1.631, 0.101, 0.005, 0.006],
            [s * 0.032, 1.636, 0.099, 0.006, 0.007],
            [s * 0.051, 1.629, 0.084, 0.004, 0.005],
          ],
          4,
        ),
        CABELO,
      );
      cab(bola([s * 0.08, 1.6, 0.0], [0.012, 0.026, 0.017], 6), PELE);
    }
  }
  // Cabelo curto (todos), cabelo longo, barba e o enfeite de penas do líder.
  const rosto = (x: number, y: number, z: number) => y < 1.655 - Math.abs(x) * 0.5 && z > 0.02;
  cab(
    recortar(
      moldar(cranio(0.016, perto ? 14 : 8), (v) => {
        const q = Math.sin(v.x * 190) * Math.sin(v.y * 160 + v.z * 140);
        v.y += q * 0.006;
        v.x *= 1 + q * 0.03;
      }),
      (x, y, z) => !rosto(x, y, z) && y > 1.53,
    ),
    CABELO,
  );
  const longo = tubo(
    an([
      [0, 1.66, -0.035, 0.09, 0.055],
      [0, 1.58, -0.055, 0.1, 0.052],
      [0, 1.46, -0.09, 0.1, 0.04],
      [0, 1.36, -0.12, 0.105, 0.032],
      [0, 1.24, -0.128, 0.09, 0.022],
    ]),
    perto ? 9 : 5,
    0.07,
  );
  cab(longo, CABELO, CABELO_LONGO);
  cab(
    recortar(
      moldar(cranio(0.013, perto ? 12 : 7), (v) => {
        if (v.y < 1.55) {
          v.y -= (1.55 - v.y) * 0.55;
          v.z += (1.55 - v.y) * 0.12;
        }
      }),
      (_x, y, z) => y < 1.56 && z > 0.0,
    ),
    CABELO,
    BARBA,
  );
  cab(
    tubo(
      [
        [0, 1.675, 0.0, 0.098, 0.114],
        [0, 1.65, 0.002, 0.1, 0.117],
      ],
      perto ? 12 : 6,
      0,
      true,
    ),
    POVO,
    COCAR,
  );
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.42;
    const [x, z] = [Math.sin(a) * 0.1, -Math.cos(a) * 0.1];
    cab(
      tubo(
        [
          [x, 1.66, z, 0.008, 0.006],
          [x * 1.35, 1.8, z * 1.2, 0.024, 0.006],
          [x * 1.7, 1.93 - Math.abs(k) * 0.03, z * 1.35, 0.003, 0.003],
        ],
        4,
      ),
      POVO,
      COCAR,
    );
  }
  return juntar([...p, ...objetos(L)]);
}

/** Material único dos dois níveis de detalhe. Toda a pose é calculada na placa de vídeo. */
export function materialPessoa(uTempo: { value: number }): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTempo = uTempo;
    s.uniforms.uPilha = PILHA;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 peca;    // cor, balanço, eixo, objeto
        attribute vec3 corObj;
        attribute vec3 iPele;
        attribute vec3 iRoupa;
        attribute vec3 iCabelo;
        attribute vec4 iAnim;   // fase, passo (1 anda, 2 corre), pose (1 sentado, 2 ajoelhado) + 4 × carga, ação
        attribute vec4 iCorpo;  // homem + 2 × veste (1 pano, 2 túnica, 3 camisa e calça), infância, velhice, variação
        attribute vec3 iPovo;   // cor do povo se for líder; senão negativo
        uniform float uTempo;
        varying vec3 vCorPessoa;
        attribute vec3 tex;
        varying vec3 vTex;
        varying vec3 vOlho;
        varying vec3 vVeste;   // altura no corpo, parte (1 tronco, 2 braço, 3 perna) e o que veste
        varying vec3 vRoupa;
        varying vec3 vCalca;

        void dobrar(inout vec3 p, inout vec3 n, float y, float a) {
          float c = cos(a), s = sin(a);
          float dy = p.y - y;
          p = vec3(p.x, y + dy * c - p.z * s, dy * s + p.z * c);
          n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
        }
        float objetoDa(float an, float carga) {
          if (an == 1.0) return 1.0;
          if (an == 4.0) return carga == 21.0 ? 61.0 : carga == 16.0 ? 9.0 : 2.0;
          if (an == 2.0 || an == 7.0 || an == 16.0) return 3.0;
          if (an == 3.0) return 4.0;
          if (an == 5.0) return 5.0;
          if (an == 15.0) return 6.0;
          // Sem cabo, derruba com a pedra na mão.
          if (an == 17.0) return carga == 21.0 ? 60.0 : carga == 16.0 ? 8.0 : carga == 8.0 ? 7.0 : 3.0;
          if (an == 22.0) return 3.0;
          if (an == 23.0) return carga == 29.0 ? 55.0 : 54.0;
          if (an == 27.0) return 56.0;
          if (an == 29.0 || carga == 28.0) return 57.0;
          return 0.0;
        }
        // Ombro direito, cotovelo direito, ombro esquerdo, cotovelo esquerdo. x > 50 = sem gesto.
        vec4 gesto(float an, float t, float carga) {
          if (an == 17.0) {
            // Ergue o machado devagar e desce de uma vez.
            float f = fract(t * 0.62);
            float a = mix(-0.95, -2.35, smoothstep(0.08, 0.6, f)) + smoothstep(0.66, 0.78, f) * 1.4;
            return vec4(a, -0.45, a, -0.5);
          }
          // Puxando: os braços para trás e para baixo, nos varais.
          if (an == 24.0) return vec4(0.28 + sin(t * 4.0) * 0.03, -0.32, 0.28 - sin(t * 4.0) * 0.03, -0.32);
          if (an == 25.0) {
            float v = sin(t * 3.2) * 0.38;
            return vec4(-0.85 + v, -0.55 - v * 0.7, -0.85 + v, -0.55 - v * 0.7);
          }
          if (an == 26.0) return vec4(-1.55 + sin(t * 1.6) * 0.3, -0.55 + cos(t * 1.6) * 0.3, -1.5 - sin(t * 1.6) * 0.3, -0.55 - cos(t * 1.6) * 0.3);
          if (an == 27.0) return vec4(-1.75 + sin(t * 0.9) * 0.12, -0.9, -1.15 + sin(t * 9.0) * 0.05, -1.25);
          if (an == 28.0) return vec4(-0.8 + max(0.0, sin(t * 5.0)) * 0.16, -0.7, -0.8 + max(0.0, -sin(t * 5.0)) * 0.16, -0.7);
          if (an == 30.0) return vec4(-2.2 + sin(t * 4.6) * 0.55, -0.7, -2.2 - sin(t * 4.6) * 0.55, -0.7);
          if (an == 29.0) return vec4(-0.95 + sin(t * 0.8) * 0.12, -0.35, -0.95 + sin(t * 0.8) * 0.12, -0.35);
          if (an == 18.0) {
            if (carga < 1.5) return vec4(-2.05, -1.75, 99.0, 0.0);
            if (carga > 5.5 && carga < 6.5) return vec4(99.0, 0.0, 99.0, 0.0);
            if (carga > 9.5 && carga < 10.5) return vec4(-2.0, -1.8, 99.0, 0.0);
            return vec4(-0.5, -1.0, -0.5, -1.0);
          }
          if (an == 23.0 && carga == 29.0) return vec4(-0.95 + sin(t * 2.2) * 0.4, -0.75 - cos(t * 2.2) * 0.25, -1.35 + sin(t * 2.2) * 0.35, -0.8);
          if (an == 23.0) return vec4(-1.2 + sin(t * 1.1) * 0.3, -0.7, -1.45 + sin(t * 1.1) * 0.35, -0.55);
          if (an == 19.0) return vec4(-1.05 + sin(t * 3.4) * 0.28, -0.75, -1.05 - sin(t * 3.4) * 0.28, -0.75);
          if (an == 20.0) return vec4(-1.45 + sin(t * 2.6) * 0.42, -0.35 - cos(t * 2.6) * 0.25, -1.1 + sin(t * 1.1) * 0.1, -0.8);
          if (an == 21.0) return vec4(-2.45 + sin(t * 1.9) * 0.35, -0.35, -2.3 + sin(t * 1.9 + 0.7) * 0.3, -0.5);
          if (an == 22.0) return vec4(-1.3 + abs(sin(t * 7.0)) * 0.22, -0.85, -1.35, -0.6);
          if (an == 1.0) return vec4(-0.5 + sin(t * 1.3) * 0.05, -0.8, -0.72, -0.85);
          if (an == 2.0) return vec4(-0.9 + abs(sin(t * 6.0)) * 0.5, -1.15, -0.55, -1.0);
          if (an == 3.0) return vec4(-0.9 + sin(t * 16.0) * 0.13, -0.5, -0.9 - sin(t * 16.0) * 0.13, -0.5);
          if (an == 4.0) return vec4(-0.15, -1.2, 99.0, 0.0);
          if (an == 5.0) return vec4(-0.5, -1.0, -0.5, -1.0);
          if (an == 6.0) return vec4(-1.0 + sin(t * 3.0) * 0.35, -0.4, -1.0 - sin(t * 3.0) * 0.35, -0.4);
          if (an == 7.0) return vec4(-2.1 + abs(sin(t * 4.0)) * 1.2, -0.75, -0.7, -0.6);
          if (an == 8.0) return vec4(-0.45 + sin(t * 2.3) * 0.35, -1.1 + sin(t * 3.1) * 0.35, -0.2 + sin(t * 1.7) * 0.2, -0.7);
          if (an == 9.0) return vec4(-2.6 + sin(t * 1.5) * 0.15, -0.35, -2.6 + sin(t * 1.5 + 1.0) * 0.15, -0.35);
          if (an == 10.0) return vec4(-0.95 + sin(t * 4.0) * 0.15, -1.75 - sin(t * 4.0) * 0.3, -0.3, -1.1);
          if (an == 11.0) return vec4(-1.0 + sin(t * 2.0) * 0.3, -1.3, -1.0 + sin(t * 2.0) * 0.3, -1.3);
          if (an == 12.0) return vec4(-1.5 + sin(t * 3.0) * 0.2, -0.45, -0.3, -0.3);
          if (an == 13.0) return vec4(-1.0 + sin(t * 5.0) * 0.45, -0.5, -1.0 + sin(t * 5.0) * 0.45, -0.5);
          if (an == 14.0) return vec4(-1.2 + sin(t * 10.0) * 0.5, -1.1 - sin(t * 10.0) * 0.8, -1.2 - sin(t * 10.0) * 0.5, -1.1 + sin(t * 10.0) * 0.8);
          if (an == 15.0) return vec4(-0.45 + sin(t * 2.0) * 0.06, -1.55, -0.45 + sin(t * 2.0) * 0.06, -1.55);
          if (an == 16.0) return vec4(-2.3, -0.7, 99.0, 0.0);
          return vec4(99.0, 0.0, 99.0, 0.0);
        }
        // Quanto o tronco se inclina para a frente em cada ação.
        float inclinacao(float an, float t) {
          if (an == 6.0) return 0.55;
          if (an == 17.0) return 0.3 - smoothstep(0.08, 0.6, fract(t * 0.62)) * 0.3 + smoothstep(0.66, 0.78, fract(t * 0.62)) * 0.3;
          if (an == 19.0) return 0.3;
          if (an == 24.0) return 0.3;
          if (an == 25.0) return 0.62 + sin(t * 3.2) * 0.14;
          if (an == 28.0) return 0.35;
          if (an == 29.0) return 0.3;
          if (an == 30.0) return sin(t * 2.3) * 0.1;
          if (an == 23.0) return 0.12 + sin(t * 1.1) * 0.1;
          if (an == 13.0) return 0.6 + sin(t * 5.0) * 0.12;
          if (an == 3.0) return 0.35;
          if (an == 11.0) return 0.75;
          if (an == 2.0) return 0.2;
          if (an == 14.0) return 0.15 + sin(t * 10.0) * 0.08;
          return 0.0;
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 corpo = position;
        {
          float parte = peca.x, lado = peca.y, eixo = peca.z, so = peca.w;
          float an = iAnim.w;
          float t = uTempo + iAnim.x;
          float passo = min(iAnim.y, 1.0);
          float corre = max(0.0, iAnim.y - 1.0);
          float ciclo = uTempo * mix(8.0, 13.0, corre) + iAnim.x;
          float carga = floor(iAnim.z / 4.0);
          float pose = iAnim.z - carga * 4.0;
          bool sentado = pose > 0.5 && pose < 1.5;
          bool ajoelhado = pose > 1.5;
          float crianca = iCorpo.y, velho = iCorpo.z, varia = iCorpo.w;
          bool homem = mod(iCorpo.x, 2.0) > 0.5;
          float veste = floor(iCorpo.x * 0.5 + 0.01);
          bool pano = veste > 0.5;
          bool perna = eixo > 0.8 && eixo < 1.0;
          bool braco = eixo > 1.3 && eixo < 1.45;
          bool cabeca = eixo > 1.45;

          bool aparece = true;
          if (so > 0.5 && so < 9.5) aparece = abs(so - objetoDa(an, carga)) < 0.5;
          else if (so > 9.5 && so < 10.5) aparece = homem && crianca < 0.15 && varia < 0.7;
          else if (so > 10.5 && so < 11.5) aparece = homem ? varia > 0.7 : varia < 0.85;
          else if (so > 11.5 && so < 12.5) aparece = iPovo.x >= 0.0;
          else if (so > 69.5) aparece = an == 18.0 && abs(so - 70.0 - carga) < 0.5;
          else if (so > 53.5) aparece = abs(so - objetoDa(an, carga)) < 0.5;
          else if (so > 50.5) {
            float junto = carga < 0.5 ? 0.0 : (carga < 2.5 || abs(carga - 6.0) < 0.5) ? 51.0
              : (carga < 5.5 || abs(carga - 10.0) < 0.5) ? 52.0 : carga == 9.0 || carga == 12.0 ? 53.0 : 0.0;
            aparece = an > 18.5 && an < 21.5 && abs(so - junto) < 0.5;
          } else if (so > 49.5) aparece = an == 18.0 && (abs(carga - 8.0) < 1.5 || (carga > 10.5 && carga < 17.5) || carga == 20.0 || carga == 21.0);
          else if (so > 19.5) aparece = an == 18.0 && carga > 0.5 && abs(so - 20.0 - carga) < 0.5;

          // De calça, a saia some; umas ficam de vestido, mais comprido.
          bool saia = perna && parte > 0.5 && so < 0.5;
          bool vestido = veste > 2.5 && !homem && varia < 0.55;
          if (saia && veste > 2.5 && !vestido) aparece = false;
          vVeste = vec3(position.y, 0.0, veste);
          if (parte < 0.5 && so < 0.5 && !cabeca) vVeste.y = perna ? (vestido ? 0.0 : 3.0) : braco ? 2.0 : 1.0;
          // O pano fica um dedo por fora da pele.
          if (veste > 1.5 && vVeste.y > 0.5 && vVeste.y < 2.5 && position.y < 1.4) corpo += normal * 0.012;
          if (veste > 2.5 && vVeste.y > 2.5 && position.y > 0.09) corpo += normal * 0.016;
          if (saia && vestido) corpo.y -= max(0.0, 0.92 - corpo.y) * 0.75;

          // Corpo de mulher: ombros mais estreitos, quadril e busto; crianças não têm.
          float adulta = homem ? 0.0 : 1.0 - smoothstep(0.1, 0.5, crianca);
          float ventre = exp(-pow((corpo.y - 0.88) * 7.0, 2.0));
          float ombros = smoothstep(1.2, 1.36, corpo.y);
          if (!cabeca && !(so > 0.5)) {
            if (braco) corpo.x -= sign(corpo.x) * 0.024 * adulta;
            else {
              corpo.x *= 1.0 + adulta * (0.1 * ventre - 0.13 * ombros);
              float busto = exp(-pow((corpo.y - 1.25) * 13.0, 2.0)) * smoothstep(0.02, 0.09, corpo.z);
              corpo.z += busto * 0.035 * adulta * (0.6 + 0.4 * smoothstep(0.02, 0.07, abs(corpo.x)));
            }
          }

          if (perna) {
            float bal = sin(ciclo) * mix(0.48, 0.85, corre) * passo;
            float ang = lado * bal;
            // O joelho dobra quando a perna vem para a frente.
            float joelho = max(0.0, -cos(ciclo) * lado) * mix(0.75, 1.6, corre) * passo + 0.06 * passo;
            if (sentado) { ang = -2.1; joelho = 1.42; }
            else if (ajoelhado) { ang = -0.25; joelho = 1.8; }
            if (parte > 0.5) {
              // A saia segue as coxas só na barra.
              float solta = smoothstep(0.96, 0.66, corpo.y);
              dobrar(corpo, objectNormal, ${QUADRIL.toFixed(2)}, ang * solta * (sentado ? 0.92 : 0.7));
            } else {
              dobrar(corpo, objectNormal, ${JOELHO.toFixed(2)}, joelho * smoothstep(0.53, 0.41, corpo.y));
              dobrar(corpo, objectNormal, ${QUADRIL.toFixed(2)}, ang);
            }
          }
          if (braco) {
            vec4 g = gesto(an, t, carga);
            float ombro = lado > 0.0 ? g.x : g.z;
            float cotovelo = lado > 0.0 ? g.y : g.w;
            if (ombro > 50.0) {
              ombro = lado * sin(ciclo) * mix(0.42, 0.9, corre) * passo + sin(t * 1.4) * 0.03;
              cotovelo = mix(-0.14, mix(-0.32, -1.5, corre), passo);
              if (sentado) { ombro = -0.75; cotovelo = -0.75; }
              else if (ajoelhado) { ombro = -0.45; cotovelo = -0.6; }
            }
            float w = so > 0.5 ? 1.0 : smoothstep(1.18, 1.06, corpo.y);
            dobrar(corpo, objectNormal, ${COTOVELO.toFixed(2)}, cotovelo * w);
            dobrar(corpo, objectNormal, ${OMBRO.toFixed(2)}, ombro);
          }
          float curva = inclinacao(an, t) + corre * 0.22 + passo * 0.05 + velho * 0.26 + (sentado ? 0.16 : 0.0);
          if (cabeca) {
            // Cabeça de criança é maior; ela olha em volta e compensa a inclinação do tronco.
            corpo = (corpo - vec3(0.0, 1.47, 0.0)) * (1.0 + crianca * 0.42) + vec3(0.0, 1.47, 0.0);
            float olha = sin(t * 0.45) * sin(t * 0.31 + 2.0) * 0.6 * (1.0 - passo) * (an > 0.5 ? 0.25 : 1.0);
            float c = cos(olha), s2 = sin(olha);
            corpo.xz = vec2(corpo.x * c + corpo.z * s2, -corpo.x * s2 + corpo.z * c);
            objectNormal.xz = vec2(objectNormal.x * c + objectNormal.z * s2, -objectNormal.x * s2 + objectNormal.z * c);
            dobrar(corpo, objectNormal, ${PESCOCO.toFixed(2)}, -curva * 0.45 + sin(t * 0.8) * 0.03);
          }
          if (!perna) {
            // Respiração leve e inclinação do tronco a partir do quadril.
            if (!cabeca && !braco) corpo.z *= 1.0 + sin(t * 1.6) * 0.02 * ombros;
            dobrar(corpo, objectNormal, ${QUADRIL.toFixed(2)}, curva);
          }
          corpo.y += abs(cos(ciclo)) * mix(0.025, 0.07, corre) * passo;
          if (sentado) corpo.y -= 0.72;
          if (ajoelhado) corpo.y -= 0.43;
          if (!aparece) corpo = vec3(0.0);

          // As cores chegam em sRGB; a luz é calculada em espaço linear.
          vCorPessoa = parte < 0.5 ? pow(iPele, vec3(1.7)) : parte < 1.5 ? pow(iRoupa, vec3(1.8))
            : parte < 2.5 ? pow(iCabelo, vec3(2.0)) : parte < 3.5 ? corObj : pow(max(iPovo, 0.0), vec3(1.6));
          vRoupa = pow(iRoupa, vec3(1.8));
          float qual = fract(varia * 7.3);
          vCalca = qual < 0.3 ? vec3(0.035, 0.045, 0.09) : qual < 0.55 ? vec3(0.09, 0.075, 0.055)
            : qual < 0.8 ? vec3(0.045, 0.045, 0.05) : vec3(0.2, 0.16, 0.1);
          // Uns vestem couro raspado, outros a pele ainda com o pelo.
          vTex = tex;
          if (parte > 0.5 && parte < 1.5) {
            if (pano) vTex = vec3(tex.xy * 7.5, ${Tx.Pano}.0);
            else if (varia < 0.45) vTex.z = ${Tx.Pelo}.0;
          }
        }`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = corpo;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOlho = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vCorPessoa;\nvarying vec3 vTex;\nvarying vec3 vOlho;\nvarying vec3 vVeste;\nvarying vec3 vRoupa;\nvarying vec3 vCalca;\n${GLSL_MATERIAIS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 cPessoa = vCorPessoa;
        vec3 tPessoa = vTex;
        if (vVeste.z > 1.5) {
          float y = vVeste.x;
          bool longa = vVeste.z > 2.5;
          bool cobre = vVeste.y > 0.5 && vVeste.y < 1.5 ? y < 1.405 : vVeste.y > 1.5 && vVeste.y < 2.5 ? y > (longa ? 0.86 : 1.13) : false;
          if (cobre) { cPessoa = vRoupa; tPessoa = vec3(vTex.xy * 7.5, ${Tx.Pano}.0); }
          if (vVeste.y > 2.5) {
            if (y < 0.095) { cPessoa = vec3(0.05, 0.032, 0.02); tPessoa.z = 0.0; }
            else if (longa) { cPessoa = vCalca; tPessoa = vec3(vTex.xy * 7.5, ${Tx.Pano}.0); }
          }
        }
        vec4 tMat = lerMaterial(tPessoa.xy, tPessoa.z);
        diffuseColor.rgb *= tingir(cPessoa, tMat);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        if (tPessoa.z > 0.5) normal = relevo(normal, vOlho, tPessoa.xy, tMat, 0.7);`,
      );
  };
  return mat;
}
