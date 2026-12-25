/**
 * As construções, peça por peça, na ordem em que são feitas (ver RECEITAS em shared/materiais.ts):
 * o número de cada peça é a etapa em que ela entra. Prontas ou pela metade, é o mesmo desenho.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, moldar, recortar, tubo, type Anel } from './formas';
import { Tx } from './materiais';
import { amarra, COBERTURA, galho, naFase, pedra, sorte, tora } from './pecas';

const VARA = '#7d5d3d';
const ESTEIO = '#75543a';
const PALHAS = ['#d0ad6c', '#c4a060', '#b89456', '#ab884d', '#a07f48'];

/** Volta completa em fração (0 na porta, crescendo com o ângulo). */
const volta = (x: number, z: number) => (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;

/** Chão batido do lado de dentro (na encosta, sem parede em volta, ele apareceria cortado). */
function chao(raio: number, fase: number, y = 0.07): THREE.BufferGeometry {
  return naFase(
    pintar(new THREE.CircleGeometry(raio, 22).rotateX(-Math.PI / 2).translate(0, y, 0), '#5b432e', Tx.Terra),
    fase,
  );
}

/** Cobertura esticada sobre varas: superfície de cone com dobras, aberta na frente. */
function lona(raio: number, altura: number, topo: number, abre: number, cor: string) {
  const g = new THREE.CylinderGeometry(topo, raio, altura, 27, 6, true, abre / 2, Math.PI * 2 - abre);
  moldar(g, (v) => {
    const a = Math.atan2(v.x, v.z);
    const h = v.y / altura + 0.5;
    const dobra = 1 + Math.sin(a * 7) * 0.035 + Math.sin(a * 13 + h * 4) * 0.02;
    v.x *= dobra;
    v.z *= dobra;
    if (h < 0.05) v.y += Math.abs(Math.sin(a * 9)) * 0.1;
  });
  g.translate(0, altura / 2, 0);
  g.computeVertexNormals();
  return pintar(g, cor, Tx.Couro, [Math.PI * raio * 1.5, altura]);
}

/** Tenda: varas amarradas no alto, cobertas de baixo para cima com o que houver. */
export function geoAbrigo(): THREE.BufferGeometry {
  const l = [chao(1.8, 2.5)];
  const varas = 10;
  for (let k = 0; k < varas; k++) {
    const a = (k / varas) * Math.PI * 2 + 0.32;
    l.push(
      naFase(
        galho(
          [Math.sin(a) * 2.02, -0.1, Math.cos(a) * 2.02],
          [-Math.sin(a) * 0.3, 2.95 + sorte(k) * 0.25, -Math.cos(a) * 0.3],
          0.05,
          VARA,
          k,
        ),
        // As três primeiras se apoiam umas nas outras; as demais completam a volta.
        ((k * 3) % varas) / varas,
      ),
    );
  }
  for (let k = 0; k < 3; k++) l.push(naFase(amarra(0, 2.5 + k * 0.07, 0, 0.22, k), 1 + k * 0.3));
  // Uma volta de varas finas segura a cobertura.
  const anel: Anel[] = [];
  for (let k = 0; k <= 20; k++) {
    const a = 0.45 + (k / 20) * (Math.PI * 2 - 0.9);
    anel.push([Math.sin(a) * 1.22, 1.0 + Math.sin(k) * 0.03, Math.cos(a) * 1.22, 0.03]);
  }
  l.push(naFase(pintar(tubo(anel, 4), VARA, Tx.Casca), 1.5));
  l.push(
    naFase(
      lona(2.12, 2.42, 0.3, 0.85, '#a57c56'),
      (x, y, z) => COBERTURA + 2 + Math.min(0.95, (y / 2.4) * 0.65 + volta(x, z) * 0.3),
    ),
  );
  for (let k = 0; k < 12; k++) {
    const a = 0.55 + (k / 11) * (Math.PI * 2 - 1.1);
    l.push(
      naFase(
        pedra(Math.sin(a) * 2.18, 0.06, Math.cos(a) * 2.18, 0.13 + sorte(k + 20) * 0.08, k),
        2.4 + k * 0.05,
      ),
    );
  }
  return juntar(l);
}

/** Camada redonda de palha, com a barra desfiada. */
function saiote(r0: number, r1: number, alto: number, y: number, cor: string, n: number) {
  const g = new THREE.CylinderGeometry(r0, r1, alto, 34, 3, true);
  moldar(g, (v) => {
    const a = Math.atan2(v.x, v.z);
    const barra = v.y < -alto * 0.45 ? 1 : 0;
    v.y -= barra * Math.abs(Math.sin(a * 17 + n)) * 0.16;
    const q = 1 + Math.sin(a * 23 + n * 2) * 0.018 + (barra ? Math.sin(a * 31) * 0.02 : 0);
    v.x *= q;
    v.z *= q;
  });
  g.translate(0, y - alto / 2, 0);
  g.computeVertexNormals();
  return pintar(g, cor, Tx.Palha, [Math.PI * 2 * r1, alto]);
}

/** Cabana redonda: esteios, parede de varas trançadas, barro por cima e telhado de palha. */
export function geoCabana(): THREE.BufferGeometry {
  const l = [chao(2.1, 1.8)];
  const porta = 0.42;
  const parede = (r: number, alto: number, amassa: number) => {
    const g = new THREE.CylinderGeometry(r - 0.07, r, alto, 32, 7, true, porta / 2, Math.PI * 2 - porta);
    moldar(g, (v) => {
      const q = 1 + Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 8) * amassa;
      v.x *= q;
      v.z *= q;
    });
    g.translate(0, alto / 2 - 0.02, 0);
    g.computeVertexNormals();
    return g;
  };
  // 0: esteios. Primeiro os grossos, depois os do meio.
  const estacas = 14;
  for (let k = 0; k < estacas; k++) {
    const a = porta / 2 + (k / (estacas - 1)) * (Math.PI * 2 - porta);
    const grosso = k % 3 === 0 || k === estacas - 1;
    l.push(
      naFase(
        galho(
          [Math.sin(a) * 2.2, -0.35, Math.cos(a) * 2.2],
          [Math.sin(a) * 2.13, 1.68, Math.cos(a) * 2.13],
          grosso ? 0.1 : 0.06,
          ESTEIO,
          k,
        ),
        (grosso ? 0 : 0.6) + (k / estacas) * 0.38,
      ),
    );
  }
  // 1: varas trançadas, de baixo para cima.
  l.push(
    naFase(
      pintar(parede(2.17, 1.62, 0.006), '#8a6844', Tx.Tranca, [13, 1.62]),
      (x, y, z) => 1 + Math.min(0.97, (y / 1.7) * 0.85 + volta(x, z) * 0.12),
    ),
  );
  // 2: barro, jogado aos punhados.
  l.push(
    naFase(
      pintar(parede(2.24, 1.75, 0.018), '#b08c64', Tx.Barro, [13, 1.75]),
      (x, y, z) => 2 + Math.min(0.97, volta(x, z) * 0.7 + (y / 1.8) * 0.2 + sorte(x * 9 + y * 31 + z) * 0.08),
    ),
  );
  // 3: caibros amarrados no alto.
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.1;
    l.push(
      naFase(
        galho(
          [Math.sin(a) * 2.45, 1.32, Math.cos(a) * 2.45],
          [-Math.sin(a) * 0.1, 3.55 + sorte(k) * 0.35, -Math.cos(a) * 0.1],
          0.05,
          VARA,
          k + 30,
        ),
        3 + (k / 12) * 0.7,
      ),
    );
  }
  for (let k = 0; k < 3; k++) l.push(naFase(amarra(0, 3.5 + k * 0.07, 0, 0.17, k), 3.75 + k * 0.08));
  // 4: palha, da beira para o alto, uma camada cobrindo a outra.
  for (let k = 0; k < 4; k++) {
    const r0 = 0.12 + k * 0.62;
    l.push(
      naFase(
        saiote(r0, r0 + 0.98, 0.9, 3.66 - k * 0.55, PALHAS[k], k),
        (x, _y, z) => COBERTURA + 4 + (3 - k) * 0.24 + volta(x, z) * 0.22,
      ),
    );
  }
  // Uma pele caída na entrada.
  const pele = new THREE.PlaneGeometry(0.5, 1.45, 4, 5);
  moldar(pele, (v) => void (v.z = Math.sin(v.x * 14) * 0.05));
  pele.translate(-0.27, 0.95, 2.26);
  pele.computeVertexNormals();
  l.push(naFase(pintar(pele, '#7a5a3d', Tx.Pelo, [0.5, 1.45]), 4.97));
  return juntar(l);
}

