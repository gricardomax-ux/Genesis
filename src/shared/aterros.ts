/**
 * Terra que o povo mexeu: morro cortado e baixada aterrada, até o chão da cidade ficar quase plano.
 * `Terra.altura` conta com isto, então a simulação e a tela pisam no mesmo chão.
 */

export interface Aterro {
  /** De que povo é, e o que é: a cidade (-1) ou a construção deste tipo. */
  g: number;
  tipo: number;
  x: number;
  z: number;
  /** Até onde o chão fica plano (m); depois disso, volta aos poucos ao morro que era. */
  raio: number;
  /** Altura no meio, e quanto sobe por metro para leste e para o sul. */
  h: number;
  gx: number;
  gz: number;
  /** De 0 (intocado) a 1 (pronto). */
  feito: number;
}

/** Largura da rampa entre o chão mexido e o de sempre (m). */
export const RAMPA = 34;
const CASA = 128;

const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Aterros {
  private casas = new Map<number, Aterro[]>();
  private lista: Aterro[] = [];

  constructor(
    private readonly volta: number,
    /** Quantos metros do mapa vale um metro a leste, em z. */
    private readonly leste: (z: number) => number,
  ) {}

  get vazio(): boolean {
    return !this.lista.length;
  }

  private chave(i: number, j: number): number {
    const n = this.volta / CASA;
    return (j + 1000) * 4096 + (((i % n) + n) % n);
  }

  por(lista: Aterro[]): void {
    this.lista = lista.filter((a) => a.feito > 0);
    this.casas = new Map();
    for (const a of this.lista) {
      const r = a.raio + RAMPA;
      const rx = r * this.leste(a.z);
      for (let j = Math.floor((a.z - r) / CASA); j <= Math.floor((a.z + r) / CASA); j++)
        for (let i = Math.floor((a.x - rx) / CASA); i <= Math.floor((a.x + rx) / CASA); i++) {
          const k = this.chave(i, j);
          const l = this.casas.get(k);
          if (l) l.push(a);
          else this.casas.set(k, [a]);
        }
    }
  }

  /** Altura do chão em (x, z), que sem ninguém mexer seria `h`. */
  aplicar(x: number, z: number, h: number, beira: () => number, piso: number): number {
    const l = this.casas.get(this.chave(Math.floor(x / CASA), Math.floor(z / CASA)));
    if (!l) return h;
    let soma = 0;
    let alvo = 0;
    let forca = 0;
    for (const a of l) {
      let dx = x - a.x;
      dx = (dx - Math.round(dx / this.volta) * this.volta) / this.leste((z + a.z) / 2);
      const dz = z - a.z;
      const d = Math.hypot(dx, dz);
      const w = (1 - suave(a.raio, a.raio + RAMPA, d)) * a.feito;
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
}
