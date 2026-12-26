/** Peças de alvenaria: paredes com portas e janelas, telhados, colunas, chaminés. */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { juntar, tubo } from './formas';
import { Tx } from './materiais';
import { naFase, type P3 } from './pecas';

type Geo = THREE.BufferGeometry;
/** Em que parte da obra a peça sobe: de uma etapa até outra, de baixo para cima. */
export type Quando = [de: number, ate: number];

/** Fase que cresce com a altura, para a parede subir aos poucos. */
const subindo =
  (y0: number, y1: number, [a, b]: Quando) =>
  (_x: number, y: number) =>
    a + ((y - y0) / Math.max(0.01, y1 - y0)) * (b - a) * 0.98;

/** Bloco com a base em y0, centrado em (x, z). */
export function caixa(
  [x, y0, z]: P3,
  [larg, alto, fundo]: P3,
  cor: string,
  tx: Tx,
  q: Quando,
  giro = 0,
): Geo {
  const g = new THREE.BoxGeometry(larg, alto, fundo, 1, Math.max(1, Math.min(8, Math.round(alto / 0.55))), 1);
  if (giro) g.rotateY(giro);
  g.translate(x, y0 + alto / 2, z);
  return naFase(pintar(g, cor, tx), subindo(y0, y0 + alto, q));
}

/** Um vão na parede: do começo dela, onde abre e fecha, e de que altura a que altura. */
export interface Vao {
  em: number;
  largo: number;
  de: number;
  ate: number;
  /** O que fica no vão. */
  com?: 'porta' | 'vidro' | 'folha' | 'nada';
}

export interface Parede {
  alto: number;
  grosso: number;
  cor: string;
  tx: Tx;
  quando: Quando;
  /** Cor das molduras e das portas. */
  madeira?: string;
}

/** Parede reta de a até b (x, z), a partir da altura y0, com vãos. */
export function parede(
  a: [number, number],
  b: [number, number],
  y0: number,
  p: Parede,
  vaos: Vao[] = [],
): Geo {
  const l: Geo[] = [];
  const longo = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const { alto, grosso, cor, tx, quando } = p;
  const madeira = p.madeira ?? '#6d4c33';
  const bloco = (x0: number, x1: number, h0: number, h1: number) => {
    if (x1 - x0 < 0.02 || h1 - h0 < 0.02) return;
    const g = new THREE.BoxGeometry(
      x1 - x0,
      h1 - h0,
      grosso,
      1,
      Math.max(1, Math.round((h1 - h0) / 0.55)),
      1,
    );
    g.translate((x0 + x1) / 2, (h0 + h1) / 2, 0);
    l.push(naFase(pintar(g, cor, tx), subindo(0, alto, quando)));
  };
  let x = 0;
  const fim = quando[1] - 0.02;
  for (const v of [...vaos].sort((m, n) => m.em - n.em)) {
    const [v0, v1] = [v.em - v.largo / 2, v.em + v.largo / 2];
    bloco(x, v0, 0, alto);
    bloco(v0, v1, 0, v.de);
    bloco(v0, v1, v.ate, alto);
    x = v1;
    if (v.com === 'nada') continue;
    const peca = (
      larg: number,
      h: number,
      f: number,
      px: number,
      py: number,
      pz: number,
      c: string,
      t: Tx,
    ) => {
      const g = new THREE.BoxGeometry(larg, h, f).translate(px, py, pz);
      l.push(naFase(pintar(g, c, t), fim));
    };
    const [meio, h] = [(v0 + v1) / 2, v.ate - v.de];
    // Moldura: verga, ombreiras e peitoril.
    peca(v.largo + 0.16, 0.09, grosso + 0.08, meio, v.ate + 0.02, 0, madeira, Tx.Madeira);
    for (const s of [-1, 1])
      peca(0.07, h, grosso + 0.05, meio + (s * v.largo) / 2, v.de + h / 2, 0, madeira, Tx.Madeira);
    if (v.com === 'porta') {
      peca(v.largo - 0.08, h - 0.03, 0.06, meio, v.de + h / 2, -grosso * 0.1, madeira, Tx.Madeira);
      continue;
    }
    peca(v.largo + 0.14, 0.06, grosso + 0.14, meio, v.de - 0.01, 0, madeira, Tx.Madeira);
    if (v.com === 'vidro') {
      const vidro = new THREE.BoxGeometry(v.largo - 0.06, h, 0.03).translate(meio, v.de + h / 2, 0);
      l.push(naFase(pintar(vidro, '#51626b', Tx.Vidraca), fim - sorteado(meio + a[0] * 3 + a[1] * 7 + y0)));
      peca(0.035, h, 0.06, meio, v.de + h / 2, 0, madeira, Tx.Madeira);
      if (h > 0.7) peca(v.largo, 0.035, 0.06, meio, v.de + h * 0.55, 0, madeira, Tx.Madeira);
    } else {
      // Duas folhas de madeira, abertas para fora.
      peca(v.largo * 0.92, h, 0.02, meio, v.de + h / 2, -grosso * 0.35, '#241a14', Tx.Liso);
      for (const s of [-1, 1])
        peca(
          v.largo * 0.48,
          h * 0.96,
          0.035,
          meio + s * v.largo * 0.76,
          v.de + h / 2,
          grosso / 2 + 0.03,
          madeira,
          Tx.Madeira,
        );
    }
  }
  bloco(x, longo, 0, alto);
  const g = juntar(l);
  // O lado de fora fica à direita de quem vai de a até b.
  g.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0]));
  g.translate(a[0], y0, a[1]);
  return g;
}

