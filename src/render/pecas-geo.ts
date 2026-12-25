/**
 * As peças de que as construções são feitas, cada uma em tamanho 1: a tela estica, inclina e entorta
 * cada cópia conforme o plano (ver `Peca` em shared/plano.ts e `peca` em texturas.ts).
 *
 * Peças de parede: largura em x (-0,5 a 0,5), altura em y (0 a 1), grossura em z. Peças redondas e
 * compridas: raio 1 em volta de y, altura de 0 a 1.
 */
import * as THREE from 'three';
import { N_PECAS, Pc } from '../shared/plano';
import { pintar } from './cenario-mesh';
import { bola, juntar, moldar, tubo, type Anel } from './formas';
import { Tx } from './materiais';
import { galho, sorte } from './pecas';

export type Molde = 'placa' | 'volta';

/** Caixa de parede, com as faces divididas para poder curvar. */
function caixa(sx: number, sy: number, amassa: (v: THREE.Vector3) => void = () => {}): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, sx, sy, 1).translate(0, 0.5, 0);
  moldar(g, amassa);
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
}
/** Perto dos encaixes a peça fica lisa, para emendar com a vizinha. */
const miolo = (x: number) => 1 - (2 * x) ** 4;

const VARA = '#8a6844';

/** Encolhe para o tamanho 1 algo desenhado em metros (com as normais e a textura junto). */
function encolher(g: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  g.scale(1 / x, 1 / y, 1 / z);
  const t = g.getAttribute('tex');
  // No desenho, x é a volta da vara e y o comprido dela.
  if (t) for (let k = 0; k < t.count; k++) t.setXY(k, t.getX(k) / x, t.getY(k) / y);
  return g;
}

/** Vara deitada de um lado ao outro da peça, na altura y: grossa `r` (na altura) por `rz` (na parede). */
const deitada = (y: number, z: number, r: number, rz: number, cor: string, lados = 5) =>
  pintar(
    tubo(
      [
        [-0.51, y, z, rz, r],
        [0.51, y, z, rz, r],
      ],
      lados,
    ),
    cor,
    Tx.Casca,
  );

/** Varas passadas por dentro e por fora das estacas. */
function tranca(): THREE.BufferGeometry {
  const l = [
    pintar(
      caixa(4, 1, (v) => void (v.z *= 0.35)),
      '#6d5135',
      Tx.Tranca,
    ),
  ];
  const FILAS = 11;
  const varas: THREE.BufferGeometry[] = [];
  for (let f = 0; f < FILAS; f++) {
    const y = ((f + 0.5) / FILAS) * 1.7;
    const aneis: Anel[] = [];
    for (let k = 0; k <= 8; k++)
      aneis.push([
        (k / 8 - 0.5) * 1.3,
        y + (sorte(f * 9 + k) - 0.5) * 0.03,
        (k + f) % 2 ? 0.035 : -0.035,
        0.026 + sorte(f) * 0.01,
      ]);
    varas.push(pintar(tubo(aneis, 4), f % 3 ? VARA : '#7a5a3a', Tx.Casca));
  }
  l.push(encolher(juntar(varas), 1.25, 1.7, 0.09));
  return juntar(l);
}

function barro(): THREE.BufferGeometry {
  return pintar(
    caixa(7, 7, (v) => {
      v.z += Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.y * 7 - v.x * 3) * 0.11 * miolo(v.x);
      // Quina do alto arredondada com a mão.
      if (v.y > 0.99) v.z *= 0.8;
    }),
    '#b8956c',
    Tx.Barro,
  );
}

