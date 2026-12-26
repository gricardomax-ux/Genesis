/**
 * De aldeia a cidade. Um povo que aprendeu a fazer rua risca uma malha em volta da praça, abre as ruas uma a
 * uma, põe as casas em fila e deixa para trás o que era do acampamento: a cerca, o totem, as cabanas, a
 * muralha. Quem sabe mexer na terra corta os morros e aterra as baixadas até a cidade ficar no plano.
 */
import { lancarNaAgua } from '../ia/jangada';
import { type Aterro, RAMPA } from '../../shared/aterros';
import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { lugarDe, LUGARES, vagasFixas } from '../../shared/lugares';
import { efeitosDe, ehMoradia, type Plano } from '../../shared/plano';
import {
  ateARua,
  CALCADA,
  MEIO_FIO,
  codigo,
  deCodigo,
  daMalha,
  ehParque,
  type Lote,
  lotesDaIndustria,
  lotesDe,
  type Malha,
  naMalha,
  postesDe,
  quarteiraoDe,
  quintaisDe,
  QU,
  QV,
  ruaDaFrente,
  ruaDoLado,
  ruasEmVolta,
  trechoDe,
} from '../../shared/tracado';
import { K, N_CONHECIMENTOS } from '../cultura/conhecimentos';
import { chaveSemVaga, raioDaCidade } from '../cidade';
import type { Simulacao } from '../simulacao';
import { type Grupo, mudarAcampamento } from '../social/grupos';
import { limparLugar } from './arvores';
import { ehBarco, ehVolta, MAIOR_RAIO, RAIO_MURALHA, TipoConstrucao as Tc } from './construcoes';
import { cortarNaCidade, trilhoEm } from './estradas';
import { dist, leste } from './geo';
import { acessos, arrumarBarcos, CAIS, fecharSitio } from './sitios';

export interface Tracado {
  malha: Malha;
  praca: [number, number];
  /** Quarteirões da cidade (ver `codigo`), na ordem em que ela cresceu. */
  quadras: number[];
  /** Os que são do distrito industrial: ali não há casa, e fora dali não há fábrica. */
  industria?: number[];
  /** Ruas prontas, e as que faltam abrir. */
  ruas: number[];
  fila: number[];
  /** Até onde vai a primeira da fila (0 a 1). */
  feito: number;
  /** Quantas ruas já têm asfalto, e até onde vai a que está sendo asfaltada. */
  asfalto: number;
  asfaltando: number;
  /** Do meio da praça à esquina mais longe (m). */
  raio: number;
  /** Até onde a terra já foi aplainada (m). */
  terra: number;
  desde: number;
}

/** Gente que baste para precisar de ruas. */
const MINIMO = 45;
const MAIOR_CIDADE = 230;
/** Cidades mais perto que isto seguem a mesma malha: quando crescem, as ruas se encontram. */
const MESMA_MALHA = 460;
const PARTE_QUE_SABE = 0.15;

interface Indice {
  nq: number;
  nr: number;
  quadras: Set<number>;
  ruas: Set<number>;
}
const indices = new WeakMap<Tracado, Indice>();
function indice(t: Tracado): Indice {
  let i = indices.get(t);
  if (!i || i.nq !== t.quadras.length || i.nr !== t.ruas.length)
    indices.set(
      t,
      (i = {
        nq: t.quadras.length,
        nr: t.ruas.length,
        quadras: new Set(t.quadras),
        ruas: new Set(t.ruas),
      }),
    );
  return i;
}

export const tracadoDe = (s: Simulacao, g: number): Tracado | null => s.grupos[g]?.tracado ?? null;

/** Até onde vai o lugar onde o povo vive (m). */
export function raioDoPovo(s: Simulacao, g: number): number {
  const r = raioDaCidade(s.tamanho(g));
  const t = tracadoDe(s, g);
  return t ? Math.max(r, t.raio + 6) : r;
}

/** Mais longe do meio do que isto já não há ruas: é onde ficam roças, currais e túmulos. */
export const foraDasRuas = (s: Simulacao, g: number): number => {
  const t = tracadoDe(s, g);
  return t ? t.raio * 0.72 + 6 : 0;
};

/** Até onde vai a maior de todas: duas que se juntaram passam do tamanho que uma sozinha teria. */
const maiores = new WeakMap<Simulacao, { versao: number; raio: number }>();
function maiorRaio(s: Simulacao): number {
  const versao = s.versaoRuas + s.comRuas * 1e7;
  let m = maiores.get(s);
  if (m?.versao !== versao) {
    let raio = MAIOR_CIDADE;
    for (const g of s.grupos) if (g.ativo && g.tracado) raio = Math.max(raio, g.tracado.raio);
    maiores.set(s, (m = { versao, raio }));
  }
  return m!.raio;
}

/** As cidades com ruas que alcançam este ponto. */
export function cidadesPerto(s: Simulacao, x: number, z: number, folga: number): Grupo[] {
  return s
    .gruposPerto(x, z, maiorRaio(s) + folga)
    .filter((g) => g.ativo && g.tracado && dist(g.x, g.z, x, z) < g.tracado.raio + folga + 2);
}

function dentro(t: Tracado, x: number, z: number, folga: number): boolean {
  const { quadras } = indice(t);
  const [u, v] = naMalha(t.malha, x, z);
  if (quadras.has(codigo(...quarteiraoDe(u, v)))) return true;
  // A rua da borda sai um pouco do quarteirão.
  const f = folga + CALCADA;
  for (const [a, b] of [
    [f, 0],
    [-f, 0],
    [0, f],
    [0, -f],
    [f, f],
    [f, -f],
    [-f, f],
    [-f, -f],
  ])
    if (quadras.has(codigo(...quarteiraoDe(u + a, v + b)))) return true;
  return false;
}

/** O povo em cujas ruas e quarteirões este ponto cai, ou -1. */
export function cidadeEm(s: Simulacao, x: number, z: number, folga = 0, menos = -1): number {
  if (!s.comRuas) return -1;
  for (const g of cidadesPerto(s, x, z, folga + CALCADA))
    if (g.id !== menos && dentro(g.tracado!, x, z, folga)) return g.id;
  return -1;
}

/**
 * Quem anda pela cidade vai pela calçada, de esquina em esquina: o próximo ponto no caminho até (x, z),
 * ou null se já dá para ir direto.
 */
export function pelaRua(s: Simulacao, i: number, x: number, z: number): [number, number] | null {
  const p = s.pessoas;
  const t = s.comRuas ? tracadoDe(s, p.bando[i]) : null;
  if (!t || dist(p.x[i], p.z[i], x, z) < 14) return null;
  if (!dentro(t, p.x[i], p.z[i], 0) || !dentro(t, x, z, 0)) return null;
  const [u, v] = naMalha(t.malha, p.x[i], p.z[i]);
  const [tu, tv] = naMalha(t.malha, x, z);
  const [pi, pj] = quarteiraoDe(u, v);
  const [ti, tj] = quarteiraoDe(tu, tv);
  if (pi === ti && pj === tj) return null;
  // Cada um tem seu lado da rua.
  const lado = (p.uid[i] % 2 ? 1 : -1) * (MEIO_FIO + 0.9 + (p.uid[i] % 3) * 0.3);
  const [li, lj] = [Math.round(u / QU - 0.5), Math.round(v / QV - 0.5)];
  const linhaU = (k: number) => (k + 0.5) * QU + lado;
  const linhaV = (k: number) => (k + 0.5) * QV + lado;
  const naV = Math.abs(v - (lj + 0.5) * QV) < CALCADA + 1;
  const naU = Math.abs(u - (li + 0.5) * QU) < CALCADA + 1;
  const ir = (a: number, b: number) => daMalha(t.malha, a, b);
  // A esquina seguinte na direção do alvo.
  const seguinteU = tu > u ? (naU ? li + 1 : pi) : naU ? li - 1 : pi - 1;
  const seguinteV = tv > v ? (naV ? lj + 1 : pj) : naV ? lj - 1 : pj - 1;
  if (naV && (tj === lj || tj === lj + 1)) return Math.abs(tu - u) > 3 ? ir(tu, linhaV(lj)) : null;
  if (naU && (ti === li || ti === li + 1)) return Math.abs(tv - v) > 3 ? ir(linhaU(li), tv) : null;
  if (naU) return ir(linhaU(li), linhaV(seguinteV));
  if (naV) return ir(linhaU(seguinteU), linhaV(lj));
  // De dentro do quarteirão, sai para a rua da frente ou a de trás.
  return ir(u, linhaV(tj === pj ? lj : seguinteV));
}

