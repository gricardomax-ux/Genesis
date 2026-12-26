import { vagasFixas } from '../../shared/lugares';
import { raioDaCidade } from '../cidade';
import { inventario } from '../multidao/erguer';
import { dist, dx, leste } from '../mundo/geo';
import type { Simulacao } from '../simulacao';
import { M } from '../../shared/materiais';
import { K } from '../cultura/conhecimentos';
import { deposito } from '../obras';
import type { AldeiaVista } from '../../shared/protocolo';
import { Bioma } from '../../shared/tipos';
import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { TipoConstrucao } from '../mundo/construcoes';
import { type Grupo, nomeCom, relacaoGrupos } from './grupos';
import { emGuerra } from './guerras';

/** Até que distância do acampamento uma construção ainda faz parte do lugar. */
const raioDoLugar = (s: Simulacao, g: number) => Math.max(48, raioDaCidade(s.tamanho(g)));

const ehMoradiaFirme = (tipo: number) => tipo === TipoConstrucao.Casa || vagasFixas(tipo) > 0;

/** Como se chama um lugar, conforme a gente que vive nele. */
const TAMANHOS: [number, string][] = [
  [20000, 'Metrópole'],
  [1500, 'Cidade'],
  [250, 'Vila'],
  [0, 'Aldeia'],
];

/** O que um povo já ergueu no lugar onde vive. */
export function obrasDoGrupo(
  s: Simulacao,
  g: number,
): {
  casas: number;
  sobrados: number;
  rocas: number;
  animais: number;
} {
  const c = s.construcoes;
  const grupo = s.grupos[g];
  const o = { casas: 0, sobrados: 0, rocas: 0, animais: 0 };
  const raio = raioDoLugar(s, g);
  const r = s.multidao.resumos.get(g);
  if (r?.obras) {
    const { tem } = inventario(s, g, r);
    for (const q of r.obras) if (q.tipo === TipoConstrucao.Curral) o.animais += q.valor;
    return {
      ...o,
      sobrados: tem[TipoConstrucao.Sobrado],
      casas: tem.reduce((n, v, t) => n + (ehMoradiaFirme(t) ? v : 0), 0),
      rocas: tem[TipoConstrucao.Roca],
    };
  }
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || c.grupo[k] !== g) continue;
    if (Math.abs(dx(grupo.x, grupo.z, c.x[k], c.z[k])) > raio || Math.abs(c.z[k] - grupo.z) > raio) continue;
    if (ehMoradiaFirme(c.tipo[k])) {
      o.casas++;
      if (c.tipo[k] !== TipoConstrucao.Casa) o.sobrados++;
    } else if (c.tipo[k] === TipoConstrucao.Roca) o.rocas++;
    else if (c.tipo[k] === TipoConstrucao.Curral) o.animais += c.valor[k];
  }
  return o;
}

/** Comida guardada pelo grupo. */
export function estoqueDoGrupo(s: Simulacao, g: number): number {
  const k = s.pilhaDoGrupo(g, false);
  return k >= 0 ? s.construcoes.valor[k] : 0;
}

/**
 * Uma vez por dia: um povo que ergueu casas firmes, tira comida da terra e não sai mais do lugar
 * passa a ser uma aldeia. Se as casas caem ou quase todos vão embora, deixa de ser.
 */
export function rotinaAldeias(s: Simulacao): void {
  for (const g of s.gruposCheios) {
    const membros = s.membros[g.id];
    const obras = obrasDoGrupo(s, g.id);
    if (!g.aldeia) {
      const parado = s.tempo - g.fundado > SEGUNDOS_POR_ANO;
      if (obras.casas < 2 || membros.length < 12 || !parado || (!obras.rocas && obras.animais < 2)) continue;
      virarAldeia(s, g, obras.casas, obras.rocas > 0);
    } else if (obras.casas === 0 || membros.length < 6) deixarDeSerAldeia(s, g);
  }
}

export function virarAldeia(s: Simulacao, g: Grupo, casas: number, daRoca: boolean): void {
  const antes = nomeCom(g, 'O');
  g.aldeia = true;
  g.aldeiaDesde = s.tempo;
  g.nome = `Aldeia ${s.nomes.gerar(true)}`;
  s.evento(
    'aldeia',
    `${antes} não anda mais atrás de comida. Com ${casas} casas de barro e ${daRoca ? 'a roça' : 'a criação'}, o lugar virou ${nomeCom(g, 'o')}.`,
    g.lider ? [g.lider] : [],
  );
  for (const i of s.membros[g.id])
    s.pessoas.registrar(i, `${s.dataCurta()}: o lugar onde vive virou ${nomeCom(g, 'o')}.`);
}

