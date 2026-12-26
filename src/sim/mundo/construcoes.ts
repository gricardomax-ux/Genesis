import { TipoConstrucao } from '../../shared/construcoes-tipos';
import { LUGARES_POR_TIPO } from '../../shared/lugares';
import { M } from '../../shared/materiais';
import { PADRAO, type Plano, raioDoPlano, temPlano } from '../../shared/plano';
import { LARGURA } from '../../terra/dados';
import { dist2, estreito, leste } from './geo';

export { TipoConstrucao };
/** No máximo 128 (ver #porTipo). */
export const N_TIPOS_CONSTRUCAO = 66;
/** Fica na água e leva um pescador. */
export const ehBarco = (tipo: number): boolean =>
  tipo === TipoConstrucao.Jangada ||
  tipo === TipoConstrucao.Canoa ||
  tipo === TipoConstrucao.Veleiro ||
  tipo === TipoConstrucao.Caravela ||
  tipo === TipoConstrucao.Cargueiro;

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
  'monte de materiais',
  'obra',
  'árvore caída',
  'carcaça',
  'jangada',
  'forno de barro',
  'esteira de trabalho',
  'tear',
  'pedra de moer',
  'poço',
  'carrinho',
  'arado',
  'canoa',
  ...LUGARES_POR_TIPO.map((l) => l.nome),
];

/** Raio (m) do chão que cada tipo ocupa: tudo isso precisa ser terra seca. */
export const RAIO_CONSTRUCAO = [
  1.6,
  2.6,
  3.4,
  18.5,
  1.4,
  1.8,
  1.8,
  1,
  1.3,
  4.5,
  5,
  4.4,
  2.4,
  2.4,
  0,
  1,
  1,
  1.9,
  1.3,
  1.7,
  1.2,
  0.8,
  1.4,
  1.1,
  0.8,
  1.9,
  ...LUGARES_POR_TIPO.map((l) => l.raio),
];
/** O maior deles, para saber até onde procurar vizinhas. */
export const MAIOR_RAIO = Math.max(...RAIO_CONSTRUCAO);
/** Raio da cerca em volta do acampamento. */
export const RAIO_CERCA = 18;
export const RAIO_MURALHA = 60;
/** Dá a volta no acampamento, com o centro nele. */
export const ehVolta = (tipo: number): boolean =>
  tipo === TipoConstrucao.Cerca || tipo === TipoConstrucao.Muralha;

/** Comida que cabe numa roça madura. */
export const ROCA_CHEIA = 300;

const CAP = 40000;
/** Quadrados da busca por perto (metros do mapa). */
const CELULA = 64;
/**
 * Campos por construção enviados à tela: tipo, x, z, valor, rotação, grupo, extra, acabamento, lugar
 * dela na lista (é a chave do plano) e desgaste.
 */
export const CAMPOS_CONSTRUCAO = 10;
/** Campos por monte de material: x, z, material, quantos. */
export const CAMPOS_MONTE = 4;
/** Uma árvore no chão apodrece em tantos segundos; a carcaça some antes. */
const APODRECE = { [TipoConstrucao.ArvoreCaida]: 25 * 600, [TipoConstrucao.Carcaca]: 9 * 600 };

/** Põe i na lista de um quadrado, na ordem em que uma lista refeita do zero a teria. */
function porEmOrdem(m: Map<number, number[]>, k: number, i: number): void {
  const l = m.get(k);
  if (!l) return void m.set(k, [i]);
  let n = l.length;
  while (n > 0 && l[n - 1] > i) n--;
  // Uma lista nova: quem estiver percorrendo a antiga não perde o lugar.
  m.set(k, [...l.slice(0, n), i, ...l.slice(n)]);
}

/** Tira i da lista de um quadrado; falso se não estava lá. */
function tirar(m: Map<number, number[]>, k: number, i: number): boolean {
  const l = m.get(k);
  const n = l ? l.indexOf(i) : -1;
  if (n < 0) return false;
  m.set(k, [...l!.slice(0, n), ...l!.slice(n + 1)]);
  return true;
}

/**
 * Lista de construções em arrays tipados. `valor` depende do tipo:
 * fogueira = segundos de lenha; pilha e celeiro = comida guardada; corpo = segundos até se decompor.
 */
