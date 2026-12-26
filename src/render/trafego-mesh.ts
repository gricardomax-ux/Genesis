/**
 * Quem passa pelas estradas e pelos trilhos: carroças e trens. O tanto de movimento vem da gente que vive
 * nas duas pontas. Cada um vai e volta no mesmo caminho, sempre pela sua mão.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import type { Caminho } from './estradas-mesh';
import { bola, tubo } from './formas';
import { CHAMINE_TREM, geoLocomotiva, geoVagao, montar } from './industria-geo';
import { geoAviao, geoCaminhao, geoCarro, geoTrator } from './moderna-geo';
import { Tx } from './materiais';
import { simplificar } from './malha-leve';
import { peneirar } from './peneira';
import { sorte } from './pecas';
import { caixa, viga } from './predios';
import { materialNatural } from './texturas';

type Geo = THREE.BufferGeometry;

/** Gente sentada, para quem dirige e quem viaja: só o corpo, sem rosto. */
export function geoSentado(x: number, y: number, z: number, roupa: string, pele: string): Geo {
  const l: Geo[] = [
    pintar(
      tubo(
        [
          [x, y, z, 0.17, 0.14],
          [x, y + 0.3, z - 0.02, 0.15, 0.12],
          [x, y + 0.5, z, 0.19, 0.11],
          [x, y + 0.56, z, 0.07, 0.07],
        ],
        8,
      ),
      roupa,
      Tx.Pano,
    ),
    pintar(bola([x, y + 0.7, z + 0.01], [0.095, 0.12, 0.105], 8), pele),
    pintar(bola([x, y + 0.75, z - 0.025], [0.105, 0.1, 0.105], 8), '#2a1f19', Tx.Pelo),
  ];
  for (const s of [-1, 1]) {
    l.push(viga([x + s * 0.08, y + 0.06, z], [x + s * 0.1, y + 0.05, z + 0.4], 0.07, roupa, 0, Tx.Pano, 6));
    l.push(
      viga([x + s * 0.1, y + 0.05, z + 0.4], [x + s * 0.1, y - 0.33, z + 0.44], 0.05, pele, 0, Tx.Liso, 6),
    );
    l.push(viga([x + s * 0.18, y + 0.48, z], [x + s * 0.14, y + 0.27, z + 0.3], 0.045, pele, 0, Tx.Liso, 5));
  }
  return montar(l);
}

/** Boi de canga, parado; quem o faz andar é o balanço. */
function boi(x: number, z: number): Geo {
  const c = '#7a5437';
  const l: Geo[] = [
    pintar(bola([x, 1.02, z], [0.33, 0.36, 0.78], 12), c, Tx.Pelo),
    pintar(bola([x, 1.18, z + 0.55], [0.27, 0.34, 0.36], 10), c, Tx.Pelo),
    pintar(bola([x, 1.2, z + 1.05], [0.15, 0.17, 0.27], 9), '#6b4830', Tx.Pelo),
    pintar(bola([x, 1.1, z + 1.28], [0.11, 0.1, 0.1], 7), '#3a2a22'),
    viga([x, 1.05, z - 0.75], [x, 0.5, z - 0.86], 0.03, '#4a3324', 0, Tx.Pelo),
  ];
  for (const s of [-1, 1]) {
    l.push(
      viga([x + s * 0.12, 1.33, z + 0.98], [x + s * 0.38, 1.52, z + 1.05], 0.035, '#ddd0b0', 0, Tx.Osso, 5),
    );
    for (const d of [-0.52, 0.5])
      l.push(
        viga([x + s * 0.18, 0.85, z + d], [x + s * 0.17, 0, z + d + 0.03], 0.075, '#5f412b', 0, Tx.Pelo, 6),
      );
  }
  return montar(l);
}

