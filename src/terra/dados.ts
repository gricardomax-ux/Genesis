import { Rng } from '../shared/rng';
import { RuidoSimplex } from '../shared/ruido';
import { Aterros } from '../shared/aterros';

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
  const d: DadosTerra = {
    costa: somar8(b.costa, NC.l),
    rios: somar8(b.rios, NC.l),
    relevo,
    lagos: juntar16(b.lagos),
    clima: somar8(b.clima, NR.l),
  };
  abrirNascentes(d);
  return d;
}

/** Pontos do contorno por lado de cada região que precisa ter água doce (uns 470 m). */
const REGIAO = 48;
const RAIO_NASCENTE = 9;

/**
 * Os dados só têm rios e lagos grandes. Onde não há nenhum, como em ilhas pequenas, uma nascente
 * vira uma lagoa redonda, gravada como se fosse rio; no deserto, só de vez em quando (um oásis).
 */
function abrirNascentes(d: DadosTerra): void {
  const rng = new Rng('nascentes');
  const metros = LARGURA / NC.l;
  for (let j = REGIAO * 4; j < NC.a - REGIAO * 9; j += REGIAO)
    for (let i = 0; i + REGIAO <= NC.l; i += REGIAO) {
      const [a, b, sorte] = [rng.real(), rng.real(), rng.real()];
      let ci = -1;
      let cj = 0;
      // Primeiro ponto de terra bem longe do mar, a partir de um lugar qualquer da região.
      const inicio = Math.floor(a * REGIAO) + Math.floor(b * REGIAO) * REGIAO;
      for (let k = 0; k < REGIAO * REGIAO && ci < 0; k += 7) {
        const p = (inicio + k) % (REGIAO * REGIAO);
        const pi = i + (p % REGIAO);
        const pj = j + Math.floor(p / REGIAO);
        if (d.costa[pj * NC.l + pi] > 128 + 50) [ci, cj] = [pi, pj];
      }
      if (ci < 8 || ci > NC.l - 9) continue;
      const clima = d.clima[(cj >> 1) * NR.l + (ci >> 1)];
      if (clima === 30 || clima === 0 || ((clima === 4 || clima === 5) && sorte > 0.3)) continue;
      let temAgua = false;
      for (let y = j; y < j + REGIAO && !temAgua; y++)
        for (let x = i; x < i + REGIAO; x++)
          if (d.rios[y * NC.l + x] > 128 + AFINA_RIO || d.lagos[(y >> 1) * NR.l + (x >> 1)]) {
            temAgua = true;
            break;
          }
      if (temAgua) continue;
      const ex = Math.cos((cj / NC.a - 0.5) * Math.PI);
      for (let y = -8; y <= 8; y++)
        for (let x = -8; x <= 8; x++) {
          const k = (cj + y) * NC.l + ci + x;
          const v = 128 + AFINA_RIO + (RAIO_NASCENTE - Math.hypot(x * ex, y) * metros) / PASSO_BEIRA;
          d.rios[k] = Math.max(d.rios[k], Math.max(0, v));
        }
    }
}

/**
 * Mapa guardado em ladrilhos de 64 x 64, em que os lisos (mar aberto, terra longe da água) são um
 * só. Ocupa bem menos memória, e a simulação precisa da própria cópia.
 */
export interface Ladrilhos<T extends Uint8Array | Uint16Array = Uint8Array | Uint16Array> {
  colunas: number;
  inicio: Uint32Array;
  dados: T;
}

function ladrilhar<T extends Uint8Array | Uint16Array>(g: T, larg: number): Ladrilhos<T> {
  const colunas = larg / 64;
  const linhas = g.length / larg / 64;
  const inicio = new Uint32Array(colunas * linhas);
  const lisos = new Map<number, number>();
  const usados: number[] = [];
  for (let j = 0; j < linhas; j++)
    for (let i = 0; i < colunas; i++) {
      const canto = j * 64 * larg + i * 64;
      const v = g[canto];
      let liso = true;
      for (let b = 0; b < 64 && liso; b++)
        for (let a = 0; a < 64; a++)
          if (g[canto + b * larg + a] !== v) {
            liso = false;
            break;
          }
      const pronto = liso ? lisos.get(v) : undefined;
      if (pronto !== undefined) inicio[j * colunas + i] = pronto;
      else {
        const p = usados.length * 4096;
        if (liso) lisos.set(v, p);
        inicio[j * colunas + i] = p;
        usados.push(canto);
      }
    }
  const dados = new (g.constructor as new (n: number) => T)(usados.length * 4096);
  usados.forEach((canto, k) => {
    for (let b = 0; b < 64; b++)
      dados.set(g.subarray(canto + b * larg, canto + b * larg + 64) as never, k * 4096 + b * 64);
  });
  return { colunas, inicio, dados };
}

/** O planeta como a tela e a simulação consultam (pode ser mandado para outra thread). */
export interface TerraCompacta {
  costa: Ladrilhos<Uint8Array>;
  rios: Ladrilhos<Uint8Array>;
  relevo: Ladrilhos<Uint16Array>;
  lagos: Ladrilhos<Uint16Array>;
  clima: Ladrilhos<Uint8Array>;
}

