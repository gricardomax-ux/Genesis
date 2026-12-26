import * as THREE from 'three';
import { simplificar } from './malha-leve';
import { peneirar } from './peneira';
import { MAX_ANIMAIS } from '../sim/mundo/animais';
import { bola, constante, corDe, juntar, moldar, tubo, type Anel } from './formas';
import { GLSL_MATERIAIS, PILHA, Tx, vestir } from './materiais';
import { AMBIENTE } from './texturas';

/** Quantos de cada tipo cabem na tela. */
const NA_TELA = 500;
/** Campos por animal no quadro (igual a Animais.quadro): x, z, rumo, tipo, espaço. */
const CAMPOS = 5;

// Parte do corpo, para o shader mexer: 0 tronco, 1 cabeça, 2 perna, 3 rabo ou tromba.
const TRONCO = 0;
const CABECA = 1;
const PERNA = 2;
const PENDURADO = 3;

/** Junta a cor e o movimento da peça: [parte, fase da perna, altura do eixo, z do eixo]. */
function peca(g: THREE.BufferGeometry, cor: string, parte = TRONCO, fase = 0, eixoY = 0, eixoZ = 0) {
  constante(g, 'membro', [parte, fase, eixoY, eixoZ]);
  return vestir(corDe(g, 'color', cor), Tx.Pelo);
}

/** As quatro patas, cada uma no seu tempo (trote: diagonais juntas). */
function patas(
  x: number,
  zs: [number, number],
  topo: number,
  perfil: (s: number, z: number, tras: boolean) => Anel[],
  cor: string,
  casco: string,
  raioCasco: number,
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  zs.forEach((z, t) => {
    for (const s of [-1, 1]) {
      const fase = s > 0 === (t === 0) ? 0 : Math.PI;
      out.push(
        peca(tubo(perfil(s * x, z, t === 1), 7), cor, PERNA, fase, topo, z),
        peca(
          tubo(
            [
              [s * x, 0.07, z, raioCasco * 0.85],
              [s * x, 0, z + 0.015, raioCasco],
            ],
            7,
          ),
          casco,
          PERNA,
          fase,
          topo,
          z,
        ),
      );
    }
  });
  return out;
}

function olhos(x: number, y: number, z: number, r: number, eixo: [number, number]) {
  return [-1, 1].map((s) => peca(bola([s * x, y, z], [r, r, r], 5), '#120c08', CABECA, 0, ...eixo));
}

