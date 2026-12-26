/**
 * As texturas de tudo o que existe no mundo, todas feitas por código e guardadas numa pilha só: uma
 * camada por material. Cada ponto da tela lê a pilha uma única vez e recebe claro-escuro, variação
 * de tom e relevo, então ter muitos materiais custa o mesmo que ter um.
 */
import * as THREE from 'three';
import { Rng } from '../shared/rng';

/** Camadas da pilha. O fio do material (veio, palha, pelo) corre sempre na vertical da imagem. */
export const enum Tx {
  Liso,
  Casca,
  CascaLisa,
  Madeira,
  Topo,
  Tranca,
  Palha,
  Folhas,
  Barro,
  Couro,
  Pelo,
  Pedra,
  Silex,
  Osso,
  Terra,
  Corda,
  Capim,
  Areia,
  Resina,
  Malaquita,
  Carvao,
  Metal,
  Pano,
  Tijolo,
  /** Blocos de pedra cortados em esquadro. */
  Cantaria,
  Telha,
  /** Vidro de janela: à noite, acende por dentro. */
  Vidraca,
  Concreto,
  /** Chapa de metal, com emendas e rebites. */
  Chapa,
  Asfalto,
}
export const N_TX = 30;
/** Metros que uma volta da imagem cobre em cada material. */
const TAMANHO = [
  2, 1.1, 1.3, 0.8, 0.5, 0.9, 1.1, 1.9, 1.4, 1.2, 0.7, 1.6, 0.7, 0.7, 1.5, 0.35, 2.2, 1.6, 0.4, 0.5, 0.35,
  0.5, 0.16, 0.92, 2.4, 1.2, 1, 3, 2, 2.5,
];

const N = 256;
type Campo = Float32Array;

/** Ruído suave sem emenda, com quantas células se queira em cada direção. */
function ruido(rng: Rng, cx: number, cy = cx): Campo {
  const g = new Float32Array(cx * cy);
  for (let k = 0; k < g.length; k++) g[k] = rng.real();
  const out = new Float32Array(N * N);
  // Os pesos de cada coluna são os mesmos em todas as linhas.
  const eixo = (c: number) => {
    const a = new Int32Array(N);
    const b = new Int32Array(N);
    const t = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const f = (k / N) * c;
      a[k] = Math.floor(f);
      b[k] = (a[k] + 1) % c;
      const u = f - a[k];
      t[k] = u * u * (3 - 2 * u);
    }
    return { a, b, t };
  };
  const ex = eixo(cx);
  const ey = eixo(cy);
  for (let y = 0; y < N; y++) {
    const l0 = ey.a[y] * cx;
    const l1 = ey.b[y] * cx;
    const ty = ey.t[y];
    for (let x = 0; x < N; x++) {
      const tx = ex.t[x];
      const p = g[l0 + ex.a[x]] * (1 - tx) + g[l0 + ex.b[x]] * tx;
      const q = g[l1 + ex.a[x]] * (1 - tx) + g[l1 + ex.b[x]] * tx;
      out[y * N + x] = p * (1 - ty) + q * ty;
    }
  }
  return out;
}

/** Soma de ruídos cada vez mais finos (0 a 1). */
function nuvem(rng: Rng, cx: number, cy: number, vezes: number): Campo {
  const out = new Float32Array(N * N);
  let peso = 1;
  let total = 0;
  for (let o = 0; o < vezes; o++) {
    const r = ruido(rng, Math.min(N, cx << o), Math.min(N, cy << o));
    for (let k = 0; k < out.length; k++) out[k] += r[k] * peso;
    total += peso;
    peso *= 0.55;
  }
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}

/** Células irregulares sem emenda: distância até a borda (0 na rachadura) e um sorteio por célula. */
function celulas(rng: Rng, cx: number, cy: number): { borda: Campo; qual: Campo } {
  const px = new Float32Array(cx * cy);
  const py = new Float32Array(cx * cy);
  const id = new Float32Array(cx * cy);
  for (let k = 0; k < px.length; k++) [px[k], py[k], id[k]] = [rng.real(), rng.real(), rng.real()];
  const borda = new Float32Array(N * N);
  const qual = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cx;
      const fy = (y / N) * cy;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      let d1 = 9;
      let d2 = 9;
      let q = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const c = ((iy + j + cy) % cy) * cx + ((ix + i + cx) % cx);
          const ex = ix + i + px[c] - fx;
          const ey = iy + j + py[c] - fy;
          const d = ex * ex + ey * ey;
          if (d < d1) [d2, d1, q] = [d1, d, id[c]];
          else if (d < d2) d2 = d;
        }
      borda[y * N + x] = Math.sqrt(d2) - Math.sqrt(d1);
      qual[y * N + x] = q;
    }
  return { borda, qual };
}

