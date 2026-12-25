/**
 * Obras: nada aparece pronto. Alguém escolhe o lugar, o povo traz o material de cada parte e trabalha
 * nela, e a construção sobe do chão conforme o que já foi trazido e feito. Também cuida do monte de
 * materiais do acampamento.
 */
import { M, MATERIAIS, quantos, RECEITAS, type Etapa } from '../shared/materiais';
import { limparLugar } from './mundo/arvores';
import { NOMES_CONSTRUCAO, RAIO_CONSTRUCAO, TipoConstrucao } from './mundo/construcoes';
import { dist, leste } from './mundo/geo';
import { RAIO_JANGADA } from './ia/jangada';
import type { Simulacao } from './simulacao';

/** Começo de `itens` de uma obra: a parte em que está e o trabalho já feito nela. */
const ETAPA = 0;
const TRABALHO = 1;
const CABECA = 2;
/** Marca de "não havia nada que servisse por aqui": a parte sai sem esse material. */
const SEM = 255;
/** Até onde a obra de um povo é vista como dele. */
const RAIO_OBRA = 60;

const receitaDe = (s: Simulacao, k: number): Etapa[] => RECEITAS[s.construcoes.aux[k]] ?? [];

export function ehObra(s: Simulacao, k: number, g = -1): boolean {
  const c = s.construcoes;
  return k >= 0 && !!c.ativo[k] && c.tipo[k] === TipoConstrucao.Obra && (g < 0 || c.grupo[k] === g);
}

/** Marca no chão o lugar de uma obra. Devolve -1 se não couber em terra seca. */
export function abrirObra(
  s: Simulacao,
  tipo: TipoConstrucao,
  x: number,
  z: number,
  g: number,
  rot: number,
  uid: number,
  alcance = 5,
): number {
  // Entre escolher o lugar e chegar nele, outra pessoa pode ter marcado a mesma vaga.
  const cerca = tipo === TipoConstrucao.Cerca;
  const lugar = s.lugarSeco(x, z, RAIO_CONSTRUCAO[tipo], cerca ? 0 : alcance);
  if (!lugar || (!cerca && !s.cabe(tipo, ...lugar))) return -1;
  const k = s.erguer(tipo, ...lugar, g, 0, rot, uid, 0);
  if (k < 0) return -1;
  const c = s.construcoes;
  if (!cerca) limparLugar(s, ...lugar, RAIO_CONSTRUCAO[tipo]);
  c.tipo[k] = TipoConstrucao.Obra;
  c.aux[k] = tipo;
  const n = RECEITAS[tipo].length;
  c.itens.set(k, [...new Array<number>(CABECA + n * 2).fill(0), s.tempo]);
  c.versao++;
  return k;
}

/** Obras em andamento do povo, da mais adiantada à mais nova. */
export function obrasDoGrupo(s: Simulacao, g: number): number[] {
  const grupo = s.grupos[g];
  if (!grupo) return [];
  const c = s.construcoes;
  const l: number[] = [];
  c.doTipo(TipoConstrucao.Obra, grupo.x, grupo.z, RAIO_JANGADA, (k, d2) => {
    if (c.grupo[k] === g && (d2 < RAIO_OBRA ** 2 || c.aux[k] === TipoConstrucao.Jangada)) l.push(k);
  });
  return l.sort((a, b) => c.valor[b] - c.valor[a] || a - b);
}

/** Quantas obras de um tipo o povo já começou. */
export function obrasDoTipo(s: Simulacao, g: number, tipo: TipoConstrucao): number {
  let n = 0;
  for (const k of obrasDoGrupo(s, g)) if (s.construcoes.aux[k] === tipo) n++;
  return n;
}

export const etapaAtual = (s: Simulacao, k: number): number => s.construcoes.itens.get(k)?.[ETAPA] ?? 0;

/** A etapa em andamento, com o que as mãos fazem nela. */
export function etapaDe(s: Simulacao, k: number): Etapa | undefined {
  return receitaDe(s, k)[etapaAtual(s, k)];
}

/** Material escolhido para uma etapa (ou -1 se ainda não se escolheu, -2 se vai sem). */
export function materialDaEtapa(s: Simulacao, k: number, e: number): number {
  const n = receitaDe(s, k).length;
  const m = s.construcoes.itens.get(k)?.[CABECA + n + e] ?? 0;
  return m === SEM ? -2 : m - 1;
}

export function escolherMaterial(s: Simulacao, k: number, e: number, m: number): void {
  const it = s.construcoes.itens.get(k);
  const receita = receitaDe(s, k);
  if (!it || !receita[e]) return;
  it[CABECA + receita.length + e] = m === -2 ? SEM : m + 1;
}

/** Quanto do material da etapa ainda falta chegar. */
export function falta(s: Simulacao, k: number, e: number): number {
  const m = materialDaEtapa(s, k, e);
  if (m === -2) return 0;
  const opcoes = receitaDe(s, k)[e]?.opcoes ?? [];
  const [, precisa] = opcoes.find(([q]) => q === m) ?? opcoes[0] ?? [0, 0];
  return Math.max(0, precisa - (s.construcoes.itens.get(k)?.[CABECA + e] ?? 0));
}

