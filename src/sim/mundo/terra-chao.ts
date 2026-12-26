/**
 * O chão da Terra para quem anda nela. O planeta tem 16 mil por 8 mil quadradinhos de 5 m: cada
 * pedaço só é calculado quando alguém chega perto, e os esquecidos são jogados fora.
 */
import { Bioma } from '../../shared/tipos';
import { ALTURA, LARGURA, type Terra } from '../../terra/dados';
import { CUSTO, type Campo } from './campo-fluxo';
import { dist, estreito, leste } from './geo';
import { Terreno, type Chao } from './navegacao';

export const RAIO_TERRA = LARGURA / (2 * Math.PI);
const PASSO = 5;
const COLUNAS = LARGURA / PASSO;
const LINHAS = ALTURA / PASSO;
/** Quadradinhos por lado de cada pedaço. */
const N = 64;
const GUARDADOS = 2600;
/** Depois de tantos metros da beira, o lago é fundo demais para atravessar a pé. */
const LAGO_FUNDO = 9;
const GELO = 30;
const VIZINHOS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
/** Climas em que o mato fecha: florestas tropicais, temperadas e taiga. */
const FLORESTA = new Set([1, 2, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]);

interface Pedaco {
  custo: Uint8Array;
  /** 1 onde dá para beber: terra firme encostada em água doce, ou neve. */
  bebe: Uint8Array;
  /** Caminho até a água, com uma volta de vizinhos a mais (calculado só quando alguém tem sede). */
  agua: Float32Array | null;
  uso: number;
}

const coluna = (x: number) => Math.round(x / PASSO);
const linha = (z: number) => Math.min(LINHAS - 1, Math.max(0, Math.round(z / PASSO) + LINHAS / 2));
const voltaCol = (i: number) => (((i + COLUNAS / 2) % COLUNAS) + COLUNAS) % COLUNAS;

export class ChaoTerra implements Chao {
  private readonly pedacos = new Map<number, Pedaco>();
  private relogio = 0;

  constructor(readonly terra: Terra) {}

  private pedaco(ci: number, cj: number): Pedaco {
    const chave = cj * 1024 + ci;
    let p = this.pedacos.get(chave);
    if (!p) {
      if (this.pedacos.size >= GUARDADOS) this.limpar();
      this.pedacos.set(chave, (p = this.calcular(ci, cj)));
    }
    p.uso = ++this.relogio;
    return p;
  }

  private limpar(): void {
    const velhos = [...this.pedacos].sort((a, b) => a[1].uso - b[1].uso);
    for (const [k] of velhos.slice(0, GUARDADOS / 2)) this.pedacos.delete(k);
  }

  /** O chão mudou em volta deste ponto: mede de novo quando alguém passar por ali. */
  esquecer(x: number, z: number, raio: number): void {
    const [rx, metros] = [raio * leste(z), N * PASSO];
    const lado = (v: number, n: number) => Math.floor((v / PASSO + n / 2) / N);
    const colunas = COLUNAS / N;
    // Uma volta a mais: o caminho até a água de um pedaço passa pelos vizinhos.
    for (let j = lado(z - raio - metros, LINHAS); j <= lado(z + raio + metros, LINHAS); j++)
      for (let i = lado(x - rx - metros, COLUNAS); i <= lado(x + rx + metros, COLUNAS); i++)
        this.pedacos.delete(j * 1024 + (((i % colunas) + colunas) % colunas));
  }

