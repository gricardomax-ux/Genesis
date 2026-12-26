/**
 * Terra que o povo mexeu. Na cidade, os morros são cortados até o chão subir devagar a partir da água; na
 * estrada, a terra é cortada ou aterrada numa faixa, para ninguém subir nem descer de repente.
 * `Terra.altura` conta com isto, então a simulação e a tela pisam no mesmo chão.
 */
import { codigo, daMalha, deCodigo, type Malha, naMalha, QU, QV } from './tracado';

export interface Aterro {
  /** De que povo é, e o que é: a cidade (-1) ou a construção deste tipo. */
  g: number;
  tipo: number;
  x: number;
  z: number;
  /** Até onde o chão já foi mexido (m); depois disso, volta aos poucos ao morro que era. */
  raio: number;
  /** Altura no meio, e quanto sobe por metro para leste e para o sul (só nas construções). */
  h: number;
  gx: number;
  gz: number;
  /** De 0 (intocado) a 1 (pronto). */
  feito: number;
  /** Na cidade: os quarteirões que ela ocupa. */
  malha?: Malha;
  quadras?: number[];
}

/** Estrada ou linha de trem com a terra acertada embaixo: pontos do mapa e altura do piso em cada um. */
export interface Faixa {
  pts: number[];
  h: number[];
  /** Meia largura do que fica plano (m). */
  meia: number;
}

/** O mais longe que a rampa em volta de uma cidade chega (m). */
export const RAMPA = 230;
/** Rampa em volta de uma obra. */
const RAMPA_OBRA = 34;
/** Quanto o chão de uma cidade sobe por metro, no máximo, a partir do ponto mais baixo. */
const SUBIDA = 0.045;
/** Quanto o chão desce por metro em volta de um lago mais alto que a cidade. */
const DIQUE = 0.12;
const CANTOS = [
  [0, 0],
  [0.5, 0],
  [0, 0.5],
  [0.5, 0.5],
];
const CASA = 128;
/** Lado do quadrado da terraplenagem, e de quantos deles é feito um ladrilho. */
const Q = 32;
const N = 32;
/** Até onde se procura o ponto mais baixo (m). */
const VISTA = 1300;
/** Lado do quadrado que guarda a distância até os quarteirões. */
const D = 16;
const CASA_FAIXA = 32;
/** O mais longe que o corte de uma estrada alarga (m). */
const TALUDE = 18;
/** Mais alto do que isto não se aterra: faz-se viaduto. */
export const ATERRO_MAXIMO = 5;

const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Nenhum quadrado fica acima do vizinho mais do que o passo permite: `h` para o lado, `v` para cima. */
function descer(c: Float32Array, w: number, a: number, h: number, v: number): void {
  const d = Math.hypot(h, v);
  for (let y = 0; y < a; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let m = c[p];
      if (x) m = Math.min(m, c[p - 1] + h);
      if (y) {
        m = Math.min(m, c[p - w] + v);
        if (x) m = Math.min(m, c[p - w - 1] + d);
        if (x < w - 1) m = Math.min(m, c[p - w + 1] + d);
      }
      c[p] = m;
    }
  for (let y = a - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      let m = c[p];
      if (x < w - 1) m = Math.min(m, c[p + 1] + h);
      if (y < a - 1) {
        m = Math.min(m, c[p + w] + v);
        if (x) m = Math.min(m, c[p + w - 1] + d);
        if (x < w - 1) m = Math.min(m, c[p + w + 1] + d);
      }
      c[p] = m;
    }
}

export class Aterros {
  private casas = new Map<number, Aterro[]>();
  private lista: Aterro[] = [];
  /** Por cidade: metros até o quarteirão mais próximo, nos quadrados perto dela. */
  private cidades = new Map<string, { chave: string; longe: Map<number, number>; casas: Set<number> }>();
  /** Que cidades chegam a cada pedaço do mapa. */
  private pertoDe = new Map<number, Map<number, number>[]>();
  private faixas = new Map<number, number[]>();
  private readonly baixos = new Map<number, Float32Array>();
  private readonly naturais = new Map<number, Float32Array>();

  constructor(
    private readonly volta: number,
    /** Quantos metros do mapa vale um metro a leste, em z. */
    private readonly leste: (z: number) => number,
    /** O chão de antes de alguém mexer. */
    private readonly natural: (x: number, z: number) => number,
    /** Altura da água do lago que há aqui, ou -Infinity. */
    private readonly lago: (x: number, z: number) => number,
  ) {}

