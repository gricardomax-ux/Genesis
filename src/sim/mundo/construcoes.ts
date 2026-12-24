import { dist2 } from './geo';
/** Construções que surgem conforme o que as pessoas fazem. */
export const enum TipoConstrucao {
  Fogueira = 0,
  Abrigo = 1,
  Cabana = 2,
  Cerca = 3,
  Totem = 4,
  Pintura = 5,
  Pilha = 6,
  Corpo = 7,
  Tumulo = 8,
  Roca = 9,
  Curral = 10,
  Casa = 11,
  Celeiro = 12,
}
export const N_TIPOS_CONSTRUCAO = 13;

export const NOMES_CONSTRUCAO = [
  'fogueira',
  'abrigo de galhos',
  'cabana',
  'cerca',
  'totem',
  'pintura na caverna',
  'pilha de comida',
  'corpo',
  'túmulo',
  'roça',
  'curral',
  'casa de barro',
  'celeiro',
];

/** Raio (m) do chão que cada tipo ocupa: tudo isso precisa ser terra seca. */
export const RAIO_CONSTRUCAO = [1.6, 2.6, 3.4, 18.5, 1.4, 1.8, 1.8, 1, 1.3, 4.5, 5, 4.4, 2.4];
/** Raio da cerca em volta do acampamento. */
export const RAIO_CERCA = 18;

/** Comida que cabe numa roça madura. */
export const ROCA_CHEIA = 300;

const CAP = 1200;
/** Campos por construção enviados à tela: tipo, x, z, valor, rotação, grupo. */
export const CAMPOS_CONSTRUCAO = 6;

/**
 * Lista de construções em arrays tipados. `valor` depende do tipo:
 * fogueira = segundos de lenha; pilha e celeiro = comida guardada; corpo = segundos até se decompor.
 */
export class Construcoes {
  readonly ativo = new Uint8Array(CAP);
  readonly tipo = new Uint8Array(CAP);
  readonly x = new Float32Array(CAP);
  readonly z = new Float32Array(CAP);
  readonly grupo = new Int16Array(CAP);
  readonly valor = new Float32Array(CAP);
  readonly rot = new Float32Array(CAP);
  /** uid relacionado (dono do corpo, autor da pintura...). */
  readonly uid = new Uint32Array(CAP);
  /** Valor extra: roça = último cuidado (tempo); pilha = 1 se guardada em potes de cerâmica. */
  readonly aux = new Float32Array(CAP);
  usados = 0;
  /** Muda sempre que algo é criado ou removido (a tela só recebe a lista quando muda). */
  versao = 0;

  criar(tipo: TipoConstrucao, x: number, z: number, grupo: number, valor: number, rot = 0, uid = 0): number {
    let i = -1;
    for (let k = 0; k < this.usados; k++)
      if (!this.ativo[k]) {
        i = k;
        break;
      }
    if (i < 0) {
      if (this.usados >= CAP) return -1;
      i = this.usados++;
    }
    this.ativo[i] = 1;
    this.tipo[i] = tipo;
    this.x[i] = x;
    this.z[i] = z;
    this.grupo[i] = grupo;
    this.valor[i] = valor;
    this.rot[i] = rot;
    this.uid[i] = uid;
    this.aux[i] = 0;
    this.versao++;
    return i;
  }

  remover(i: number): void {
    if (!this.ativo[i]) return;
    this.ativo[i] = 0;
    this.versao++;
  }

  /** Construção ativa mais próxima de um tipo, até `raio`. */
  maisProxima(
    tipo: TipoConstrucao,
    x: number,
    z: number,
    raio: number,
    filtro?: (i: number) => boolean,
  ): number {
    let melhor = -1;
    let d2m = raio * raio;
    for (let i = 0; i < this.usados; i++) {
      if (!this.ativo[i] || this.tipo[i] !== tipo || (filtro && !filtro(i))) continue;
      const d2 = dist2(this.x[i], this.z[i], x, z);
      if (d2 < d2m) {
        d2m = d2;
        melhor = i;
      }
    }
    return melhor;
  }

  contar(tipo: TipoConstrucao, x: number, z: number, raio: number): number {
    let n = 0;
    for (let i = 0; i < this.usados; i++) {
      if (this.ativo[i] && this.tipo[i] === tipo && dist2(this.x[i], this.z[i], x, z) < raio * raio) n++;
    }
    return n;
  }

  /** Passagem do tempo: lenha queima, corpos se decompõem, comida guardada estraga devagar (2% ao dia). */
  atualizar(dt: number, segundosPorDia: number): void {
    for (let i = 0; i < this.usados; i++) {
      if (!this.ativo[i]) continue;
      switch (this.tipo[i]) {
        case TipoConstrucao.Fogueira:
          if (this.valor[i] > 0) {
            this.valor[i] = Math.max(0, this.valor[i] - dt);
            if (this.valor[i] === 0) this.versao++; // apagou
          }
          break;
        case TipoConstrucao.Corpo:
          this.valor[i] -= dt;
          if (this.valor[i] <= 0) this.remover(i);
          break;
        case TipoConstrucao.Pilha:
          // Em potes de cerâmica a comida estraga bem mais devagar.
          this.valor[i] *= 1 - ((this.aux[i] ? 0.006 : 0.02) * dt) / segundosPorDia;
          break;
        case TipoConstrucao.Celeiro:
          // No alto e no seco, quase nada se perde.
          this.valor[i] *= 1 - (0.003 * dt) / segundosPorDia;
          break;
      }
    }
  }

  quadro(): Float32Array {
    let n = 0;
    for (let i = 0; i < this.usados; i++) n += this.ativo[i];
    const out = new Float32Array(n * CAMPOS_CONSTRUCAO);
    let k = 0;
    for (let i = 0; i < this.usados; i++) {
      if (!this.ativo[i]) continue;
      out[k++] = this.tipo[i];
      out[k++] = this.x[i];
      out[k++] = this.z[i];
      out[k++] = this.valor[i];
      out[k++] = this.rot[i];
      out[k++] = this.grupo[i];
    }
    return out;
  }
}
