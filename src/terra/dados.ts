import { Rng } from '../shared/rng';
import { RuidoSimplex } from '../shared/ruido';

/**
 * A Terra de verdade, em miniatura: 1 m no jogo vale cerca de 500 m (80 km de largura por 40 km de
 * altura). Os arquivos de public/terra são feitos por scripts/terra/assar.py.
 *
 * Eixos: x cresce para leste, z cresce para o sul, com o equador em z = 0. O mapa emenda em 30° O,
 * no meio do Atlântico, e dá a volta: x e x + LARGURA são o mesmo lugar.
 */
export const LARGURA = 80000;
export const ALTURA = LARGURA / 2;
/** Longitude da emenda. */
const LON0 = -30;
/** Longitude do meio do mapa (x = 0), em radianos. */
export const LON_CENTRO = ((LON0 + 180) * Math.PI) / 180;
/** Metros no jogo por passo dos mapas de contorno e rios (foram gravados para 40 km de largura). */
export const PASSO_BEIRA = LARGURA / 40000 / 4;
/** Quanto a margem dos rios encolhe, em passos, para não crescerem junto com o mapa. */
export const AFINA_RIO = 4;

/**
 * Altura no jogo para uma altitude real, em metros: 20 vezes a escala do mapa na planície (senão o
 * Everest teria 9 m), menos exagero nas serras altas, para o Himalaia não virar um paredão.
 */
export const subir = (real: number) => (real <= 0 ? 0 : (0.04 * real) / (1 + real / 8000));
/** Contorno e rios: pontos por lado. Relevo, lagos, clima e cor: metade. */
export const NC = { l: 8192, a: 4096 };
export const NR = { l: 4096, a: 2048 };
/** Zero do relevo gravado (passos de 5 m reais). */
const ZERO_RELEVO = 2400;

export interface DadosTerra {
  /** Distância até a beira da água, em quartos de metro (128 = beira; maior = terra). */
  costa: Uint8Array;
  /** O mesmo para os rios (maior que 128 = dentro do rio). */
  rios: Uint8Array;
  /** Altitude real em passos de 5 m, somada a ZERO_RELEVO. */
  relevo: Uint16Array;
  /** Altitude da água nos lagos e em volta deles (passos de 5 m; 0 = sem lago). */
  lagos: Uint16Array;
  /** Clima de Köppen-Geiger, de 1 a 30. */
  clima: Uint8Array;
}

export const ARQUIVOS = ['costa', 'rios', 'relevo', 'lagos', 'clima'] as const;
export type Arquivo = (typeof ARQUIVOS)[number];

/** Desfaz a diferença para o ponto da esquerda. */
function somar8(b: Uint8Array, largura: number): Uint8Array {
  for (let ini = 0; ini < b.length; ini += largura) {
    let v = 0;
    for (let k = ini; k < ini + largura; k++) b[k] = v = (v + b[k]) & 255;
  }
  return b;
}

/** Junta os bytes altos e baixos, gravados separados. */
function juntar16(b: Uint8Array): Uint16Array {
  const n = b.length / 2;
  const s = new Uint16Array(n);
  for (let k = 0; k < n; k++) s[k] = (b[k] << 8) | b[k + n];
  return s;
}

/** Monta os dados a partir dos arquivos já descomprimidos. */
export function montar(b: Record<Arquivo, Uint8Array>): DadosTerra {
  const relevo = juntar16(b.relevo);
  for (let ini = 0; ini < relevo.length; ini += NR.l) {
    let v = 0;
    for (let k = ini; k < ini + NR.l; k++) relevo[k] = v += (relevo[k] >> 1) ^ -(relevo[k] & 1);
  }
  return {
    costa: somar8(b.costa, NC.l),
    rios: somar8(b.rios, NC.l),
    relevo,
    lagos: juntar16(b.lagos),
    clima: somar8(b.clima, NR.l),
  };
}

export function paraMapa(lat: number, lon: number): { x: number; z: number } {
  return {
    x: ((((lon - LON0) % 360) + 360) % 360) * (LARGURA / 360) - LARGURA / 2,
    z: (-lat / 180) * ALTURA,
  };
}

export function paraGlobo(x: number, z: number): { lat: number; lon: number } {
  const lon = (((x + LARGURA / 2) * 360) / LARGURA + LON0 + 180) % 360;
  return { lat: (-z / ALTURA) * 180, lon: ((lon + 360) % 360) - 180 };
}

const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Consultas ao planeta em qualquer ponto do mapa. */
export class Terra {
  private readonly ruido = new RuidoSimplex(new Rng('terra'));

  constructor(readonly d: DadosTerra) {}

