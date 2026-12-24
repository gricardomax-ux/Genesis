import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { folhagem, geometriasArvores, pintar, tronco } from '../render/cenario-mesh';
import { materialNatural } from '../render/texturas';
import type { Terra } from './dados';
import { encolhe, noGlobo, referencia } from './esfera';

/** Lado de cada quadrado de plantas, em metros. */
const LADO = 64;
/** Até onde as plantas aparecem em volta do ponto que a câmera mira. */
const ALCANCE = 520;

enum Planta {
  Copada,
  Pinheiro,
  Palmeira,
  Acacia,
  Cacto,
  Arbusto,
  /** De longe, a mesma árvore e o mesmo arbusto com bem menos triângulos. */
  CopadaLonge,
  ArbustoLonge,
}
const N_PLANTAS = 6;
const MAXIMO = [900, 4800, 1600, 900, 500, 700, 7000, 3000];
/** A partir daqui usa a versão simples. */
const LONGE = 110;

/** Por clima (código de Köppen-Geiger): plantas por quadrado e a chance de cada uma. */
const FLORA: [quantas: number, ...chances: number[]][] = (() => {
  //            quantas  copada pinh  palm  acácia cacto arbusto
  const selva: [number, ...number[]] = [44, 0.76, 0, 0.12, 0, 0, 0.12];
  const moncao: [number, ...number[]] = [28, 0.72, 0, 0.14, 0, 0, 0.14];
  const savana: [number, ...number[]] = [6, 0.14, 0, 0.02, 0.5, 0, 0.34];
  const deserto: [number, ...number[]] = [0.5, 0, 0, 0.04, 0.06, 0.4, 0.5];
  const deserFrio: [number, ...number[]] = [0.6, 0, 0, 0, 0, 0.1, 0.9];
  const semiarido: [number, ...number[]] = [3, 0.04, 0, 0, 0.36, 0.1, 0.5];
  const estepe: [number, ...number[]] = [2, 0.1, 0.05, 0, 0, 0, 0.85];
  const mediter: [number, ...number[]] = [8, 0.4, 0.15, 0.02, 0, 0, 0.43];
  const temper: [number, ...number[]] = [15, 0.72, 0.13, 0, 0, 0, 0.15];
  const contin: [number, ...number[]] = [15, 0.45, 0.42, 0, 0, 0, 0.13];
  const taiga: [number, ...number[]] = [23, 0.05, 0.87, 0, 0, 0, 0.08];
  const tundra: [number, ...number[]] = [1, 0, 0.04, 0, 0, 0, 0.96];
  const nada: [number, ...number[]] = [0, 0, 0, 0, 0, 0, 0];
  const tres = <X>(x: X) => [x, x, x];
  return [
    nada,
    selva,
    moncao,
    savana,
    deserto,
    deserFrio,
    semiarido,
    estepe,
    ...tres(mediter),
    ...tres(temper),
    ...tres(temper),
    ...[contin, contin, taiga, taiga],
    ...[contin, contin, taiga, taiga],
    ...[contin, contin, taiga, taiga],
    tundra,
    nada,
  ];
})();

function acacia(): THREE.BufferGeometry {
  const copa = folhagem(
    [
      [0, 0, 0, 2.5],
      [2.1, -0.2, 0.7, 1.7],
      [-1.9, 0.1, -0.8, 1.8],
      [0.2, -0.1, 1.9, 1.5],
    ],
    '#6f8a3a',
    0.55,
  );
  copa.scale(1.25, 0.34, 1.25);
  copa.translate(0, 5.2, 0);
  return mergeGeometries([tronco(5), copa])!;
}

function palmeira(): THREE.BufferGeometry {
  const pecas = [tronco(6.4).scale(0.7, 1, 0.7)];
  for (let k = 0; k < 8; k++) {
    const folha = new THREE.PlaneGeometry(0.85, 3.4, 1, 3);
    const p = folha.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 1.7) / 3.4;
      p.setXYZ(i, p.getX(i) * (1.15 - t), 0.55 * Math.sin(t * 2.4) - t * t * 1.7, t * 3.1);
    }
    folha.rotateY((k / 8) * Math.PI * 2 + (k % 2) * 0.2);
    folha.translate(0, 6.3, 0);
    folha.computeVertexNormals();
    pecas.push(pintar(folha, k % 2 ? '#4f8a35' : '#3f7a30'));
  }
  return mergeGeometries(pecas)!;
}