interface Risco {
  quantos: number;
  /** Comprimento e meia largura, em pontos da imagem. */
  longo: [number, number];
  largo: [number, number];
  /** O quanto se inclina em relação à vertical (rad), e a curva. */
  torto: number;
  curva: number;
  /** Folha: larga no meio e pontuda, em vez de um fio de largura igual. */
  folha?: boolean;
}

/** Fios, palhas, pelos ou folhas jogados uns por cima dos outros: relevo e um sorteio para cada um. */
function riscos(rng: Rng, r: Risco): { alto: Campo; qual: Campo } {
  const alto = new Float32Array(N * N);
  const qual = new Float32Array(N * N).fill(0.5);
  for (let n = 0; n < r.quantos; n++) {
    const andar = 0.25 + 0.75 * (n / r.quantos);
    const tom = rng.real();
    const longo = rng.entre(r.longo[0], r.longo[1]);
    const largo = rng.entre(r.largo[0], r.largo[1]);
    let a = rng.entre(-r.torto, r.torto);
    const da = (rng.entre(-1, 1) * r.curva) / longo;
    let x = rng.real() * N;
    let y = rng.real() * N;
    const passos = Math.ceil(longo * 1.4);
    for (let t = 0; t <= passos; t++) {
      const u = t / passos;
      const w = r.folha ? largo * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)) ** 0.8 : largo;
      const [nx, ny] = [Math.cos(a), -Math.sin(a)];
      const m = Math.ceil(w * 1.4);
      for (let q = -m; q <= m; q++) {
        const v = q / 1.4 / Math.max(w, 0.5);
        if (Math.abs(v) > 1) continue;
        const px = (Math.floor(x + nx * v * w) + 4 * N) % N;
        const py = (Math.floor(y + ny * v * w) + 4 * N) % N;
        const k = py * N + px;
        // Cada fio é um dorso arredondado; na folha, a nervura do meio afunda.
        const dorso = r.folha ? 0.78 + 0.22 * Math.min(1, Math.abs(v) * 5) - v * v * 0.3 : 1 - v * v * 0.55;
        const h = andar * (0.55 + 0.45 * dorso) * (r.folha ? 0.85 + 0.15 * u : 1);
        if (h > alto[k]) [alto[k], qual[k]] = [h, tom];
      }
      x += (Math.sin(a) * longo) / passos;
      y += (Math.cos(a) * longo) / passos;
      a += (da * longo) / passos;
    }
  }
  return { alto, qual };
}

interface Camada {
  /** Relevo (0 a 1), de onde sai a inclinação de cada ponto. */
  alto: Campo;
  /** Claridade em torno de 0,5 e tom (0 frio, 1 quente). */
  luz: (k: number) => number;
  tom?: (k: number) => number;
  forca: number;
}

const passa = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mapa = (f: (k: number) => number): Campo => {
  const o = new Float32Array(N * N);
  for (let k = 0; k < o.length; k++) o[k] = f(k);
  return o;
};

/** Uma receita por camada, na ordem de `Tx`. */
/** Parede de blocos em fiadas desencontradas: `L` fiadas de `C` blocos. */
function blocos(r: Rng, L: number, C: number, h: number, l: number, junta: number, varia: number): Camada {
  const grao = nuvem(r, 30, 30, 3);
  const mancha = nuvem(r, 5, 5, 4);
  const onde = (k: number) => {
    const y = (Math.floor(k / N) / N) * L;
    const x = ((k % N) / N) * C + (Math.floor(y) % 2) * 0.5;
    return [x, y];
  };
  const alto = mapa((k) => {
    const [x, y] = onde(k);
    const d = Math.min(Math.min(x % 1, 1 - (x % 1)) * l, Math.min(y % 1, 1 - (y % 1)) * h);
    return passa(junta * 0.4, junta * 2, d + (grao[k] - 0.5) * 0.01) * (0.72 + grao[k] * 0.28);
  });
  const qual = (k: number) => {
    const [x, y] = onde(k);
    const v = Math.sin((Math.floor(y) * 7 + (Math.floor(x) % C)) * 91.7) * 43758.5;
    return v - Math.floor(v);
  };
  return {
    alto,
    luz: (k) => (alto[k] < 0.3 ? 0.2 : 0.3 + (qual(k) - 0.5) * varia * 0.5 + (mancha[k] - 0.5) * 0.24),
    tom: (k) => 0.25 + qual(k) * 0.5,
    forca: 4,
  };
}