function cervo(): THREE.BufferGeometry {
  const pelo = '#8f6238';
  const claro = '#c4a077';
  const E: [number, number] = [1.08, 0.5];
  const l = [
    peca(
      moldar(
        tubo(
          [
            [0, 1.02, -0.66, 0.07, 0.1],
            [0, 1.02, -0.52, 0.18, 0.21],
            [0, 0.99, -0.22, 0.2, 0.23],
            [0, 0.97, 0.12, 0.2, 0.25],
            [0, 1.0, 0.4, 0.18, 0.24],
            [0, 1.08, 0.58, 0.11, 0.15],
          ],
          11,
        ),
        (v) => void (v.y += v.y < 0.85 ? 0.02 : 0),
      ),
      pelo,
    ),
    peca(bola([0, 0.83, 0.02], [0.14, 0.08, 0.42], 8), claro),
    peca(
      tubo(
        [
          [0, 1.05, 0.46, 0.12, 0.17],
          [0, 1.25, 0.64, 0.085, 0.12],
          [0, 1.45, 0.76, 0.068, 0.085],
        ],
        8,
      ),
      pelo,
      CABECA,
      0,
      ...E,
    ),
    peca(
      tubo(
        [
          [0, 1.53, 0.7, 0.05, 0.05],
          [0, 1.52, 0.78, 0.078, 0.082],
          [0, 1.47, 0.92, 0.058, 0.06],
          [0, 1.42, 1.05, 0.038, 0.04],
          [0, 1.41, 1.09, 0.026, 0.028],
        ],
        8,
      ),
      pelo,
      CABECA,
      0,
      ...E,
    ),
    peca(bola([0, 1.415, 1.09], [0.024, 0.02, 0.018], 5), '#1c1410', CABECA, 0, ...E),
    peca(
      tubo(
        [
          [0, 1.1, -0.64, 0.035],
          [0, 0.98, -0.74, 0.04],
          [0, 0.9, -0.74, 0.01],
        ],
        5,
      ),
      '#e6d8c0',
      PENDURADO,
      0,
      1.1,
      -0.64,
    ),
    ...olhos(0.066, 1.525, 0.83, 0.014, E),
    ...patas(
      0.11,
      [0.36, -0.44],
      0.95,
      (x, z, tras) => [
        [x * 0.9, 1.0, z + (tras ? 0.02 : 0), 0.075, tras ? 0.14 : 0.1],
        [x, 0.74, z + (tras ? 0.04 : 0), 0.052, tras ? 0.085 : 0.06],
        [x, 0.47, z + (tras ? -0.07 : 0.01), 0.03, 0.036],
        [x, 0.24, z + (tras ? -0.03 : 0), 0.021, 0.024],
        [x, 0.05, z, 0.024, 0.027],
      ],
      '#7a522f',
      '#231a14',
      0.032,
    ),
  ];
  for (const s of [-1, 1]) {
    l.push(
      peca(
        tubo(
          [
            [s * 0.05, 1.57, 0.74, 0.016, 0.012],
            [s * 0.14, 1.62, 0.71, 0.04, 0.014],
            [s * 0.21, 1.64, 0.69, 0.006, 0.004],
          ],
          6,
        ),
        claro,
        CABECA,
        0,
        ...E,
      ),
    );
    // Galhada: haste principal e pontas.
    const galho = (a: Anel[]) => l.push(peca(tubo(a, 5), '#b39a74', CABECA, 0, ...E));
    galho([
      [s * 0.035, 1.58, 0.75, 0.018],
      [s * 0.12, 1.76, 0.66, 0.016],
      [s * 0.25, 1.94, 0.62, 0.013],
      [s * 0.27, 2.14, 0.72, 0.004],
    ]);
    galho([
      [s * 0.06, 1.63, 0.73, 0.013],
      [s * 0.1, 1.72, 0.88, 0.003],
    ]);
    galho([
      [s * 0.15, 1.8, 0.65, 0.012],
      [s * 0.19, 1.95, 0.8, 0.003],
    ]);
    galho([
      [s * 0.24, 1.93, 0.62, 0.011],
      [s * 0.35, 2.09, 0.55, 0.003],
    ]);
  }
  return juntar(l);
}

function javali(): THREE.BufferGeometry {
  const pelo = '#4a3828';
  const E: [number, number] = [0.72, 0.36];
  const l = [
    peca(
      moldar(
        tubo(
          [
            [0, 0.68, -0.66, 0.08, 0.1],
            [0, 0.68, -0.52, 0.2, 0.22],
            [0, 0.68, -0.2, 0.24, 0.27],
            [0, 0.72, 0.14, 0.25, 0.32],
            [0, 0.73, 0.38, 0.2, 0.27],
            [0, 0.7, 0.5, 0.14, 0.18],
          ],
          11,
        ),
        // Crista de pelo nas costas.
        (v) => {
          if (Math.abs(v.x) < 0.06 && v.y > 0.8) v.y += 0.05 + Math.abs(Math.sin(v.z * 40)) * 0.05;
        },
      ),
      pelo,
    ),
    peca(
      tubo(
        [
          [0, 0.72, 0.4, 0.17, 0.21],
          [0, 0.68, 0.58, 0.14, 0.16],
          [0, 0.59, 0.76, 0.08, 0.085],
          [0, 0.54, 0.9, 0.055, 0.055],
          [0, 0.53, 0.94, 0.058, 0.055],
        ],
        9,
      ),
      '#3f2f22',
      CABECA,
      0,
      ...E,
    ),
    peca(bola([0, 0.53, 0.945], [0.05, 0.047, 0.014], 7), '#7a5a4c', CABECA, 0, ...E),
    peca(
      tubo(
        [
          [0, 0.76, -0.66, 0.018],
          [0.03, 0.62, -0.74, 0.012],
          [0, 0.5, -0.73, 0.022],
        ],
        4,
      ),
      '#2a1e15',
      PENDURADO,
      0,
      0.76,
      -0.66,
    ),
    ...olhos(0.095, 0.7, 0.68, 0.014, E),
    ...patas(
      0.13,
      [0.3, -0.42],
      0.62,
      (x, z, tras) => [
        [x * 0.9, 0.66, z, 0.1, 0.13],
        [x, 0.42, z + (tras ? 0.02 : 0), 0.062, 0.075],
        [x, 0.24, z + (tras ? -0.04 : 0), 0.036, 0.04],
        [x, 0.05, z, 0.03, 0.034],
      ],
      '#33261b',
      '#17110c',
      0.04,
    ),
  ];
  for (const s of [-1, 1])
    l.push(
      peca(
        tubo(
          [
            [s * 0.09, 0.82, 0.54, 0.045, 0.02],
            [s * 0.13, 0.93, 0.52, 0.035, 0.012],
            [s * 0.14, 0.99, 0.55, 0.004, 0.003],
          ],
          6,
        ),
        '#2f2218',
        CABECA,
        0,
        ...E,
      ),
      peca(
        tubo(
          [
            [s * 0.05, 0.53, 0.84, 0.013],
            [s * 0.09, 0.56, 0.87, 0.012],
            [s * 0.09, 0.64, 0.86, 0.002],
          ],
          5,
        ),
        '#eee3cc',
        CABECA,
        0,
        ...E,
      ),
    );
  return juntar(l);
}

