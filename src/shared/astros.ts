import { DIAS_POR_ANO, HORA_INICIAL, SEGUNDOS_POR_DIA } from './calendario';

/**
 * Onde o Sol, a Lua e as estrelas estão, vistos da Terra. O dia, a noite, as estações e as fases da
 * Lua saem todos daqui. Direções nos eixos do céu: y aponta para o Polo Norte e z para o ponto do
 * equinócio de março (ascensão reta 0), com x a 90° dali, para leste.
 */
export type Direcao = [x: number, y: number, z: number];

/** Inclinação do eixo da Terra e da órbita da Lua. */
const EIXO = (23.44 * Math.PI) / 180;
const ORBITA_LUA = (5.14 * Math.PI) / 180;
/** Dias de jogo de uma lua cheia à outra: uma volta por estação. O ano tem 40 dias. */
export const DIAS_POR_LUA = 10;
/** Em que ponto da volta a Lua está no começo (0 = nova, 0,5 = cheia). */
const LUA_INICIAL = 0.51;
const VOLTA = 2 * Math.PI;

export interface Astros {
  sol: Direcao;
  lua: Direcao;
  /** Quanto a Terra girou, em radianos: longitude = ascensão reta - giro. */
  giro: number;
  /** Fase da Lua: 0 = nova, 0,25 = crescente, 0,5 = cheia, 0,75 = minguante. */
  fase: number;
}

/** Do plano da órbita da Terra para os eixos do céu. */
function doPlano(longitude: number, latitude: number): Direcao {
  const x = Math.cos(longitude) * Math.cos(latitude);
  const y = Math.sin(longitude) * Math.cos(latitude);
  const z = Math.sin(latitude);
  return [y * Math.cos(EIXO) - z * Math.sin(EIXO), y * Math.sin(EIXO) + z * Math.cos(EIXO), x];
}

/** `segundos`: tempo do mundo. O relógio do calendário vale na longitude 0. */
export function astros(segundos: number): Astros {
  const dias = segundos / SEGUNDOS_POR_DIA + HORA_INICIAL / 24;
  const sol = (dias / DIAS_POR_ANO) * VOLTA;
  const fase = (dias / DIAS_POR_LUA + LUA_INICIAL) % 1;
  const lua = sol + fase * VOLTA;
  // O ponto mais alto da órbita da Lua também gira, devagar: os eclipses são raros.
  const no = -(dias / (DIAS_POR_ANO * 18.6)) * VOLTA + 1.2;
  return {
    sol: doPlano(sol, 0),
    lua: doPlano(lua, ORBITA_LUA * Math.sin(lua - no)),
    giro: (sol + dias * VOLTA - Math.PI) % VOLTA,
    fase,
  };
}

/** Hora solar (0 a 24) numa longitude, em graus. */
export function horaSolar(segundos: number, lon: number): number {
  const h = (segundos / SEGUNDOS_POR_DIA) * 24 + HORA_INICIAL + lon / 15;
  return ((h % 24) + 24) % 24;
}

const FASES = [
  'Lua nova',
  'Lua crescente',
  'Quarto crescente',
  'Lua crescente',
  'Lua cheia',
  'Lua minguante',
  'Quarto minguante',
  'Lua minguante',
];
export const nomeDaFase = (fase: number) => FASES[Math.round(fase * 8) % 8];