  private calcular(ci: number, cj: number): Pedaco {
    const t = this.terra;
    // Uma volta a mais em toda a borda, para saber a inclinação e a água dos vizinhos.
    const L = N + 2;
    const alt = new Float32Array(L * L);
    const tipo = new Uint8Array(L * L); // 0 terra, 1 água doce rasa, 2 mar ou lago fundo
    for (let j = 0; j < L; j++)
      for (let i = 0; i < L; i++) {
        const x = (ci * N + i - 1 - COLUNAS / 2) * PASSO;
        const z = (cj * N + j - 1 - LINHAS / 2) * PASSO;
        const k = j * L + i;
        const beira = t.costa(x, z);
        if (beira <= 0) tipo[k] = t.temLago(x, z) && beira > -LAGO_FUNDO ? 1 : 2;
        else if (t.rio(x, z) > 0) tipo[k] = 1;
        if (tipo[k] !== 2) alt[k] = t.altura(x, z);
      }
    const custo = new Uint8Array(N * N);
    const bebe = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) {
      const z = (cj * N + j - LINHAS / 2) * PASSO;
      const ex = estreito(z);
      const polo = cj * N + j < 3 || cj * N + j > LINHAS - 3;
      for (let i = 0; i < N; i++) {
        const k = (j + 1) * L + i + 1;
        const m = j * N + i;
        if (tipo[k] === 2 || polo) continue;
        if (tipo[k] === 1) {
          custo[m] = Terreno.Agua;
          continue;
        }
        const h = (n: number) => (tipo[n] === 2 ? alt[k] : alt[n]);
        const incl = Math.hypot(
          (h(k + 1) - h(k - 1)) / (2 * PASSO * ex),
          (h(k + L) - h(k - L)) / (2 * PASSO),
        );
        custo[m] = incl > 1.1 ? Terreno.Bloqueado : incl > 0.6 ? Terreno.Ingreme : Terreno.Normal;
        if (custo[m] !== Terreno.Normal) continue;
        const x = (ci * N + i - COLUNAS / 2) * PASSO;
        if (tipo[k - 1] === 1 || tipo[k + 1] === 1 || tipo[k - L] === 1 || tipo[k + L] === 1) bebe[m] = 1;
        else if (t.clima(x, z) === GELO) bebe[m] = 1;
      }
    }
    return { custo, bebe, agua: null, uso: 0 };
  }

  /** Custo no quadradinho (i, j) da grade do planeta. */
  custoDe(i: number, j: number): Terreno {
    if (j < 0 || j >= LINHAS) return Terreno.Bloqueado;
    const c = voltaCol(i);
    return this.pedaco(c >> 6, j >> 6).custo[(j & 63) * N + (c & 63)] as Terreno;
  }

  custoEm(x: number, z: number): Terreno {
    return this.custoDe(coluna(x), linha(z));
  }

  passavel(x: number, z: number): boolean {
    return this.custoEm(x, z) !== Terreno.Bloqueado;
  }

  fatorVelocidade(x: number, z: number): number {
    const c = this.custoEm(x, z);
    return c === Terreno.Normal ? 1 : c === Terreno.Agua ? 0.45 : c === Terreno.Ingreme ? 0.6 : 0;
  }

  /** O que há neste ponto exato, sem medir o pedaço em volta: terra, rio, ou água que não se atravessa. */
  aguaEm(x: number, z: number): Terreno {
    if (this.terra.costa(x, z) <= 0) return Terreno.Bloqueado;
    return this.terra.rio(x, z) > 0 ? Terreno.Agua : Terreno.Normal;
  }

  altura(x: number, z: number): number {
    return this.terra.altura(x, z);
  }

  bioma(x: number, z: number): Bioma {
    const t = this.terra;
    const beira = t.costa(x, z);
    if (beira <= 0) return t.temLago(x, z) ? Bioma.AguaDoce : Bioma.Mar;
    if (t.rio(x, z) > 0) return Bioma.AguaDoce;
    if (beira < 5 && !t.temLago(x, z)) return Bioma.Praia;
    const c = t.clima(x, z);
    if (c === GELO) return Bioma.Rocha;
    return FLORESTA.has(c) ? Bioma.Floresta : Bioma.Campo;
  }

  /** Metros até a água mais perto, de qualquer tipo (até 60; negativo dentro dela). */
  beira(x: number, z: number): number {
    return Math.min(this.terra.costa(x, z), -this.terra.rio(x, z));
  }

  /** Ponto na beira da água doce mais perto, virado para ela: [x, z, rumo], ou null se não houver. */
  margem(x: number, z: number): [number, number, number] | null {
    const lx = leste(z);
    const doce = (px: number, pz: number) =>
      this.beira(px, pz) < 0.4 && (this.terra.rio(px, pz) > -0.5 || this.terra.temLago(px, pz));
    for (let d = 0; d <= 16; d += 0.5)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const [px, pz] = [x + Math.sin(a) * d * lx, z + Math.cos(a) * d];
        if (doce(px, pz)) return [px - Math.sin(a) * lx, pz - Math.cos(a), a];
      }
    return null;
  }

  /** Metros em linha reta até água doce, sem calcular caminho; Infinity se passar de uns 60 m. */
  aguaReta(x: number, z: number): number {
    const t = this.terra;
    if (t.clima(x, z) === GELO) return 20;
    const d = Math.min(-t.rio(x, z), t.temLago(x, z) ? t.costa(x, z) : Infinity);
    return d < 60 ? d : Infinity;
  }

  /** Caminho até a água doce mais perto de qualquer ponto do planeta. */
  readonly agua: Campo = {
    distanciaEm: (x, z) => {
      const c = voltaCol(coluna(x));
      const j = linha(z);
      return this.campoAgua(c >> 6, j >> 6)[((j & 63) + 1) * (N + 2) + (c & 63) + 1];
    },
    proximoPonto: (x, z) => {
      const i = coluna(x);
      const c = voltaCol(i);
      const j = linha(z);
      const g = this.campoAgua(c >> 6, j >> 6);
      const k = ((j & 63) + 1) * (N + 2) + (c & 63) + 1;
      return descer(g, k, N + 2, i, j, (a, b) => this.custoDe(a, b));
    },
  };

  private campoAgua(ci: number, cj: number): Float32Array {
    const p = this.pedaco(ci, cj);
    if (p.agua) return p.agua;
    const j0 = Math.max(0, (cj - 1) * N);
    const j1 = Math.min(LINHAS, (cj + 2) * N);
    const i0 = (ci - 1) * N - COLUNAS / 2;
    const larg = 3 * N;
    const w = this.inundar(i0, j0, larg, j1 - j0, 'agua');
    const L = N + 2;
    const s = new Float32Array(L * L).fill(Infinity);
    for (let j = 0; j < L; j++) {
      const jj = cj * N + j - 1 - j0;
      if (jj < 0 || jj >= j1 - j0) continue;
      for (let i = 0; i < L; i++) s[j * L + i] = w[jj * larg + N + i - 1];
    }
    return (p.agua = s);
  }

  /** Distância com custo, numa janela da grade, até a água doce ou até um quadradinho. */
  inundar(
    i0: number,
    j0: number,
    larg: number,
    alto: number,
    destino: 'agua' | [i: number, j: number],
  ): Float32Array {
    const custo = new Uint8Array(larg * alto);
    const d = new Float32Array(larg * alto).fill(Infinity);
    const heap = new Baldes(PASSO);
    const sair = (v: number) => {
      d[v] = 0;
      heap.inserir(v, 0);
    };
    for (let j = 0; j < alto; j++) {
      const gj = j0 + j;
      if (gj < 0 || gj >= LINHAS) continue;
      for (let i = 0; i < larg;) {
        const c = voltaCol(i0 + i);
        const p = this.pedaco(c >> 6, gj >> 6);
        const linhaP = (gj & 63) * N;
        // Um trecho inteiro do mesmo pedaço por vez.
        for (let a = c & 63; a < N && i < larg; a++, i++) {
          custo[j * larg + i] = p.custo[linhaP + a];
          if (destino === 'agua' && p.bebe[linhaP + a]) sair(j * larg + i);
        }
      }
    }
    if (destino !== 'agua') sair((destino[1] - j0) * larg + destino[0] - i0);
    espalhar(heap, d, custo, larg, alto, (j) => PASSO * estreito((j0 + j - LINHAS / 2) * PASSO), PASSO);
    return d;
  }
}