/** Cabra selvagem: baixa, de chifres curvos para trás, barbicha e rabo curto em pé. */
function cabra(): THREE.BufferGeometry {
  const pelo = '#a48a68';
  const escuro = '#574534';
  const claro = '#dccbb0';
  const E: [number, number] = [0.72, 0.32];
  const l = [
    peca(
      moldar(
        tubo(
          [
            [0, 0.68, -0.48, 0.06, 0.08],
            [0, 0.68, -0.38, 0.14, 0.17],
            [0, 0.63, -0.12, 0.185, 0.21],
            [0, 0.64, 0.12, 0.17, 0.2],
            [0, 0.69, 0.3, 0.13, 0.17],
            [0, 0.74, 0.4, 0.08, 0.1],
          ],
          10,
        ),
        // Pelo mais comprido na barriga.
        (v) => void (v.y -= v.y < 0.5 ? Math.abs(Math.sin(v.z * 21 + v.x * 9)) * 0.03 : 0),
      ),
      pelo,
    ),
    peca(bola([0, 0.845, -0.05], [0.035, 0.018, 0.36], 7), escuro),
    peca(bola([0, 0.46, -0.24], [0.075, 0.07, 0.085], 8), '#c9a08c'),
    peca(
      tubo(
        [
          [0, 0.72, 0.28, 0.09, 0.13],
          [0, 0.87, 0.42, 0.066, 0.09],
          [0, 0.98, 0.49, 0.056, 0.066],
        ],
        8,
      ),
      pelo,
      CABECA,
      0,
      ...E,
    ),
    peca(
      tubo(
        [
          [0, 1.05, 0.43, 0.035, 0.035],
          [0, 1.04, 0.5, 0.064, 0.068],
          [0, 0.98, 0.61, 0.05, 0.054],
          [0, 0.93, 0.71, 0.034, 0.036],
          [0, 0.915, 0.74, 0.022, 0.022],
        ],
        8,
      ),
      pelo,
      CABECA,
      0,
      ...E,
    ),
    peca(bola([0, 0.92, 0.738], [0.021, 0.016, 0.012], 5), '#2a1d17', CABECA, 0, ...E),
    peca(
      tubo(
        [
          [0, 0.91, 0.66, 0.02, 0.014],
          [0, 0.83, 0.655, 0.017, 0.012],
          [0, 0.76, 0.64, 0.003, 0.003],
        ],
        5,
      ),
      escuro,
      CABECA,
      0,
      ...E,
    ),
    peca(
      tubo(
        [
          [0, 0.72, -0.48, 0.028],
          [0, 0.8, -0.55, 0.026],
          [0, 0.84, -0.6, 0.006],
        ],
        5,
      ),
      claro,
      PENDURADO,
      0,
      0.72,
      -0.48,
    ),
    ...olhos(0.054, 1.04, 0.54, 0.012, E),
    ...patas(
      0.095,
      [0.24, -0.32],
      0.56,
      (x, z, tras) => [
        [x * 0.9, 0.62, z, 0.062, tras ? 0.1 : 0.075],
        [x, 0.42, z + (tras ? 0.03 : 0), 0.04, tras ? 0.06 : 0.045],
        [x, 0.27, z + (tras ? -0.045 : 0.008), 0.024, 0.028],
        [x, 0.13, z + (tras ? -0.02 : 0), 0.018, 0.02],
        [x, 0.04, z, 0.021, 0.023],
      ],
      escuro,
      '#211914',
      0.027,
    ),
  ];
  for (const s of [-1, 1])
    l.push(
      peca(
        tubo(
          [
            [s * 0.045, 1.06, 0.47, 0.016, 0.012],
            [s * 0.12, 1.04, 0.45, 0.03, 0.012],
            [s * 0.18, 1.0, 0.45, 0.004, 0.003],
          ],
          6,
        ),
        pelo,
        CABECA,
        0,
        ...E,
      ),
      peca(
        tubo(
          [
            [s * 0.03, 1.08, 0.49, 0.024],
            [s * 0.05, 1.2, 0.46, 0.021],
            [s * 0.085, 1.28, 0.36, 0.016],
            [s * 0.12, 1.27, 0.25, 0.01],
            [s * 0.14, 1.21, 0.18, 0.002],
          ],
          6,
        ),
        '#4b4036',
        CABECA,
        0,
        ...E,
      ),
    );
  return juntar(l);
}