/** Em que etapa este material ainda entra, ou -1. */
export function ondeEntra(s: Simulacao, k: number, m: number): number {
  const receita = receitaDe(s, k);
  for (let e = etapaAtual(s, k); e < receita.length; e++) {
    const escolhido = materialDaEtapa(s, k, e);
    const serve = escolhido === m || (escolhido === -1 && receita[e].opcoes.some(([q]) => q === m));
    if (serve && falta(s, k, e) > 0) return e;
  }
  return -1;
}

/** Entrega material na obra. Devolve quanto sobrou na mão. */
export function entregar(s: Simulacao, k: number, m: number, qtd: number): number {
  const it = s.construcoes.itens.get(k);
  let resta = qtd;
  while (it && resta > 0) {
    const e = ondeEntra(s, k, m);
    if (e < 0) break;
    if (materialDaEtapa(s, k, e) === -1) escolherMaterial(s, k, e, m);
    const n = Math.min(resta, falta(s, k, e));
    it[CABECA + e] += n;
    resta -= n;
  }
  return resta;
}

/** Segundos de trabalho que o material já trazido permite na etapa atual. */
export function trabalhoPossivel(s: Simulacao, k: number): number {
  const et = etapaDe(s, k);
  const it = s.construcoes.itens.get(k);
  if (!et || !it) return 0;
  return Math.max(0, et.trabalho * parteTrazida(s, k, it[ETAPA]) - it[TRABALHO]);
}

/** Vale pôr as mãos na obra agora? (Com tudo trazido, sempre; senão, só se render um pouco.) */
export const daParaTrabalhar = (s: Simulacao, k: number): boolean =>
  trabalhoPossivel(s, k) > (falta(s, k, etapaAtual(s, k)) > 0 ? 0.5 : 0);

/** Quando a obra foi marcada no chão. */
export const abertaEm = (s: Simulacao, k: number): number => s.construcoes.itens.get(k)?.at(-1) ?? 0;

function parteTrazida(s: Simulacao, k: number, e: number): number {
  const f = falta(s, k, e);
  if (f <= 0) return 1;
  const tem = s.construcoes.itens.get(k)?.[CABECA + e] ?? 0;
  return tem / (tem + f);
}

/**
 * Alguém trabalha `dt` segundos na obra. A parte só avança até onde vai o material.
 * Devolve 'pronta' quando a última parte termina, 'parada' se falta material.
 */
export function trabalhar(s: Simulacao, k: number, dt: number): 'segue' | 'parada' | 'pronta' {
  const c = s.construcoes;
  const it = c.itens.get(k);
  const receita = receitaDe(s, k);
  if (!it || !receita.length) return 'parada';
  const et = receita[it[ETAPA]];
  const pode = trabalhoPossivel(s, k);
  it[TRABALHO] += Math.min(dt, pode);
  if (it[TRABALHO] >= et.trabalho - 0.01) {
    it[ETAPA]++;
    it[TRABALHO] = 0;
    c.versao++;
    if (it[ETAPA] >= receita.length) {
      concluir(s, k);
      return 'pronta';
    }
  } else if (pode <= dt) {
    c.valor[k] = progresso(it, receita);
    return 'parada';
  }
  c.valor[k] = progresso(it, receita);
  return 'segue';
}

const progresso = (it: number[], receita: Etapa[]) =>
  it[ETAPA] + it[TRABALHO] / (receita[it[ETAPA]]?.trabalho ?? 1);

/** A última parte ficou pronta: a obra vira a construção. */
export function concluir(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const tipo = c.aux[k] as TipoConstrucao;
  const receita = RECEITAS[tipo];
  const cobre = tipo >= TipoConstrucao.Jangada ? -1 : materialDaEtapa(s, k, receita.length - 1);
  c.tipo[k] = tipo;
  c.aux[k] = 0;
  c.valor[k] = 0;
  c.acabamento[k] = cobre >= 0 ? cobre + 1 : 0;
  c.itens.delete(k);
  c.versao++;
  s.obraPronta(k);
}

/** Uma obra pronta na hora (testes, mundos começando). */
export function erguerPronta(s: Simulacao, tipo: TipoConstrucao, x: number, z: number, g: number): number {
  const k = abrirObra(s, tipo, x, z, g, 0, 0);
  if (k >= 0) concluir(s, k);
  return k;
}

const ARTIGO = [
  'a fogueira',
  'o abrigo',
  'a cabana',
  'a cerca',
  'o totem',
  '',
  '',
  '',
  '',
  'a roça',
  'o curral',
  'a casa',
  'o celeiro',
  '',
  '',
  '',
  '',
  'a jangada',
  'o forno',
];
/** "uma cabana", "um abrigo". */
export const umaObra = (tipo: number): string => aObra(tipo).replace(/^a /, 'uma ').replace(/^o /, 'um ');
export const aObra = (tipo: number): string => ARTIGO[tipo] || NOMES_CONSTRUCAO[tipo] || 'a obra';

