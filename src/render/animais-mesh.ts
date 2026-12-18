import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pintar } from './cenario-mesh';

const MAX_ANIMAIS = 500;

/** Geometria low poly de um quadrúpede: corpo, cabeça, pernas (e presas, no mamute). */
function quadrupede(cor: string, corEscura: string, mamute = false): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const corpo = new THREE.BoxGeometry(0.7, 0.6, 1.3);
  corpo.translate(0, 0.95, 0);
  partes.push(pintar(corpo, cor));
  const cabeca = new THREE.BoxGeometry(0.4, 0.4, 0.5);
  cabeca.translate(0, 1.2, 0.85);
  partes.push(pintar(cabeca, cor));
  for (const [x, z] of [
    [0.22, 0.45],
    [-0.22, 0.45],
    [0.22, -0.45],
    [-0.22, -0.45],
  ]) {
    const perna = new THREE.BoxGeometry(0.16, 0.7, 0.16);
    perna.translate(x, 0.35, z);
    partes.push(pintar(perna, corEscura));
  }
  if (mamute) {
    for (const x of [0.15, -0.15]) {
      const presa = new THREE.ConeGeometry(0.06, 0.7, 4);
      presa.rotateX(Math.PI / 2.4);
      presa.translate(x, 1.0, 1.25);
      partes.push(pintar(presa, '#efe6d0'));
    }
    const tromba = new THREE.BoxGeometry(0.14, 0.6, 0.14);
    tromba.translate(0, 0.85, 1.12);
    partes.push(pintar(tromba, cor));
  }
  return mergeGeometries(partes)!;
}

/** Cervos, javalis e mamutes (um InstancedMesh por espécie). */
export class AnimaisMesh {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly eixo = new THREE.Vector3(0, 1, 0);
  /** Escala de cada espécie. */
  private readonly escalas = [1, 0.8, 3.2];

  constructor(private readonly altura: (x: number, z: number) => number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const geos = [
      quadrupede('#a87a4f', '#6e4c30'),
      quadrupede('#4a3a30', '#2e241e'),
      quadrupede('#6e5040', '#4a3428', true),
    ];
    this.malhas = geos.map((g) => {
      const inst = new THREE.InstancedMesh(g, mat, MAX_ANIMAIS);
      inst.count = 0;
      inst.frustumCulled = false;
      this.grupo.add(inst);
      return inst;
    });
  }

  /** Recebe [x, z, rumo, tipo] por animal. */
  atualizar(dados: Float32Array): void {
    const contagem = [0, 0, 0];
    for (let k = 0; k < dados.length; k += 4) {
      const tipo = dados[k + 3];
      const inst = this.malhas[tipo];
      if (!inst) continue;
      const x = dados[k];
      const z = dados[k + 1];
      const e = this.escalas[tipo];
      this.p.set(x, this.altura(x, z), z);
      this.q.setFromAxisAngle(this.eixo, dados[k + 2]);
      this.s.set(e, e, e);
      inst.setMatrixAt(contagem[tipo]++, this.m.compose(this.p, this.q, this.s));
    }
    this.malhas.forEach((inst, t) => {
      inst.count = contagem[t];
      inst.instanceMatrix.needsUpdate = true;
    });
  }
}
