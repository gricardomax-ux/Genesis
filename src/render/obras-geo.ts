/**
 * Jangada e forno, na ordem em que são feitos (ver RECEITAS em shared/materiais.ts): o número de cada
 * peça é a etapa em que ela entra. Prontas ou pela metade, é o mesmo desenho.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, moldar, recortar, tubo, type Anel } from './formas';
import { Tx } from './materiais';
import { galho, naFase, pedra, sorte, tora } from './pecas';

const VARA = '#7d5d3d';
/** Volta completa em fração (0 na porta, crescendo com o ângulo). */
const volta = (x: number, z: number) => (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;

/**
 * Jangada: seis troncos lado a lado, travessas em cima e cipó dando a volta em cada cruzamento. O
 * comprido vai na direção de z; a água fica na altura CALADO_JANGADA.
 */
export function geoJangada(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const passo = 0.31;
  for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * passo;
    // Os do meio são mais compridos: a frente fica em bico.
    const meio = 1.62 - Math.abs(k - 2.5) * 0.13 + sorte(k) * 0.08;
    const r = 0.145 + sorte(k + 3) * 0.02;
    l.push(
      naFase(
        tora(
          [x, 0.16, -1.45 - sorte(k + 6) * 0.12],
          [x, 0.17, meio],
          r,
          r * 0.93,
          9,
          k % 2 ? '#7d5b3e' : '#8a684a',
        ),
        k / 6,
      ),
    );
  }
  const travessas = [-1.1, -0.35, 0.4, 1.1];
  travessas.forEach((z, k) =>
    l.push(naFase(galho([-0.95, 0.33, z], [0.95, 0.335, z + 0.04], 0.05, VARA, k + 2), 1 + k * 0.2)),
  );
  travessas.forEach((z, k) => {
    for (let n = 0; n < 6; n++) {
      const x = (n - 2.5) * passo;
      const f = 2 + (k * 6 + n) / 25;
      // Um laço por cima da travessa e outro abraçando o tronco.
      const laco = new THREE.TorusGeometry(0.075, 0.021, 5, 9).rotateY(Math.PI / 2 + (n % 2 ? 0.5 : -0.5));
      l.push(naFase(pintar(laco.translate(x, 0.33, z + 0.02), '#b79a5f', Tx.Corda, [0.6, 0.06]), f));
    }
  });
  // Peles e o cesto do peixe vão atrás.
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [0.38, 0.33, -0.75, 0.15],
            [0.38, 0.45, -0.75, 0.2],
            [0.38, 0.56, -0.75, 0.19],
          ],
          10,
        ),
        '#a57e4f',
        Tx.Tranca,
      ),
      2.98,
    ),
  );
  return juntar(l);
}
export const CALADO_JANGADA = 0.12;

/** Forno de barro: anel de pedras, cúpula de barro erguida em rolos, boca na frente e chaminé no alto. */
export function geoForno(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const [raio, alto] = [0.82, 1.35];
  const [COLUNAS, ROLOS] = [48, 22];
  /** Abertura da boca em volta de +z, na altura y. */
  const naBoca = (x: number, y: number, z: number) =>
    z > 0 && Math.abs(x) < 0.27 * Math.sqrt(Math.max(0, 1 - (y / 0.62) ** 2));
  for (let k = 0; k < 11; k++) {
    const a = ((k + 0.9) / 11.8) * Math.PI * 2;
    l.push(naFase(pedra(Math.sin(a) * 0.93, 0.08, Math.cos(a) * 0.93, 0.2 + sorte(k) * 0.05, k), k / 11));
  }
  // Laje da entrada, por onde o cobre escorre.
  l.push(naFase(pintar(bola([0, 0.03, 1.02], [0.36, 0.06, 0.3], 9), '#8d877b', Tx.Pedra), 0.95));
  const cupula = (folga: number, fecha: number) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, COLUNAS, ROLOS, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) + 0.5;
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const r =
        (raio + folga) *
        (1 - fecha * h ** 2.3) *
        (1 + Math.sin(a * 5 + h * 7) * 0.012 + Math.sin(h * 40) * 0.008);
      p.setXYZ(i, Math.sin(a) * r, h * alto, Math.cos(a) * r);
    }
    g.computeVertexNormals();
    return recortar(g.toNonIndexed(), (x, y, z) => !naBoca(x, y, z));
  };
  /** Sobe rolo por rolo, e cada rolo dá a volta aos punhados. */
  const rolo = (y: number) => Math.floor((y / alto) * ROLOS) / ROLOS;
  const giro = (x: number, z: number) => Math.floor(volta(x, z) * 12) / 12;
  const casca = cupula(0, 0.74);
  l.push(naFase(pintar(casca, '#8a5c3c', Tx.Barro), (x, y, z) => 1 + (rolo(y) + giro(x, z) / ROLOS) * 0.97));
  const reboco = cupula(0.05, 0.72);
  l.push(naFase(pintar(reboco, '#a9774d', Tx.Barro), (x, y, z) => 2 + giro(x, z) * 0.7 + rolo(y) * 0.2));
  // Beiço de barro em volta da boca, fuligem por dentro e na chaminé.
  const beico: Anel[] = [];
  for (let k = 0; k <= 12; k++) {
    const a = (k / 12) * Math.PI;
    const [x, y] = [Math.cos(a) * 0.29, Math.sin(a) * 0.64];
    beico.push([
      x,
      y,
      Math.sqrt(Math.max(0, (raio * (1 - 0.72 * (y / alto) ** 2.3) + 0.05) ** 2 - x * x)),
      0.055,
    ]);
  }
  l.push(naFase(pintar(tubo(beico, 7), '#94633f', Tx.Barro), 2.93));
  const fundo = new THREE.CylinderGeometry(0.2, 0.62, 1.1, 14, 1, true).toNonIndexed().translate(0, 0.56, 0);
  l.push(naFase(pintar(fundo, '#120c09', Tx.Terra), 1.98));
  l.push(naFase(pintar(bola([0, 0.03, 0.2], [0.55, 0.05, 0.6], 10), '#1c1614', Tx.Carvao), 1.98));
  const bocal = new THREE.TorusGeometry(0.25, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0, alto, 0);
  l.push(naFase(pintar(bocal, '#5e4330', Tx.Barro), 2.96));
  return juntar(l);
}

