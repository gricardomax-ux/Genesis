/** Lado da grade de trilhas (cada quadradinho tem uns 3 m no mapa de 1600 m). */
export const N_TRILHA = 512;

/** Uso a partir do qual o capim começa a falhar, e uso em que só sobra terra batida. */
const COMECA = 1300;
const BATIDA = 13000;
const MAXIMO = 26000;

/**
 * Caminhos que nascem de tanto pisar. Cada passo gasta um pouco o capim daquele lugar, e o mato
 * volta a cobrir o que ninguém usa. Ninguém planeja uma trilha: ela aparece onde muita gente passa,
 * e, como andar na terra batida é mais fácil, quem vem depois prefere passar por ali.
 */
export class Trilhas {
  readonly uso = new Uint16Array(N_TRILHA * N_TRILHA);

  constructor(private readonly tamanho: number) {}

  private indice(x: number, z: number): number {
    const i = Math.floor((x / this.tamanho + 0.5) * N_TRILHA);
    const j = Math.floor((z / this.tamanho + 0.5) * N_TRILHA);
    return i < 0 || j < 0 || i >= N_TRILHA || j >= N_TRILHA ? -1 : j * N_TRILHA + i;
  }

  /** Alguém andou aqui por `dt` segundos. */
  pisar(x: number, z: number, dt: number): void {
    const k = this.indice(x, z);
    if (k >= 0) this.uso[k] = Math.min(MAXIMO, this.uso[k] + dt * 20);
  }

  /** Quanto o chão está batido no ponto: 0 = mato, 1 = terra pura. */
  desgaste(x: number, z: number): number {
    const k = this.indice(x, z);
    if (k < 0) return 0;
    const u = this.uso[k];
    return u <= COMECA ? 0 : Math.min(1, (u - COMECA) / (BATIDA - COMECA));
  }

  /** Uma vez por dia: o mato cresce de volta (uma trilha esquecida some em pouco mais de um ano). */
  diario(): void {
    const u = this.uso;
    for (let k = 0; k < u.length; k++) if (u[k]) u[k] = Math.max(0, Math.floor(u[k] * 0.96) - 8);
  }

  /** Desgaste de 0 a 255 por quadradinho, para a tela pintar no chão. */
  quadro(): Uint8Array {
    const out = new Uint8Array(this.uso.length);
    for (let k = 0; k < out.length; k++) {
      const u = this.uso[k];
      if (u > COMECA) out[k] = Math.min(255, ((u - COMECA) / (BATIDA - COMECA)) * 255);
    }
    return out;
  }
}