/** Carroça de quatro rodas puxada por dois bois, com quem a guia e a carga. */
export function geoCarroca(): Geo {
  const l: Geo[] = [
    caixa([0, 0.72, -1], [1.35, 0.1, 2.5], '#7b5a3c', Tx.Madeira, [0, 0.1]),
    boi(-0.45, 1.75),
    boi(0.45, 1.75),
    viga([0, 0.75, 0.2], [0, 1.05, 2.5], 0.05, '#6b4d33', 0),
    viga([-0.8, 1.45, 2.3], [0.8, 1.45, 2.3], 0.06, '#6b4d33', 0),
    geoSentado(0, 1.12, 0, '#7a6a52', '#8a5a3c'),
    caixa([0, 0.8, 0], [1.1, 0.3, 0.3], '#6b4d33', Tx.Madeira, [0, 0.1]),
  ];
  for (const s of [-1, 1]) {
    l.push(caixa([s * 0.66, 0.8, -1.1], [0.05, 0.45, 2.2], '#86633f', Tx.Madeira, [0, 0.1]));
    for (const z of [-1.8, -0.2]) {
      l.push(
        pintar(
          new THREE.TorusGeometry(0.44, 0.05, 6, 20).rotateY(Math.PI / 2).translate(s * 0.78, 0.46, z),
          '#5a4029',
          Tx.Madeira,
        ),
      );
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4;
        const [c, d] = [Math.cos(a) * 0.43, Math.sin(a) * 0.43];
        l.push(viga([s * 0.78, 0.46 + d, z + c], [s * 0.78, 0.46 - d, z - c], 0.025, '#6b4d33', 0));
      }
    }
  }
  for (let k = 0; k < 7; k++)
    l.push(
      pintar(
        bola([(sorte(k) - 0.5) * 0.7, 1.02 + (k % 2) * 0.22, -1.9 + k * 0.24], [0.27, 0.2, 0.24], 7),
        ['#b09a6a', '#a58a58', '#c4ad7d'][k % 3],
        Tx.Pano,
      ),
    );
  return montar(l);
}

/** O que anda: desenho, velocidade (m/s), e a distância do meio da estrada. */
interface Tipo {
  malha: THREE.InstancedMesh;
  veloz: number;
  lado: number;
}
const CAP = 90;
const VAGAO = 6.6;
/** O espaço de cada veículo na pista (m). */
const VAGA = 7.5;
const CORES_DE_CARRO = ['#c9c7c0', '#8f2f26', '#2d4f6b', '#3b3d40', '#c79a35'] as const;
/** Segundos entre um pouso e o outro no mesmo aeroporto, e quanto dura cada voo visível. */
const ENTRE_VOOS = 95;
const VOO = 38;

export class TrafegoMesh {
  readonly grupo = new THREE.Group();
  /** De onde sai fumaça de locomotiva agora. */
  readonly fumacas: THREE.Vector3[] = [];
  private readonly mat = materialNatural({ side: THREE.DoubleSide }, 'pedra');
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly um = new THREE.Vector3(1, 1, 1);
  private tipos: Record<string, Tipo> = {};
  /** Quem já está em cada lugar da pista neste quadro: x, z e para onde vai. */
  private readonly ocupado = new Map<number, [number, number, number, number][]>();

  /** Estradas e, à parte, as ruas das cidades. */
  constructor(private readonly caminhos: readonly (readonly Caminho[])[]) {}

  private tipo(qual: string, geo: () => Geo, veloz: number, lado: number): Tipo {
    const t = this.tipos[qual];
    if (t) return t;
    const g = geo();
    const malha = peneirar(new THREE.InstancedMesh(g, this.mat, CAP), {
      longe: simplificar(g, 0.3),
      ate: 55,
    });
    malha.frustumCulled = false;
    malha.count = 0;
    this.grupo.add(malha);
    return (this.tipos[qual] = { malha, veloz, lado });
  }

