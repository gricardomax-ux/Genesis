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
import { TipoConstrucao } from './mundo/construcoes';
import { temPlano } from '../shared/plano';
import { CAMA } from './ia/acoes/sobrevivencia';
import { conferirObra } from './obras';
import { K } from './cultura/conhecimentos';
import { sitiosDeAntes } from './mundo/sitios';
import { abrirFaixa, comprimento, refazerRede } from './mundo/estradas';
import { acertarEstradas } from './mundo/rede';
import { planoAntigo } from './planejar';
import { Fase, N_ACOES } from './pessoas/pessoas';
import { costumesDeAntes } from './cultura/costumes';
import { GRUPO_NOVO, mudarAcampamento, verGruposCheios } from './social/grupos';
import { Simulacao } from './simulacao';

/** Partes que vêm da configuração ou são recalculadas: ficam de fora da foto. */
const FORA = new Set([
  'faixas',
  'versaoVias',
  'versaoRede',
  'terraMexida',
  'mexidos',
  'cortar',
  'muralhas',
  'portoes',
  'murados',
  'modernos',
  'diaDosModernos',
  'temDeNovo',
  'config',
  'terreno',
  'cenario',
  'nav',
  'aguaGrade',
  'globo',
  'natureza',
  'multidao',
  'gruposCheios',
  'versaoGrupos',
  'gradeVelha',
  'faltaTrazer',
  'indiceGrupos',
  'campoAgua',
  'gradePessoas',
  'gradePedras',
  'cavernas',
  'cavernasFixas',
  'bufTemp',
  'olhar',
  'ritmoDeLonge',
  'pulando',
  'contexto',
  'marcados',
  'baloes',
  'efeitos',
  'leituras',
  'morteNoCorpo',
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

/** Arrays com um lugar por pessoa que moram fora de `pessoas`. */
const POR_PESSOA = ['calorAlvo', 'vizinhosPerto', 'ultimoParto', 'cama'];

/** Só vão para a foto os lugares de gente já usados: o mundo salvo cresce com o povo, não com o limite. */
function cortar(o: Obj, chaves: string[], cap: number, usados: number): void {
  for (const k of chaves) {
    const v = o[k];
    if (ArrayBuffer.isView(v)) {
      const t = v as Tipado;
      o[k] = t.slice(0, (t.length / cap) * usados);
    }
  }
}

export function fotografar(s: Simulacao): Foto {
  const f: Foto = {};
  for (const [k, v] of Object.entries(s))
    if (!FORA.has(k) && k !== 'pessoas' && typeof v !== 'function' && !ehRefeito(v)) f[k] = copiar(v);
  const { cap, usados } = s.pessoas;
  cortar(f, POR_PESSOA, cap, usados);
  const gente: Obj = { ...s.pessoas };
  cortar(gente, Object.keys(gente), cap, usados);
  delete gente.cap;
  f.pessoas = Object.fromEntries(
    Object.entries(gente).map(([k, v]) => [k, ArrayBuffer.isView(v) ? v : copiar(v)]),
  );
  if (s.natureza) f.natureza = s.natureza.foto();
  if (s.multidao.resumos.size) f.multidao = copiar(s.multidao.foto(s.pessoas));
  return f;
}

/**
 * Copia um array por pessoa salvo com `linhas` lugares. O limite de gente pode ter crescido, e uma
 * versão nova do jogo pode ter acrescentado colunas por pessoa (uma ação ou conhecimento novo):
 * copia linha por linha e deixa o resto com o valor padrão.
 */
function aplicarPorPessoa(alvo: Tipado, salvo: Tipado, linhas: number, cap: number): void {
  const a = alvo.length / cap;
  const b = linhas ? salvo.length / linhas : a;
  if (a === b) alvo.set(salvo.subarray(0, alvo.length));
  else {
    const n = Math.min(a, b);
    for (let i = 0; i < Math.min(linhas, cap); i++) alvo.set(salvo.subarray(i * b, i * b + n), i * a);
  }
}

/** Aplica os campos salvos sobre um objeto recém-criado, mantendo as classes dele. */
function aplicar(alvo: Obj, salvo: Obj): void {
  for (const [k, v] of Object.entries(salvo)) {
    const atual = alvo[k];
    if (ArrayBuffer.isView(v) && ArrayBuffer.isView(atual)) {
      (atual as Tipado).set((v as Tipado).subarray(0, (atual as Tipado).length));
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
      aplicar(atual as Obj, v as Obj);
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
    const l = s.lugarSeco(c.x[k], c.z[k], c.raioDe(k), tipo === TipoConstrucao.Cerca ? 0 : 60);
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

/** Quem já tinha carro ou prédio antes de existirem ruas aprende a fazê-las; e o caminho das estradas é aberto. */
function ruasDeAntes(s: Simulacao): void {
  const [p, m] = [s.pessoas, s.multidao];
  const novos = [K.Rua, K.Terraplenagem];
  for (let i = 0; i < p.usados; i++)
    if (p.vivo[i] && (p.sabe(i, K.Carro) || p.sabe(i, K.Predio))) for (const k of novos) p.aprender(i, k);
  for (const r of m.resumos.values())
    for (const q of r.gente)
      if (m.sabeDe(q, K.Carro) || m.sabeDe(q, K.Predio)) for (const k of novos) m.aprender(q, k);
  for (const v of s.vias) if (v.feito > 0) abrirFaixa(s, v, 0, v.feito * comprimento(v));
}

/** Aplica o que é guardado por pessoa e tira da foto. */
function abrirGente(s: Simulacao, foto: Foto): void {
  const gente = foto.pessoas as Obj;
  const { cap } = s.pessoas;
  const linhas = (gente.uid as Uint32Array).length;
  delete gente.cap;
  delete gente.mapaUid;
  const tirar = (alvo: Obj, salvo: Obj, chaves: string[]) => {
    for (const k of chaves) {
      const [a, v] = [alvo[k], salvo[k]];
      if (!ArrayBuffer.isView(v) || !ArrayBuffer.isView(a)) continue;
      aplicarPorPessoa(a as Tipado, v as Tipado, linhas, cap);
      delete salvo[k];
    }
  };
  tirar(s.pessoas as unknown as Obj, gente, Object.keys(gente));
  tirar(s as unknown as Obj, foto, POR_PESSOA);
}

/** Mundos de antes das peças: cada construção ganha um plano parecido com o que ela era. */
function darPlanos(s: Simulacao): void {
  const c = s.construcoes;
  for (let i = 0; i < s.pessoas.usados; i++)
    if (s.cama[i] >= 0) s.cama[i] = (s.cama[i] >> 3) * CAMA + (s.cama[i] & 7);
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k]) continue;
    const tipo = c.oQueE(k);
    if (!temPlano(tipo)) continue;
    c.definirPlano(k, planoAntigo(tipo, c.x[k], c.z[k], c.acabamento[k]));
    if (c.tipo[k] === TipoConstrucao.Obra) conferirObra(s, k);
    // Para não caírem todas de velhas no mesmo dia.
    else c.dano[k] = ((c.x[k] * 7 + c.z[k] * 13) % 1) ** 2 * 0.4;
  }
}

/** Refaz o mundo salvo. A foto passa a pertencer à simulação (não reutilize o objeto). */
export function restaurar(config: ConfigMundo, foto: Foto, terra?: Terra): Simulacao {
  const s = new Simulacao(config, terra);
  if (s.natureza) {
    s.natureza.restaurar(foto.natureza as FotoNatureza);
    delete foto.natureza;
  }
  // Mundos de antes da correção da água: o terreno mudou, então plantas e pedras são as novas.
  const antigo = foto.versaoTerreno !== s.versaoTerreno;
  if (antigo) {
    delete foto.recursos;
    foto.versaoTerreno = s.versaoTerreno;
  }
  const semRelogio = !foto.relogio;
  const longe = foto.multidao as Obj | undefined;
  delete foto.multidao;
  // Antes dos planos, a cama de cada um era contada de oito em oito.
  const semPlanos = !(foto.construcoes as Obj).planos;
  // A vaga na casa era contada de 32 em 32 antes dos prédios.
  if (!foto.vagasPorCasa && !semPlanos) {
    const cama = foto.cama as Int32Array;
    for (let i = 0; i < cama.length; i++) if (cama[i] >= 0) cama[i] = (cama[i] >> 5) * CAMA + (cama[i] & 31);
  }
  const semRuas = foto.comRuas === undefined;
  const semCostumes = !(foto.pessoas as Obj).segue;
  abrirGente(s, foto);
  aplicar(s as unknown as Obj, foto);
  s.pessoas.refazerMapa();
  s.construcoes.refazerQuadrados();
  // Grupos de antes das aldeias não tinham esses campos.
  s.grupos.forEach((g, k) => (s.grupos[k] = { ...GRUPO_NOVO, ...g }));
  if (longe) s.multidao.restaurar(longe, s.pessoas);
  verGruposCheios(s);
  // Antes, cada cidade tinha um plano inclinado em vez de quarteirões aplainados.
  for (const a of s.aterros) {
    const t = a.tipo < 0 && !a.quadras ? s.grupos[a.g]?.tracado : null;
    if (t) [a.malha, a.quadras] = [t.malha, t.quadras.slice()];
  }
  s.globo?.terra.aterros.por(s.aterros);
  if (semRuas) ruasDeAntes(s);
  // Antes da rede, o trilho corria ao lado da estrada, e nenhuma delas tinha altura própria.
  const antiga = s.vias.length && (s.vias.some((v) => 'trilho' in v) || s.vias.every((v) => !v.h));
  if (s.globo && antiga) refazerRede(s);
  if (s.globo && !foto.comAcessos) sitiosDeAntes(s);
  if (!(s.globo && antiga)) acertarEstradas(s);
  s.versaoGrupos++;
  if (semRelogio) s.atualizarRelogio();
  if (semPlanos) darPlanos(s);
  if (antigo) acomodar(s);
  // Ideias plantadas antes de existirem as ações mais novas não dizem nada sobre elas.
  for (const d of s.ideias.values())
    if (d.acoes.length < N_ACOES) {
      const acoes = new Float32Array(N_ACOES);
      acoes.set(d.acoes);
      d.acoes = acoes;
    }
  if (semCostumes) {
    s.diario.contagem.costume ??= 0;
    costumesDeAntes(s);
  }
  s.gradePessoas.reconstruir(s.pessoas.usados, s.pessoas.vivo, s.pessoas.x, s.pessoas.z);
  return s;
}
