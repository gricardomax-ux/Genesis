/**
 * Tear, pedra de moer, poço, carrinho, arado e canoa, na ordem em que são feitos (ver RECEITAS em
 * shared/materiais.ts): o número de cada peça é a etapa em que ela entra.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, moldar, tubo, type Anel } from './formas';
import { Tx } from './materiais';
import { amarra, galho, naFase, pedra, sorte, tora, type P3 } from './pecas';

const VARA = '#7d5d3d';
const MADEIRA = '#9a7349';
const fio = (a: P3, b: P3, r: number, cor: string) =>
  pintar(
    tubo(
      [
        [...a, r],
        [...b, r],
      ],
      3,
    ),
    cor,
    Tx.Corda,
  );

/** Tear de pesos: fios pendurados de uma vara, esticados por pedras, com o pano descendo do alto. */
export function geoTear(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const [meia, alto] = [0.72, 1.72];
  for (const s of [-1, 1]) {
    // Esteio com forquilha, e a escora que o segura por trás.
    l.push(naFase(galho([s * meia, -0.25, 0.1], [s * meia, alto, -0.12], 0.05, VARA, s + 4, 7), 0.1));
    l.push(
      naFase(
        galho([s * meia, alto - 0.03, -0.12], [s * (meia + 0.03), alto + 0.13, -0.02], 0.032, VARA, 6),
        0.3,
      ),
    );
    l.push(
      naFase(
        galho([s * meia, alto - 0.03, -0.12], [s * (meia - 0.03), alto + 0.12, -0.22], 0.03, VARA, 9),
        0.3,
      ),
    );
    l.push(naFase(galho([s * meia, 1.25, -0.06], [s * meia, -0.2, -0.75], 0.04, '#6a4d33', s + 8), 0.6));
  }
  l.push(naFase(galho([-0.95, alto + 0.06, -0.12], [0.95, alto + 0.06, -0.12], 0.045, MADEIRA, 3, 7), 1.1));
  l.push(naFase(galho([-0.88, 0.62, 0.1], [0.88, 0.62, 0.1], 0.032, VARA, 5), 1.5));
  l.push(naFase(galho([-0.82, 0.98, 0.17], [0.82, 0.98, 0.17], 0.026, MADEIRA, 7), 1.8));
  for (const s of [-1, 1]) l.push(naFase(amarra(s * meia, 0.62, 0.05, 0.06, s + 3), 1.9));
  // O plano dos fios, do alto até os pesos.
  const z = (y: number) => -0.1 + (alto - y) * 0.13;
  const N = 26;
  for (let k = 0; k < N; k++) {
    const x = -0.56 + (k / (N - 1)) * 1.12;
    const par = k % 2 ? 0.05 : 0;
    l.push(
      naFase(
        fio([x, alto, z(alto)], [x, 0.3, z(0.3) + par], 0.006, k % 3 ? '#dccfae' : '#c7b48c'),
        2 + k / N / 2,
      ),
    );
    if (k % 2 === 0) {
      const p = bola([x + 0.02, 0.24, z(0.3) + (k % 4 ? 0.05 : 0)], [0.034, 0.055, 0.03], 6);
      l.push(naFase(pintar(p, k % 4 ? '#9a5f3e' : '#8d877b', k % 4 ? Tx.Barro : Tx.Pedra), 2.5 + k / N / 3));
    }
  }
  const pano = new THREE.PlaneGeometry(1.16, 0.62, 10, 8);
  moldar(pano, (v) => {
    v.y += alto - 0.31;
    v.z = z(v.y) + 0.012 + Math.sin(v.x * 9) * 0.008;
    if (v.y < alto - 0.6) v.y += Math.sin(v.x * 31) * 0.012;
  });
  pano.computeVertexNormals();
  l.push(naFase(pintar(pano, '#d8c59b', Tx.Pano, [1.16, 0.62]), 2.95));
  for (const y of [alto - 0.18, alto - 0.42]) {
    const faixa = new THREE.PlaneGeometry(1.165, 0.05, 10, 1);
    moldar(faixa, (v) => {
      v.y += y;
      v.z = z(v.y) + 0.017 + Math.sin(v.x * 9) * 0.008;
    });
    faixa.computeVertexNormals();
    l.push(naFase(pintar(faixa, '#9a4a2c', Tx.Pano, [1.16, 0.05]), 2.95));
  }
  // Novelos no chão, ao lado.
  for (let k = 0; k < 3; k++)
    l.push(
      naFase(
        pintar(
          bola([0.95 + (k % 2) * 0.13, 0.07, 0.3 + k * 0.1], [0.075, 0.07, 0.075], 9),
          '#d9caa6',
          Tx.Corda,
        ),
        2.98,
      ),
    );
  return juntar(l);
}