// ---------------------------------------------------------------------------
// O que fica no passado
// ---------------------------------------------------------------------------

/** Quanto do povo sabe cada coisa (0 a 1). */
export function quantoSabe(s: Simulacao, g: number): (k: K) => number {
  const r = s.multidao.resumos.get(g);
  if (!r) {
    const n = Math.max(1, s.membros[g]?.length ?? 0);
    const sabem = s.saberDoGrupo(g);
    return (k) => sabem[k] / n;
  }
  const guardado = new Float32Array(N_CONHECIMENTOS).fill(-1);
  return (k) => {
    if (guardado[k] < 0) {
      let n = 0;
      for (const q of r.gente) if (s.multidao.sabeDe(q, k)) n++;
      guardado[k] = n / Math.max(1, r.gente.length);
    }
    return guardado[k];
  };
}

/** Com isto na vida de todo dia, ninguém mais ergue nem conserta aquilo. */
const SUCESSOR: Partial<Record<number, K>> = {
  [Tc.Totem]: K.Rua,
  [Tc.Cerca]: K.Rua,
  [Tc.Muralha]: K.Rua,
  [Tc.Abrigo]: K.Rua,
  [Tc.Cabana]: K.Rua,
  [Tc.Esteira]: K.Fabrica,
  [Tc.Moenda]: K.Moinho,
  [Tc.Moinho]: K.Eletricidade,
  [Tc.Tear]: K.Fabrica,
  [Tc.Carrinho]: K.Carro,
  [Tc.Arado]: K.Trator,
  [Tc.Forno]: K.Aco,
  [Tc.Jangada]: K.Vela,
  [Tc.Canoa]: K.Caravela,
  [Tc.Canhao]: K.Aviao,
  [Tc.Ferraria]: K.Fabrica,
  [Tc.CasaDeCura]: K.Vacina,
  [Tc.Poco]: K.Fonte,
};

/** Isto já ficou para trás neste povo? `sabe`: é coisa de todo dia ali? */
export function ficouParaTras(
  tipo: number,
  gente: number,
  urbana: boolean,
  sabe: (k: K) => boolean,
): boolean {
  if (tipo === Tc.Casa) return urbana && sabe(K.Sobrado) && (gente > 160 || sabe(K.Predio));
  const k = SUCESSOR[tipo] ?? lugarDe(tipo)?.ate;
  if (k === undefined || !sabe(k)) return false;
  // Um bando pequeno que só ouviu falar de rua ainda precisa de teto.
  if (tipo === Tc.Abrigo || tipo === Tc.Cabana) return sabe(K.Casa);
  if (tipo === Tc.Cerca || tipo === Tc.Muralha) return urbana;
  return true;
}

// ---------------------------------------------------------------------------
// Onde cada coisa vai
// ---------------------------------------------------------------------------

type Onde = 'lote' | 'quintal' | 'praca' | 'banca' | 'rua' | 'solto';

export function ondeFica(tipo: number): Onde {
  switch (tipo) {
    case Tc.Fogueira:
    case Tc.Fonte:
    case Tc.TorreDoRelogio:
      return 'praca';
    // Fica na beira da cidade, onde passa o trem.
    case Tc.Estacao:
      return 'solto';
    case Tc.Poste:
      return 'rua';
    case Tc.Pilha:
    case Tc.Forno:
    case Tc.Poco:
    case Tc.Tear:
    case Tc.Moenda:
    case Tc.Carrinho:
    case Tc.Arado:
    case Tc.Canhao:
      return 'quintal';
    case Tc.Esteira:
      return 'banca';
    case Tc.Casa:
    case Tc.Celeiro:
    case Tc.Deposito:
      return 'lote';
  }
  const l = lugarDe(tipo);
  return !l || l.fora || l.naAgua || ehVolta(tipo) ? 'solto' : 'lote';
}

/** Perto da praça, pela distância em que o povo procura por eles. */
const JUNTO = new Set<number>([Tc.Celeiro, Tc.Deposito, Tc.Pilha, Tc.Forno, Tc.Poco, Tc.Tear, Tc.Moenda]);
/** Barulho e fumaça ficam nas quadras de fora. */
const AFASTADO = new Set<number>([Tc.Moinho, Tc.Vidraria, Tc.Papelaria, Tc.Posto]);
export const ehIndustria = (tipo: number): boolean => !!lugarDe(tipo)?.industria;
const NA_PRACA: [number, number, number][] = [
  [-13, 0, 0],
  [13, 0, 0],
];
const PASSAGEIRO = new Set<number>([Tc.Corpo, Tc.ArvoreCaida, Tc.Carcaca, Tc.Pintura]);

/** Está no lugar certo da cidade, alinhada com a rua? */
export function noLugar(s: Simulacao, t: Tracado, k: number): boolean {
  const c = s.construcoes;
  const onde = ondeFica(c.oQueE(k));
  if (onde === 'solto') return true;
  const [u, v] = naMalha(t.malha, c.x[k], c.z[k]);
  // O poste fica na beira da rua, que pode ser a última da cidade.
  if (onde === 'rua' ? !dentro(t, c.x[k], c.z[k], 0) : !indice(t).quadras.has(codigo(...quarteiraoDe(u, v))))
    return false;
  if (c.tipo[k] === Tc.Fogueira) return true;
  // A praça e os parques não são lugar de casa nem de armazém.
  const [i, j] = quarteiraoDe(u, v);
  if ((onde === 'lote' || onde === 'quintal') && ((i === t.praca[0] && j === t.praca[1]) || ehParque(i, j)))
    return false;
  if (onde === 'lote' || onde === 'quintal')
    if (ehIndustria(c.oQueE(k)) !== !!t.industria?.includes(codigo(i, j))) return false;
  const giro = (c.rot[k] - t.malha.rot) / (Math.PI / 2);
  return Math.abs(giro - Math.round(giro)) < 0.01;
}

/** Conta como coisa que o povo tem, ou é resto do acampamento de antes? */
export function vale(s: Simulacao, g: number, k: number): boolean {
  const t = tracadoDe(s, g);
  return !t || noLugar(s, t, k);
}

export interface NoLote {
  x: number;
  z: number;
  rot: number;
}

