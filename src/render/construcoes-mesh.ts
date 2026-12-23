import * as THREE from 'three';
import { geometriaCria } from './animais-mesh';
import { bola, juntar, moldar, tubo, type Anel } from './formas';
import { AMBIENTE, materialNatural, RUIDO } from './texturas';
import { pintar } from './cenario-mesh';

const CAP = 400;
/** Campos por construção (igual a CAMPOS_CONSTRUCAO na simulação): tipo, x, z, valor, rot, grupo. */
const CAMPOS = 6;

// Tipos (mesma ordem de TipoConstrucao na simulação).
const FOGUEIRA = 0;
const CERCA = 3;
const PINTURA = 5;
const PILHA = 6;
const ROCA = 9;
const CURRAL = 10;
const CASA = 11;
const N_TIPOS = 13;
/** Construções baixas, que se deitam na inclinação do terreno (pilha, corpo, túmulo, roça, curral). */
const DEITADAS = new Set([6, 7, 8]);
/** Metade da largura e da fundura de uma roça (m). */
const MEIA_ROCA = { meiaLargura: 3.1, meiaFundura: 2.35 };

/** Sorteio fixo pelo índice (só enfeite): sempre as mesmas construções. */
const sorte = (n: number): number => {
  const h = Math.sin(n * 78.233 + 3.1) * 43758.5453;
  return h - Math.floor(h);
};

/** Galho torto de um ponto a outro. */
function galho(
  a: [number, number, number],
  b: [number, number, number],
  r: number,
  cor: string,
  n = 0,
): THREE.BufferGeometry {
  const j = (k: number) => (sorte(n * 7 + k) - 0.5) * r * 2.2;
  const meio: Anel = [(a[0] + b[0]) / 2 + j(1), (a[1] + b[1]) / 2 + j(2), (a[2] + b[2]) / 2 + j(3), r * 0.92];
  return pintar(tubo([[...a, r] as Anel, meio, [...b, r * 0.7] as Anel], 6), cor);
}

function pedra(x: number, y: number, z: number, r: number, n: number): THREE.BufferGeometry {
  const g = bola([0, 0, 0], [r, r * 0.75, r * 0.9], 7);
  moldar(g, (v) => void v.multiplyScalar(1 + Math.sin(v.x * 31 + n) * Math.cos(v.z * 27 + n) * 0.16));
  g.rotateY(n * 1.7).translate(x, y, z);
  return pintar(g, ['#7b766d', '#6a665f', '#8a847a'][n % 3]);
}

/** Pele esticada: superfície de cone com dobras, aberta na frente (ângulo 0 = +z). */
function couro(raio: number, altura: number, topo: number, abre: number, cor: string) {
  const g = new THREE.CylinderGeometry(topo, raio, altura, 26, 5, true, abre / 2, Math.PI * 2 - abre);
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
  return pintar(g, cor);
}

function geoFogueira(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    l.push(
      galho(
        [Math.sin(a) * 0.52, 0.05, Math.cos(a) * 0.52],
        [Math.sin(a + 2.8) * 0.1, 0.42, Math.cos(a + 2.8) * 0.1],
        0.055,
        k % 2 ? '#3a271a' : '#241811',
        k,
      ),
    );
  }
  l.push(pintar(bola([0, 0, 0], [0.55, 0.07, 0.55], 10), '#1b1613')); // cinza e carvão
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    l.push(pedra(Math.sin(a) * 0.74, 0.06, Math.cos(a) * 0.74, 0.14 + sorte(k) * 0.06, k));
  }
  return juntar(l);
}

/** Tenda de peles sobre varas amarradas no alto. */
function geoAbrigo(): THREE.BufferGeometry {
  const l = [couro(1.95, 2.35, 0.22, 0.85, '#8a6544')];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.35;
    l.push(
      galho(
        [Math.sin(a) * 2.02, -0.1, Math.cos(a) * 2.02],
        [-Math.sin(a) * 0.3, 2.95 + sorte(k) * 0.25, -Math.cos(a) * 0.3],
        0.045,
        '#5d4128',
        k,
      ),
    );
  }
  // Remendos de outra pele e pedras segurando a barra.
  for (let k = 0; k < 12; k++) {
    const a = 0.55 + (k / 11) * (Math.PI * 2 - 1.1);
    l.push(pedra(Math.sin(a) * 2.0, 0.06, Math.cos(a) * 2.0, 0.13 + sorte(k + 20) * 0.08, k));
  }
  return juntar(l);
}