const RECEITAS: ((r: Rng) => Camada)[] = [
  // Liso: só um grão discreto.
  (r) => {
    const a = nuvem(r, 8, 8, 4);
    return { alto: a, luz: (k) => 0.4 + a[k] * 0.2, forca: 1.2 };
  },
  // Casca de árvore velha: placas compridas com gretas fundas.
  (r) => {
    const { borda, qual } = celulas(r, 9, 3);
    const fio = nuvem(r, 32, 5, 3);
    const alto = mapa((k) => passa(0.02, 0.42, borda[k] + (fio[k] - 0.5) * 0.4) * (0.6 + fio[k] * 0.5));
    return {
      alto,
      luz: (k) => 0.16 + alto[k] * 0.42 + (qual[k] - 0.5) * 0.1,
      tom: (k) => 0.35 + qual[k] * 0.4,
      forca: 5,
    };
  },
  // Casca lisa: anéis deitados e manchas claras, como a de palmeira e bétula.
  (r) => {
    const anel = nuvem(r, 3, 22, 2);
    const mancha = nuvem(r, 5, 9, 3);
    const fino = nuvem(r, 48, 12, 2);
    const alto = mapa((k) => anel[k] * 0.7 + fino[k] * 0.3);
    return {
      alto,
      luz: (k) => 0.3 + mancha[k] * 0.25 + anel[k] * 0.12 - passa(0.62, 0.72, anel[k]) * 0.16,
      tom: (k) => mancha[k],
      forca: 3,
    };
  },
  // Madeira rachada: veio comprido, com nós.
  (r) => {
    const veio = nuvem(r, 24, 2, 3);
    const onda = nuvem(r, 3, 3, 2);
    const alto = mapa((k) => {
      const x = (k % N) / N;
      return 0.5 + 0.35 * Math.sin((Math.round(x * N) / N) * Math.PI * 24 + onda[k] * 11) + veio[k] * 0.35;
    });
    return {
      alto,
      luz: (k) => 0.34 + alto[k] * 0.16 + veio[k] * 0.12,
      tom: (k) => 0.4 + veio[k] * 0.5,
      forca: 1.7,
    };
  },
  // Topo de tronco cortado: anéis de crescimento e rachas do centro para fora.
  (r) => {
    const n = nuvem(r, 6, 6, 3);
    const alto = mapa((k) => {
      const x = (k % N) / N - 0.5;
      const y = Math.floor(k / N) / N - 0.5;
      const d = Math.hypot(x, y) + (n[k] - 0.5) * 0.05;
      const racha = Math.abs(Math.sin(Math.atan2(y, x) * 3.5 + n[k] * 2.5));
      return (0.5 + 0.5 * Math.sin(d * 105)) * 0.5 + 0.5 * passa(0.0, 0.09, racha + (0.06 - d * 0.2));
    });
    return { alto, luz: (k) => 0.3 + alto[k] * 0.26, tom: (k) => 0.4 + n[k] * 0.5, forca: 1.6 };
  },
  // Trança de varas: umas por cima, outras por baixo das estacas.
  (r) => {
    const fio = nuvem(r, 6, 40, 2);
    const linhas = 10;
    const colunas = 4;
    const alto = mapa((k) => {
      const x = ((k % N) / N) * colunas;
      const y = (Math.floor(k / N) / N) * linhas + (fio[k] - 0.5) * 0.25;
      const l = Math.floor(y);
      const v = (y - l) * 2 - 1;
      const cima = 0.5 + 0.5 * Math.cos((x + (((l % 2) + 2) % 2)) * Math.PI);
      const vara = Math.sqrt(Math.max(0, 1 - v * v)) * (0.35 + 0.65 * cima);
      const e = (x - Math.floor(x) - 0.5) * 5;
      const estaca = Math.sqrt(Math.max(0, 1 - e * e)) * 0.72;
      return Math.max(vara, estaca);
    });
    return {
      alto,
      luz: (k) => 0.1 + alto[k] * 0.44 + (fio[k] - 0.5) * 0.12,
      tom: (k) => 0.3 + fio[k] * 0.5,
      forca: 6,
    };
  },
  // Palha: talos caindo, uns sobre os outros.
  (r) => {
    const p = riscos(r, { quantos: 900, longo: [60, 130], largo: [1, 2.3], torto: 0.16, curva: 0.18 });
    return {
      alto: p.alto,
      luz: (k) => 0.05 + p.alto[k] * 0.42 + p.qual[k] * 0.16,
      tom: (k) => 0.25 + p.qual[k] * 0.7,
      forca: 4,
    };
  },
  // Folhas: a copa vista de perto.
  (r) => {
    const f = riscos(r, {
      quantos: 520,
      longo: [18, 34],
      largo: [4, 8],
      torto: Math.PI,
      curva: 0.9,
      folha: true,
    });
    return {
      alto: f.alto,
      luz: (k) => 0.02 + f.alto[k] ** 1.4 * 0.5 + (f.qual[k] - 0.5) * 0.14,
      tom: (k) => f.qual[k],
      forca: 5,
    };
  },
  // Barro seco: alisado com a mão, com rachas finas e palha misturada.
  (r) => {
    const { borda, qual } = celulas(r, 6, 6);
    const mao = nuvem(r, 5, 9, 4);
    const palha = riscos(r, { quantos: 90, longo: [10, 26], largo: [0.7, 1.2], torto: 3, curva: 0.6 });
    const racha = mapa((k) => passa(0.0, 0.05, borda[k] + (mao[k] - 0.42) * 0.22));
    const alto = mapa((k) => mao[k] * 0.55 + racha[k] * 0.35 + (palha.alto[k] > 0 ? 0.12 : 0));
    return {
      alto,
      luz: (k) => 0.24 + mao[k] * 0.22 + racha[k] * 0.12 + (palha.alto[k] > 0 ? 0.09 : 0),
      tom: (k) => 0.35 + qual[k] * 0.2 + (palha.alto[k] > 0 ? 0.3 : 0),
      forca: 3.2,
    };
  },
  // Couro curtido: rugas miúdas e manchas.
  (r) => {
    const { borda } = celulas(r, 26, 26);
    const mancha = nuvem(r, 3, 3, 4);
    const ruga = nuvem(r, 7, 12, 3);
    const alto = mapa((k) => passa(0, 0.35, borda[k]) * 0.16 + ruga[k] * 0.84);
    return {
      alto,
      luz: (k) => 0.2 + mancha[k] * 0.36 + (alto[k] - 0.5) * 0.24,
      tom: (k) => mancha[k],
      forca: 2.6,
    };
  },
  // Pelo: fios curtos deitados para baixo, em mechas.
  (r) => {
    const p = riscos(r, { quantos: 2600, longo: [16, 40], largo: [0.6, 1.3], torto: 0.45, curva: 0.7 });
    const mecha = nuvem(r, 9, 5, 3);
    return {
      alto: mapa((k) => p.alto[k] * 0.6 + mecha[k] * 0.4),
      luz: (k) => 0.1 + p.alto[k] * 0.28 + mecha[k] * 0.28,
      tom: (k) => 0.2 + p.qual[k] * 0.6,
      forca: 3,
    };
  },
  // Pedra comum: grão, quinas gastas e líquen.
  (r) => {
    const { borda } = celulas(r, 3, 3);
    const g = nuvem(r, 6, 6, 5);
    const pinta = nuvem(r, 40, 40, 2);
    const alto = mapa((k) => g[k] * 0.92 + passa(0, 0.05, borda[k] + (g[k] - 0.5) * 0.5) * 0.12);
    return {
      alto,
      luz: (k) => 0.2 + alto[k] * 0.34 + (pinta[k] - 0.5) * 0.24,
      tom: (k) => 0.3 + passa(0.55, 0.7, g[k]) * 0.6,
      forca: 4,
    };
  },
  // Pedra de lascar: escura e lisa, com as ondas em leque de cada lasca tirada.
  (r) => {
    const { borda, qual } = celulas(r, 5, 5);
    const n = nuvem(r, 4, 4, 3);
    const alto = mapa(
      (k) =>
        passa(0, 0.7, borda[k]) * 0.7 +
        Math.sin(borda[k] * 42 + n[k] * 5) * 0.05 +
        qual[k] * 0.25 * passa(0, 0.05, borda[k]),
    );
    return {
      alto,
      luz: (k) => 0.24 + alto[k] * 0.3 + passa(0.06, 0, borda[k]) * 0.26,
      tom: (k) => qual[k] * 0.6,
      forca: 5,
    };
  },
  // Osso: claro, com poros e riscos compridos.
  (r) => {
    const poro = nuvem(r, 44, 30, 2);
    const risco = nuvem(r, 20, 2, 3);
    const alto = mapa((k) => risco[k] * 0.6 + passa(0.25, 0.42, poro[k]) * 0.4);
    return {
      alto,
      luz: (k) => 0.32 + alto[k] * 0.2,
      tom: (k) => 0.35 + risco[k] * 0.5,
      forca: 1.8,
    };
  },
  // Terra revirada: torrões e pedrinhas.
  (r) => {
    const { borda, qual } = celulas(r, 14, 14);
    const g = nuvem(r, 10, 10, 4);
    const alto = mapa((k) => passa(0, 0.45, borda[k]) * (0.05 + qual[k] ** 4 * 0.28) + g[k] * 0.85);
    return {
      alto,
      luz: (k) => 0.16 + alto[k] * 0.36 + (qual[k] > 0.97 ? 0.08 : 0),
      tom: (k) => 0.3 + g[k] * 0.5,
      forca: 3.2,
    };
  },
  // Corda de cipó: fios torcidos na diagonal.
  (r) => {
    const n = nuvem(r, 30, 8, 2);
    const alto = mapa((k) => {
      const x = (k % N) / N;
      const y = Math.floor(k / N) / N;
      return Math.abs(Math.sin((x * 2 + y * 6) * Math.PI)) * 0.8 + n[k] * 0.2;
    });
    return { alto, luz: (k) => 0.14 + alto[k] * 0.4, tom: (k) => 0.4 + n[k] * 0.4, forca: 4 };
  },
  // Capim: tufos de folhas finas em toda direção, vistos de cima.
  (r) => {
    const f = riscos(r, {
      quantos: 1500,
      longo: [16, 40],
      largo: [0.8, 1.9],
      torto: Math.PI,
      curva: 1.1,
      folha: true,
    });
    const tufo = nuvem(r, 7, 7, 3);
    return {
      alto: mapa((k) => f.alto[k] * (0.5 + tufo[k])),
      luz: (k) => 0.08 + f.alto[k] * 0.36 + (tufo[k] - 0.5) * 0.3 + f.qual[k] * 0.12,
      tom: (k) => f.qual[k],
      forca: 3.5,
    };
  },
  // Areia: ondas do vento e grãos.
  (r) => {
    const onda = nuvem(r, 3, 4, 2);
    const grao = nuvem(r, 100, 100, 2);
    const alto = mapa((k) => {
      const y = Math.floor(k / N) / N;
      return 0.5 + 0.3 * Math.sin(y * Math.PI * 18 + onda[k] * 9) + (grao[k] - 0.5) * 0.5;
    });
    return {
      alto,
      luz: (k) => 0.4 + (alto[k] - 0.5) * 0.12 + (grao[k] - 0.5) * 0.16,
      tom: (k) => 0.3 + grao[k] * 0.5,
      forca: 1.6,
    };
  },
  // Resina: lisa e escorrida, com bolhas presas e a luz passando por dentro.
  (r) => {
    const escorre = nuvem(r, 7, 2, 3);
    const dentro = nuvem(r, 4, 4, 3);
    const { borda, qual } = celulas(r, 11, 11);
    const bolha = mapa((k) => (qual[k] > 0.8 ? passa(0.5, 0.75, borda[k]) : 0));
    const alto = mapa((k) => escorre[k] * 0.8 + bolha[k] * 0.3);
    return {
      alto,
      luz: (k) => 0.14 + passa(0.3, 0.75, dentro[k]) * 0.5 + bolha[k] * 0.3,
      tom: (k) => 0.55 + dentro[k] * 0.45,
      forca: 2.4,
    };
  },
  // Pedra verde: faixas claras e escuras em volta de cada nódulo, como numa malaquita cortada.
  (r) => {
    const { borda, qual } = celulas(r, 4, 4);
    const n = nuvem(r, 5, 5, 3);
    const faixa = mapa((k) => 0.5 + 0.5 * Math.sin(borda[k] * 34 + n[k] * 9 + qual[k] * 6));
    const alto = mapa((k) => passa(0, 0.4, borda[k]) * 0.6 + n[k] * 0.4);
    return {
      alto,
      luz: (k) => 0.14 + faixa[k] * 0.34 + passa(0.05, 0, borda[k]) * 0.2,
      tom: (k) => 0.15 + faixa[k] * 0.35,
      forca: 4,
    };
  },
  // Carvão: preto, rachado em quadradinhos no sentido do veio, com brilho nas quinas e cinza nas gretas.
  (r) => {
    const { borda, qual } = celulas(r, 9, 6);
    const veio = nuvem(r, 40, 3, 2);
    const alto = mapa((k) => passa(0.02, 0.2, borda[k]) * 0.75 + veio[k] * 0.25);
    return {
      alto,
      luz: (k) => 0.18 + qual[k] ** 3 * 0.4 + veio[k] * 0.16 + passa(0.06, 0, borda[k]) * 0.22,
      tom: (k) => 0.25 + qual[k] * 0.3,
      forca: 6,
    };
  },
  // Metal batido: marcas redondas do martelo, manchas de fogo e um pouco de verde nas beiradas.
  (r) => {
    const { borda } = celulas(r, 8, 8);
    const mancha = nuvem(r, 4, 4, 4);
    const risco = nuvem(r, 50, 3, 2);
    const alto = mapa((k) => 1 - passa(0, 0.8, borda[k]) * 0.8 + risco[k] * 0.12);
    return {
      alto,
      luz: (k) => 0.2 + passa(0.1, 0.9, borda[k]) * 0.4 + (mancha[k] - 0.5) * 0.3 + risco[k] * 0.1,
      tom: (k) => 0.3 + passa(0.35, 0.6, mancha[k]) * 0.65,
      forca: 3,
    };
  },
  // Pano: um fio por cima, outro por baixo, com a grossura irregular de quem fia à mão.
  (r) => {
    const grosso = nuvem(r, 16, 16, 2);
    const F = 16;
    const alto = mapa((k) => {
      const x = ((k % N) / N) * F;
      const y = (Math.floor(k / N) / N) * F;
      const cruza = (Math.floor(x) + Math.floor(y)) % 2 ? 1 : -1;
      const [u, v] = [(x % 1) * 2 - 1, (y % 1) * 2 - 1];
      const urdume =
        Math.sqrt(Math.max(0, 1 - (u * 1.12) ** 2)) * (0.7 + 0.3 * cruza * Math.cos((v * Math.PI) / 2));
      const trama =
        Math.sqrt(Math.max(0, 1 - (v * 1.12) ** 2)) * (0.7 - 0.3 * cruza * Math.cos((u * Math.PI) / 2));
      return Math.max(urdume, trama) * (0.8 + grosso[k] * 0.3);
    });
    return { alto, luz: (k) => 0.2 + alto[k] * 0.3, tom: (k) => 0.35 + grosso[k] * 0.35, forca: 3.4 };
  },
  // Tijolo: fiadas de barro queimado, cada uma de um tom, com a massa clara entre elas.
  (r) => {
    const { qual } = celulas(r, 8, 8);
    const grao = nuvem(r, 22, 22, 4);
    const [L, C] = [10, 4];
    const alto = mapa((k) => {
      const y = (Math.floor(k / N) / N) * L;
      const x = ((k % N) / N) * C + (Math.floor(y) % 2) * 0.5;
      const [u, v] = [Math.min(x % 1, 1 - (x % 1)) * 0.23, Math.min(y % 1, 1 - (y % 1)) * 0.092];
      return passa(0.003, 0.0085, Math.min(u, v) + (grao[k] - 0.5) * 0.004) * (0.8 + grao[k] * 0.2);
    });
    const tijolo = (k: number) => {
      const y = Math.floor((Math.floor(k / N) / N) * L);
      const x = Math.floor(((k % N) / N) * C + (y % 2) * 0.5) % C;
      const h = Math.sin((y * 7 + x) * 127.1) * 43758.5;
      return h - Math.floor(h);
    };
    return {
      alto,
      luz: (k) => (alto[k] < 0.4 ? 0.62 : 0.26 + tijolo(k) * 0.16 + (grao[k] - 0.5) * 0.16),
      tom: (k) => (alto[k] < 0.4 ? 0.1 : 0.45 + tijolo(k) * 0.5 + qual[k] * 0.05),
      forca: 4,
    };
  },
  // Cantaria: blocos grandes, cada um de um tom, com junta fina e a face picada pelo cinzel.
  (r) => blocos(r, 6, 3, 0.4, 0.8, 0.012, 0.3),
  // Telha: canais curvos em fileiras, cada fileira por cima da outra.
  (r) => {
    const grao = nuvem(r, 16, 16, 4);
    const [L, C] = [6, 8];
    const onda = (k: number) => Math.abs(Math.sin(((k % N) / N) * C * Math.PI));
    const sobe = (k: number) => ((Math.floor(k / N) / N) * L) % 1;
    const alto = mapa((k) => onda(k) * 0.55 + (1 - sobe(k)) * 0.35 + grao[k] * 0.1);
    return {
      alto,
      luz: (k) => 0.14 + onda(k) * 0.26 + passa(0, 0.12, sobe(k)) * 0.16 + (grao[k] - 0.5) * 0.2,
      tom: (k) => 0.4 + grao[k] * 0.5,
      forca: 4,
    };
  },
  // Vidro: quase liso, com um reflexo largo atravessado.
  (r) => {
    const n = nuvem(r, 2, 2, 2);
    return { alto: n, luz: (k) => 0.4 + passa(0.35, 0.7, n[k]) * 0.25, tom: () => 0.3, forca: 0.5 };
  },
  // Concreto: marcas das tábuas da forma, poros e escorridos.
  (r) => {
    const g = nuvem(r, 7, 7, 5);
    const poro = nuvem(r, 60, 60, 2);
    const chuva = nuvem(r, 18, 2, 3);
    const alto = mapa((k) => {
      const y = ((Math.floor(k / N) / N) * 5) % 1;
      return 0.6 + passa(0, 0.02, Math.min(y, 1 - y)) * 0.25 - passa(0.24, 0.12, poro[k]) * 0.3 + g[k] * 0.12;
    });
    return {
      alto,
      luz: (k) => 0.4 + (g[k] - 0.5) * 0.16 + (chuva[k] - 0.5) * 0.14 + (alto[k] - 0.8) * 0.3,
      tom: (k) => 0.35 + g[k] * 0.3,
      forca: 2,
    };
  },
  // Chapa: folhas de metal com uma fileira de rebites em cada emenda, e ferrugem escorrendo delas.
  (r) => {
    const g = nuvem(r, 5, 5, 4);
    const chuva = nuvem(r, 26, 2, 3);
    const alto = mapa((k) => {
      const [x, y] = [((k % N) / N) * 2, (Math.floor(k / N) / N) * 2];
      const [u, v] = [x % 1, y % 1];
      const rebite = Math.hypot(((u * 8) % 1) - 0.5, (v - 0.06) * 8) < 0.22 ? 0.4 : 0;
      return 0.5 + passa(0, 0.012, v) * 0.1 + passa(0, 0.012, u) * 0.1 + rebite;
    });
    return {
      alto,
      luz: (k) => 0.36 + (g[k] - 0.5) * 0.16 + (alto[k] - 0.7) * 0.35,
      tom: (k) => 0.3 + passa(0.55, 0.8, chuva[k]) * 0.6,
      forca: 3,
    };
  },
  // Asfalto: brita miúda no piche, com remendos.
  (r) => {
    const { qual } = celulas(r, 60, 60);
    const g = nuvem(r, 3, 3, 3);
    return {
      alto: mapa((k) => qual[k]),
      luz: (k) => 0.32 + (qual[k] - 0.5) * 0.18 + (g[k] - 0.5) * 0.14,
      tom: () => 0.4,
      forca: 1.4,
    };
  },
];

