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

export interface Prova {
  jeito: Jeito;
  a: number;
  /** -1 quando se testa uma coisa só. */
  b: number;
}

export const codigoDaProva = ({ jeito, a, b }: Prova): number => {
  const [x, y] = b < 0 ? [a, SO] : a <= b ? [a, b] : [b, a];
  return jeito * 1024 + x * 32 + y;
};
export const provaDoCodigo = (c: number): Prova => ({
  jeito: c >> 10,
  a: (c >> 5) & 31,
  b: (c & 31) === SO ? -1 : c & 31,
});
