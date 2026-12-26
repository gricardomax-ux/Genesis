import { Terreno } from './navegacao';
import { type Campo, CUSTO, HeapMin } from './campo-fluxo';
import { RAIO_MURALHA } from './construcoes';
import { dist, dx, leste } from './geo';

/** O pedaço em volta da cidade em que se segue este caminho: quadrado de 180 m, em casas de 4 m. */
const CASA = 4;
const LADO = 45;
const MEIO = ((LADO - 1) / 2) * CASA;
export const ALCANCE_MURADO = RAIO_MURALHA + 22;
/** Meia largura da faixa que a muralha fecha: nenhum passo na diagonal salta por cima. */
const FAIXA = 3.1;
/** Tão perto assim do destino, vai direto: a muralha se interrompe na beira da água. */
const AQUI = 8;
const VIZ = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Uma muralha: o meio dela e os ângulos em que se passa. */
export interface Murada {
  cx: number;
  cz: number;
  portoes: number[];
}
/** Onde duas muralhas se cruzam não há pedra: uma cidade se abre para a outra. */
export const ENTRE_CIDADES = RAIO_MURALHA + 4;

/**
 * Um caminho já medido (até a água, até o acampamento), refeito em volta de uma cidade murada para só
 * cruzar a pedra pelos portões. Fora desse pedaço, vale o caminho de sempre.
 */
export class CampoMurado implements Campo {
  private readonly dist = new Float32Array(LADO * LADO).fill(Infinity);
  private readonly lx: number;
  /** Último passo em que se viu que as muralhas continuam as mesmas. */
  conferido = -1;

  constructor(
    chao: { custoEm(x: number, z: number): number },
    readonly base: Campo,
    private readonly cx: number,
    private readonly cz: number,
    /** Todas as muralhas que tocam este pedaço, a começar pela do meio. */
    readonly muradas: Murada[],
  ) {
    this.lx = leste(cz);
    const custo = new Float32Array(LADO * LADO);
    const fila = new HeapMin(LADO * LADO);
    for (let v = 0; v < custo.length; v++) {
      const [i, j] = [v % LADO, Math.floor(v / LADO)];
      const [x, z] = this.lugar(i, j);
      const falta = base.distanciaEm(x, z);
      const perto = falta < AQUI;
      const c = chao.custoEm(x, z);
      const pedra = !perto && this.pedra(x, z);
      custo[v] = c === Terreno.Bloqueado || pedra ? 0 : CUSTO[c];
      if (!custo[v]) continue;
      const beira = !i || !j || i === LADO - 1 || j === LADO - 1;
      if (perto || (beira && falta < Infinity && this.vaiEmbora(x, z))) {
        this.dist[v] = falta;
        fila.inserir(v, falta);
      }
    }
    while (fila.tamanho > 0) {
      const d = fila.topoPrioridade();
      const v = fila.remover();
      if (d > this.dist[v]) continue;
      this.vizinhos(v, (u, passo) => {
        if (!custo[u]) return;
        const nd = d + passo * custo[u];
        if (nd < this.dist[u]) {
          this.dist[u] = nd;
          fila.inserir(u, nd);
        }
      });
    }
  }

  private lugar(i: number, j: number): [number, number] {
    return [this.cx + (i * CASA - MEIO) * this.lx, this.cz + j * CASA - MEIO];
  }

  private pedra(x: number, z: number): boolean {
    return this.muradas.some((m) => {
      if (Math.abs(dist(x, z, m.cx, m.cz) - RAIO_MURALHA) >= FAIXA) return false;
      if (this.muradas.some((o) => o !== m && dist(x, z, o.cx, o.cz) < ENTRE_CIDADES)) return false;
      const eu = Math.atan2(dx(m.cx, m.cz, x, z), z - m.cz);
      return !m.portoes.some((a) => Math.abs(Math.sin((a - eu) / 2)) * 2 * RAIO_MURALHA < 3.4);
    });
  }

  /** Da beira do quadrado, o caminho de sempre segue para fora? */
  private vaiEmbora(x: number, z: number): boolean {
    const fora = (a: number, b: number) =>
      Math.max(Math.abs(dx(this.cx, this.cz, a, b)), Math.abs(b - this.cz));
    const p = this.base.proximoPonto(x, z);
    const q = p && (this.base.proximoPonto(...p) ?? p);
    return !!q && fora(q[0], q[1]) > MEIO + 0.5;
  }

  private vizinhos(v: number, ver: (u: number, passo: number) => void): void {
    const [i, j] = [v % LADO, Math.floor(v / LADO)];
    for (const [a, b] of VIZ) {
      const [ni, nj] = [i + a, j + b];
      if (ni >= 0 && nj >= 0 && ni < LADO && nj < LADO)
        ver(nj * LADO + ni, a && b ? CASA * Math.SQRT2 : CASA);
    }
  }

  private casa(x: number, z: number): number {
    const i = Math.round((dx(this.cx, this.cz, x, z) + MEIO) / CASA);
    const j = Math.round((z - this.cz + MEIO) / CASA);
    return i < 0 || j < 0 || i >= LADO || j >= LADO ? -1 : j * LADO + i;
  }

  distanciaEm(x: number, z: number): number {
    const falta = this.base.distanciaEm(x, z);
    const v = this.casa(x, z);
    return falta < AQUI || v < 0 || this.dist[v] === Infinity ? falta : this.dist[v];
  }

  proximoPonto(x: number, z: number): [number, number] | null {
    const v = this.casa(x, z);
    if (v < 0 || this.base.distanciaEm(x, z) < AQUI) return this.base.proximoPonto(x, z);
    let [melhor, menor] = [v, this.dist[v]];
    this.vizinhos(v, (u) => {
      if (this.dist[u] < menor) [melhor, menor] = [u, this.dist[u]];
    });
    // Sem saída por portão nenhum, ou já na beira: segue o caminho de sempre.
    if (menor === Infinity || melhor === v) return this.base.proximoPonto(x, z);
    return this.lugar(melhor % LADO, Math.floor(melhor / LADO));
  }
}