/** Uma vez por dia: a aldeia que cresceu muito vira vila, a vila vira cidade... e o contrário também. */
export function medirCidades(s: Simulacao): void {
  for (const g of s.grupos) {
    if (!g.ativo || !g.aldeia) continue;
    const n = s.tamanho(g.id);
    const [antes, ...resto] = g.nome.split(' ');
    const era = TAMANHOS.findIndex((t) => t[1] === antes);
    if (era < 0) continue;
    const eh = TAMANHOS.findIndex((t) => n >= t[0]);
    // Só deixa de ser cidade quem perdeu mesmo muita gente.
    if (eh === era || (eh > era && n > TAMANHOS[era][0] * 0.7)) continue;
    const nome = `${TAMANHOS[eh][1]} ${resto.join(' ')}`;
    if (eh < era)
      s.evento('aldeia', `${nomeCom(g, 'O')} cresceu tanto que agora é ${nomeCom({ nome }, 'o')}.`, []);
    g.nome = nome;
    s.versaoGrupos++;
  }
}

/** O povo perdeu as casas ou foi embora: volta a ser só um bando. */
export function deixarDeSerAldeia(s: Simulacao, g: Grupo): void {
  const p = s.pessoas;
  const antes = nomeCom(g, 'O');
  const l = g.lider ? p.indiceDoUid(g.lider) : -1;
  let ref = l;
  if (ref < 0) for (const i of s.membros[g.id]) if (ref < 0 || p.idade[i] > p.idade[ref]) ref = i;
  g.aldeia = false;
  const nome = ref >= 0 ? p.nomes[ref] : g.lider ? s.nomeConhecido(g.lider) : '';
  g.nome = nome ? `Bando de ${nome}` : `Bando de ${s.nomes.gerar(false)}`;
  s.evento('aldeia', `${antes} foi abandonada. Quem sobrou vive como ${nomeCom(g, 'o')}.`, []);
}

/** Nome e lugar de cada aldeia, para o mapa. */
export function aldeiasNoMapa(s: Simulacao): AldeiaVista[] {
  const { olhar } = s;
  // No planeta, só as que dá para ler na tela.
  const perto = olhar && s.globo ? s.gruposPerto(olhar.x, olhar.z, 7000) : s.grupos;
  return perto
    .filter((g) => g.ativo && g.aldeia)
    .map((g) => ({
      id: g.id,
      nome: g.nome,
      x: g.x,
      z: g.z,
      gente: s.tamanho(g.id),
      cor: g.cor,
      emGuerra: s.guerras.some((w) => w.a === g.id || w.b === g.id),
    }));
}

/** O que o povo tem no lugar onde vive, em palavras. */
export function descreverObras(s: Simulacao, g: number): string[] {
  const o = obrasDoGrupo(s, g);
  const l: string[] = [];
  const n = (q: number, um: string, varios: string) => q && l.push(`${q} ${q === 1 ? um : varios}`);
  n(o.casas, o.sobrados ? 'casa' : 'casa de barro', o.sobrados ? 'casas' : 'casas de barro');
  n(o.rocas, 'roça', 'roças');
  n(o.animais, 'bicho no curral', 'bichos no curral');
  const k = s.pilhaDoGrupo(g, false);
  if (k >= 0 && s.construcoes.tipo[k] === TipoConstrucao.Celeiro) {
    const porPessoa = s.construcoes.valor[k] / Math.max(1, s.tamanho(g));
    l.push(porPessoa > 60 ? 'celeiro cheio' : porPessoa > 15 ? 'celeiro com comida' : 'celeiro quase vazio');
  }
  return l;
}

// ---------------------------------------------------------------------------
// Trocas
// ---------------------------------------------------------------------------

/** O que um povo pode levar para trocar. */
export type Bem = 'comida' | 'pedra' | 'conchas' | 'potes' | 'peles' | 'cobre' | 'estanho';
/** Pedras de metal que um povo leva a outro, tiradas do monte. */
export const MINERIO: Partial<Record<Bem, M>> = { cobre: M.Malaquita, estanho: M.Estanho };
export const CARGA_MINERIO = 3;

export const NOMES_BENS: Record<Bem, string> = {
  comida: 'comida',
  pedra: 'pedra boa de lascar',
  conchas: 'conchas do mar',
  potes: 'potes de barro',
  peles: 'peles',
  cobre: 'pedra verde de cobre',
  estanho: 'pedra escura de estanho',
};

const PERTO_DA_PEDRA = 60;
const PERTO_DO_MAR = 130;
const PERTO_DO_BARRO = 35;

/** Quantos do grupo sabem algo. */
function quantosSabem(s: Simulacao, g: number, k: K): number {
  let n = 0;
  for (const i of s.membros[g]) if (s.pessoas.sabe(i, k)) n++;
  return n;
}

