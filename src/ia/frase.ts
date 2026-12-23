/** Tamanho máximo da frase que o jogador escreve para a IA julgar. */
export const MAX_FRASE = 300;

/** Arruma a frase digitada: uma linha só, sem espaços sobrando, no tamanho máximo. */
export const limparFrase = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, MAX_FRASE);