/** Cabana redonda: parede de galhos trançados com barro, telhado de palha em camadas. */
function geoCabana(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const porta = 0.42;
  const parede = new THREE.CylinderGeometry(2.12, 2.2, 1.75, 30, 4, true, porta / 2, Math.PI * 2 - porta);
  moldar(parede, (v) => {
    const q = 1 + Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 8) * 0.018;
    v.x *= q;
    v.z *= q;
  });
  parede.translate(0, 0.86, 0);
  parede.computeVertexNormals();
  l.push(pintar(parede, '#927354'));
  const estacas = 20;
  for (let k = 0; k < estacas; k++) {
    const a = porta / 2 + (k / (estacas - 1)) * (Math.PI * 2 - porta);
    l.push(
      galho(
        [Math.sin(a) * 2.24, -0.2, Math.cos(a) * 2.24],
        [Math.sin(a) * 2.15, 1.55, Math.cos(a) * 2.15],
        k === 0 || k === estacas - 1 ? 0.09 : 0.055,
        '#54391f',
        k,
      ),
    );
  }
  // Varas trançadas dando a volta.
  for (const [y, r] of [
    [0.45, 2.24],
    [1.05, 2.22],
  ]) {
    const anel: Anel[] = [];
    for (let k = 0; k <= 26; k++) {
      const a = porta / 2 + (k / 26) * (Math.PI * 2 - porta);
      const q = r + (k % 2 ? 0.05 : -0.02);
      anel.push([Math.sin(a) * q, y + Math.sin(k) * 0.03, Math.cos(a) * q, 0.035]);
    }
    l.push(pintar(tubo(anel, 4), '#6b4c2c'));
  }
  // Palha: camadas de cima para baixo, cada uma com a barra desfiada.
  const palhas = ['#b0925a', '#a3854e', '#96794a', '#8b6f43'];
  for (let k = 0; k < 4; k++) {
    const r0 = 0.12 + k * 0.62;
    const r1 = r0 + 0.98;
    const y1 = 3.62 - k * 0.55;
    const g = new THREE.CylinderGeometry(r0, r1, 0.88, 34, 2, true);
    moldar(g, (v) => {
      const a = Math.atan2(v.x, v.z);
      const barra = v.y < -0.4 ? 1 : 0;
      v.y -= barra * Math.abs(Math.sin(a * 17 + k)) * 0.16;
      const q = 1 + Math.sin(a * 23 + k * 2) * 0.018;
      v.x *= q;
      v.z *= q;
    });
    g.translate(0, y1 - 0.44, 0);
    g.computeVertexNormals();
    l.push(pintar(g, palhas[k]));
  }
  l.push(
    galho([-0.14, 3.4, 0], [0.12, 4.05, 0.05], 0.05, '#54391f', 1),
    galho([0.14, 3.4, 0], [-0.12, 4.0, -0.05], 0.05, '#54391f', 2),
  );
  // Escuro lá dentro e uma pele caída na entrada.
  l.push(pintar(new THREE.CircleGeometry(2.1, 20).rotateX(-Math.PI / 2).translate(0, 0.07, 0), '#2a1d13'));
  const pele = new THREE.PlaneGeometry(0.5, 1.45, 4, 5);
  moldar(pele, (v) => void (v.z = Math.sin(v.x * 14) * 0.05));
  pele.translate(-0.27, 0.95, 2.2);
  pele.computeVertexNormals();
  l.push(pintar(pele, '#5f452f'));
  return juntar(l);
}

/** Água de telhado: palha em camadas, da cumeeira até a beira, com a barra desfiada. */
function aguaDeTelhado(larg: number, topo: number, beira: number, avanco: number, lado: number) {
  const l: THREE.BufferGeometry[] = [];
  const camadas = 5;
  const tons = ['#b3955c', '#a78a53', '#9c804c', '#917546', '#866b40'];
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
    l.push(pintar(g, tons[k]));
  }
  return l;
}

/** Casa de barro: parede grossa sobre base de pedra, esteios à mostra e telhado alto de palha. */
function geoCasa(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const [mx, mz, alto] = [3.3, 2.15, 1.85]; // metade da largura, metade da fundura, altura da parede
  const porta = 0.5;
  const parede = (larg: number, x: number, z: number, giro: number, n: number) => {
    const g = new THREE.BoxGeometry(larg, alto, 0.26, Math.max(2, Math.round(larg * 3)), 6, 1);
    // Barro alisado com a mão: ondulado, nunca reto.
    moldar(g, (v) => {
      v.z += Math.sin(v.x * 4.1 + n) * Math.cos(v.y * 3.3 + n) * 0.045;
      v.y += v.y > 0.5 ? Math.sin(v.x * 3 + n) * 0.03 : 0;
    });
    g.rotateY(giro).translate(x, alto / 2, z);
    g.computeVertexNormals();
    l.push(pintar(g, ['#a98a63', '#a2835d', '#ad8e68', '#9f805a'][n % 4]));
  };
  parede(mx * 2, 0, -mz, 0, 0);
  parede(mx - porta, -(mx + porta) / 2, mz, 0, 1);
  parede(mx - porta, (mx + porta) / 2, mz, 0, 2);
  parede(mz * 2, -mx, 0, Math.PI / 2, 3);
  parede(mz * 2, mx, 0, Math.PI / 2, 1);
  // Empenas (o triângulo de cima, dos lados), de varas trançadas.
  const cume = 4.15;
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    const p = [s * mx, alto - 0.05, -mz, s * mx, alto - 0.05, mz, s * mx, cume - 0.15, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    g.setIndex([0, 1, 2]);
    g.computeVertexNormals();
    l.push(pintar(g, '#7d6040'));
    for (let k = 1; k < 5; k++) {
      const z = -mz + (k / 5) * mz * 2;
      const h = alto + (cume - alto - 0.2) * (1 - Math.abs(z) / mz);
      l.push(galho([s * (mx + 0.04), alto - 0.1, z], [s * (mx + 0.04), h, z], 0.05, '#5d4126', k));
    }
  }
  // Esteios nos cantos e na porta, e a verga.
  for (const [x, z] of [
    [-mx, -mz],
    [mx, -mz],
    [-mx, mz],
    [mx, mz],
    [-porta, mz + 0.05],
    [porta, mz + 0.05],
  ])
    l.push(galho([x, -0.5, z], [x, alto + 0.06, z], 0.11, '#54391f', x + z));
  l.push(
    galho([-porta - 0.2, alto - 0.12, mz + 0.1], [porta + 0.2, alto - 0.1, mz + 0.1], 0.09, '#54391f', 3),
  );
  // Fiada de pedras no pé da parede.
  for (let k = 0; k < 34; k++) {
    const t = (k / 34) * (mx * 4 + mz * 4);
    let x: number;
    let z: number;
    if (t < mx * 2) [x, z] = [-mx + t, -mz - 0.16];
    else if (t < mx * 2 + mz * 2) [x, z] = [mx + 0.16, -mz + t - mx * 2];
    else if (t < mx * 4 + mz * 2) [x, z] = [mx - (t - mx * 2 - mz * 2), mz + 0.16];
    else [x, z] = [-mx - 0.16, mz - (t - mx * 4 - mz * 2)];
    if (z > mz && Math.abs(x) < porta + 0.15) continue;
    l.push(pedra(x, 0.08, z, 0.2 + sorte(k) * 0.09, k));
  }
  for (const s of [-1, 1]) l.push(...aguaDeTelhado(mx * 2 + 1.1, cume, 1.5, mz + 0.75, s));
  // Cumeeira amarrada com varas cruzadas.
  l.push(galho([-mx - 0.6, cume + 0.08, 0], [mx + 0.6, cume + 0.1, 0], 0.13, '#8b6f43', 5));
  for (let k = 0; k < 6; k++) {
    const x = -mx + 0.2 + (k / 5) * (mx * 2 - 0.4);
    l.push(
      galho([x, cume - 0.45, 0.55], [x + 0.05, cume + 0.38, -0.18], 0.045, '#54391f', k),
      galho([x, cume - 0.45, -0.55], [x - 0.05, cume + 0.38, 0.18], 0.045, '#54391f', k + 9),
    );
  }
  // Escuro lá dentro.
  l.push(
    pintar(new THREE.PlaneGeometry(mx * 2, mz * 2).rotateX(-Math.PI / 2).translate(0, 0.06, 0), '#2a1d13'),
  );
  return juntar(l);
}

