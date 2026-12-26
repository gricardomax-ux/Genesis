/** Como cada lugar da cidade aparece: o desenho, o que gira nele, por onde sai a fumaça e onde há fogo. */
import type * as THREE from 'three';
import { geoArmazem, geoBanca, geoCaixotes, geoCasinha, geoCoreto, LANTERNA } from './urbano-geo';
import { TipoConstrucao as Tc } from '../shared/construcoes-tipos';
import {
  EIXO_MOINHO,
  geoCasaDeCura,
  geoEscola,
  geoFerraria,
  geoFonte,
  geoMercado,
  geoMoinho,
  geoPas,
  geoSobrado,
  geoSobradoLonge,
  geoTemplo,
  geoVeleiro,
} from './cidade-geo';

import { CHAMINE_CARGUEIRO, geoCargueiro, geoPorto, geoPortoModerno, geoTrapiche } from './porto-geo';
import {
  CUPULA,
  geoCanhao,
  geoCaravela,
  geoCupula,
  geoEstacao,
  geoFabrica,
  geoHospital,
  geoMina,
  geoObservatorio,
  geoPapelaria,
  geoPonteiro,
  geoSiderurgica,
  geoTipografia,
  geoTorreDoRelogio,
  geoUniversidade,
  geoVagonete,
  geoVidraria,
  MOSTRADOR,
} from './industria-geo';

import {
  BALANCIM,
  FILEIRAS,
  FOGUETE,
  FORNO_DO_CIMENTO,
  geoAeroporto,
  geoAntena,
  geoBalancim,
  geoCentroDeComputacao,
  geoCimenteira,
  geoFoguete,
  geoFornoQueGira,
  geoJato,
  LAMPADA,
  geoLoja,
  geoParqueSolar,
  geoPlacas,
  geoPlataforma,
  geoPoste,
  geoPosteLonge,
  geoPosto,
  geoPredio,
  geoPredioLonge,
  geoRefinaria,
  geoTorreDePetroleo,
  geoUsina,
  geoUsinaNuclear,
  TOCHA,
} from './moderna-geo';

/** Segundos entre um lançamento e outro, e quanto o foguete leva para sumir no céu. */
const ENTRE_LANCAMENTOS = 420;
export const VOO_DO_FOGUETE = 34;
/** Metros acima da plataforma. Depois de subir, um novo é montado e aparece no lugar. */
export function subidaDoFoguete(t: number, n: number): number {
  const u = (t + n * 60) % ENTRE_LANCAMENTOS;
  if (u > ENTRE_LANCAMENTOS - 240 || u < 0.01) return 0;
  return u < VOO_DO_FOGUETE ? 0.9 * u * u + 0.012 * u ** 3 : -1;
}

/** A hora do mundo (0 a 1 = um dia), para os relógios das torres. */
export const HORA = { dia: 0 };

type P3 = [number, number, number];
export interface Desenho {
  geo: () => THREE.BufferGeometry;
  /** Desenho mais simples para quem está longe; sem ele, sai do próprio desenho. */
  longe?: () => THREE.BufferGeometry;
  /** Partes que se mexem: giram em volta de um ponto da construção. */
  mexe?: {
    geo: () => THREE.BufferGeometry;
    em: P3;
    eixo: 'x' | 'y' | 'z';
    /** Ângulo no instante t (s); `n` é outro para cada construção. */
    giro: (t: number, n: number) => number;
    /** Dá a volta na construção (para as quatro faces de uma torre). */
    vira?: number;
    /** Vai e vem para a frente, tantos metros. */
    desliza?: (t: number, n: number) => number;
    /** Sobe tantos metros; negativo, some (o foguete). */
    sobe?: (t: number, n: number) => number;
    /** Deixa fogo e fumaça atrás enquanto sobe. */
    rastro?: boolean;
    /** Só se mexe com gente trabalhando. */
    soEmUso?: boolean;
  }[];
  /** Boca da chaminé. `sempre`: solta fumaça mesmo sem ninguém dentro. */
  fumaca?: { em: P3; sempre?: boolean }[];
  /** Fogo à vista quando há gente trabalhando: lugar e tamanho. */
  fogo?: [...P3, number];
}

