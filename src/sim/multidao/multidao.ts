import type { Plano } from '../../shared/plano';
import { CONHECIMENTOS, PALAVRAS } from '../cultura/conhecimentos';
import type { Pessoas } from '../pessoas/pessoas';
import { arrumarFichas, type Colunas, colunas, type Ficha } from './ficha';

/** Uma construção guardada enquanto o povo dela vive longe da câmera. */
export interface ObraGuardada {
  tipo: number;
  x: number;
  z: number;
  valor: number;
  rot: number;
  uid: number;
  aux: number;
  acabamento: number;
  dano: number;
  plano?: Plano;
  itens?: number[];
}

/** Um povo que vive longe da câmera. As pessoas dele são registros da Multidao. */
export interface Resumo {
  gente: number[];
  /** Desde quando vive em resumo, e até quando a vida dele já foi contada. */
  desde: number;
  ultimo: number;
  /** Jeito de ser médio do povo e o quanto as pessoas variam. */
  tracos: number[];
  desvio: number;
  /** Crença → força média entre os adultos. */
  crencas: Record<number, number>;
  pele: [number, number, number];
  /** O quanto sobra comida: 0 passa fome, 1 come bem. */
  fartura: number;
  felicidade: number;
  /** As construções, ou null enquanto elas seguem de pé no mundo. */
  obras: ObraGuardada[] | null;
  /** O que o povo ergueu desde que as construções foram guardadas (tipos). */
  fazer: number[];
}

const COLUNAS = {
  uid: Uint32Array,
  grupo: Int32Array,
  sexo: Uint8Array,
  /** Tempo do mundo em que nasceu (pode ser antes do começo). */
  nasc: Float64Array,
  mae: Uint32Array,
  pai: Uint32Array,
  par: Uint32Array,
  ultimoParto: Float64Array,
  /** Quando o bebê nasce (0 = não está grávida), e de quem é. */
  parto: Float64Array,
  paiBebe: Uint32Array,
  /** Conhecimentos, um por bit, em PALAVRAS números por pessoa. */
  sabe: Uint32Array,
  /** Costumes que segue e que recusa, de que vive (bem + 1) e quantas contas tem. */
  segue: Uint32Array,
  recusa: Uint32Array,
  oficio: Uint8Array,
  contas: Uint16Array,
} as const;
type Nome = keyof typeof COLUNAS;
const NOMES = Object.keys(COLUNAS) as Nome[];
/** Quantos números cada pessoa ocupa na coluna. */
const largura = (k: Nome) => (k === 'sabe' ? PALAVRAS : 1);

/**
 * A gente que vive longe da câmera. Cada pessoa continua existindo, com idade, família e o que sabe,
 * em poucos números. Quem já foi visto tem também a ficha inteira; os outros ganham nome e jeito
 * quando o jogador chega perto.
 */
export class Multidao {
  usados = 0;
  total = 0;
  private cap = 1024;
  private livres: number[] = [];
  uid = new Uint32Array(this.cap);
  grupo = new Int32Array(this.cap);
  sexo = new Uint8Array(this.cap);
  nasc = new Float64Array(this.cap);
  mae = new Uint32Array(this.cap);
  pai = new Uint32Array(this.cap);
  par = new Uint32Array(this.cap);
  ultimoParto = new Float64Array(this.cap);
  parto = new Float64Array(this.cap);
  paiBebe = new Uint32Array(this.cap);
  sabe = new Uint32Array(this.cap * PALAVRAS);
  segue = new Uint32Array(this.cap);
  recusa = new Uint32Array(this.cap);
  oficio = new Uint8Array(this.cap);
  contas = new Uint16Array(this.cap);
  fichas: (Ficha | null)[] = [];
  readonly resumos = new Map<number, Resumo>();
  readonly #porUid = new Map<number, number>();

  /** Abre um registro para alguém do povo g. */
  criar(uid: number, g: number, sexo: number, nasc: number): number {
    let r = this.livres.pop();
    if (r === undefined) {
      if (this.usados === this.cap) this.crescer(this.cap * 2);
      r = this.usados++;
    }
    this.uid[r] = uid;
    this.grupo[r] = g;
    this.sexo[r] = sexo;
    this.nasc[r] = nasc;
    this.mae[r] = this.pai[r] = this.par[r] = this.paiBebe[r] = 0;
    this.sabe.fill(0, r * PALAVRAS, (r + 1) * PALAVRAS);
    this.segue[r] = this.recusa[r] = this.oficio[r] = this.contas[r] = 0;
    this.ultimoParto[r] = -1e9;
    this.parto[r] = 0;
    this.fichas[r] = null;
    this.#porUid.set(uid, r);
    this.resumos.get(g)!.gente.push(r);
    this.total++;
    return r;
  }

