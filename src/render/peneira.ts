/**
 * Só vai para a placa de vídeo o que a câmera vê. Quem monta a cena enche uma InstancedMesh com tudo o
 * que existe; a peneira copia para outras duas (perto e longe) só as cópias que aparecem na tela.
 */
import * as THREE from 'three';
import { indexar } from './malha-leve';

/** Quanto detalhe o aparelho aguenta (0,4 a 1): encurta as distâncias em que as coisas ficam detalhadas. */
export const DETALHE = { valor: 1 };

/** Camada das malhas completas: nenhuma câmera olha para ela. */
const GUARDADA = 1;
/** Menor que isto (raio / distância) não dá um pontinho na tela. */
const SOME = 0.0014;

interface Jeito {
  /** Forma simples para quem está a mais de `ate` metros (para uma cópia de tamanho 1). */
  longe?: THREE.BufferGeometry;
  ate?: number;
  /** Metros a mais no tamanho, para formas que o shader deforma. */
  folga?: number;
}

type Lista = Float32Array;
interface Par {
  de: THREE.BufferAttribute;
  para: THREE.InstancedBufferAttribute;
}

const EM_USO = new WeakMap<THREE.Object3D, Peneira>();

/** O olho da câmera no espaço de uma malha: planos da tela, posição e direção. */
export class Olhar {
  readonly pos = new THREE.Vector3();
  readonly frente = new THREE.Vector3();
  private readonly planos = new Float64Array(20);
  private readonly tela = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  private projecao = 0;
  private detalhe = 0;
  private readonly antes = [new THREE.Vector3(1e9, 0, 0), new THREE.Vector3()];

  /**
   * Põe o olho no espaço de `mundo`. Devolve se ele andou ou virou o bastante para refazer as contas
   * (o corte tem folga, então pequenos movimentos não mudam o que aparece).
   */
  mudou(camera: THREE.Camera, mundo: THREE.Matrix4, sempre: boolean): boolean {
    const m = this.m.copy(mundo).invert();
    this.pos.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(m);
    this.frente.setFromMatrixColumn(camera.matrixWorld, 2).negate().transformDirection(m);
    const e = camera.projectionMatrix.elements;
    const projecao = e[0] + e[5] * 3 + e[8] * 7 + e[9] * 11;
    if (
      !sempre &&
      projecao === this.projecao &&
      this.detalhe === DETALHE.valor &&
      this.pos.distanceToSquared(this.antes[0]) < 1.5 * 1.5 &&
      this.frente.dot(this.antes[1]) > 0.9994
    )
      return false;
    this.projecao = projecao;
    this.detalhe = DETALHE.valor;
    this.antes[0].copy(this.pos);
    this.antes[1].copy(this.frente);
    m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mundo);
    this.tela.setFromProjectionMatrix(m);
    // O plano do fundo fica de fora: a névoa já esconde o que está longe.
    [0, 1, 2, 3, 5].forEach((q, k) => {
      const p = this.tela.planes[q];
      this.planos.set([p.normal.x, p.normal.y, p.normal.z, p.constant], k * 4);
    });
    return true;
  }

  /** Distância até a esfera, ou -1 se ela não aparece. */
  ve(x: number, y: number, z: number, raio: number): number {
    const d = Math.hypot(x - this.pos.x, y - this.pos.y, z - this.pos.z);
    if (raio < d * SOME) return -1;
    const r = raio + 1.6 + d * 0.04;
    const p = this.planos;
    for (let k = 0; k < 20; k += 4) if (p[k] * x + p[k + 1] * y + p[k + 2] * z + p[k + 3] < -r) return -1;
    return d;
  }
}

class Peneira {
  private readonly olhar = new Olhar();
  private readonly saidas: { malha: THREE.InstancedMesh; pares: Par[]; n: number }[] = [];
  private versao = -1;
  private quantas = -1;
  private readonly centro = new THREE.Vector3();
  private readonly raio: number;

  constructor(
    private readonly fonte: THREE.InstancedMesh,
    private readonly jeito: Jeito,
  ) {
    const esfera = new THREE.Sphere();
    const g = fonte.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    esfera.copy(g.boundingSphere!);
    this.centro.copy(esfera.center);
    this.raio = esfera.radius + (jeito.folga ?? 0);
    fonte.layers.set(GUARDADA);
    this.abrir(g);
    if (jeito.longe) this.abrir(jeito.longe);
  }