/** Pedras empilhadas, cada fiada tapando a junta da de baixo. */
function pedras(): THREE.BufferGeometry {
  const l = [
    pintar(
      caixa(4, 1, (v) => void (v.z *= 0.62)),
      '#5f5444',
      Tx.Terra,
    ),
  ];
  const cores = ['#97917f', '#8a8376', '#a59e90', '#8f8a80', '#9c8f7a'];
  const FILAS = 7;
  for (let f = 0; f < FILAS; f++) {
    const n = 3 + (f % 2);
    for (let k = 0; k < n; k++) {
      const s = f * 7 + k;
      const larg = (1 / n) * (0.9 + sorte(s) * 0.22);
      const x = (k + 0.5) / n - 0.5 + (sorte(s + 50) - 0.5) * 0.04;
      const g = bola([0, 0, 0], [larg * 0.54, (0.62 + sorte(s + 9) * 0.1) / FILAS, 0.52], 6);
      moldar(g, (v) => {
        const q = 1 + Math.sin(v.x * 21 + s) * Math.cos(v.z * 5 + s) * 0.07;
        v.multiplyScalar(q);
        // Faces quase planas para fora, como quem escolhe o lado bom da pedra.
        v.z = Math.sign(v.z) * Math.min(0.46, Math.abs(v.z) * 1.35);
      });
      g.translate(x, (f + 0.5) / FILAS, 0);
      l.push(pintar(g, cores[s % cores.length], Tx.Pedra));
    }
  }
  return juntar(l);
}

/** Troncos deitados uns sobre os outros. */
function troncos(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const FILAS = 8;
  for (let f = 0; f < FILAS; f++) {
    const y = (f + 0.5) / FILAS;
    const passa = f % 2 ? 0.53 : 0.5;
    const g = tubo(
      [
        [-passa, y, 0, 0.5, 0.5 / FILAS + 0.004],
        [0, y + (sorte(f) - 0.5) * 0.012, 0, 0.52, 0.5 / FILAS + 0.008],
        [passa, y, 0, 0.5, 0.5 / FILAS + 0.004],
      ],
      8,
    );
    l.push(pintar(g, ['#7d5b3e', '#8a684a', '#74543a'][f % 3], Tx.Casca));
  }
  return juntar(l);
}

/** Peles costuradas e esticadas. */
function pele(): THREE.BufferGeometry {
  const pano = caixa(8, 6, (v) => {
    v.z += (Math.sin(v.x * 12) * 0.9 + Math.sin(v.y * 7 + v.x * 5) * 0.6) * miolo(v.x) * (1.1 - v.y);
  });
  const l = [pintar(pano, '#9a7350', Tx.Couro)];
  for (const y of [0.03, 0.5, 0.97]) l.push(deitada(y, 0.9, 0.02, 0.5, '#7a5a3a'));
  for (let k = 0; k < 6; k++)
    l.push(pintar(bola([-0.45 + k * 0.18, 0.5, 1.4], [0.012, 0.03, 0.4], 5), '#c9ab74', Tx.Corda));
  return juntar(l);
}

/** Feixes de palha em pé, presos por varas. */
function palha(): THREE.BufferGeometry {
  const l = [
    pintar(
      caixa(8, 3, (v) => void (v.z *= 0.7 + Math.sin(v.x * 40) * 0.12)),
      '#b08f56',
      Tx.Palha,
    ),
  ];
  for (let k = 0; k < 11; k++) {
    const x = -0.46 + k * 0.092;
    const g = tubo(
      [
        [x, -0.01, 0.12, 0.058, 0.42],
        [x + 0.004, 0.5, 0.05, 0.05, 0.42],
        [x, 0.97 + sorte(k) * 0.06, 0, 0.04, 0.35],
      ],
      5,
    );
    l.push(pintar(g, ['#cba867', '#bf9b5a', '#d3b273'][k % 3], Tx.Palha));
  }
  for (const y of [0.24, 0.72]) l.push(deitada(y, 0.6, 0.016, 0.14, VARA));
  return juntar(l);
}

/** Volta de cobertura, com a barra desfiada. */
function cone(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 3, true);
  moldar(g, (v) => {
    const a = Math.atan2(v.x, v.z);
    const barra = v.y < -0.45;
    if (barra) v.y -= Math.abs(Math.sin(a * 17)) * 0.17 + Math.abs(Math.sin(a * 41)) * 0.06;
    const q = 1 + Math.sin(a * 23) * 0.012 + (barra ? 0.02 + Math.sin(a * 31) * 0.014 : 0);
    v.x *= q;
    v.z *= q;
  });
  g.translate(0, 0.5, 0);
  g.computeVertexNormals();
  return pintar(g, '#ffffff', Tx.Palha, [Math.PI * 2, 1]);
}

