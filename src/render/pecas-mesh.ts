/**
 * Desenha as construções peça por peça. De perto, cada vara, pedra e feixe de palha é uma cópia da peça
 * no lugar que o plano diz; de longe, a mesma casa com poucas peças lisas.
 */
import * as THREE from 'three';
import { M } from '../shared/materiais';
import {
  alturaDaChamine,
  bocaDaChamine,
  BRANCO,
  cumeDo,
  ESCURO,
  Fogo,
  Forma,
  Parede,
  Parte,
  Pc,
  type Peca,
  pecasDe,
  type Plano,
  raioDoPlano,
  Telhado,
  TINTAS,
} from '../shared/plano';
import { indexar } from './malha-leve';
import { Tx } from './materiais';
import { sorte } from './pecas';
import { geometriasDasPecas } from './pecas-geo';
import { DETALHE, Olhar } from './peneira';
import { materialNatural } from './texturas';

/** Até onde (m) as construções aparecem com todas as peças, e quantas ao mesmo tempo. */
const PERTO = 65;
const MAX_DETALHE = 14;

/** Uma construção na cena. */
export interface Casa {
  tipo: number;
  plano: Plano;
  x: number;
  y: number;
  z: number;
  rot: number;
  /** Até onde a obra foi (99 = pronta). */
  feito: number;
  dano: number;
  /** Lugar dela na lista de construções da simulação. */
  lugar: number;
}