/** O que ainda falta trazer, em palavras: "3 troncos e 12 galhos". */
export function faltas(s: Simulacao, k: number, quantas = 2): string {
  const receita = receitaDe(s, k);
  const l: string[] = [];
  for (let e = etapaAtual(s, k); e < receita.length && l.length < quantas; e++) {
    const f = falta(s, k, e);
    if (f <= 0) continue;
    const m = materialDaEtapa(s, k, e);
    l.push(quantos(m >= 0 ? m : receita[e].opcoes[0][0], f));
  }
  return l.join(' e ');
}

/** Materiais já trazidos e ainda não usados: [material, quantos]. */
export function trazidos(s: Simulacao, k: number): [number, number][] {
  const it = s.construcoes.itens.get(k);
  const receita = receitaDe(s, k);
  const l: [number, number][] = [];
  if (!it) return l;
  for (let e = it[ETAPA]; e < receita.length; e++) {
    const m = materialDaEtapa(s, k, e);
    const gasto = e === it[ETAPA] ? it[TRABALHO] / receita[e].trabalho : 0;
    const total = it[CABECA + e] + falta(s, k, e);
    const n = Math.round(it[CABECA + e] - total * gasto);
    if (m >= 0 && n > 0) l.push([m, n]);
  }
  return l;
}

// ---------------------------------------------------------------------------
// Monte de materiais do acampamento
// ---------------------------------------------------------------------------

export function deposito(s: Simulacao, g: number, criar = false): number {
  const grupo = s.grupos[g];
  if (!grupo) return -1;
  const c = s.construcoes;
  const k = c.maisProxima(TipoConstrucao.Deposito, grupo.x, grupo.z, 45, (q) => c.grupo[q] === g);
  if (k >= 0 || !criar) return k;
  for (let t = 0; t < 14; t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = 6 + t * 0.6;
    const x = grupo.x + Math.sin(a) * d * leste(grupo.z);
    const z = grupo.z + Math.cos(a) * d;
    if (s.nav.passavel(x, z) && s.cabe(TipoConstrucao.Deposito, x, z, grupo))
      return s.erguer(TipoConstrucao.Deposito, x, z, g, 0, a, 0, 4);
  }
  return -1;
}

/** Larga no monte do povo o que a pessoa traz nas mãos. */
export function guardarCarga(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  if (!p.carga[i]) return false;
  const d = deposito(s, p.bando[i], true);
  if (d >= 0) {
    s.construcoes.mexer(d, p.carga[i] - 1, p.cargaQtd[i]);
    s.construcoes.versao++;
  }
  p.carga[i] = p.cargaQtd[i] = 0;
  return d >= 0;
}

/** Pôr algo no monte sem ninguém carregar (couro de um bicho do curral, por exemplo). */
export function guardarNoMonte(s: Simulacao, g: number, m: M, n: number): void {
  const d = deposito(s, g, true);
  if (d >= 0) s.construcoes.mexer(d, m, n);
}

/** Montes que a tela desenha: x, z, material, quantos. */
export function montes(s: Simulacao): Float32Array {
  const c = s.construcoes;
  const out: number[] = [];
  /** Um monte de cada material, lado a lado em volta de um ponto. */
  const arrumar = (k: number, l: [number, number][], raio: number) => {
    l.forEach(([m, n], q) => {
      const a = c.rot[k] + 0.6 + (q / Math.max(6, l.length)) * Math.PI * 2;
      out.push(c.x[k] + Math.sin(a) * raio * leste(c.z[k]), c.z[k] + Math.cos(a) * raio, m, n);
    });
  };
  for (const [k, it] of c.itens) {
    if (!c.ativo[k]) continue;
    if (c.tipo[k] === TipoConstrucao.Deposito) {
      const l = it.map((n, m): [number, number] => [m, Math.floor(n)]).filter(([, n]) => n > 0);
      arrumar(k, l, l.length > 1 ? 1.5 : 0);
    } else if (c.tipo[k] === TipoConstrucao.Obra) arrumar(k, trazidos(s, k), c.raioDe(k) + 0.4);
  }
  return Float32Array.from(out);
}

/** Quem mora aqui e está a menos de `raio` do acampamento. */
export function noAcampamento(s: Simulacao, i: number, raio: number): boolean {
  const g = s.grupos[s.pessoas.bando[i]];
  return !!g && dist(g.x, g.z, s.pessoas.x[i], s.pessoas.z[i]) < raio;
}

/** Quanto a pessoa leva de um material por viagem. */
export function cabeNaMao(s: Simulacao, i: number, m: number, cesto: boolean): number {
  const d = MATERIAIS[m];
  const v = d.leva * (cesto && d.noCesto ? 1.6 : 1) * (s.pessoas.idade[i] < 14 ? 0.5 : 1);
  return Math.max(1, Math.round(v));
}