/** Pano em volta das varas, aberto na frente. */
function lona(): THREE.BufferGeometry {
  const abre = 0.85;
  const g = new THREE.CylinderGeometry(1, 1, 1, 30, 4, true, abre / 2, Math.PI * 2 - abre);
  moldar(g, (v) => {
    const a = Math.atan2(v.x, v.z);
    const h = v.y + 0.5;
    const dobra = 1 + Math.sin(a * 7) * 0.03 + Math.sin(a * 13 + h * 2) * 0.018 + (h < 0.05 ? 0.03 : 0);
    v.x *= dobra;
    v.z *= dobra;
    if (h < 0.05) v.y -= Math.abs(Math.sin(a * 9)) * 0.08;
  });
  g.translate(0, 0.5, 0);
  g.computeVertexNormals();
  return pintar(g, '#ffffff', Tx.Couro, [Math.PI * 2, 1]);
}

/** Faixa de cobertura: grossa na barra, com os fios soltos. */
function agua(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 46, 3).translate(0, 0.5, 0);
  moldar(g, (v) => {
    const h = 1 - v.y;
    const tufo = Math.sin(v.x * 55) * 0.02 + Math.sin(v.x * 143) * 0.012;
    if (h > 0.9) v.y -= Math.abs(Math.sin(v.x * 80)) * 0.14 + Math.abs(Math.sin(v.x * 201)) * 0.05;
    v.z = tufo + h * 0.07;
  });
  g.computeVertexNormals();
  const barra = new THREE.PlaneGeometry(1, 1, 46, 1).translate(0, 0.5, 0);
  // A espessura da camada, vista de baixo da barra.
  moldar(barra, (v) => {
    const fora = v.y > 0.5;
    const y = -Math.abs(Math.sin(v.x * 80)) * 0.14 - Math.abs(Math.sin(v.x * 201)) * 0.05;
    v.set(v.x, y + (fora ? 0 : 0.03), fora ? 0.07 + Math.sin(v.x * 55) * 0.02 : -0.03);
  });
  barra.computeVertexNormals();
  return juntar([pintar(g, '#ffffff', Tx.Palha, [1, 1]), pintar(barra, '#8c8c8c', Tx.Palha, [1, 0.2])]);
}

function cumeeira(): THREE.BufferGeometry {
  const l = [
    pintar(
      tubo(
        [
          [-0.5, 0.02, 0, 0.2, 0.13],
          [-0.2, 0, 0.02, 0.22, 0.15],
          [0.2, 0.01, 0, 0.22, 0.14],
          [0.5, 0.03, 0, 0.19, 0.12],
        ],
        8,
      ),
      '#e0e0e0',
      Tx.Palha,
    ),
  ];
  for (let k = 0; k < 7; k++)
    for (const s of [-1, 1])
      l.push(
        pintar(
          tubo(
            [
              [-0.45 + k * 0.15, 0.16, -s * 0.05, 0.006, 0.03],
              [-0.44 + k * 0.15, -0.1, s * 0.25, 0.006, 0.03],
            ],
            4,
          ),
          '#7a6a58',
          Tx.Casca,
        ),
      );
  return juntar(l);
}

const redondo = (n: number, cor: string, tx: Tx, r1 = 1, aberto = false) => {
  const g = new THREE.CylinderGeometry(r1, 1, 1, n, 1, aberto).translate(0, 0.5, 0);
  g.computeVertexNormals();
  return pintar(g, cor, tx, [Math.PI * 2, 1]);
};

function rocha(): THREE.BufferGeometry {
  const g = bola([0, 0, 0], [1, 0.75, 0.9], 6);
  moldar(g, (v) => void v.multiplyScalar(1 + Math.sin(v.x * 4 + 1) * Math.cos(v.z * 3.6 + 2) * 0.16));
  g.computeVertexNormals();
  return pintar(g, '#97917f', Tx.Pedra);
}

