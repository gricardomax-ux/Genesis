import type { Rng } from '../../shared/rng';
import type { TipoClima } from '../../shared/poderes';
import { SEGUNDOS_POR_DIA } from '../../shared/calendario';
import { ALTURA, LARGURA } from '../../terra/dados';
import { dist, dist2, leste } from './geo';
import { calorDoClima, estacaoNoLugar } from './terra-lugar';

/**
 * O tempo que faz na Terra. Cada chuva, tempestade ou seca cobre só uma região e dura o seu tempo:
 * as chuvas nascem onde e quando o clima do lugar pede, e o vento as leva.
 */
export interface Frente {
  tipo: TipoClima;
  /** Onde nasceu; o vento leva para leste (ou oeste, se negativo), em metros por segundo. */
  x: number;
  z: number;
  vento: number;
  raio: number;
  de: number;
  ate: number;
  divina: boolean;
  proximoRaio: number;
  /** Quando o povo repara na seca (0 = nada pendente). */
  notarEm: number;
  /** Seca que algum povo sentiu: avisa quando acabar. */
  sentida?: boolean;
}

const DIA = SEGUNDOS_POR_DIA;
/** Quantas vezes por dia a natureza tenta formar chuva e seca em algum ponto do planeta. */
const TENTATIVAS = 72;
/** Raio da região que Deus muda (m). */
export const REGIAO = 2500;
/** O mapa do tempo é refeito a cada tantos segundos, em quadrados deste lado (m). */
const VALE = 12;
const LADO = 300;
const COLUNAS = Math.ceil(LARGURA / LADO);

/** Chance de chover por tentativa: [na estação das águas, fora dela], pelo clima do lugar. */
function chanceDeChuva(clima: number, e: string): number {
  if (clima === 0) return 0.35; // mar
  if (clima === 1) return 0.85;
  if (clima === 2) return e === 'Verão' || e === 'Primavera' ? 0.9 : 0.5;
  if (clima === 3) return e === 'Verão' ? 0.75 : e === 'Primavera' ? 0.4 : 0.12;
  if (clima === 4 || clima === 5) return 0.03;
  if (clima === 6 || clima === 7) return e === 'Verão' || e === 'Primavera' ? 0.25 : 0.1;
  // Mediterrâneo: chove no inverno, e o verão é seco.
  if (clima <= 10) return e === 'Inverno' ? 0.55 : e === 'Verão' ? 0.06 : 0.3;
  if (clima <= 13) return e === 'Verão' ? 0.7 : 0.2;
  if (clima <= 16) return 0.5;
  return clima >= 29 ? 0.25 : 0.38;
}

/** Chance de começar uma seca por tentativa (elas duram muito mais que uma chuva). */
function chanceDeSeca(clima: number, e: string): number {
  const secas = e === 'Outono' || e === 'Inverno' || (clima >= 8 && clima <= 10 && e === 'Verão');
  if (clima === 3) return secas ? 0.02 : 0.006;
  if (clima === 6 || clima === 7) return 0.022;
  if (clima >= 8 && clima <= 13) return secas ? 0.02 : 0.004;
  return clima >= 14 && clima <= 28 ? 0.005 : 0;
}

/** Cai neve em vez de água? */
export function neva(clima: number, estacao: string): boolean {
  if (clima === 30) return true;
  if (clima === 29) return estacao !== 'Verão';
  return calorDoClima(clima) <= -5 && estacao === 'Inverno';
}

export class ClimaTerra {
  frentes: Frente[] = [];
  private mapa = new Map<number, TipoClima>();
  private vez = -1;

  constructor(
    private readonly climaDe: (x: number, z: number) => number,
    tempo: number,
    estacao: string,
    rng: Rng,
  ) {
    // O mundo já começa com o tempo andando.
    for (let d = -6; d <= 0; d++) this.diario(tempo + d * DIA, estacao, rng);
    this.limpar(tempo);
  }