/** Pedra de moer: a de baixo comprida e funda no meio, a de mão em cima, e a farinha na ponta. */
export function geoMoenda(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const couro = new THREE.CircleGeometry(0.62, 18).rotateX(-Math.PI / 2).toNonIndexed();
  moldar(couro, (v) => {
    const a = Math.atan2(v.z, v.x);
    v.x *= 1 + Math.sin(a * 3) * 0.12;
    v.z *= 1.1 + Math.cos(a * 4) * 0.08;
    v.y = 0.015 + Math.sin(v.x * 11) * 0.008;
  });
  couro.computeVertexNormals();
  l.push(naFase(pintar(couro.translate(0, 0, -0.18), '#8b6844', Tx.Couro), 0));
  const base = bola([0, 0, 0], [0.24, 0.13, 0.42], 16);
  moldar(base, (v) => {
    v.x += Math.sin(v.z * 9) * 0.012;
    // Gasta no meio de tanto esfregar.
    if (v.y > 0) v.y = 0.09 + v.z * v.z * 0.32 - (1 - Math.min(1, (v.x / 0.24) ** 2)) * 0.012;
  });
  base.computeVertexNormals();
  l.push(naFase(pintar(base.rotateX(0.12).translate(0, 0.12, 0), '#8f897c', Tx.Pedra), 0.4));
  l.push(naFase(pedra(-0.15, 0.03, -0.3, 0.09, 3), 0.7), naFase(pedra(0.16, 0.03, -0.28, 0.08, 5), 0.8));
  const mao = bola([0, 0, 0], [0.21, 0.045, 0.065], 12);
  l.push(naFase(pintar(mao.translate(0, 0.245, 0.02), '#a49d8e', Tx.Pedra), 1.3));
  const farinha = bola([0, 0.04, -0.52], [0.17, 0.055, 0.12], 10);
  l.push(naFase(pintar(farinha, '#e9dfc4', Tx.Areia), 1.95));
  for (let k = 0; k < 12; k++)
    l.push(
      naFase(
        pintar(
          bola([(sorte(k) - 0.5) * 0.16, 0.215, -0.08 - sorte(k + 4) * 0.14], [0.012, 0.008, 0.016], 4),
          '#cfa957',
        ),
        1.95,
      ),
    );
  return juntar(l);
}

