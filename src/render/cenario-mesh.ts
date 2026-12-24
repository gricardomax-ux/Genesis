import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DadosCenario, DadosTerreno } from '../shared/tipos';
import { materialNatural } from './texturas';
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

export function tronco(altura: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.25, 0.4, altura, 5);
  g.translate(0, altura / 2, 0);
  return pintar(g, '#6b4a2f');
}

/** Cacho de frutas de uma árvore frutífera (desenhado à parte para sumir quando colhido). */
export function geometriaFrutas(): THREE.BufferGeometry {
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

/** Número entre 0 e 1 que só depende da posição (vértices repetidos recebem o mesmo valor). */
function acaso(x: number, y: number, z: number): number {
  const v = Math.sin(x * 12.98 + y * 78.23 + z * 37.71) * 43758.55;
  return v - Math.floor(v);
}

/** Amassa a forma, para não parecer um sólido perfeito. */
function amassar(g: THREE.BufferGeometry, forca: number): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + (acaso(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - 0.5) * forca;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

/**
 * Folhagem: vários tufos irregulares. A luz trata a copa como um volume só (normais para fora do
 * centro), e as folhas de baixo e de dentro ficam mais escuras.
 */
export function folhagem(
  tufos: [number, number, number, number][],
  cor: string,
  base = 0.45,
  detalhe = 1,
): THREE.BufferGeometry {
  const g = mergeGeometries(
    tufos.map(([x, y, z, r]) => {
      const t = amassar(new THREE.IcosahedronGeometry(r, detalhe), 0.34);
      t.translate(x, y, z);
      return pintar(t, cor);
    }),
  )!;
  g.computeBoundingBox();
  const cx = g.boundingBox!;
  const centro = cx.getCenter(new THREE.Vector3());
  const alto = cx.max.y - cx.min.y;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(centro);
    const luz = base + (1.15 - base) * ((p.getY(i) - cx.min.y) / alto);
    c.setXYZ(i, c.getX(i) * luz, c.getY(i) * luz, c.getZ(i) * luz);
    v.y += alto * 0.15;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Árvore comum, frutífera e pinheiro. */
export function geometriasArvores(): THREE.BufferGeometry[] {
  const comum = mergeGeometries([
    tronco(4),
    folhagem(
      [
        [0.2, 5.9, 0, 2.1],
        [1.5, 4.7, 0.6, 1.6],
        [-1.4, 4.9, 0.7, 1.7],
        [0, 4.6, -1.5, 1.6],
      ],
      '#467a31',
    ),
  ])!;
  const frutifera = mergeGeometries([
    tronco(3.2),
    folhagem(
      [
        [0, 4.9, 0, 1.9],
        [1.2, 4, 0.7, 1.4],
        [-1.1, 4, -0.5, 1.5],
      ],
      '#5d9238',
    ),
  ])!;
  const camadas: THREE.BufferGeometry[] = [];
  for (let c = 0; c < 5; c++) {
    const cone = amassar(new THREE.ConeGeometry(2.5 - c * 0.45, 2.3, 9, 1, true), 0.22);
    cone.rotateY(c * 1.3);
    cone.translate(0, 2.6 + c * 1.25, 0);
    // Ponta dos galhos mais clara, miolo escuro.
    const g = pintar(cone, '#2c5a33');
    camadas.push(g);
  }
  const pinheiro = mergeGeometries([tronco(2.4), ...camadas])!;
  return [comum, frutifera, pinheiro];
}

export function geometriaPedra(): THREE.BufferGeometry {
  const geo = pintar(amassar(new THREE.IcosahedronGeometry(1.05, 1), 0.3), '#a39c92');
  geo.computeVertexNormals();
  return geo.scale(1.2, 0.7, 1);
}

/** Morro de pedra com a boca escura virada para +z. */
export function geometriaCaverna(): THREE.BufferGeometry {
  const rocha = new THREE.DodecahedronGeometry(1, 0);
  rocha.scale(7, 5, 6);
  rocha.translate(0, 1.5, -4.5);
  const boca = new THREE.CircleGeometry(2.6, 10, 0, Math.PI);
  boca.translate(0, 0, 1.7);
  return mergeGeometries([pintar(rocha, '#7d776f'), pintar(boca, '#0d0b0a')])!;
}

export interface PontoNaRocha {
  ponto: THREE.Vector3;
  normal: THREE.Vector3;
}

/** Primeiro ponto de rocha de caverna a partir de `origem` na direção `dir` (até 8 m). */
export function acharRocha(
  cavernas: THREE.InstancedMesh,
  origem: THREE.Vector3,
  dir: THREE.Vector3,
): PontoNaRocha | null {
  const raio = new THREE.Raycaster(origem, dir.clone().normalize(), 0, 8);
  const hit = raio.intersectObject(cavernas, false)[0];
  if (!hit || !hit.face || hit.instanceId === undefined) return null;
  const m = new THREE.Matrix4();
  cavernas.getMatrixAt(hit.instanceId, m);
  const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(m)).normalize();
  // A face tem que olhar para quem está pintando.
  if (normal.dot(dir) > 0) normal.negate();
  return { ponto: hit.point.clone(), normal };
}

/**
 * Todos os elementos do cenário com InstancedMesh (uma chamada de desenho por tipo).
 * As frutas das árvores e dos arbustos acompanham o quanto já foi colhido.
 */
export class CenarioMesh {
  /** Morros de pedra das cavernas (para grudar pinturas na rocha). */
  private cavernas: THREE.InstancedMesh | null = null;

  naRocha(origem: THREE.Vector3, dir: THREE.Vector3): PontoNaRocha | null {
    return this.cavernas && acharRocha(this.cavernas, origem, dir);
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
    const mat = materialNatural({ side: THREE.DoubleSide }, 'planta');
    this.materiais.push(mat);
    const matiz = new THREE.Color();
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
        // Cada árvore com um tom um pouco diferente.
        const v = acaso(x, 0, z);
        inst.setColorAt(k, matiz.setRGB(0.8 + v * 0.5, 0.85 + acaso(z, 1, x) * 0.3, 0.75 + v * 0.2));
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
      const geo = geometriaPedra();
      const matPedra = materialNatural({ flatShading: true }, 'pedra');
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
      const geo = geometriaCaverna();
      const matCav = materialNatural({ flatShading: true, side: THREE.DoubleSide }, 'pedra');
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
      const geo = folhagem(
        [
          [0, 0.7, 0, 0.95],
          [0.7, 0.45, 0.3, 0.7],
          [-0.6, 0.45, -0.4, 0.75],
        ],
        '#ffffff',
        0.4,
      );
      const matArb = materialNatural({}, 'planta');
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