const sorteado = (n: number) => {
  const h = Math.sin(n * 78.2) * 4375.5;
  return (h - Math.floor(h)) * 0.02;
};

/** Quatro paredes em volta de (0, 0). Os vãos vão por lado: frente (+z), fundo, esquerda, direita. */
export function sala(
  [larg, fundo]: [number, number],
  y0: number,
  p: Parede,
  vaos: { frente?: Vao[]; fundo?: Vao[]; esq?: Vao[]; dir?: Vao[] } = {},
  [cx, cz]: [number, number] = [0, 0],
): Geo {
  const [x, z] = [larg / 2, fundo / 2];
  const g = p.grosso / 2;
  return juntar([
    parede([cx - x, cz + z - g], [cx + x, cz + z - g], y0, p, vaos.frente),
    parede([cx + x, cz - z + g], [cx - x, cz - z + g], y0, p, vaos.fundo),
    parede([cx - x + g, cz - z + p.grosso], [cx - x + g, cz + z - p.grosso], y0, p, vaos.esq),
    parede([cx + x - g, cz + z - p.grosso], [cx + x - g, cz - z + p.grosso], y0, p, vaos.dir),
  ]);
}

/** Vãos iguais espalhados por uma parede. */
export const fileira = (longo: number, n: number, v: Omit<Vao, 'em'>): Vao[] =>
  Array.from({ length: n }, (_, k) => ({ ...v, em: ((k + 0.5) / n) * longo }));

export interface Telhado {
  larg: number;
  fundo: number;
  /** Onde o telhado começa e quanto sobe. */
  y: number;
  alto: number;
  beiral: number;
  cor: string;
  tx: Tx;
  quando: Quando;
  /** Parede do triângulo dos lados (sem ela, fica aberto). */
  oitao?: [cor: string, tx: Tx];
}

/** Telhado de duas águas, com a cumeeira ao longo da largura. */
export function duasAguas(t: Telhado, [cx, cz]: [number, number] = [0, 0]): Geo {
  const l: Geo[] = [];
  const meio = t.fundo / 2;
  const cai = Math.atan2(t.alto, meio);
  const comp = Math.hypot(t.alto, meio) + t.beiral;
  const N = Math.max(3, Math.round(t.larg / 1.1));
  const w = (t.larg + t.beiral * 2) / N;
  for (const s of [-1, 1])
    for (let k = 0; k < N; k++) {
      const g = new THREE.BoxGeometry(w, 0.12, comp);
      g.translate(0, 0.06, comp / 2).rotateX(cai);
      if (s < 0) g.rotateY(Math.PI);
      g.translate(cx - (t.larg / 2 + t.beiral) + w * (k + 0.5), t.y + t.alto, cz);
      l.push(
        naFase(
          pintar(g, t.cor, t.tx),
          t.quando[0] + ((k + (s > 0 ? 0 : 0.5)) / N) * (t.quando[1] - t.quando[0]) * 0.95,
        ),
      );
    }
  if (t.oitao)
    for (const s of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      const [x, x2] = [cx + (s * t.larg) / 2, cx + s * (t.larg / 2 - 0.18)];
      const p = [
        [x, t.y, cz - meio],
        [x, t.y, cz + meio],
        [x, t.y + t.alto, cz],
        [x2, t.y, cz + meio],
        [x2, t.y, cz - meio],
        [x2, t.y + t.alto, cz],
      ];
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
      g.computeVertexNormals();
      l.push(naFase(pintar(g, t.oitao[0], t.oitao[1]), t.quando[0]));
    }
  return juntar(l);
}