/** As cópias de uma peça, com o tamanho da lista crescendo quando preciso. */
class Lote {
  readonly malha: THREE.InstancedMesh;
  private cabem = 0;
  private tam!: THREE.InstancedBufferAttribute;
  private mais!: THREE.InstancedBufferAttribute;
  private cor!: THREE.InstancedBufferAttribute;
  n = 0;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.malha = new THREE.InstancedMesh(indexar(geo), mat, 0);
    this.malha.frustumCulled = false;
    this.crescer(32);
  }

  private crescer(n: number): void {
    const antes = this.cabem ? [this.malha.instanceMatrix, this.tam, this.mais, this.cor] : [];
    // Solta da placa de vídeo o que era menor.
    this.malha.geometry.dispose();
    this.malha.dispose();
    this.cabem = n;
    const novo = (q: number, k: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * q), q);
      if (antes[k]) a.array.set(antes[k].array);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.malha.instanceMatrix = novo(16, 0);
    this.malha.geometry.setAttribute('iTam', (this.tam = novo(4, 1)));
    this.malha.geometry.setAttribute('iMais', (this.mais = novo(4, 2)));
    this.malha.instanceColor = this.cor = novo(3, 3);
  }

  somar(g: Copias): void {
    if (this.n + g.n > this.cabem) this.crescer(Math.max(this.n + g.n, this.cabem * 2));
    (this.malha.instanceMatrix.array as Float32Array).set(g.matriz, this.n * 16);
    (this.tam.array as Float32Array).set(g.tam, this.n * 4);
    (this.mais.array as Float32Array).set(g.mais, this.n * 4);
    (this.cor.array as Float32Array).set(g.cor, this.n * 3);
    this.n += g.n;
  }

  enviar(): void {
    this.malha.count = this.n;
    this.malha.visible = this.n > 0;
    if (!this.n) return;
    for (const a of [this.malha.instanceMatrix, this.tam, this.mais, this.cor]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/** As cópias de uma peça numa construção, já prontas para a placa de vídeo. */
interface Copias {
  n: number;
  matriz: Float32Array;
  tam: Float32Array;
  mais: Float32Array;
  cor: Float32Array;
}

/** Cor e textura de cada cobertura, por material (ver M). */
const COBRE: Record<number, [THREE.Color, Tx]> = {
  [M.Galho]: [new THREE.Color('#84684b'), Tx.Tranca],
  [M.Casca]: [new THREE.Color('#896a4d'), Tx.Casca],
  [M.Folha]: [new THREE.Color('#8b9555'), Tx.Folhas],
  [M.Palha]: [new THREE.Color('#c8a565'), Tx.Palha],
  [M.Pele]: [new THREE.Color('#a67c55'), Tx.Couro],
  [M.Barro]: [new THREE.Color('#a37b55'), Tx.Barro],
  [M.Tronco]: [new THREE.Color('#a3744a'), Tx.Madeira],
};
const PAREDE: Record<number, [THREE.Color, Tx]> = {
  [Parede.Tranca]: [new THREE.Color('#8a6844'), Tx.Tranca],
  [Parede.Barro]: [new THREE.Color('#b8956c'), Tx.Barro],
  [Parede.Pedra]: [new THREE.Color('#8f887b'), Tx.Pedra],
  [Parede.Tronco]: [new THREE.Color('#7d5b3e'), Tx.Casca],
  [Parede.Pele]: [new THREE.Color('#9a7350'), Tx.Couro],
  [Parede.Palha]: [new THREE.Color('#c4a060'), Tx.Palha],
  [Parede.Tijolo]: [new THREE.Color('#a4634a'), Tx.Tijolo],
};
const TINTA = TINTAS.map((c) => new THREE.Color(c));
/** Tons de barro: cada um tira a terra de um lugar. */
const TONS = ['#ffffff', '#f2e2cc', '#ead6c4', '#fff1dc', '#e2cfc0', '#f7e6da'].map(
  (c) => new THREE.Color(c),
);
const VELHO = new THREE.Color('#6f6658');
const SEM_COR = new THREE.Color('#ffffff');
const COBERTURAS = new Set([Pc.Agua, Pc.Cone, Pc.Lona, Pc.Cumeeira]);
const PAREDES = new Set([Pc.Tranca, Pc.Barro, Pc.Pedras, Pc.Troncos, Pc.Pele, Pc.Palha, Pc.Liso]);
const EIXO = new THREE.Vector3(0, 1, 0);
const LADO = new THREE.Vector3(1, 0, 0);

const chave = (c: Casa, longe: boolean) =>
  `${longe ? 'l' : 'p'}${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)},${c.rot.toFixed(3)},${c.feito.toFixed(2)},${Math.floor(c.dano * 8)}`;

export class PecasMesh {
  readonly grupo = new THREE.Group();
  private readonly lotes: Lote[];
  private casas: Casa[] = [];
  /** As prontas que ficam sobre estacas. */
  private altas: Casa[] = [];
  private readonly olho = new Olhar();
  private mudou = false;
  /** Contas já feitas, por plano: só refaz a construção que mudou. */
  private guardadas = new Map<string, Map<Pc, Copias>>();
  private readonly pecas = new WeakMap<Plano, [Peca[] | null, Peca[] | null]>();

  constructor() {
    const mat = (molde: 'placa' | 'volta', furos: boolean) =>
      materialNatural({ side: THREE.DoubleSide }, 'pedra', { molde, furos });
    const mats = {
      placa: mat('placa', false),
      volta: mat('volta', false),
      placaF: mat('placa', true),
      voltaF: mat('volta', true),
    };
    this.lotes = geometriasDasPecas().map(({ geo, molde }, pc) => {
      const furos = pc === Pc.Agua || pc === Pc.Cone || pc === Pc.Lona;
      const l = new Lote(geo, mats[furos ? (`${molde}F` as const) : molde]);
      this.grupo.add(l.malha);
      return l;
    });
  }

  receber(casas: Casa[]): void {
    this.casas = casas;
    this.altas = casas.filter((c) => c.plano.piso >= 0.3 && c.feito >= 90);
    this.mudou = true;
  }

  /** Altura do piso de quem está dentro de uma casa sobre estacas, em (x, z). */
  pisoEm(x: number, z: number): number {
    for (const c of this.altas) {
      const [dx, dz] = [x - c.x, z - c.z];
      if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
      const [sen, cos] = [Math.sin(c.rot), Math.cos(c.rot)];
      const [l, f] = [dx * cos - dz * sen, dx * sen + dz * cos];
      const dentro =
        c.plano.forma === Forma.Reta
          ? Math.abs(l) < c.plano.larg / 2 && Math.abs(f) < c.plano.fundo / 2
          : Math.hypot(l, f) < c.plano.larg / 2;
      if (dentro) return c.y + c.plano.piso + 0.1;
    }
    return -Infinity;
  }

  /** A construção que o raio do toque atinge primeiro (o lugar dela na lista), ou -1. */
  tocada(raio: THREE.Ray): number {
    const caixa = new THREE.Box3();
    const onde = new THREE.Vector3();
    let melhor = -1;
    let menor = Infinity;
    for (const c of this.casas) {
      const r = Math.max(c.plano.larg, c.plano.fundo) * 0.45;
      caixa.min.set(c.x - r, c.y, c.z - r);
      caixa.max.set(c.x + r, c.y + cumeDo(c.plano), c.z + r);
      if (!raio.intersectBox(caixa, onde)) continue;
      const d = onde.distanceTo(raio.origin);
      if (d < menor) [menor, melhor] = [d, c.lugar];
    }
    return menor < 400 ? melhor : -1;
  }

  atualizar(quem: THREE.Camera, noite: number, fumaca: number[]): void {
    const camera = quem.position;
    for (const c of this.casas) {
      const p = c.plano;
      if (!p.fogo || c.feito < 90 || noite < 0.25 || fumaca.length > 80) continue;
      if ((c.x - camera.x) ** 2 + (c.z - camera.z) ** 2 > 80 * 80) continue;
      const [bx, bz] = p.fogo === Fogo.Chamine ? bocaDaChamine(p) : [0, 0];
      const [sen, cos] = [Math.sin(c.rot), Math.cos(c.rot)];
      const y = c.y + (p.fogo === Fogo.Chamine ? alturaDaChamine(p) : cumeDo(p));
      fumaca.push(c.x + bx * cos + bz * sen, y + 0.1, c.z - bx * sen + bz * cos);
    }
    quem.updateMatrixWorld();
    if (!this.olho.mudou(quem, this.grupo.matrixWorld, this.mudou)) return;
    this.mudou = false;
    const ordem: { c: Casa; d: number }[] = [];
    for (const c of this.casas) {
      const alto = cumeDo(c.plano) / 2;
      const raio = raioDoPlano(c.plano);
      const d = this.olho.ve(c.x, c.y + alto, c.z, Math.hypot(raio, alto) + 1);
      if (d >= 0) ordem.push({ c, d: d - raio });
    }
    ordem.sort((a, b) => a.d - b.d);
    for (const l of this.lotes) l.n = 0;
    const agora = new Map<string, Map<Pc, Copias>>();
    ordem.forEach(({ c, d }, k) => {
      const longe = d > PERTO * DETALHE.valor || k >= MAX_DETALHE * DETALHE.valor;
      const nome = chave(c, longe) + c.plano.semente;
      const antiga = this.guardadas.get(nome);
      const g = antiga && planoDas.get(antiga) === c.plano ? antiga : this.montar(c, longe);
      agora.set(nome, g);
      for (const [pc, v] of g) this.lotes[pc].somar(v);
    });
    this.guardadas = agora;
    for (const l of this.lotes) l.enviar();
  }

  private listaDe(c: Casa, longe: boolean): Peca[] {
    let v = this.pecas.get(c.plano);
    if (!v) this.pecas.set(c.plano, (v = [null, null]));
    return (v[longe ? 1 : 0] ??= pecasDe(c.plano, c.tipo, longe));
  }

  private montar(c: Casa, longe: boolean): Map<Pc, Copias> {
    const { feito, plano } = c;
    const pronta = feito > 90;
    const barreada = plano.parede === Parede.Barro;
    const lista = this.listaDe(c, longe).filter(
      (q) => q.de < feito && !(barreada && pronta && q.pc === Pc.Tranca && q.m === Parede.Barro),
    );
    const quantas = new Map<Pc, number>();
    for (const q of lista) quantas.set(q.pc, (quantas.get(q.pc) ?? 0) + 1);
    const g = new Map<Pc, Copias>();
    const base = new THREE.Matrix4().makeRotationY(c.rot).setPosition(c.x, c.y, c.z);
    const [m, q1, q2, p, s] = [
      new THREE.Matrix4(),
      new THREE.Quaternion(),
      new THREE.Quaternion(),
      new THREE.Vector3(),
      new THREE.Vector3(1, 1, 1),
    ];
    const cor = new THREE.Color();
    const velho = Math.min(0.75, c.dano * 0.55);
    const tom = TONS[plano.semente % TONS.length];
    for (const q of lista) {
      let v = g.get(q.pc);
      if (!v) {
        const n = quantas.get(q.pc)!;
        v = {
          n: 0,
          matriz: new Float32Array(n * 16),
          tam: new Float32Array(n * 4),
          mais: new Float32Array(n * 4),
          cor: new Float32Array(n * 3),
        };
        g.set(q.pc, v);
      }
      const k = v.n++;
      p.set(q.x, q.y, q.z);
      if (q.ate) {
        s.set(q.ate[0] - q.x, q.ate[1] - q.y, q.ate[2] - q.z).normalize();
        q1.setFromUnitVectors(EIXO, s).multiply(q2.setFromAxisAngle(EIXO, q.n * 2.4));
      } else {
        q1.setFromAxisAngle(EIXO, q.giro);
        if (q.tombo) q1.multiply(q2.setFromAxisAngle(LADO, -q.tombo));
      }
      m.compose(p, q1, s.set(1, 1, 1))
        .premultiply(base)
        .toArray(v.matriz, k * 16);
      // A parede que está sendo feita cresce do chão para cima.
      const cresce = PAREDES.has(q.pc) && feito < q.fim ? Math.max(0.12, (feito - q.de) / (q.fim - q.de)) : 1;
      v.tam.set([q.larg, q.alto * cresce, q.fundo, q.curva], k * 4);
      let tx = -1;
      let furo = 0;
      const varia = 0.93 + sorte(q.n + plano.semente) * 0.14;
      if (q.tinta === ESCURO) cor.set('#1d140d');
      else if (q.tinta === BRANCO) cor.setRGB(1.75, 1.75, 1.75);
      else if (q.tinta >= 0) cor.copy(TINTA[q.tinta]);
      else if (q.pc === Pc.Asa) cor.set('#8a5f3a');
      else if (
        COBERTURAS.has(q.pc) ||
        q.pc === Pc.LisoCone ||
        (q.pc === Pc.Liso &&
          q.parte === Parte.Cobrir &&
          !(plano.telhado === Telhado.Reto && q.m === (Parede.Barro as number)))
      ) {
        const [w, t] = COBRE[q.m] ?? COBRE[M.Palha];
        cor.copy(w).lerp(VELHO, velho).multiplyScalar(varia);
        tx = t;
        furo = Math.max(0, c.dano - 0.6) * 0.22;
      } else if (q.pc === Pc.Liso) {
        const [w, t] = PAREDE[q.m] ?? PAREDE[Parede.Tranca];
        cor.copy(w);
        if (q.m === Parede.Barro) cor.multiply(tom);
        tx = t;
      } else {
        cor.copy(q.pc === Pc.Barro ? tom : SEM_COR).multiplyScalar(varia);
      }
      v.cor.set([cor.r, cor.g, cor.b], k * 3);
      v.mais.set([q.topo, q.queda, tx, furo], k * 4);
    }
    planoDas.set(g, plano);
    return g;
  }
}
/** De que plano saiu cada conta guardada (dois planos podem calhar com a mesma chave). */
const planoDas = new WeakMap<Map<Pc, Copias>, Plano>();