function couro(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 5, 6).translate(0, 0.5, 0);
  moldar(g, (v) => {
    v.z = Math.sin(v.x * 8) * 0.05 * (1.2 - v.y);
    if (v.y < 0.02) v.y += Math.abs(Math.sin(v.x * 9)) * 0.06;
  });
  g.computeVertexNormals();
  return pintar(g, '#7a5a3d', Tx.Pelo, [1, 1]);
}

/** Desenho chapado (triângulos em x, y), um dedo à frente da parede. */
function desenho(tri: number[][]): THREE.BufferGeometry {
  // Dividido em x para acompanhar as paredes redondas.
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      tri.flatMap(([x, y]) => [x, y, 0]),
      3,
    ),
  );
  g.computeVertexNormals();
  return pintar(g, '#ffffff', Tx.Barro);
}
function faixa(): THREE.BufferGeometry {
  const t: number[][] = [];
  const N = 8;
  for (let k = 0; k < N; k++) {
    const [a, b] = [k / N - 0.5, (k + 1) / N - 0.5];
    for (const [y0, y1] of [
      [0, 0.1],
      [0.9, 1],
    ])
      t.push([a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]);
    t.push([a + 0.008, 0.18], [b - 0.008, 0.18], [(a + b) / 2, 0.82]);
  }
  return desenho(t);
}
function maos(): THREE.BufferGeometry {
  const t: number[][] = [];
  const mao = (cx: number, cy: number, e: number, lado: number) => {
    for (let k = 0; k < 10; k++) {
      const [a, b] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
      t.push(
        [cx, cy],
        [cx + Math.cos(a) * 0.055 * e, cy + Math.sin(a) * 0.08 * e],
        [cx + Math.cos(b) * 0.055 * e, cy + Math.sin(b) * 0.08 * e],
      );
    }
    [-0.95, -0.35, -0.02, 0.32, 0.65].forEach((g, k) => {
      const ang = g * lado;
      const [s, c] = [Math.sin(ang) * 0.75, Math.cos(ang)];
      const [de, ate, r] = [0.05 * e, (k ? 0.17 : 0.13) * e, 0.011 * e];
      const p = (d: number, w: number): number[] => [cx + s * d + c * w * 0.8, cy + c * d * 1.25 - s * w];
      t.push(p(de, -r), p(de, r), p(ate, r), p(de, -r), p(ate, r), p(ate, -r));
    });
  };
  mao(-0.27, 0.52, 1.3, 1);
  mao(0.03, 0.32, 0.95, -1);
  mao(0.3, 0.6, 1.15, -1);
  // Virar o desenho quando espelhado não importa: os dois lados aparecem.
  return desenho(t);
}

function chifres(): THREE.BufferGeometry {
  const l = [pintar(bola([0, 0.02, 0], [0.17, 0.12, 0.09], 8), '#d8ccb0', Tx.Osso)];
  for (const s of [-1, 1])
    l.push(
      pintar(
        tubo(
          [
            [s * 0.1, 0.05, 0, 0.065],
            [s * 0.38, 0.1, 0.05, 0.06],
            [s * 0.62, 0.3, 0.1, 0.045],
            [s * 0.68, 0.58, 0.08, 0.025],
            [s * 0.6, 0.78, 0.04, 0.008],
          ],
          7,
        ),
        '#5b4a38',
        Tx.Osso,
      ),
    );
  return juntar(l);
}

function cranio(): THREE.BufferGeometry {
  const l = [
    pintar(bola([0, 0.35, 0], [0.42, 0.4, 0.38], 9), '#e3d9c2', Tx.Osso),
    pintar(
      tubo(
        [
          [0, 0.25, 0.2, 0.27, 0.25],
          [0, -0.15, 0.5, 0.2, 0.17],
          [0, -0.45, 0.62, 0.14, 0.1],
        ],
        8,
      ),
      '#d9ceb4',
      Tx.Osso,
    ),
  ];
  for (const s of [-1, 1]) {
    l.push(pintar(bola([s * 0.22, 0.27, 0.3], [0.1, 0.11, 0.1], 6), '#1c140f'));
    l.push(
      pintar(
        tubo(
          [
            [s * 0.32, 0.55, 0, 0.1],
            [s * 0.85, 0.65, 0, 0.09],
            [s * 1.2, 1.05, 0.05, 0.05],
            [s * 1.15, 1.4, 0.05, 0.01],
          ],
          6,
        ),
        '#5b4a38',
        Tx.Osso,
      ),
    );
  }
  return juntar(l);
}