/**
 * Fila por faixas de distância: sai primeiro quem está na faixa mais perto, sem ordem dentro dela.
 * Quem saiu cedo demais volta quando aparece um caminho melhor, então as distâncias finais são as
 * mesmas de uma fila em ordem, por bem menos trabalho.
 */
export class Baldes {
  tamanho = 0;
  /** Distância de quem saiu por último. */
  prioridade = 0;
  private readonly baldes: number[][] = [];
  private atual = 0;

  constructor(private readonly faixa: number) {}

  inserir(v: number, prioridade: number): void {
    const b = Math.floor(prioridade / this.faixa);
    while (this.baldes.length <= b) this.baldes.push([]);
    this.baldes[b].push(v, prioridade);
    if (b < this.atual) this.atual = b;
    this.tamanho++;
  }

  remover(): number {
    while (!this.baldes[this.atual].length) this.atual++;
    const l = this.baldes[this.atual];
    this.tamanho--;
    this.prioridade = l.pop()!;
    return l.pop()!;
  }
}

/** Dijkstra numa grade em que o passo de leste a oeste muda com a latitude. */
function espalhar(
  heap: Baldes,
  d: Float32Array,
  custo: Uint8Array,
  larg: number,
  alto: number,
  passoX: (j: number) => number,
  passoZ: number,
): void {
  // Quanto custa cada um dos passos numa linha: leste-oeste, norte-sul e na diagonal.
  const px = Float64Array.from({ length: alto }, (_, j) => passoX(j));
  const pd = px.map((v) => Math.hypot(v, passoZ));
  while (heap.tamanho > 0) {
    const v = heap.remover();
    const agora = heap.prioridade;
    if (agora > d[v]) continue;
    const i = v % larg;
    const j = (v - i) / larg;
    for (let dj = -1; dj <= 1; dj++) {
      if (j + dj < 0 || j + dj >= alto) continue;
      for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || i + di < 0 || i + di >= larg) continue;
        const u = v + dj * larg + di;
        const c = custo[u];
        if (c === Terreno.Bloqueado || d[u] <= agora) continue;
        if (di && dj && (custo[v + di] === Terreno.Bloqueado || custo[u - di] === Terreno.Bloqueado))
          continue;
        const reta = !dj ? px[j] : !di ? passoZ : pd[j];
        // As distâncias guardadas têm precisão simples: sem arredondar igual, o mesmo ponto voltaria à fila sem fim.
        const nd = Math.fround(agora + reta * CUSTO[c]);
        if (nd < d[u]) {
          d[u] = nd;
          heap.inserir(u, nd);
        }
      }
    }
  }
}