/** Telhado de quatro águas, em ponta. */
export function quatroAguas(t: Telhado, [cx, cz]: [number, number] = [0, 0], topo = 0): Geo {
  const [x, z] = [t.larg / 2 + t.beiral, t.fundo / 2 + t.beiral];
  const g = new THREE.CylinderGeometry(topo * Math.SQRT2 + 0.001, Math.SQRT2, t.alto, 4, 4);
  g.rotateY(Math.PI / 4)
    .scale(x, 1, z)
    .translate(cx, t.y + t.alto / 2, cz);
  const s = g.toNonIndexed();
  s.deleteAttribute('uv');
  s.computeVertexNormals();
  return naFase(pintar(s, t.cor, t.tx), subindo(t.y, t.y + t.alto, t.quando));
}

/** Coluna redonda com base e capitel. */
export function coluna(
  [x, y0, z]: P3,
  alto: number,
  r: number,
  cor: string,
  tx: Tx,
  q: Quando,
  lados = 10,
): Geo {
  const g = tubo(
    [
      [x, y0, z, r * 1.35],
      [x, y0 + 0.14, z, r * 1.35],
      [x, y0 + 0.17, z, r],
      [x, y0 + alto * 0.5, z, r * 0.97],
      [x, y0 + alto - 0.24, z, r * 0.84],
      [x, y0 + alto - 0.12, z, r * 1.3],
      [x, y0 + alto, z, r * 1.35],
    ],
    lados,
  );
  return naFase(pintar(g, cor, tx), subindo(y0, y0 + alto, q));
}

/** Torre ou chaminé redonda, que afina para cima. */
export function torre(
  [x, y0, z]: P3,
  alto: number,
  r0: number,
  r1: number,
  cor: string,
  tx: Tx,
  q: Quando,
  lados = 14,
): Geo {
  const n = Math.max(2, Math.min(12, Math.round(alto / 0.8)));
  const g = tubo(
    Array.from({ length: n + 1 }, (_, k) => [x, y0 + (k / n) * alto, z, r0 + (r1 - r0) * (k / n)]),
    lados,
  );
  return naFase(pintar(g, cor, tx), subindo(y0, y0 + alto, q));
}

/** Viga reta de um ponto a outro. */
export function viga(a: P3, b: P3, r: number, cor: string, q: number, tx = Tx.Madeira, lados = 4): Geo {
  return naFase(
    pintar(
      tubo(
        [
          [...a, r],
          [...b, r],
        ],
        lados,
      ),
      cor,
      tx,
    ),
    q,
  );
}

/** Torre de treliça, de quatro pernas que se fecham no alto. */
export function trelica(
  [x, y0, z]: P3,
  alto: number,
  base: number,
  topo: number,
  r: number,
  cor: string,
  q: Quando,
  andares = 5,
  tx = Tx.Metal,
): Geo {
  const l: Geo[] = [];
  const canto = (k: number, h: number): P3 => {
    const m = base + (topo - base) * h;
    const [a, b] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ][k % 4];
    return [x + a * m, y0 + h * alto, z + b * m];
  };
  for (let n = 0; n < andares; n++) {
    const [h0, h1] = [n / andares, (n + 1) / andares];
    const f = q[0] + h0 * (q[1] - q[0]) * 0.95;
    for (let k = 0; k < 4; k++) {
      l.push(viga(canto(k, h0), canto(k, h1), r, cor, f, tx));
      l.push(viga(canto(k, h1), canto(k + 1, h1), r * 0.7, cor, f, tx, 3));
      l.push(viga(canto(k, h0), canto(k + 1, h1), r * 0.6, cor, f, tx, 3));
      l.push(viga(canto(k + 1, h0), canto(k, h1), r * 0.6, cor, f, tx, 3));
    }
  }
  return juntar(l);
}