/** Mamute já no tamanho real (~3,3 m na corcova), ou o elefante, sem pelo nem corcova e de orelhas grandes. */
function mamute(elefante = false): THREE.BufferGeometry {
  const cor = (doMamute: string, doElefante: string) => (elefante ? doElefante : doMamute);
  const pelo = cor('#5a3c27', '#6f6862');
  const E: [number, number] = [2.5, 1.0];
  const barra = (g: THREE.BufferGeometry) =>
    moldar(g, (v) => {
      // Pelo comprido: mechas soltas na barriga.
      if (v.y < 1.6 && !elefante) v.y -= 0.12 + 0.16 * Math.abs(Math.sin(v.z * 9 + v.x * 6));
    });
  const l = [
    peca(
      barra(
        tubo(
          [
            [0, 1.75, -1.62, 0.35, 0.4],
            [0, 1.88, -1.35, 0.72, 0.78],
            [0, 2.02, -0.7, 0.88, 0.94],
            [0, 2.12, 0, 0.92, 1.0],
            [0, 2.3, 0.6, 0.86, 1.06],
            [0, 2.32, 1.05, 0.62, 0.8],
          ],
          14,
        ),
      ),
      pelo,
    ),
    peca(
      bola([0, elefante ? 2.72 : 2.95, 0.4], [0.5, 0.42, elefante ? 0.9 : 0.6], 10),
      cor('#4d3220', '#6b645e'),
    ),
    peca(
      moldar(bola([0, 2.62, 1.42], [0.5, 0.68, 0.52], 12), (v) => {
        if (v.y > 2.9) v.x *= 0.75;
      }),
      pelo,
      CABECA,
      0,
      ...E,
    ),
    peca(
      bola([0, 3.28, 1.32], [0.28, elefante ? 0.08 : 0.24, 0.3], 8),
      cor('#442b1b', '#6b645e'),
      CABECA,
      0,
      ...E,
    ),
    peca(
      tubo(
        [
          [0, 2.45, 1.8, 0.24, 0.26],
          [0, 2.0, 2.02, 0.2, 0.2],
          [0, 1.45, 2.1, 0.15, 0.15],
          [0, 0.9, 2.08, 0.11, 0.11],
          [0, 0.5, 2.18, 0.085, 0.085],
          [0, 0.4, 2.34, 0.06, 0.06],
        ],
        9,
      ),
      cor('#523624', '#665f59'),
      PENDURADO,
      1,
      2.4,
      1.8,
    ),
    peca(
      tubo(
        [
          [0, 2.1, -1.66, 0.07],
          [0, 1.4, -1.82, 0.045],
          [0, 1.05, -1.8, 0.08],
          [0, 0.9, -1.8, 0.01],
        ],
        5,
      ),
      cor('#3a2517', '#4a4540'),
      PENDURADO,
      0,
      2.1,
      -1.66,
    ),
    ...olhos(0.42, 2.62, 1.72, 0.04, E),
    ...patas(
      0.48,
      [0.75, -1.05],
      1.7,
      (x, z) => [
        [x * 0.9, 1.9, z, 0.36, 0.44],
        [x, 1.25, z, 0.3, 0.33],
        [x, 0.7, z, 0.235, 0.25],
        [x, 0.22, z, 0.25, 0.27],
        [x, 0.04, z, 0.28, 0.3],
      ],
      cor('#4a301f', '#625b55'),
      '#7b6a55',
      0.285,
    ),
  ];
  for (const s of [-1, 1])
    l.push(
      peca(
        tubo(
          elefante
            ? [
                [s * 0.44, 2.9, 1.3, 0.05, 0.3],
                [s * 0.78, 2.72, 1.02, 0.045, 0.52],
                [s * 1.02, 2.5, 0.8, 0.035, 0.5],
                [s * 1.14, 2.3, 0.7, 0.02, 0.22],
              ]
            : [
                [s * 0.42, 2.85, 1.25, 0.05, 0.08],
                [s * 0.64, 2.68, 1.15, 0.05, 0.2],
                [s * 0.7, 2.38, 1.12, 0.03, 0.1],
              ],
          7,
        ),
        cor('#442b1b', '#5f5852'),
        CABECA,
        0,
        ...E,
      ),
      // Presas longas que descem, abrem e sobem.
      peca(
        tubo(
          elefante
            ? [
                [s * 0.26, 2.2, 1.8, 0.075],
                [s * 0.32, 1.85, 2.1, 0.07],
                [s * 0.36, 1.68, 2.45, 0.055],
                [s * 0.34, 1.72, 2.8, 0.01],
              ]
            : [
                [s * 0.26, 2.2, 1.8, 0.1],
                [s * 0.42, 1.7, 2.15, 0.095],
                [s * 0.6, 1.35, 2.6, 0.08],
                [s * 0.62, 1.4, 3.05, 0.06],
                [s * 0.45, 1.75, 3.35, 0.035],
                [s * 0.25, 2.05, 3.35, 0.008],
              ],
          8,
        ),
        '#e4d7b8',
        CABECA,
        0,
        ...E,
      ),
    );
  return juntar(l);
}

