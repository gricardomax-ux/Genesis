/**
 * O chão das cidades: ruas, meio-fio, calçadas, quarteirões, praça e parques, com as árvores e os bancos.
 * Tudo é feito em volta do meio de cada cidade e só muda quando ela muda; quando a câmera leva a cena para
 * outro ponto do globo, basta levar o grupo junto.
 */
import * as THREE from 'three';
import {
  CALCADA,
  codigo,
  daMalha,
  deCodigo,
  ehParque,
  type Malha,
  MEIO_FIO,
  MU,
  MV,
  naMalha,
  quarteiraoDe,
  QU,
  QV,
  type RuasNaCena,
  ruasEmVolta,
  trechoDe,
} from '../shared/tracado';
import { pintar } from './cenario-mesh';
import type { Caminho, Passo } from './estradas-mesh';
import { juntar } from './formas';
import { Tx } from './materiais';
import { sorte } from './pecas';
import { peneirar } from './peneira';
import { materialNatural } from './texturas';
import { geoArvoreDaRua, geoArvoreDaRuaLonge, geoBanco, geoCanteiro } from './urbano-geo';

/** Como sair do mapa para o chão de uma cidade, e dele para a cena. */
export interface ChaoDaCidade {
  eixos(
    x: number,
    z: number,
  ): {
    ponto(x: number, z: number, sobe: number): THREE.Vector3;
    cena(): THREE.Matrix4;
  };
  noMapa(x: number, z: number): [number, number];
  /** Há água neste ponto do mapa? */
  agua(x: number, z: number): boolean;
}

/** Quanto cada parte fica acima da terra (m). */
const RUA = 0.1;
const PASSEIO = 0.24;
const TERRENO = 0.22;
/** Lado, em quarteirões, de cada pedaço desenhado de uma vez. */
const PEDACO = 3;
const PASSO = 3;
/** Largura do piso entre a calçada e o quintal (m). */
const ENTRADA = 2.2;

type V = THREE.Vector3;
type Ponto = (u: number, v: number, sobe: number) => V;

/** Junta quadrados da mesma cor e do mesmo material. */
class Tintas {
  private readonly l = new Map<string, { cor: string; tx: Tx; pos: number[] }>();
  quadro(a: V, b: V, c: V, d: V, cor: string, tx: Tx): void {
    const k = cor + tx;
    let t = this.l.get(k);
    if (!t) this.l.set(k, (t = { cor, tx, pos: [] }));
    for (const p of [a, c, b, b, c, d]) t.pos.push(p.x, p.y, p.z);
  }
  geo(): THREE.BufferGeometry | null {
    const l = [...this.l.values()].map(({ cor, tx, pos }) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return pintar(g, cor, tx);
    });
    return l.length ? juntar(l) : null;
  }
}

const [LESTE, OESTE, SUL, NORTE] = [1, 2, 4, 8];
/** O mesmo, para as estradas que chegam de fora. */
const DE_FORA = 16;

interface Linha {
  /** Pontos na cidade, um a cada dois metros. */
  pts: V[];
  lisa: boolean;
}

/** Uma rua que passa por cima da água, para virar ponte. */
export interface PonteDeRua {
  pts: number[];
  lisa: boolean;
  gente: number;
  anda: number;
}

class Cidade {
  readonly grupo = new THREE.Group();
  readonly eixos: ReturnType<ChaoDaCidade['eixos']>;
  dados!: RuasNaCena;
  readonly quadras = new Set<number>();
  readonly ruas = new Map<number, boolean>();
  linhas: Linha[] = [];
  pontes: PonteDeRua[] = [];
  raio = 0;
  /** Meio da praça, nos eixos da cidade. */
  readonly meio = new THREE.Vector3();
  private readonly pedacos = new Map<string, { chave: string; malha: THREE.Mesh | null }>();
  /** Muda quando a terra embaixo muda. */
  versao = 0;
  private readonly alturas = new Map<number, V>();
  /** Onde podem ficar árvores, bancos e canteiros: u, v, giro, tamanho. */
  private verdes: { tipo: number; u: number; v: number; rot: number; e: number }[] = [];
  private readonly enfeites: THREE.InstancedMesh[];