/** Água de telhado: palha em camadas, da beira até a cumeeira, com a barra desfiada. */
function aguaDeTelhado(
  larg: number,
  topo: number,
  beira: number,
  avanco: number,
  lado: number,
  etapa: number,
) {
  const l: THREE.BufferGeometry[] = [];
  const camadas = 5;
  for (let k = 0; k < camadas; k++) {
    const g = new THREE.PlaneGeometry(larg, 1, 40, 3);
    const t0 = Math.max(0, k / camadas - 0.02);
    const t1 = (k + 1.35) / camadas;
    moldar(g, (v) => {
      const h = 0.5 - v.y; // 0 em cima, 1 na barra
      const t = t0 + (t1 - t0) * h;
      const barra = h > 0.9 ? Math.abs(Math.sin(v.x * 13 + k * 2)) * 0.13 : 0;
      const tufo = Math.sin(v.x * 9 + k) * 0.025 + Math.sin(v.x * 23 + k * 3) * 0.015;
      v.set(
        v.x + Math.sin(k * 3 + v.x) * 0.03,
        topo + (beira - topo) * t - barra + tufo + 0.04 + h * 0.05,
        lado * (avanco * t + 0.02),
      );
    });
    g.computeVertexNormals();
    l.push(
      naFase(
        pintar(g, PALHAS[k], Tx.Palha, [larg, 0.9]),
        (x) =>
          COBERTURA +
          etapa +
          (lado > 0 ? 0 : 0.45) +
          (camadas - 1 - k) * 0.09 +
          ((x / larg + 0.5) % 1) * 0.08,
      ),
    );
  }
  return l;
}