/** Veado, javali, mamute e cabra abatidos, deitados de lado. */
export function geometriasMortas(): THREE.BufferGeometry[] {
  return [cervo(), javali(), mamute(), cabra()].map((g, k) => {
    g.deleteAttribute('membro');
    g.rotateZ(Math.PI / 2);
    g.computeBoundingBox();
    // A pata de cima cai um pouco: o corpo assenta no chão.
    g.translate(g.boundingBox!.max.x / 2, -g.boundingBox!.min.y - 0.03 * (k === 3 ? 1 : k + 1), 0);
    return g;
  });
}

/** A cabra do curral. */
export const geometriaCria = cabra;

function material(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTempo = AMBIENTE.uTempo;
    s.uniforms.uPilha = PILHA;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 membro;
        attribute vec4 iAndar; // distância andada (ângulo da passada), quanto anda (0 a 1), corrida, fase
        uniform float uTempo;
        attribute vec3 tex;
        varying vec3 vTex;
        varying vec3 vOlho;
        void girar(inout vec3 p, inout vec3 n, float y, float z, float a) {
          float c = cos(a), s = sin(a);
          vec2 d = vec2(p.y - y, p.z - z);
          p.yz = vec2(y + d.x * c - d.y * s, z + d.x * s + d.y * c);
          n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 corpo = position;
        {
          float parado = 1.0 - iAndar.y;
          float t = uTempo + iAndar.w * 7.0;
          // Parado, o bicho passa parte do tempo pastando e levanta a cabeça para vigiar.
          float pasta = smoothstep(-0.1, 0.35, sin(t * 0.21) + sin(t * 0.13 + 1.0) * 0.5) * parado;
          if (membro.x > 1.5 && membro.x < 2.5) {
            float ciclo = iAndar.x + membro.y;
            girar(corpo, objectNormal, membro.z * 0.5, membro.w,
              max(0.0, cos(ciclo)) * 0.7 * iAndar.y * (1.0 - smoothstep(0.4, 0.55, corpo.y / membro.z)));
            girar(corpo, objectNormal, membro.z, membro.w, sin(ciclo) * mix(0.35, 0.65, iAndar.z) * iAndar.y);
          } else if (membro.x > 0.5 && membro.x < 1.5) {
            float a = pasta * 1.05 + sin(t * 2.6) * 0.04 * pasta + sin(iAndar.x * 2.0) * 0.05 * iAndar.y;
            girar(corpo, objectNormal, membro.z, membro.w, membro.z > 2.0 ? a * 0.18 : a);
          } else if (membro.x > 2.5) {
            float solto = clamp((membro.z - corpo.y) / membro.z, 0.0, 1.0);
            corpo.x += sin(t * (membro.y > 0.5 ? 0.9 : 3.1)) * 0.28 * solto;
            corpo.z += sin(t * 0.7 + 2.0) * 0.16 * solto * membro.y;
          }
          if (membro.x < 1.5) corpo.y += abs(cos(iAndar.x)) * 0.03 * iAndar.y * (1.0 + iAndar.z * 2.0);
        }
        vTex = tex;`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = corpo;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOlho = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vTex;\nvarying vec3 vOlho;\n${GLSL_MATERIAIS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 tMat = lerMaterial(vTex.xy, vTex.z);
        diffuseColor.rgb = tingir(diffuseColor.rgb, tMat);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = relevo(normal, vOlho, vTex.xy, tMat, 0.7);`,
      );
  };
  return mat;
}