  private abrir(forma: THREE.BufferGeometry): void {
    const { fonte } = this;
    const geo = new THREE.BufferGeometry();
    const leve = indexar(forma);
    for (const [nome, a] of Object.entries(leve.attributes))
      if (!(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) geo.setAttribute(nome, a);
    geo.setIndex(leve.index);
    const cabem = fonte.instanceMatrix.count;
    const malha = new THREE.InstancedMesh(geo, fonte.material, 0);
    const copia = (de: THREE.BufferAttribute): Par => {
      const para = new THREE.InstancedBufferAttribute(new Float32Array(cabem * de.itemSize), de.itemSize);
      para.setUsage(THREE.DynamicDrawUsage);
      return { de, para };
    };
    const pares = [copia(fonte.instanceMatrix)];
    malha.instanceMatrix = pares[0].para;
    for (const [nome, a] of Object.entries(fonte.geometry.attributes))
      if ((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) {
        const p = copia(a as THREE.BufferAttribute);
        geo.setAttribute(nome, p.para);
        pares.push(p);
      }
    malha.frustumCulled = false;
    malha.matrixAutoUpdate = false;
    malha.renderOrder = fonte.renderOrder;
    malha.count = 0;
    malha.visible = false;
    fonte.add(malha);
    this.saidas.push({ malha, pares, n: 0 });
  }

  /** A cor por cópia pode aparecer depois de a malha estar pronta. */
  private comCor(): void {
    const de = this.fonte.instanceColor;
    if (!de || this.saidas[0].malha.instanceColor) return;
    for (const s of this.saidas) {
      const para = new THREE.InstancedBufferAttribute(new Float32Array(de.count * 3), 3);
      para.setUsage(THREE.DynamicDrawUsage);
      s.malha.instanceColor = para;
      s.pares.push({ de, para });
    }
  }

  passar(camera: THREE.Camera): void {
    const { fonte, saidas } = this;
    const n = fonte.count;
    if (!n && !this.quantas) return;
    this.comCor();
    let versao = 0;
    for (const p of saidas[0].pares) versao += p.de.version;
    const mexeu = versao !== this.versao || n !== this.quantas;
    if (!this.olhar.mudou(camera, fonte.matrixWorld, mexeu)) return;
    this.versao = versao;
    this.quantas = n;
    for (const s of saidas) s.n = 0;
    const m = fonte.instanceMatrix.array as Lista;
    const { x: cx, y: cy, z: cz } = this.centro;
    const ate = (this.jeito.ate ?? 1e9) * DETALHE.valor;
    for (let i = 0, o = 0; i < n; i++, o += 16) {
      const e2 = Math.max(
        m[o] * m[o] + m[o + 1] * m[o + 1] + m[o + 2] * m[o + 2],
        m[o + 4] * m[o + 4] + m[o + 5] * m[o + 5] + m[o + 6] * m[o + 6],
        m[o + 8] * m[o + 8] + m[o + 9] * m[o + 9] + m[o + 10] * m[o + 10],
      );
      if (e2 < 1e-8) continue;
      const e = Math.sqrt(e2);
      const d = this.olhar.ve(
        m[o] * cx + m[o + 4] * cy + m[o + 8] * cz + m[o + 12],
        m[o + 1] * cx + m[o + 5] * cy + m[o + 9] * cz + m[o + 13],
        m[o + 2] * cx + m[o + 6] * cy + m[o + 10] * cz + m[o + 14],
        this.raio * e,
      );
      if (d < 0) continue;
      const s = saidas[d > ate * e && saidas.length > 1 ? 1 : 0];
      const q = s.n++;
      for (const { de, para } of s.pares) {
        const t = de.itemSize;
        const [a, b] = [de.array, para.array];
        for (let k = 0; k < t; k++) b[q * t + k] = a[i * t + k];
      }
    }
    for (const s of saidas) {
      s.malha.count = s.n;
      s.malha.visible = s.n > 0;
      if (!s.n) continue;
      for (const { para } of s.pares) {
        para.clearUpdateRanges();
        para.addUpdateRange(0, s.n * para.itemSize);
        para.needsUpdate = true;
      }
    }
  }
}

/** Daqui em diante, só o que aparece na tela desta malha é desenhado. Quem a enche não muda nada. */
export function peneirar<T extends THREE.InstancedMesh>(malha: T, jeito: Jeito = {}): T {
  if (malha.geometry.getAttribute('position')?.count) EM_USO.set(malha, new Peneira(malha, jeito));
  return malha;
}

/** Antes de desenhar: passa a peneira em tudo o que está visível na cena. */
export function passarPeneiras(cena: THREE.Object3D, camera: THREE.Camera): void {
  cena.traverseVisible((o) => EM_USO.get(o)?.passar(camera));
}

/** Para procurar com raio nas malhas guardadas. */
export const verGuardadas = (r: THREE.Raycaster): void => r.layers.enable(GUARDADA);