/** Poço: buraco escuro com roda de pedras empilhadas, trave de pau, corda e balde de couro. */
export function geoPoco(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  // Terra tirada do buraco, amontoada ao lado.
  const monte = bola([0, 0, 0], [0.62, 0.26, 0.45], 10);
  moldar(monte, (v) => void (v.y *= 1 + Math.sin(v.x * 13) * Math.cos(v.z * 11) * 0.2));
  l.push(naFase(pintar(monte.translate(-1.35, 0.02, -0.55), '#6a4d33', Tx.Terra), 0.35));
  const fundo = new THREE.CircleGeometry(0.62, 20)
    .rotateX(-Math.PI / 2)
    .toNonIndexed()
    .translate(0, 0.2, 0);
  l.push(naFase(pintar(fundo, '#060605', Tx.Liso), 0.5));
  const parede = new THREE.CylinderGeometry(0.6, 0.57, 0.34, 20, 1, true)
    .toNonIndexed()
    .translate(0, 0.36, 0);
  l.push(naFase(pintar(parede, '#2b2620', Tx.Pedra), 1.92));
  const beira = new THREE.TorusGeometry(0.72, 0.13, 6, 20).rotateX(Math.PI / 2).toNonIndexed();
  moldar(beira, (v) => void (v.y = v.y * 1.4 + 0.08));
  l.push(naFase(pintar(beira, '#5f472f', Tx.Terra), 0.6));
  for (let f = 0; f < 3; f++)
    for (let k = 0; k < 12; k++) {
      const n = f * 12 + k;
      const a = ((k + (f % 2) * 0.5) / 12) * Math.PI * 2;
      const r = 0.72 + (sorte(n) - 0.5) * 0.04;
      l.push(
        naFase(
          pedra(Math.sin(a) * r, 0.1 + f * 0.19, Math.cos(a) * r, 0.17 + sorte(n + 7) * 0.025, n),
          1 + n / 37,
        ),
      );
    }
  for (const s of [-1, 1]) {
    l.push(naFase(galho([s * 0.98, -0.3, 0], [s * 0.9, 1.72, 0], 0.055, VARA, s + 5, 7), 2.1));
    l.push(naFase(galho([s * 0.9, 1.68, 0], [s * 0.9, 1.86, 0.1], 0.034, VARA, 8), 2.3));
    l.push(naFase(galho([s * 0.9, 1.68, 0], [s * 0.9, 1.86, -0.1], 0.034, VARA, 9), 2.3));
  }
  l.push(naFase(galho([-1.12, 1.8, 0], [1.12, 1.8, 0], 0.05, MADEIRA, 11, 7), 2.7));
  // Corda com umas voltas na trave, descendo pelo meio até o balde.
  for (let k = 0; k < 4; k++) {
    const laco = new THREE.TorusGeometry(0.06, 0.016, 5, 10)
      .rotateY(Math.PI / 2)
      .translate(-0.06 + k * 0.04, 1.8, 0);
    l.push(naFase(pintar(laco, '#b79a5f', Tx.Corda, [0.4, 0.06]), 3.1));
  }
  l.push(naFase(fio([0.06, 1.76, 0.05], [0.05, 0.98, 0.03], 0.014, '#b79a5f'), 3.4));
  const balde = tubo(
    [
      [0.05, 0.6, 0.03, 0.1],
      [0.05, 0.68, 0.03, 0.135],
      [0.05, 0.86, 0.03, 0.15],
    ],
    10,
    0.03,
    true,
  );
  l.push(naFase(pintar(balde, '#7a5231', Tx.Couro), 3.8));
  const tampa = new THREE.CircleGeometry(0.135, 10)
    .rotateX(-Math.PI / 2)
    .toNonIndexed()
    .translate(0.05, 0.82, 0.03);
  l.push(naFase(pintar(tampa, '#2c4650', Tx.Resina), 3.9));
  const alca = new THREE.TorusGeometry(0.14, 0.012, 5, 10, Math.PI)
    .toNonIndexed()
    .translate(0.05, 0.85, 0.03);
  l.push(naFase(pintar(alca, '#94703f', Tx.Corda), 3.9));
  return juntar(l);
}

export const EIXO_CARRINHO = 0.4;
/** Do eixo até as mãos de quem puxa (m). */
export const VARAL = 1.55;
/** O fundo do caixote, onde vai a carga. */
export const CAIXOTE = 0.52;

/** As duas rodas: fatias de tronco com um reforço atravessado. O eixo fica em y = 0. */
export function geoRodas(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((s, n) => {
    const r = EIXO_CARRINHO;
    const aro = new THREE.CylinderGeometry(r, r, 0.085, 22, 1, true)
      .rotateZ(Math.PI / 2)
      .translate(s * 0.62, 0, 0);
    const f = n * 0.5;
    l.push(naFase(pintar(aro, '#6f5034', Tx.Casca), f));
    for (const lado of [-1, 1]) {
      const disco = new THREE.CircleGeometry(r, 22).rotateY((lado * Math.PI) / 2);
      l.push(
        naFase(pintar(disco.translate(s * 0.62 + lado * 0.0425, 0, 0), '#c39a63', Tx.Topo, [0.5, 0.5]), f),
      );
      for (const y of [-0.14, 0.14])
        l.push(
          naFase(
            pintar(
              new THREE.BoxGeometry(0.03, 0.07, 0.66).toNonIndexed().translate(s * 0.62 + lado * 0.055, y, 0),
              '#8a6640',
              Tx.Madeira,
            ),
            f + 0.3,
          ),
        );
    }
    l.push(
      naFase(
        pintar(
          new THREE.CylinderGeometry(0.075, 0.075, 0.17, 10).rotateZ(Math.PI / 2).translate(s * 0.62, 0, 0),
          '#80603f',
          Tx.Madeira,
        ),
        1.2,
      ),
    );
  });
  return juntar(l);
}