/** Celeiro: cesto grande de varas barreadas, no alto de estacas, com chapéu de palha e escada. */
function geoCeleiro(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    l.push(galho([x * 1.35, -0.5, z * 1.35], [x * 1.15, 1.05, z * 1.15], 0.1, '#54391f', k));
    // Pedra chata em cima de cada estaca, para o rato não subir.
    l.push(pintar(bola([x * 1.15, 1.04, z * 1.15], [0.27, 0.05, 0.27], 8), '#8a847a'));
  }
  for (let k = -4; k <= 4; k++) {
    const m = Math.sqrt(Math.max(0, 1.5 ** 2 - (k * 0.33) ** 2));
    l.push(galho([k * 0.33, 1.14, -m], [k * 0.33, 1.14, m], 0.085, '#6b4c2c', k + 4));
  }
  const bojo = new THREE.CylinderGeometry(1.38, 1.2, 1.7, 28, 8, true);
  moldar(bojo, (v) => {
    const q = 1 + Math.cos(v.y * 1.6) * 0.05 + Math.sin(v.y * 22) * 0.012;
    v.x *= q;
    v.z *= q;
  });
  bojo.translate(0, 2.05, 0);
  bojo.computeVertexNormals();
  l.push(pintar(bojo, '#a4855c'));
  for (const y of [1.45, 2.05, 2.65]) {
    const anel: Anel[] = [];
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      anel.push([Math.sin(a) * 1.42, y + Math.sin(k * 2) * 0.02, Math.cos(a) * 1.42, 0.04]);
    }
    l.push(pintar(tubo(anel, 4), '#6b4c2c'));
  }
  // Janelinha por onde a comida entra.
  l.push(pintar(new THREE.PlaneGeometry(0.55, 0.6).translate(0, 2.25, 1.47), '#1d140d'));
  const palhas = ['#b3955c', '#a28650', '#8f7445'];
  for (let k = 0; k < 3; k++) {
    const r0 = 0.08 + k * 0.6;
    const g = new THREE.CylinderGeometry(r0, r0 + 0.88, 0.85, 30, 2, true);
    moldar(g, (v) => {
      const a = Math.atan2(v.x, v.z);
      if (v.y < -0.3) v.y -= Math.abs(Math.sin(a * 15 + k)) * 0.14;
    });
    g.translate(0, 4.15 - k * 0.55 - 0.42, 0);
    g.computeVertexNormals();
    l.push(pintar(g, palhas[k]));
  }
  // Escada encostada.
  for (const s of [-0.24, 0.24])
    l.push(galho([s, -0.1, 2.35], [s, 2.1, 1.5], 0.05, '#76552f', s > 0 ? 1 : 2));
  for (let k = 0; k < 6; k++) {
    const t = 0.12 + k * 0.15;
    const [y, z] = [-0.1 + 2.2 * t, 2.35 - 0.85 * t];
    l.push(galho([-0.27, y, z], [0.27, y, z], 0.035, '#76552f', k));
  }
  return juntar(l);
}

/**
 * Cercas não são uma peça só: cada mourão é fincado na altura do chão onde está, e as varas vão
 * inclinadas de um mourão ao outro. Assim acompanham qualquer morro.
 */
interface Cercado {
  raio: number;
  /** Quantos mourões dariam a volta inteira. */
  n: number;
  /** Mourões que faltam na porteira. */
  porteira: number;
  alto: number;
  grosso: number;
  /** Altura de cada vara. */
  varas: number[];
}
const CERCADOS: Record<number, Cercado> = {
  [CERCA]: { raio: 18, n: 60, porteira: 2, alto: 1.4, grosso: 1.1, varas: [0.5, 1.0] },
  [CURRAL]: { raio: 4, n: 18, porteira: 0, alto: 1.25, grosso: 1, varas: [0.35, 0.7, 1.0] },
};
/** Espaço (m) que cada tipo pede na linha de uma cerca: abrigo, cabana, totem, túmulo, roça, curral, casa, celeiro. */
const LARGURA: Record<number, number> = { 1: 2.6, 2: 3.4, 4: 1, 8: 1.5, 9: 4, 10: 4.6, 11: 4.6, 12: 2.4 };
/** Quanto cada mourão entra na terra (m). */
const FUNDO = 0.6;
/** Atributos com a altura do chão debaixo de cada roça (ver materialNatural). */
const FILAS = ['chaoA', 'chaoB', 'chaoC'];

