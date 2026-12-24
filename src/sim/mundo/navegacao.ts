import { Bioma, type DadosTerreno } from '../../shared/tipos';
import { alturaEm, indiceMaisProximo } from '../../shared/terreno-util';

/** Custo de andar em cada vértice: 0 = intransitável (mar, penhasco). */
export const enum Terreno {
  Bloqueado = 0,
  Normal = 1,
  Agua = 2, // rio/lago raso: dá para atravessar, devagar
  Ingreme = 3,
}

/** O que quem anda precisa saber do chão, no mapa antigo ou na Terra. */
export interface Chao {
  custoEm(x: number, z: number): Terreno;
  passavel(x: number, z: number): boolean;
  fatorVelocidade(x: number, z: number): number;
  bioma(x: number, z: number): Bioma;
  altura(x: number, z: number): number;
}

/**
 * Informações de navegação derivadas do terreno: onde dá para andar,
 * quão rápido, e onde ficam os pontos para beber água doce.
 */
export class Navegacao implements Chao {
  readonly custo: Uint8Array;
  /** Pontos de margem de água doce (onde as pessoas bebem). */
  readonly aguaX: Float32Array;
  readonly aguaZ: Float32Array;

  constructor(readonly terreno: DadosTerreno) {
    const { n, alturas, biomas, tamanho } = terreno;
    const passo = tamanho / (n - 1);
    this.custo = new Uint8Array(n * n);
    const ax: number[] = [];
    const az: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const b = biomas[k];
        const hx = alturas[j * n + Math.min(n - 1, i + 1)] - alturas[j * n + Math.max(0, i - 1)];
        const hz = alturas[Math.min(n - 1, j + 1) * n + i] - alturas[Math.max(0, j - 1) * n + i];
        const incl = Math.hypot(hx, hz) / (2 * passo);
        let c: Terreno;
        if (b === Bioma.Mar) c = Terreno.Bloqueado;
        else if (b === Bioma.AguaDoce) c = Terreno.Agua;
        else if (incl > 1.1) c = Terreno.Bloqueado;
        else if (incl > 0.6) c = Terreno.Ingreme;
        else c = Terreno.Normal;
        // Borda do mapa é intransitável.
        if (i === 0 || j === 0 || i === n - 1 || j === n - 1) c = Terreno.Bloqueado;
        this.custo[k] = c;
        // Margem: terra firme (não íngreme) com vizinho de água doce.
        if (c === Terreno.Normal && b !== Bioma.AguaDoce && i > 0 && j > 0 && i < n - 1 && j < n - 1) {
          if (
            biomas[k - 1] === Bioma.AguaDoce ||
            biomas[k + 1] === Bioma.AguaDoce ||
            biomas[k - n] === Bioma.AguaDoce ||
            biomas[k + n] === Bioma.AguaDoce
          ) {
            ax.push(i * passo - tamanho / 2);
            az.push(j * passo - tamanho / 2);
          }
        }
      }
    }
    this.aguaX = new Float32Array(ax);
    this.aguaZ = new Float32Array(az);
  }

  custoEm(x: number, z: number): Terreno {
    const lim = this.terreno.tamanho / 2;
    if (x <= -lim || x >= lim || z <= -lim || z >= lim) return Terreno.Bloqueado;
    return this.custo[indiceMaisProximo(this.terreno, x, z)] as Terreno;
  }

  passavel(x: number, z: number): boolean {
    return this.custoEm(x, z) !== Terreno.Bloqueado;
  }

  /** Multiplicador de velocidade no ponto (1 = normal). */
  fatorVelocidade(x: number, z: number): number {
    const c = this.custoEm(x, z);
    return c === Terreno.Normal ? 1 : c === Terreno.Agua ? 0.45 : c === Terreno.Ingreme ? 0.6 : 0;
  }

  bioma(x: number, z: number): Bioma {
    return this.terreno.biomas[indiceMaisProximo(this.terreno, x, z)] as Bioma;
  }

  altura(x: number, z: number): number {
    return alturaEm(this.terreno, x, z);
  }
}
