import * as THREE from 'three';
import { ALTURA, LARGURA, type Terra } from './dados';

/** Quadrados por lado de cada pedaço. */
const Q = 32;
/** Pontos por lado, contando a saia (uma volta a mais, dobrada para baixo, que tapa as frestas). */
const P = Q + 3;
/** Quantas vezes o quadrado de 40 km pode ser dividido ao meio (9 = pedaços de 78 m). */
const NIVEL_MAX = 9;
/** Divide enquanto a câmera estiver a menos de tantos lados do pedaço. */
const PERTO = 1.5;
const GUARDADOS = 420;

const INDICES = (() => {
  const s = new Uint16Array((P - 1) * (P - 1) * 6);
  let p = 0;
  for (let j = 0; j < P - 1; j++)
    for (let i = 0; i < P - 1; i++) {
      const a = j * P + i;
      s.set([a, a + P, a + 1, a + 1, a + P, a + P + 1], p);
      p += 6;
    }
  return new THREE.BufferAttribute(s, 1);
})();

/** Malha de um pedaço do planeta, com a origem no centro dele. */
export function malhaPedaco(terra: Terra, cx: number, cz: number, lado: number): THREE.BufferGeometry {
  const passo = lado / Q;
  const alt = new Float32Array(P * P);
  // Uma volta além do pedaço: as normais da borda batem com as do vizinho.
  for (let j = 0; j < P; j++)
    for (let i = 0; i < P; i++)
      alt[j * P + i] = terra.altura(cx + (i - 1) * passo - lado / 2, cz + (j - 1) * passo - lado / 2);
  const pos = new Float32Array(P * P * 3);
  const nor = new Float32Array(P * P * 3);
  const saia = 1 + lado * 0.04;
  for (let j = 0; j < P; j++)
    for (let i = 0; i < P; i++) {
      const k = (j * P + i) * 3;
      const ii = Math.min(Q + 1, Math.max(1, i));
      const jj = Math.min(Q + 1, Math.max(1, j));
      const m = jj * P + ii;
      pos[k] = (ii - 1) * passo - lado / 2;
      pos[k + 1] = alt[m] - (ii !== i || jj !== j ? saia : 0);
      pos[k + 2] = (jj - 1) * passo - lado / 2;
      const nx = alt[m - 1] - alt[m + 1];
      const nz = alt[m - P] - alt[m + P];
      const l = 1 / Math.hypot(nx, 2 * passo, nz);
      nor[k] = nx * l;
      nor[k + 1] = 2 * passo * l;
      nor[k + 2] = nz * l;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(INDICES);
  g.computeBoundingSphere();
  return g;
}

interface Pedaco {
  mesh: THREE.Mesh;
  usado: number;
}

/**
 * O chão do planeta em pedaços: pequenos e detalhados perto da câmera, grandes longe. Um pedaço só
 * dá lugar aos quatro menores quando todos estão prontos, então nunca aparece buraco.
 */
export class ChaoTerra {
  readonly grupo = new THREE.Group();
  private readonly pedacos = new Map<string, Pedaco>();
  private quadro = 0;
  private fila: { chave: string; x: number; z: number; lado: number; urgencia: number }[] = [];

  constructor(
    private readonly terra: Terra,
    private readonly material: THREE.Material,
  ) {}

  /** Pedaços ainda por fazer. */
  get pendentes(): number {
    return this.fila.length;
  }

  /** `ms`: quanto tempo pode gastar criando pedaços neste quadro. */
  atualizar(camera: THREE.Vector3, ms: number): void {
    this.quadro++;
    this.fila = [];
    for (const p of this.pedacos.values()) p.mesh.visible = false;
    const lado = ALTURA;
    // O mapa dá a volta: desenha também as cópias dos dois lados.
    for (let c = -3; c <= 2; c++) this.visitar(camera, c * lado + lado / 2, 0, lado, 0);
    this.fila.sort((a, b) => a.urgencia - b.urgencia);
    const fim = performance.now() + ms;
    for (const f of this.fila) {
      this.criar(f.chave, f.x, f.z, f.lado);
      if (performance.now() > fim) break;
    }
    if (this.pedacos.size > GUARDADOS) this.limpar();
  }

  private visitar(cam: THREE.Vector3, x: number, z: number, lado: number, nivel: number): void {
    const m = lado / 2;
    const dist = Math.hypot(
      Math.max(0, Math.abs(cam.x - x) - m),
      cam.y,
      Math.max(0, Math.abs(cam.z - z) - m),
    );
    if (nivel === 0 && dist > LARGURA) return;
    const chave = `${lado}:${x}:${z}`;
    const eu = this.pedacos.get(chave);
    if (nivel < NIVEL_MAX && dist < lado * PERTO) {
      const q = lado / 4;
      const filhos = [
        [x - q, z - q],
        [x + q, z - q],
        [x - q, z + q],
        [x + q, z + q],
      ];
      let prontos = true;
      for (const [fx, fz] of filhos) {
        const k = `${m}:${fx}:${fz}`;
        const f = this.pedacos.get(k);
        if (f) f.usado = this.quadro;
        else {
          prontos = false;
          this.fila.push({ chave: k, x: fx, z: fz, lado: m, urgencia: nivel * 1e5 + dist });
        }
      }
      // Sem o pai pronto não há o que mostrar no lugar: melhor descer do que deixar buraco.
      if (prontos) {
        if (eu) eu.usado = this.quadro;
        for (const [fx, fz] of filhos) this.visitar(cam, fx, fz, m, nivel + 1);
        return;
      }
    }
    if (eu) {
      eu.usado = this.quadro;
      eu.mesh.visible = true;
    } else this.fila.push({ chave, x, z, lado, urgencia: -1 });
  }

  private criar(chave: string, x: number, z: number, lado: number): void {
    if (this.pedacos.has(chave)) return;
    const mesh = new THREE.Mesh(malhaPedaco(this.terra, x, z, lado), this.material);
    mesh.position.set(x, 0, z);
    mesh.visible = false;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.grupo.add(mesh);
    this.pedacos.set(chave, { mesh, usado: this.quadro });
  }

  /** Joga fora os pedaços que não aparecem há mais tempo. */
  private limpar(): void {
    const velhos = [...this.pedacos].filter(([, p]) => p.usado < this.quadro - 2);
    velhos.sort((a, b) => a[1].usado - b[1].usado);
    for (const [k, p] of velhos.slice(0, this.pedacos.size - GUARDADOS + 60)) {
      this.grupo.remove(p.mesh);
      this.soltar(p);
      this.pedacos.delete(k);
    }
  }

  private soltar(p: Pedaco): void {
    // Os índices são divididos por todos os pedaços: não podem ir junto.
    p.mesh.geometry.setIndex(null);
    p.mesh.geometry.dispose();
  }

  descartar(): void {
    for (const p of this.pedacos.values()) this.soltar(p);
    this.pedacos.clear();
    this.grupo.clear();
  }
}