export function compactar(d: DadosTerra): TerraCompacta {
  return {
    costa: ladrilhar(d.costa, NC.l),
    rios: ladrilhar(d.rios, NC.l),
    relevo: ladrilhar(d.relevo, NR.l),
    lagos: ladrilhar(d.lagos, NR.l),
    clima: ladrilhar(d.clima, NR.l),
  };
}

const ler = (g: Ladrilhos, i: number, j: number) =>
  g.dados[g.inicio[(j >> 6) * g.colunas + (i >> 6)] + ((j & 63) << 6) + (i & 63)];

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

/** "5°N 36°L". */
export function coordenadas(x: number, z: number): string {
  const { lat, lon } = paraGlobo(x, z);
  return `${Math.abs(Math.round(lat))}°${lat < 0 ? 'S' : 'N'} ${Math.abs(Math.round(lon))}°${lon < 0 ? 'O' : 'L'}`;
}

const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Consultas ao planeta em qualquer ponto do mapa. */
export class Terra {
  private readonly ruido = new RuidoSimplex(new Rng('terra'));
  /** O que o povo cortou e aterrou. */
  readonly aterros = new Aterros(
    LARGURA,
    (z) => 1 / Math.max(0.05, Math.cos((z * 2 * Math.PI) / LARGURA)),
    (x, z) => this.natural(x, z),
    (x, z) => (this.temLago(x, z) && this.costa(x, z) <= 6 ? this.natural(x, z) : -Infinity),
  );

  constructor(readonly d: TerraCompacta) {}

  private bilinear(g: Ladrilhos, x: number, z: number): number {
    const u = ((x + LARGURA / 2) / LARGURA) * NC.l - 0.5;
    const v = Math.min(NC.a - 1.001, Math.max(0, ((z + ALTURA / 2) / ALTURA) * NC.a - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const i0 = i & (NC.l - 1);
    const i1 = (i + 1) & (NC.l - 1);
    return (
      ((ler(g, i0, j) * (1 - fx) + ler(g, i1, j) * fx) * (1 - fz) +
        (ler(g, i0, j + 1) * (1 - fx) + ler(g, i1, j + 1) * fx) * fz -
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

  private ponto(g: Ladrilhos, x: number, z: number): number {
    const i = Math.floor(((x + LARGURA / 2) / LARGURA) * NR.l) & (NR.l - 1);
    const j = Math.min(NR.a - 1, Math.max(0, Math.floor(((z + ALTURA / 2) / ALTURA) * NR.a)));
    return ler(g, i, j);
  }

  clima(x: number, z: number): number {
    return this.ponto(this.d.clima, x, z);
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
    const s =
      az * (ler(r, i0, j - 1) * ax + ler(r, i1, j - 1) * bx + ler(r, i2, j - 1) * cx) +
      bz * (ler(r, i0, j) * ax + ler(r, i1, j) * bx + ler(r, i2, j) * cx) +
      cz * (ler(r, i0, j + 1) * ax + ler(r, i1, j + 1) * bx + ler(r, i2, j + 1) * cx);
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

  /** Tem lago (de água doce) neste ponto ou encostado nele? */
  temLago(x: number, z: number): boolean {
    return this.ponto(this.d.lagos, x, z) > 0;
  }

  /** Altura do chão no jogo, em metros. Na água, a altura da superfície (0 no mar). */
  altura(x: number, z: number): number {
    return this.medir(x, z, !this.aterros.vazio);
  }

  /** O chão como era antes de alguém mexer nele. */
  natural(x: number, z: number): number {
    return this.medir(x, z, false);
  }

  /** O chão das cidades e das obras, sem os cortes das estradas. */
  semEstradas(x: number, z: number): number {
    return this.medir(x, z, !this.aterros.vazio, false);
  }

  private medir(x: number, z: number, comAterro: boolean, comFaixas = true): number {
    x -= Math.round(x / LARGURA) * LARGURA;
    const beira = this.costa(x, z);
    const nivel = subir(this.ponto(this.d.lagos, x, z) * 5);
    if (beira <= 0) return nivel;
    const real = Math.max(0, this.altitude(x, z));
    let h = 0.5 + subir(real);
    // Morrinhos que os dados não alcançam: maiores na serra, quase nada na planície e nos rios.
    const seco = suave(3, 18, -this.rio(x, z));
    // Na emenda do mapa os morrinhos somem, para os dois lados se encontrarem.
    const forca = (0.5 + Math.min(5, real * 0.0022)) * suave(0, 200, LARGURA / 2 - Math.abs(x));
    h += (this.morro(x, z, 95) * 0.65 + this.morro(x, z, 34) * 0.35 + 0.25) * forca * (0.15 + 0.85 * seco);
    // Só a margem fica acima do lago; mais longe, o chão pode descer.
    const margem = nivel > 0 ? nivel - Math.max(0, beira - 24) * 0.2 : 0.4;
    h = nivel + (Math.max(margem, h) - nivel) * suave(0, 24, beira);
    if (!comAterro) return h;
    return this.aterros.aplicar(
      x,
      z,
      h,
      () => Math.min(beira, -this.rio(x, z)),
      nivel > 0 && beira > 30 ? 0.6 : nivel + 0.6,
      comFaixas,
    );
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