/** Tronco entalhado com três rostos, asas e tinta gasta. */
function geoTotem(): THREE.BufferGeometry {
  const l = [
    pintar(
      tubo(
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
      ),
      '#7a5230',
    ),
  ];
  const tinta = ['#8f3322', '#b98a35', '#8f3322'];
  [0.95, 2.35, 3.8].forEach((y, k) => {
    for (const s of [-1, 1]) {
      l.push(
        pintar(bola([s * 0.16, y + 0.2, 0.36], [0.1, 0.08, 0.06], 8), '#e0d2b0'),
        pintar(bola([s * 0.16, y + 0.2, 0.41], [0.045, 0.045, 0.03], 6), '#1a120c'),
        galho([s * 0.05, y + 0.34, 0.41], [s * 0.3, y + 0.38, 0.32], 0.04, tinta[k], k),
      );
    }
    l.push(
      pintar(
        tubo(
          [
            [0, y + 0.2, 0.38, 0.05],
            [0, y - 0.02, k === 2 ? 0.75 : 0.5, 0.08],
            [0, y - 0.1, k === 2 ? 0.85 : 0.42, 0.03],
          ],
          6,
        ),
        tinta[k],
      ),
      pintar(bola([0, y - 0.22, 0.37], [0.2, 0.06, 0.07], 8), '#2a150f'),
      pintar(
        tubo(
          [
            [0, y - 0.5, 0, 0.45],
            [0, y - 0.6, 0, 0.45],
          ],
          12,
        ),
        tinta[(k + 1) % 3],
      ),
    );
  });
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++)
      l.push(
        galho(
          [s * 0.3, 4.2 - k * 0.13, 0],
          [s * (1.35 - k * 0.2), 4.55 - k * 0.3, -0.05],
          0.065,
          k % 2 ? '#5a3a1e' : '#8f3322',
          k,
        ),
      );
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    l.push(pedra(Math.sin(a) * 0.65, 0.05, Math.cos(a) * 0.65, 0.2, k));
  }
  return juntar(l);
}

/**
 * Pintura rupestre desenhada num canvas: bichos, mãos em negativo e pontinhos,
 * em vermelho, ocre e carvão, com fundo transparente (fica grudada na rocha).
 */
