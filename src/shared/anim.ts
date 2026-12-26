/**
 * Animação da ação que a pessoa está fazendo (enviada à tela junto com a posição).
 * Define a pose dos braços e o objeto na mão (vara, lança, pedra, graveto, trouxa).
 */
export const enum Anim {
  Nada = 0,
  Pescar = 1,
  Lascar = 2,
  AcenderFogo = 3,
  Lanca = 4,
  Carregar = 5,
  Colher = 6,
  Martelar = 7,
  Gesticular = 8,
  Rezar = 9,
  Comer = 10,
  Beber = 11,
  Pintar = 12,
  Cavar = 13,
  Socar = 14,
  Ninar = 15,
  PedraNaMao = 16,
  /** Golpes de machado num tronco. */
  Derrubar = 17,
  /** Andando com material nos braços ou no ombro (o quadro diz qual). */
  Levar = 18,
  /** Agachado, passando cipó e trançando varas. */
  Trancar = 19,
  /** Alisando barro ou tinta na parede. */
  Barrear = 20,
  /** De braços para cima, pondo palha no telhado. */
  Cobrir = 21,
  /** Talhando a madeira com uma lasca. */
  Entalhar = 22,
  /** Em pé na jangada, empurrando com a vara. */
  Remar = 23,
  /** Andando inclinado para a frente, com o carrinho ou o arado atrás. */
  Puxar = 24,
  /** Ajoelhado, empurrando uma pedra sobre a outra. */
  Moer = 25,
  Tecer = 26,
  /** O fuso girando pendurado no fio. */
  Fiar = 27,
  Ordenhar = 28,
  /** Virando o pote sobre a terra. */
  Regar = 29,
  Dancar = 30,
}

/** No quadro, o gesto vem somado a LEVANDO × (material nas mãos + 1). */
export const LEVANDO = 64;
/** No lugar do material: quem pesca está em cima da jangada. */
export const NA_JANGADA = 62;
export const NA_CANOA = 61;
export const POTE_DE_AGUA = 60;
export const NO_VELEIRO = 59;
/** Somado ainda a PUXANDO × o que vai atrás da pessoa: 0 = nada, 1 = carrinho, 2 = arado. */
export const PUXANDO = 4096;
