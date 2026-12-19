/** Paleta das séries (gráficos e camadas), validada para daltonismo sobre o fundo escuro do jogo. */
export const CORES_SERIE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#9887ef'];

/** "#rrggbb" → r*65536 + g*256 + b. */
export const empacotar = (hex: string): number => parseInt(hex.slice(1), 16);

/** r*65536 + g*256 + b → "#rrggbb". */
export const hexDe = (cor: number): string => `#${cor.toString(16).padStart(6, '0')}`;

/** Escala divergente: dois polos e um cinza neutro no meio (do mais negativo ao mais positivo). */
export const DIVERGENTE = ['#e76624', '#f0a77a', '#8f8a84', '#86b7ee', '#338ced'];