/** Vermelho: claridade (0,5 = a cor pura). Verde: tom. Azul e alfa: para onde a superfície pende. */
export function pintarCamada(n: number, out: Uint8Array, em = 0): void {
  const c = RECEITAS[n](new Rng(`material${n}`));
  // Todas as camadas ficam com a mesma claridade média: quem decide a cor é a peça.
  let soma = 0;
  const luz = mapa(c.luz);
  for (let k = 0; k < luz.length; k++) soma += luz[k];
  const ajuste = 0.5 / (soma / luz.length);
  const h = c.alto;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      const o = em + k * 4;
      const lim = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
      out[o] = lim(luz[k] * ajuste * 255);
      out[o + 1] = lim((c.tom ? c.tom(k) : 0.5) * 255);
      out[o + 2] = lim(127.5 - dx * c.forca * 64);
      out[o + 3] = lim(127.5 - dy * c.forca * 64);
    }
}

function criarPilha(): THREE.DataArrayTexture {
  const d = new Uint8Array(N * N * 4 * N_TX);
  for (let n = 0; n < N_TX; n++) pintarCamada(n, d, n * N * N * 4);
  const t = new THREE.DataArrayTexture(d, N, N, N_TX);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}
export const PILHA = { value: criarPilha() };

/** Trecho de shader que lê a pilha: use `lerMaterial(uv, camada)` e `relevo(...)`. */
export const GLSL_MATERIAIS = `
uniform mediump sampler2DArray uPilha;
vec4 lerMaterial(vec2 uv, float camada) { return texture(uPilha, vec3(uv, camada)); }
vec4 lerMaterialEm(vec2 uv, float camada, vec2 dx, vec2 dy) { return textureGrad(uPilha, vec3(uv, camada), dx, dy); }
vec3 tingir(vec3 cor, vec4 t) {
  return cor * (t.r * 2.0) * mix(vec3(0.90, 1.0, 1.10), vec3(1.10, 1.0, 0.86), t.g);
}
/** Inclina a normal conforme o relevo da imagem, sem precisar de tangentes na peça. */
vec3 relevo(vec3 n, vec3 pos, vec2 uv, vec4 t, float forca) {
  vec3 dpx = dFdx(pos), dpy = dFdy(pos);
  vec2 dux = dFdx(uv), duy = dFdy(uv);
  vec3 a = cross(dpy, n), b = cross(n, dpx);
  vec3 tg = a * dux.x + b * duy.x;
  vec3 bt = a * dux.y + b * duy.y;
  float esc = inversesqrt(max(max(dot(tg, tg), dot(bt, bt)), 1e-12));
  vec2 i = (t.ba * 2.0 - 1.0) * forca;
  return normalize(n + (tg * i.x + bt * i.y) * esc);
}`;

