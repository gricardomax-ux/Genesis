import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DadosCenario, DadosTerreno } from '../shared/tipos';
import { alturaEm } from '../shared/terreno-util';

/** Pinta uma geometria inteira de uma cor (atributo "color"), para juntar peças num só desenho. */
export function pintar(geo: THREE.BufferGeometry, cor: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(cor);
  const n = g.getAttribute('position').count;
  const cores = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) cores.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  g.deleteAttribute('uv');
  return g;
}

function tronco(altura: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.25, 0.4, altura, 5);
  g.translate(0, altura / 2, 0);
  return pintar(g, '#6b4a2f');
}

/** Cacho de frutas de uma árvore frutífera (desenhado à parte para sumir quando colhido). */
function geometriaFrutas(): THREE.BufferGeometry {
  const frutas: THREE.BufferGeometry[] = [];
  const pontos = [
    [1.6, 4.2, 1.2],
    [-1.4, 4.8, 1.3],
    [0.3, 3.6, -1.9],
    [-1.2, 3.9, -1.2],
    [1.7, 5.3, -0.6],
    [0.2, 5.9, 1.4],
  ];
  for (const [x, y, z] of pontos) {
    const f = new THREE.OctahedronGeometry(0.45, 0);
    f.translate(x, y, z);
    frutas.push(pintar(f, '#d9472b'));
  }
  return mergeGeometries(frutas)!;
}

/** Geometrias low poly: árvore comum, frutífera e pinheiro. */
function geometriasArvores(): THREE.BufferGeometry[] {
  const copa = new THREE.IcosahedronGeometry(2.6, 0);
  copa.scale(1, 0.9, 1);
  copa.translate(0, 5.2, 0);
  const comum = mergeGeometries([tronco(3.5), pintar(copa, '#3f7d34')])!;

  const copaF = new THREE.IcosahedronGeometry(2.3, 0);
  copaF.translate(0, 4.4, 0);
  const frutifera = mergeGeometries([tronco(3), pintar(copaF, '#5c9b3b')])!;

  const camadas: THREE.BufferGeometry[] = [tronco(2)];
  for (let c = 0; c < 3; c++) {
    const cone = new THREE.ConeGeometry(2.6 - c * 0.7, 3, 6);
    cone.translate(0, 3.2 + c * 1.9, 0);
    camadas.push(pintar(cone, '#2f6537'));
  }
  const pinheiro = mergeGeometries(camadas)!;
  return [comum, frutifera, pinheiro];
}

/**
 * Todos os elementos do cenário com InstancedMesh (uma chamada de desenho por tipo).
 * As frutas das árvores e dos arbustos acompanham o quanto já foi colhido.
 */
export class CenarioMesh {
  /** Morros de pedra das cavernas (para grudar pinturas na rocha). */
  private cavernas: THREE.InstancedMesh | null = null;
  private readonly raio = new THREE.Raycaster();

