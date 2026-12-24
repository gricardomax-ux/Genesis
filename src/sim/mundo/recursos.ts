import type { DadosCenario } from '../../shared/tipos';
import { GradeEstatica } from '../espacial';

/** Tipos de fonte de comida coletável. */
export const enum TipoFonte {
  ArvoreFrutifera = 0,
  Arbusto = 1,
}

/** Quanto as frutas crescem em cada estação (multiplicador). */
export const CRESCIMENTO_ESTACAO: Record<string, number> = {
  Primavera: 1.1,
  Verão: 1.4,
  Outono: 0.9,
  Inverno: 0.12,
};

/** Quanto a coleta de raízes e folhas rende em cada estação. */
export const FORRAGEIO_ESTACAO: Record<string, number> = {
  Primavera: 1,
  Verão: 1,
  Outono: 0.9,
  Inverno: 0.7,
};

/**
 * Fontes de comida que se renovam com o tempo.
 * A ordem (árvores frutíferas e depois arbustos com fruta, na ordem do cenário)
 * é a mesma que a tela usa para desenhar as frutas.
 */
export class Recursos {
  readonly tipo: Uint8Array;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly frutos: Float32Array;
  readonly maximo: Float32Array;
  /** Frutos renovados por dia de jogo, em estação neutra. */
  readonly taxa: Float32Array;
  readonly grade: GradeEstatica;

  constructor(cenario: DadosCenario, tamanhoMundo: number, abundancia: number) {
    const tipos: number[] = [];
    const xs: number[] = [];
    const zs: number[] = [];
    const a = cenario.arvores;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] === 1) {
        tipos.push(TipoFonte.ArvoreFrutifera);
        xs.push(a[i]);
        zs.push(a[i + 1]);
      }
    }
    const b = cenario.arbustos;
    for (let i = 0; i < b.length; i += 4) {
      if (b[i + 3] === 1) {
        tipos.push(TipoFonte.Arbusto);
        xs.push(b[i]);
        zs.push(b[i + 1]);
      }
    }
    const n = tipos.length;
    this.tipo = new Uint8Array(tipos);
    this.x = new Float32Array(xs);
    this.z = new Float32Array(zs);
    this.maximo = new Float32Array(n);
    this.taxa = new Float32Array(n);
    this.frutos = new Float32Array(n);
    const fator = 0.6 + abundancia * 0.8;
    for (let i = 0; i < n; i++) {
      const arvore = this.tipo[i] === TipoFonte.ArvoreFrutifera;
      this.maximo[i] = arvore ? 12 : 5;
      this.taxa[i] = (arvore ? 6 : 3) * fator;
      this.frutos[i] = this.maximo[i];
    }
    this.grade = new GradeEstatica(this.x, this.z, tamanhoMundo, 40);
  }

  get quantidade(): number {
    return this.tipo.length;
  }

  /** Renova as frutas. `dias` = fração de dia de jogo passada. */
  crescer(dias: number, estacao: string, noLugar: (x: number, z: number) => number = () => 1): void {
    const clima = noLugar(0, 0);
    const m = (CRESCIMENTO_ESTACAO[estacao] ?? 1) * clima;
    for (let i = 0; i < this.frutos.length; i++) {
      const f = this.frutos[i] + this.taxa[i] * m * dias;
      this.frutos[i] = f > this.maximo[i] ? this.maximo[i] : f;
    }
  }

  /** Alguém tirou ou pôs frutas à mão (só interessa na Terra, onde o mato dorme). */
  mexeu(i: number): void {
    void i;
  }

  /** Carrega de frutas tudo em volta do ponto. */
  encher(x: number, z: number, raio: number): void {
    for (let k = 0; k < this.quantidade; k++)
      if ((this.x[k] - x) ** 2 + (this.z[k] - z) ** 2 < raio * raio) this.frutos[k] = this.maximo[k];
  }

  /** Frutas em volta do ponto, somando ou não o que ainda brota por dia. */
  emVolta(x: number, z: number, raio: number, comTaxa: boolean): number {
    let s = 0;
    for (let k = 0; k < this.quantidade; k++) {
      if ((this.x[k] - x) ** 2 + (this.z[k] - z) ** 2 >= raio * raio) continue;
      s += comTaxa ? this.frutos[k] + this.taxa[k] : this.frutos[k];
    }
    return s;
  }

  /** Fonte mais próxima com pelo menos 1 fruto, ou -1. */
  maisProximaComFruta(x: number, z: number, raio: number): number {
    return this.grade.maisProximo(x, z, raio, (i) => this.frutos[i] >= 1);
  }

  /** Níveis de 0 a 255 para a tela desenhar as frutas. */
  niveis(): Uint8Array {
    const out = new Uint8Array(this.frutos.length);
    for (let i = 0; i < out.length; i++) out[i] = Math.round((this.frutos[i] / this.maximo[i]) * 255);
    return out;
  }
}
