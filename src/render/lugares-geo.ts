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
};
