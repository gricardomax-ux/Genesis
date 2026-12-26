/** Como cada lugar da cidade aparece: o desenho, o que gira nele, por onde sai a fumaça e onde há fogo. */
import type * as THREE from 'three';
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
  geoTemplo,
  geoVeleiro,
} from './cidade-geo';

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

/** A hora do mundo (0 a 1 = um dia), para os relógios das torres. */
export const HORA = { dia: 0 };

type P3 = [number, number, number];
export interface Desenho {
  geo: () => THREE.BufferGeometry;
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
    geo: geoFerraria,
    fumaca: [{ em: [-0.7, 4, -1.3] }],
    fogo: [-0.7, 0.8, -0.9, 0.42],
  },
  [Tc.Escola]: { geo: geoEscola },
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
  [Tc.Sobrado]: { geo: geoSobrado, fumaca: [{ em: [1.9, 8.1, -1], sempre: true }] },
  [Tc.Fonte]: { geo: geoFonte },
  [Tc.CasaDeCura]: { geo: geoCasaDeCura },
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
};