export const DESENHOS: Partial<Record<Tc, Desenho>> = {
  [Tc.Ferraria]: {
    geo: () => geoFerraria(),
    fumaca: [{ em: [-0.7, 4, -1.3] }],
    fogo: [-0.7, 0.8, -0.9, 0.42],
  },
  [Tc.Escola]: { geo: () => geoEscola() },
  [Tc.Templo]: { geo: geoTemplo },
  [Tc.Moinho]: {
    geo: geoMoinho,
    // O vento varia: ora mais forte, ora mais fraco.
    mexe: [
      {
        geo: geoPas,
        em: EIXO_MOINHO,
        eixo: 'z',
        giro: (t, n) => t * 0.75 + Math.sin(t * 0.13 + n) * 1.6 + n,
      },
    ],
  },
  [Tc.Mercado]: { geo: geoMercado },
  [Tc.Veleiro]: { geo: geoVeleiro },
  [Tc.Sobrado]: {
    geo: () => geoSobrado(),
    longe: () => geoSobradoLonge(),
    fumaca: [{ em: [1.9, 8.1, -1], sempre: true }],
  },
  [Tc.Fonte]: { geo: geoFonte },
  [Tc.CasaDeCura]: { geo: () => geoCasaDeCura() },
  [Tc.Vidraria]: { geo: geoVidraria, fumaca: [{ em: [-1.2, 5.3, -0.5] }], fogo: [-1.1, 1, 0.75, 0.3] },
  [Tc.Papelaria]: { geo: geoPapelaria },
  [Tc.Tipografia]: { geo: geoTipografia },
  [Tc.Universidade]: { geo: geoUniversidade },
  [Tc.Observatorio]: {
    geo: geoObservatorio,
    // A luneta acompanha o céu bem devagar.
    mexe: [{ geo: geoCupula, em: CUPULA, eixo: 'y', giro: (t, n) => t * 0.012 + n }],
  },
  [Tc.TorreDoRelogio]: {
    geo: geoTorreDoRelogio,
    mexe: [0, 1, 2, 3].flatMap((k) => [
      {
        geo: geoPonteiro(0.55, 0.09),
        em: MOSTRADOR,
        eixo: 'z' as const,
        vira: (k * Math.PI) / 2,
        giro: () => -HORA.dia * 2 * Math.PI * 2,
      },
      {
        geo: geoPonteiro(0.85, 0.055),
        em: MOSTRADOR,
        eixo: 'z' as const,
        vira: (k * Math.PI) / 2,
        giro: () => -HORA.dia * 24 * Math.PI * 2,
      },
    ]),
  },
  [Tc.Mina]: {
    geo: geoMina,
    mexe: [
      {
        geo: geoVagonete,
        em: [0, 0.02, 2.6],
        eixo: 'y',
        giro: () => 0,
        // Entra vazio, demora lá dentro e volta.
        desliza: (t, n) => Math.max(-1, Math.min(1, Math.sin(t * 0.16 + n) * 1.8)) * 1.9,
        soEmUso: true,
      },
    ],
  },
  [Tc.Siderurgica]: {
    geo: geoSiderurgica,
    fumaca: [
      { em: [1.8, 11.4, -3.2], sempre: true },
      { em: [-3.8, 9.4, -0.6], sempre: true },
    ],
    fogo: [-3.8, 0.7, 2, 0.5],
  },
  [Tc.Fabrica]: { geo: geoFabrica, fumaca: [{ em: [-2, 13.6, -5.4], sempre: true }] },
  [Tc.Estacao]: { geo: geoEstacao },
  [Tc.Hospital]: { geo: geoHospital },
  [Tc.Canhao]: { geo: geoCanhao },
  [Tc.Caravela]: { geo: geoCaravela },
  [Tc.Trapiche]: { geo: geoTrapiche },
  [Tc.Porto]: { geo: geoPorto },
  [Tc.Cargueiro]: { geo: geoCargueiro, fumaca: [{ em: CHAMINE_CARGUEIRO, sempre: true }] },
  [Tc.Usina]: {
    geo: geoUsina,
    fumaca: [
      { em: [5.2, 15, -2.4], sempre: true },
      { em: [5.2, 15, 2.4], sempre: true },
    ],
  },
  [Tc.Poste]: { geo: geoPoste, longe: geoPosteLonge, fogo: [...LAMPADA, 0] },
  [Tc.TorreDePetroleo]: {
    geo: geoTorreDePetroleo,
    mexe: [{ geo: geoBalancim, em: BALANCIM, eixo: 'z', giro: (t, n) => Math.sin(t * 1.1 + n) * 0.24 }],
  },
  [Tc.Posto]: { geo: geoPosto },
  [Tc.Predio]: { geo: () => geoPredio(), longe: () => geoPredioLonge() },
  [Tc.Antena]: { geo: geoAntena },
  [Tc.Aeroporto]: { geo: geoAeroporto },
  [Tc.UsinaNuclear]: {
    geo: geoUsinaNuclear,
    fumaca: [
      { em: [-5, 15.5, -2.4], sempre: true },
      { em: [4.4, 15.5, -3.6], sempre: true },
    ],
  },
  [Tc.CentroDeComputacao]: { geo: geoCentroDeComputacao },
  [Tc.Plataforma]: {
    geo: geoPlataforma,
    mexe: [
      { geo: geoFoguete, em: FOGUETE, eixo: 'y', giro: () => 0, sobe: subidaDoFoguete, rastro: true },
      {
        geo: geoJato,
        em: FOGUETE,
        eixo: 'y',
        giro: (t) => t * 9,
        sobe: (t, n) => subidaDoFoguete(t, n) || -1,
      },
    ],
  },
  [Tc.ParqueSolar]: {
    geo: geoParqueSolar,
    mexe: FILEIRAS.map((em) => ({
      geo: geoPlacas,
      em,
      eixo: 'x' as const,
      // De pé para o Sol: deitadas ao meio-dia, inclinadas de manhã e à tarde.
      giro: () => Math.max(-0.75, Math.min(0.75, (HORA.dia - 0.5) * 3.4)),
    })),
  },
  [Tc.Loja]: { geo: geoLoja },
  [Tc.Cimenteira]: {
    geo: geoCimenteira,
    fumaca: [{ em: [4.8, 12.9, -2.4], sempre: true }],
    mexe: [{ geo: geoFornoQueGira, em: FORNO_DO_CIMENTO, eixo: 'x', giro: (t) => t * 0.5 }],
  },
  [Tc.Refinaria]: { geo: geoRefinaria, fogo: [...TOCHA, 0.6] },
};