  constructor(
    private readonly chao: ChaoDaCidade,
    readonly malha: Malha,
    private readonly mat: THREE.Material,
    plantas: { mat: THREE.Material; geos: [THREE.BufferGeometry, THREE.BufferGeometry | undefined][] },
  ) {
    this.eixos = chao.eixos(malha.x, malha.z);
    this.grupo.matrixAutoUpdate = false;
    this.enfeites = plantas.geos.map(([g, longe], k) => {
      const m = new THREE.InstancedMesh(g, k ? mat : plantas.mat, 700);
      m.count = 0;
      m.frustumCulled = false;
      this.grupo.add(peneirar(m, longe ? { longe, ate: 60 } : {}));
      return m;
    });
  }

  cobre(u: number, v: number, i: number, j: number): boolean {
    const [du, dv] = [Math.abs(u - i * QU), Math.abs(v - j * QV)];
    if (du < MU && dv < MV) return this.quadras.has(codigo(i, j));
    const [frente, fundo, direita, esquerda] = ruasEmVolta(i, j);
    const [a, b] = [u > i * QU, v > j * QV];
    if (dv >= MV && this.ruas.has(b ? frente : fundo)) return true;
    if (du >= MU && this.ruas.has(a ? direita : esquerda)) return true;
    if (du < MU || dv < MV) return false;
    // Na esquina, vale também a rua que chega do outro lado.
    const [doLado, daFrente] = [ruasEmVolta(i + (a ? 1 : -1), j), ruasEmVolta(i, j + (b ? 1 : -1))];
    return this.ruas.has(doLado[b ? 0 : 1]) || this.ruas.has(daFrente[a ? 2 : 3]);
  }

  /** Um ponto da malha em cima do chão, `sobe` metros. */
  private readonly ponto: Ponto = (u, v, sobe) => {
    const k = (Math.round(u * 20) + 4e5) * 1e6 + Math.round(v * 20) + 4e5;
    let p = this.alturas.get(k);
    if (!p) this.alturas.set(k, (p = this.eixos.ponto(...daMalha(this.malha, u, v), 0)));
    return new THREE.Vector3(p.x, p.y + sobe, p.z);
  };

  receber(d: RuasNaCena, terraMudou: boolean): void {
    this.dados = d;
    if (terraMudou) {
      this.versao++;
      this.alturas.clear();
    }
    this.quadras.clear();
    for (const q of d.quadras) this.quadras.add(q);
    this.ruas.clear();
    d.ruas.forEach((r, k) => this.ruas.set(r, k < d.asfalto));
    const [pu, pv] = [d.praca[0] * QU, d.praca[1] * QV];
    this.meio.copy(this.ponto(pu, pv, 0));
    this.raio = 60;
    for (const q of d.quadras) {
      const [i, j] = deCodigo(q);
      this.raio = Math.max(this.raio, Math.hypot(i * QU - pu, j * QV - pv) + 40);
    }
    // Quais ruas chegam a cada esquina.
    const esquinas = new Map<string, number>();
    const chega = (u: number, v: number, lado: number) => {
      const k = `${Math.round(u)}:${Math.round(v)}`;
      esquinas.set(k, (esquinas.get(k) ?? 0) | lado);
    };
    const molhadas = new Set<number>();
    for (const r of this.ruas.keys()) {
      const t = trechoDe(r);
      chega(...t.a, t.comprida ? LESTE : SUL);
      chega(...t.b, t.comprida ? OESTE : NORTE);
      for (let s = 0; s <= t.metros; s += 3) {
        const [u, v] = t.comprida ? [t.a[0] + s, t.a[1]] : [t.a[0], t.a[1] + s];
        if (this.chao.agua(...daMalha(this.malha, u, v))) molhadas.add(r);
      }
    }
    // A estrada que chega conta como mais uma rua na esquina, mas quem pavimenta o cruzamento é a cidade.
    for (const [u, v, du, dv] of d.saidas)
      chega(u, v, (du > 0 ? LESTE : du < 0 ? OESTE : dv > 0 ? SUL : NORTE) * DE_FORA);
    const em = (u: number, v: number) => esquinas.get(`${Math.round(u)}:${Math.round(v)}`) ?? 0;
    this.pontes = [...molhadas].map((r) => {
      const t = trechoDe(r);
      return {
        pts: [...daMalha(this.malha, ...t.a), ...daMalha(this.malha, ...t.b)],
        lisa: this.ruas.get(r)!,
        gente: d.gente,
        anda: d.moderna ? 2 : 1,
      };
    });

    // Cada pedaço da cidade só é refeito se algo nele mudou.
    const l = new Map<string, { ruas: number[]; quadras: number[]; chave: string }>();
    const doPedaco = (i: number, j: number) => {
      const k = `${Math.floor(i / PEDACO)}:${Math.floor(j / PEDACO)}`;
      let p = l.get(k);
      if (!p) l.set(k, (p = { ruas: [], quadras: [], chave: `${this.versao}${d.moderna}` }));
      return p;
    };
    const tudo: [number, number][] = [...d.ruas.map((r): [number, number] => [r, 1])];
    if (d.abrindo >= 0 && d.feito > 0) tudo.push([d.abrindo, d.feito]);
    for (const [r, feito] of tudo) {
      if (molhadas.has(r)) continue;
      const t = trechoDe(r);
      const p = doPedaco(...deCodigo(Math.floor(r / 2)));
      p.ruas.push(r);
      p.chave += `|${r},${this.ruas.get(r)},${feito},${em(...t.a)},${em(...t.b)},${this.vizinhas(r)}`;
    }
    for (const q of d.quadras) {
      const p = doPedaco(...deCodigo(q));
      p.quadras.push(q);
      p.chave += `|q${q}${d.industria.includes(q) ? 'i' : ''}`;
    }
    for (const [k, p] of this.pedacos)
      if (l.get(k)?.chave !== p.chave) {
        if (p.malha) {
          this.grupo.remove(p.malha);
          p.malha.geometry.dispose();
        }
        this.pedacos.delete(k);
      }
    for (const [k, p] of l) {
      if (this.pedacos.has(k)) continue;
      const tintas = new Tintas();
      for (const r of p.ruas) this.rua(tintas, r, r === d.abrindo ? d.feito : 1, em);
      for (const q of p.quadras) this.quadra(tintas, ...deCodigo(q));
      const g = tintas.geo();
      const malha = g && new THREE.Mesh(g, this.mat);
      if (malha) {
        malha.geometry.computeBoundingSphere();
        malha.receiveShadow = false;
        this.grupo.add(malha);
      }
      this.pedacos.set(k, { chave: p.chave, malha });
    }
    this.tracarLinhas(molhadas);
    this.escolherVerdes(molhadas);
  }

