import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  acharRocha,
  geometriaCaverna,
  geometriaFrutas,
  pintar,
  type PontoNaRocha,
} from '../render/cenario-mesh';
import { peneirar } from '../render/peneira';
import { materialNatural } from '../render/texturas';
import type { Ancora } from './ancora';
import type { Terra } from './dados';
import { encolhe } from './esfera';
import { caverna, LADO_CAVERNA, larguraQuadro, Planta } from './plantas';

const MAX_FRUTAS = 700;
const MAX_CAVERNAS = 60;
/** Números por fonte de comida: x, z, tamanho, giro, planta, nível. */
const CAMPOS = 6;

const bolinhas = (pontos: number[][], raio: number, cor: string) =>
  mergeGeometries(
    pontos.map(([x, y, z]) => pintar(new THREE.OctahedronGeometry(raio, 0).translate(x, y, z), cor)),
  )!;

/** Cocos e tâmaras logo abaixo da copa da palmeira. */
const frutasDePalmeira = () =>
  bolinhas(
    [0, 1, 2, 3, 4].map((k) => [
      Math.sin(k * 1.257) * 0.42,
      5.95 - (k % 2) * 0.22,
      Math.cos(k * 1.257) * 0.42,
    ]),
    0.24,
    '#a8662a',
  );

const frutasDeMoita = () =>
  bolinhas(
    [
      [0.55, 1.35, 0.6],
      [-0.4, 1.5, 0.5],
      [0.1, 1.68, -0.3],
      [1.2, 0.8, 0.6],
      [-1.15, 0.75, 0.1],
      [0.75, 1.0, -0.55],
      [-0.5, 1.15, -0.95],
      [0.1, 0.9, 0.98],
    ],
    0.13,
    '#b8243a',
  );

/** O que só importa perto do povo: as frutas de cada planta e as cavernas. */
export class DetalhesTerra {
  readonly grupo = new THREE.Group();
  private readonly frutas: THREE.InstancedMesh[];
  private readonly cavernas: THREE.InstancedMesh;
  private dados: Float32Array = new Float32Array(0);
  private readonly achadas = new Map<string, [number, number, number] | null>();
  /** Centro dos morros das cavernas à vista, no mapa. */
  private morros: [number, number][] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly e = new THREE.Vector3();
  private readonly cima = new THREE.Vector3(0, 1, 0);

  constructor(
    private readonly terra: Terra,
    private readonly ancora: Ancora,
  ) {
    const fruta = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.frutas = [geometriaFrutas(), frutasDePalmeira(), frutasDeMoita()].map(
      (g) => new THREE.InstancedMesh(g, fruta, MAX_FRUTAS),
    );
    this.cavernas = new THREE.InstancedMesh(
      geometriaCaverna(),
      materialNatural({ flatShading: true, side: THREE.DoubleSide }, 'pedra'),
      MAX_CAVERNAS,
    );
    for (const m of [...this.frutas, this.cavernas]) {
      m.count = 0;
      m.frustumCulled = false;
      this.grupo.add(peneirar(m));
    }
  }

  /** O ponto do mapa está em cima do morro de uma caverna? */
  temCaverna(x: number, z: number): boolean {
    return this.morros.some(
      ([mx, mz]) => Math.abs(z - mz) < 8 && Math.hypot((x - mx) * encolhe(z), z - mz) < 8,
    );
  }

  receber(frutas: Float32Array): void {
    this.dados = frutas;
    this.porFrutas();
  }

  /** A cena mudou de âncora: põe tudo de novo no lugar. */
  remontar(): void {
    this.porCavernas();
    this.porFrutas();
  }

  private porFrutas(): void {
    const d = this.dados;
    const n = [0, 0, 0];
    for (let k = 0; k < d.length; k += CAMPOS) {
      const nivel = d[k + 5];
      if (nivel < 0.08 || this.temCaverna(d[k], d[k + 1])) continue;
      const t = d[k + 4] === Planta.Palmeira ? 1 : d[k + 4] === Planta.Arbusto ? 2 : 0;
      if (n[t] >= MAX_FRUTAS) continue;
      this.ancora.naCena(d[k], d[k + 1], this.p);
      const s = d[k + 2];
      // Quanto menos fruta, menor o cacho, sem sair do lugar na copa.
      const f = 0.45 + 0.55 * nivel;
      this.p.y += s * (1 - f) * [4.6, 5.8, 1][t] - 0.25;
      this.q.setFromAxisAngle(this.cima, d[k + 3]);
      this.frutas[t].setMatrixAt(n[t]++, this.m.compose(this.p, this.q, this.e.setScalar(s * f)));
    }
    this.frutas.forEach((m, t) => {
      m.count = n[t];
      m.instanceMatrix.needsUpdate = true;
    });
  }

  private porCavernas(): void {
    const { x, z } = this.ancora;
    const cj = Math.floor(z / LADO_CAVERNA);
    const alcance = 1200;
    let n = 0;
    this.morros = [];
    for (let j = cj - 2; j <= cj + 2; j++) {
      const larg = larguraQuadro(j, LADO_CAVERNA);
      const ci = Math.floor(x / larg);
      for (let i = ci - 2; i <= ci + 2; i++) {
        const chave = `${i}:${j}`;
        if (!this.achadas.has(chave)) this.achadas.set(chave, caverna(this.terra, i, j));
        const c = this.achadas.get(chave);
        if (!c || n >= MAX_CAVERNAS) continue;
        if (Math.hypot((c[0] - x) * encolhe(z), c[1] - z) > alcance) continue;
        this.morros.push([c[0] - (Math.sin(c[2]) * 7.5) / encolhe(c[1]), c[1] - Math.cos(c[2]) * 7.5]);
        // A boca fica um pouco atrás do ponto de entrada, onde as pessoas param.
        this.ancora.naCena(c[0], c[1], this.p);
        this.p.x -= Math.sin(c[2]) * 3;
        this.p.z -= Math.cos(c[2]) * 3;
        this.p.y = this.ancora.altura(this.p.x, this.p.z) - 0.6;
        this.q.setFromAxisAngle(this.cima, c[2]);
        this.cavernas.setMatrixAt(n++, this.m.compose(this.p, this.q, this.e.setScalar(1)));
      }
    }
    this.cavernas.count = n;
    this.cavernas.instanceMatrix.needsUpdate = true;
    this.cavernas.computeBoundingSphere();
  }

  naRocha(origem: THREE.Vector3, dir: THREE.Vector3): PontoNaRocha | null {
    return this.cavernas.count ? acharRocha(this.cavernas, origem, dir) : null;
  }
}