/** Cano de barro subido em rolos, com a boca preta de fuligem. */
function chamine(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 14, 16, true).translate(0, 0.5, 0);
  moldar(g, (v) => {
    const q = 1 + Math.sin(v.y * 95) * 0.05 + (v.y > 0.95 ? 0.14 : 0);
    v.x *= q;
    v.z *= q;
  });
  g.computeVertexNormals();
  const boca = new THREE.CircleGeometry(0.95, 14).rotateX(-Math.PI / 2).translate(0, 0.985, 0);
  return juntar([pintar(g, '#a37b55', Tx.Barro, [Math.PI * 2, 1]), pintar(boca, '#15100d', Tx.Carvao)]);
}

/** Um rosto entalhado, no tronco de raio ~0,43. A pintura vai em outra peça, por cima. */
function rosto(): THREE.BufferGeometry {
  const y = 0.72;
  const l: THREE.BufferGeometry[] = [];
  const madeira = (g: THREE.BufferGeometry) => l.push(pintar(g, '#8a5f3a', Tx.Madeira));
  for (const s of [-1, 1]) {
    madeira(bola([s * 0.17, y + 0.2, 0.38], [0.13, 0.11, 0.09], 9));
    l.push(pintar(bola([s * 0.17, y + 0.2, 0.445], [0.055, 0.055, 0.04], 7), '#1a120c'));
    madeira(
      tubo(
        [
          [s * 0.03, y + 0.33, 0.42, 0.05],
          [s * 0.18, y + 0.4, 0.42, 0.06],
          [s * 0.36, y + 0.32, 0.28, 0.04],
        ],
        6,
      ),
    );
    madeira(bola([s * 0.24, y - 0.05, 0.34], [0.12, 0.1, 0.1], 8));
  }
  madeira(
    tubo(
      [
        [0, y + 0.24, 0.39, 0.06],
        [0, y, 0.55, 0.1],
        [0, y - 0.09, 0.45, 0.05],
      ],
      7,
    ),
  );
  madeira(
    tubo(
      [
        [-0.26, y - 0.22, 0.36, 0.045],
        [0, y - 0.18, 0.46, 0.055],
        [0.26, y - 0.22, 0.36, 0.045],
      ],
      6,
    ),
  );
  madeira(
    tubo(
      [
        [-0.24, y - 0.33, 0.36, 0.045],
        [0, y - 0.38, 0.45, 0.055],
        [0.24, y - 0.33, 0.36, 0.045],
      ],
      6,
    ),
  );
  l.push(pintar(bola([0, y - 0.275, 0.4], [0.22, 0.06, 0.06], 8), '#2a150f'));
  for (let k = -2; k <= 2; k++)
    l.push(pintar(bola([k * 0.075, y - 0.265, 0.45], [0.028, 0.035, 0.02], 5), '#d8c8a4', Tx.Osso));
  madeira(
    tubo(
      [
        [0, y - 0.52, 0, 0.47],
        [0, y - 0.62, 0, 0.47],
      ],
      14,
    ),
  );
  return juntar(l);
}
function tinta(): THREE.BufferGeometry {
  const y = 0.72;
  const l: THREE.BufferGeometry[] = [];
  const cor = (g: THREE.BufferGeometry, c = '#ffffff') => l.push(pintar(g, c, Tx.Barro));
  for (const s of [-1, 1]) {
    cor(new THREE.TorusGeometry(0.085, 0.022, 5, 12).translate(s * 0.17, y + 0.2, 0.455).toNonIndexed());
    cor(
      tubo(
        [
          [s * 0.03, y + 0.345, 0.425, 0.05],
          [s * 0.18, y + 0.415, 0.425, 0.06],
          [s * 0.36, y + 0.335, 0.28, 0.04],
        ],
        6,
      ),
    );
    for (const q of [0, 1])
      cor(
        tubo(
          [
            [s * 0.15, y - 0.03 - q * 0.06, 0.435, 0.014],
            [s * 0.33, y - 0.06 - q * 0.06, 0.33, 0.014],
          ],
          4,
        ),
      );
  }
  cor(
    tubo(
      [
        [0, y - 0.55, 0, 0.485],
        [0, y - 0.59, 0, 0.485],
      ],
      14,
    ),
  );
  return juntar(l);
}
function asa(): THREE.BufferGeometry {
  return pintar(
    tubo(
      [
        [0, 0, 0, 0.07],
        [0.6, 0.18, -0.03, 0.06],
        [1, 0.3, -0.05, 0.045],
      ],
      6,
    ),
    '#ffffff',
    Tx.Madeira,
  );
}

