/** Constantes da simulação. */

/** Duração de um tick, em segundos de jogo (fixa, para a simulação ser determinística). */
export const TICK_DT = 0.1;
/** Ticks por segundo real em velocidade 1x. */
export const TICKS_POR_SEGUNDO = 1 / TICK_DT;
/** Máximo de pessoas vivas ao mesmo tempo (tamanho dos arrays). */
export const MAX_PESSOAS = 4096;
/** A partir de quantas pessoas vale a pena simplificar quem está longe da câmera. */
export const MUITA_GENTE = 400;
/** Cada pessoa repensa o que fazer no máximo a cada N ticks (espalhadas por id). */
export const TICKS_ENTRE_DECISOES = 20;
/**
 * Campos por pessoa no buffer de posições enviado à tela: x, z, rumo, estado visual, animação,
 * e cor do povo se for líder (RGB empacotado + 1; 0 = não é líder).
 */
export const CAMPOS_QUADRO = 6;
/** Campos de aparência por pessoa: pele(3), roupa(3), cabelo(3), escala, sexo, idade. */
export const CAMPOS_APARENCIA = 12;
