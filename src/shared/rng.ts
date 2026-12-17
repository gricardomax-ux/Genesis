/**
 * Gerador pseudoaleatório determinístico (sfc32).
 * Toda a simulação usa este gerador: mesma semente => mesmo mundo.
 * O estado cabe em 4 inteiros de 32 bits, fácil de salvar e restaurar.
 */
export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(semente: number | string) {
    const s = typeof semente === 'string' ? hashTexto(semente) : semente >>> 0;
    // Espalha a semente nos 4 registradores com splitmix32.
    let x = s;
    const proximo = () => {
      x = (x + 0x9e3779b9) >>> 0;
      let z = x;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.a = proximo();
    this.b = proximo();
    this.c = proximo();
    this.d = proximo();
    // Descarta os primeiros valores para "aquecer" o gerador.
    for (let i = 0; i < 12; i++) this.proximoU32();
  }

  /** Inteiro sem sinal de 32 bits. */
  proximoU32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Número real em [0, 1). */
  real(): number {
    return this.proximoU32() / 4294967296;
  }

  /** Número real em [min, max). */
  entre(min: number, max: number): number {
    return min + (max - min) * this.real();
  }

  /** Inteiro em [min, max] (inclusivo). */
  inteiro(min: number, max: number): number {
    return min + Math.floor(this.real() * (max - min + 1));
  }

  /** Verdadeiro com probabilidade p. */
  chance(p: number): boolean {
    return this.real() < p;
  }

  /** Elemento aleatório de uma lista. */
  escolher<T>(lista: readonly T[]): T {
    return lista[Math.floor(this.real() * lista.length)];
  }

  /** Aproximação de distribuição normal (média 0, desvio 1). */
  normal(): number {
    const u = Math.max(this.real(), 1e-12);
    const v = this.real();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** Estado para salvar. */
  estado(): [number, number, number, number] {
    return [this.a, this.b, this.c, this.d];
  }

  /** Restaura um estado salvo. */
  restaurar([a, b, c, d]: [number, number, number, number]): void {
    this.a = a | 0;
    this.b = b | 0;
    this.c = c | 0;
    this.d = d | 0;
  }
}

/** Hash FNV-1a de um texto, usado para transformar a semente digitada em número. */
export function hashTexto(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
