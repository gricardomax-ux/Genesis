/**
 * Grade espacial (spatial hash) para pontos fixos: árvores, arbustos, pontos de água.
 * Montada uma vez por ordenação por contagem; a busca do mais próximo cresce em anéis.
 */
export class GradeEstatica {
  private readonly lado: number;
  private readonly inicio: Int32Array;
  private readonly itens: Int32Array;

  constructor(
    private readonly xs: Float32Array,
    private readonly zs: Float32Array,
    private readonly tamanhoMundo: number,
    private readonly celula: number,
  ) {
    this.lado = Math.ceil(tamanhoMundo / celula);
    const n = xs.length;
    const contagem = new Int32Array(this.lado * this.lado + 1);
    const celulaDe = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const c = this.celulaDe(xs[i], zs[i]);
      celulaDe[i] = c;
      contagem[c + 1]++;
    }
    for (let c = 1; c < contagem.length; c++) contagem[c] += contagem[c - 1];
    this.inicio = contagem;
    this.itens = new Int32Array(n);
    const pos = contagem.slice(0, -1);
    for (let i = 0; i < n; i++) this.itens[pos[celulaDe[i]]++] = i;
  }

  private indiceEixo(v: number): number {
    const i = Math.floor((v + this.tamanhoMundo / 2) / this.celula);
    return i < 0 ? 0 : i >= this.lado ? this.lado - 1 : i;
  }

  private celulaDe(x: number, z: number): number {
    return this.indiceEixo(z) * this.lado + this.indiceEixo(x);
  }

  /**
   * Índice do ponto mais próximo de (x, z) que passa no filtro, até `raioMax` metros.
   * Retorna -1 se não houver.
   */
  maisProximo(x: number, z: number, raioMax: number, filtro?: (i: number) => boolean): number {
    const cx = this.indiceEixo(x);
    const cz = this.indiceEixo(z);
    const aneisMax = Math.ceil(raioMax / this.celula) + 1;
    let melhor = -1;
    let melhorD2 = raioMax * raioMax;
    for (let r = 0; r <= aneisMax; r++) {
      // Se já achamos algo mais perto que o anel atual, para.
      if (melhor >= 0 && (r - 1) * this.celula > Math.sqrt(melhorD2)) break;
      for (let dz = -r; dz <= r; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= this.lado) continue;
        const borda = Math.abs(dz) === r;
        for (let dx = -r; dx <= r; dx += borda ? 1 : 2 * r || 1) {
          const gx = cx + dx;
          if (gx < 0 || gx >= this.lado) continue;
          const c = gz * this.lado + gx;
          for (let k = this.inicio[c]; k < this.inicio[c + 1]; k++) {
            const i = this.itens[k];
            const ex = this.xs[i] - x;
            const ez = this.zs[i] - z;
            const d2 = ex * ex + ez * ez;
            if (d2 < melhorD2 && (!filtro || filtro(i))) {
              melhorD2 = d2;
              melhor = i;
            }
          }
        }
      }
    }
    return melhor;
  }
}