export class Construcoes {
  readonly ativo = new Uint8Array(CAP);
  /** Antes deste lugar da lista não há nenhum vazio. */
  #vaga = 0;
  readonly tipo = new Uint8Array(CAP);
  readonly x = new Float32Array(CAP);
  readonly z = new Float32Array(CAP);
  readonly grupo = new Int32Array(CAP);
  readonly valor = new Float32Array(CAP);
  readonly rot = new Float32Array(CAP);
  /** uid relacionado (dono do corpo, autor da pintura...). */
  readonly uid = new Uint32Array(CAP);
  /**
   * Valor extra: roça = último cuidado (tempo; `acabamento` = dias de terra arada + 16 × de terra molhada); pilha = 1 se guardada em potes de cerâmica;
   * obra = o que vai ser; árvore caída = que planta era; carcaça = que bicho.
   */
  readonly aux = new Float32Array(CAP);
  /** De que é feito o telhado: material + 1 (0 = como sempre foi). */
  readonly acabamento = new Uint8Array(CAP);
  /** Quanto a cobertura já gastou: de 0 (nova) a 1 (chove dentro) e daí para pior. */
  readonly dano = new Float32Array(CAP);
  /** As peças de cada construção, como quem a fez imaginou (ver shared/plano.ts). */
  readonly planos = new Map<number, Plano>();
  /** Planos que a tela ainda não recebeu. */
  readonly #planosNovos = new Set<number>();
  /** Materiais guardados: num monte, quantos de cada; numa obra, o andamento (ver obras.ts). */
  readonly itens = new Map<number, number[]>();
  usados = 0;
  /** Muda sempre que algo é criado ou removido (a tela só recebe a lista quando muda). */
  versao = 0;