function texturaPintura(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  // Sorteio fixo (só enfeite): a mesma pintura em toda caverna, variada por espelho e tamanho.
  let semente = 7;
  const r = () => {
    semente = (semente * 16807) % 2147483647;
    return semente / 2147483647;
  };
  const cores = ['rgba(150,45,25,0.85)', 'rgba(185,115,40,0.85)', 'rgba(40,28,22,0.8)'];
  const bicho = (x: number, y: number, e: number, cor: string, chifre: boolean, tromba = false) => {
    g.fillStyle = cor;
    g.strokeStyle = cor;
    g.lineWidth = 5 * e;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(x, y, 42 * e, 20 * e, 0, 0, Math.PI * 2);
    g.fill();
    // Cabeça e pescoço.
    g.beginPath();
    g.moveTo(x + 30 * e, y - 8 * e);
    g.lineTo(x + 55 * e, y - 26 * e);
    g.stroke();
    g.beginPath();
    g.ellipse(x + 60 * e, y - 28 * e, 11 * e, 7 * e, -0.3, 0, Math.PI * 2);
    g.fill();
    if (tromba) {
      g.beginPath();
      g.moveTo(x + 68 * e, y - 26 * e);
      g.quadraticCurveTo(x + 80 * e, y, x + 72 * e, y + 18 * e);
      g.stroke();
    }
    if (chifre) {
      g.lineWidth = 3 * e;
      for (const d of [-1, 1]) {
        g.beginPath();
        g.moveTo(x + 58 * e, y - 34 * e);
        g.lineTo(x + (58 + d * 10) * e, y - 55 * e);
        g.lineTo(x + (58 + d * 18) * e, y - 60 * e);
        g.stroke();
      }
      g.lineWidth = 5 * e;
    }
    // Pernas.
    for (const dx of [-28, -14, 16, 30]) {
      g.beginPath();
      g.moveTo(x + dx * e, y + 12 * e);
      g.lineTo(x + (dx + 3) * e, y + 42 * e);
      g.stroke();
    }
  };
  const mao = (x: number, y: number, e: number, cor: string) => {
    g.fillStyle = cor;
    g.beginPath();
    g.ellipse(x, y, 13 * e, 16 * e, 0, 0, Math.PI * 2);
    g.fill();
    const dedos = [-0.9, -0.35, 0, 0.35, 0.9];
    dedos.forEach((a, k) => {
      g.save();
      g.translate(x, y);
      g.rotate(a * 0.5);
      g.fillRect(-3.5 * e, -16 * e - (k === 0 ? 10 : 22) * e, 7 * e, (k === 0 ? 14 : 24) * e);
      g.restore();
    });
  };
  bicho(140, 120, 1.2, cores[0], true);
  bicho(330, 150, 1.5, cores[2], false, true);
  bicho(250, 70, 0.7, cores[1], true);
  mao(440, 70, 1.1, cores[0]);
  mao(60, 200, 0.9, cores[1]);
  for (let k = 0; k < 26; k++) {
    g.fillStyle = cores[k % 3];
    g.beginPath();
    g.arc(30 + r() * 460, 20 + r() * 220, 3 + r() * 4, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function geoPintura(): THREE.BufferGeometry {
  // Só o desenho: um plano fino, virado para +z, que a tela gruda na parede da caverna.
  return new THREE.PlaneGeometry(2.2, 1.1);
}

/** Comida guardada: carnes, frutas e raízes sobre uma pele. */
function geoPilha(): THREE.BufferGeometry {
  const l = [pintar(bola([0, 0, 0], [1.05, 0.05, 0.95], 12), '#6f5135')];
  const cores = ['#7c2f25', '#9c4a2e', '#b07a34', '#5c6b2c', '#7a4a6a', '#8a5a36'];
  for (let k = 0; k < 70; k++) {
    const a = k * 2.4;
    const r = Math.sqrt(k / 70) * 0.82;
    const y = 0.1 + (1 - r / 0.85) * 0.42;
    const t = 0.06 + sorte(k) * 0.045;
    l.push(
      pintar(
        bola([Math.sin(a) * r, y, Math.cos(a) * r], [t * (1 + sorte(k + 5) * 0.6), t, t], 6),
        cores[Math.floor(sorte(k + 40) * 6)],
      ),
    );
  }
  return juntar(l);
}

/** Corpo estendido, coberto por uma pele. */
function geoCorpo(): THREE.BufferGeometry {
  const pele = tubo(
    [
      [0, 0.1, -0.85, 0.1, 0.06],
      [0, 0.13, -0.5, 0.17, 0.1],
      [0, 0.15, 0, 0.21, 0.13],
      [0, 0.16, 0.45, 0.25, 0.13],
      [0, 0.13, 0.62, 0.16, 0.08],
    ],
    10,
  );
  return juntar([pintar(pele, '#6b543c'), pintar(bola([0, 0.13, 0.76], [0.09, 0.1, 0.12], 8), '#7d5f4a')]);
}

function geoTumulo(): THREE.BufferGeometry {
  const monte = bola([0, 0, 0], [0.75, 0.36, 1.25], 12);
  moldar(monte, (v) => void (v.y *= 1 + Math.sin(v.x * 11) * Math.cos(v.z * 9) * 0.12));
  const l = [pintar(monte, '#54412d')];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    l.push(pedra(Math.sin(a) * 0.82, 0.04, Math.cos(a) * 1.32, 0.15 + sorte(k) * 0.07, k));
  }
  const lapide = moldar(bola([0, 0.4, -1.35], [0.3, 0.62, 0.12], 9), (v) => void (v.x *= 1 - v.y * 0.15));
  l.push(pintar(lapide, '#8b867c'));
  return juntar(l);
}

function geoRoca(): THREE.BufferGeometry {
  // Terra revirada em sulcos.
  const solo = new THREE.PlaneGeometry(6.2, 4.7, 30, 30);
  solo.rotateX(-Math.PI / 2);
  moldar(solo, (v) => {
    const borda = Math.min(1, (3.1 - Math.abs(v.x)) * 2.5, (2.35 - Math.abs(v.z)) * 2.5);
    v.y = -0.12 + borda * (0.27 + Math.cos((v.z + 1.6) * 5.87) * 0.09 + Math.sin(v.x * 9 + v.z * 4) * 0.02);
  });
  solo.computeVertexNormals();
  return pintar(solo, '#4c3521');
}

/** Plantas da roça (crescem em altura conforme o valor): cereal com espigas. */
function geoPlantas(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 4; f++)
    for (let c = 0; c < 13; c++) {
      const n = f * 13 + c;
      const x = -2.7 + c * 0.44 + sorte(n) * 0.16;
      const z = -1.6 + f * 1.07 + (sorte(n + 60) - 0.5) * 0.2;
      for (let h = 0; h < 3; h++) {
        const a = h * 2.1 + n;
        const [dx, dz] = [Math.sin(a) * 0.14, Math.cos(a) * 0.14];
        l.push(
          pintar(
            tubo(
              [
                [x, 0, z, 0.018],
                [x + dx * 0.5, 0.55, z + dz * 0.5, 0.014],
                [x + dx, 0.85, z + dz, 0.01],
              ],
              3,
            ),
            '#7d8a3a',
          ),
          pintar(bola([x + dx * 1.15, 0.95, z + dz * 1.15], [0.035, 0.11, 0.035], 4), '#bfa04a'),
        );
      }
    }
  return juntar(l);
}

/**
 * Chama desenhada na placa de vídeo: três lâminas cruzadas com línguas de fogo que sobem.
 */
function materialChama(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTempo: AMBIENTE.uTempo, uRuido: RUIDO },
    vertexShader: `
      varying vec2 vUv;
      varying float vFase;
      void main() {
        vUv = uv;
        vFase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTempo;
      uniform sampler2D uRuido;
      varying vec2 vUv;
      varying float vFase;
      void main() {
        float h = vUv.y;
        float n = texture2D(uRuido, vec2(vUv.x * 0.09 + vFase, h * 0.07 - uTempo * 0.17)).g;
        float n2 = texture2D(uRuido, vec2(vUv.x * 0.17 - vFase, h * 0.13 - uTempo * 0.29)).g;
        float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * h * 1.6;
        float largura = mix(0.75, 0.05, pow(h, 0.8));
        float corpo = 1.0 - smoothstep(largura * 0.35, largura, abs(x));
        corpo *= smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.25, h + (n2 - 0.5) * 1.3);
        if (corpo < 0.01) discard;
        vec3 cor = mix(vec3(0.95, 0.16, 0.02), vec3(1.0, 0.62, 0.16), corpo);
        cor = mix(cor, vec3(1.0, 0.92, 0.6), smoothstep(0.75, 1.0, corpo) * (1.0 - h));
        gl_FragColor = vec4(cor, corpo * 0.85);
      }`,
  });
}

