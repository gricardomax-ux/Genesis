import { LARGURA } from '../../terra/dados';
import { usoParaDesgaste, desgastarDia, MAXIMO_TRILHA } from './trilhas';

/** Quadradinhos de trilha na volta da Terra (3,1 m cada) e por lado de cada ladrilho. */
const COLUNAS = 25600;
const PASSO = LARGURA / COLUNAS;
const N = 64;
/** Lado da janela mandada para a tela, em quadradinhos. */
export const N_JANELA = 256;

const eixo = (v: number) => Math.floor(v / PASSO);
const volta = (i: number) => (((i + COLUNAS / 2) % COLUNAS) + COLUNAS) % COLUNAS;

/** Os mesmos caminhos batidos das trilhas antigas, guardados só onde alguém já pisou. */
export class TrilhasTerra {
  readonly uso = new Map<number, Uint16Array>();

  private ladrilho(c: number, l: number): Uint16Array | undefined {
    return this.uso.get((l >> 6) * 1024 + (c >> 6));
  }

  pisar(x: number, z: number, dt: number): void {
    const c = volta(eixo(x));
    const l = eixo(z) + COLUNAS / 4;
    let t = this.ladrilho(c, l);
    if (!t) this.uso.set((l >> 6) * 1024 + (c >> 6), (t = new Uint16Array(N * N)));
    const k = (l & 63) * N + (c & 63);
    t[k] = Math.min(MAXIMO_TRILHA, t[k] + dt * 20);
  }

  desgaste(x: number, z: number): number {
    const c = volta(eixo(x));
    const l = eixo(z) + COLUNAS / 4;
    const t = this.ladrilho(c, l);
    return t ? usoParaDesgaste(t[(l & 63) * N + (c & 63)]) : 0;
  }

  diario(): void {
    for (const [k, t] of this.uso) if (!desgastarDia(t)) this.uso.delete(k);
  }

  /** Desgaste (0 a 255) numa janela em volta do ponto, e o canto dela no mapa. */
  janela(x: number, z: number): { dados: Uint8Array; x: number; z: number; lado: number } {
    const i0 = eixo(x) - N_JANELA / 2;
    const j0 = eixo(z) - N_JANELA / 2;
    const dados = new Uint8Array(N_JANELA * N_JANELA);
    for (let j = 1; j < N_JANELA - 1; j++)
      for (let i = 1; i < N_JANELA - 1; i++) {
        const c = volta(i0 + i);
        const l = j0 + j + COLUNAS / 4;
        const t = this.ladrilho(c, l);
        if (!t) {
          i += 63 - (c & 63);
          continue;
        }
        dados[j * N_JANELA + i] = usoParaDesgaste(t[(l & 63) * N + (c & 63)]) * 255;
      }
    return { dados, x: i0 * PASSO, z: j0 * PASSO, lado: N_JANELA * PASSO };
  }
}
