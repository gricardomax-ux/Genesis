import { indiceMaisProximo } from '../../shared/terreno-util';
import { Terreno, type Navegacao } from './navegacao';

/** Caminhos prontos até um destino. */
export interface Campo {
  /** Distância (com custo) até o destino; Infinity se não dá para chegar. */
  distanciaEm(x: number, z: number): number;
  proximoPonto(x: number, z: number): [number, number] | null;
}

/** Custo extra de cada tipo de terreno (multiplica a distância). */
export const CUSTO: Record<number, number> = {
  [Terreno.Normal]: 1,
  [Terreno.Agua]: 2.2,
  [Terreno.Ingreme]: 1.7,
};
const VIZ_DX = [1, -1, 0, 0, 1, 1, -1, -1];
const VIZ_DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const VIZ_D = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/**
 * Campo de fluxo: para cada vértice da grade, a distância (com custo) até o destino mais próximo.
 * Calculado uma vez com Dijkstra a partir de várias origens; depois, para chegar ao destino,
 * basta andar sempre para o vizinho com menor distância. Ótimo para destinos fixos
 * que muita gente usa (água, acampamentos).
 */
export class CampoFluxo implements Campo {
  readonly dist: Float32Array;
  private readonly n: number;
  private readonly passo: number;
  private readonly meio: number;

  constructor(
    private readonly nav: Navegacao,
    origensX: ArrayLike<number>,
    origensZ: ArrayLike<number>,
  ) {
    const t = nav.terreno;
    this.n = t.n;
    this.passo = t.tamanho / (t.n - 1);
    this.meio = t.tamanho / 2;
    this.dist = new Float32Array(t.n * t.n).fill(Infinity);
    const heap = new HeapMin(t.n * 4);
    for (let k = 0; k < origensX.length; k++) {
      const v = indiceMaisProximo(t, origensX[k], origensZ[k]);
      if (this.dist[v] !== 0) {
        this.dist[v] = 0;
        heap.inserir(v, 0);
      }
    }
    const n = this.n;
    const custo = nav.custo;
    while (heap.tamanho > 0) {
      const d = heap.topoPrioridade();
      const v = heap.remover();
      if (d > this.dist[v]) continue;
      const vi = v % n;
      const vj = (v - vi) / n;
      for (let k = 0; k < 8; k++) {
        const ni = vi + VIZ_DX[k];
        const nj = vj + VIZ_DZ[k];
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        const u = nj * n + ni;
        const c = custo[u];
        if (c === Terreno.Bloqueado) continue;
        // Diagonal não corta canto de terreno bloqueado (senão o caminho "pisa" no mar).
        if (k >= 4 && (custo[vj * n + ni] === Terreno.Bloqueado || custo[nj * n + vi] === Terreno.Bloqueado))
          continue;
        const nd = d + VIZ_D[k] * this.passo * CUSTO[c];
        if (nd < this.dist[u]) {
          this.dist[u] = nd;
          heap.inserir(u, nd);
        }
      }
    }
  }

  /** Distância (com custo) do ponto até o destino mais próximo; Infinity se inalcançável. */
  distanciaEm(x: number, z: number): number {
    return this.dist[indiceMaisProximo(this.nav.terreno, x, z)];
  }

  /**
   * Próximo ponto a seguir a partir de (x, z): o centro do vizinho com menor distância.
   * Retorna null se o ponto não alcança nenhum destino.
   */
  proximoPonto(x: number, z: number): [number, number] | null {
    const n = this.n;
    const v = indiceMaisProximo(this.nav.terreno, x, z);
    const vi = v % n;
    const vj = (v - vi) / n;
    let melhor = this.dist[v];
    let mi = vi;
    let mj = vj;
    for (let k = 0; k < 8; k++) {
      const ni = vi + VIZ_DX[k];
      const nj = vj + VIZ_DZ[k];
      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
      if (k >= 4) {
        const custo = this.nav.custo;
        if (custo[vj * n + ni] === Terreno.Bloqueado || custo[nj * n + vi] === Terreno.Bloqueado) continue;
      }
      const d = this.dist[nj * n + ni];
      if (d < melhor) {
        melhor = d;
        mi = ni;
        mj = nj;
      }
    }
    if (melhor === Infinity) return null;
    return [mi * this.passo - this.meio, mj * this.passo - this.meio];
  }
}

/** Fila de prioridade mínima simples (heap binário) com arrays tipados que crescem. */
export class HeapMin {
  private itens: Int32Array;
  private prio: Float32Array;
  tamanho = 0;

  constructor(capacidade: number) {
    this.itens = new Int32Array(capacidade);
    this.prio = new Float32Array(capacidade);
  }

  inserir(item: number, p: number): void {
    if (this.tamanho >= this.itens.length) {
      const ni = new Int32Array(this.itens.length * 2);
      ni.set(this.itens);
      this.itens = ni;
      const np = new Float32Array(this.prio.length * 2);
      np.set(this.prio);
      this.prio = np;
    }
    let k = this.tamanho++;
    while (k > 0) {
      const pai = (k - 1) >> 1;
      if (this.prio[pai] <= p) break;
      this.itens[k] = this.itens[pai];
      this.prio[k] = this.prio[pai];
      k = pai;
    }
    this.itens[k] = item;
    this.prio[k] = p;
  }

  topoPrioridade(): number {
    return this.prio[0];
  }

  remover(): number {
    const topo = this.itens[0];
    const ultimoItem = this.itens[--this.tamanho];
    const ultimaP = this.prio[this.tamanho];
    let k = 0;
    const meio = this.tamanho >> 1;
    while (k < meio) {
      let filho = 2 * k + 1;
      if (filho + 1 < this.tamanho && this.prio[filho + 1] < this.prio[filho]) filho++;
      if (this.prio[filho] >= ultimaP) break;
      this.itens[k] = this.itens[filho];
      this.prio[k] = this.prio[filho];
      k = filho;
    }
    this.itens[k] = ultimoItem;
    this.prio[k] = ultimaP;
    return topo;
  }
}
