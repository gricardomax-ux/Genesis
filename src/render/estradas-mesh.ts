/**
 * Estradas, pontes e trilhos: uma fita que acompanha o relevo de ponta a ponta. Onde há água embaixo, a
 * fita sobe num arco de pedra. Quem passa por elas (carroças, carros, trens) anda aqui também.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { juntar } from './formas';
import { Tx } from './materiais';
import { materialNatural } from './texturas';

/** Uma estrada já com os lugares da cena. Um ponto que está longe demais vem como NaN. */
export interface ViaNaCena {
  piso: number;
  /** Até onde já tem asfalto por cima (0 a 1). */
  asfalto?: number;
  trilho: number;
  gente: number;
  anda: number;
  /** É rua de cidade, desenhada à parte (ver RuasMesh). */
  rua?: boolean;
  pts: Float32Array;
}

/** Amostra da fita: centro, para que lado vai, altura e se é ponte. */
export interface Passo {
  x: number;
  z: number;
  /** Para o lado. */
  lx: number;
  lz: number;
  y: number;
  ponte: boolean;
}
export interface Caminho {
  via: ViaNaCena;
  passos: Passo[];
  /** Linha do trem, quando já dá para ir de uma ponta à outra. */
  trem?: Passo[];
}

/** Ver Piso em sim/mundo/estradas.ts. */
const ASFALTO = 1;
const LARGO = [3.2, 5.4];
const COR = ['#8b8374', '#55534f'];
const PASSO = 2;
/** Quadrado do índice de estradas (m). */
const CASA = 24;
/** Do meio da estrada ao meio do trilho (m). */
const LADO_TRILHO = 6.5;

export class EstradasMesh {
  readonly grupo = new THREE.Group();
  /** Um pedaço por caminho, para só desenhar os que a câmera vê. */
  private readonly pedacos: { malha: THREE.Mesh; miudo: boolean }[] = [];
  private readonly mat = materialNatural(
    { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 },
    'pedra',
  );
  private pontes: Passo[] = [];
  /** Caminhos prontos, para quem anda neles. */
  readonly caminhos: Caminho[] = [];

  constructor(
    private readonly altura: (x: number, z: number) => number,
    private readonly superficie: (x: number, z: number) => number,
    private readonly molhado: (x: number, z: number) => boolean,
  ) {}

