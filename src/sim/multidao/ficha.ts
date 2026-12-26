import type { Aparencia } from '../pessoas/aparencia';
import { Acao, Fase, type Memoria, type Pessoas, Visual } from '../pessoas/pessoas';

/** Tudo o que uma pessoa é, dobrado num pacote pequeno enquanto ela vive longe da câmera. */
export interface Ficha {
  /** Os números dela, coluna por coluna (ver `colunas`). */
  d: Uint8Array;
  nome: string;
  ap: Aparencia | null;
  mem: Memoria[];
  filhos: number[];
  hist: string[];
}

/** Nome e bytes por pessoa de cada coluna guardada na ficha. */
export type Colunas = [string, number][];

/** O que só vale para quem está sendo visto: lugar, passo e ação do momento. */
const FORA = new Set([
  'vivo',
  'uid',
  'bando',
  'idade',
  'x',
  'z',
  'rumo',
  'alvoX',
  'alvoZ',
  'velocidade',
  'desvio',
  'travado',
  'distAnterior',
  'visual',
  'falhaX',
  'falhaZ',
  'carga',
  'veiculo',
  'cargaQtd',
  'habito',
  'acao',
  'fase',
  'timer',
  'alvoRecurso',
  'alvoPessoa',
  'alvoUid',
  'modo',
  'raio',
  'tarefa',
  'material',
  'fonte',
  'fonteX',
  'fonteZ',
  'proximaDecisao',
]);

interface Coluna {
  nome: string;
  bytes: Uint8Array;
  n: number;
}
const LIDAS = new WeakMap<Pessoas, { lista: Coluna[]; total: number }>();

function ler(p: Pessoas): { lista: Coluna[]; total: number } {
  let l = LIDAS.get(p);
  if (l) return l;
  const lista: Coluna[] = [];
  let total = 0;
  for (const [nome, v] of Object.entries(p)) {
    if (!ArrayBuffer.isView(v) || FORA.has(nome)) continue;
    const n = v.byteLength / p.cap;
    lista.push({ nome, bytes: new Uint8Array(v.buffer, v.byteOffset, v.byteLength), n });
    total += n;
  }
  LIDAS.set(p, (l = { lista, total }));
  return l;
}

/** Como as fichas deste jogo estão arrumadas (vai junto com o mundo salvo). */
export const colunas = (p: Pessoas): Colunas => ler(p).lista.map((c) => [c.nome, c.n]);

/** Guarda a pessoa i. */
export function fazerFicha(p: Pessoas, i: number): Ficha {
  const { lista, total } = ler(p);
  const d = new Uint8Array(total);
  let o = 0;
  for (const { bytes, n } of lista) {
    d.set(bytes.subarray(i * n, (i + 1) * n), o);
    o += n;
  }
  return {
    d,
    nome: p.nomes[i],
    ap: p.aparencias[i],
    mem: p.memorias[i],
    filhos: p.filhos[i],
    hist: p.historico[i],
  };
}

/** Põe a pessoa de volta no lugar i (já criado), parada e sem nada nas mãos. */
export function abrirFicha(p: Pessoas, i: number, f: Ficha): void {
  let o = 0;
  for (const { bytes, n } of ler(p).lista) {
    bytes.set(f.d.subarray(o, o + n), i * n);
    o += n;
  }
  p.nomes[i] = f.nome;
  p.aparencias[i] = f.ap;
  p.memorias[i] = f.mem;
  p.filhos[i] = f.filhos;
  p.historico[i] = f.hist;
  p.acao[i] = Acao.Descansar;
  p.fase[i] = Fase.Livre;
  p.visual[i] = Visual.Parado;
}

/** Fichas de um mundo salvo por outra versão do jogo: põe cada coluna no lugar de agora. */
export function arrumarFichas(p: Pessoas, antes: Colunas, fichas: (Ficha | null)[]): void {
  const agora = ler(p);
  if (JSON.stringify(antes) === JSON.stringify(colunas(p))) return;
  const onde = new Map<string, [number, number]>();
  let o = 0;
  for (const [nome, n] of antes) {
    onde.set(nome, [o, n]);
    o += n;
  }
  for (const f of fichas) {
    if (!f) continue;
    const d = new Uint8Array(agora.total);
    let q = 0;
    for (const { nome, n } of agora.lista) {
      const v = onde.get(nome);
      if (v) d.set(f.d.subarray(v[0], v[0] + Math.min(n, v[1])), q);
      // Uma lista de crenças nova começa vazia (-1), e não na crença 0.
      if (nome === 'crencaId' && (v?.[1] ?? 0) < n) d.fill(255, q + (v?.[1] ?? 0), q + n);
      q += n;
    }
    f.d = d;
  }
}