/** O vizinho mais perto do destino, em metros do mapa, ou null se dali não se chega. */
function descer(
  g: Float32Array,
  k: number,
  larg: number,
  i: number,
  j: number,
  custo: (i: number, j: number) => Terreno,
): [number, number] | null {
  let melhor = g[k];
  let [mi, mj] = [i, j];
  for (let v = 0; v < 8; v++) {
    const [di, dj] = VIZINHOS[v];
    const d = g[k + dj * larg + di];
    if (!(d < melhor)) continue;
    if (v >= 4 && (custo(i + di, j) === Terreno.Bloqueado || custo(i, j + dj) === Terreno.Bloqueado))
      continue;
    melhor = d;
    [mi, mj] = [i + di, j + dj];
  }
  return melhor === Infinity ? null : [mi * PASSO, (mj - LINHAS / 2) * PASSO];
}

/** Meia altura da janela fina em volta do acampamento, em quadradinhos. */
const PERTO = 110;
/** Caminhos longos: quadradões e meia largura da janela, em quadradões. */
const PASSO_LONGE = 30;
const LONGE = 110;

/** Caminhos até um acampamento: detalhados em volta dele, e por alto para quem vem de longe. */
export class CampoTerra implements Campo {
  private readonly i0: number;
  private readonly j0: number;
  private readonly larg: number;
  private readonly perto: Float32Array;
  private longe: Float32Array | null = null;
  private readonly lx: number;

  constructor(
    private readonly chao: ChaoTerra,
    private readonly x: number,
    private readonly z: number,
  ) {
    this.lx = Math.min(3, leste(z));
    const meia = Math.round(PERTO * this.lx);
    const [i, j] = [coluna(x), linha(z)];
    this.i0 = i - meia;
    this.j0 = j - PERTO;
    this.larg = 2 * meia + 1;
    this.perto = chao.inundar(this.i0, this.j0, this.larg, 2 * PERTO + 1, [i, j]);
  }

  private indicePerto(x: number, z: number): number {
    let i = coluna(x) - this.i0;
    i -= Math.round((i - this.larg / 2) / COLUNAS) * COLUNAS;
    const j = linha(z) - this.j0;
    if (i < 1 || j < 1 || i >= this.larg - 1 || j >= 2 * PERTO) return -1;
    return j * this.larg + i;
  }

  private indiceLonge(x: number, z: number): number {
    let dx = x - this.x;
    dx -= Math.round(dx / LARGURA) * LARGURA;
    const i = Math.round(dx / (PASSO_LONGE * this.lx)) + LONGE;
    const j = Math.round((z - this.z) / PASSO_LONGE) + LONGE;
    if (i < 1 || j < 1 || i >= 2 * LONGE || j >= 2 * LONGE) return -1;
    return j * (2 * LONGE + 1) + i;
  }