/** Desenhos que só existem na cidade: o número vai depois do último TipoConstrucao. */
export const Urbano = {
  Coreto: 70,
  Casinha: 71,
  Armazem: 74,
  Caixotes: 75,
  Banca: 76,
  Sobrado: 77,
  Predio: 79,
  Escola: 81,
  CasaDeCura: 82,
  Ferraria: 83,
  /** O porto de quem já tem luz elétrica. */
  Porto: 84,
} as const;
/** Quantas aparências diferentes há de cada um. */
const VARIEDADE: Partial<Record<number, [primeira: number, n: number]>> = {
  [Tc.Sobrado]: [Urbano.Sobrado, 2],
  [Tc.Predio]: [Urbano.Predio, 2],
};
const NA_CIDADE: Partial<Record<number, number>> = {
  [Tc.Fogueira]: Urbano.Coreto,
  [Tc.Celeiro]: Urbano.Armazem,
  [Tc.Deposito]: Urbano.Armazem,
  [Tc.Pilha]: Urbano.Caixotes,
  [Tc.Escola]: Urbano.Escola,
  [Tc.CasaDeCura]: Urbano.CasaDeCura,
  [Tc.Ferraria]: Urbano.Ferraria,
};

/** Que desenho mostra esta construção; `n`: número fixo dela, de 0 a 1. */
export function aparencia(tipo: number, urbana: boolean, n: number): number {
  if (urbana && tipo === Tc.Casa) return Urbano.Casinha + Math.floor(n * 3);
  const v = VARIEDADE[tipo];
  if (v) {
    const k = Math.floor(n * (v[1] + 1));
    return k ? v[0] + k - 1 : tipo;
  }
  return (urbana && NA_CIDADE[tipo]) || tipo;
}

const chamine = { em: [1.7, 5.2, -1] as P3, sempre: true };
Object.assign(DESENHOS, {
  [Urbano.Coreto]: { geo: geoCoreto, fogo: [...LANTERNA, 0] },
  [Urbano.Casinha]: { geo: geoCasinha(0), fumaca: [chamine] },
  [Urbano.Casinha + 1]: { geo: geoCasinha(1), fumaca: [chamine] },
  [Urbano.Casinha + 2]: { geo: geoCasinha(2), fumaca: [chamine] },
  [Urbano.Armazem]: { geo: geoArmazem },
  [Urbano.Escola]: { geo: () => geoEscola(true) },
  [Urbano.CasaDeCura]: { geo: () => geoCasaDeCura(true) },
  [Urbano.Ferraria]: { ...DESENHOS[Tc.Ferraria], geo: () => geoFerraria(true) },
  [Urbano.Porto]: { geo: geoPortoModerno },
  [Urbano.Caixotes]: { geo: geoCaixotes },
  [Urbano.Banca]: { geo: geoBanca },
  [Urbano.Sobrado]: {
    geo: () => geoSobrado(1),
    longe: () => geoSobradoLonge(1),
    fumaca: [{ em: [1.9, 8.1, -1], sempre: true }],
  },
  [Urbano.Sobrado + 1]: {
    geo: () => geoSobrado(2),
    longe: () => geoSobradoLonge(2),
    fumaca: [{ em: [1.9, 8.1, -1], sempre: true }],
  },
  [Urbano.Predio]: { geo: () => geoPredio(1), longe: () => geoPredioLonge(1) },
  [Urbano.Predio + 1]: { geo: () => geoPredio(2), longe: () => geoPredioLonge(2) },
} satisfies Record<number, Desenho>);
