/**
 * Mundos salvos no aparelho (IndexedDB). O resumo (para a lista) fica separado da foto pesada
 * do mundo. Usado pela tela (listar, apagar, exportar, importar) e pelo worker (salvar, abrir).
 */
import type { ConfigMundo } from './tipos';

/** Estado da simulação pronto para guardar (ver sim/salvar.ts). */
export type Foto = Record<string, unknown>;

export interface ResumoMundo {
  id: string;
  config: ConfigMundo;
  /** Tempo do mundo, em segundos de jogo. */
  tempo: number;
  populacao: number;
  criadoEm: number;
  salvoEm: number;
}

const BANCO = 'genesis';
const VERSAO_ARQUIVO = 1;

let aberto: Promise<IDBDatabase> | null = null;

function banco(): Promise<IDBDatabase> {
  aberto ??= new Promise<IDBDatabase>((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('resumos', { keyPath: 'id' });
      r.result.createObjectStore('fotos');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => {
      aberto = null;
      erro(r.error ?? new Error('Não consegui abrir o armazenamento do aparelho.'));
    };
  });
  return aberto;
}

/** Roda pedidos numa transação só: ou tudo é gravado, ou nada. */
async function transacao<T>(modo: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const b = await banco();
  return new Promise<T>((ok, erro) => {
    const t = b.transaction(['resumos', 'fotos'], modo);
    const r = fn(t);
    t.oncomplete = () => ok(r.result);
    t.onabort = t.onerror = () => erro(t.error ?? new Error('Falha ao acessar os mundos salvos.'));
  });
}

export function gravarMundo(resumo: ResumoMundo, foto: Foto): Promise<unknown> {
  return transacao('readwrite', (t) => {
    t.objectStore('fotos').put(foto, resumo.id);
    return t.objectStore('resumos').put(resumo);
  });
}

/** Mundos salvos, do mais recente para o mais antigo. */
export async function listarMundos(): Promise<ResumoMundo[]> {
  const l = await transacao<ResumoMundo[]>('readonly', (t) => t.objectStore('resumos').getAll());
  return l.sort((a, b) => b.salvoEm - a.salvoEm);
}

export async function lerMundo(id: string): Promise<{ resumo: ResumoMundo; foto: Foto }> {
  const resumo = await transacao<ResumoMundo | undefined>('readonly', (t) =>
    t.objectStore('resumos').get(id),
  );
  const foto = await transacao<Foto | undefined>('readonly', (t) => t.objectStore('fotos').get(id));
  if (!resumo || !foto) throw new Error('Esse mundo não está mais salvo neste aparelho.');
  return { resumo, foto };
}

export function apagarMundo(id: string): Promise<unknown> {
  return transacao('readwrite', (t) => {
    t.objectStore('fotos').delete(id);
    return t.objectStore('resumos').delete(id);
  });
}

// ---------- Arquivo (exportar e importar) ----------

const TIPADOS = {
  f32: Float32Array,
  f64: Float64Array,
  i8: Int8Array,
  u8: Uint8Array,
  i16: Int16Array,
  u16: Uint16Array,
  i32: Int32Array,
  u32: Uint32Array,
} as const;
type NomeTipado = keyof typeof TIPADOS;

function paraBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function deBase64(t: string): Uint8Array {
  const s = atob(t);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/** Troca arrays tipados, mapas, conjuntos e números especiais por marcações que cabem em JSON. */
function codificar(v: unknown): unknown {
  if (typeof v === 'number' && !Number.isFinite(v)) return { $n: String(v) };
  if (v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v)) {
    const nome = (Object.keys(TIPADOS) as NomeTipado[]).find((k) => v instanceof TIPADOS[k]);
    if (!nome) throw new Error('Tipo de dado desconhecido no mundo.');
    return { $t: nome, b: paraBase64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
  }
  if (Array.isArray(v)) return v.map(codificar);
  if (v instanceof Map) return { $m: [...v].map(([k, x]) => [codificar(k), codificar(x)]) };
  if (v instanceof Set) return { $s: [...v].map(codificar) };
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, codificar(x)]));
}

function decodificar(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(decodificar);
  const o = v as Record<string, unknown>;
  if (typeof o.$n === 'string') return Number(o.$n);
  if (typeof o.$t === 'string') {
    const T = TIPADOS[o.$t as NomeTipado];
    if (!T || typeof o.b !== 'string') throw new Error('Arquivo de mundo danificado.');
    return new T(deBase64(o.b).buffer as ArrayBuffer);
  }
  if (Array.isArray(o.$m)) return new Map(o.$m.map((p) => decodificar(p) as [unknown, unknown]));
  if (Array.isArray(o.$s)) return new Set(o.$s.map(decodificar));
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, decodificar(x)]));
}

export interface ArquivoMundo {
  resumo: ResumoMundo;
  foto: Foto;
  marcados: [number, string][];
}

export function paraArquivo(m: ArquivoMundo): string {
  return JSON.stringify({ genesis: VERSAO_ARQUIVO, ...(codificar(m) as object) });
}

const TERRENOS = ['ilha', 'vale', 'litoral', 'terra'];
const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** Lê um arquivo exportado, conferindo se é mesmo um mundo do jogo. */
export function deArquivo(texto: string): ArquivoMundo {
  let j: unknown;
  try {
    j = JSON.parse(texto);
  } catch {
    throw new Error('Esse arquivo não é um mundo do Gênesis.');
  }
  if (!ehObjeto(j) || typeof j.genesis !== 'number')
    throw new Error('Esse arquivo não é um mundo do Gênesis.');
  if (j.genesis > VERSAO_ARQUIVO)
    throw new Error('Esse mundo veio de uma versão mais nova. Atualize o jogo.');
  const m = decodificar({ resumo: j.resumo, foto: j.foto, marcados: j.marcados }) as Partial<ArquivoMundo>;
  const r = m.resumo;
  const c = r?.config;
  if (
    !ehObjeto(m.foto) ||
    !ehObjeto(m.foto.pessoas) ||
    !r ||
    !c ||
    typeof c.nome !== 'string' ||
    typeof c.semente !== 'string' ||
    !TERRENOS.includes(c.tipoTerreno) ||
    (c.lugar !== undefined && !(Math.abs(c.lugar?.lat) <= 90 && Math.abs(c.lugar?.lon) <= 180)) ||
    !(c.populacao >= 1 && c.populacao <= 2000) ||
    !(c.abundancia >= 0 && c.abundancia <= 1) ||
    !Number.isFinite(r.tempo) ||
    !Number.isFinite(r.populacao)
  )
    throw new Error('Arquivo de mundo incompleto ou danificado.');
  const marcados = (Array.isArray(m.marcados) ? m.marcados : []).filter(
    (x) => Array.isArray(x) && typeof x[0] === 'number' && typeof x[1] === 'string',
  );
  return { resumo: r, foto: m.foto, marcados };
}