/** Um ponto de areia onde a onda bate, se o mar fica perto de (x, z). */
export function praiaPerto(s: Simulacao, x: number, z: number): [number, number] | null {
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const em = (d: number): [number, number] => [x + Math.sin(a) * d * leste(z), z + Math.cos(a) * d];
    for (let d = PERTO_DO_MAR; d >= PERTO_DO_MAR / 2; d -= PERTO_DO_MAR / 2) {
      if (s.nav.bioma(...em(d)) !== Bioma.Mar) continue;
      // Volta da água para a terra até achar onde pisar.
      for (let v = d; v > 8; v -= 3)
        if (s.nav.passavel(...em(v)) && s.nav.bioma(...em(v)) !== Bioma.Mar) return em(v);
    }
  }
  return null;
}

function marPerto(s: Simulacao, x: number, z: number): boolean {
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (const f of [0.5, 1])
      if (
        s.nav.bioma(x + Math.sin(a) * PERTO_DO_MAR * f * leste(z), z + Math.cos(a) * PERTO_DO_MAR * f) ===
        Bioma.Mar
      )
        return true;
  }
  return false;
}

/** O que o lugar e o saber de um povo dão a ele, e pode faltar aos outros. */
export function bensDoGrupo(s: Simulacao, g: number): Bem[] {
  const { x, z } = s.grupos[g];
  const bens: Bem[] = [];
  // Pedra de metal só interessa a quem já sabe tirar metal dela.
  const d = deposito(s, g);
  for (const b of ['estanho', 'cobre'] as const)
    if (s.construcoes.quantos(d, MINERIO[b]!) >= CARGA_MINERIO) bens.push(b);
  if (estoqueDoGrupo(s, g) > 60 + s.membros[g].length * 4) bens.push('comida');
  if (s.gradePedras.maisProximo(x, z, PERTO_DA_PEDRA) >= 0) bens.push('pedra');
  if (marPerto(s, x, z)) bens.push('conchas');
  if (s.campoAgua.distanciaEm(x, z) < PERTO_DO_BARRO && quantosSabem(s, g, K.Ceramica) >= 2)
    bens.push('potes');
  if (quantosSabem(s, g, K.Roupa) >= 2 && quantosSabem(s, g, K.Lanca) >= 2) bens.push('peles');
  return bens;
}

/** Uma troca possível: quem está do outro lado, o que se leva e o que se traz. */
export interface Negocio {
  com: number;
  leva: Bem;
  traz: Bem;
}

/** Memória das trocas entre dois povos. */
export interface HistoricoTrocas {
  n: number;
  ultima: number;
}

export const chaveGrupos = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/**
 * Uma vez por dia: cada grupo repara em qual vizinho tem algo que falta aqui e precisa de algo
 * que aqui sobra. Só vale a pena se os dois lados ganham.
 */
export function procurarNegocios(s: Simulacao): void {
  const bens: Bem[][] = s.grupos.map(() => []);
  for (const g of s.gruposCheios) if (s.membros[g.id].length >= 5) bens[g.id] = bensDoGrupo(s, g.id);
  s.negocios = s.grupos.map((g) => {
    if (!bens[g.id].length) return null;
    let melhor: Negocio | null = null;
    let nota = 0;
    for (const o of s.gruposCheios) {
      if (o === g || !bens[o.id].length || Math.abs(o.z - g.z) > 420) continue;
      const d = dist(o.x, o.z, g.x, g.z);
      const rel = relacaoGrupos(s, g.id, o.id);
      if (d > 420 || rel < -0.15 || emGuerra(s, g.id, o.id)) continue;
      const serve = (de: number, para: number) =>
        bens[de].find((b) => !bens[para].includes(b) && (!MINERIO[b] || quantosSabem(s, para, K.Cobre) > 0));
      const leva = serve(g.id, o.id);
      const traz = serve(o.id, g.id);
      if (!leva || !traz) continue;
      const v = 1.2 - d / 420 + rel;
      if (v > nota) {
        nota = v;
        melhor = { com: o.id, leva, traz };
      }
    }
    return melhor;
  });
}

/** Com quem o povo trocou no último ano, de quem mais trocou para quem menos. */
export function parceirosDeTroca(s: Simulacao, g: number): number[] {
  const l: [number, number][] = [];
  for (const [chave, h] of s.trocas) {
    const [a, b] = chave.split(':').map(Number);
    if ((a !== g && b !== g) || !h.n || s.tempo - h.ultima > SEGUNDOS_POR_ANO) continue;
    const o = a === g ? b : a;
    if (s.grupos[o]?.ativo) l.push([o, h.n]);
  }
  return l
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map((x) => x[0]);
}
