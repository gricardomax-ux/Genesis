import type { Rng } from '../../shared/rng';
import type { TipoClima } from '../../shared/poderes';
import { SEGUNDOS_POR_DIA } from '../../shared/calendario';

/** Chance por dia de chover e de cair uma tempestade, sem Deus fazer nada. */
const NATURAL: Record<string, [chuva: number, tempestade: number]> = {
  Primavera: [0.2, 0.02],
  Verão: [0.1, 0.035],
  Outono: [0.18, 0.02],
  Inverno: [0.14, 0.01],
};

/** Quantos dias dura cada tempo. */
const DURACAO: Record<TipoClima, [number, number]> = {
  limpo: [0, 0],
  chuva: [0.3, 0.7],
  tempestade: [0.25, 0.45],
  seca: [5, 8],
};

/** O tempo que faz no mundo. */
export class Clima {
  tipo: TipoClima = 'limpo';
  /** Quando acaba (tempo do mundo). */
  ate = 0;
  /** Foi Deus quem mandou? */
  divino = false;
  /** Próximo raio da tempestade. */
  proximoRaio = 0;
  /** Quando o povo repara na seca (0 = nada pendente). */
  notarEm = 0;

  mudar(tipo: TipoClima, tempo: number, divino: boolean, rng: Rng): void {
    this.tipo = tipo;
    this.divino = divino;
    const [a, b] = DURACAO[tipo];
    this.ate = tempo + rng.entre(a, b) * SEGUNDOS_POR_DIA;
    this.proximoRaio = tempo + rng.entre(4, 12);
    this.notarEm = tipo === 'seca' ? tempo + SEGUNDOS_POR_DIA * 0.8 : 0;
  }

  /** Uma vez por dia, com o céu limpo: a natureza pode mandar chuva. */
  diario(tempo: number, estacao: string, rng: Rng): void {
    if (this.tipo !== 'limpo') return;
    const [chuva, tempestade] = NATURAL[estacao] ?? [0, 0];
    const r = rng.real();
    if (r < tempestade) this.mudar('tempestade', tempo, false, rng);
    else if (r < tempestade + chuva) this.mudar('chuva', tempo, false, rng);
  }

  get chovendo(): boolean {
    return this.tipo === 'chuva' || this.tipo === 'tempestade';
  }
}

/** Quanto as plantas crescem com este tempo. */
export const crescimento = (t: TipoClima): number =>
  t === 'seca' ? 0.12 : t === 'chuva' || t === 'tempestade' ? 1.8 : 1;

/** Quanto esfria quem está ao relento. */
export const frioDoTempo = (t: TipoClima): number => (t === 'tempestade' ? 22 : t === 'chuva' ? 10 : 0);