/** Casa de barro: base de pedra, esteios, paredes trançadas e barreadas e telhado alto de palha. */
export function geoCasa(): THREE.BufferGeometry {
  const [mx, mz, alto] = [3.3, 2.15, 1.85]; // metade da largura, metade da fundura, altura da parede
  const porta = 0.5;
  const cume = 4.15;
  const l = [
    naFase(
      pintar(
        new THREE.PlaneGeometry(mx * 2, mz * 2).rotateX(-Math.PI / 2).translate(0, 0.06, 0),
        '#5b432e',
        Tx.Terra,
      ),
      2.6,
    ),
  ];
  // 0: fiada de pedras no pé da parede.
  const perimetro = mx * 4 + mz * 4;
  for (let fila = 0; fila < 2; fila++)
    for (let k = 0; k < 40; k++) {
      const t = ((k + fila * 0.5) / 40) * perimetro;
      let x: number;
      let z: number;
      if (t < mx * 2) [x, z] = [-mx + t, -mz];
      else if (t < mx * 2 + mz * 2) [x, z] = [mx, -mz + t - mx * 2];
      else if (t < mx * 4 + mz * 2) [x, z] = [mx - (t - mx * 2 - mz * 2), mz];
      else [x, z] = [-mx, mz - (t - mx * 4 - mz * 2)];
      if (z >= mz && Math.abs(x) < porta + 0.15) continue;
      const n = k + fila * 40;
      l.push(
        naFase(pedra(x, 0.04 + fila * 0.2, z, 0.23 + sorte(n) * 0.07 - fila * 0.03, n), (n / 80) * 0.98),
      );
    }
  // 1: esteios, os do canto primeiro; a verga e a cumeeira no fim.
  const esteios: [number, number, number][] = [
    [-mx, -mz, 0.12],
    [mx, -mz, 0.12],
    [-mx, mz, 0.12],
    [mx, mz, 0.12],
    [-porta, mz + 0.03, 0.1],
    [porta, mz + 0.03, 0.1],
    [-1.2, -mz, 0.08],
    [1.2, -mz, 0.08],
    [-2, mz, 0.08],
    [2, mz, 0.08],
  ];
  esteios.forEach(([x, z, r], k) =>
    l.push(naFase(tora([x, -0.5, z], [x, alto + 0.06, z], r, r * 0.9, 8, ESTEIO), 1 + k * 0.075)),
  );
  for (const s of [-1, 1])
    l.push(
      naFase(tora([s * mx, -0.5, 0], [s * mx, cume - 0.1, 0], 0.12, 0.1, 8, ESTEIO), s > 0 ? 1.8 : 1.76),
    );
  l.push(
    naFase(
      galho([-porta - 0.2, alto - 0.12, mz + 0.1], [porta + 0.2, alto - 0.1, mz + 0.1], 0.09, ESTEIO, 3),
      1.85,
    ),
    naFase(tora([-mx - 0.45, cume - 0.06, 0], [mx + 0.45, cume - 0.04, 0], 0.1, 0.09, 8, ESTEIO), 1.92),
  );
  // 2 e 3: paredes de varas trançadas e, por cima, o barro alisado com a mão, nunca reto.
  const parede = (larg: number, x: number, z: number, giro: number, n: number) => {
    const placa = (fundo: number, amassa: number, segs: number) => {
      const g = new THREE.BoxGeometry(larg, alto, fundo, Math.max(2, Math.round(larg * segs)), 7, 1);
      moldar(g, (v) => {
        v.z += Math.sin(v.x * 4.1 + n) * Math.cos(v.y * 3.3 + n) * amassa;
        v.y += v.y > 0.5 ? Math.sin(v.x * 3 + n) * 0.03 : 0;
      });
      g.rotateY(giro).translate(x, alto / 2, z);
      g.computeVertexNormals();
      return g;
    };
    const corre = (px: number, pz: number) => ((Math.abs(giro) > 0.1 ? pz : px) / larg + 0.5 + 1) % 1;
    l.push(
      naFase(
        pintar(placa(0.1, 0.01, 1.5), '#8a6844', Tx.Tranca),
        (px, py, pz) => 2 + Math.min(0.97, n * 0.18 + (py / alto) * 0.15 + corre(px, pz) * 0.03),
      ),
      naFase(
        pintar(placa(0.26, 0.045, 3), ['#b8956c', '#b18e66', '#bd9a72', '#ad8a62'][n % 4], Tx.Barro),
        (px, py, pz) =>
          3 +
          Math.min(
            0.97,
            n * 0.18 + corre(px, pz) * 0.1 + (py / alto) * 0.05 + sorte(px * 7 + py * 13) * 0.03,
          ),
      ),
    );
  };
  parede(mx * 2, 0, -mz, 0, 0);
  parede(mz * 2, -mx, 0, Math.PI / 2, 1);
  parede(mz * 2, mx, 0, Math.PI / 2, 2);
  parede(mx - porta, -(mx + porta) / 2, mz, 0, 3);
  parede(mx - porta, (mx + porta) / 2, mz, 0, 4);
  // Empenas (o triângulo de cima, dos lados), de varas trançadas.
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    const p = [s * mx, alto - 0.05, -mz, s * mx, alto - 0.05, mz, s * mx, cume - 0.15, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    l.push(naFase(pintar(g, '#80623f', Tx.Tranca), 2.95));
  }
  // 4: caibros e amarrações.
  for (let k = 0; k < 8; k++) {
    const x = -mx - 0.25 + (k / 7) * (mx * 2 + 0.5);
    for (const s of [-1, 1])
      l.push(
        naFase(
          galho(
            [x, 1.3, s * (mz + 0.66)],
            [x + 0.05, cume + 0.28, -s * 0.32],
            0.05,
            VARA,
            k + (s > 0 ? 9 : 0),
          ),
          4 + k * 0.1,
        ),
      );
    l.push(naFase(amarra(x, cume + 0.08, 0, 0.13, k).rotateZ(0), 4.1 + k * 0.1));
  }
  // 5: palha dos dois lados e a cumeeira por cima.
  for (const s of [-1, 1]) l.push(...aguaDeTelhado(mx * 2 + 1.1, cume, 1.5, mz + 0.75, s, 5));
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [-mx - 0.6, cume + 0.08, 0, 0.16],
            [0, cume + 0.05, 0.02, 0.18],
            [mx + 0.6, cume + 0.1, 0, 0.15],
          ],
          8,
        ),
        '#a98a50',
        Tx.Palha,
      ),
      COBERTURA + 5.95,
    ),
  );
  return juntar(l);
}