  get vazio(): boolean {
    return !this.lista.length && !this.faixas.size;
  }

  private chave(i: number, j: number, lado: number): number {
    const n = Math.round(this.volta / lado);
    return (j + 8192) * 16384 + (((i % n) + n) % n);
  }

  por(lista: Aterro[]): void {
    this.lista = lista.filter((a) => a.feito > 0);
    this.casas = new Map();
    this.pertoDe = new Map();
    const antes = this.cidades;
    this.cidades = new Map();
    for (const a of this.lista) {
      if (a.quadras && a.malha) {
        // Só mede de novo a cidade que mudou.
        const chave = `${a.x}:${a.z}:${a.raio}:${a.malha.x}:${a.malha.rot}:${a.quadras.length}:${a.quadras[a.quadras.length - 1]}`;
        const velha = antes.get(`${a.g}`);
        const c = velha?.chave === chave ? velha : { chave, ...this.marcar(a, a.malha, a.quadras) };
        this.cidades.set(`${a.g}`, c);
        for (const k of c.casas) {
          const l = this.pertoDe.get(k);
          if (l) l.push(c.longe);
          else this.pertoDe.set(k, [c.longe]);
        }
        continue;
      }
      if (a.tipo < 0) continue;
      const r = a.raio + RAMPA_OBRA;
      const rx = r * this.leste(a.z);
      for (let j = Math.floor((a.z - r) / CASA); j <= Math.floor((a.z + r) / CASA); j++)
        for (let i = Math.floor((a.x - rx) / CASA); i <= Math.floor((a.x + rx) / CASA); i++) {
          const k = this.chave(i, j, CASA);
          const l = this.casas.get(k);
          if (l) l.push(a);
          else this.casas.set(k, [a]);
        }
    }
  }

  /** Guarda, em volta de cada quarteirão, a que distância ele está. */
  private marcar(a: Aterro, m: Malha, quadras: number[]): { longe: Map<number, number>; casas: Set<number> } {
    const longe = new Map<number, number>();
    const casas = new Set<number>();
    const tem = new Set(quadras);
    const [cu, cv] = naMalha(m, a.x, a.z);
    for (const q of quadras) {
      const [i, j] = deCodigo(q);
      // Quem está cercado de outros quarteirões não alcança nada do lado de fora.
      const cercado = [codigo(i + 1, j), codigo(i - 1, j), codigo(i, j + 1), codigo(i, j - 1)].every((o) =>
        tem.has(o),
      );
      const alcance = cercado ? D * 1.5 : RAMPA + D;
      const [u0, v0] = [i * QU, j * QV];
      const [x, z] = daMalha(m, u0, v0);
      const r = alcance + QU * 0.62;
      const rx = r * this.leste(z);
      for (let b = Math.floor((z - r) / D); b <= Math.ceil((z + r) / D); b++)
        for (let c = Math.floor((x - rx) / D); c <= Math.ceil((x + rx) / D); c++) {
          const [u, v] = naMalha(m, c * D, b * D);
          let d = Math.hypot(Math.max(0, Math.abs(u - u0) - QU / 2), Math.max(0, Math.abs(v - v0) - QV / 2));
          // O que a gente ainda não alcançou continua como era.
          d = Math.max(d, Math.hypot(u - cu, v - cv) - a.raio);
          if (d > alcance) continue;
          const k = this.chave(c, b, D);
          const antes = longe.get(k);
          if (antes === undefined)
            casas.add(this.chave(Math.floor((c * D) / CASA), Math.floor((b * D) / CASA), CASA));
          if (antes === undefined || d < antes) longe.set(k, d);
        }
    }
    return { longe, casas };
  }

  /** As estradas com a terra acertada. */
  porFaixas(lista: Faixa[]): void {
    this.faixas = new Map();
    for (const { pts, h, meia } of lista)
      for (let k = 0; k + 1 < h.length; k++) {
        const [x0, z0, z1] = [pts[k * 2], pts[k * 2 + 1], pts[k * 2 + 3]];
        let dx = pts[k * 2 + 2] - x0;
        dx -= Math.round(dx / this.volta) * this.volta;
        const r = meia + TALUDE + 1;
        const rx = r * this.leste(z0);
        const seg = [x0, z0, dx, z1 - z0, h[k], h[k + 1], meia];
        for (
          let j = Math.floor((Math.min(z0, z1) - r) / CASA_FAIXA);
          j <= Math.floor((Math.max(z0, z1) + r) / CASA_FAIXA);
          j++
        )
          for (
            let i = Math.floor((x0 + Math.min(0, dx) - rx) / CASA_FAIXA);
            i <= Math.floor((x0 + Math.max(0, dx) + rx) / CASA_FAIXA);
            i++
          ) {
            const c = this.chave(i, j, CASA_FAIXA);
            const l = this.faixas.get(c);
            if (l) l.push(...seg);
            else this.faixas.set(c, [...seg]);
          }
      }
  }