  /** Uma vez por dia: as chuvas e secas que a natureza manda até amanhã. */
  diario(tempo: number, estacao: string, rng: Rng): void {
    this.limpar(tempo);
    for (let k = 0; k < TENTATIVAS; k++) {
      // Espalhado por igual na esfera.
      const x = (rng.real() - 0.5) * LARGURA;
      const z = (Math.asin(rng.real() * 2 - 1) / Math.PI) * ALTURA;
      const c = this.climaDe(x, z);
      const e = estacaoNoLugar(estacao, c, z);
      const r = rng.real();
      const chuva = chanceDeChuva(c, e);
      const de = tempo + rng.real() * DIA;
      if (r < chuva) {
        const forte = rng.chance(e === 'Verão' ? 0.22 : 0.12);
        const dura = rng.entre(0.3, 0.8) * DIA;
        // Perto do equador o vento sopra para oeste; nas latitudes médias, para leste.
        const lat = Math.abs(z / ALTURA) * 180;
        const vento = (lat < 28 || lat > 62 ? -1 : 1) * rng.entre(0.6, 1.8);
        this.nascer(forte ? 'tempestade' : 'chuva', x, z, vento, rng.entre(1000, 2900), de, dura, false);
      } else if (r < chuva + chanceDeSeca(c, e))
        this.nascer('seca', x, z, 0, rng.entre(1500, 3200), de, rng.entre(4, 7) * DIA, false);
    }
  }

  private nascer(
    tipo: TipoClima,
    x: number,
    z: number,
    vento: number,
    raio: number,
    de: number,
    dura: number,
    divina: boolean,
  ): void {
    const notarEm = tipo === 'seca' ? de + DIA * 0.8 : 0;
    this.frentes.push({ tipo, x, z, vento, raio, de, ate: de + dura, divina, proximoRaio: de + 5, notarEm });
    this.vez = -1;
  }

  /** Deus muda o tempo numa região. Devolve se havia seca ali. */
  mandar(tipo: TipoClima, x: number, z: number, tempo: number, rng: Rng): boolean {
    const seca = this.em(x, z, tempo) === 'seca';
    this.frentes = this.frentes.filter(
      (f) =>
        // A vontade nova apaga a antiga, e a chuva acaba com a seca de lá.
        !(
          f.de <= tempo &&
          (f.divina || f.tipo === 'seca') &&
          dist(this.centro(f, tempo), f.z, x, z) < Math.max(f.raio, REGIAO)
        ),
    );
    const dura = { limpo: 1.5, chuva: 0.6, tempestade: 0.4, seca: rng.entre(5, 8) }[tipo];
    this.nascer(tipo, x, z, 0, REGIAO, tempo, dura * DIA, true);
    return seca;
  }

  /** Tira o que já passou. */
  limpar(tempo: number): void {
    this.frentes = this.frentes.filter((f) => f.ate > tempo);
  }

  /** Onde está agora o meio da frente, de leste a oeste. */
  centro(f: Frente, tempo: number): number {
    return f.x + f.vento * (tempo - f.de) * leste(f.z);
  }

  dentro(f: Frente, x: number, z: number, tempo: number): boolean {
    return (
      f.de <= tempo &&
      f.ate > tempo &&
      Math.abs(f.z - z) < f.raio &&
      dist2(this.centro(f, tempo), f.z, x, z) < f.raio * f.raio
    );
  }

  /** O tempo que faz num ponto. */
  em(x: number, z: number, tempo: number): TipoClima {
    const vez = Math.floor(tempo / VALE);
    if (vez !== this.vez) {
      this.vez = vez;
      this.mapa.clear();
    }
    const i = ((Math.floor(x / LADO) % COLUNAS) + COLUNAS) % COLUNAS;
    const j = Math.floor(z / LADO);
    const k = (j + 500) * COLUNAS + i;
    let t = this.mapa.get(k);
    if (t === undefined) {
      t = this.medir((Math.floor(x / LADO) + 0.5) * LADO, (j + 0.5) * LADO, vez * VALE);
      this.mapa.set(k, t);
    }
    return t;
  }

  private medir(x: number, z: number, tempo: number): TipoClima {
    let melhor: TipoClima = 'limpo';
    let maior = 0;
    for (const f of this.frentes) {
      const peso = f.divina ? 4 : f.tipo === 'tempestade' ? 3 : f.tipo === 'chuva' ? 2 : 1;
      if (peso <= maior || !this.dentro(f, x, z, tempo + VALE)) continue;
      melhor = f.tipo;
      maior = peso;
    }
    return melhor;
  }

  /** Nuvens de chuva para a tela: [x, z, raio, força de 0 a 1, tempestade?]. */
  nuvens(tempo: number): Float32Array {
    const s: number[] = [];
    for (const f of this.frentes) {
      if (f.de > tempo || f.ate <= tempo || (f.tipo !== 'chuva' && f.tipo !== 'tempestade')) continue;
      const forca = Math.min(1, (tempo - f.de) / 25, (f.ate - tempo) / 40);
      s.push(this.centro(f, tempo), f.z, f.raio, forca, f.tipo === 'tempestade' ? 1 : 0);
    }
    return Float32Array.from(s);
  }
}
