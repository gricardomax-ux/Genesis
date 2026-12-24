/**
 * Salvar e abrir mundos. A "foto" guarda só o que muda durante o jogo: o terreno, o cenário e os
 * caminhos são refeitos a partir da semente. Ao abrir, um mundo novo é criado com a mesma
 * configuração e a foto é aplicada por cima dele.
 */
import { dist } from './mundo/geo';
import type { ConfigMundo } from '../shared/tipos';
import type { Foto } from '../shared/saves';
import { CampoFluxo } from './mundo/campo-fluxo';
import { GradeEstatica } from './espacial';
import { Navegacao } from './mundo/navegacao';
import { CampoTerra, ChaoTerra } from './mundo/terra-chao';
import { type FotoNatureza, NaturezaTerra } from './mundo/terra-natureza';
import type { Terra } from '../terra/dados';
import { RAIO_CONSTRUCAO, TipoConstrucao } from './mundo/construcoes';
import { Fase } from './pessoas/pessoas';
import { GRUPO_NOVO, mudarAcampamento } from './social/grupos';
import { Simulacao } from './simulacao';

/** Partes que vêm da configuração ou são recalculadas: ficam de fora da foto. */
const FORA = new Set([
  'config',
  'terreno',
  'cenario',
  'nav',
  'aguaGrade',
  'globo',
  'natureza',
  'relogio',
  'campoAgua',
  'gradePessoas',
  'gradePedras',
  'cavernas',
  'cavernasFixas',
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
  v instanceof CampoFluxo ||
  v instanceof GradeEstatica ||
  v instanceof Navegacao ||
  v instanceof CampoTerra ||
  v instanceof ChaoTerra ||
  v instanceof NaturezaTerra;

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
  if (s.natureza) f.natureza = s.natureza.foto();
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

/** Tira da água (e de penhascos) tudo o que ficou fora do lugar quando o terreno mudou. */
function acomodar(s: Simulacao): void {
  const { pessoas: p, construcoes: c, animais: a, cavernas: cav } = s;
  for (const g of s.grupos) {
    if (!g.ativo || s.chaoSeco(g.x, g.z, 7)) continue;
    const l = s.lugarSeco(g.x, g.z, 7, 300) ?? s.lugarSeco(g.x, g.z, 2, 300);
    if (!l) continue;
    // O acampamento muda inteiro: o que era dele em volta vai junto.
    const [dx, dz] = [l[0] - g.x, l[1] - g.z];
    for (let k = 0; k < c.usados; k++)
      if (c.ativo[k] && c.grupo[k] === g.id && dist(c.x[k], c.z[k], g.x, g.z) < 45) {
        c.x[k] += dx;
        c.z[k] += dz;
      }
    mudarAcampamento(s, g.id, l[0], l[1]);
  }
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k]) continue;
    const tipo = c.tipo[k] as TipoConstrucao;
    if (tipo === TipoConstrucao.Pintura) {
      // Pinturas vão para a caverna mais próxima.
      let m = -1;
      let dm = Infinity;
      for (let q = 0; q < cav.length; q += 3) {
        const d = dist(cav[q], cav[q + 1], c.x[k], c.z[k]);
        if (d < dm) [m, dm] = [q, d];
      }
      if (m < 0) c.remover(k);
      else if (dm > 12) [c.x[k], c.z[k], c.rot[k]] = [cav[m], cav[m + 1], cav[m + 2]];
      continue;
    }
    // Fogueira sem dono só existia onde caía um raio.
    if (tipo === TipoConstrucao.Fogueira && c.grupo[k] < 0) {
      c.remover(k);
      continue;
    }
    const l = s.lugarSeco(c.x[k], c.z[k], RAIO_CONSTRUCAO[tipo], tipo === TipoConstrucao.Cerca ? 0 : 60);
    if (l) [c.x[k], c.z[k]] = l;
    else c.remover(k);
  }
  c.versao++;
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    // Recomeça o que estava fazendo: a árvore ou a margem de antes pode não existir mais.
    p.fase[i] = Fase.Livre;
    p.alvoRecurso[i] = -1;
    if (!s.nav.passavel(p.x[i], p.z[i]) || !Number.isFinite(s.campoAgua.distanciaEm(p.x[i], p.z[i]))) {
      const g = s.grupos[p.bando[i]];
      const l = s.lugarSeco(g?.x ?? p.x[i], g?.z ?? p.z[i], 1, 300);
      if (l) [p.x[i], p.z[i]] = l;
    }
    p.alvoX[i] = p.x[i];
    p.alvoZ[i] = p.z[i];
  }
  for (const m of a.manadas) {
    if (s.nav.passavel(m.x, m.z)) continue;
    const l = s.lugarSeco(m.x, m.z, 1, 300);
    if (l) [m.x, m.z, m.alvoX, m.alvoZ] = [...l, ...l];
  }
  for (let k = 0; k < a.usados; k++) {
    if (!a.vivo[k] || s.nav.passavel(a.x[k], a.z[k])) continue;
    const l = s.lugarSeco(a.x[k], a.z[k], 1, 300);
    if (l) [a.x[k], a.z[k]] = l;
  }
}

/** Refaz o mundo salvo. A foto passa a pertencer à simulação (não reutilize o objeto). */
export function restaurar(config: ConfigMundo, foto: Foto, terra?: Terra): Simulacao {
  const s = new Simulacao(config, terra);
  if (s.natureza) {
    s.natureza.restaurar(foto.natureza as FotoNatureza);
    delete foto.natureza;
  }
  const linhas = s.pessoas.cap;
  // Mundos de antes da correção da água: o terreno mudou, então plantas e pedras são as novas.
  const antigo = foto.versaoTerreno !== s.versaoTerreno;
  if (antigo) {
    delete foto.recursos;
    foto.versaoTerreno = s.versaoTerreno;
  }
  aplicar(s as unknown as Obj, foto, linhas);
  // Grupos de antes das aldeias não tinham esses campos.
  s.grupos.forEach((g, k) => (s.grupos[k] = { ...GRUPO_NOVO, ...g }));
  if (antigo) acomodar(s);
  s.gradePessoas.reconstruir(s.pessoas.usados, s.pessoas.vivo, s.pessoas.x, s.pessoas.z);
  return s;
}