/** O que está no caminho de algo desse raio: `null` se for do que não se tira dali. */
function noCaminho(
  s: Simulacao,
  g: number,
  t: Tracado,
  x: number,
  z: number,
  raio: number,
  trocaCasas: boolean,
): number[] | null {
  const c = s.construcoes;
  const tirar: number[] = [];
  let livre = true;
  c.perto(x, z, raio + MAIOR_RAIO, (k, d2) => {
    if (!livre || PASSAGEIRO.has(c.tipo[k]) || ehVolta(c.oQueE(k))) return;
    if (Math.sqrt(d2) >= (raio + c.raioDe(k)) * 0.94) return;
    if (c.grupo[k] !== g) livre = c.tipo[k] === Tc.Tumulo && !!tirar.push(k);
    else if (!noLugar(s, t, k) || c.tipo[k] === Tc.Roca || c.tipo[k] === Tc.Tumulo || c.tipo[k] === Tc.Curral)
      tirar.push(k);
    else if (trocaCasas && (c.tipo[k] === Tc.Casa || c.tipo[k] === Tc.Sobrado)) tirar.push(k);
    else livre = false;
  });
  return livre && tirar.length < 4 ? tirar : null;
}

const semente = (a: number, b: number) => {
  const n = Math.imul(a + 17, 0x5f356495) ^ Math.imul(b + 31, 0x1f123bb5);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};

/** Um lugar para isto na cidade, ou null. `perto`: onde a pessoa já marcou o chão. */
export function acharLote(
  s: Simulacao,
  g: number,
  tipo: number,
  raio: number,
  perto?: [number, number],
): (NoLote & { tirar: number[] }) | null {
  const t = tracadoDe(s, g);
  if (!t) return null;
  const onde = ondeFica(tipo);
  const [pi, pj] = t.praca;
  const [pu, pv] = [pi * QU, pj * QV];
  const { ruas } = indice(t);
  const alvo = perto && naMalha(t.malha, ...perto);
  const l: { lote: Lote; nota: number; troca: boolean }[] = [];
  const por = (lote: Lote, i: number, j: number) => {
    const d = Math.hypot(lote.u - pu, lote.v - pv);
    let nota = alvo ? Math.hypot(lote.u - alvo[0], lote.v - alvo[1]) * 4 : d;
    if (!alvo && !JUNTO.has(tipo)) {
      if (AFASTADO.has(tipo)) nota = -d * 0.7;
      nota += semente(lote.u * 8 + tipo, lote.v * 8 + g) * 24;
      // De frente para a praça ficam as coisas de todos.
      if (vagasFixas(tipo) || tipo === Tc.Casa) nota += Math.abs(i - pi) + Math.abs(j - pj) === 1 ? 26 : 0;
    }
    l.push({ lote, nota, troca: false });
    if (tipo === Tc.Predio) l.push({ lote, nota: nota + 30, troca: true });
  };
  if (onde === 'praca') {
    for (const [u, v, vira] of NA_PRACA) por({ u: pu + u, v: pv + v, vira }, pi, pj);
    for (const q of t.quadras) {
      const [i, j] = deCodigo(q);
      if (ehParque(i, j) && (i !== pi || j !== pj)) por({ u: i * QU, v: j * QV, vira: 0 }, i, j);
    }
  } else if (onde === 'banca') {
    // As bancas da feira, nos dois lados compridos da praça.
    for (let k = 0; k < 14; k++)
      por({ u: pu + ((k >> 1) - 3) * 5.4, v: pv + (k % 2 ? 11 : -11), vira: k % 2 ? Math.PI : 0 }, pi, pj);
  } else if (onde === 'rua') {
    for (const r of t.ruas) {
      const m = trechoDe(r);
      for (const p of postesDe(r)) por(p, ...quarteiraoDe(m.a[0], m.a[1]));
    }
  } else {
    if (onde === 'solto') return null;
    for (const q of t.quadras) {
      const [i, j] = deCodigo(q);
      if ((i === pi && j === pj) || ehParque(i, j)) continue;
      const industria = ehIndustria(tipo);
      if (industria !== !!t.industria?.includes(q)) continue;
      for (const lote of industria
        ? lotesDaIndustria(i, j)
        : onde === 'quintal'
          ? quintaisDe(i, j)
          : lotesDe(i, j, raio)) {
        const frente = lote.vira ? ruaDaFrente(i, j - 1) : ruaDaFrente(i, j);
        if (ruas.has(frente)) por(lote, i, j);
      }
    }
  }
  l.sort((a, b) => a.nota - b.nota);
  for (const { lote, troca } of l) {
    const [x, z] = daMalha(t.malha, lote.u, lote.v);
    if (alvo && Math.hypot(lote.u - alvo[0], lote.v - alvo[1]) > 40) break;
    if (onde === 'rua') {
      let livre = true;
      const rocas: number[] = [];
      s.construcoes.perto(x, z, 5, (k, d2) => {
        if (s.construcoes.oQueE(k) === Tc.Poste) livre &&= d2 > 9;
        else if (s.construcoes.tipo[k] === Tc.Roca && Math.sqrt(d2) < s.construcoes.raioDe(k) + 0.4)
          rocas.push(k);
      });
      if (livre) return { x, z, rot: t.malha.rot + lote.vira, tirar: rocas };
      continue;
    }
    if (!s.chaoSeco(x, z, raio)) continue;
    const tirar = noCaminho(s, g, t, x, z, raio, troca);
    if (tirar) return { x, z, rot: t.malha.rot + lote.vira, tirar };
  }
  return null;
}

/** Quantos lotes comuns ainda estão vazios (para de contar em `ate`). */
function lotesVazios(s: Simulacao, g: number, t: Tracado, ate: number): number {
  let n = 0;
  for (let k = t.quadras.length - 1; k >= 0 && n < ate; k--) {
    const [i, j] = deCodigo(t.quadras[k]);
    if ((i === t.praca[0] && j === t.praca[1]) || ehParque(i, j)) continue;
    if (t.industria?.includes(t.quadras[k])) continue;
    for (const { u, v } of lotesDe(i, j, 4.2))
      if (noCaminho(s, g, t, ...daMalha(t.malha, u, v), 4.2, false)) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Riscar a cidade
// ---------------------------------------------------------------------------

const PONTAS = [
  [0, 0],
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
  [0, -0.5],
  [0, 0.5],
  [-0.5, 0],
  [0.5, 0],
];

/** Dá para fazer um quarteirão ali? Seco, sem barranco e livre de outra gente. */
function serve(s: Simulacao, m: Malha, i: number, j: number, aplaina: boolean): boolean {
  let [min, max] = [Infinity, -Infinity];
  for (const [a, b] of PONTAS) {
    const [x, z] = daMalha(m, (i + a) * QU, (j + b) * QV);
    if (!s.chaoSeco(x, z, 5) || !s.nav.passavel(x, z)) return false;
    // Morro que a cidade já cortou não atrapalha mais.
    const h = !s.globo ? s.nav.altura(x, z) : s.globo.terra[aplaina ? 'semEstradas' : 'natural'](x, z);
    [min, max] = [Math.min(min, h), Math.max(max, h)];
  }
  return max - min < (aplaina ? 40 : 9);
}

/** Este quarteirão ficaria em cima do de outro povo? Na mesma malha, só se for o mesmo quarteirão. */
function emOutra(s: Simulacao, g: number, m: Malha, i: number, j: number, folga = 9): boolean {
  const [x, z] = daMalha(m, i * QU, j * QV);
  return cidadesPerto(s, x, z, 50).some((o) => {
    if (o.id === g) return false;
    const t = o.tracado!;
    if (t.malha.x === m.x && t.malha.z === m.z) return indice(t).quadras.has(codigo(i, j));
    return PONTAS.some(([a, b]) => dentro(t, ...daMalha(m, (i + a) * QU, (j + b) * QV), folga));
  });
}

/** O melhor jeito de deitar a malha em volta do povo: mais quarteirões secos e planos perto do meio. */
function riscar(s: Simulacao, g: Grupo, aplaina: boolean): { malha: Malha; praca: [number, number] } | null {
  for (const o of s.gruposPerto(g.x, g.z, MESMA_MALHA)) {
    if (!o.tracado || o.id === g.id) continue;
    const { malha } = o.tracado;
    const [i, j] = quarteiraoDe(...naMalha(malha, g.x, g.z));
    let melhor: [number, number] | null = null;
    let d = 75;
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        const [x, z] = daMalha(malha, a * QU, b * QV);
        const v = dist(x, z, g.x, g.z);
        if (v < d && serve(s, malha, a, b, aplaina) && !emOutra(s, g.id, malha, a, b))
          [d, melhor] = [v, [a, b]];
      }
    if (melhor) return { malha, praca: melhor };
  }
  const lx = leste(g.z);
  let melhor: Malha | null = null;
  let nota = 0;
  for (let r = 0; r < 6; r++)
    for (const [a, b] of [
      [0, 0],
      [18, 0],
      [-18, 0],
      [0, 18],
      [0, -18],
      [26, 26],
      [-26, 26],
      [26, -26],
      [-26, -26],
    ]) {
      const malha: Malha = { x: g.x + a * lx, z: g.z + b, lx, rot: (r / 6) * Math.PI - Math.PI / 2 };
      if (!serve(s, malha, 0, 0, aplaina) || emOutra(s, g.id, malha, 0, 0)) continue;
      let n = 1 - Math.hypot(a, b) * 0.02;
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++)
          if (serve(s, malha, i, j, aplaina)) n += 1 / (1 + Math.abs(i) + Math.abs(j));
      if (n > nota) [nota, melhor] = [n, malha];
    }
  return melhor && nota > 2 ? { malha: melhor, praca: [0, 0] } : null;
}