/** Lugar de cada coisa pronta na esteira: três fileiras, a mais nova atrás. */
const NA_ESTEIRA = (k: number): [number, number] => [((k % 3) - 1) * 0.5, 0.3 - Math.floor(k / 3) * 0.32];

/** Vaso torneado à mão: `perfil` = [altura, raio] de baixo para cima; a boca fica aberta. */
function vaso(x: number, z: number, perfil: [number, number][], n: number): THREE.BufferGeometry {
  const pontos = perfil.map(([y, r]) => new THREE.Vector2(r, y));
  // Volta por dentro, para se ver que é oco.
  const [topo, raio] = perfil[perfil.length - 1];
  pontos.push(new THREE.Vector2(raio * 0.84, topo - 0.005), new THREE.Vector2(raio * 0.8, topo * 0.45));
  pontos.push(new THREE.Vector2(0.001, topo * 0.4));
  const g = new THREE.LatheGeometry(pontos, 14).toNonIndexed();
  moldar(g, (v) => {
    const a = Math.atan2(v.x, v.z);
    const t = 1 + Math.sin(a * 2 + n) * 0.025;
    v.x *= t;
    v.z *= t;
  });
  g.computeVertexNormals();
  return g.rotateY(n).translate(x, 0.02, z);
}

/** Uma coisa pronta de cada bem (na ordem de Bem), a de número k. */
const PRONTAS: ((k: number) => THREE.BufferGeometry[])[] = [
  // Machado de pedra amarrado num cabo, ou uma lâmina solta.
  (k) => {
    const [x, z] = NA_ESTEIRA(k);
    const lamina = (lx: number, lz: number, t: number) => {
      const g = bola([0, 0, 0], [0.055 * t, 0.018, 0.1 * t], 7);
      moldar(g, (v) => void (v.x *= 1 - v.z * 4.5));
      return pintar(
        g.rotateY(0.5 + k).translate(lx, 0.045, lz),
        ['#5d5a55', '#77706a', '#4a4743'][k % 3],
        Tx.Silex,
      );
    };
    if (k % 3 === 2) return [lamina(x - 0.08, z, 1.1), lamina(x + 0.09, z + 0.05, 0.9)];
    return [
      galho([x - 0.2, 0.05, z - 0.05], [x + 0.2, 0.05, z + 0.06], 0.017, '#8a6844', k),
      pintar(bola([x + 0.17, 0.055, z + 0.05], [0.04, 0.026, 0.085], 7), '#66615a', Tx.Silex),
      pintar(bola([x + 0.17, 0.055, z + 0.05], [0.03, 0.034, 0.028], 6), '#b79a5f', Tx.Corda),
    ];
  },
  (k) => {
    const [x, z] = NA_ESTEIRA(k);
    const t = 0.85 + sorte(k + 3) * 0.35;
    const perfil: [number, number][] = [
      [0, 0.06 * t],
      [0.03 * t, 0.095 * t],
      [0.11 * t, 0.14 * t],
      [0.19 * t, 0.12 * t],
      [0.23 * t, 0.075 * t],
      [0.27 * t, 0.09 * t],
    ];
    return [pintar(vaso(x, z, perfil, k), ['#a8623e', '#96543a', '#b57048'][k % 3], Tx.Barro)];
  },
  (k) => {
    const [x, z] = NA_ESTEIRA(k);
    const t = 0.9 + sorte(k + 8) * 0.3;
    const perfil: [number, number][] = [
      [0, 0.1 * t],
      [0.02, 0.115 * t],
      [0.12 * t, 0.15 * t],
      [0.2 * t, 0.16 * t],
    ];
    const alca = new THREE.TorusGeometry(0.14 * t, 0.012, 5, 12, Math.PI).toNonIndexed();
    return [
      pintar(vaso(x, z, perfil, k), '#b18a55', Tx.Tranca),
      pintar(alca.rotateY(k * 0.9).translate(x, 0.2 * t + 0.02, z), '#94703f', Tx.Corda),
    ];
  },
  // Peles costuradas, dobradas uma sobre a outra.
  (k) => {
    const [x, z] = [((k % 2) - 0.5) * 0.62, 0.12 - (k % 4 > 1 ? 0.34 : 0)];
    // Achatada e de cantos moles, com uma dobra no meio.
    const g = bola([0, 0, 0], [0.27, 0.045, 0.17], 14);
    moldar(g, (v) => {
      const canto = 1 + Math.abs(v.x * v.z) * 9;
      v.x *= canto;
      v.z *= canto;
      v.y +=
        Math.sin(v.x * 14 + k * 2) * 0.007 +
        Math.sin(v.z * 19 + k) * 0.005 -
        Math.exp(-v.x * v.x * 900) * 0.012;
    });
    g.rotateY((sorte(k) - 0.5) * 0.3).translate(x, 0.07 + Math.floor(k / 4) * 0.075, z);
    return [pintar(g, ['#8b6440', '#75512f', '#9a7650', '#6b4c30'][k % 4], Tx.Couro)];
  },
  (k) => {
    const [x, z] = NA_ESTEIRA(k);
    const g = bola([0, 0, 0], [0.035, 0.012, 0.16], 8);
    moldar(g, (v) => void (v.x *= 1.1 - v.z * 3));
    return [
      pintar(g.rotateY(0.3 + k * 0.4).translate(x, 0.05, z), '#8f5636', Tx.Metal),
      galho([x - 0.03, 0.045, z - 0.24], [x - 0.01, 0.045, z - 0.1], 0.018, '#7d5b3e', k),
    ];
  },
];

