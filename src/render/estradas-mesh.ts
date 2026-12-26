/**
 * Estradas, pontes e trilhos: uma fita contínua, na altura que a simulação acertou. Onde não há terra
 * embaixo, ela vira ponte. Quem passa por elas (carroças, carros, trens) anda aqui também.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { juntar } from './formas';
import { Tx } from './materiais';
import { materialNatural } from './texturas';

/** Uma linha já com os lugares da cena. Um ponto que está longe demais vem como NaN. */
export interface LinhaNaCena {
  /** x, z de cada ponto. */
  pts: Float32Array;
  /** Altura do piso em cada um; sem ela, a estrada acompanha o chão e sobe só nas pontes. */
  ys?: Float32Array;
}

/** Quem passa por um caminho: o movimento dele. */
export interface Movimento {
  gente: number;
  /** 0 nada, 1 carroça, 2 carro. */
  anda: number;
  /** É rua de cidade, desenhada à parte (ver RuasMesh). */
  rua?: boolean;
  /** Postes de luz seguem por ele. */
  fios?: boolean;
}

export interface TrechoNaCena extends LinhaNaCena {
  trem: boolean;
  liso: boolean;
}
export interface RotaNaCena extends LinhaNaCena, Movimento {
  trem: boolean;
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
  via: Movimento;
  passos: Passo[];
  /** A linha, se é de trem. */
  trem?: Passo[];
}