  /** Altura do tabuleiro da ponte em (x, z), ou -Infinity. */
  pisoEm(x: number, z: number): number {
    for (const p of this.pontes) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 4.5) return p.y;
    return -Infinity;
  }

  /** Alguma estrada passa a menos de 4 m daqui? */
  passaEm(x: number, z: number): boolean {
    const l = this.trechos.get(Math.floor(x / CASA) * 1e5 + Math.floor(z / CASA));
    if (!l) return false;
    for (let k = 0; k < l.length; k += 4) {
      const [ax, az, bx, bz] = [l[k], l[k + 1], l[k + 2], l[k + 3]];
      const [ux, uz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
      if ((ax + ux * t - x) ** 2 + (az + uz * t - z) ** 2 < 16) return true;
    }
    return false;
  }
  /** Os trechos de estrada que passam em cada quadrado (ou a menos de 4 m dele). */
  private readonly trechos = new Map<number, number[]>();
  private porTrechos(vias: ViaNaCena[]): void {
    this.trechos.clear();
    for (const { pts } of vias)
      for (let k = 2; k < pts.length; k += 2) {
        const [ax, az, bx, bz] = [pts[k - 2], pts[k - 1], pts[k], pts[k + 1]];
        if (!(ax + az + bx + bz < Infinity)) continue;
        const casa = (v: number) => Math.floor(v / CASA);
        for (let i = casa(Math.min(ax, bx) - 4); i <= casa(Math.max(ax, bx) + 4); i++)
          for (let j = casa(Math.min(az, bz) - 4); j <= casa(Math.max(az, bz) + 4); j++) {
            const l = this.trechos.get(i * 1e5 + j);
            if (l) l.push(ax, az, bx, bz);
            else this.trechos.set(i * 1e5 + j, [ax, az, bx, bz]);
          }
      }
  }

  receber(vias: ViaNaCena[]): void {
    this.porTrechos(vias);
    for (const { malha } of this.pedacos) {
      this.grupo.remove(malha);
      malha.geometry.dispose();
    }
    this.pedacos.length = 0;
    this.pontes = [];
    this.caminhos.length = 0;
    for (const v of vias) {
      const passos = this.andar(v);
      for (const trecho of partes(passos)) {
        if (trecho.length < 3) continue;
        const caminho: Caminho = { via: v, passos: trecho };
        this.caminhos.push(caminho);
        const l: THREE.BufferGeometry[] = [];
        const lisos = v.piso === ASFALTO ? trecho.length : Math.floor(trecho.length * (v.asfalto ?? 0));
        if (lisos > 1) this.fita(l, trecho.slice(0, lisos), ASFALTO);
        if (lisos < trecho.length - 1) this.fita(l, trecho.slice(Math.max(0, lisos - 1)), v.piso);
        this.pontesDe(l, trecho, LARGO[lisos ? ASFALTO : v.piso] / 2);
        if (v.trilho > 0) {
          const n = Math.floor(trecho.length * v.trilho);
          const t: THREE.BufferGeometry[] = [];
          const linha = this.aoLado(trecho.slice(0, n));
          if (linha.length > 2) {
            this.trilhos(t, linha);
            this.pontesDe(t, linha, 1.5);
          }
          if (v.trilho >= 1) caminho.trem = linha;
          this.por(t, true);
        }
        this.por(l, false);
      }
    }
  }

  private por(l: THREE.BufferGeometry[], miudo: boolean): void {
    if (!l.length) return;
    const malha = new THREE.Mesh(juntar(l), this.mat);
    malha.geometry.computeBoundingSphere();
    this.pedacos.push({ malha, miudo });
    this.grupo.add(malha);
  }

  /** Dormentes e trilhos somem de quem está longe demais para vê-los. */
  atualizar(camera: THREE.Camera): void {
    for (const { malha, miudo } of this.pedacos) {
      const b = malha.geometry.boundingSphere!;
      if (miudo) malha.visible = b.center.distanceTo(camera.position) - b.radius < 480;
    }
  }

  /** Um ponto a cada dois metros, até onde ela foi aberta. */
  private andar(v: ViaNaCena): (Passo | null)[] {
    const out: (Passo | null)[] = [];
    const n = v.pts.length / 2;
    let resto = 0;
    for (let k = 1; k < n; k++) {
      const [x0, z0, x1, z1] = [v.pts[k * 2 - 2], v.pts[k * 2 - 1], v.pts[k * 2], v.pts[k * 2 + 1]];
      const d = Math.hypot(x1 - x0, z1 - z0);
      if (Number.isNaN(d)) {
        if (out[out.length - 1]) out.push(null);
        continue;
      }
      const [dx, dz] = [(x1 - x0) / d, (z1 - z0) / d];
      for (; resto < d; resto += PASSO) {
        const [x, z] = [x0 + dx * resto, z0 + dz * resto];
        const chao = this.altura(x, z);
        const ponte = this.molhado(x, z);
        out.push({ x, z, lx: dz, lz: -dx, y: ponte ? this.superficie(x, z) : chao, ponte });
      }
      resto -= d;
    }
    return this.erguerPontes(out);
  }

  /** O tabuleiro passa acima da água e desce até a terra numa rampa que carroça e trem vencem. */
  private erguerPontes(l: (Passo | null)[], sempre = false): (Passo | null)[] {
    const RAMPA = 0.13 * PASSO;
    for (let ini = 0; ini < l.length; ini++) {
      if (!l[ini]) continue;
      let fim = ini;
      while (l[fim + 1]) fim++;
      const t = l.slice(ini, fim + 1) as Passo[];
      ini = fim;
      if (!sempre && !t.some((p) => p.ponte)) continue;
      const chao = t.map((p) => p.y);
      for (let k = 0; k < t.length; k++) {
        if (!t[k].ponte) continue;
        let q = k;
        while (t[q + 1]?.ponte) q++;
        const agua = Math.max(...chao.slice(k, q + 1));
        for (let n = k; n <= q; n++)
          t[n].y = agua + 1.2 + Math.sin(((n - k + 0.5) / (q - k + 1)) * Math.PI) * 0.5;
        k = q;
      }
      for (let k = 1; k < t.length; k++) t[k].y = Math.max(t[k].y, t[k - 1].y - RAMPA);
      for (let k = t.length - 2; k >= 0; k--) t[k].y = Math.max(t[k].y, t[k + 1].y - RAMPA);
      // Nas pontas ela encontra o chão, mesmo que a rampa fique mais forte.
      const n = t.length - 1;
      t.forEach((p, k) => {
        p.y = Math.max(chao[k], Math.min(p.y, chao[0] + k * 0.5, chao[n] + (n - k) * 0.5));
        p.ponte = p.y > chao[k] + 0.3 || (p.ponte && k > 0 && k < n);
        if (p.ponte) this.pontes.push(p);
      });
    }
    return l;
  }

  private fita(
    l: THREE.BufferGeometry[],
    t: Passo[],
    piso: number,
    meia = LARGO[piso] / 2,
    cor = COR[piso],
    tx = piso ? Tx.Asfalto : Tx.Cantaria,
  ): void {
    const pos: number[] = [];
    const COLS = 4;
    const em = (p: Passo, c: number): [number, number, number] => {
      const u = ((c / COLS) * 2 - 1) * meia;
      const [x, z] = [p.x + p.lx * u, p.z + p.lz * u];
      // Abaulada no meio, com a beirada entrando no chão.
      const borda = c === 0 || c === COLS ? -0.12 : 0.07;
      return [x, p.ponte ? p.y : Math.max(this.altura(x, z), p.y - 1.2) + borda, z];
    };
    for (let k = 0; k + 1 < t.length; k++)
      for (let c = 0; c < COLS; c++) {
        const [a, b, d, e] = [em(t[k], c), em(t[k], c + 1), em(t[k + 1], c), em(t[k + 1], c + 1)];
        pos.push(...a, ...b, ...d, ...b, ...e, ...d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    l.push(pintar(g, cor, tx));
    if (piso === 1) {
      // Faixa tracejada no meio.
      const f: THREE.BufferGeometry[] = [];
      for (let k = 0; k + 1 < t.length; k += 3) {
        const [p, q] = [t[k], t[k + 1]];
        const g2 = new THREE.BufferGeometry();
        const v = (r: Passo, u: number) => [r.x + r.lx * u, em(r, 2)[1] + 0.03, r.z + r.lz * u];
        const [a, b, c, d] = [v(p, -0.08), v(p, 0.08), v(q, -0.08), v(q, 0.08)];
        g2.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([...a, ...b, ...c, ...b, ...d, ...c], 3),
        );
        g2.computeVertexNormals();
        f.push(pintar(g2, '#d9c98a'));
      }
      if (f.length) l.push(juntar(f));
    }
  }

  /** Muretas, lajes e pilares embaixo de cada trecho sobre a água. */
  private pontesDe(l: THREE.BufferGeometry[], t: Passo[], meia: number): void {
    for (let k = 0; k + 1 < t.length; k++) {
      const [p, q] = [t[k], t[k + 1]];
      if (!p.ponte && !q.ponte) continue;
      const longo = Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y) + 0.06;
      const giro = Math.atan2(q.x - p.x, q.z - p.z);
      const sobe = -Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z));
      const [x, y, z] = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2];
      const por = (larg: number, alto: number, u: number, dy: number, cor: string) => {
        const g = new THREE.BoxGeometry(larg, alto, longo).translate(u, dy, 0).rotateX(sobe).rotateY(giro);
        l.push(pintar(g.translate(x, y, z), cor, Tx.Cantaria));
      };
      por(meia * 2 + 0.5, 0.5, 0, -0.27, '#8f8779');
      for (const s of [-1, 1]) por(0.3, 0.75, s * (meia + 0.12), 0.3, '#a0988a');
      if (k % 4 === 0) {
        const fundo = Math.min(this.altura(p.x, p.z), p.y - 0.5) - 0.8;
        const alto = p.y - 0.4 - fundo;
        const g = new THREE.BoxGeometry(meia * 2 + 0.3, alto, 1).rotateY(giro);
        l.push(pintar(g.translate(p.x, fundo + alto / 2, p.z), '#8a8274', Tx.Cantaria));
      }
    }
  }

  /** A linha do trem corre ao lado da estrada, começa e acaba em terra seca e tem as próprias pontes. */
  private aoLado(t: Passo[]): Passo[] {
    let l = t.map((p): [number, number] => [p.x + p.lx * LADO_TRILHO, p.z + p.lz * LADO_TRILHO]);
    // Trem não faz curva de esquina.
    for (let n = 0; n < 6; n++)
      l = l.map((p, k) => {
        const [a, b] = [l[k - 1], l[k + 1]];
        return a && b ? [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4] : p;
      });
    while (l.length && this.molhado(...l[0])) l.shift();
    while (l.length && this.molhado(...l[l.length - 1])) l.pop();
    const linha = l.map(([x, z], k): Passo => {
      const [a, b] = [l[Math.max(0, k - 1)], l[Math.min(l.length - 1, k + 1)]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ponte = this.molhado(x, z);
      const y = ponte ? this.superficie(x, z) : this.altura(x, z);
      return { x, z, lx: (b[1] - a[1]) / d, lz: -(b[0] - a[0]) / d, y, ponte };
    });
    return this.erguerPontes(linha, true) as Passo[];
  }

  private trilhos(l: THREE.BufferGeometry[], t: Passo[]): void {
    this.fita(l, t, 0, 1.5, '#7d776b', Tx.Terra);
    for (let k = 0; k + 1 < t.length; k++) {
      const [p, q] = [t[k], t[k + 1]];
      const [yp, yq] = [p.y + 0.12, q.y + 0.12];
      const giro = Math.atan2(q.x - p.x, q.z - p.z);
      const longo = Math.hypot(q.x - p.x, q.z - p.z, yq - yp) + 0.05;
      const sobe = -Math.atan2(yq - yp, Math.hypot(q.x - p.x, q.z - p.z));
      const cx = (p.x + q.x) / 2;
      const cz = (p.z + q.z) / 2;
      const por = (g: THREE.BufferGeometry, cor: string, tx: Tx) =>
        l.push(
          pintar(
            g
              .rotateX(sobe)
              .rotateY(giro)
              .translate(cx, (yp + yq) / 2, cz),
            cor,
            tx,
          ),
        );
      for (const s of [-1, 1])
        por(new THREE.BoxGeometry(0.09, 0.13, longo).translate(s * 0.72, 0.1, 0), '#7b7672', Tx.Metal);
      for (const s of [-0.5, 0.5])
        por(new THREE.BoxGeometry(2.3, 0.11, 0.26).translate(0, -0.01, s), '#5a4433', Tx.Madeira);
    }
  }
}

/** Corta a lista onde há um vão. */
function partes(l: (Passo | null)[]): Passo[][] {
  const out: Passo[][] = [[]];
  for (const p of l)
    if (p) out[out.length - 1].push(p);
    else out.push([]);
  return out;
}
