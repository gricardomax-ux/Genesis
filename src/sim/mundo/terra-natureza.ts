/**
 * Árvores com fruta, pedras e cavernas da Terra. Cada quadrado de mato só entra na simulação quando
 * alguém procura algo ali, e fica guardado na ordem em que apareceu.
 */
import type { DadosCenario } from '../../shared/tipos';
import { ALTURA, type Terra } from '../../terra/dados';
import {
  CAMPOS_PLANTA,
  caverna,
  daFruta,
  LADO,
  LADO_CAVERNA,
  larguraQuadro,
  Planta,
  sortearPlantas,
} from '../../terra/plantas';
import { dist2, leste } from './geo';
import { CRESCIMENTO_ESTACAO, TipoFonte } from './recursos';
import { estacaoNoLugar } from './terra-lugar';

interface Quadro {
  /** Primeira e última (fora) fonte de comida e pedra do quadrado. */
  a: number;
  b: number;
  pa: number;
  pb: number;
  x: number;
  z: number;
  clima: number;
  cheio: boolean;
}

export interface FotoNatureza {
  quadros: number[];
  cavernas: number[];
  frutos: Float32Array;
}

const chaveDe = (i: number, j: number) => (j + 1000) * 100000 + i + 50000;
/** Identidade de cada planta: o quadrado dela e o lugar na lista dele. */
export const chaveDaPlanta = (i: number, j: number, n: number) => chaveDe(i, j) * 128 + n;
const deChave = (c: number): [number, number] => [(c % 100000) - 50000, Math.floor(c / 100000) - 1000];

/** Lista de números que cresce sozinha. */
function crescer(a: Float32Array<ArrayBuffer>, precisa: number): Float32Array<ArrayBuffer> {
  if (a.length >= precisa) return a;
  const n = new Float32Array(Math.max(precisa, a.length * 2));
  n.set(a);
  return n;
}

export class NaturezaTerra {
  quantidade = 0;
  tipo = new Uint8Array(1024);
  x = new Float32Array(1024);
  z = new Float32Array(1024);
  frutos = new Float32Array(1024);
  maximo = new Float32Array(1024);
  taxa = new Float32Array(1024);
  /** Desenho da planta de cada fonte: tamanho e giro. */
  private desenho = new Float32Array(2048);
  private planta = new Uint8Array(1024);
  /** Qual planta é cada fonte: cortada, não dá mais fruta. */
  private chave = new Float64Array(1024);
  private nPedras = 0;
  private readonly quadros = new Map<number, Quadro>();
  private readonly buscadas = new Set<number>();
  readonly cenario: DadosCenario = {
    arvores: new Float32Array(0),
    pedras: new Float32Array(1024),
    arbustos: new Float32Array(0),
    cavernas: new Float32Array(0),
  };
  private readonly fator: number;

  constructor(
    private readonly terra: Terra,
    abundancia: number,
  ) {
    this.fator = 0.6 + abundancia * 0.8;
  }

  /** Árvore que já está no chão (ou só começou a rebrotar). */
  cortada: (chave: number) => boolean = () => false;
  readonly #plantas = new Map<number, Float32Array>();