/** Carrinho de duas rodas; a frente (os varais) aponta para +z. Sem `rodas`, só o corpo. */
export function geoCarrinho(rodas = true): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const e = EIXO_CARRINHO;
  if (rodas) l.push(geoRodas().translate(0, e, 0));
  l.push(naFase(galho([-0.78, e, 0], [0.78, e, 0], 0.045, '#6a4d33', 2, 8), 1.1));
  for (const s of [-1, 1]) {
    // Varal: do fundo do caixote até as mãos.
    l.push(
      naFase(galho([s * 0.4, e + 0.07, -0.72], [s * 0.3, 0.8, VARAL + 0.18], 0.038, MADEIRA, s + 6, 7), 2),
    );
    l.push(naFase(amarra(s * 0.4, e + 0.03, 0, 0.065, s + 2), 2.15));
  }
  for (let k = 0; k < 9; k++)
    l.push(
      naFase(
        galho(
          [-0.5, CAIXOTE + 0.0, -0.66 + k * 0.145],
          [0.5, CAIXOTE + 0.01, -0.66 + k * 0.145],
          0.03,
          k % 2 ? VARA : '#8a6844',
          k,
        ),
        2.2 + k * 0.03,
      ),
    );
  for (const [x, z] of [
    [-0.47, -0.66],
    [0.47, -0.66],
    [-0.47, 0.0],
    [0.47, 0.0],
    [-0.47, 0.52],
    [0.47, 0.52],
  ])
    l.push(
      naFase(galho([x, CAIXOTE - 0.06, z], [x * 1.08, CAIXOTE + 0.36, z], 0.024, VARA, x * 9 + z), 2.55),
    );
  const lado = (larg: number) => new THREE.PlaneGeometry(larg, 0.29, 6, 2).toNonIndexed();
  const tranca = (g: THREE.BufferGeometry, larg: number, f: number) =>
    l.push(naFase(pintar(g, '#94703f', Tx.Tranca, [larg, 0.29]), f));
  for (const s of [-1, 1])
    tranca(
      lado(1.2)
        .rotateY(Math.PI / 2)
        .rotateZ(-s * 0.1)
        .translate(s * 0.49, CAIXOTE + 0.16, -0.07),
      1.2,
      2.75,
    );
  tranca(lado(0.97).translate(0, CAIXOTE + 0.16, -0.66), 0.97, 2.85);
  tranca(lado(0.97).translate(0, CAIXOTE + 0.16, 0.52), 0.97, 2.92);
  return juntar(l);
}

/** Arado de pau: a ponta endurecida no fogo rasga o chão, a vara vai até quem puxa. */
export function geoArado(): THREE.BufferGeometry {
  const curva: Anel[] = [
    [0, 0.86, -0.62, 0.035],
    [0, 0.55, -0.5, 0.045],
    [0, 0.18, -0.28, 0.06],
    [0, 0.05, 0.0, 0.07],
    [0, -0.02, 0.2, 0.05],
    [0, -0.1, 0.38, 0.012],
  ];
  const ponta: Anel[] = [
    [0, 0.02, 0.08, 0.078, 0.05],
    [0, -0.03, 0.22, 0.062, 0.04],
    [0, -0.12, 0.42, 0.012, 0.01],
  ];
  return juntar([
    naFase(pintar(tubo(curva, 8), '#86633e', Tx.Madeira), 0.1),
    // Fogo na ponta: fica preta e dura.
    naFase(pintar(tubo(ponta, 8), '#2f241b', Tx.Carvao), 0.8),
    naFase(galho([-0.16, 0.84, -0.61], [0.16, 0.84, -0.61], 0.022, VARA, 4), 0.9),
    naFase(galho([0, 0.14, -0.2], [0, 0.82, 1.5], 0.04, MADEIRA, 7, 7), 1.1),
    naFase(galho([-0.32, 0.82, 1.48], [0.32, 0.82, 1.48], 0.027, VARA, 9), 1.5),
    naFase(amarra(0, 0.17, -0.18, 0.085, 1), 1.8),
    naFase(amarra(0, 0.82, 1.48, 0.055, 2), 1.9),
    naFase(galho([0, 0.06, 0.02], [0, 0.42, 0.45], 0.022, VARA, 3), 1.6),
  ]);
}

