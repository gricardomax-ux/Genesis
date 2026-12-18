/**
 * Grade espacial para coisas que se movem (pessoas). Reconstruída a cada poucos ticks
 * com listas ligadas em arrays tipados: inserir é O(1) e consultar só olha as células próximas.
 */
export class GradeDinamica {
  private readonly lado: number;
  private readonly cabeca: Int32Array;
  private proximo: Int32Array;
  private xs: Float32Array = new Float32Array(0);
  private zs: Float32Array = new Float32Array(0);

  constructor(
    private readonly tamanhoMundo: number,
    private readonly celula: number,
    capacidade: number,
  ) {
    this.lado = Math.ceil(tamanhoMundo / celula);
    this.cabeca = new Int32Array(this.lado * this.lado).fill(-1);
    this.proximo = new Int32Array(capacidade).fill(-1);
  }

  private eixo(v: number): number {
    const i = Math.floor((v + this.tamanhoMundo / 2) / this.celula);
    return i < 0 ? 0 : i >= this.lado ? this.lado - 1 : i;
  }

  reconstruir(n: number, ativo: Uint8Array, xs: Float32Array, zs: Float32Array): void {
    this.cabeca.fill(-1);
    this.xs = xs;
    this.zs = zs;
    for (let i = 0; i < n; i++) {
      if (!ativo[i]) continue;
      const c = this.eixo(zs[i]) * this.lado + this.eixo(xs[i]);
      this.proximo[i] = this.cabeca[c];
      this.cabeca[c] = i;
    }
  }

  /** Coloca em `saida` os índices a até `raio` metros de (x, z). Retorna quantos. */
  consultar(x: number, z: number, raio: number, saida: Int32Array): number {
    const r2 = raio * raio;
    const x0 = this.eixo(x - raio);
    const x1 = this.eixo(x + raio);
    const z0 = this.eixo(z - raio);
    const z1 = this.eixo(z + raio);
    let n = 0;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        for (let i = this.cabeca[gz * this.lado + gx]; i >= 0; i = this.proximo[i]) {
          const dx = this.xs[i] - x;
          const dz = this.zs[i] - z;
          if (dx * dx + dz * dz <= r2) {
            if (n >= saida.length) return n;
            saida[n++] = i;
          }
        }
      }
    }
    return n;
  }
}
