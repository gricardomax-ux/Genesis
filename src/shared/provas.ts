/** Uma mistura para testar: o que se faz, e com quais materiais. */

/** O que se faz com as coisas. A ordem vale nos mundos salvos. */
export const enum Jeito {
  Bater,
  Amarrar,
  Fogo,
  Agua,
  Misturar,
}
/** No lugar do segundo material, quando é um só. */
const SO = 31;
const GRANDE = 1 << 24;

export interface Prova {
  jeito: Jeito;
  a: number;
  /** -1 quando se testa uma coisa só. */
  b: number;
}

export const codigoDaProva = ({ jeito, a, b }: Prova): number => {
  const [x, y] = b < 0 ? [a, SO] : a <= b ? [a, b] : [b, a];
  // Os materiais que vieram depois usam um código maior; os antigos seguem com o de sempre.
  if (x > SO || y > SO || a === SO || b === SO) return GRANDE + jeito * 65536 + x * 256 + (b < 0 ? 255 : y);
  return jeito * 1024 + x * 32 + y;
};
export const provaDoCodigo = (c: number): Prova => {
  if (c >= GRANDE) {
    const v = c - GRANDE;
    return { jeito: v >> 16, a: (v >> 8) & 255, b: (v & 255) === 255 ? -1 : v & 255 };
  }
  return { jeito: c >> 10, a: (c >> 5) & 31, b: (c & 31) === SO ? -1 : c & 31 };
};