/** Altura da água no desenho da canoa. */
export const CALADO_CANOA = 0.2;
/** Canoa de um tronco só, queimado e raspado por dentro. */
export function geoCanoa(): THREE.BufferGeometry {
  const [meio, alto, longo] = [0.4, 0.5, 2.35];
  /** Largura e quilha em cada ponto do comprido (t de -1 a 1). */
  const largo = (t: number) => meio * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), 0.62);
  const quilha = (t: number) => 0.02 + Math.abs(t) ** 4 * 0.26;
  const borda = (t: number) => alto + Math.abs(t) ** 3 * 0.14;
  const casco = (folga: number, cima: number) => {
    const [NZ, NA] = [30, 12];
    const g = new THREE.PlaneGeometry(1, 1, NA, NZ);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5;
      const t = p.getY(i) * 2 * (1 - folga * 0.35);
      const a = Math.PI * (u - 0.5);
      const l = Math.max(0, largo(t) - folga);
      // Por dentro, o fundo fica acima da linha da água: a do rio não aparece ali.
      const y0 = folga ? Math.max(quilha(t) + folga, CALADO_CANOA + 0.02 + folga * 0.3) : quilha(t);
      const h = borda(t) - y0 - cima;
      p.setXYZ(i, Math.sin(a) * l, y0 + (1 - Math.cos(a) ** 0.75) * h, t * longo);
    }
    g.computeVertexNormals();
    return g.toNonIndexed();
  };
  const l: THREE.BufferGeometry[] = [];
  l.push(naFase(pintar(casco(0, 0), '#7f5d3f', Tx.Madeira), (_x, _y, z) => (z / longo + 1) * 0.45));
  l.push(
    naFase(pintar(casco(0.05, 0), '#3a2a1e', Tx.Carvao), (_x, _y, z) => 1 + (1 - Math.abs(z / longo)) * 0.9),
  );
  l.push(
    naFase(pintar(casco(0.056, 0.012), '#8f6a45', Tx.Madeira), (_x, _y, z) => 2 + Math.abs(z / longo) * 0.7),
  );
  // A espessura da beirada, dos dois lados.
  for (const s of [-1, 1]) {
    const aneis: Anel[] = [];
    for (let k = 0; k <= 22; k++) {
      const t = (k / 22) * 1.96 - 0.98;
      aneis.push([s * Math.max(0.01, largo(t) - 0.025), borda(t), t * longo, 0.032, 0.026]);
    }
    l.push(naFase(pintar(tubo(aneis, 6), '#a07a50', Tx.Madeira), 2.6));
  }
  for (const z of [-0.75, 0.95])
    l.push(naFase(galho([-0.37, alto - 0.1, z], [0.37, alto - 0.1, z], 0.045, MADEIRA, z * 9, 7), 2.9));
  // O remo, deitado no fundo.
  l.push(naFase(galho([0.14, 0.16, -0.6], [0.17, 0.2, 0.75], 0.018, '#a88256', 5), 2.95));
  l.push(naFase(pintar(bola([0.175, 0.2, 0.95], [0.07, 0.014, 0.24], 8), '#a88256', Tx.Madeira), 2.95));
  // O tronco ainda inteiro, no começo: a casca numa das pontas.
  l.push(naFase(tora([0, 0.2, longo - 0.02], [0, 0.22, longo + 0.02], 0.02, 0.02), 0));
  return juntar(l);
}