/** Celeiro: cesto grande de varas barreadas, no alto de estacas, com chapéu de palha e escada. */
export function geoCeleiro(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    l.push(
      naFase(tora([x * 1.35, -0.5, z * 1.35], [x * 1.15, 1.05, z * 1.15], 0.11, 0.1, 8, ESTEIO), k * 0.14),
      // Pedra chata em cima de cada estaca, para o rato não subir.
      naFase(
        pintar(bola([x * 1.15, 1.04, z * 1.15], [0.27, 0.05, 0.27], 8), '#9d968a', Tx.Pedra),
        0.86 + k * 0.02,
      ),
    );
  }
  for (let k = -4; k <= 4; k++) {
    const m = Math.sqrt(Math.max(0, 1.5 ** 2 - (k * 0.33) ** 2));
    l.push(naFase(galho([k * 0.33, 1.14, -m], [k * 0.33, 1.14, m], 0.085, VARA, k + 4), 1 + (k + 4) * 0.05));
  }
  const bojo = (raio: number) => {
    const g = new THREE.CylinderGeometry(raio, raio - 0.18, 1.7, 28, 8, true);
    moldar(g, (v) => {
      const q = 1 + Math.cos(v.y * 1.6) * 0.05 + Math.sin(v.y * 22) * 0.012;
      v.x *= q;
      v.z *= q;
    });
    g.translate(0, 2.05, 0);
    g.computeVertexNormals();
    return g;
  };
  l.push(
    naFase(
      pintar(bojo(1.32), '#8a6844', Tx.Tranca, [8.3, 1.7]),
      (x, y, z) => 1.45 + Math.min(0.5, ((y - 1.2) / 1.7) * 0.44 + volta(x, z) * 0.06),
    ),
    naFase(
      pintar(bojo(1.38), '#b3905f', Tx.Barro, [8.6, 1.7]),
      (x, y, z) => 2 + Math.min(0.96, volta(x, z) * 0.75 + ((y - 1.2) / 1.7) * 0.2),
    ),
  );
  for (const y of [1.45, 2.05, 2.65]) {
    const anel: Anel[] = [];
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      anel.push([Math.sin(a) * 1.44, y + Math.sin(k * 2) * 0.02, Math.cos(a) * 1.44, 0.04]);
    }
    l.push(naFase(pintar(tubo(anel, 4), VARA, Tx.Casca), 2.97));
  }
  // Janelinha por onde a comida entra.
  l.push(naFase(pintar(new THREE.PlaneGeometry(0.55, 0.6).translate(0, 2.25, 1.49), '#1d140d'), 2.98));
  for (let k = 0; k < 3; k++) {
    const r0 = 0.08 + k * 0.6;
    l.push(
      naFase(
        saiote(r0, r0 + 0.88, 0.87, 4.15 - k * 0.55, PALHAS[k], k + 7),
        (x, _y, z) => COBERTURA + 3 + (2 - k) * 0.3 + volta(x, z) * 0.28,
      ),
    );
  }
  // Escada encostada.
  const escada: THREE.BufferGeometry[] = [];
  for (const s of [-0.24, 0.24])
    escada.push(galho([s, -0.1, 2.35], [s, 2.1, 1.5], 0.05, VARA, s > 0 ? 1 : 2));
  for (let k = 0; k < 6; k++) {
    const t = 0.12 + k * 0.15;
    const [y, z] = [-0.1 + 2.2 * t, 2.35 - 0.85 * t];
    escada.push(galho([-0.27, y, z], [0.27, y, z], 0.035, VARA, k));
  }
  l.push(naFase(juntar(escada), 1.42));
  return juntar(l);
}