  private mapaLonge(): Float32Array {
    if (this.longe) return this.longe;
    const L = 2 * LONGE + 1;
    const t = this.chao.terra;
    const custo = new Uint8Array(L * L);
    const d = new Float32Array(L * L).fill(Infinity);
    const heap = new Baldes(PASSO * PASSO_LONGE);
    const px = PASSO_LONGE * this.lx;
    for (let j = 0; j < L; j++)
      for (let i = 0; i < L; i++) {
        const x = this.x + (i - LONGE) * px;
        const z = this.z + (j - LONGE) * PASSO_LONGE;
        // A meio passo da água já não passa: nenhum trecho reto corta um braço de mar.
        const beira = t.costa(x, z);
        const rio = t.rio(x, z);
        if (Math.abs(z) < ALTURA / 2 - 20 && beira > PASSO_LONGE / 2)
          custo[j * L + i] = rio > -PASSO_LONGE / 2 ? Terreno.Agua : Terreno.Normal;
        if (Math.abs(i - LONGE) <= 3 && Math.abs(j - LONGE) <= 3 && beira > 0) {
          custo[j * L + i] = Terreno.Normal;
          d[j * L + i] = dist(x, z, this.x, this.z);
          heap.inserir(j * L + i, d[j * L + i]);
        }
      }
    espalhar(heap, d, custo, L, L, (j) => px * estreito(this.z + (j - LONGE) * PASSO_LONGE), PASSO_LONGE);
    return (this.longe = d);
  }

  distanciaEm(x: number, z: number): number {
    const k = this.indicePerto(x, z);
    if (k >= 0 && this.perto[k] < Infinity) return this.perto[k];
    const l = this.indiceLonge(x, z);
    return l < 0 ? Infinity : this.mapaLonge()[l];
  }

  proximoPonto(x: number, z: number): [number, number] | null {
    const k = this.indicePerto(x, z);
    if (k >= 0 && this.perto[k] < Infinity)
      return descer(this.perto, k, this.larg, coluna(x), linha(z), (a, b) => this.chao.custoDe(a, b));
    const l = this.indiceLonge(x, z);
    if (l < 0) return null;
    const g = this.mapaLonge();
    let melhor = Infinity;
    let r: [number, number] | null = null;
    for (const [di, dj] of VIZINHOS) {
      const d = g[l + dj * (2 * LONGE + 1) + di];
      if (d >= melhor || d > g[l]) continue;
      melhor = d;
      const [i, j] = [(l % (2 * LONGE + 1)) + di - LONGE, Math.floor(l / (2 * LONGE + 1)) + dj - LONGE];
      r = [this.x + i * PASSO_LONGE * this.lx, this.z + j * PASSO_LONGE];
    }
    // Na volta do mapa, o próximo ponto fica do mesmo lado de quem anda.
    if (r) r[0] += Math.round((x - r[0]) / LARGURA) * LARGURA;
    return r;
  }
}

/**
 * O lugar habitável mais perto de onde Deus tocou: terra firme e quase plana, com água doce por
 * perto e chão em volta para um povo. Devolve o próprio ponto se não houver nenhum.
 */
export function acharBerco(chao: ChaoTerra, x: number, z: number): [number, number] {
  const t = chao.terra;
  const serve = (px: number, pz: number): boolean => {
    if (Math.abs(pz) > ALTURA / 2 - 300) return false;
    const agua = chao.aguaReta(px, pz);
    if (agua < 12 || agua > 45 || t.costa(px, pz) < 15) return false;
    const h = t.altura(px, pz);
    const lx = leste(pz);
    if (Math.abs(t.altura(px + 10 * lx, pz) - h) + Math.abs(t.altura(px, pz + 10) - h) > 6) return false;
    let firme = 0;
    for (let k = 0; k < 24; k++) {
      const r = k % 2 ? 220 : 110;
      const a = (k / 24) * Math.PI * 2;
      if (t.costa(px + Math.sin(a) * r * lx, pz + Math.cos(a) * r) > 5) firme++;
    }
    return firme >= 13;
  };
  for (let r = 0; r <= 5000; r += r < 400 ? 12 : 40) {
    const n = Math.max(1, Math.ceil((2 * Math.PI * r) / 30));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const pz = z + Math.cos(a) * r;
      const px = x + Math.sin(a) * r * leste(z);
      if (serve(px, pz)) return [px, pz];
    }
  }
  return [x, z];
}
