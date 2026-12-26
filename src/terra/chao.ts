import * as THREE from 'three';
import { ALTURA, type Terra } from './dados';
import { encolhe, noGlobo, RAIO, referencia } from './esfera';

/** Quadrados por lado de cada pedaço. */
const Q = 32;
/** Pontos por lado, contando a saia (uma volta a mais, dobrada para baixo, que tapa as frestas). */
const P = Q + 3;
/** Quantas vezes o quadrado de 40 km pode ser dividido ao meio (9 = pedaços de 78 m). */
const NIVEL_MAX = 9;
/** Divide enquanto a câmera estiver a menos de tantos lados do pedaço. */
const PERTO = 1.5;
const GUARDADOS = 420;
/** Montanha mais alta possível, para saber o que aparece atrás do horizonte. */
const PICO = 170;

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

/**
 * Malha de um pedaço do globo, com a origem no centro dele. `normal` está nos eixos do lugar (leste,
 * cima, sul), e `mapa` guarda onde cada ponto fica no mapa.
 */
export function malhaPedaco(
  terra: Terra,
  cx: number,
  cz: number,
  larg: number,
  lado: number,
  /** Onde há piso por cima, a terra fica um pouco mais baixa e não aparece no meio dele. */
  coberto: (x: number, z: number) => boolean = () => false,
): THREE.BufferGeometry {
  const px = larg / Q;
  const pz = lado / Q;
  const alt = new Float32Array(P * P);
  // Uma volta além do pedaço: as normais da borda batem com as do vizinho.
  for (let j = 0; j < P; j++)
    for (let i = 0; i < P; i++) {
      const [x, z] = [cx + (i - 1) * px - larg / 2, cz + (j - 1) * pz - lado / 2];
      let h = terra.altura(x, z) - (lado < 700 && coberto(x, z) ? 1.1 : 0);
      // Os quadrados grandes não acompanham o corte da estrada: a terra cede um pouco em volta dela.
      const e = lado < 2600 ? terra.aterros.estradaEm(x, z) : null;
      if (e && e[0] < pz * 0.75) h = Math.min(h, e[1] - 0.12 - pz * 0.03);
      alt[j * P + i] = h;
    }
  const pos = new Float32Array(P * P * 3);
  const nor = new Float32Array(P * P * 3);
  const mapa = new Float32Array(P * P * 2);
  const paraDentro = referencia(cx, cz, 0, new THREE.Matrix4()).invert();
  const v = new THREE.Vector3();
  const saia = 1 + lado * 0.04;
  for (let j = 0; j < P; j++) {
    const jj = Math.min(Q + 1, Math.max(1, j));
    const z = cz + (jj - 1) * pz - lado / 2;
    const ex = encolhe(z);
    for (let i = 0; i < P; i++) {
      const k = j * P + i;
      const ii = Math.min(Q + 1, Math.max(1, i));
      const x = cx + (ii - 1) * px - larg / 2;
      const m = jj * P + ii;
      noGlobo(x, z, alt[m] - (ii !== i || jj !== j ? saia : 0), v).applyMatrix4(paraDentro);
      v.toArray(pos, k * 3);
      v.set((alt[m - 1] - alt[m + 1]) / (2 * px * ex), 1, (alt[m - P] - alt[m + P]) / (2 * pz));
      v.normalize().toArray(nor, k * 3);
      mapa[k * 2] = x;
      mapa[k * 2 + 1] = z;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('mapa', new THREE.BufferAttribute(mapa, 2));
  g.setIndex(INDICES);
  g.computeBoundingSphere();
  return g;
}

interface Pedaco {
  mesh: THREE.Mesh;
  /** Lugar do pedaço no globo. */
  lugar: THREE.Matrix4;
  usado: number;
  area: Area;
  /** O chão mudou desde que ele foi feito. */
  velho?: boolean;
}

/** x, z do centro, largura e lado no mapa. */
type Area = [x: number, z: number, larg: number, lado: number];

/** Em que pedaços um pedaço se divide: perto dos polos, onde ele é estreito, só de norte a sul. */
export function dividir([x, z, larg, lado]: Area): Area[] {
  const q = lado / 4;
  const maisLargo = encolhe(Math.max(0, Math.abs(z) - lado / 2));
  if (larg * maisLargo < lado * 0.6)
    return [
      [x, z - q, larg, lado / 2],
      [x, z + q, larg, lado / 2],
    ];
  const p = larg / 4;
  return [-p, p].flatMap((dx) => [-q, q].map((dz): Area => [x + dx, z + dz, larg / 2, lado / 2]));
}

/**
 * O chão do planeta em pedaços: pequenos e detalhados perto da câmera, grandes longe. Um pedaço só
 * dá lugar aos menores quando todos estão prontos, então nunca aparece buraco.
 */
export class ChaoTerra {
  readonly grupo = new THREE.Group();
  private readonly pedacos = new Map<string, Pedaco>();
  private quadro = 0;
  private fila: { chave: string; area: Area; urgencia: number }[] = [];
  /** Câmera no globo, e onde ela está no mapa. */
  private readonly cam = new THREE.Vector3();
  /** Onde ela estava na última divisão do chão. */
  private readonly visto = new THREE.Vector3(1e9, 0, 0);
  private camX = 0;
  private camZ = 0;
  /** Ângulo, visto do centro da Terra, até onde algo ainda aparece. */
  private alcance = 0;
  private readonly ponto = new THREE.Vector3();

  constructor(
    private readonly terra: Terra,
    private readonly material: THREE.Material,
  ) {}

  /** Ver malhaPedaco. */
  coberto: (x: number, z: number) => boolean = () => false;

  /** Pedaços ainda por fazer. */
  get pendentes(): number {
    return this.fila.length;
  }

  /**
   * `camera`: posição na cena; `alvo`: referência do ponto que está na origem da cena.
   * `ms`: quanto tempo pode gastar criando pedaços neste quadro.
   */
  atualizar(camera: THREE.Vector3, alvo: THREE.Matrix4, ms: number): void {
    const c = this.cam.copy(camera).applyMatrix4(alvo);
    const r = c.length();
    // Câmera quase parada e tudo pronto: a divisão do chão continua a mesma.
    if (this.fila.length || c.distanceTo(this.visto) > Math.max(0.3, (r - RAIO) * 0.004)) {
      this.visto.copy(c);
      this.repartir(c, r, ms);
    }
    this.renovar(ms);
    const daqui = alvo.clone().invert();
    for (const p of this.pedacos.values()) {
      if (!p.mesh.visible) continue;
      p.mesh.matrix.multiplyMatrices(daqui, p.lugar);
      p.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /** O chão mudou nestes círculos do mapa [x, z, raio]: os pedaços que os tocam são refeitos no lugar. */
  refazer(areas: [number, number, number][]): void {
    const volta = 2 * ALTURA;
    for (const p of this.pedacos.values()) {
      const [x, z, larg, lado] = p.area;
      p.velho ||= areas.some(([ax, az, r]) => {
        const dx = Math.abs(ax - x - Math.round((ax - x) / volta) * volta);
        return dx < larg / 2 + r / encolhe(az) && Math.abs(az - z) < lado / 2 + r;
      });
      this.velhos ||= !!p.velho;
    }
  }
  private velhos = false;

  /** Refaz os pedaços à vista que ficaram velhos, por no máximo `ms`. */
  renovar(ms: number): void {
    if (!this.velhos) return;
    const fim = performance.now() + ms;
    for (const p of this.pedacos.values()) {
      if (!p.velho || !p.mesh.visible) continue;
      this.soltar(p);
      p.mesh.geometry = malhaPedaco(this.terra, ...p.area, this.coberto);
      p.velho = false;
      if (performance.now() > fim) return;
    }
  }

  private repartir(c: THREE.Vector3, r: number, ms: number): void {
    this.quadro++;
    this.fila = [];
    for (const p of this.pedacos.values()) p.mesh.visible = false;
    this.camX = Math.atan2(c.x, c.z) * RAIO;
    this.camZ = -Math.asin(c.y / r) * RAIO;
    this.alcance = Math.acos(Math.min(1, RAIO / r)) + Math.acos(RAIO / (RAIO + PICO));
    for (const x of [-ALTURA / 2, ALTURA / 2]) this.visitar([x, 0, ALTURA, ALTURA], 0);
    this.fila.sort((a, b) => a.urgencia - b.urgencia);
    const fim = performance.now() + ms;
    for (const f of this.fila) {
      this.criar(f.chave, f.area);
      if (performance.now() > fim) break;
    }
    if (this.pedacos.size > GUARDADOS) this.limpar();
  }

  private visitar(area: Area, nivel: number): void {
    const [x, z, larg, lado] = area;
    // Ponto do pedaço mais perto da câmera, dando a volta no globo pelo lado mais curto.
    const volta = 2 * ALTURA;
    let dx = this.camX - x;
    dx -= Math.round(dx / volta) * volta;
    const px = x + Math.max(-larg / 2, Math.min(larg / 2, dx));
    const pz = z + Math.max(-lado / 2, Math.min(lado / 2, this.camZ - z));
    const p = noGlobo(px, pz, 0, this.ponto);
    const dist = p.distanceTo(this.cam);
    const angulo = Math.acos(Math.min(1, p.dot(this.cam) / (RAIO * this.cam.length())));
    // Atrás do horizonte (com folga: o ponto mais perto é aproximado nos pedaços enormes).
    if (nivel > 2 && angulo > this.alcance + (lado / RAIO) * 0.3) return;

    const chave = area.join(':');
    const eu = this.pedacos.get(chave);
    if (nivel < NIVEL_MAX && dist < lado * PERTO) {
      const filhos = dividir(area);
      let prontos = true;
      for (const f of filhos) {
        const k = f.join(':');
        const q = this.pedacos.get(k);
        if (q) q.usado = this.quadro;
        else {
          prontos = false;
          this.fila.push({ chave: k, area: f, urgencia: nivel * 1e6 + dist });
        }
      }
      if (prontos) {
        if (eu) eu.usado = this.quadro;
        for (const f of filhos) this.visitar(f, nivel + 1);
        return;
      }
    }
    if (eu) {
      eu.usado = this.quadro;
      eu.mesh.visible = true;
    } else this.fila.push({ chave, area, urgencia: -1 });
  }

  private criar(chave: string, area: Area): void {
    if (this.pedacos.has(chave)) return;
    const mesh = new THREE.Mesh(malhaPedaco(this.terra, ...area, this.coberto), this.material);
    mesh.visible = false;
    // Depois das casas, plantas e pessoas: o chão que elas tapam nem é pintado.
    mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    this.grupo.add(mesh);
    const lugar = referencia(area[0], area[1], 0, new THREE.Matrix4());
    this.pedacos.set(chave, { mesh, lugar, usado: this.quadro, area });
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
}