/** Cervos, javalis, mamutes, cabras e elefantes (um InstancedMesh por espécie), com passos e pose de pastar. */
export class AnimaisMesh {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[];
  private readonly andar: THREE.InstancedBufferAttribute[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly eixo = new THREE.Vector3(0, 1, 0);
  /** Metros por ciclo de passada de cada espécie. */
  private readonly passada = [1.5, 1.0, 3.2, 0.95, 3.2];
  private dados: Float32Array = new Float32Array(0);
  /** Estado na tela, por espaço do animal: x, z, rumo, passada, velocidade, já visto. */
  private readonly tela = new Float32Array(MAX_ANIMAIS * 6);

  constructor(private readonly altura: (x: number, z: number) => number) {
    const mat = material();
    this.malhas = [cervo(), javali(), mamute(), cabra(), mamute(true)].map((g) => {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(NA_TELA * 4), 4);
      at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iAndar', at);
      this.andar.push(at);
      const inst = new THREE.InstancedMesh(g, mat, NA_TELA);
      inst.count = 0;
      inst.frustumCulled = false;
      this.grupo.add(peneirar(inst, { longe: simplificar(g, 0.14, ['membro']), ate: 45, folga: 0.5 }));
      return inst;
    });
  }

  /** Novo quadro da simulação. */
  receber(dados: Float32Array): void {
    this.dados = dados;
  }

  /** Onde estão os animais agora: chama f(x, z, tipo) para cada um. */
  cada(f: (x: number, z: number, tipo: number) => void): void {
    for (let k = 0; k < this.dados.length; k += CAMPOS)
      f(this.dados[k], this.dados[k + 1], this.dados[k + 3]);
  }

  /** Leva cada bicho suavemente até onde a simulação diz e anima os passos pela distância andada. */
  desenhar(dt: number): void {
    const n = [0, 0, 0, 0, 0];
    const puxa = 1 - Math.exp(-dt * 7);
    const t = this.tela;
    for (let k = 0; k < this.dados.length; k += CAMPOS) {
      const tipo = this.dados[k + 3];
      const inst = this.malhas[tipo];
      const o = this.dados[k + 4] * 6;
      if (!inst || n[tipo] >= NA_TELA) continue;
      const dx = this.dados[k] - t[o];
      const dz = this.dados[k + 1] - t[o + 1];
      if (!t[o + 5] || Math.abs(dx) + Math.abs(dz) > 30) {
        t.set([this.dados[k], this.dados[k + 1], this.dados[k + 2], 0, 0, 1], o);
      } else {
        t[o] += dx * puxa;
        t[o + 1] += dz * puxa;
        const dr = this.dados[k + 2] - t[o + 2];
        t[o + 2] += Math.atan2(Math.sin(dr), Math.cos(dr)) * puxa * 0.6;
        const andou = Math.hypot(dx, dz) * puxa;
        t[o + 3] = (t[o + 3] + (andou / this.passada[tipo]) * Math.PI * 2) % (Math.PI * 2);
        t[o + 4] += (andou / Math.max(dt, 0.001) - t[o + 4]) * Math.min(1, dt * 4);
      }
      const x = t[o];
      const z = t[o + 1];
      const y = this.altura(x, z);
      // Tamanho um pouco diferente em cada bicho.
      const e = 0.9 + ((this.dados[k + 4] * 0.618) % 1) * 0.22;
      this.p.set(x, y, z);
      this.q.setFromAxisAngle(this.eixo, t[o + 2]);
      this.s.set(e, e, e);
      const i = n[tipo]++;
      inst.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
      this.andar[tipo].setXYZW(
        i,
        t[o + 3],
        Math.min(1, t[o + 4] / 0.5),
        Math.min(1, Math.max(0, (t[o + 4] - 1.6) / 2)),
        this.dados[k + 4],
      );
    }
    this.malhas.forEach((inst, k) => {
      inst.count = n[k];
      inst.instanceMatrix.needsUpdate = true;
      this.andar[k].needsUpdate = true;
    });
  }
}