function cacto(): THREE.BufferGeometry {
  const braco = (x: number, y: number, alto: number) =>
    pintar(new THREE.CapsuleGeometry(0.2, alto, 2, 6).translate(x, y + alto / 2, 0), '#55774a');
  const junta = (x: number, y: number) =>
    pintar(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 5).rotateZ(Math.PI / 2).translate(x, y, 0), '#55774a');
  return mergeGeometries([
    pintar(new THREE.CapsuleGeometry(0.3, 2.6, 2, 7).translate(0, 1.4, 0), '#5c8050'),
    junta(0.45, 1.3),
    braco(0.8, 1.3, 0.8),
    junta(-0.45, 1.7),
    braco(-0.8, 1.7, 0.6),
  ])!;
}

/** Sorteio que só depende do lugar: a mesma árvore está sempre no mesmo ponto. */
function sorteio(i: number, j: number): () => number {
  let s = (Math.imul(i, 0x1f123bb5) ^ Math.imul(j, 0x5f356495) ^ 0x3c6ef372) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Árvores e arbustos em volta de onde a câmera olha, conforme o clima de cada lugar. */
export class MatoTerra {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[];
  private readonly material = materialNatural({ side: THREE.DoubleSide }, 'planta');
  /** Quadrados já sorteados: x, y, z, tamanho, giro, planta, tom. */
  private readonly quadrados = new Map<string, Float32Array>();
  private cx = Infinity;
  private cz = Infinity;
  private faltam = true;
  /** Lugar no globo em volta do qual as plantas foram montadas. */
  private readonly lugar = new THREE.Matrix4();

  constructor(private readonly terra: Terra) {
    this.grupo.matrixAutoUpdate = false;
    const [comum, , pinheiro] = geometriasArvores();
    const arbusto = (detalhe: number) =>
      folhagem(
        [
          [0, 0.7, 0, 0.95],
          [0.7, 0.45, 0.3, 0.7],
          [-0.6, 0.45, -0.4, 0.75],
        ],
        '#5b8038',
        0.4,
        detalhe,
      );
    const copadaLonge = mergeGeometries([
      tronco(4),
      folhagem(
        [
          [0.2, 5.9, 0, 2.3],
          [1.3, 4.7, 0.4, 1.9],
          [-1.2, 4.8, -0.5, 1.9],
        ],
        '#467a31',
        0.45,
        0,
      ),
    ])!;
    this.malhas = [comum, pinheiro, palmeira(), acacia(), cacto(), arbusto(1), copadaLonge, arbusto(0)].map(
      (g, k) => {
        const m = new THREE.InstancedMesh(g, this.material, MAXIMO[k]);
        m.setColorAt(0, new THREE.Color());
        m.frustumCulled = false;
        m.count = 0;
        this.grupo.add(m);
        return m;
      },
    );
  }

  /** Largura, no mapa, dos quadrados da fila j: maior perto dos polos, para medir sempre o mesmo. */
  private largura(j: number): number {
    return LADO / encolhe((j + 0.5) * LADO);
  }

  private sortear(i: number, j: number): Float32Array {
    const r = sorteio(i, j);
    const larg = this.largura(j);
    const x0 = i * larg;
    const z0 = j * LADO;
    const [quantas, ...chances] = FLORA[this.terra.clima(x0 + larg / 2, z0 + LADO / 2)];
    const s: number[] = [];
    // O número de tentativas varia: clareiras e moitas mais fechadas.
    for (let n = quantas * (0.45 + r() * 1.1) + r(); n >= 1; n--) {
      const x = x0 + r() * larg;
      const z = z0 + r() * LADO;
      let q = r();
      const tam = r();
      const giro = r() * Math.PI * 2;
      const tom = r();
      let planta = 0;
      while (planta < N_PLANTAS - 1 && (q -= chances[planta]) > 0) planta++;
      if (this.terra.costa(x, z) < 5 || this.terra.rio(x, z) > -3) continue;
      const h = this.terra.altura(x, z);
      // Paredão não segura árvore.
      if (
        Math.abs(this.terra.altura(x + 3 / encolhe(z), z) - h) + Math.abs(this.terra.altura(x, z + 3) - h) >
        4.2
      )
        continue;
      s.push(x, h - 0.25, z, 0.72 + tam * 0.6, giro, planta, tom);
    }
    return Float32Array.from(s);
  }

  /** `x`, `z`: onde a câmera mira; `dist`: distância dela até lá. */
  atualizar(x: number, z: number, dist: number, daqui: THREE.Matrix4, ms: number): void {
    this.grupo.visible = dist < 800;
    if (!this.grupo.visible) return;
    this.montarSePreciso(x, z, ms);
    // As plantas vão junto com o chão quando a câmera anda.
    this.grupo.matrix.multiplyMatrices(daqui, this.lugar);
    this.grupo.matrixWorldNeedsUpdate = true;
  }

  private montarSePreciso(x: number, z: number, ms: number): void {
    const andou = Math.hypot((x - this.cx) * encolhe(z), z - this.cz) > 24;
    if (!andou && !this.faltam) return;
    if (andou) {
      this.cx = x;
      this.cz = z;
      referencia(x, z, 0, this.lugar);
    }
    const fim = performance.now() + ms;
    const n = Math.ceil(ALCANCE / LADO);
    const cj = Math.floor(this.cz / LADO);
    this.faltam = false;
    const perto: Float32Array[] = [];
    // Do centro para fora: o que está mais perto aparece primeiro.
    for (let anel = 0; anel <= n; anel++)
      for (let j = -anel; j <= anel; j++)
        for (let i = -anel; i <= anel; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== anel) continue;
          const ci = Math.floor(this.cx / this.largura(cj + j));
          const k = `${ci + i}:${cj + j}`;
          let q = this.quadrados.get(k);
          if (!q) {
            if (performance.now() > fim) {
              this.faltam = true;
              continue;
            }
            this.quadrados.set(k, (q = this.sortear(ci + i, cj + j)));
          }
          perto.push(q);
        }
    this.montar(perto);
    if (this.quadrados.size > 900) this.quadrados.clear();
  }

  private montar(perto: Float32Array[]): void {
    const n = new Array<number>(MAXIMO.length).fill(0);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const e = new THREE.Vector3();
    const cima = new THREE.Vector3(0, 1, 0);
    const cor = new THREE.Color();
    const paraDentro = this.lugar.clone().invert();
    const ex = encolhe(this.cz);
    for (const lista of perto)
      for (let k = 0; k < lista.length; k += 7) {
        const d = Math.hypot((lista[k] - this.cx) * ex, lista[k + 2] - this.cz);
        let planta = lista[k + 5] as Planta;
        if (d > LONGE && planta === Planta.Copada) planta = Planta.CopadaLonge;
        if (d > LONGE && planta === Planta.Arbusto) planta = Planta.ArbustoLonge;
        if (n[planta] >= MAXIMO[planta]) continue;
        // Na borda as plantas encolhem até sumir, em vez de aparecer de repente.
        const some = Math.min(1, (ALCANCE - d) / 130);
        if (some <= 0) continue;
        const t = lista[k + 3] * some;
        noGlobo(lista[k], lista[k + 2], lista[k + 1], p).applyMatrix4(paraDentro);
        m.compose(p, q.setFromAxisAngle(cima, lista[k + 4]), e.set(t, t * (0.9 + lista[k + 6] * 0.3), t));
        const malha = this.malhas[planta];
        malha.setMatrixAt(n[planta], m);
        malha.setColorAt(n[planta], cor.setRGB(0.6 + lista[k + 6] * 0.4, 0.62 + lista[k + 3] * 0.2, 0.62));
        n[planta]++;
      }
    this.malhas.forEach((malha, k) => {
      malha.count = n[k];
      malha.instanceMatrix.needsUpdate = true;
      malha.instanceColor!.needsUpdate = true;
    });
  }

  descartar(): void {
    for (const m of this.malhas) {
      m.geometry.dispose();
      m.dispose();
    }
    this.material.dispose();
  }
}