  private bilinear(g: Uint8Array, x: number, z: number): number {
    const u = ((x + LARGURA / 2) / LARGURA) * NC.l - 0.5;
    const v = Math.min(NC.a - 1.001, Math.max(0, ((z + ALTURA / 2) / ALTURA) * NC.a - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const i0 = i & (NC.l - 1);
    const i1 = (i + 1) & (NC.l - 1);
    const a = j * NC.l;
    const b = a + NC.l;
    return (
      ((g[a + i0] * (1 - fx) + g[a + i1] * fx) * (1 - fz) +
        (g[b + i0] * (1 - fx) + g[b + i1] * fx) * fz -
        128) *
      PASSO_BEIRA
    );
  }

  /** Metros até a beira do mar ou de um lago (até 64): positivo em terra, negativo na água. */
  costa(x: number, z: number): number {
    return this.bilinear(this.d.costa, x, z);
  }

  /** Metros até a margem do rio (até 64): positivo dentro do rio. */
  rio(x: number, z: number): number {
    return this.bilinear(this.d.rios, x, z) - AFINA_RIO * PASSO_BEIRA;
  }

  private ponto(x: number, z: number): number {
    const i = Math.floor(((x + LARGURA / 2) / LARGURA) * NR.l) & (NR.l - 1);
    const j = Math.min(NR.a - 1, Math.max(0, Math.floor(((z + ALTURA / 2) / ALTURA) * NR.a)));
    return j * NR.l + i;
  }

  clima(x: number, z: number): number {
    return this.d.clima[this.ponto(x, z)];
  }

  /** Altitude real, em metros, alisada entre os pontos (negativa no fundo do mar). */
  altitude(x: number, z: number): number {
    const u = ((x + LARGURA / 2) / LARGURA) * NR.l - 0.5;
    const v = Math.min(NR.a - 2, Math.max(1, ((z + ALTURA / 2) / ALTURA) * NR.a - 0.5));
    const i = Math.round(u);
    const j = Math.round(v);
    const fx = u - i;
    const fz = v - j;
    // Curva suave por 3 x 3 pontos: sem quinas entre os quadradinhos.
    const ax = 0.5 * (0.5 - fx) ** 2;
    const cx = 0.5 * (0.5 + fx) ** 2;
    const bx = 1 - ax - cx;
    const az = 0.5 * (0.5 - fz) ** 2;
    const cz = 0.5 * (0.5 + fz) ** 2;
    const bz = 1 - az - cz;
    const r = this.d.relevo;
    const i0 = (i - 1) & (NR.l - 1);
    const i1 = i & (NR.l - 1);
    const i2 = (i + 1) & (NR.l - 1);
    const m = j * NR.l;
    const a = m - NR.l;
    const c = m + NR.l;
    const s =
      az * (r[a + i0] * ax + r[a + i1] * bx + r[a + i2] * cx) +
      bz * (r[m + i0] * ax + r[m + i1] * bx + r[m + i2] * cx) +
      cz * (r[c + i0] * ax + r[c + i1] * bx + r[c + i2] * cx);
    return (s - ZERO_RELEVO) * 5;
  }

  /**
   * Ruído de morrinhos. No globo, o mapa é espremido de leste a oeste perto dos polos: o ruído é
   * esticado em etapas (2, 4, 8 vezes), misturadas aos poucos, para o morro continuar redondo.
   */
  private morro(x: number, z: number, tamanho: number): number {
    const etapa = Math.min(5, -Math.log2(Math.max(0.02, Math.cos((z * 2 * Math.PI) / LARGURA))));
    const e = Math.floor(etapa);
    const f = suave(0.25, 0.75, etapa - e);
    const n = (k: number) => this.ruido.ruido(x / (tamanho * 2 ** k), z / tamanho);
    return f === 0 ? n(e) : f === 1 ? n(e + 1) : n(e) * (1 - f) + n(e + 1) * f;
  }

  /** Altura do chão no jogo, em metros. Na água, a altura da superfície (0 no mar). */
  altura(x: number, z: number): number {
    x -= Math.round(x / LARGURA) * LARGURA;
    const beira = this.costa(x, z);
    const nivel = subir(this.d.lagos[this.ponto(x, z)] * 5);
    if (beira <= 0) return nivel;
    const real = Math.max(0, this.altitude(x, z));
    let h = 0.5 + subir(real);
    // Morrinhos que os dados não alcançam: maiores na serra, quase nada na planície e nos rios.
    const seco = suave(3, 18, -this.rio(x, z));
    // Na emenda do mapa os morrinhos somem, para os dois lados se encontrarem.
    const forca = (0.5 + Math.min(5, real * 0.0022)) * suave(0, 200, LARGURA / 2 - Math.abs(x));
    h += (this.morro(x, z, 95) * 0.65 + this.morro(x, z, 34) * 0.35 + 0.25) * forca * (0.15 + 0.85 * seco);
    return nivel + (Math.max(nivel > 0 ? nivel : 0.4, h) - nivel) * suave(0, 24, beira);
  }
}

/** O que cada clima de Köppen-Geiger é, em palavras (posição = código). */
export const NOMES_CLIMA = [
  '',
  'Floresta tropical',
  'Floresta de monção',
  'Savana',
  'Deserto quente',
  'Deserto frio',
  'Semiárido quente',
  'Estepe',
  ...Array<string>(3).fill('Mediterrâneo'),
  ...Array<string>(3).fill('Subtropical de inverno seco'),
  'Subtropical úmido',
  'Temperado',
  'Temperado frio',
  ...Array<string>(2).fill('Continental de verão seco'),
  ...Array<string>(2).fill('Taiga'),
  ...Array<string>(2).fill('Continental de inverno seco'),
  ...Array<string>(2).fill('Taiga'),
  ...Array<string>(2).fill('Continental'),
  ...Array<string>(2).fill('Taiga'),
  'Tundra',
  'Gelo eterno',
];