  private plantasEm(i: number, j: number): Float32Array {
    const c = chaveDe(i, j);
    let l = this.#plantas.get(c);
    if (!l) {
      if (this.#plantas.size > 3000) this.#plantas.clear();
      this.#plantas.set(c, (l = sortearPlantas(this.terra, i, j)));
    }
    return l;
  }

  /** Chama `f` para cada planta dos quadrados que encostam no círculo: a lista, onde ela começa e a chave. */
  cadaPlanta(
    x: number,
    z: number,
    raio: number,
    f: (l: Float32Array, k: number, chave: number) => void,
  ): void {
    const rx = raio * leste(z);
    const lim = ALTURA / 2 / LADO;
    const j1 = Math.min(lim - 1, Math.floor((z + raio) / LADO));
    for (let j = Math.max(-lim, Math.floor((z - raio) / LADO)); j <= j1; j++) {
      const larg = larguraQuadro(j);
      const i1 = Math.floor((x + rx) / larg);
      for (let i = Math.floor((x - rx) / larg); i <= i1; i++) {
        const l = this.plantasEm(i, j);
        for (let k = 0; k < l.length; k += CAMPOS_PLANTA) f(l, k, chaveDaPlanta(i, j, k / CAMPOS_PLANTA));
      }
    }
  }

  /** Chama `f` para cada quadrado que encosta no círculo, criando os que faltam. */
  private cada(x: number, z: number, raio: number, f: (q: Quadro) => void): void {
    const lim = ALTURA / 2 / LADO;
    const j0 = Math.max(-lim, Math.floor((z - raio) / LADO));
    const j1 = Math.min(lim - 1, Math.floor((z + raio) / LADO));
    const rx = raio * leste(z);
    for (let j = j0; j <= j1; j++) {
      const larg = larguraQuadro(j);
      const i1 = Math.floor((x + rx) / larg);
      for (let i = Math.floor((x - rx) / larg); i <= i1; i++) f(this.quadro(i, j));
    }
  }

  private quadro(i: number, j: number): Quadro {
    const chave = chaveDe(i, j);
    const pronto = this.quadros.get(chave);
    if (pronto) return pronto;
    const s = this.plantasEm(i, j);
    const larg = larguraQuadro(j);
    const [cx, cz] = [(i + 0.5) * larg, (j + 0.5) * LADO];
    const q: Quadro = {
      a: this.quantidade,
      b: 0,
      pa: this.nPedras,
      pb: 0,
      x: cx,
      z: cz,
      clima: this.terra.clima(cx, cz),
      cheio: true,
    };
    for (let k = 0; k < s.length; k += CAMPOS_PLANTA) {
      const planta = s[k + 5];
      if (planta === Planta.Pedra) {
        this.cenario.pedras = crescer(
          this.cenario.pedras as Float32Array<ArrayBuffer>,
          (this.nPedras + 1) * 4,
        );
        this.cenario.pedras.set([s[k], s[k + 2], s[k + 3], s[k + 4]], this.nPedras++ * 4);
      } else if (daFruta(planta, s[k + 6])) this.novaFonte(s, k, chaveDaPlanta(i, j, k / CAMPOS_PLANTA));
    }
    q.b = this.quantidade;
    q.pb = this.nPedras;
    this.quadros.set(chave, q);
    return q;
  }

  private novaFonte(s: Float32Array, k: number, chave: number): void {
    const n = this.quantidade++;
    if (n >= this.tipo.length) {
      for (const c of ['x', 'z', 'frutos', 'maximo', 'taxa'] as const) this[c] = crescer(this[c], n + 1);
      this.desenho = crescer(this.desenho, 2 * n + 2);
      const chaves = new Float64Array(this.x.length);
      chaves.set(this.chave);
      this.chave = chaves;
      for (const c of ['tipo', 'planta'] as const) {
        const maior = new Uint8Array(this.x.length);
        maior.set(this[c]);
        this[c] = maior;
      }
    }
    this.chave[n] = chave;
    const arvore = s[k + 5] !== Planta.Arbusto;
    this.tipo[n] = arvore ? TipoFonte.ArvoreFrutifera : TipoFonte.Arbusto;
    this.x[n] = s[k];
    this.z[n] = s[k + 2];
    this.maximo[n] = this.frutos[n] = arvore ? 12 : 5;
    this.taxa[n] = (arvore ? 6 : 3) * this.fator;
    this.planta[n] = s[k + 5];
    this.desenho[2 * n] = s[k + 3];
    this.desenho[2 * n + 1] = s[k + 4];
  }

  readonly grade = {
    maisProximo: (x: number, z: number, raio: number, filtro?: (i: number) => boolean): number => {
      let melhor = -1;
      let d2m = raio * raio;
      this.cada(x, z, raio, (q) => {
        for (let i = q.a; i < q.b; i++) {
          const d2 = dist2(this.x[i], this.z[i], x, z);
          if (d2 < d2m && (!filtro || filtro(i))) [melhor, d2m] = [i, d2];
        }
      });
      return melhor;
    },
  };

  readonly gradePedras = {
    maisProximo: (x: number, z: number, raio: number, filtro?: (i: number) => boolean): number => {
      let melhor = -1;
      let d2m = raio * raio;
      this.cada(x, z, raio, (q) => {
        const p = this.cenario.pedras;
        for (let i = q.pa; i < q.pb; i++) {
          const d2 = dist2(p[i * 4], p[i * 4 + 1], x, z);
          if (d2 < d2m && (!filtro || filtro(i))) [melhor, d2m] = [i, d2];
        }
      });
      return melhor;
    },
  };

  maisProximaComFruta(x: number, z: number, raio: number): number {
    return this.grade.maisProximo(x, z, raio, (i) => this.frutos[i] >= 1 && !this.cortada(this.chave[i]));
  }

  emVolta(x: number, z: number, raio: number, comTaxa: boolean): number {
    let s = 0;
    this.cada(x, z, raio, (q) => {
      for (let i = q.a; i < q.b; i++)
        if (dist2(this.x[i], this.z[i], x, z) < raio * raio && !this.cortada(this.chave[i]))
          s += this.frutos[i] + (comTaxa ? this.taxa[i] : 0);
    });
    return s;
  }

  encher(x: number, z: number, raio: number): void {
    this.cada(x, z, raio, (q) => {
      for (let i = q.a; i < q.b; i++)
        if (dist2(this.x[i], this.z[i], x, z) < raio * raio) this.frutos[i] = this.maximo[i];
    });
  }

  /** Alguém tirou ou pôs frutas à mão: o quadrado volta a crescer. */
  mexeu(i: number): void {
    const j = Math.floor(this.z[i] / LADO);
    this.quadro(Math.floor(this.x[i] / larguraQuadro(j)), j).cheio = false;
  }

  /** `estacao` é a do hemisfério norte; cada quadrado cresce conforme a estação de lá. */
  crescer(dias: number, estacao: string, tempo: (x: number, z: number) => number = () => 1): void {
    for (const q of this.quadros.values()) {
      if (q.cheio) continue;
      const m =
        (CRESCIMENTO_ESTACAO[estacaoNoLugar(estacao, q.clima, q.z)] ?? 1) *
        tempo(this.x[q.a], this.z[q.a]) *
        dias;
      let cheio = true;
      for (let i = q.a; i < q.b; i++) {
        const f = this.frutos[i] + this.taxa[i] * m;
        if (f >= this.maximo[i]) this.frutos[i] = this.maximo[i];
        else {
          this.frutos[i] = f;
          cheio = false;
        }
      }
      q.cheio = cheio;
    }
  }

  /** [x, z, tamanho, giro, planta, nível de 0 a 1] das fontes com fruta em volta do ponto, para a tela. */
  frutasPerto(x: number, z: number, raio: number): Float32Array {
    const s: number[] = [];
    this.cada(x, z, raio, (q) => {
      for (let i = q.a; i < q.b; i++) {
        if (this.cortada(this.chave[i])) continue;
        s.push(
          this.x[i],
          this.z[i],
          this.desenho[2 * i],
          this.desenho[2 * i + 1],
          this.planta[i],
          this.frutos[i] / this.maximo[i],
        );
      }
    });
    return Float32Array.from(s);
  }

  /** Procura cavernas em volta e guarda as novas em `cenario.cavernas`. */
  buscarCavernas(x: number, z: number, raio: number): void {
    const rx = raio * leste(z);
    const j1 = Math.floor((z + raio) / LADO_CAVERNA);
    for (let j = Math.floor((z - raio) / LADO_CAVERNA); j <= j1; j++) {
      const larg = larguraQuadro(j, LADO_CAVERNA);
      const i1 = Math.floor((x + rx) / larg);
      for (let i = Math.floor((x - rx) / larg); i <= i1; i++) this.buscarCaverna(chaveDe(i, j));
    }
  }

  private buscarCaverna(chave: number): void {
    if (this.buscadas.has(chave)) return;
    this.buscadas.add(chave);
    const c = caverna(this.terra, ...deChave(chave));
    if (c) this.cenario.cavernas = Float32Array.from([...this.cenario.cavernas, ...c]);
  }

  /** Árvore de verdade mais perto do ponto, até `raio`. */
  arvorePerto(x: number, z: number, raio: number): [number, number] | null {
    let r: [number, number] | null = null;
    let d2m = raio * raio;
    this.cadaPlanta(x, z, raio, (l, k, chave) => {
      if (l[k + 5] > Planta.Acacia) return;
      const d2 = dist2(l[k], l[k + 2], x, z);
      if (d2 < d2m && !this.cortada(chave)) [r, d2m] = [[l[k], l[k + 2]], d2];
    });
    return r;
  }

  foto(): FotoNatureza {
    return {
      quadros: [...this.quadros.keys()],
      cavernas: [...this.buscadas],
      frutos: this.frutos.slice(0, this.quantidade),
    };
  }

  restaurar(f: FotoNatureza): void {
    this.quadros.clear();
    this.buscadas.clear();
    this.quantidade = this.nPedras = 0;
    this.cenario.cavernas = new Float32Array(0);
    for (const c of f.quadros) this.quadro(...deChave(c));
    for (const c of f.cavernas) this.buscarCaverna(c);
    this.frutos.set(f.frutos.subarray(0, this.quantidade));
    for (const q of this.quadros.values()) q.cheio = false;
  }
}