function geoChama(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1.15, 1.7);
    g.translate(0, 0.92, 0).rotateY((k * Math.PI) / 3);
    l.push(g);
  }
  return juntar(l);
}

/** Textura radial para o brilho do fogo. */
function texturaBrilho(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,200,120,1)');
  grad.addColorStop(0.35, 'rgba(255,140,50,0.5)');
  grad.addColorStop(1, 'rgba(255,100,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Pontos da base usados para apoiar as construções no chão. */
const BASE = [
  [2.2, 0],
  [-2.2, 0],
  [0, 2.2],
  [0, -2.2],
];

/**
 * Construções que as pessoas fazem: fogueiras (com chama e brilho), abrigos, cabanas, cercas,
 * totens, pinturas, pilhas de comida, corpos, túmulos, roças, currais, casas de barro e celeiros.
 */
export class ConstrucoesMesh {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[] = [];
  private readonly chamas: THREE.InstancedMesh;
  private readonly plantas: THREE.InstancedMesh;
  private readonly bichos: THREE.InstancedMesh;
  private readonly mouroes: THREE.InstancedMesh;
  private readonly varas: THREE.InstancedMesh;
  /** Clarão da fogueira no chão em volta, à noite. */
  private readonly luzChao: THREE.InstancedMesh;
  private readonly brilho: THREE.Points;
  private readonly posChamas: THREE.Vector3[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly eixo = new THREE.Vector3(0, 1, 0);

  /** Procura a rocha de uma caverna a partir de um ponto, numa direção (posto pelo cenário). */
  naRocha?: (
    origem: THREE.Vector3,
    dir: THREE.Vector3,
  ) => { ponto: THREE.Vector3; normal: THREE.Vector3 } | null;

  constructor(private readonly altura: (x: number, z: number) => number) {
    const mat = materialNatural({ side: THREE.DoubleSide }, 'pedra');
    const matRoca = materialNatural({ side: THREE.DoubleSide }, 'pedra', MEIA_ROCA);
    const geos = [
      geoFogueira(),
      geoAbrigo(),
      geoCabana(),
      new THREE.BufferGeometry(), // Cerca: ver CERCADOS.
      geoTotem(),
      geoPintura(),
      geoPilha(),
      geoCorpo(),
      geoTumulo(),
      geoRoca(),
      new THREE.BufferGeometry(), // Curral: ver CERCADOS.
      geoCasa(),
      geoCeleiro(),
    ];
    const matPintura = new THREE.MeshLambertMaterial({
      map: texturaPintura(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    for (let t = 0; t < N_TIPOS; t++) {
      const inst = new THREE.InstancedMesh(
        geos[t],
        t === PINTURA ? matPintura : t === ROCA ? matRoca : mat,
        CAP,
      );
      inst.count = 0;
      inst.frustumCulled = false;
      this.malhas.push(inst);
      this.grupo.add(inst);
    }
    this.plantas = new THREE.InstancedMesh(geoPlantas(), matRoca, CAP);
    for (const m of [this.malhas[ROCA], this.plantas])
      for (const nome of FILAS)
        m.geometry.setAttribute(nome, new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3));
    this.bichos = new THREE.InstancedMesh(geometriaCria(), mat, CAP);
    this.mouroes = new THREE.InstancedMesh(galho([0, 0, 0], [0, 1, 0], 0.08, '#604426', 1), mat, 5000);
    this.varas = new THREE.InstancedMesh(galho([0, 0, 0], [1, 0, 0], 0.04, '#76552f', 2), mat, 9000);
    for (const m of [this.plantas, this.bichos, this.mouroes, this.varas]) {
      m.count = 0;
      m.frustumCulled = false;
      this.grupo.add(m);
    }
    this.chamas = new THREE.InstancedMesh(geoChama(), materialChama(), CAP);
    this.chamas.renderOrder = 2;
    this.chamas.count = 0;
    this.chamas.frustumCulled = false;
    this.luzChao = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: texturaBrilho(),
        color: '#ff9a4a',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -8,
      }),
      CAP,
    );
    this.luzChao.count = 0;
    this.luzChao.frustumCulled = false;
    this.grupo.add(this.chamas, this.luzChao);

    const geoBrilho = new THREE.BufferGeometry();
    geoBrilho.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 3), 3));
    geoBrilho.setDrawRange(0, 0);
    this.brilho = new THREE.Points(
      geoBrilho,
      new THREE.PointsMaterial({
        map: texturaBrilho(),
        size: 6,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.brilho.frustumCulled = false;
    this.grupo.add(this.brilho);
  }

  /** Recebe a lista [tipo, x, z, valor, rot, grupo] por construção. */
  receber(dados: Float32Array): void {
    const contagem = new Array<number>(N_TIPOS).fill(0);
    let nPlantas = 0;
    let nBichos = 0;
    this.mouroes.count = this.varas.count = 0;
    this.posChamas.length = 0;
    const posBrilho = this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < dados.length; k += CAMPOS) {
      const tipo = dados[k];
      const inst = this.malhas[tipo];
      if (!inst || contagem[tipo] >= CAP) continue;
      const x = dados[k + 1];
      const z = dados[k + 2];
      const valor = dados[k + 3];
      // Apoia no ponto mais baixo da base: em encosta a construção entra no barranco em vez de flutuar.
      let y = this.altura(x, z);
      const larga = tipo === CASA ? 1.4 : 1;
      for (const [dx, dz] of BASE) y = Math.min(y, this.altura(x + dx * larga, z + dz * larga));
      let e = 1;
      if (tipo === PILHA) {
        if (valor < 2) continue;
        e = 0.4 + Math.min(1.6, Math.sqrt(valor) / 9);
      }
      if (tipo === PINTURA) {
        inst.setMatrixAt(contagem[tipo]++, this.matrizPintura(x, z, dados[k + 4], k / CAMPOS));
        continue;
      }
      if (CERCADOS[tipo]) this.cercar(CERCADOS[tipo], x, z, dados[k + 4], dados);
      this.q.setFromAxisAngle(this.eixo, dados[k + 4]);
      if (DEITADAS.has(tipo)) {
        // Coisas rasas acompanham a inclinação do chão.
        y = this.altura(x, z);
        this.q.premultiply(this.inclinacao(x, z));
      }
      if (tipo === ROCA) {
        y = this.altura(x, z);
        this.moldarNoChao(inst, contagem[tipo], x, y, z, dados[k + 4]);
        if (valor > 3 && nPlantas < CAP) this.moldarNoChao(this.plantas, nPlantas, x, y, z, dados[k + 4]);
      }
      this.p.set(x, y, z);
      this.s.set(e, e, e);
      inst.setMatrixAt(contagem[tipo]++, this.m.compose(this.p, this.q, this.s));
      if (tipo === ROCA && valor > 3 && nPlantas < CAP) {
        this.s.set(1, 0.1 + Math.min(1, valor / 120) * 0.9, 1);
        this.plantas.setMatrixAt(nPlantas++, this.m.compose(this.p, this.q, this.s));
      } else if (tipo === CURRAL) {
        // Mostra até 8 bichos em volta do centro do curral.
        const n = Math.min(8, Math.floor(valor));
        for (let b = 0; b < n && nBichos < CAP; b++) {
          const a = dados[k + 4] + b * 2.4;
          const r = 1 + (b % 3) * 0.9;
          const bx = x + Math.sin(a) * r;
          const bz = z + Math.cos(a) * r;
          this.p.set(bx, this.altura(bx, bz), bz);
          this.q.setFromAxisAngle(this.eixo, a * 1.7);
          this.s.set(1, 1, 1);
          this.bichos.setMatrixAt(nBichos++, this.m.compose(this.p, this.q, this.s));
        }
      }
      if (tipo === FOGUEIRA && valor > 0 && this.posChamas.length < CAP) {
        posBrilho.setXYZ(this.posChamas.length, x, y + 1, z);
        this.luzChao.setMatrixAt(
          this.posChamas.length,
          this.m.compose(
            this.p.set(x, this.altura(x, z) + 0.12, z),
            this.inclinacao(x, z),
            this.s.set(1, 1, 1),
          ),
        );
        this.posChamas.push(new THREE.Vector3(x, y, z));
      }
    }
    this.malhas.forEach((inst, t) => {
      inst.count = contagem[t];
      inst.instanceMatrix.needsUpdate = true;
    });
    for (const m of [this.malhas[ROCA], this.plantas])
      for (const nome of FILAS) m.geometry.getAttribute(nome).needsUpdate = true;
    this.plantas.count = nPlantas;
    this.plantas.instanceMatrix.needsUpdate = true;
    this.bichos.count = nBichos;
    this.bichos.instanceMatrix.needsUpdate = true;
    this.mouroes.instanceMatrix.needsUpdate = this.varas.instanceMatrix.needsUpdate = true;
    this.chamas.count = this.luzChao.count = this.posChamas.length;
    this.luzChao.instanceMatrix.needsUpdate = true;
    this.brilho.geometry.setDrawRange(0, this.posChamas.length);
  }

  /** Guarda a altura do chão em 9 pontos da roça n, para ela seguir o relevo. */
  private moldarNoChao(
    m: THREE.InstancedMesh,
    n: number,
    x: number,
    y: number,
    z: number,
    rot: number,
  ): void {
    const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
    FILAS.forEach((nome, f) => {
      const v = (f - 1) * MEIA_ROCA.meiaFundura;
      const h = [-1, 0, 1].map((c) => {
        const u = c * MEIA_ROCA.meiaLargura;
        return this.altura(x + u * cos + v * sen, z - u * sen + v * cos) - y;
      });
      (m.geometry.getAttribute(nome) as THREE.InstancedBufferAttribute).setXYZ(n, h[0], h[1], h[2]);
    });
  }

  /** Finca os mourões em volta de (x, z) e amarra as varas entre eles. */
  private cercar(c: Cercado, x: number, z: number, rot: number, dados: Float32Array): void {
    // O que já está na linha da cerca: ela abre um vão em vez de atravessar.
    const noCaminho: [number, number, number][] = [];
    for (let k = 0; k < dados.length; k += CAMPOS) {
      const r = LARGURA[dados[k]];
      const d = Math.hypot(dados[k + 1] - x, dados[k + 2] - z);
      if (r && d > 0.1 && Math.abs(d - c.raio) < r) noCaminho.push([dados[k + 1], dados[k + 2], r]);
    }
    const [mx, my, mz] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let ant: { x: number; y: number; z: number; k: number } | null = null;
    // Com porteira de 0 mourões, a abertura é o vão entre o último e o primeiro.
    for (let k = c.porteira; k < c.n; k++) {
      if (this.mouroes.count >= 5000 || this.varas.count + c.varas.length > 9000) return;
      const a = rot + (k / c.n) * Math.PI * 2;
      const px = x + Math.sin(a) * c.raio;
      const pz = z + Math.cos(a) * c.raio;
      if (noCaminho.some(([ox, oz, r]) => Math.hypot(ox - px, oz - pz) < r)) {
        ant = null;
        continue;
      }
      const y = this.altura(px, pz);
      const alto = c.alto + (sorte(k) - 0.5) * 0.3;
      const g = c.grosso * (0.9 + sorte(k + 5) * 0.25);
      this.q.setFromAxisAngle(this.eixo, k * 2.4);
      this.p.set(px, y - FUNDO, pz);
      this.s.set(g, alto + FUNDO, g);
      this.mouroes.setMatrixAt(this.mouroes.count++, this.m.compose(this.p, this.q, this.s));
      if (ant)
        for (const v of c.varas) {
          const y0 = ant.y + v + (sorte(ant.k + v * 7) - 0.5) * 0.12;
          const y1 = y + v + (sorte(k + v * 7) - 0.5) * 0.12;
          mx.set(px - ant.x, y1 - y0, pz - ant.z);
          mz.set(-mx.z, 0, mx.x).normalize();
          my.crossVectors(mz, mx).normalize();
          this.m.makeBasis(mx, my, mz).setPosition(ant.x, y0, ant.z);
          this.varas.setMatrixAt(this.varas.count++, this.m);
        }
      ant = { x: px, y, z: pz, k };
    }
  }

  /** Giro que deita algo na inclinação do chão em volta de um ponto. */
  private inclinacao(x: number, z: number): THREE.Quaternion {
    const d = 2.5;
    const n = new THREE.Vector3(
      this.altura(x - d, z) - this.altura(x + d, z),
      d * 2,
      this.altura(x, z - d) - this.altura(x, z + d),
    ).normalize();
    return new THREE.Quaternion().setFromUnitVectors(this.eixo, n);
  }

  /** Distância até a fogueira acesa mais próxima de um ponto (Infinity se não há). */
  fogoMaisPerto(x: number, z: number): number {
    let d = Infinity;
    for (const c of this.posChamas) d = Math.min(d, Math.hypot(c.x - x, c.z - z));
    return d;
  }

  /** O terreno esconde a fogueira de quem olha? (poucos pontos no caminho bastam) */
  private tapada(c: THREE.Vector3, olho: THREE.Vector3): boolean {
    for (let t = 0.1; t < 0.95; t += 0.1) {
      const x = c.x + (olho.x - c.x) * t;
      const z = c.z + (olho.z - c.z) * t;
      if (this.altura(x, z) > c.y + 1.5 + (olho.y - c.y - 1.5) * t) return true;
    }
    return false;
  }

  /**
   * Gruda a pintura na rocha: a partir de onde a pessoa pintou, procura a parede à frente
   * (para dentro da caverna) e deita o desenho na face de pedra, com altura e tamanho variados.
   */
  private matrizPintura(x: number, z: number, rot: number, n: number): THREE.Matrix4 {
    const h = Math.sin(n * 12.9898) * 43758.5453;
    const sorte = h - Math.floor(h);
    const y = this.altura(x, z) + 1.25 + sorte * 0.6;
    const dir = new THREE.Vector3(-Math.sin(rot), 0, -Math.cos(rot));
    const acerto = this.naRocha?.(new THREE.Vector3(x, y, z), dir) ?? null;
    const e = 0.75 + sorte * 0.5;
    // Espelha metade das pinturas para não ficarem todas iguais.
    this.s.set(sorte > 0.5 ? -e : e, e, e);
    if (acerto) {
      this.p.copy(acerto.ponto).addScaledVector(acerto.normal, 0.06);
      this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), acerto.normal);
    } else {
      this.p.set(x, y, z).addScaledVector(dir, 1.2);
      this.q.setFromAxisAngle(this.eixo, rot);
    }
    return this.m.compose(this.p, this.q, this.s);
  }

  /**
   * Anima as chamas; `noite` (0 a 1) deixa o brilho mais forte no escuro.
   * As fogueiras perto da câmera soltam fumaça (pontos somados em `fumaca`).
   */
  atualizar(tempo: number, noite: number, camera: THREE.Camera, fumaca: number[]): void {
    const posBrilho = this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < this.posChamas.length; k++) {
      const c = this.posChamas[k];
      const f = 1 + Math.sin(tempo * 9 + k * 1.7) * 0.06 + Math.sin(tempo * 23 + k) * 0.04;
      this.q.setFromAxisAngle(this.eixo, k * 1.3);
      this.chamas.setMatrixAt(k, this.m.compose(c, this.q, this.s.set(f, f, f)));
      // O brilho não atravessa morros: some quando o terreno tapa a fogueira.
      posBrilho.setY(k, this.tapada(c, camera.position) ? -9999 : c.y + 1);
      if (c.distanceToSquared(camera.position) < 90 * 90 && fumaca.length < 90)
        fumaca.push(c.x, c.y + 1.3, c.z);
    }
    this.chamas.instanceMatrix.needsUpdate = true;
    posBrilho.needsUpdate = true;
    (this.luzChao.material as THREE.MeshBasicMaterial).opacity =
      noite * (0.5 + Math.sin(tempo * 11) * 0.03 + Math.sin(tempo * 5.3) * 0.03);
    this.luzChao.visible = noite > 0.05;
    const mat = this.brilho.material as THREE.PointsMaterial;
    mat.opacity = 0.08 + noite * 0.5;
    mat.size = 4 + noite * 4;
  }
}