/** O que fica do lado de quem trabalha, conforme o ofício. */
const DO_LADO: (() => THREE.BufferGeometry[])[] = [
  () => [
    pedra(0.68, 0.06, -0.42, 0.11, 3),
    pedra(0.5, 0.05, -0.55, 0.07, 9),
    ...Array.from({ length: 7 }, (_, k) =>
      pintar(
        bola([0.35 + sorte(k) * 0.4, 0.025, -0.35 - sorte(k + 9) * 0.25], [0.03, 0.008, 0.02], 4),
        '#6a655e',
        Tx.Silex,
      ),
    ),
  ],
  () => [
    pintar(bola([0.66, 0.07, -0.42], [0.17, 0.11, 0.15], 9), '#8a5c3c', Tx.Barro),
    pintar(bola([0.4, 0.04, -0.5], [0.06, 0.05, 0.06], 7), '#8a5c3c', Tx.Barro),
  ],
  () =>
    Array.from({ length: 12 }, (_, k) =>
      galho(
        [0.45 + sorte(k) * 0.12, 0.03 + (k % 3) * 0.02, -0.62],
        [0.6 + sorte(k + 5) * 0.14, 0.03 + (k % 3) * 0.02, -0.12],
        0.008,
        '#c2a566',
        k,
        4,
      ),
    ),
  () => [
    pintar(bola([0.66, 0.05, -0.4], [0.2, 0.04, 0.17], 9), '#a98a63', Tx.Couro),
    galho([0.4, 0.04, -0.5], [0.5, 0.04, -0.42], 0.007, '#e6dbc0', 2, 4),
  ],
  () => [pedra(0.64, 0.08, -0.42, 0.15, 5), pedra(0.42, 0.05, -0.52, 0.06, 7)],
];

/** Esteira de palha com o que o artesão tem pronto: uma forma para cada bem que se guarda. */
export function geometriasEsteira(): THREE.BufferGeometry[] {
  return PRONTAS.map((pronta, b) => {
    const chao = new THREE.PlaneGeometry(1.75, 1.35, 10, 8).rotateX(-Math.PI / 2).toNonIndexed();
    moldar(chao, (v) => {
      // Beirada desfiada: nenhuma esteira sai com os lados retos.
      v.x += Math.sin(v.z * 17 + b) * 0.018;
      v.z += Math.sin(v.x * 13 + b * 2) * 0.02;
      v.y = 0.02 + Math.sin(v.x * 6 + v.z * 3) * 0.006 + (Math.abs(v.x) > 0.8 ? 0.012 : 0);
    });
    chao.computeVertexNormals();
    const l = [naFase(pintar(chao, '#98845a', Tx.Tranca, [3.6, 2.8]), -1)];
    for (const g of DO_LADO[b]()) l.push(naFase(g.index ? g.toNonIndexed() : g, -1));
    for (let k = 0; k < 9; k++) for (const g of pronta(k)) l.push(naFase(g.index ? g.toNonIndexed() : g, k));
    return juntar(l);
  });
}