function fundar(s: Simulacao, g: Grupo, aplaina: boolean): Tracado | null {
  const r = riscar(s, g, aplaina);
  if (!r) return null;
  const t: Tracado = {
    ...r,
    quadras: [],
    ruas: [],
    fila: [],
    feito: 0,
    asfalto: 0,
    asfaltando: 0,
    raio: 0,
    terra: 0,
    desde: s.tempo,
  };
  const c = s.construcoes;
  const fogo = c.maisProxima(Tc.Fogueira, g.x, g.z, 30, (k) => c.grupo[k] === g.id);
  const [x, z] = daMalha(t.malha, t.praca[0] * QU, t.praca[1] * QV);
  mudarAcampamento(s, g.id, x, z);
  g.tracado = t;
  s.comRuas++;
  if (fogo >= 0) {
    const lenha = c.valor[fogo];
    c.remover(fogo);
    c.criar(Tc.Fogueira, x, z, g.id, lenha, t.malha.rot);
  }
  porQuadra(s, g, t, ...t.praca);
  s.evento(
    'descoberta',
    `${g.nome} riscou no chão uma praça e ruas com calçada: dali em diante, as casas novas ficam em fila.`,
    g.lider ? [g.lider] : [],
  );
  return t;
}

/** Mais um quarteirão: as ruas em volta entram na fila, e o que cresce ou se planta ali sai. */
function porQuadra(s: Simulacao, g: Grupo, t: Tracado, i: number, j: number): void {
  t.quadras.push(codigo(i, j));
  // A cidade cresceu até o que ficava fora dela: aquilo sai, e o povo acha outro lugar.
  for (const v of acessos(s).slice()) {
    const [u, w] = naMalha(t.malha, v.sitio!.x, v.sitio!.z);
    if (v.a === g.id && Math.abs(u - i * QU) < QU / 2 + 4 && Math.abs(w - j * QV) < QV / 2 + 4)
      fecharSitio(s, v);
  }
  // O que não tinha achado lugar tenta de novo.
  for (const l of LUGARES) s.semFonte.delete(chaveSemVaga(g.id, l.tipo));
  const vizinhas = s
    .gruposPerto(g.x, g.z, MAIOR_CIDADE + maiorRaio(s))
    .filter((o) => o.id !== g.id && o.tracado?.malha.x === t.malha.x && o.tracado.malha.z === t.malha.z);
  const novas = ruasEmVolta(i, j).filter(
    (r) =>
      !t.ruas.includes(r) &&
      !t.fila.includes(r) &&
      !vizinhas.some((o) => indice(o.tracado!).ruas.has(r) || o.tracado!.fila.includes(r)),
  );
  const [pu, pv] = [t.praca[0] * QU, t.praca[1] * QV];
  t.fila.push(...novas.sort((a, b) => ateARua(a, pu, pv) - ateARua(b, pu, pv)));
  for (const [a, b] of PONTAS)
    t.raio = Math.max(t.raio, Math.hypot((i + a) * QU - pu, (j + b) * QV - pv) + CALCADA);
  if (!ehParque(i, j)) for (const a of [-0.28, 0, 0.28]) limpar(s, t, (i + a) * QU, j * QV, 17);
  // O que é só da terra vai para fora da cidade.
  const c = s.construcoes;
  const [x, z] = daMalha(t.malha, i * QU, j * QV);
  c.perto(x, z, 40, (k) => {
    const [u, v] = naMalha(t.malha, c.x[k], c.z[k]);
    if (Math.abs(u - i * QU) > QU / 2 + 6 || Math.abs(v - j * QV) > QV / 2 + 6) return;
    if (c.tipo[k] === Tc.Roca || c.tipo[k] === Tc.Curral) c.remover(k);
    else if (c.grupo[k] === g.id && ondeFica(c.oQueE(k)) === 'solto' && lugarDe(c.oQueE(k))?.fora)
      c.remover(k);
    else if (c.tipo[k] === Tc.Tumulo) levarTumulo(s, g, t, k);
  });
  s.versaoRuas++;
}

/** Enterra onde a pessoa caiu ou, na cidade, no campo depois da última rua. */
export function enterrarFora(s: Simulacao, g: number, x: number, z: number, rot: number, uid: number): void {
  const t = tracadoDe(s, g);
  const c = s.construcoes;
  // Um ao lado do outro, nunca por cima.
  for (let n = 0; n < 40 && cidadeEm(s, x, z, 2) < 0; n++) {
    const [a, r] = [n * 2.4, Math.sqrt(n) * 1.7];
    const [px, pz] = [x + Math.sin(a) * r * leste(z), z + Math.cos(a) * r];
    if (!s.nav.passavel(px, pz) || !s.chaoSeco(px, pz, 1.5) || !s.cabe(Tc.Tumulo, px, pz)) continue;
    c.criar(Tc.Tumulo, px, pz, g, 0, rot, uid);
    return;
  }
  const k = cidadeEm(s, x, z, 2) < 0 ? s.erguer(Tc.Tumulo, x, z, g, 0, rot, uid, 40) : -1;
  if (k >= 0 && cidadeEm(s, c.x[k], c.z[k], 2) < 0) return;
  if (k >= 0) c.remover(k);
  if (t) porTumulo(s, s.grupos[g], t, g, 0, rot, uid);
}

export const mesmaMalha = (a: Tracado, b: Tracado): boolean =>
  a.malha.x === b.malha.x && a.malha.z === b.malha.z;