  private vizinhas(r: number): string {
    const [i, j] = deCodigo(Math.floor(r / 2));
    return [codigo(i, j), r % 2 ? codigo(i + 1, j) : codigo(i, j + 1)]
      .map((q) => (this.quadras.has(q) ? 1 : 0))
      .join('');
  }

  /** Pista, meio-fio e calçadas de um trecho; `feito`: até onde a rua já foi aberta. */
  private rua(l: Tintas, r: number, feito: number, em: (u: number, v: number) => number): void {
    const t = trechoDe(r);
    const { ponto } = this;
    const lisa = this.ruas.get(r) ?? false;
    const p = (s: number, x: number, sobe: number) =>
      t.comprida ? ponto(t.a[0] + s, t.a[1] + x, sobe) : ponto(t.a[0] + x, t.a[1] + s, sobe);
    const [pista, txPista] = lisa ? (['#4c4a48', Tx.Asfalto] as const) : (['#8f8778', Tx.Cantaria] as const);
    const [passeio, tx] = this.piso();
    const faixa = (
      s0: number,
      s1: number,
      xs: [number, number][],
      cor: string,
      material: Tx,
      passo = PASSO,
    ) => {
      const n = Math.max(1, Math.round((s1 - s0) / passo));
      for (let k = 0; k < n; k++) {
        const [a, b] = [s0 + ((s1 - s0) * k) / n, s0 + ((s1 - s0) * (k + 1)) / n];
        for (let c = 0; c + 1 < xs.length; c++)
          l.quadro(p(a, ...xs[c]), p(a, ...xs[c + 1]), p(b, ...xs[c]), p(b, ...xs[c + 1]), cor, material);
      }
    };
    const m = MEIO_FIO;
    const ate = feito < 1 ? Math.max(m + 1, t.metros * feito) : t.metros - m;
    faixa(
      m,
      ate,
      [
        [-m, RUA],
        [0, RUA + 0.05],
        [m, RUA],
      ],
      pista,
      txPista,
    );
    // As esquinas são de quem chega nelas primeiro.
    const cruas = [t.a, t.b].map(([u, v]) => em(u, v));
    const pontas = cruas.map((b) => (b % DE_FORA) | Math.floor(b / DE_FORA));
    const [adiante, atras] = t.comprida ? [LESTE, OESTE] : [SUL, NORTE];
    const [mais, menos] = t.comprida ? [SUL, NORTE] : [LESTE, OESTE];
    pontas.forEach((_, fim) => {
      const s = fim ? t.metros : 0;
      const dono = [LESTE, OESTE, SUL, NORTE].find((b) => cruas[fim] & b);
      if (dono === (fim ? atras : adiante))
        faixa(
          s - m,
          s + m,
          [
            [-m, RUA],
            [0, RUA + 0.05],
            [m, RUA],
          ],
          pista,
          txPista,
          2.9,
        );
    });
    if (feito < 1) return;
    for (const lado of [1, -1]) {
      const [este, outro] = lado > 0 ? [mais, menos] : [menos, mais];
      const sobra = (bits: number, segue: number) =>
        bits & este ? m : bits & segue ? 0 : bits & outro ? -CALCADA : -m;
      const s0 = sobra(pontas[0], atras);
      const s1 = t.metros - sobra(pontas[1], adiante);
      // Meio-fio de pedra mais clara, a calçada e, onde não há quarteirão, a borda.
      faixa(
        s0,
        s1,
        [
          [lado * m, RUA - 0.06],
          [lado * m, PASSEIO],
          [lado * (m + 0.22), PASSEIO],
        ],
        '#c2bcae',
        tx,
      );
      faixa(
        s0,
        s1,
        [
          [lado * (m + 0.22), PASSEIO],
          [lado * CALCADA, PASSEIO],
        ],
        passeio,
        tx,
      );
      faixa(
        s0,
        s1,
        [
          [lado * CALCADA, PASSEIO],
          [lado * (CALCADA + 0.12), -1.5],
        ],
        '#8d877b',
        tx,
      );
      for (const [s, bits] of [
        [s0, pontas[0]],
        [s1, pontas[1]],
      ] as const)
        if (!(bits & este))
          l.quadro(
            p(s, lado * m, -0.3),
            p(s, lado * CALCADA, -0.3),
            p(s, lado * m, PASSEIO),
            p(s, lado * CALCADA, PASSEIO),
            '#8d877b',
            tx,
          );
    }
    if (!lisa) return;
    // Riscas no meio e faixa de pedestres onde as ruas se cruzam.
    for (let s = m + 5; s + 2 < t.metros - m - 4; s += 5)
      l.quadro(
        p(s, -0.07, RUA + 0.07),
        p(s, 0.07, RUA + 0.07),
        p(s + 2, -0.07, RUA + 0.07),
        p(s + 2, 0.07, RUA + 0.07),
        '#d9cf9a',
        Tx.Liso,
      );
    pontas.forEach((bits, fim) => {
      if (!(bits & (mais | menos))) return;
      const s = fim ? t.metros - m - 2.6 : m + 0.6;
      for (let x = -2.4; x < 2.5; x += 0.96)
        l.quadro(
          p(s, x - 0.24, RUA + 0.08),
          p(s, x + 0.24, RUA + 0.08),
          p(s + 2, x - 0.24, RUA + 0.08),
          p(s + 2, x + 0.24, RUA + 0.08),
          '#d8d6cf',
          Tx.Liso,
        );
    });
  }