const FAZER: Record<Pc, [Molde, () => THREE.BufferGeometry]> = {
  [Pc.Galho]: ['volta', () => encolher(galho([0, 0, 0], [0, 45, 0], 1, '#7d5d3d', 1), 1, 45, 1)],
  [Pc.Tora]: [
    'volta',
    () => {
      const tampa = (y: number) =>
        pintar(
          new THREE.CircleGeometry(0.98, 9).rotateX(y ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0),
          '#cfa56c',
          Tx.Topo,
          [0.5, 0.5],
        );
      return juntar([redondo(9, '#75543a', Tx.Casca, 0.92, true), tampa(0), tampa(1)]);
    },
  ],
  [Pc.Tranca]: ['placa', tranca],
  [Pc.Barro]: ['placa', barro],
  [Pc.Pedras]: ['placa', pedras],
  [Pc.Troncos]: ['placa', troncos],
  [Pc.Pele]: ['placa', pele],
  [Pc.Palha]: ['placa', palha],
  [Pc.Cone]: ['volta', cone],
  [Pc.Lona]: ['volta', lona],
  [Pc.Agua]: ['placa', agua],
  [Pc.Cumeeira]: ['placa', cumeeira],
  [Pc.Amarra]: [
    'volta',
    () =>
      pintar(
        new THREE.TorusGeometry(1, 0.34, 5, 9).rotateX(Math.PI / 2 + 0.15),
        '#b79a5f',
        Tx.Corda,
        [6, 1.2],
      ),
  ],
  [Pc.Pedra]: ['volta', rocha],
  [Pc.ChaoReto]: [
    'placa',
    () => pintar(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), '#5b432e', Tx.Terra, [3, 3]),
  ],
  [Pc.ChaoRedondo]: [
    'placa',
    () => pintar(new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), '#5b432e', Tx.Terra, [1, 1]),
  ],
  [Pc.Couro]: ['placa', couro],
  [Pc.Faixa]: ['placa', faixa],
  [Pc.Maos]: ['placa', maos],
  [Pc.Chifres]: ['volta', chifres],
  [Pc.Cranio]: ['volta', cranio],
  [Pc.Chamine]: ['volta', chamine],
  [Pc.Laje]: ['volta', () => pintar(bola([0, 0, 0], [1, 1, 1], 9), '#9d968a', Tx.Pedra)],
  [Pc.Rosto]: ['volta', rosto],
  [Pc.Tinta]: ['volta', tinta],
  [Pc.Asa]: ['volta', asa],
  [Pc.Liso]: ['placa', () => pintar(caixa(5, 1), '#ffffff', Tx.Barro)],
  [Pc.LisoCone]: ['volta', () => redondo(14, '#ffffff', Tx.Palha)],
};

/** A geometria de cada peça (na ordem de Pc) e como a placa de vídeo a estica. */
export const geometriasDasPecas = (): { geo: THREE.BufferGeometry; molde: Molde }[] =>
  Array.from({ length: N_PECAS }, (_, pc) => {
    const [molde, fazer] = FAZER[pc as Pc];
    return { geo: fazer(), molde };
  });