/** As ruas do povo `de` passam a ser de `para`, se seguem a mesma malha. */
export function juntarRuas(s: Simulacao, de: Grupo, para: Grupo): void {
  const [a, b] = [de.tracado, para.tracado];
  if (!a || !b) return;
  for (const v of s.vias) {
    if (v.a === de.id) v.a = para.id;
    if (v.b === de.id) v.b = para.id;
  }
  for (let k = s.vias.length - 1; k >= 0; k--)
    if (s.vias[k].a === s.vias[k].b && !s.vias[k].sitio) s.vias.splice(k, 1);
  s.versaoVias++;
  s.versaoRuas++;
  if (!mesmaMalha(a, b)) {
    cortarNaCidade(s, para.id);
    return;
  }
  const tem = new Set(b.quadras);
  b.quadras.push(...a.quadras.filter((q) => !tem.has(q)));
  if (a.industria?.length) b.industria = [...new Set([...(b.industria ?? []), ...a.industria])];
  const ruas = new Set([...b.ruas, ...b.fila]);
  const lisas = a.ruas.slice(0, a.asfalto).filter((r) => !ruas.has(r));
  b.ruas.splice(b.asfalto, 0, ...lisas);
  b.asfalto += lisas.length;
  b.ruas.push(...a.ruas.slice(a.asfalto).filter((r) => !ruas.has(r)));
  b.fila.push(...a.fila.filter((r) => !ruas.has(r)));
  const [pu, pv] = [b.praca[0] * QU, b.praca[1] * QV];
  for (const q of a.quadras) {
    const [i, j] = deCodigo(q);
    for (const [x, y] of PONTAS)
      b.raio = Math.max(b.raio, Math.hypot((i + x) * QU - pu, (j + y) * QV - pv) + CALCADA);
  }
  cortarNaCidade(s, para.id);
}

/** Os mortos descansam fora das ruas. */
function levarTumulo(s: Simulacao, g: Grupo, t: Tracado, k: number): void {
  const c = s.construcoes;
  const [uid, rot, valor, dono] = [c.uid[k], c.rot[k], c.valor[k], c.grupo[k]];
  c.remover(k);
  porTumulo(s, g, t, dono, valor, rot, uid);
}

function porTumulo(
  s: Simulacao,
  g: Grupo,
  t: Tracado,
  dono: number,
  valor: number,
  rot: number,
  uid: number,
): void {
  for (let n = 0; n < 24; n++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const r = t.raio + 8 + n * 1.5;
    const [x, z] = [g.x + Math.sin(a) * r * leste(g.z), g.z + Math.cos(a) * r];
    if (!s.nav.passavel(x, z) || !s.chaoSeco(x, z, 2) || !s.cabe(Tc.Tumulo, x, z)) continue;
    s.construcoes.criar(Tc.Tumulo, x, z, dono, valor, rot, uid);
    return;
  }
}

const limpar = (s: Simulacao, t: Tracado, u: number, v: number, raio: number) =>
  limparLugar(s, ...daMalha(t.malha, u, v), raio, true);

/** Quantos quarteirões de água uma ponte vence, e quantos metros. */
const PULO = 3;
const VAO = 46;

const temAgua = (s: Simulacao, m: Malha, i: number, j: number): boolean =>
  PONTAS.some(([a, b]) => !s.chaoSeco(...daMalha(m, (i + a) * QU, (j + b) * QV), 5));