  criar(tipo: TipoConstrucao, x: number, z: number, grupo: number, valor: number, rot = 0, uid = 0): number {
    let i = -1;
    for (let k = this.#vaga; k < this.usados; k++)
      if (!this.ativo[k]) {
        i = k;
        break;
      }
    this.#vaga = i < 0 ? this.usados : i;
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
    this.acabamento[i] = 0;
    this.dano[i] = 0;
    this.definirPlano(i, undefined);
    this.itens.delete(i);
    const emDia = this.#feitoEm === this.versao;
    this.versao++;
    if (emDia) {
      const k = this.quadradoDe(i);
      this.#feitoEm = this.versao;
      porEmOrdem(this.#quadrados, k, i);
      porEmOrdem(this.#porTipo, k * 128 + tipo, i);
    }
    return i;
  }

  /** Mudou só o que se vê (o fogo apagou, a palha gastou): os quadrados continuam valendo. */
  mudouNaTela(): void {
    if (this.#feitoEm === this.versao) this.#feitoEm++;
    this.versao++;
  }

  remover(i: number): void {
    if (!this.ativo[i]) return;
    this.ativo[i] = 0;
    this.#vaga = Math.min(this.#vaga, i);
    this.definirPlano(i, undefined);
    this.itens.delete(i);
    const emDia = this.#feitoEm === this.versao;
    this.versao++;
    const k = this.quadradoDe(i);
    if (emDia && tirar(this.#quadrados, k, i) && tirar(this.#porTipo, k * 128 + this.tipo[i], i))
      this.#feitoEm = this.versao;
  }

  // Quem está em cada quadrado do mapa: refeito quando algo muda. Campos com # ficam fora do mundo salvo.
  readonly #quadrados = new Map<number, number[]>();
  /** O mesmo, separado por tipo: quase toda busca quer um tipo só. */
  readonly #porTipo = new Map<number, number[]>();
  #feitoEm = -1;

  /** O que a construção i é, ou vai ser quando a obra terminar. */
  oQueE(i: number): TipoConstrucao {
    return this.tipo[i] === TipoConstrucao.Obra ? this.aux[i] : this.tipo[i];
  }

  definirPlano(i: number, p: Plano | undefined): void {
    if (p) this.planos.set(i, p);
    else if (!this.planos.delete(i)) return;
    this.#planosNovos.add(i);
  }

  /** O plano da construção i, ou o jeito mais simples dela; undefined para o que não tem peças. */
  planoDe(i: number): Plano | undefined {
    return this.planos.get(i) ?? PADRAO[this.oQueE(i)];
  }

  /** Os planos que mudaram desde a última vez, para a tela (`todos`: a lista inteira). */
  planosParaTela(todos: boolean): [number, Plano | null][] {
    const l = todos ? [...this.planos.keys()] : [...this.#planosNovos];
    this.#planosNovos.clear();
    return l.map((i) => [i, this.planos.get(i) ?? null]);
  }

  /** Raio do chão que a construção i ocupa. */
  raioDe(i: number): number {
    const p = this.planos.get(i);
    return p ? raioDoPlano(p) : RAIO_CONSTRUCAO[this.oQueE(i)];
  }

  /** Quantos de um material há no monte, na árvore caída ou na carcaça i. */
  quantos(i: number, m: number): number {
    return i >= 0 ? (this.itens.get(i)?.[m] ?? 0) : 0;
  }

  /** Põe (ou tira, se negativo) um material. */
  mexer(i: number, m: number, n: number, teto = 80): void {
    if (i < 0) return;
    let l = this.itens.get(i);
    if (!l) this.itens.set(i, (l = []));
    while (l.length <= m) l.push(0);
    l[m] = Math.max(0, Math.min(teto, l[m] + n));
  }

  /** O que resta de uma árvore caída (troncos × 100 + galhos) ou de um bicho (peles × 100 + ossos). */
  private sobra(i: number): number {
    const arvore = this.tipo[i] === TipoConstrucao.ArvoreCaida;
    const [a, b] = arvore ? [M.Tronco, M.Galho] : [M.Pele, M.Osso];
    return Math.floor(this.quantos(i, a)) * 100 + Math.min(99, Math.floor(this.quantos(i, b)));
  }

  /** Também é chamado depois de abrir um mundo salvo. */
  refazerQuadrados(): void {
    this.#feitoEm = this.versao;
    for (const l of this.#quadrados.values()) l.length = 0;
    for (const l of this.#porTipo.values()) l.length = 0;
    const por = (m: Map<number, number[]>, k: number, i: number) => {
      const l = m.get(k);
      if (l) l.push(i);
      else m.set(k, [i]);
    };
    for (let i = 0; i < this.usados; i++) {
      if (!this.ativo[i]) continue;
      const k = this.quadradoDe(i);
      por(this.#quadrados, k, i);
      por(this.#porTipo, k * 128 + this.tipo[i], i);
    }
    for (const m of [this.#quadrados, this.#porTipo])
      if (m.size > CAP) for (const [k, l] of m) if (!l.length) m.delete(k);
  }

  private quadradoDe(i: number): number {
    return this.quadrado(Math.floor(this.x[i] / CELULA), Math.floor(this.z[i] / CELULA));
  }

  /** O mapa dá a volta de leste a oeste: as colunas também. */
  private quadrado(cx: number, cz: number): number {
    const n = LARGURA / CELULA;
    return (cz + n) * n + (((cx % n) + n) % n);
  }

  /** Chama `f` para cada construção ativa a menos de `raio` metros (ao quadrado em `d2`). */
  perto(x: number, z: number, raio: number, f: (i: number, d2: number) => void): void {
    if (this.#feitoEm !== this.versao) this.refazerQuadrados();
    const rx = raio * leste(z);
    const [x0, x1] = [Math.floor((x - rx) / CELULA), Math.floor((x + rx) / CELULA)];
    const [z0, z1] = [Math.floor((z - raio) / CELULA), Math.floor((z + raio) / CELULA)];
    for (let cz = z0; cz <= z1; cz++)
      for (let cx = x0; cx <= x1; cx++) {
        const l = this.#quadrados.get(this.quadrado(cx, cz));
        if (l)
          for (const i of l) {
            const d2 = this.ativo[i] ? dist2(this.x[i], this.z[i], x, z) : Infinity;
            if (d2 < raio * raio) f(i, d2);
          }
      }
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
    this.doTipo(tipo, x, z, raio, (i, d2) => {
      if (filtro && !filtro(i)) return;
      if (d2 < d2m || (d2 === d2m && i < melhor)) [d2m, melhor] = [d2, i];
    });
    return melhor;
  }

  contar(tipo: TipoConstrucao, x: number, z: number, raio: number): number {
    let n = 0;
    this.doTipo(tipo, x, z, raio, () => n++);
    return n;
  }

  /** Como `perto`, só para um tipo. */
  doTipo(tipo: TipoConstrucao, x: number, z: number, raio: number, f: (i: number, d2: number) => void): void {
    if (this.#feitoEm !== this.versao) this.refazerQuadrados();
    const e = estreito(z);
    const rx = raio / e;
    const x1 = Math.floor((x + rx) / CELULA);
    const z1 = Math.floor((z + raio) / CELULA);
    for (let cz = Math.floor((z - raio) / CELULA); cz <= z1; cz++)
      for (let cx = Math.floor((x - rx) / CELULA); cx <= x1; cx++) {
        const l = this.#porTipo.get(this.quadrado(cx, cz) * 128 + tipo);
        if (!l) continue;
        for (let n = 0; n < l.length; n++) {
          const i = l[n];
          if (!this.ativo[i]) continue;
          const d2 = dist2(this.x[i], this.z[i], x, z);
          if (d2 < raio * raio) f(i, d2);
        }
      }
  }

  /** Passagem do tempo: lenha queima, corpos se decompõem, comida guardada estraga devagar (2% ao dia). */
  atualizar(dt: number, segundosPorDia: number): void {
    for (let i = 0; i < this.usados; i++) {
      if (!this.ativo[i]) continue;
      // Fogo e lugares de trabalho: sem ninguém, a chama e a fumaça param.
      const t = this.tipo[i];
      switch (t >= TipoConstrucao.Ferraria && !ehBarco(t) ? TipoConstrucao.Fogueira : t) {
        case TipoConstrucao.Fogueira:
          if (this.valor[i] > 0) {
            this.valor[i] = Math.max(0, this.valor[i] - dt);
            if (this.valor[i] === 0) this.mudouNaTela(); // apagou
          }
          break;
        case TipoConstrucao.Forno:
          if (this.valor[i] > 0) {
            this.valor[i] = Math.max(0, this.valor[i] - dt);
            if (this.valor[i] === 0) this.mudouNaTela();
          }
          break;
        case TipoConstrucao.Corpo:
          this.valor[i] -= dt;
          if (this.valor[i] <= 0) this.remover(i);
          break;
        case TipoConstrucao.ArvoreCaida:
        case TipoConstrucao.Carcaca:
          this.valor[i] += dt;
          if (this.valor[i] > APODRECE[this.tipo[i] as keyof typeof APODRECE]) this.remover(i);
          break;
        case TipoConstrucao.Pilha:
          // Em potes de cerâmica a comida estraga bem mais devagar.
          this.valor[i] *= 1 - ((this.aux[i] ? 0.006 : 0.02) * dt) / segundosPorDia;
          break;
        case TipoConstrucao.Celeiro:
          // No alto e no seco, quase nada se perde; no chão, ou com o teto furado, o rato e a chuva levam.
          this.valor[i] *=
            1 -
            (((this.planoDe(i)?.piso ?? 1) > 0.5 ? 0.003 : 0.008) *
              (1 + Math.min(4, this.dano[i] * 2)) *
              dt) /
              segundosPorDia;
          break;
      }
    }
  }

  /** `tem`: o que cada povo tem (1 = luz elétrica, 2 = trator, 8 = ruas); vai junto do acabamento. */
  quadro(tem: (g: number) => number = () => 0): Float32Array {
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
      out[k++] = this.tipo[i] >= TipoConstrucao.ArvoreCaida ? this.sobra(i) : this.grupo[i];
      out[k++] = this.aux[i];
      const t = this.tipo[i];
      out[k++] =
        (tem(this.grupo[i]) & 8 ? 128 : 0) +
        (t === TipoConstrucao.Roca
          ? this.acabamento[i] + (tem(this.grupo[i]) & 2 ? 64 : 0)
          : t >= TipoConstrucao.Ferraria
            ? tem(this.grupo[i]) & 1
            : this.acabamento[i]);
      out[k++] = i;
      out[k++] = temPlano(this.oQueE(i)) ? this.dano[i] : 0;
    }
    return out;
  }
}