  /** Põe um veículo a `d` metros do começo do caminho, virado para onde vai. */
  private por(c: Caminho, t: Tipo, d: number, vai: boolean, trilho: boolean): THREE.Vector3 | null {
    const passos = trilho ? c.trem! : c.passos;
    if (t.malha.count >= CAP) return null;
    const k = d / 2;
    const i = Math.max(0, Math.min(passos.length - 2, Math.floor(k)));
    const [a, b, f] = [passos[i], passos[i + 1], Math.max(0, Math.min(1, k - i))];
    const lado = trilho ? 0 : vai ? t.lado : -t.lado;
    const [ax, az] = [a.x + a.lx * lado, a.z + a.lz * lado];
    const [bx, bz] = [b.x + b.lx * lado, b.z + b.lz * lado];
    const [ya, yb] = [a.y, b.y].map((y) => y + (trilho ? 0.28 : 0.06));
    const sobe = Math.atan2(yb - ya, Math.hypot(bx - ax, bz - az));
    const rumo = Math.atan2(bx - ax, bz - az) + (vai ? 0 : Math.PI);
    const [x, z] = [ax + (bx - ax) * f, az + (bz - az) * f];
    // Onde duas estradas viram uma só, ninguém anda por dentro do outro.
    if (!trilho) {
      const [i, j] = [Math.floor(x / VAGA), Math.floor(z / VAGA)];
      const d2 = [Math.sin(rumo), Math.cos(rumo)];
      for (let a = i - 1; a <= i + 1; a++)
        for (let b2 = j - 1; b2 <= j + 1; b2++)
          for (const o of this.ocupado.get(a * 1e5 + b2) ?? [])
            if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < VAGA * VAGA && o[2] * d2[0] + o[3] * d2[1] > 0.7)
              return null;
      const l = this.ocupado.get(i * 1e5 + j);
      const eu: [number, number, number, number] = [x, z, d2[0], d2[1]];
      if (l) l.push(eu);
      else this.ocupado.set(i * 1e5 + j, [eu]);
    }
    this.q.setFromEuler(this.e.set(vai ? -sobe : sobe, rumo, 0, 'YXZ'));
    this.p.set(x, ya + (yb - ya) * f, z);
    this.m.compose(this.p, this.q, this.um);
    t.malha.setMatrixAt(t.malha.count++, this.m);
    return this.p;
  }

  /** `tempo`: segundos do jogo. */
  atualizar(
    tempo: number,
    camera: THREE.Camera,
    aeroportos: THREE.Matrix4[],
    rocas: THREE.Matrix4[],
    dia: boolean,
  ): void {
    for (const t of Object.values(this.tipos)) t.malha.count = 0;
    this.ocupado.clear();
    for (const a of aeroportos) this.voar(a, tempo);
    if (dia) for (const r of rocas) this.lavrar(r, tempo);
    this.fumacas.length = 0;
    this.caminhos.flat().forEach((c, n) => {
      const longo = (c.passos.length - 1) * 2;
      if (longo < 30) return;
      const meio = c.passos[c.passos.length >> 1];
      const longe = Math.hypot(
        meio.x - camera.position.x,
        meio.z - camera.position.z,
        camera.position.y - meio.y,
      );
      if (longe > 1500 + longo) return;
      const semente = sorte(Math.round(c.passos[0].x * 3 + c.passos[0].z * 7) + n);
      if (c.via.anda === 2) {
        const quantos = Math.min(
          12,
          Math.ceil((longo / (c.via.rua ? 110 : 60)) * Math.min(2, c.via.gente / 200)),
        );
        CORES_DE_CARRO.forEach((cor, k) =>
          this.fila(
            c,
            this.tipo(cor, () => geoCarro(cor), 11, 1.3),
            tempo,
            sorte(semente * 57 + k),
            Math.floor((quantos + k) / CORES_DE_CARRO.length),
          ),
        );
        this.fila(c, this.tipo('caminhao', geoCaminhao, 11, 1.35), tempo, semente, Math.ceil(quantos / 5));
      } else if (c.via.anda === 1)
        this.fila(
          c,
          this.tipo('carroca', geoCarroca, 1.5, 0.85),
          tempo,
          semente,
          Math.min(5, Math.floor((longo / 90) * Math.min(2, c.via.gente / 250) + 0.4)),
        );
      const linha = c.trem ? (c.trem.length - 1) * 2 : 0;
      if (linha > 60) this.trem(c, tempo, semente, linha);
    });
    for (const t of Object.values(this.tipos)) t.malha.instanceMatrix.needsUpdate = true;
  }

  private fila(c: Caminho, t: Tipo, tempo: number, semente: number, quantos: number): void {
    const longo = (c.passos.length - 1) * 2;
    for (let k = 0; k < quantos; k++) {
      const v = t.veloz;
      const d =
        (tempo * v + (semente + (k + sorte(semente * 31 + k) * 0.6) / quantos) * longo * 2) % (longo * 2);
      this.por(c, t, d < longo ? d : longo * 2 - d, d < longo, false);
    }
  }

  /** Um avião decola, some no horizonte, e outro chega pelo lado de onde ele veio. */
  private voar(base: THREE.Matrix4, tempo: number): void {
    const t = this.tipo('aviao', geoAviao, 0, 0);
    if (t.malha.count >= CAP) return;
    const e = base.elements;
    const ciclo = (tempo + sorte(Math.round(e[12] * 3 + e[14])) * ENTRE_VOOS) % ENTRE_VOOS;
    const sai = ciclo < VOO;
    if (!sai && (ciclo < ENTRE_VOOS / 2 || ciclo > ENTRE_VOOS / 2 + VOO)) return;
    // u: segundos desde o chão, para quem sai; até o chão, para quem chega.
    const u = sai ? ciclo : ENTRE_VOOS / 2 + VOO - ciclo;
    const anda = 1.3 * u * u * (u < 20 ? 1 : 0) + (u >= 20 ? 520 + 52 * (u - 20) : 0);
    const x = sai ? -23 + anda : 22 - anda;
    const alto = Math.max(0, anda - 32);
    const y = 0.92 + alto * 0.2 * THREE.MathUtils.smoothstep(alto, 0, 90);
    const some = 0.55 * (1 - THREE.MathUtils.smoothstep(u, VOO - 5, VOO));
    const bico = THREE.MathUtils.smoothstep(alto, 0, 40) * (sai ? 0.2 : -0.06);
    this.q.setFromEuler(this.e.set(-bico, Math.PI / 2, 0, 'YXZ'));
    this.m.compose(this.p.set(x, y, 5.6), this.q, new THREE.Vector3(some, some, some)).premultiply(base);
    t.malha.setMatrixAt(t.malha.count++, this.m);
  }

  /** O trator vai e volta na roça de terra nua. */
  private lavrar(base: THREE.Matrix4, tempo: number): void {
    const t = this.tipo('trator', geoTrator, 0, 0);
    if (t.malha.count >= CAP) return;
    const volta = (tempo * 0.09 + sorte(Math.round(base.elements[12]))) % 2;
    const vai = volta < 1;
    const x = -1.9 + (vai ? volta : 2 - volta) * 3.8;
    this.q.setFromEuler(this.e.set(0, vai ? Math.PI / 2 : -Math.PI / 2, 0));
    this.m.compose(this.p.set(x, 0.12, vai ? -0.9 : 0.9), this.q, this.um.set(0.85, 0.85, 0.85));
    this.um.set(1, 1, 1);
    t.malha.setMatrixAt(t.malha.count++, this.m.premultiply(base));
  }

  /** Anda até a outra ponta, espera um pouco na estação e volta de ré, como os trens de linha curta. */
  private trem(c: Caminho, tempo: number, semente: number, longo: number): void {
    const loco = this.tipo('locomotiva', geoLocomotiva, 9, 0);
    const vagao = this.tipo('vagao', geoVagao, 9, 0);
    const vagoes = Math.min(4, Math.max(1, Math.floor(longo / 45)));
    const cabe = longo - vagoes * VAGAO - 8;
    if (cabe < 10) return;
    const viagem = cabe / loco.veloz + 6;
    const PARADO = 22;
    const ciclo = (viagem + PARADO) * 2;
    const t = (tempo + semente * ciclo) % ciclo;
    const ida = t < viagem + PARADO;
    const u = Math.min(1, (ida ? t : t - viagem - PARADO) / viagem);
    // Sai e chega devagar.
    const f = u * u * (3 - 2 * u);
    const d = vagoes * VAGAO + 4 + (ida ? f : 1 - f) * cabe;
    const frente = this.por(c, loco, d, true, true);
    if (frente && u < 1) this.fumacas.push(new THREE.Vector3(...CHAMINE_TREM).applyMatrix4(this.m));
    for (let k = 1; k <= vagoes; k++) this.por(c, vagao, d - k * VAGAO - 0.2, true, true);
  }
}