/** As ruas que levam do quarteirão (i, j) ao que está `n` adiante, por cima do rio, ou null. */
function pontes(
  s: Simulacao,
  m: Malha,
  i: number,
  j: number,
  di: number,
  dj: number,
  n: number,
): number[] | null {
  const l: number[] = [];
  let agua = 0;
  for (let k = 1; k < n; k++) l.push((di ? ruaDaFrente : ruaDoLado)(i + di * k, j + dj * k));
  for (const r of l) {
    const { a, b, metros } = trechoDe(r);
    for (let f = 0; f < 1; f += 3 / metros) {
      const [x, z] = daMalha(m, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      if (!s.nav.passavel(x, z)) return null;
      if (s.nav.fatorVelocidade(x, z) < 0.5) agua += 3;
    }
  }
  return agua <= VAO ? l : null;
}

/** O quarteirão é do outro povo? A cidade maior avança mais, mas não engole a aldeia vizinha. */
function perdePara(s: Simulacao, o: Grupo, dela: number, minha: number, gente: number): boolean {
  const forca = Math.max(0.45, Math.min(1.3, Math.sqrt(s.tamanho(o.id) / Math.max(1, gente))));
  return dela < Math.max(minha * forca, o.tracado ? 45 : 60);
}

/** Que quarteirão a cidade ocupa agora: o mais perto da praça que toque os outros. */
function proximaQuadra(
  s: Simulacao,
  g: Grupo,
  t: Tracado,
  aplaina: boolean,
  industria = false,
): { q: [number, number]; ponte: number[] } | null {
  const n0 = s.tamanho(g.id);
  const { quadras } = indice(t);
  const vistas = new Set<number>();
  let melhor: { q: [number, number]; ponte: number[] } | null = null;
  let nota = industria ? Infinity : MAIOR_CIDADE - QU / 2;
  const daIndustria = new Set(t.industria);
  // A fumaça vai sempre para o mesmo lado: o distrito fica todo nele.
  const vento = semente(g.id, 77) * Math.PI * 2;
  const vizinhos = s
    .gruposPerto(g.x, g.z, MAIOR_CIDADE + maiorRaio(s))
    .filter((o) => o.id !== g.id && o.ativo && o.aldeia);
  for (const q of t.quadras) {
    const [i, j] = deCodigo(q);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      // Do outro lado de um rio estreito também é cidade: uma rua vira ponte.
      for (let n = 1; n <= PULO; n++) {
        const [a, b] = [i + di * n, j + dj * n];
        const k = codigo(a, b);
        if (quadras.has(k)) break;
        const chave = n > 1 ? k * 4 + n : k * 4;
        if (vistas.has(chave)) break;
        vistas.add(chave);
        const d = Math.hypot((a - t.praca[0]) * QU, (b - t.praca[1]) * QV) + (n - 1) * 40;
        // Preenche os vãos antes de esticar: quem toca mais quarteirões vale mais.
        const toca = [codigo(a + 1, b), codigo(a - 1, b), codigo(a, b + 1), codigo(a, b - 1)];
        const junto = toca.filter((o) => daIndustria.has(o)).length;
        const v = industria
          ? Math.abs(d - Math.max(115, t.raio * 0.8)) * 0.6 -
            junto * 160 -
            (Math.cos(Math.atan2((a - t.praca[0]) * QU, (b - t.praca[1]) * QV) - vento) * d) / 2 +
            (ehParque(a, b) ? 1e4 : 0)
          : d - (toca.filter((o) => quadras.has(o)).length - 1) * 45 + junto * 60;
        if (d >= MAIOR_CIDADE - QU / 2 + (industria ? 60 : 0) || v >= nota || v > 5e3) break;
        const [x, z] = daMalha(t.malha, a * QU, b * QV);
        if (vizinhos.some((o) => perdePara(s, o, dist(o.x, o.z, x, z), d, n0))) break;
        if (!serve(s, t.malha, a, b, aplaina)) {
          if (temAgua(s, t.malha, a, b)) continue;
          break;
        }
        if (!livreDeOutros(s, g.id, t, a, b)) break;
        const ponte = n > 1 ? pontes(s, t.malha, i, j, di, dj, n) : [];
        if (ponte) [nota, melhor] = [v, { q: [a, b], ponte }];
        break;
      }
  }
  return melhor;
}

function livreDeOutros(s: Simulacao, g: number, t: Tracado, i: number, j: number): boolean {
  const c = s.construcoes;
  const [x, z] = daMalha(t.malha, i * QU, j * QV);
  if (emOutra(s, g, t.malha, i, j)) return false;
  for (const k of s.muralhas) {
    if (c.grupo[k] === g || !c.ativo[k]) continue;
    if (Math.abs(dist(x, z, c.x[k], c.z[k]) - RAIO_MURALHA) < 36) return false;
  }
  const noQuarteirao = (px: number, pz: number, r: number) => {
    const [u, v] = naMalha(t.malha, px, pz);
    return Math.abs(u - i * QU) < QU / 2 + r && Math.abs(v - j * QV) < QV / 2 + r;
  };
  if (trilhoEm(s, x, z, (px, pz) => noQuarteirao(px, pz, CALCADA + 3))) return false;
  let livre = true;
  c.perto(x, z, 50, (k) => {
    const t2 = c.oQueE(k);
    if (t2 === Tc.Estacao && noQuarteirao(c.x[k], c.z[k], CALCADA + 7)) livre = false;
    if (PASSAGEIRO.has(t2) || t2 === Tc.Tumulo || ehVolta(t2)) return;
    // O que é do próprio povo sai e é erguido mais longe.
    if (c.grupo[k] === g && !ehBarco(t2)) return;
    const [u, v] = naMalha(t.malha, c.x[k], c.z[k]);
    const r = c.raioDe(k) + CALCADA;
    if (Math.abs(u - i * QU) < QU / 2 + r && Math.abs(v - j * QV) < QV / 2 + r) livre = false;
  });
  return livre;
}

// ---------------------------------------------------------------------------
// Abrir, calçar, asfaltar e aplainar
// ---------------------------------------------------------------------------

/** O que a cidade tem por fazer no chão, ou null. */
export function chaoPorFazer(s: Simulacao, g: number): 'terra' | 'rua' | 'asfalto' | null {
  const t = tracadoDe(s, g);
  if (!t) return null;
  if (t.terra > 0 && t.terra < t.raio + 6) return 'terra';
  if (t.fila.length) return 'rua';
  return t.asfaltando > 0 && t.asfalto < t.ruas.length ? 'asfalto' : null;
}

/** Onde a gente está mexendo no chão agora: [x, z, para que lado a rua vai]. */
export function frenteNoChao(s: Simulacao, g: number, n: number): [number, number, number] | null {
  const t = tracadoDe(s, g);
  const o = chaoPorFazer(s, g);
  if (!t || !o) return null;
  if (o === 'terra') {
    // Cada turma numa ponta da terra já aplainada.
    const a = (Math.floor(n / 4) % 5) * 1.26 + t.terra * 0.05;
    const r = t.terra + 1 + (n % 4) * 1.2;
    const { x, z } = s.grupos[g];
    return [x + Math.sin(a) * r * leste(z), z + Math.cos(a) * r, a + Math.PI / 2];
  }
  const m = trechoDe(o === 'rua' ? t.fila[0] : t.ruas[t.asfalto]);
  const f = Math.max(0.03, (o === 'rua' ? t.feito : t.asfaltando) - ((n % 4) * 1.3) / m.metros);
  const lado = (n % 2 ? 1 : -1) * 1.6;
  const [u, v] = [m.a[0] + (m.b[0] - m.a[0]) * f, m.a[1] + (m.b[1] - m.a[1]) * f];
  const [x, z] = daMalha(t.malha, m.comprida ? u : u + lado, m.comprida ? v + lado : v);
  return [x, z, t.malha.rot + (m.comprida ? Math.PI / 2 : 0)];
}

/** A gente que trabalhou no chão adiantou tantos metros. */
export function adiantarChao(s: Simulacao, g: number, metros: number): void {
  const t = tracadoDe(s, g);
  const o = chaoPorFazer(s, g);
  if (!t || !o) return;
  if (o === 'terra') aplainar(s, s.grupos[g], t, t.terra + metros * 0.22);
  else if (o === 'rua') calcar(s, s.grupos[g], t, metros);
  else asfaltar(s, s.grupos[g], t, metros);
}

function calcar(s: Simulacao, g: Grupo, t: Tracado, metros: number): void {
  for (let resta = metros; resta > 0 && t.fila.length;) {
    const m = trechoDe(t.fila[0]).metros;
    const falta = (1 - t.feito) * m;
    if (falta > resta) t.feito += resta / m;
    else {
      t.feito = 0;
      abrirRua(s, g, t, t.fila.shift()!);
    }
    resta -= falta;
  }
  s.versaoRuas++;
}

function asfaltar(s: Simulacao, g: Grupo, t: Tracado, metros: number): void {
  for (let resta = metros; resta > 0 && t.asfalto < t.ruas.length;) {
    const m = trechoDe(t.ruas[t.asfalto]).metros;
    const falta = (1 - t.asfaltando) * m;
    if (falta > resta) t.asfaltando += resta / m;
    else {
      t.asfalto++;
      t.asfaltando = t.asfalto < t.ruas.length ? 0.001 : 0;
    }
    resta -= falta;
  }
  if (t.asfalto === t.ruas.length) s.evento('descoberta', `As ruas de ${g.nome} estão todas asfaltadas.`);
  s.versaoRuas++;
}

/** A rua fica pronta: o que estava no caminho dela já saiu. */
function abrirRua(s: Simulacao, g: Grupo, t: Tracado, rua: number): void {
  const m = trechoDe(rua);
  const c = s.construcoes;
  t.ruas.push(rua);
  const n = Math.ceil(m.metros / 6);
  for (let k = 0; k <= n; k++) {
    const [u, v] = [m.a[0] + ((m.b[0] - m.a[0]) * k) / n, m.a[1] + ((m.b[1] - m.a[1]) * k) / n];
    const [x, z] = daMalha(t.malha, u, v);
    limparLugar(s, x, z, CALCADA + 1.6, true);
    s.trilhas.pisar(x, z, 700);
    c.perto(x, z, CALCADA + 8, (q, d2) => {
      if (ehVolta(c.oQueE(q)) || PASSAGEIRO.has(c.tipo[q]) || c.oQueE(q) === Tc.Poste) return;
      if (Math.sqrt(d2) > CALCADA + c.raioDe(q) * 0.85 || noLugar(s, t, q)) return;
      if (c.tipo[q] === Tc.Tumulo) levarTumulo(s, g, t, q);
      else if (c.grupo[q] === g.id && c.tipo[q] !== Tc.Fogueira) derrubar(s, q);
    });
  }
}

/** Uma construção sai para dar lugar a outra coisa; o que havia nela vai para o monte. */
export function derrubar(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const g = c.grupo[k];
  const [tipo, valor] = [c.tipo[k], c.valor[k]];
  const itens = c.itens.get(k);
  c.remover(k);
  if (tipo === Tc.Celeiro || tipo === Tc.Pilha) {
    const p = s.pilhaDoGrupo(g, true);
    if (p >= 0) c.valor[p] += valor;
  } else if (tipo === Tc.Deposito && itens) {
    const l = acharLote(s, g, tipo, 2.4);
    if (!l) return;
    const n = c.criar(tipo, l.x, l.z, g, valor, l.rot);
    if (n >= 0) c.itens.set(n, itens);
  }
}

/** Corta o alto e aterra o baixo até `ate` metros da praça. */
function aplainar(s: Simulacao, g: Grupo, t: Tracado, ate: number): void {
  const antes = t.terra;
  t.terra = Math.min(t.raio + 6, ate);
  if (!s.globo) return;
  let a = s.aterros.find((q) => q.g === g.id && q.tipo < 0);
  if (!a) s.aterros.push((a = { g: g.id, tipo: -1, x: g.x, z: g.z, h: 0, gx: 0, gz: 0, raio: 0, feito: 0 }));
  // De pouco em pouco, para não refazer o chão a cada pá de terra.
  if (Math.floor(t.terra / 15) === Math.floor(antes / 15) && t.terra < t.raio + 6 && a.feito) return;
  a.raio = t.terra;
  a.feito = 1;
  [a.x, a.z] = [g.x, g.z];
  [a.malha, a.quadras] = [t.malha, t.quadras.slice()];
  mexeuNaTerra(s, a);
}

export function mexeuNaTerra(s: Simulacao, a: Aterro): void {
  const longe = a.tipo < 0 ? RAMPA : 40;
  s.globo!.terra.aterros.por(s.aterros);
  s.globo!.esquecer(a.x, a.z, a.raio + longe);
  for (const o of s.gruposPerto(a.x, a.z, a.raio + 700)) o.campo = null;
  // Onde o corte virou barranco não dá para plantar nem prender bicho.
  const { terra } = s.globo!;
  const c = s.construcoes;
  c.perto(a.x, a.z, a.raio + longe, (k) => {
    if (c.tipo[k] !== Tc.Roca && c.tipo[k] !== Tc.Curral) return;
    const [x, z] = [c.x[k], c.z[k]];
    const l = 3 * leste(z);
    const sobe = Math.hypot(
      terra.altura(x + l, z) - terra.altura(x - l, z),
      terra.altura(x, z + 3) - terra.altura(x, z - 3),
    );
    if (sobe / 6 > 0.38) c.remover(k);
  });
  // As estradas que chegam ali acompanham o chão novo.
  s.terraMexida = true;
  s.mexidos.push([a.x, a.z, a.raio + longe + 8]);
  s.versaoAterros++;
}

/** O plano pouco inclinado que mais se parece com o chão dali, puxado para perto da altura da água. */
function plano(
  s: Simulacao,
  x: number,
  z: number,
  raio: number,
): { x: number; z: number; h: number; gx: number; gz: number } {
  const terra = s.globo!.terra;
  const lx = leste(z);
  const passo = raio / 9;
  let [n, sh, sxh, szh, sxx, szz, sxz, sx, sz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let j = -9; j <= 9; j++)
    for (let i = -9; i <= 9; i++) {
      const [a, b] = [i * passo, j * passo];
      if (Math.hypot(a, b) > raio) continue;
      const [px, pz] = [x + a * lx, z + b];
      const beira = s.globo!.beira(px, pz);
      if (beira < 1) continue;
      const w = beira < 30 ? 3 : 1;
      const h = terra.natural(px, pz);
      n += w;
      sh += h * w;
      sx += a * w;
      sz += b * w;
      sxh += a * h * w;
      szh += b * h * w;
      sxx += a * a * w;
      szz += b * b * w;
      sxz += a * b * w;
    }
  if (!n) return { x, z, h: terra.natural(x, z), gx: 0, gz: 0 };
  const [cxx, czz, cxz] = [sxx - (sx * sx) / n, szz - (sz * sz) / n, sxz - (sx * sz) / n];
  const [cxh, czh] = [sxh - (sx * sh) / n, szh - (sz * sh) / n];
  const det = cxx * czz - cxz * cxz;
  let [gx, gz] = det > 1 ? [(cxh * czz - czh * cxz) / det, (czh * cxx - cxh * cxz) / det] : [0, 0];
  const incl = Math.hypot(gx, gz);
  const LIMITE = 0.01;
  if (incl > LIMITE) [gx, gz] = [(gx * LIMITE) / incl, (gz * LIMITE) / incl];
  return { x, z, h: sh / n - (gx * sx + gz * sz) / n, gx, gz };
}

/** Uma obra grande fora da cidade: o chão é aplainado antes, até a beira do pátio. */
export function aplainarPara(
  s: Simulacao,
  g: number,
  tipo: number,
  x: number,
  z: number,
  raio: number,
): void {
  if (!s.globo) return;
  if (s.aterros.some((a) => a.tipo >= 0 && dist(a.x, a.z, x, z) < a.raio)) return;
  const a: Aterro = { g, tipo, ...plano(s, x, z, raio + 6), raio: raio + 7, feito: 1 };
  s.aterros.push(a);
  mexeuNaTerra(s, a);
}

// ---------------------------------------------------------------------------
// A cidade muda, dia após dia
// ---------------------------------------------------------------------------

/** Quanto se faz de uma vez: metros de rua, metros de terra e casas que mudam para a rua. */
interface Folego {
  rua: number;
  terra: number;
  mudancas: number;
  /** Lotes que logo vão ser usados. */
  lotes: number;
}

const chaveDoRisco = (g: number): number => -2e7 - g;
const ehTeto = (t: number): boolean => ehMoradia(t) || vagasFixas(t) > 0;

/** Uma construção fora do lugar, guardada enquanto a rua é aberta. */
interface Mudanca {
  tipo: number;
  raio: number;
  valor: number;
  uid: number;
  aux: number;
  acabamento: number;
  dano: number;
  plano?: Plano;
  itens?: number[];
}

/** A cidade do povo g cresce um pouco. */
export function avancarCidade(s: Simulacao, g: number, f: Folego): void {
  const grupo = s.grupos[g];
  const quanto = quantoSabe(s, g);
  const sabe = (k: K) => quanto(k) > PARTE_QUE_SABE;
  if (!grupo.tracado && !sabe(K.Rua)) return;
  const n = s.tamanho(g);
  const aplaina = !!s.globo && sabe(K.Terraplenagem);
  if (!grupo.tracado) {
    if (!grupo.aldeia || n < MINIMO || (s.semFonte.get(chaveDoRisco(g)) ?? 0) > s.tempo) return;
    if (!fundar(s, grupo, aplaina)) {
      s.semFonte.set(chaveDoRisco(g), s.tempo + SEGUNDOS_POR_ANO * 2);
      return;
    }
  }
  const t = grupo.tracado!;
  const c = s.construcoes;
  const passado: number[] = [];
  const velhas: number[] = [];
  const celeiro = c.maisProxima(Tc.Celeiro, grupo.x, grupo.z, raioDoPovo(s, g), (k) => c.grupo[k] === g);
  let tetos = 0;
  c.perto(grupo.x, grupo.z, raioDoPovo(s, g) + 60, (k) => {
    if (c.grupo[k] !== g || c.tipo[k] === Tc.Obra || ehBarco(c.tipo[k]) || c.tipo[k] === Tc.Fogueira) return;
    // Com celeiro, ninguém guarda comida do lado de fora.
    if (ficouParaTras(c.tipo[k], n, true, sabe) || (c.tipo[k] === Tc.Pilha && celeiro >= 0)) passado.push(k);
    else if (!noLugar(s, t, k)) velhas.push(k);
    else if (ehTeto(c.tipo[k])) tetos++;
  });
  // O que é do tempo do acampamento sai aos poucos, mas ninguém fica sem teto por isso.
  let sai = Math.max(1, f.mudancas);
  for (const k of passado) {
    if (sai <= 0) break;
    if (f.mudancas || !ehTeto(c.tipo[k]) || tetos >= 3) {
      derrubar(s, k);
      sai--;
    }
  }
  // De longe, quem morava solto passa para a rua; à vista, a casa nova é erguida primeiro (ver obraPronta).
  const mudam: Mudanca[] = velhas.slice(0, f.mudancas).map((k) => {
    const m = {
      tipo: c.tipo[k],
      raio: c.raioDe(k),
      valor: c.valor[k],
      uid: c.uid[k],
      aux: c.aux[k],
      acabamento: c.acabamento[k],
      dano: c.dano[k],
      plano: c.planos.get(k),
      itens: c.itens.get(k),
    };
    c.remover(k);
    return m;
  });
  // Um quarteirão novo quando os lotes estão acabando.
  const tinha = t.quadras.length;
  const quer = Math.max(5, Math.ceil(t.quadras.length * 0.4)) + f.lotes + Math.min(velhas.length, 60);
  for (let v = 0; v < 80 && (!t.fila.length || f.rua === Infinity); v++) {
    if (lotesVazios(s, g, t, quer) >= quer) break;
    const q = proximaQuadra(s, grupo, t, aplaina);
    if (!q) break;
    porQuadra(s, grupo, t, ...q.q);
    t.fila.push(...q.ponte.filter((r) => !t.fila.includes(r) && !t.ruas.includes(r)));
  }
  // As fábricas têm o quarteirão delas, um por vez, conforme o povo precisa.
  if (!t.fila.length || f.rua === Infinity)
    for (let v = 0; v < (f.rua === Infinity ? 12 : 1); v++) {
      const obras = LUGARES.reduce(
        (m, l) =>
          m + (l.industria && sabe(l.k) && !(l.ate !== undefined && sabe(l.ate)) ? l.quantos(n, true) : 0),
        0,
      );
      if ((t.industria?.length ?? 0) * 2 >= obras) break;
      const q = proximaQuadra(s, grupo, t, aplaina, true);
      if (!q) break;
      (t.industria ??= []).push(codigo(...q.q));
      porQuadra(s, grupo, t, ...q.q);
      t.fila.push(...q.ponte.filter((r) => !t.fila.includes(r) && !t.ruas.includes(r)));
    }
  if (t.quadras.length > tinha) cortarNaCidade(s, g);
  if (aplaina && t.terra < t.raio + 6 && f.terra) {
    if (!t.terra)
      s.evento('descoberta', `${grupo.nome} começou a cortar os morros para a cidade ficar no plano.`);
    aplainar(s, grupo, t, Math.max(t.terra, 8) + f.terra);
  }
  if (t.fila.length) calcar(s, grupo, t, f.rua);
  else if (t.asfalto < t.ruas.length && sabe(K.Carro)) {
    t.asfaltando ||= 0.001;
    if (f.rua) asfaltar(s, grupo, t, f.rua);
  }
  for (const m of mudam) {
    const l = acharLote(s, g, m.tipo, m.raio);
    if (!l) continue;
    l.tirar.forEach((k) => derrubar(s, k));
    const k = c.criar(m.tipo, l.x, l.z, g, m.valor, l.rot, m.uid);
    if (k < 0) continue;
    c.aux[k] = m.aux;
    c.acabamento[k] = m.acabamento;
    c.dano[k] = m.dano;
    if (m.plano) c.definirPlano(k, m.plano);
    if (m.itens) c.itens.set(k, m.itens);
  }
}

/** A casa nova ficou pronta: as velhas que ela substitui saem. */
export function sairAVelha(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const g = c.grupo[k];
  const t = tracadoDe(s, g);
  if (!t || !noLugar(s, t, k)) return;
  const tipo = c.tipo[k];
  const teto = ehTeto(tipo);
  let lugar = teto ? Math.max(1, Math.round(vagas(s, k) / 6)) : 1;
  const { x, z } = s.grupos[g];
  const velhas: number[] = [];
  c.perto(x, z, raioDoPovo(s, g) + 40, (q) => {
    if (c.grupo[q] !== g || q === k || c.tipo[q] === Tc.Obra || noLugar(s, t, q)) return;
    if (teto ? ehTeto(c.tipo[q]) : c.tipo[q] === tipo) velhas.push(q);
  });
  for (const q of velhas.sort((a, b) => c.tipo[a] - c.tipo[b])) {
    if (lugar-- <= 0) return;
    derrubar(s, q);
  }
}

const vagas = (s: Simulacao, k: number): number => {
  const c = s.construcoes;
  const p = c.planoDe(k);
  return vagasFixas(c.tipo[k]) || (p ? efeitosDe(p, c.tipo[k]).vagas : 0);
};

/** Uma vez por dia: as cidades que estão no mundo crescem um pouco. */
export function urbanizar(s: Simulacao): void {
  soltarBarcos(s);
  const dia = Math.floor(s.tempo / 600);
  if (dia % 5 === 2) arrumarBarcos(s);
  if (dia % 10 === 7) {
    desmancharSobrepostas(s);
    limparOrfas(s);
  }
  s.comRuas = 0;
  for (const g of s.grupos) {
    if (!g.ativo) {
      g.tracado = null;
      continue;
    }
    if (g.tracado) s.comRuas++;
    if (!g.aldeia) continue;
    const r = s.multidao.resumos.get(g.id);
    const n = s.tamanho(g.id);
    if (r) {
      if (r.obras || (g.id + dia) % 5) continue;
      avancarCidade(s, g.id, {
        rua: 30 + n * 0.25,
        terra: Math.min(15, 1.5 + n * 0.05),
        mudancas: Math.ceil(2 + n / 60),
        lotes: 0,
      });
    } else
      avancarCidade(s, g.id, {
        rua: 1 + g.fora * 0.05,
        terra: g.fora ? Math.min(3, g.fora * 0.01) : 0,
        mudancas: 0,
        lotes: 0,
      });
  }
}

/** Povoado que riscou as ruas em cima das de uma cidade maior desiste delas (ver riscar). */
function desmancharSobrepostas(s: Simulacao): void {
  const c = s.construcoes;
  for (const g of s.grupos) {
    const t = g.ativo ? g.tracado : null;
    if (!t || t.quadras.length > 4) continue;
    const maior = cidadesPerto(s, g.x, g.z, t.raio + 50).some(
      (o) => o.id !== g.id && (o.tracado!.quadras.length - t.quadras.length || g.id - o.id) > 0,
    );
    if (!maior || !t.quadras.some((q) => emOutra(s, g.id, t.malha, ...deCodigo(q), -4))) continue;
    g.tracado = null;
    s.versaoRuas++;
    c.perto(g.x, g.z, t.raio + 40, (k) => {
      if (c.grupo[k] === g.id && !PASSAGEIRO.has(c.tipo[k]) && cidadeEm(s, c.x[k], c.z[k], 2) >= 0)
        c.remover(k);
    });
  }
}

/** Prédio que ficou sozinho no campo, longe das ruas do povo dele, é demolido. */
function limparOrfas(s: Simulacao): void {
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || c.tipo[k] === Tc.Obra || ondeFica(c.tipo[k]) !== 'lote') continue;
    const g = s.grupos[c.grupo[k]];
    if (!g?.ativo || !g.tracado || cidadeEm(s, c.x[k], c.z[k], 8) >= 0) continue;
    if (dist(c.x[k], c.z[k], g.x, g.z) > raioDoPovo(s, g.id) + 60) c.remover(k);
  }
}

/** Barcos amarrados um por cima do outro procuram outro ponto da margem. */
function soltarBarcos(s: Simulacao): void {
  const c = s.construcoes;
  let feitos = 0;
  for (let k = 0; k < c.usados && feitos < 6; k++) {
    if (!c.ativo[k] || !ehBarco(c.tipo[k]) || CAIS[c.tipo[k]] || c.valor[k]) continue;
    let junto = false;
    c.perto(c.x[k], c.z[k], 12, (q, d2) => {
      if (q < k && ehBarco(c.tipo[q]) && Math.sqrt(d2) < (c.raioDe(q) + c.raioDe(k)) * 0.9) junto = true;
    });
    if (junto && ++feitos) lancarNaAgua(s, k);
  }
}

/** As construções do povo voltaram para o mundo: a cidade fez, nesse tempo, o que faria à vista. */
export function porCidadeEmDia(s: Simulacao, g: number, lotes: number): void {
  if (s.grupos[g].aldeia) avancarCidade(s, g, { rua: Infinity, terra: Infinity, mudancas: Infinity, lotes });
}