/**
 * Põe na peça o material de que ela é feita (atributo `tex`: onde na imagem e qual camada). Tubos
 * trazem a própria medida, para o veio seguir o comprido; com `folha`, vale o `uv` da peça esticado
 * para esse tamanho em metros; o resto é projetado pelo lado para onde cada face olha.
 */
export function vestir(g: THREE.BufferGeometry, camada: Tx, folha?: [number, number]): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = p.count;
  const t = new Float32Array(n * 3);
  const esc = 1 / TAMANHO[camada];
  const uv = g.getAttribute('uv');
  const medida = g.userData.medida as Float32Array | undefined;
  if (folha && uv)
    for (let i = 0; i < n; i++)
      t.set([uv.getX(i) * folha[0] * esc, uv.getY(i) * folha[1] * esc, camada], i * 3);
  else if (medida && medida.length === n * 2)
    for (let i = 0; i < n; i++) t.set([medida[i * 2] * esc, medida[i * 2 + 1] * esc, camada], i * 3);
  else {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1).sub(a);
      c.fromBufferAttribute(p, i + 2).sub(a);
      b.cross(c);
      const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
      for (let k = i; k < i + 3; k++) {
        const [u, v] =
          y >= x && y >= z
            ? [p.getX(k), p.getZ(k)]
            : x >= z
              ? [p.getZ(k), p.getY(k)]
              : [p.getX(k), p.getY(k)];
        t.set([u * esc, v * esc, camada], k * 3);
      }
    }
  }
  g.setAttribute('tex', new THREE.BufferAttribute(t, 3));
  return g;
}