  private naturaisEm(i: number, j: number): Float32Array {
    const k = this.chave(i, j, Q * N);
    let l = this.naturais.get(k);
    if (!l) {
      // As alturas e, depois delas, as dos lagos.
      l = new Float32Array(2 * N * N);
      for (let b = 0; b < N; b++)
        for (let a = 0; a < N; a++) {
          const [x, z] = [(i * N + a) * Q, (j * N + b) * Q];
          l[b * N + a] = this.natural(x, z);
          let agua = -Infinity;
          for (const [u, v] of CANTOS) agua = Math.max(agua, this.lago(x + u * Q, z + v * Q));
          l[N * N + b * N + a] = agua;
        }
      if (this.naturais.size > 400) this.naturais.clear();
      this.naturais.set(k, l);
    }
    return l;
  }

  /** O ladrilho (i, j) do chão que sobe devagar: nenhum ponto fica muito acima do que há em volta. */
  private baixoEm(i: number, j: number): Float32Array {
    const k = this.chave(i, j, Q * N);
    const pronto = this.baixos.get(k);
    if (pronto) return pronto;
    const lx = this.leste((j + 0.5) * N * Q);
    const [mx, mz] = [Math.ceil((VISTA * lx) / Q), Math.ceil(VISTA / Q)];
    const [w, a] = [N + 1 + 2 * mx, N + 1 + 2 * mz];
    const c = new Float32Array(w * a);
    const lagos = new Float32Array(w * a);
    let temLago = false;
    for (let y = 0; y < a; y++) {
      const gy = j * N + y - mz;
      const ty = Math.floor(gy / N);
      let tx = NaN;
      let t: Float32Array | null = null;
      for (let x = 0; x < w; x++) {
        const gx = i * N + x - mx;
        const n = Math.floor(gx / N);
        if (n !== tx || !t) [tx, t] = [n, this.naturaisEm(n, ty)];
        const o = (gy - ty * N) * N + gx - n * N;
        c[y * w + x] = t[o];
        lagos[y * w + x] = t[N * N + o];
        if (t[N * N + o] > -Infinity) temLago = true;
      }
    }
    descer(c, w, a, (SUBIDA * Q) / lx, SUBIDA * Q);
    if (temLago) {
      // Nenhum lago fica pendurado: em volta dele, o chão só desce devagar.
      for (let p = 0; p < lagos.length; p++) lagos[p] = -lagos[p];
      descer(lagos, w, a, (DIQUE * Q) / lx, DIQUE * Q);
      for (let p = 0; p < c.length; p++) c[p] = Math.max(c[p], 0.7 - lagos[p]);
    }
    const l = new Float32Array((N + 1) * (N + 1));
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) l[y * (N + 1) + x] = c[(y + mz) * w + x + mx];
    if (this.baixos.size > 300) this.baixos.clear();
    this.baixos.set(k, l);
    return l;
  }

  /** Altura que este ponto teria no meio de uma cidade. */
  aplainado(x: number, z: number): number {
    const [gx, gz] = [x / Q, z / Q];
    const [i, j] = [Math.floor(gx / N), Math.floor(gz / N)];
    const l = this.baixoEm(i, j);
    const [px, pz] = [gx - i * N, gz - j * N];
    const [a, b] = [Math.min(N - 1, Math.floor(px)), Math.min(N - 1, Math.floor(pz))];
    const [fx, fz] = [px - a, pz - b];
    const p = b * (N + 1) + a;
    return (l[p] * (1 - fx) + l[p + 1] * fx) * (1 - fz) + (l[p + N + 1] * (1 - fx) + l[p + N + 2] * fx) * fz;
  }

  /** Quantos metros até o quarteirão mais próximo (RAMPA ou mais: nenhum por perto). */
  private ateACidade(x: number, z: number): number {
    const cidades = this.pertoDe.get(this.chave(Math.floor(x / CASA), Math.floor(z / CASA), CASA));
    if (!cidades) return Infinity;
    const [gx, gz] = [x / D, z / D];
    const [i, j] = [Math.floor(gx), Math.floor(gz)];
    const [fx, fz] = [gx - i, gz - j];
    const [k0, k1, k2, k3] = [
      this.chave(i, j, D),
      this.chave(i + 1, j, D),
      this.chave(i, j + 1, D),
      this.chave(i + 1, j + 1, D),
    ];
    const nada = RAMPA + D;
    let perto = Infinity;
    for (const c of cidades) {
      const [a, b] = [c.get(k0) ?? nada, c.get(k1) ?? nada];
      const [e, f] = [c.get(k2) ?? nada, c.get(k3) ?? nada];
      perto = Math.min(perto, (a * (1 - fx) + b * fx) * (1 - fz) + (e * (1 - fx) + f * fx) * fz);
    }
    return perto;
  }

  /** Altura do chão em (x, z), que sem ninguém mexer seria `h`. `beira`: metros até a água. */
  aplicar(x: number, z: number, h: number, beira: () => number, piso: number, comFaixas = true): number {
    const d = this.ateACidade(x, z);
    let cidade = 0;
    if (d < RAMPA) {
      const corte = h - this.aplainado(x, z);
      if (corte > 0) {
        cidade = 1 - suave(26, Math.min(RAMPA, 80 + corte * 5), d);
        h -= corte * cidade;
      } else if (d < 12) cidade = 1;
    }
    if (cidade < 1 && this.casas.size) h += (this.naObra(x, z, h, beira, piso) - h) * (1 - cidade);
    return comFaixas && this.faixas.size ? this.naFaixa(x, z, h, beira, piso) : h;
  }

  private naObra(x: number, z: number, h: number, beira: () => number, piso: number): number {
    const l = this.casas.get(this.chave(Math.floor(x / CASA), Math.floor(z / CASA), CASA));
    if (!l) return h;
    let soma = 0;
    let alvo = 0;
    let forca = 0;
    for (const a of l) {
      let dx = x - a.x;
      dx = (dx - Math.round(dx / this.volta) * this.volta) / this.leste((z + a.z) / 2);
      const dz = z - a.z;
      const w = (1 - suave(a.raio, a.raio + RAMPA_OBRA, Math.hypot(dx, dz))) * a.feito;
      if (w <= 0) continue;
      soma += w;
      alvo += w * (a.h + a.gx * dx + a.gz * dz);
      forca = Math.max(forca, w);
    }
    if (!soma) return h;
    // Perto da água, o chão fica como é: ninguém seca um rio nem afunda a margem.
    const w = forca * suave(1, 9, beira());
    return w > 0 ? h + (Math.max(alvo / soma, piso) - h) * w : h;
  }

  /** A estrada mais perto daqui: metros até a beirada dela e altura do piso, ou null se não há. */
  estradaEm(x: number, z: number): [number, number] | null {
    const l = this.faixas.get(this.chave(Math.floor(x / CASA_FAIXA), Math.floor(z / CASA_FAIXA), CASA_FAIXA));
    if (!l) return null;
    const lx = this.leste(z);
    let perto = Infinity;
    let alvo = 0;
    for (let k = 0; k < l.length; k += 7) {
      let px = x - l[k];
      px = (px - Math.round(px / this.volta) * this.volta) / lx;
      const pz = z - l[k + 1];
      const [dx, dz] = [l[k + 2] / lx, l[k + 3]];
      const f = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.max(0, Math.hypot(px - dx * f, pz - dz * f) - l[k + 6]);
      if (d < perto) [perto, alvo] = [d, l[k + 4] + (l[k + 5] - l[k + 4]) * f];
    }
    return [perto, alvo];
  }

  private naFaixa(x: number, z: number, h: number, beira: () => number, piso: number): number {
    const e = this.estradaEm(x, z);
    if (!e || e[0] >= TALUDE) return h;
    const [perto, alvo] = e;
    const sobe = alvo - h;
    let w = 1 - suave(0, Math.min(TALUDE, 5 + Math.abs(sobe) * 1.8), perto);
    if (w <= 0) return h;
    const agua = beira();
    if (agua <= 0) return h;
    if (sobe > 0) w *= suave(0, 6, agua) * (1 - suave(ATERRO_MAXIMO - 1, ATERRO_MAXIMO + 1, sobe));
    else w *= suave(0, 3, agua);
    return h + (Math.max(alvo, Math.min(h, piso)) - h) * w;
  }
}
