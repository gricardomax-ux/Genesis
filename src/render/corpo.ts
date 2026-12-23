/**
 * O corpo das pessoas: geometria (dois níveis de detalhe) e o shader que dobra ombros, cotovelos,
 * quadris e joelhos, muda o corpo por sexo e idade e põe objetos na mão.
 */
import * as THREE from 'three';
import { bola, constante, corDe, juntar, moldar, recortar, tubo, type Anel } from './formas';
import { RUIDO } from './texturas';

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

// Objetos na mão (1 a 9) e detalhes que só algumas pessoas têm (10 em diante).
const VARA = 1;
const LANCA = 2;
const PEDRA = 3;
const GRAVETO = 4;
const TROUXA = 5;
const BEBE = 6;
const BARBA = 10;
const CABELO_LONGO = 11;
const COCAR = 12;

interface Tipo {
  cor: number;
  /** Lado do balanço: perna esquerda e braço direito +1, os outros -1. */
  balanco?: number;
  pivo?: number;
  so?: number;
  tinta?: string;
}

function peca(g: THREE.BufferGeometry, t: Tipo): THREE.BufferGeometry {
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
function naMao(g: THREE.BufferGeometry, a: number, c: number, so: number, tinta: string) {
  g.translate(0, -OMBRO, 0).rotateX(-a);
  g.translate(0, OMBRO - COTOVELO, 0).rotateX(-c);
  g.translate(0, COTOVELO, 0);
  return peca(g, { cor: FIXA, balanco: 1, pivo: OMBRO, so, tinta });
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
  {
    // Lança com ponta de pedra amarrada.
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
        LANCA,
        '#80613a',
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
        LANCA,
        '#6f6d6a',
      ),
    );
  }
  l.push(
    peca(bola([MAO_X, MAO_Y - 0.06, 0.02], [0.06, 0.07, 0.05], 6), {
      cor: FIXA,
      balanco: 1,
      pivo: OMBRO,
      so: PEDRA,
      tinta: '#8d8a84',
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
      ),
      naMao(bola([0.24, y + 0.07, z], [0.062, 0.062, 0.062], 6), a, c, BEBE, '#c08a63'),
    );
  }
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
      { cor: FIXA, tinta: '#3d2817' },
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
    s.uniforms.uRuido = RUIDO;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 peca;    // cor, balanço, eixo, objeto
        attribute vec3 corObj;
        attribute vec3 iPele;
        attribute vec3 iRoupa;
        attribute vec3 iCabelo;
        attribute vec4 iAnim;   // fase, passo (1 anda, 2 corre), pose (1 sentado, 2 ajoelhado), ação
        attribute vec4 iCorpo;  // homem, infância, velhice, variação
        attribute vec3 iPovo;   // cor do povo se for líder; senão negativo
        uniform float uTempo;
        varying vec3 vCorPessoa;
        varying vec3 vFio;

        void dobrar(inout vec3 p, inout vec3 n, float y, float a) {
          float c = cos(a), s = sin(a);
          float dy = p.y - y;
          p = vec3(p.x, y + dy * c - p.z * s, dy * s + p.z * c);
          n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
        }
        float objetoDa(float an) {
          if (an == 1.0) return 1.0;
          if (an == 4.0) return 2.0;
          if (an == 2.0 || an == 7.0 || an == 16.0) return 3.0;
          if (an == 3.0) return 4.0;
          if (an == 5.0) return 5.0;
          if (an == 15.0) return 6.0;
          return 0.0;
        }
        // Ombro direito, cotovelo direito, ombro esquerdo, cotovelo esquerdo. x > 50 = sem gesto.
        vec4 gesto(float an, float t) {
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
          bool sentado = iAnim.z > 0.5 && iAnim.z < 1.5;
          bool ajoelhado = iAnim.z > 1.5;
          float crianca = iCorpo.y, velho = iCorpo.z, varia = iCorpo.w;
          bool homem = iCorpo.x > 0.5;
          bool perna = eixo > 0.8 && eixo < 1.0;
          bool braco = eixo > 1.3 && eixo < 1.45;
          bool cabeca = eixo > 1.45;

          bool aparece = true;
          if (so > 0.5 && so < 9.5) aparece = abs(so - objetoDa(an)) < 0.5;
          else if (so > 9.5 && so < 10.5) aparece = homem && crianca < 0.15 && varia < 0.7;
          else if (so > 10.5 && so < 11.5) aparece = homem ? varia > 0.7 : varia < 0.85;
          else if (so > 11.5) aparece = iPovo.x >= 0.0;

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
            vec4 g = gesto(an, t);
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
          // z = quanto de pelo e couro aparece na superfície.
          vFio = vec3(position.x + position.z * 0.6, position.y, parte > 0.5 && parte < 1.5 ? 1.0 : parte > 1.5 && parte < 2.5 ? 0.7 : 0.12);
        }`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = corpo;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCorPessoa;\nvarying vec3 vFio;\nuniform sampler2D uRuido;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float fio = texture2D(uRuido, vec2(vFio.x * 2.2, vFio.y * 0.7)).g;
        float mancha = texture2D(uRuido, vFio.xy * 0.9 + 0.3).r;
        diffuseColor.rgb *= vCorPessoa * mix(1.0, 0.15 + fio * 1.15 + mancha * 0.55, vFio.z);`,
      );
  };
  return mat;
}
