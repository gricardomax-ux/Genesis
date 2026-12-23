/**
 * Salvar e abrir mundos. A "foto" guarda só o que muda durante o jogo: o terreno, o cenário e os
 * caminhos são refeitos a partir da semente. Ao abrir, um mundo novo é criado com a mesma
 * configuração e a foto é aplicada por cima dele.
 */
import type { ConfigMundo } from '../shared/tipos';
import type { Foto } from '../shared/saves';
import { CampoFluxo } from './mundo/campo-fluxo';
import { GradeEstatica } from './espacial';
import { Navegacao } from './mundo/navegacao';
import { Simulacao } from './simulacao';

/** Partes que vêm da configuração ou são recalculadas: ficam de fora da foto. */
const FORA = new Set([
  'config',
  'terreno',
  'cenario',
  'nav',
  'aguaGrade',
  'campoAgua',
  'gradePessoas',
  'gradePedras',
  'cavernas',
  'bufTemp',
  'contexto',
  'marcados',
  'baloes',
  'efeitos',
  'leituras',
]);

type Obj = Record<string, unknown>;
type Tipado = Float32Array | Uint8Array;

const ehRefeito = (v: unknown) =>
  v instanceof CampoFluxo || v instanceof GradeEstatica || v instanceof Navegacao;

/** Cópia sem funções nem partes refeitas (serve para o IndexedDB e para virar arquivo). */
function copiar(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (ehRefeito(v)) return null;
  if (ArrayBuffer.isView(v)) return (v as Tipado).slice();
  if (Array.isArray(v)) return v.map(copiar);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, copiar(x)]));
  if (v instanceof Set) return new Set(v);
  const o: Obj = {};
  for (const [k, x] of Object.entries(v)) if (typeof x !== 'function' && !ehRefeito(x)) o[k] = copiar(x);
  return o;
}

export function fotografar(s: Simulacao): Foto {
  const f: Foto = {};
  for (const [k, v] of Object.entries(s))
    if (!FORA.has(k) && typeof v !== 'function' && !ehRefeito(v)) f[k] = copiar(v);
  return f;
}

/**
 * Copia um array tipado salvo. Se uma versão nova do jogo acrescentou colunas por pessoa
 * (uma ação ou conhecimento novo), copia linha por linha e deixa o resto com o valor padrão.
 */
function aplicarTipado(alvo: Tipado, salvo: Tipado, linhas: number): void {
  if (alvo.length === salvo.length) {
    alvo.set(salvo);
    return;
  }
  if (!linhas || alvo.length % linhas || salvo.length % linhas) {
    alvo.set(salvo.subarray(0, alvo.length));
    return;
  }
  const a = alvo.length / linhas;
  const b = salvo.length / linhas;
  const n = Math.min(a, b);
  for (let i = 0; i < linhas; i++) alvo.set(salvo.subarray(i * b, i * b + n), i * a);
}

/** Aplica os campos salvos sobre um objeto recém-criado, mantendo as classes dele. */
function aplicar(alvo: Obj, salvo: Obj, linhas: number): void {
  for (const [k, v] of Object.entries(salvo)) {
    const atual = alvo[k];
    if (ArrayBuffer.isView(v) && ArrayBuffer.isView(atual)) {
      aplicarTipado(atual as Tipado, v as Tipado, linhas);
    } else if (Array.isArray(v) && Array.isArray(atual)) {
      atual.length = 0;
      for (const x of v) atual.push(x);
    } else if (v instanceof Map && atual instanceof Map) {
      atual.clear();
      for (const [a, b] of v) atual.set(a, b);
    } else if (v instanceof Set && atual instanceof Set) {
      atual.clear();
      for (const a of v) atual.add(a);
    } else if (v !== null && typeof v === 'object' && atual !== null && typeof atual === 'object') {
      aplicar(atual as Obj, v as Obj, linhas);
    } else {
      alvo[k] = v;
    }
  }
}

/** Refaz o mundo salvo. A foto passa a pertencer à simulação (não reutilize o objeto). */
export function restaurar(config: ConfigMundo, foto: Foto): Simulacao {
  const s = new Simulacao(config);
  const linhas = s.pessoas.cap;
  aplicar(s as unknown as Obj, foto, linhas);
  s.gradePessoas.reconstruir(s.pessoas.usados, s.pessoas.vivo, s.pessoas.x, s.pessoas.z);
  return s;
}