  /** Fecha o registro r (a pessoa morreu, ou voltou a viver por inteiro). */
  fechar(r: number): void {
    this.#porUid.delete(this.uid[r]);
    const l = this.resumos.get(this.grupo[r])?.gente;
    const k = l ? l.indexOf(r) : -1;
    if (k >= 0) {
      l![k] = l![l!.length - 1];
      l!.pop();
    }
    this.uid[r] = 0;
    this.fichas[r] = null;
    this.livres.push(r);
    this.total--;
  }

  mudarDeGrupo(r: number, g: number): void {
    const l = this.resumos.get(this.grupo[r])!.gente;
    l.splice(l.indexOf(r), 1);
    this.grupo[r] = g;
    this.resumos.get(g)!.gente.push(r);
  }

  /** Quem está no registro r sabe k? */
  sabeDe(r: number, k: number): boolean {
    return (this.sabe[r * PALAVRAS + (k >> 5)] & (1 << (k & 31))) !== 0;
  }

  aprender(r: number, k: number): void {
    this.sabe[r * PALAVRAS + (k >> 5)] |= 1 << (k & 31);
  }

  /** Tudo o que é preciso saber antes de k, o registro r já sabe? */
  podeAprender(r: number, k: number): boolean {
    for (const q of CONHECIMENTOS[k].requer) if (!this.sabeDe(r, q)) return false;
    return true;
  }

  /** O que a pessoa i sabe passa para o registro r. */
  guardarSaber(r: number, p: Pessoas, i: number): void {
    for (let w = 0; w < PALAVRAS; w++) this.sabe[r * PALAVRAS + w] = p.conheceBits[i * PALAVRAS + w];
  }

  /** O registro r passa a saber tudo o que o registro `de` sabe. */
  copiarSaber(r: number, de: number): void {
    this.sabe.copyWithin(r * PALAVRAS, de * PALAVRAS, (de + 1) * PALAVRAS);
  }

  /** O registro de quem tem este uid, ou -1. */
  registro(uid: number): number {
    return uid ? (this.#porUid.get(uid) ?? -1) : -1;
  }

  tamanho(g: number): number {
    return this.resumos.get(g)?.gente.length ?? 0;
  }

  private crescer(cap: number): void {
    for (const k of NOMES) {
      const novo = new COLUNAS[k](cap * largura(k));
      novo.set(this[k].subarray(0, this.usados * largura(k)));
      (this as unknown as Record<Nome, unknown>)[k] = novo;
    }
    this.cap = cap;
  }

  /** O que vai para o mundo salvo. */
  foto(p: Pessoas): Record<string, unknown> {
    const f: Record<string, unknown> = {
      usados: this.usados,
      total: this.total,
      livres: this.livres,
      fichas: this.fichas,
      resumos: this.resumos,
      colunas: colunas(p),
    };
    for (const k of NOMES) f[k] = this[k].slice(0, this.usados * largura(k));
    return f;
  }

  restaurar(f: Record<string, unknown>, p: Pessoas): void {
    this.usados = f.usados as number;
    this.total = f.total as number;
    this.livres = f.livres as number[];
    this.fichas = f.fichas as (Ficha | null)[];
    this.cap = Math.max(1024, this.usados * 2);
    this.resumos.clear();
    for (const [g, r] of f.resumos as Map<number, Resumo>) this.resumos.set(g, r);
    for (const k of NOMES) {
      const l = largura(k);
      const novo = new COLUNAS[k](this.cap * l);
      const v = f[k] as Uint32Array | undefined;
      // Um mundo de quando havia menos a saber guardava menos números por pessoa.
      const antes = v && this.usados ? v.length / this.usados : l;
      if (v && antes === l) novo.set(v);
      else if (v)
        for (let r = 0; r < this.usados; r++)
          novo.set(v.subarray(r * antes, r * antes + Math.min(antes, l)), r * l);
      (this as unknown as Record<Nome, unknown>)[k] = novo;
    }
    arrumarFichas(p, f.colunas as Colunas, this.fichas);
    this.#porUid.clear();
    for (let r = 0; r < this.usados; r++) if (this.uid[r]) this.#porUid.set(this.uid[r], r);
  }
}