  private piso(): [string, Tx] {
    return this.dados.moderna ? ['#aba69b', Tx.Concreto] : ['#a79f8e', Tx.Cantaria];
  }

  private jeito(i: number, j: number): 'praca' | 'parque' | 'centro' | 'jardim' | 'industria' {
    const { praca, moderna } = this.dados;
    if (i === praca[0] && j === praca[1]) return 'praca';
    if (this.dados.industria.includes(codigo(i, j))) return 'industria';
    if (ehParque(i, j)) return 'parque';
    const d = Math.abs(i - praca[0]) + Math.abs(j - praca[1]);
    return d <= (moderna ? 2 : 1) || sorte(i * 7.3 + j * 3.1) < 0.25 ? 'centro' : 'jardim';
  }

  /** O chão de um quarteirão: calçado na frente das casas, jardim no fundo, ou calçado inteiro no centro. */
  private quadra(l: Tintas, i: number, j: number): void {
    const { ponto } = this;
    const [cu, cv] = [i * QU, j * QV];
    const jeito = this.jeito(i, j);
    const [passeio, tx] = this.piso();
    const cortes = (meio: number, n: number, borda: number) => [
      -meio,
      ...Array.from({ length: n + 1 }, (_, k) => -meio + borda + ((meio - borda) * 2 * k) / n),
      meio,
    ];
    const [us, vs] = [cortes(MU, 14, ENTRADA), cortes(MV, 8, ENTRADA)];
    const p = (a: number, b: number, sobe = TERRENO) => ponto(cu + us[a], cv + vs[b], sobe);
    for (let a = 0; a + 1 < us.length; a++)
      for (let b = 0; b + 1 < vs.length; b++) {
        const borda = !a || !b || a === us.length - 2 || b === vs.length - 2;
        let [cor, material]: [string, Tx] = [passeio, tx];
        if (jeito === 'praca') {
          // Duas cores de pedra, em xadrez largo, com uma moldura.
          material = Tx.Cantaria;
          cor = borda ? '#8f8674' : ((a >> 1) + (b >> 1)) % 2 ? '#b9ae98' : '#a99e89';
        } else if (jeito === 'parque') {
          const caminho = a === 7 || a === 8 || b === 4 || b === 5;
          if (!borda) [cor, material] = caminho ? ['#b7a27c', Tx.Areia] : ['#69883f', Tx.Capim];
        } else if (jeito === 'industria') {
          // Pátio de carga: piso gasto, com o caminho dos caminhões mais escuro.
          const u = Math.abs(Math.abs((us[a] + us[a + 1]) / 2) - MU / 2);
          if (!borda)
            [cor, material] = u < 4 && vs[b] > 0 ? ['#6f6b64', Tx.Asfalto] : ['#8a857a', Tx.Concreto];
        } else if (jeito === 'jardim' && !borda) [cor, material] = ['#738a48', Tx.Capim];
        l.quadro(p(a, b), p(a + 1, b), p(a, b + 1), p(a + 1, b + 1), cor, material);
      }
    if (jeito === 'industria') this.cercar(l, cu, cv, i * 31 + j * 17);
    // A borda desce até a terra: enquanto a rua do lado não existe, não fica um vão embaixo.
    const beira = (pts: [number, number][]) => {
      for (let k = 0; k + 1 < pts.length; k++)
        l.quadro(p(...pts[k]), p(...pts[k + 1]), p(...pts[k], -1.5), p(...pts[k + 1], -1.5), '#8d877b', tx);
    };
    const [nu, nv] = [us.length - 1, vs.length - 1];
    beira(us.map((_, a) => [a, 0]));
    beira(us.map((_, a) => [a, nv]));
    beira(vs.map((_, b) => [0, b]));
    beira(vs.map((_, b) => [nu, b]));
  }