  /** Primeiro ponto de rocha de caverna a partir de `origem` na direção `dir` (até 8 m). */
  naRocha(origem: THREE.Vector3, dir: THREE.Vector3): { ponto: THREE.Vector3; normal: THREE.Vector3 } | null {
    if (!this.cavernas) return null;
    this.raio.set(origem, dir.clone().normalize());
    this.raio.far = 8;
    const hit = this.raio.intersectObject(this.cavernas, false)[0];
    if (!hit || !hit.face || hit.instanceId === undefined) return null;
    const m = new THREE.Matrix4();
    this.cavernas.getMatrixAt(hit.instanceId, m);
    const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(m)).normalize();
    // A face tem que olhar para quem está pintando.
    if (normal.dot(dir) > 0) normal.negate();
    return { ponto: hit.point.clone(), normal };
  }

  readonly grupo = new THREE.Group();
  /** Materiais que recebem o tom da estação. */
  readonly materiais: THREE.Material[] = [];
  private frutas: THREE.InstancedMesh | null = null;
  private matrizesFrutas: THREE.Matrix4[] = [];
  private arbustos: THREE.InstancedMesh | null = null;
  /** Para cada fonte de comida (na ordem da simulação): índice da instância do arbusto, ou -1. */
  private instanciaArbusto: number[] = [];
  private nFrutiferas = 0;

  constructor(t: DadosTerreno, c: DadosCenario) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.materiais.push(mat);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eixoY = new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();

    // Árvores: um InstancedMesh por tipo.
    const geos = geometriasArvores();
    const contagem = [0, 0, 0];
    for (let i = 0; i < c.arvores.length; i += 4) contagem[c.arvores[i + 3]]++;
    this.nFrutiferas = contagem[1];
    geos.forEach((geo, tipo) => {
      if (contagem[tipo] === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, contagem[tipo]);
      let k = 0;
      for (let i = 0; i < c.arvores.length; i += 4) {
        if (c.arvores[i + 3] !== tipo) continue;
        const x = c.arvores[i];
        const z = c.arvores[i + 1];
        const e = c.arvores[i + 2];
        p.set(x, alturaEm(t, x, z) - 0.3, z);
        q.setFromAxisAngle(eixoY, (x * 13.37 + z * 7.11) % (Math.PI * 2));
        s.set(e, e * (0.9 + ((x * 3.1) % 0.3)), e);
        m.compose(p, q, s);
        inst.setMatrixAt(k++, m);
        if (tipo === 1) this.matrizesFrutas.push(m.clone());
      }
      inst.computeBoundingSphere();
      this.grupo.add(inst);
    });

    // Frutas das árvores frutíferas (material sem tom de estação: frutas continuam vermelhas).
    if (this.nFrutiferas > 0) {
      const matFruta = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.frutas = new THREE.InstancedMesh(geometriaFrutas(), matFruta, this.nFrutiferas);
      this.matrizesFrutas.forEach((mm, i) => this.frutas!.setMatrixAt(i, mm));
      this.frutas.computeBoundingSphere();
      this.grupo.add(this.frutas);
    }

    // Pedras.
    const nPedras = c.pedras.length / 4;
    if (nPedras > 0) {
      const geo = pintar(new THREE.DodecahedronGeometry(1, 0), '#9a958d');
      geo.scale(1.2, 0.7, 1);
      const matPedra = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      const inst = new THREE.InstancedMesh(geo, matPedra, nPedras);
      for (let i = 0; i < nPedras; i++) {
        const x = c.pedras[i * 4];
        const z = c.pedras[i * 4 + 1];
        const e = c.pedras[i * 4 + 2];
        p.set(x, alturaEm(t, x, z) + e * 0.2, z);
        q.setFromAxisAngle(eixoY, c.pedras[i * 4 + 3]);
        s.set(e, e, e);
        inst.setMatrixAt(i, m.compose(p, q, s));
      }
      inst.computeBoundingSphere();
      this.grupo.add(inst);
    }

    // Cavernas: um morro de pedra com a boca escura virada para a entrada.
    const nCav = c.cavernas.length / 3;
    if (nCav > 0) {
      const rocha = new THREE.DodecahedronGeometry(1, 0);
      rocha.scale(7, 5, 6);
      rocha.translate(0, 1.5, -4.5);
      const boca = new THREE.CircleGeometry(2.6, 10, 0, Math.PI);
      boca.translate(0, 0, 1.7);
      const geo = mergeGeometries([pintar(rocha, '#7d776f'), pintar(boca, '#0d0b0a')])!;
      const matCav = new THREE.MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      const inst = new THREE.InstancedMesh(geo, matCav, nCav);
      for (let i = 0; i < nCav; i++) {
        const x = c.cavernas[i * 3];
        const z = c.cavernas[i * 3 + 1];
        // A boca fica um pouco atrás do ponto de entrada (onde as pessoas param).
        const rot = c.cavernas[i * 3 + 2];
        const bx = x - Math.sin(rot) * 3;
        const bz = z - Math.cos(rot) * 3;
        p.set(bx, alturaEm(t, bx, bz) - 0.6, bz);
        q.setFromAxisAngle(eixoY, rot);
        s.set(1, 1, 1);
        inst.setMatrixAt(i, m.compose(p, q, s));
      }
      inst.computeBoundingSphere();
      this.grupo.add(inst);
      this.cavernas = inst;
    }

    // Arbustos: os com fruta mudam de cor conforme as frutinhas.
    const nArb = c.arbustos.length / 4;
    for (let i = 0; i < this.nFrutiferas; i++) this.instanciaArbusto.push(-1);
    if (nArb > 0) {
      const folhas = new THREE.IcosahedronGeometry(1.1, 0);
      folhas.scale(1.2, 0.8, 1.2);
      folhas.translate(0, 0.6, 0);
      const geo = pintar(folhas, '#ffffff');
      const matArb = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.materiais.push(matArb);
      const inst = new THREE.InstancedMesh(geo, matArb, nArb);
      for (let i = 0; i < nArb; i++) {
        const x = c.arbustos[i * 4];
        const z = c.arbustos[i * 4 + 1];
        const e = c.arbustos[i * 4 + 2];
        p.set(x, alturaEm(t, x, z) - 0.1, z);
        q.setFromAxisAngle(eixoY, x + z);
        s.set(e, e, e);
        inst.setMatrixAt(i, m.compose(p, q, s));
        const temFruta = c.arbustos[i * 4 + 3] === 1;
        inst.setColorAt(i, temFruta ? COR_ARBUSTO_FRUTA : COR_ARBUSTO);
        if (temFruta) this.instanciaArbusto.push(i);
      }
      inst.computeBoundingSphere();
      this.arbustos = inst;
      this.grupo.add(inst);
    }
  }

  /** Atualiza as frutas visíveis conforme os níveis (0 a 255) vindos da simulação. */
  atualizarFrutos(niveis: Uint8Array): void {
    const m = new THREE.Matrix4();
    const esc = new THREE.Matrix4();
    const cor = new THREE.Color();
    for (let i = 0; i < niveis.length; i++) {
      const nivel = niveis[i] / 255;
      if (i < this.nFrutiferas && this.frutas) {
        // As frutas encolhem até sumir conforme são colhidas.
        const k = nivel < 0.08 ? 0 : 0.35 + 0.65 * nivel;
        if (k === 0) {
          this.frutas.setMatrixAt(i, ZERO);
        } else {
          // Escala em volta do centro da copa: base × T(copa) × S(k) × T(-copa).
          esc.makeScale(k, k, k);
          m.copy(this.matrizesFrutas[i]).multiply(SUBIR_COPA).multiply(esc).multiply(DESCER_COPA);
          this.frutas.setMatrixAt(i, m);
        }
      } else {
        const inst = this.instanciaArbusto[i];
        if (inst >= 0 && this.arbustos) {
          cor.copy(COR_ARBUSTO).lerp(COR_ARBUSTO_FRUTA, nivel);
          this.arbustos.setColorAt(inst, cor);
        }
      }
    }
    if (this.frutas) this.frutas.instanceMatrix.needsUpdate = true;
    if (this.arbustos?.instanceColor) this.arbustos.instanceColor.needsUpdate = true;
  }
}

const COR_ARBUSTO = new THREE.Color('#4d8a37');
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const SUBIR_COPA = new THREE.Matrix4().makeTranslation(0, 4.6, 0);
const DESCER_COPA = new THREE.Matrix4().makeTranslation(0, -4.6, 0);
const COR_ARBUSTO_FRUTA = new THREE.Color('#9b3d4a');