/** Tronco erguido, calçado com pedras, entalhado com três rostos e por fim pintado. */
export function geoTotem(): THREE.BufferGeometry {
  const mastro = tubo(
    [
      [0, -0.4, 0, 0.46],
      [0, 0.9, 0, 0.43],
      [0.02, 1.5, 0, 0.38],
      [0, 2.4, 0, 0.42],
      [0.01, 3.0, 0, 0.36],
      [0, 3.9, 0, 0.4],
      [0, 4.6, 0, 0.3],
      [0, 4.8, 0, 0.12],
    ],
    12,
  );
  const l = [naFase(pintar(mastro, '#a3744a', Tx.Madeira), 0)];
  const tinta = ['#a8371f', '#c8933a', '#a8371f'];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    l.push(naFase(pedra(Math.sin(a) * 0.65, 0.05, Math.cos(a) * 0.65, 0.22, k), 1 + k * 0.1));
  }
  [0.95, 2.35, 3.8].forEach((y, k) => {
    const e = 2 + k * 0.3;
    for (const s of [-1, 1])
      l.push(
        naFase(
          pintar(bola([s * 0.16, y + 0.2, 0.36], [0.11, 0.09, 0.06], 8), '#8a5f3a', Tx.Madeira),
          e + 0.05,
        ),
        naFase(pintar(bola([s * 0.16, y + 0.2, 0.41], [0.05, 0.05, 0.03], 6), '#1a120c'), e + 0.12),
        naFase(
          pintar(bola([s * 0.16, y + 0.2, 0.385], [0.1, 0.08, 0.05], 8), '#e8dcc0', Tx.Barro),
          3 + k * 0.2,
        ),
        naFase(
          galho([s * 0.05, y + 0.34, 0.41], [s * 0.3, y + 0.38, 0.32], 0.04, tinta[k], k),
          3.1 + k * 0.2,
        ),
      );
    const bico = (r: number): THREE.BufferGeometry =>
      tubo(
        [
          [0, y + 0.2, 0.38, 0.05 * r],
          [0, y - 0.02, k === 2 ? 0.75 : 0.5, 0.08 * r],
          [0, y - 0.1, k === 2 ? 0.85 : 0.42, 0.03 * r],
        ],
        6,
      );
    const faixa = tubo(
      [
        [0, y - 0.5, 0, 0.45],
        [0, y - 0.6, 0, 0.45],
      ],
      12,
    );
    l.push(
      naFase(pintar(bico(1), '#8a5f3a', Tx.Madeira), e + 0.2),
      naFase(pintar(bico(1.15), tinta[k], Tx.Barro), 3.15 + k * 0.2),
      naFase(pintar(bola([0, y - 0.22, 0.37], [0.2, 0.06, 0.07], 8), '#2a150f'), e + 0.25),
      naFase(pintar(faixa, tinta[(k + 1) % 3], Tx.Barro), 3.5 + k * 0.15),
    );
  });
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const asa = (r: number, cor: string, tx: Tx) =>
        pintar(
          tubo(
            [
              [s * 0.3, 4.2 - k * 0.13, 0, r],
              [s * (1.35 - k * 0.2), 4.55 - k * 0.3, -0.05, r * 0.7],
            ],
            6,
          ),
          cor,
          tx,
        );
      l.push(naFase(asa(0.065, '#8a5f3a', Tx.Madeira), 2.9 + k * 0.02));
      if (k % 2) l.push(naFase(asa(0.072, '#a8371f', Tx.Barro), 3.9 + k * 0.02));
    }
  return juntar(l);
}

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