  /** O muro da fábrica, com um portão largo para cada uma, e o que ela guarda no pátio. */
  private cercar(l: Tintas, cu: number, cv: number, n: number): void {
    const p = (u: number, v: number, y: number) => this.ponto(cu + u, cv + v, TERRENO + y);
    /** Um bloco com a base no chão: meio, metade dos lados e de que altura a que altura. */
    const bloco = (
      u: number,
      v: number,
      a: number,
      b: number,
      y0: number,
      y1: number,
      cor: string,
      tx: Tx,
    ) => {
      const c = [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
      ];
      for (let k = 0; k < 4; k++) {
        const [c0, c1] = [c[k], c[(k + 1) % 4]];
        l.quadro(
          p(u + c0[0], v + c0[1], y0),
          p(u + c1[0], v + c1[1], y0),
          p(u + c0[0], v + c0[1], y1),
          p(u + c1[0], v + c1[1], y1),
          cor,
          tx,
        );
      }
      l.quadro(p(u - a, v - b, y1), p(u + a, v - b, y1), p(u - a, v + b, y1), p(u + a, v + b, y1), cor, tx);
    };
    /** Tanque ou monte redondo; `topo`: quanto ele estreita em cima. */
    const redondo = (u: number, v: number, r: number, alto: number, topo: number, cor: string, tx: Tx) => {
      const N = 12;
      const em = (k: number, raio: number, y: number) =>
        p(u + Math.sin((k / N) * Math.PI * 2) * raio, v + Math.cos((k / N) * Math.PI * 2) * raio, y);
      for (let k = 0; k < N; k++) {
        l.quadro(
          em(k, r, -0.1),
          em(k + 1, r, -0.1),
          em(k, r * topo, alto),
          em(k + 1, r * topo, alto),
          cor,
          tx,
        );
        if (topo > 0.3)
          l.quadro(
            em(k, r * topo, alto),
            em(k + 1, r * topo, alto),
            p(u, v, alto + 0.3),
            p(u, v, alto + 0.3),
            cor,
            tx,
          );
      }
    };
    const { moderna } = this.dados;
    const [U, V] = [MU - 0.7, MV - 0.7];
    const [cor, tx] = moderna ? (['#a39d90', Tx.Concreto] as const) : (['#9a6248', Tx.Tijolo] as const);
    const muro = (u0: number, v0: number, u1: number, v1: number) => {
      const passos = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 4.2));
      for (let k = 0; k < passos; k++) {
        const f = (k + 0.5) / passos;
        const [du, dv] = [Math.abs(u1 - u0) / passos / 2, Math.abs(v1 - v0) / passos / 2];
        bloco(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f, du || 0.11, dv || 0.11, -0.2, 1.5, cor, tx);
      }
      for (let k = 0; k <= passos; k++) {
        const f = k / passos;
        bloco(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f, 0.19, 0.19, -0.2, 1.85, '#b9b1a1', Tx.Concreto);
      }
    };
    muro(-U, -V, U, -V);
    muro(-U, -V, -U, V);
    muro(U, -V, U, V);
    const g = MU / 2;
    for (const [a, b] of [
      [-U, -g - 3.2],
      [-g + 3.2, g - 3.2],
      [g + 3.2, U],
    ])
      muro(a, V, b, V);
    muro(0, -V, 0, V - 6);
    // Matéria-prima de um lado, produto do outro.
    for (const s of [-1, 1]) {
      const q = sorte(n + s * 3);
      const canto = (d: number) => s * (U - d);
      if (q < 0.4) {
        redondo(canto(1.9), 9.3, 1.35, 1.5, 0.05, '#26252a', Tx.Silex);
        redondo(canto(2.3), 6.6, 1.2, 1.2, 0.05, '#6e4a35', Tx.Terra);
      } else if (q < 0.75) {
        redondo(canto(1.8), 9.2, 1.2, 3.2, 1, '#aeb3b3', Tx.Chapa);
        redondo(canto(1.8), 6.4, 1.2, 2.6, 1, '#9fa7a8', Tx.Chapa);
      } else
        for (let k = 0; k < 3; k++)
          bloco(canto(1.6), 10.3 - k * 1.5, 0.95, 0.55, 0, 0.9, '#8c8f8c', Tx.Metal);
      for (let k = 0; k < 5; k++)
        bloco(
          s * (1.4 + (k % 2) * 1.25),
          7.2 - (k >> 1) * 1.25,
          0.52,
          0.52,
          0,
          0.85 + (k % 3 ? 0 : 0.8),
          k % 2 ? '#94713f' : '#7d5d38',
          Tx.Madeira,
        );
    }
  }

  /** Ruas em linha reta, para quem anda de carro ou carroça. */
  private tracarLinhas(molhadas: Set<number>): void {
    this.linhas = [];
    const vistas = new Set<number>();
    const por = [...this.ruas.keys()].filter((r) => !molhadas.has(r)).sort((a, b) => a - b);
    const tem = new Set(por);
    for (const r of por) {
      if (vistas.has(r)) continue;
      const passo = r % 2 ? 2 : 2048;
      let ini = r;
      while (tem.has(ini - passo)) ini -= passo;
      const pts: V[] = [];
      let lisa = true;
      for (let k = ini; tem.has(k); k += passo) {
        vistas.add(k);
        lisa &&= this.ruas.get(k)!;
        const t = trechoDe(k);
        for (let s = 0; s < t.metros; s += 2)
          pts.push(t.comprida ? this.ponto(t.a[0] + s, t.a[1], RUA) : this.ponto(t.a[0], t.a[1] + s, RUA));
      }
      this.linhas.push({ pts, lisa });
    }
  }

  private escolherVerdes(molhadas: Set<number>): void {
    const l: typeof this.verdes = [];
    const por = (tipo: number, u: number, v: number, rot = 0, e = 1) => l.push({ tipo, u, v, rot, e });
    const { praca, moderna, quadras, ruas } = this.dados;
    const quarto = Math.PI / 2;
    for (const q of quadras) {
      const [i, j] = deCodigo(q);
      const [u, v] = [i * QU, j * QV];
      const jeito = this.jeito(i, j);
      const n = i * 31 + j * 17;
      if (jeito === 'praca') {
        for (const a of [-1, 1]) {
          for (const b of [-1, 0, 1]) por(0, u + a * 19.6, v + b * 11.6, n + a + b, 1.05);
          for (const b of [-1, 1]) {
            por(1, u + a * 6.4, v + b * 4.6, b > 0 ? Math.PI : 0);
            por(1, u + a * 17, v + b * 4.6, a * -quarto);
            por(2, u + a * 19.6, v + b * 6, quarto);
          }
        }
      } else if (jeito === 'parque') {
        for (let k = 0; k < 14; k++) {
          const [a, b] = [k % 2 ? 1 : -1, k % 4 < 2 ? 1 : -1];
          const [x, y] = [4.5 + sorte(n + k) * 13.5, 4 + sorte(n + k * 3 + 1) * 6.5];
          por(0, u + a * x, v + b * y, k, 0.95 + sorte(k + n) * 0.6);
        }
        for (const a of [-1, 1]) por(1, u + a * 10, v + a * 2.9, a > 0 ? Math.PI : 0);
      } else if (jeito === 'jardim')
        for (let k = 0; k < 6; k++)
          por(
            0,
            u - 17 + k * 6.8 + sorte(n + k) * 2.4,
            v + (sorte(n + k + 9) - 0.5) * 3,
            k,
            0.75 + sorte(n * 3 + k) * 0.4,
          );
    }
    // Na beira da rua, entre um poste e outro.
    if (moderna)
      for (const r of ruas) {
        const t = trechoDe(r);
        if (molhadas.has(r)) continue;
        for (const f of t.comprida ? [0.36, 0.64] : [0.5])
          for (const lado of [1, -1]) {
            const x = lado * (MEIO_FIO + 0.75);
            const s = t.metros * f;
            por(0, t.a[0] + (t.comprida ? s : x), t.a[1] + (t.comprida ? x : s), r + lado, 0.72);
          }
      }
    void praca;
    this.verdes = l;
  }

  /** Planta o que não ficaria em cima de nenhuma construção: [u, v, raio] de cada uma. */
  plantar(ocupado: (u: number, v: number, folga: number) => boolean): void {
    for (const m of this.enfeites) m.count = 0;
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const cima = new THREE.Vector3(0, 1, 0);
    const branco = new THREE.Color();
    for (const { tipo, u, v, rot, e } of this.verdes) {
      const m = this.enfeites[tipo];
      if (m.count >= 700 || ocupado(u, v, tipo ? 0.7 : 1.3 * e)) continue;
      q.setFromAxisAngle(cima, rot + (tipo ? this.malha.rot : 0));
      m.setMatrixAt(m.count, mat.compose(this.ponto(u, v, TERRENO - 0.02), q, new THREE.Vector3(e, e, e)));
      const s = sorte(Math.round(u + v * 3));
      m.setColorAt(
        m.count++,
        tipo ? branco.setRGB(1, 1, 1) : branco.setRGB(0.8 + s * 0.35, 0.9 + s * 0.15, 0.8),
      );
    }
    for (const m of this.enfeites) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  soltar(): void {
    for (const p of this.pedacos.values()) p.malha?.geometry.dispose();
  }
}