type V3 = [number, number, number];
/** Meia largura da pista: de pedra e de asfalto. */
const MEIA = [1.8, 2.75];
/** De um ponto a outro, para quem anda e para o desenho (m). */
const PASSO = 2;
const PASSO_DESENHO = 3;
/** Quadrado do índice de estradas (m). */
const CASA = 24;
/** De um pilar ao outro, em passos do desenho. */
const VAO = 6;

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
    for (const p of this.pontes) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 7) return p.y;
    return -Infinity;
  }

  /** Alguma estrada passa a menos de 4 m daqui? */
  passaEm(x: number, z: number, perto = 4): boolean {
    const l = this.trechos.get(Math.floor(x / CASA) * 1e5 + Math.floor(z / CASA));
    if (!l) return false;
    for (let k = 0; k < l.length; k += 4) {
      const [ax, az, bx, bz] = [l[k], l[k + 1], l[k + 2], l[k + 3]];
      const [ux, uz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
      if ((ax + ux * t - x) ** 2 + (az + uz * t - z) ** 2 < perto * perto) return true;
    }
    return false;
  }
  /** Os trechos de estrada que passam em cada quadrado (ou a menos de 4 m dele). */
  private readonly trechos = new Map<number, number[]>();
  private porTrechos(vias: TrechoNaCena[]): void {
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

  receber(trechos: TrechoNaCena[], rotas: RotaNaCena[]): void {
    this.porTrechos(trechos.filter((v) => !v.trem));
    for (const { malha } of this.pedacos) {
      this.grupo.remove(malha);
      malha.geometry.dispose();
    }
    this.pedacos.length = 0;
    this.pontes = [];
    this.caminhos.length = 0;
    for (const v of trechos)
      for (const t of partes(this.andar(v, PASSO_DESENHO))) {
        if (t.length < 2) continue;
        for (const p of t) if (p.ponte) this.pontes.push(p);
        const l: THREE.BufferGeometry[] = [];
        if (v.trem) {
          const dormentes: THREE.BufferGeometry[] = [];
          this.trilhos(l, dormentes, t);
          this.por(dormentes, true);
        } else this.pista(l, t, v.liso);
        this.por(l, false);
      }
    for (const v of rotas)
      for (const passos of partes(this.andar(v, PASSO))) {
        if (v.fios) this.posteacao(passos);
        if (passos.length > 2) this.caminhos.push({ via: v, passos, trem: v.trem ? passos : undefined });
      }
    // Quem já cobria este chão antes não vale mais.
    this.porTrechos(trechos);
  }

  private por(l: THREE.BufferGeometry[], miudo: boolean): void {
    if (!l.length) return;
    const malha = new THREE.Mesh(juntar(l), this.mat);
    malha.geometry.computeBoundingSphere();
    this.pedacos.push({ malha, miudo });
    this.grupo.add(malha);
  }

  /** A linha de luz que acompanha a estrada até a obra lá longe. */
  private posteacao(t: Passo[]): void {
    const l: THREE.BufferGeometry[] = [];
    const [ENTRE, FORA, ALTO] = [14, 5.6, 7.4];
    const caixa = (p: V3, larg: number, alto: number, fundo: number, giro: number, cor: string, tx: Tx) =>
      l.push(
        pintar(new THREE.BoxGeometry(larg, alto, fundo).rotateY(giro).translate(p[0], p[1], p[2]), cor, tx),
      );
    let antes: { topo: V3; p: Passo } | null = null;
    for (let k = 5; k < t.length - 1; k += ENTRE) {
      const p = t[Math.min(k, t.length - 2)];
      const [x, z] = [p.x + p.lx * FORA, p.z + p.lz * FORA];
      if (p.ponte || this.molhado(x, z)) {
        antes = null;
        continue;
      }
      const chao = this.altura(x, z);
      const giro = Math.atan2(-p.lz, p.lx);
      caixa([x, chao + ALTO / 2 - 0.5, z], 0.2, ALTO + 1, 0.2, giro, '#6b5a47', Tx.Madeira);
      caixa([x, chao + ALTO - 0.35, z], 1.9, 0.13, 0.13, giro, '#5b4b3b', Tx.Madeira);
      const topo: V3 = [x, chao + ALTO - 0.2, z];
      if (antes)
        for (const u of [-0.8, 0, 0.8]) {
          // O fio cede um pouco no meio.
          const de: V3 = [antes.topo[0] + antes.p.lx * u, antes.topo[1], antes.topo[2] + antes.p.lz * u];
          const ate: V3 = [topo[0] + p.lx * u, topo[1], topo[2] + p.lz * u];
          const em = (f: number) =>
            new THREE.Vector3(
              de[0] + (ate[0] - de[0]) * f,
              de[1] + (ate[1] - de[1]) * f - Math.sin(f * Math.PI) * 0.9,
              de[2] + (ate[2] - de[2]) * f,
            );
          for (let n = 0; n < 5; n++) {
            const [a, b] = [em(n / 5), em((n + 1) / 5)];
            const d = b.clone().sub(a);
            const g = new THREE.BoxGeometry(0.035, 0.035, d.length());
            g.lookAt(d.normalize());
            l.push(
              pintar(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), '#2d2b2a', Tx.Liso),
            );
          }
        }
      antes = { topo, p };
    }
    this.por(l, true);
  }

  /** Dormentes e trilhos somem de quem está longe demais para vê-los. */
  atualizar(camera: THREE.Camera): void {
    for (const { malha, miudo } of this.pedacos) {
      const b = malha.geometry.boundingSphere!;
      if (miudo) malha.visible = b.center.distanceTo(camera.position) - b.radius < 480;
    }
  }

  /** Um ponto a cada `passo` metros, até onde ela foi aberta. */
  private andar({ pts, ys }: LinhaNaCena, passo: number): (Passo | null)[] {
    const out: (Passo | null)[] = [];
    const n = pts.length / 2;
    let resto = 0;
    const por = (x: number, z: number, dx: number, dz: number, y: number) => {
      const chao = this.altura(x, z);
      if (ys) out.push({ x, z, lx: dz, lz: -dx, y, ponte: y > chao + 0.55 });
      else {
        const ponte = this.molhado(x, z);
        out.push({ x, z, lx: dz, lz: -dx, y: ponte ? this.superficie(x, z) : chao, ponte });
      }
    };
    for (let k = 1; k < n; k++) {
      const [x0, z0, x1, z1] = [pts[k * 2 - 2], pts[k * 2 - 1], pts[k * 2], pts[k * 2 + 1]];
      const d = Math.hypot(x1 - x0, z1 - z0);
      if (Number.isNaN(d)) {
        if (out[out.length - 1]) out.push(null);
        resto = 0;
        continue;
      }
      if (d < 0.01) continue;
      const [dx, dz] = [(x1 - x0) / d, (z1 - z0) / d];
      const y = (m: number) => (ys ? ys[k - 1] + ((ys[k] - ys[k - 1]) * m) / d : 0);
      for (; resto < d; resto += passo) por(x0 + dx * resto, z0 + dz * resto, dx, dz, y(resto));
      resto -= d;
      // A ponta exata, para emendar com a rua ou com a estrada seguinte.
      if (k === n - 1 && passo - resto > 0.4) por(x1, z1, dx, dz, y(d));
    }
    // De lado, cada ponto olha para a média das retas em volta: a curva não tem quinas.
    const lados = out.map((p, k) => {
      const [a, b] = [out[k - 1] ?? p, out[k + 1] ?? p];
      return p && a && b ? [a.lx + p.lx * 2 + b.lx, a.lz + p.lz * 2 + b.lz] : [0, 0];
    });
    out.forEach((p, k) => {
      const d = Math.hypot(...(lados[k] as [number, number]));
      if (p && d > 0.01) [p.lx, p.lz] = [lados[k][0] / d, lados[k][1] / d];
    });
    return ys ? out : this.erguerPontes(out, passo);
  }

  /** O tabuleiro passa acima da água e desce até a terra numa rampa que carroça e trem vencem. */
  private erguerPontes(l: (Passo | null)[], passo: number): (Passo | null)[] {
    const RAMPA = 0.13 * passo;
    for (let ini = 0; ini < l.length; ini++) {
      if (!l[ini]) continue;
      let fim = ini;
      while (l[fim + 1]) fim++;
      const t = l.slice(ini, fim + 1) as Passo[];
      ini = fim;
      if (!t.some((p) => p.ponte)) continue;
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
      });
    }
    return l;
  }

  /**
   * Uma peça comprida que segue o caminho, emendada de ponta a ponta. `corte`: o desenho dela visto de
   * frente, em metros para o lado e para cima do piso.
   */
  private peca(
    l: THREE.BufferGeometry[],
    t: Passo[],
    corte: [number, number][],
    cor: string,
    tx: Tx,
    quando: (p: Passo, q: Passo, k: number) => boolean = () => true,
  ): void {
    const pos: number[] = [];
    for (let k = 0; k + 1 < t.length; k++) {
      const [p, q] = [t[k], t[k + 1]];
      if (!quando(p, q, k)) continue;
      const em = (r: Passo, [u, y]: [number, number]) => [r.x + r.lx * u, r.y + y, r.z + r.lz * u];
      for (let c = 0; c + 1 < corte.length; c++) {
        const [a, b, d, e] = [em(p, corte[c]), em(p, corte[c + 1]), em(q, corte[c]), em(q, corte[c + 1])];
        pos.push(...a, ...b, ...d, ...b, ...e, ...d);
      }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    l.push(pintar(g, cor, tx));
  }

  private pista(l: THREE.BufferGeometry[], t: Passo[], liso: boolean): void {
    const m = MEIA[liso ? 1 : 0];
    const seco = (p: Passo, q: Passo) => !p.ponte || !q.ponte;
    const ponte = (p: Passo, q: Passo) => p.ponte || q.ponte;
    const [cor, tx] = liso ? (['#52504d', Tx.Asfalto] as const) : (['#8b8374', Tx.Cantaria] as const);
    this.peca(
      l,
      t,
      [
        [-m, 0.04],
        [0, 0.09],
        [m, 0.04],
      ],
      cor,
      tx,
    );
    // O acostamento de terra batida desce até entrar no chão.
    for (const s of [-1, 1])
      this.peca(
        l,
        t,
        [
          [s * m, 0.035],
          [s * (m + 0.8), -0.03],
          [s * (m + 1.6), -0.6],
        ],
        liso ? '#8d8069' : '#86775c',
        Tx.Areia,
        seco,
      );
    if (liso) {
      for (const s of [-1, 1])
        this.peca(
          l,
          t,
          [
            [s * (m - 0.32), 0.065],
            [s * (m - 0.2), 0.062],
          ],
          '#cfccc2',
          Tx.Liso,
        );
      // Nas pontas ela encontra outra pista: ali não há risca no meio.
      this.peca(
        l,
        t,
        [
          [-0.07, 0.115],
          [0.07, 0.115],
        ],
        '#d9c98a',
        Tx.Liso,
        (_p, _q, k) => k % 3 === 0 && k > 2 && k < t.length - 4,
      );
    }
    this.ponte(l, t, m + 0.3, liso ? '#a9a69d' : '#938a7a', liso ? Tx.Concreto : Tx.Cantaria, ponte, true);
  }

  /** Tabuleiro, muretas e pilares de uma ponte; em terra seca e alta, de um viaduto. */
  private ponte(
    l: THREE.BufferGeometry[],
    t: Passo[],
    m: number,
    cor: string,
    tx: Tx,
    quando: (p: Passo, q: Passo) => boolean,
    mureta: boolean,
  ): void {
    if (!t.some((p) => p.ponte)) return;
    this.peca(
      l,
      t,
      [
        [-m, 0.03],
        [-m, -0.35],
        [-m + 0.7, -0.75],
        [m - 0.7, -0.75],
        [m, -0.35],
        [m, 0.03],
      ],
      cor,
      tx,
      quando,
    );
    if (mureta)
      for (const s of [-1, 1])
        this.peca(
          l,
          t,
          [
            [s * (m - 0.28), 0],
            [s * (m - 0.24), 0.72],
            [s * m, 0.72],
            [s * m, -0.1],
          ],
          cor,
          tx,
          quando,
        );
    let desde = 0;
    t.forEach((p) => {
      if (!p.ponte) {
        desde = 0;
        return;
      }
      if (desde++ % VAO !== VAO >> 1) return;
      const chao = this.altura(p.x, p.z);
      const fundo = chao - 1.6;
      const alto = p.y - 0.7 - fundo;
      if (p.y - chao < 1.1) return;
      const giro = Math.atan2(-p.lz, p.lx);
      const pilar = (larg: number, h: number, grosso: number, u: number, y: number) =>
        l.push(
          pintar(
            new THREE.BoxGeometry(larg, h, grosso).translate(u, y, 0).rotateY(giro).translate(p.x, 0, p.z),
            cor,
            tx,
          ),
        );
      for (const s of [-1, 1]) pilar(0.75, alto, 0.75, s * (m - 1.05), fundo + alto / 2);
      pilar(m * 2 - 0.5, 0.45, 0.95, 0, p.y - 0.95);
    });
  }

  private trilhos(l: THREE.BufferGeometry[], dormentes: THREE.BufferGeometry[], t: Passo[]): void {
    // Onde a estrada cruza, os trilhos ficam embutidos no piso dela.
    const cruza = new Set(t.filter((p) => !p.ponte && this.passaEm(p.x, p.z, 3.4)));
    const livre = (p: Passo, q: Passo) => !cruza.has(p) && !cruza.has(q);
    this.peca(
      l,
      t,
      [
        [-2.5, -0.5],
        [-1.45, 0.08],
        [1.45, 0.08],
        [2.5, -0.5],
      ],
      '#8a8378',
      Tx.Areia,
      (p, q) => livre(p, q) && (!p.ponte || !q.ponte),
    );
    this.ponte(l, t, 1.7, '#77756f', Tx.Metal, (p, q) => p.ponte || q.ponte, false);
    for (const s of [-1, 1])
      this.peca(
        l,
        t,
        [
          [s * 0.68, 0.1],
          [s * 0.68, 0.27],
          [s * 0.77, 0.27],
          [s * 0.77, 0.1],
        ],
        '#8d8884',
        Tx.Metal,
      );
    for (let k = 0; k + 1 < t.length; k++) {
      const [p, q] = [t[k], t[k + 1]];
      if (!livre(p, q)) continue;
      const giro = Math.atan2(-p.lz, p.lx);
      const n = Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 0.75);
      for (let c = 0; c < n; c++) {
        const f = (c + 0.5) / n;
        dormentes.push(
          pintar(
            new THREE.BoxGeometry(2.4, 0.12, 0.24)
              .rotateY(giro)
              .translate(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f + 0.1, p.z + (q.z - p.z) * f),
            '#5f4a38',
            Tx.Madeira,
          ),
        );
      }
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
