import { MAX_PESSOAS } from '../constantes';
import type { Aparencia } from './aparencia';

/** Ações possíveis no marco 2 (a lista cresce no marco 3). */
export const enum Acao {
  Descansar = 0,
  Vagar = 1,
  Comer = 2,
  Forragear = 3,
  Beber = 4,
  Dormir = 5,
}

/** Fase da ação: indo até o lugar, ou fazendo a ação lá. */
export const enum Fase {
  Indo = 0,
  Fazendo = 1,
  Livre = 2,
}

/** Estado visual enviado à tela. */
export const enum Visual {
  Parado = 0,
  Andando = 1,
  Dormindo = 2,
  Agachado = 3,
}

/**
 * Armazena todas as pessoas em "estrutura de arrays" (arrays tipados por campo).
 * O índice no array é o "espaço" da pessoa; `uid` identifica a pessoa de forma única,
 * mesmo quando um espaço é reaproveitado depois de uma morte.
 */
export class Pessoas {
  readonly cap = MAX_PESSOAS;
  /** Quantos espaços já foram usados (os vivos estão em [0, usados)). */
  usados = 0;
  vivos = 0;
  private proximoUid = 1;

  readonly vivo = new Uint8Array(this.cap);
  readonly uid = new Uint32Array(this.cap);
  readonly sexo = new Uint8Array(this.cap); // 0 = mulher, 1 = homem
  readonly idade = new Float32Array(this.cap); // anos
  readonly bando = new Int16Array(this.cap);

  // Posição e movimento.
  readonly x = new Float32Array(this.cap);
  readonly z = new Float32Array(this.cap);
  readonly rumo = new Float32Array(this.cap);
  readonly alvoX = new Float32Array(this.cap);
  readonly alvoZ = new Float32Array(this.cap);
  readonly velocidade = new Float32Array(this.cap);
  readonly desvio = new Int8Array(this.cap);
  readonly travado = new Float32Array(this.cap);
  readonly distAnterior = new Float32Array(this.cap);
  readonly visual = new Uint8Array(this.cap);

  // Necessidades: 100 = totalmente satisfeita, 0 = crítica.
  readonly comida = new Float32Array(this.cap);
  readonly agua = new Float32Array(this.cap);
  readonly energia = new Float32Array(this.cap);
  readonly saude = new Float32Array(this.cap);

  // Ação atual.
  readonly acao = new Uint8Array(this.cap);
  readonly fase = new Uint8Array(this.cap);
  readonly timer = new Float32Array(this.cap);
  readonly alvoRecurso = new Int32Array(this.cap);
  readonly proximaDecisao = new Uint32Array(this.cap);
  /** Último lugar onde a pessoa tentou chegar e não conseguiu (para evitar insistir). */
  readonly falhaX = new Float32Array(this.cap).fill(1e9);
  readonly falhaZ = new Float32Array(this.cap).fill(1e9);

  // Dados frios.
  readonly nomes: string[] = [];
  readonly aparencias: (Aparencia | null)[] = [];
  readonly causaMorte: string[] = [];

  /** Cria uma pessoa e retorna o seu índice (ou -1 se estiver cheio). */
  criar(dados: {
    nome: string;
    sexo: number;
    idade: number;
    bando: number;
    x: number;
    z: number;
    aparencia: Aparencia;
  }): number {
    let i = -1;
    for (let k = 0; k < this.usados; k++) {
      if (!this.vivo[k]) {
        i = k;
        break;
      }
    }
    if (i < 0) {
      if (this.usados >= this.cap) return -1;
      i = this.usados++;
    }
    this.vivo[i] = 1;
    this.uid[i] = this.proximoUid++;
    this.sexo[i] = dados.sexo;
    this.idade[i] = dados.idade;
    this.bando[i] = dados.bando;
    this.x[i] = this.alvoX[i] = dados.x;
    this.z[i] = this.alvoZ[i] = dados.z;
    this.rumo[i] = 0;
    this.velocidade[i] = 2;
    this.desvio[i] = 0;
    this.travado[i] = 0;
    this.visual[i] = Visual.Parado;
    this.comida[i] = 70 + (i % 7) * 4;
    this.agua[i] = 70 + (i % 5) * 5;
    this.energia[i] = 80 + (i % 3) * 5;
    this.saude[i] = 100;
    this.acao[i] = Acao.Descansar;
    this.fase[i] = Fase.Livre;
    this.timer[i] = 0;
    this.alvoRecurso[i] = -1;
    this.proximaDecisao[i] = i % 20;
    this.falhaX[i] = this.falhaZ[i] = 1e9;
    this.nomes[i] = dados.nome;
    this.aparencias[i] = dados.aparencia;
    this.causaMorte[i] = '';
    this.vivos++;
    return i;
  }

  matar(i: number, causa: string): void {
    if (!this.vivo[i]) return;
    this.vivo[i] = 0;
    this.causaMorte[i] = causa;
    this.vivos--;
  }

  /** Procura o índice atual de uma pessoa pelo uid (ou -1 se morreu). */
  indiceDoUid(uid: number): number {
    for (let i = 0; i < this.usados; i++) if (this.vivo[i] && this.uid[i] === uid) return i;
    return -1;
  }
}