export class RuasMesh {
  readonly grupo = new THREE.Group();
  /** Ruas da cena de agora, para o trânsito. */
  readonly caminhos: Caminho[] = [];
  private readonly cidades = new Map<number, Cidade>();
  private readonly mat = materialNatural(
    { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    'pedra',
  );
  private plantas?: ConstructorParameters<typeof Cidade>[3];

  constructor(private readonly chao: ChaoDaCidade) {}

  /**
   * `terraMudou`: o povo mexeu no chão, e as alturas de antes não valem mais. Devolve onde há piso novo:
   * [x, z, raio] no mapa.
   */
  receber(lista: RuasNaCena[], terraMudou = false): [number, number, number][] {
    const areas: [number, number, number][] = [];
    const ficam = new Set(lista.map((c) => c.g));
    for (const [g, c] of this.cidades) if (!ficam.has(g)) this.tirar(g, c);
    for (const d of lista) {
      let c = this.cidades.get(d.g);
      if (c && (c.malha.x !== d.malha.x || c.malha.z !== d.malha.z)) {
        this.tirar(d.g, c);
        c = undefined;
      }
      if (!c) {
        this.plantas ??= {
          mat: materialNatural({ side: THREE.DoubleSide }, 'planta'),
          geos: [
            [geoArvoreDaRua(), geoArvoreDaRuaLonge()],
            [geoBanco(), undefined],
            [geoCanteiro(), undefined],
          ],
        };
        c = new Cidade(this.chao, d.malha, this.mat, this.plantas);
        this.cidades.set(d.g, c);
        this.grupo.add(c.grupo);
      }
      const antes = c.quadras.size * 1e4 + c.ruas.size;
      c.receber(d, terraMudou);
      if (antes !== c.quadras.size * 1e4 + c.ruas.size)
        areas.push([...daMalha(d.malha, d.praca[0] * QU, d.praca[1] * QV), c.raio]);
    }
    this.porNaCena();
    return areas;
  }

  private tirar(g: number, c: Cidade): void {
    this.grupo.remove(c.grupo);
    c.soltar();
    this.cidades.delete(g);
  }

  /** Ruas que atravessam a água: são desenhadas como estradas, com ponte. */
  get pontes(): PonteDeRua[] {
    return [...this.cidades.values()].flatMap((c) => c.pontes);
  }

  /** A cena foi montada em volta de outro ponto. */
  porNaCena(): void {
    this.caminhos.length = 0;
    const v = new THREE.Vector3();
    for (const c of this.cidades.values()) {
      const m = c.eixos.cena();
      c.grupo.matrix.copy(m);
      c.grupo.matrixWorldNeedsUpdate = true;
      for (const { pts, lisa } of c.linhas) {
        const via = {
          gente: c.dados.gente,
          anda: c.dados.moderna && lisa ? 2 : 1,
          rua: true,
        };
        const l = pts.map((p) => v.copy(p).applyMatrix4(m).clone());
        const passos: Passo[] = l.map((p, k) => {
          const [a, b] = [l[Math.max(0, k - 1)], l[Math.min(l.length - 1, k + 1)]];
          const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          return {
            x: p.x,
            z: p.z,
            y: p.y,
            lx: (b.z - a.z) / d,
            lz: -(b.x - a.x) / d,
            ponte: false,
          };
        });
        this.caminhos.push({ via, passos });
      }
    }
  }

  /** O piso da cidade cobre este ponto do mapa? A terra embaixo dele fica escondida. */
  cobre(x: number, z: number): boolean {
    for (const c of this.cidades.values()) {
      const [u, v] = naMalha(c.malha, x, z);
      const [i, j] = quarteiraoDe(u, v);
      if (Math.hypot(i * QU - c.dados.praca[0] * QU, j * QV - c.dados.praca[1] * QV) > c.raio) continue;
      if (c.cobre(u, v, i, j)) return true;
    }
    return false;
  }

  /** Quanto o piso da cidade fica acima da terra em (x, z) da cena. */
  sobeEm(x: number, z: number): number {
    for (const c of this.cidades.values()) {
      const e = c.grupo.matrix.elements;
      const { meio, raio } = c;
      const cx = e[0] * meio.x + e[4] * meio.y + e[8] * meio.z + e[12];
      const cz = e[2] * meio.x + e[6] * meio.y + e[10] * meio.z + e[14];
      if ((cx - x) ** 2 + (cz - z) ** 2 > raio * raio) continue;
      const [u, v] = naMalha(c.malha, ...this.chao.noMapa(x, z));
      const [i, j] = quarteiraoDe(u, v);
      const [du, dv] = [Math.abs(u - i * QU), Math.abs(v - j * QV)];
      if (du < MU && dv < MV) {
        if (c.quadras.has(codigo(i, j))) return TERRENO;
        continue;
      }
      const [frente, fundo, direita, esquerda] = ruasEmVolta(i, j);
      const nela = dv >= MV ? (v > j * QV ? frente : fundo) : u > i * QU ? direita : esquerda;
      if (!c.ruas.has(nela)) {
        if (c.cobre(u, v, i, j)) return PASSEIO;
        continue;
      }
      return du > QU / 2 - MEIO_FIO || dv > QV / 2 - MEIO_FIO ? RUA : PASSEIO;
    }
    return 0;
  }

  /** Árvores e bancos, onde não há construção: `dados` com `campos` números, x e z (do mapa) em 1 e 2. */
  plantar(dados: Float32Array, campos: number, raio: (o: number) => number): void {
    for (const c of this.cidades.values()) {
      const casas = new Map<number, number[]>();
      for (let o = 0; o < dados.length; o += campos) {
        const r = raio(o);
        if (!r) continue;
        const [u, v] = naMalha(c.malha, dados[o + 1], dados[o + 2]);
        const q = codigo(...quarteiraoDe(u, v));
        if (!c.quadras.has(q)) continue;
        const l = casas.get(q);
        if (l) l.push(u, v, r);
        else casas.set(q, [u, v, r]);
      }
      c.plantar((u, v, folga) => {
        const l = casas.get(codigo(...quarteiraoDe(u, v)));
        if (l)
          for (let k = 0; k < l.length; k += 3)
            if (Math.hypot(l[k] - u, l[k + 1] - v) < l[k + 2] + folga) return true;
        return false;
      });
    }
  }
}
