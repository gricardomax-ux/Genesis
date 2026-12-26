/**
 * Estradas e trilhos entre povos amigos. Um povo que sabe abrir estrada escolhe um vizinho com quem se dá
 * bem, acha o melhor caminho (ver tracar.ts) e a abre aos poucos. O trem vai de estação a estação.
 */
import { K } from '../cultura/saberes';
import type { Simulacao } from '../simulacao';
import { emGuerra } from '../social/guerras';
import { relacaoGrupos, type Grupo } from '../social/grupos';
import { RAIO_MURALHA, TipoConstrucao } from './construcoes';
import type { Campo } from './campo-fluxo';
import { ALCANCE_MURADO, CampoMurado, ENTRE_CIDADES } from './campo-murado';
import { dist, dx, leste } from './geo';
import { Terreno } from './navegacao';
import { limparLugar } from './arvores';
import { CALCADA, daMalha, esquina, lugarDaEsquina, naMalha, QU, QV, trechoDe } from '../../shared/tracado';
import { acertarEstradas, estacaoDe, jaFeito, porCortes, redeMudou } from './rede';
import { ehGrande, type Ponta, tracar } from './tracar';
import { abrirSitio, fecharSitio, portaoDe, querSitio, type Sitio, sitioPerdido } from './sitios';
import { cidadeEm, tracadoDe, type Tracado } from './urbe';

/** De que ela é feita agora. */
export const enum Piso {
  Pedra = 0,
  Asfalto = 1,
}

export interface Via {
  a: number;
  b: number;
  piso: Piso;
  /** É a linha do trem. */
  trem?: boolean;
  /** Pontos do caminho: x, z, x, z... */
  pts: number[];
  /** Metros até cada ponto. */
  ate: number[];
  /** Altura do piso em cada ponto (ver rede.ts). Só na Terra. */
  h?: number[];
  /** Até onde já foi aberta (0 a 1). */
  feito: number;
  /** O que se faz nela agora, depois de aberta. */
  melhora?: 'asfalto';
  /** Até onde já foi asfaltada (0 a 1). */
  asfalto?: number;
  /** É o acesso a algo do próprio povo (`a` e `b` são o mesmo), e isto é o que fica no fim dele. */
  sitio?: Sitio;
}

const PERTO = 80;
const LONGE = 620;
/** Quantos caminhos saem de cada povo. */
const POR_POVO = 3;
/** Quem já chega lá por outras estradas, sem dar muita volta, não abre mais uma. */
const VOLTA = 1.6;
/** Quantas linhas de trem saem de cada povo. */
const LINHAS = 2;

/** Metros de um povo a outro pelas estradas que já existem, ou Infinity. */
export function porEstrada(s: Simulacao, a: number, b: number, trem = false): number {
  const d = new Map<number, number>([[a, 0]]);
  const fila = [a];
  while (fila.length) {
    const g = fila.shift()!;
    for (const v of s.vias) {
      const o = !!v.trem !== trem ? -1 : v.a === g ? v.b : v.b === g ? v.a : -1;
      if (o < 0) continue;
      const nd = d.get(g)! + comprimento(v);
      if (nd < (d.get(o) ?? 2500)) {
        d.set(o, nd);
        fila.push(o);
      }
    }
  }
  return d.get(b) ?? Infinity;
}

/** Já é coisa de todo dia naquele povo? */
export const povoSabe = (s: Simulacao, g: number, k: K = K.Estrada): boolean => {
  const r = s.multidao.resumos.get(g);
  const n = r ? r.gente.length : (s.membros[g]?.length ?? 0);
  if (!n) return false;
  if (!r) return s.saberDoGrupo(g)[k] / n > 0.15;
  let sabem = 0;
  for (const q of r.gente) if (s.multidao.sabeDe(q, k)) sabem++;
  return sabem / n > 0.15;
};

/** Lugar da via a tantos metros do começo: [x, z, para que lado ela vai]. */
export function pontoDaVia(v: Via, metros: number): [number, number, number] {
  const n = v.ate.length;
  let k = 1;
  while (k < n - 1 && v.ate[k] < metros) k++;
  const t = Math.max(0, Math.min(1, (metros - v.ate[k - 1]) / Math.max(0.01, v.ate[k] - v.ate[k - 1])));
  const [x0, z0, x1, z1] = [v.pts[k * 2 - 2], v.pts[k * 2 - 1], v.pts[k * 2], v.pts[k * 2 + 1]];
  return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(dx(x0, z0, x1, z1), z1 - z0)];
}
/** Altura do piso a tantos metros do começo. */
function alturaDaVia(v: Via, metros: number): number {
  const k = Math.max(
    1,
    v.ate.findIndex((a) => a >= metros),
  );
  return v.h?.[k] ?? 0;
}
export const comprimento = (v: Via): number => v.ate[v.ate.length - 1];

/** Onde a obra parou, `antes` metros para trás. Ela sai sempre da ponta `a`. */
export const frenteDaVia = (v: Via, antes: number): [number, number, number] =>
  pontoDaVia(v, Math.max(1, ondeParou(v) * comprimento(v) - antes));

/** A via que falta abrir de um povo, ou -1. */
export const viaEmObra = (s: Simulacao, g: number): number =>
  s.vias.findIndex(
    (v) =>
      (v.feito < 1 && (v.a === g || (v.b === g && v.feito > 0.5))) ||
      (v.feito >= 1 && !!v.melhora && (v.a === g || (v.b === g && ondeParou(v) > 0.5))),
  );

/** Até onde vai a obra de agora (0 a 1). */
const ondeParou = (v: Via): number => (v.feito < 1 ? v.feito : v.melhora ? (v.asfalto ?? 0) : 1);

/** A gente que trabalhou nela adiantou tantos metros. */
export function adiantarVia(s: Simulacao, v: Via, metros: number): void {
  if (v.feito >= 1) {
    if (v.melhora) melhorarVia(s, v, metros);
    return;
  }
  const longo = comprimento(v);
  const antes = v.feito * longo;
  // Onde outra estrada já passa, não há o que abrir.
  const ate = jaFeito(s, v, Math.min(longo, jaFeito(s, v, antes, false) + metros), false);
  v.feito = ate > longo - 0.5 ? 1 : ate / longo;
  abrirFaixa(s, v, antes, ate);
  if (!v.trem) bater(s, v, antes, ate);
  s.versaoVias++;
  // De pouco em pouco, para não refazer o chão a cada pá de terra.
  if (v.feito >= 1 || Math.floor(ate / 40) !== Math.floor(antes / 40)) s.cortar = true;
  if (v.feito >= 1) {
    for (let m = 0; m < longo && s.globo; m += 60) {
      const [x, z] = pontoDaVia(v, m);
      // Só vale medir de novo onde um morro foi cortado.
      if (Math.abs(s.globo.terra.semEstradas(x, z) - alturaDaVia(v, m)) > 1.5) s.globo.esquecer(x, z, 40);
    }
    if (v.sitio) return;
    const [a, b] = [s.grupos[v.a].nome, s.grupos[v.b].nome];
    s.evento(
      'descoberta',
      v.trem ? `O trem já vai de ${a} a ${b}.` : `A estrada entre ${a} e ${b} ficou pronta.`,
    );
  }
}

function melhorarVia(s: Simulacao, v: Via, metros: number): void {
  const longo = comprimento(v);
  const m = jaFeito(s, v, jaFeito(s, v, (v.asfalto ?? 0) * longo, true) + metros, true);
  v.asfalto = Math.min(1, m > longo - 0.5 ? 1 : m / longo);
  if (v.asfalto >= 1) {
    if (!v.sitio)
      s.evento(
        'descoberta',
        `A estrada entre ${s.grupos[v.a].nome} e ${s.grupos[v.b].nome} está toda asfaltada.`,
      );
    v.piso = Piso.Asfalto;
    v.melhora = undefined;
  }
  s.versaoVias++;
}

/** Do meio da estrada até onde nada pode ficar (m). */
const FAIXA = 4.6;

/** O que cresce ou foi erguido no caminho sai antes de ela passar. */
export function abrirFaixa(s: Simulacao, v: Via, de = 0, ate = comprimento(v)): void {
  const c = s.construcoes;
  for (let m = de; m <= ate + 3; m += 3.5) {
    const [x, z] = pontoDaVia(v, m);
    if (cidadeEm(s, x, z) >= 0) continue;
    limparLugar(s, x, z, FAIXA + 2, true);
    c.perto(x, z, FAIXA + 7, (k, d2) => {
      const t = c.oQueE(k);
      if (ehGrande(t)) return;
      if (t === TipoConstrucao.Pintura || t === TipoConstrucao.Cerca || t === TipoConstrucao.Fogueira) return;
      if (t === TipoConstrucao.Deposito || t === TipoConstrucao.Celeiro || t === TipoConstrucao.Pilha) return;
      if (Math.sqrt(d2) < FAIXA + c.raioDe(k) * 0.9) c.remover(k);
    });
  }
}

/** O chão da estrada é firme: quem passa anda melhor, e prefere ir por ela. */
function bater(s: Simulacao, v: Via, de: number, ate: number): void {
  for (let m = de; m <= ate; m += 2.4) {
    const [x, z] = pontoDaVia(v, m);
    s.trilhas.pisar(x, z, 700);
  }
}

/** Risca uma estrada nova de `a` a `b`, ainda por abrir. */
function riscarVia(s: Simulacao, a: number, b: number, trem: boolean): Via | null {
  const [de, para] = trem ? [plataforma(s, a), plataforma(s, b)] : [saidas(s, a), saidas(s, b)];
  const pts = tracar(s, de, para, trem);
  if (!pts || pts.length < 8) return null;
  const v: Via = { a, b, piso: Piso.Pedra, pts, ate: medir(pts), feito: 0 };
  if (trem) v.trem = true;
  return v;
}

/** Da saída da cidade até o portão da obra que vai ficar lá fora. */
export function riscarAcesso(s: Simulacao, g: number, sitio: Sitio): Via | null {
  const [x, z, rumo] = portaoDe(sitio);
  const pts = tracar(s, saidas(s, g), [{ pts: [x, z], rumo, custo: 0 }], false);
  if (!pts || pts.length < 6) return null;
  return { a: g, b: g, piso: Piso.Pedra, pts, ate: medir(pts), feito: 0, sitio };
}

const riscarDeNovo = (s: Simulacao, v: Via): Via | null =>
  v.sitio ? riscarAcesso(s, v.a, v.sitio) : riscarVia(s, v.a, v.b, !!v.trem);

/** Com quem este povo ainda não tem ligação, o que vale mais a pena. */
function vizinhoSemLigacao(s: Simulacao, g: Grupo, trem: boolean): Grupo | null {
  const minhas = s.vias.filter((v) => !v.sitio && !!v.trem === trem && (v.a === g.id || v.b === g.id));
  if (minhas.length >= (trem ? LINHAS : POR_POVO) || minhas.some((v) => v.feito < 1)) return null;
  let melhor: Grupo | null = null;
  let nota = Infinity;
  for (const o of s.gruposPerto(g.x, g.z, LONGE)) {
    if (o.id === g.id || !o.aldeia || minhas.some((v) => v.a === o.id || v.b === o.id)) continue;
    const d = dist(g.x, g.z, o.x, o.z);
    if (d < (trem ? 260 : PERTO) || emGuerra(s, g.id, o.id) || (!trem && ruasSeTocam(g.tracado, o.tracado)))
      continue;
    if (trem && estacaoDe(s, o.id) < 0) continue;
    const r = relacaoGrupos(s, g.id, o.id);
    if (r < -0.1 || (s.semFonte.get(chaveDe(g.id, o.id, trem)) ?? 0) > s.tempo) continue;
    if (minhas.length && porEstrada(s, g.id, o.id, trem) < d * VOLTA) continue;
    const v = d * (1.2 - r);
    if (v < nota) [nota, melhor] = [v, o];
  }
  return melhor;
}

/** Uma vez por dia: povos escolhem para onde abrir, e as obras andam. */
export function estradasDiarias(s: Simulacao): void {
  if (s.terraMexida) acertarEstradas(s);
  else if (s.cortar) porCortes(s);
  const dia = Math.floor(s.tempo / 600);
  for (const g of s.grupos) {
    const vez = (g.id * 7 + dia) % 20;
    if (!g.ativo || !g.aldeia || (vez && vez !== 10)) continue;
    const trem = vez === 10;
    if (!povoSabe(s, g.id, trem ? K.Trem : K.Estrada) || (trem && estacaoDe(s, g.id) < 0)) continue;
    const o = vizinhoSemLigacao(s, g, trem);
    if (!o) continue;
    const v = riscarVia(s, g.id, o.id, trem);
    if (v) {
      s.vias.push(v);
      redeMudou(s);
    } else s.semFonte.set(chaveDe(g.id, o.id, trem), s.tempo + 24000 * 30);
  }
  for (const g of s.grupos) {
    if (!g.ativo || !g.aldeia || (g.id * 3 + dia) % 8 !== 5) continue;
    const tipo = querSitio(s, g);
    if (tipo >= 0) abrirSitio(s, g.id, tipo);
  }
  for (let k = s.vias.length - 1; k >= 0; k--) {
    const v = s.vias[k];
    if (
      v.sitio &&
      (!s.grupos[v.a]?.ativo ? s.rng.chance(0.05) : (k + dia) % 20 === 0 && sitioPerdido(s, v))
    ) {
      fecharSitio(s, v);
      continue;
    }
    const [a, b] = [s.grupos[v.a], s.grupos[v.b]];
    if (!a?.ativo || !b?.ativo || emGuerra(s, v.a, v.b)) {
      // Sem ninguém numa das pontas, o mato engole a estrada em uma ou duas estações.
      if (v.sitio || !s.rng.chance(a?.ativo && b?.ativo ? 0 : 0.05)) continue;
      s.vias.splice(k, 1);
      redeMudou(s);
      continue;
    }
    // De longe, as duas pontas trabalham; de perto, quem trabalha é a gente que se vê (e a cidade em volta).
    const abre = (g: number) => (s.multidao.resumos.has(g) ? s.tamanho(g) * 0.05 : s.grupos[g].fora * 0.05);
    if (v.feito >= 1 && !v.melhora && (k * 7 + dia) % 20 === 0) {
      const sabem = (q: K) => povoSabe(s, v.a, q) && povoSabe(s, v.b, q);
      if (!v.trem && v.piso !== Piso.Asfalto && sabem(K.Carro)) v.melhora = 'asfalto';
    }
    if ((k * 7 + dia) % 200 === 3 && conferir(s, v)) {
      redeMudou(s);
      break;
    }
    if (v.feito < 1 || v.melhora) adiantarVia(s, v, Math.min(30, abre(v.a) + abre(v.b)));
    else if (!v.trem && dia % 10 === 0 && !(s.multidao.resumos.has(v.a) && s.multidao.resumos.has(v.b)))
      bater(s, v, 0, comprimento(v));
  }
}

// ---------------------------------------------------------------------------
// Onde a estrada encontra as ruas
// ---------------------------------------------------------------------------

/** As ruas das duas cidades já se encontram: não falta estrada entre elas. */
function ruasSeTocam(a: Tracado | null, b: Tracado | null): boolean {
  if (!a || !b || a.malha.x !== b.malha.x || a.malha.z !== b.malha.z) return false;
  const cantos = (t: Tracado) =>
    new Set(t.ruas.flatMap((r) => [esquina(...trechoDe(r).a), esquina(...trechoDe(r).b)]));
  const de = cantos(a);
  for (const e of cantos(b)) if (de.has(e)) return true;
  return false;
}

/**
 * Por onde se sai da cidade: as ruas que acabam na beira dela, seguindo em frente. As do meio valem mais, e
 * as que já viraram estrada mais ainda. De uma aldeia sem ruas, sai-se do meio para qualquer lado.
 */
export function saidas(s: Simulacao, g: number): Ponta[] {
  const t = tracadoDe(s, g);
  const { x: gx, z: gz } = s.grupos[g];
  if (!t) return [{ pts: [gx, gz], rumo: null, custo: 0 }];
  const usadas: [number, number][] = [];
  for (const v of s.vias) {
    if (v.trem) continue;
    if (v.a === g) usadas.push([v.pts[0], v.pts[1]]);
    if (v.b === g && !v.sitio) usadas.push([v.pts[v.pts.length - 2], v.pts[v.pts.length - 1]]);
  }
  const [pu, pv] = [t.praca[0] * QU, t.praca[1] * QV];
  const l: Ponta[] = [];
  for (const { u, v, du, dv } of pontasDeRua(t)) {
    if (!portaLivre(s, t, u, v, du, dv)) continue;
    const [x, z] = daMalha(t.malha, u, v);
    const longe = usadas.map(([a, b]) => dist(a, b, x, z)).reduce((a, b) => Math.min(a, b), Infinity);
    // Duas saídas coladas uma na outra só fazem confusão.
    const f = daMalha(t.malha, u + du * 17, v + dv * 17);
    const custo = (longe < 1 ? 0 : longe < 95 ? 260 : 70) + (naEstrada(s, ...f, 0, true) ? 160 : 0);
    l.push({
      pts: [x, z],
      rumo: rumoNaMalha(t, du, dv),
      custo: custo + Math.abs(du ? v - pv : u - pu) * 0.5,
    });
  }
  return l;
}

const rumoNaMalha = (t: Tracado, du: number, dv: number): number => {
  const [s, c] = [Math.sin(t.malha.rot), Math.cos(t.malha.rot)];
  return Math.atan2(du * c + dv * s, -du * s + dv * c);
};

/** Cada rua que chega a uma esquina e não continua do outro lado dela, e para onde ela iria. */
function pontasDeRua(t: Tracado): { u: number; v: number; du: number; dv: number }[] {
  const chega = new Map<number, number>();
  const por = (p: [number, number], bit: number) => {
    const e = esquina(...p);
    chega.set(e, (chega.get(e) ?? 0) | bit);
  };
  for (const r of [...t.ruas, ...t.fila]) {
    const m = trechoDe(r);
    por(m.a, m.comprida ? 1 : 4);
    por(m.b, m.comprida ? 2 : 8);
  }
  const l: { u: number; v: number; du: number; dv: number }[] = [];
  for (const [e, bits] of chega) {
    const [u, v] = lugarDaEsquina(e);
    if (bits & 2 && !(bits & 1)) l.push({ u, v, du: 1, dv: 0 });
    if (bits & 1 && !(bits & 2)) l.push({ u, v, du: -1, dv: 0 });
    if (bits & 8 && !(bits & 4)) l.push({ u, v, du: 0, dv: 1 });
    if (bits & 4 && !(bits & 8)) l.push({ u, v, du: 0, dv: -1 });
  }
  return l;
}

/** Daqui para fora não há mais quarteirões nem estação no caminho? */
function portaLivre(s: Simulacao, t: Tracado, u: number, v: number, du: number, dv: number): boolean {
  for (const m of [10, 24, 40, 58]) {
    const [x, z] = daMalha(t.malha, u + du * m, v + dv * m);
    if (cidadeEm(s, x, z, 2) >= 0) return false;
    let livre = true;
    s.construcoes.perto(x, z, 16, (k, d2) => {
      if (ehGrande(s.construcoes.oQueE(k)) && Math.sqrt(d2) < s.construcoes.raioDe(k) + 4) livre = false;
    });
    if (!livre) return false;
  }
  return true;
}

/** Do meio da estação ao meio do trilho, e meia linha reta na frente dela (m). */
export const LINHA_DA_ESTACAO = 5.4;
const RETA = 42;

/** Os trilhos da estação do povo, percorridos num sentido e no outro. */
function plataforma(s: Simulacao, g: number): Ponta[] {
  const k = estacaoDe(s, g);
  if (k < 0) return [];
  const c = s.construcoes;
  const reta = retaDaEstacao(c.x[k], c.z[k], c.rot[k]);
  const volta: number[] = [];
  for (let q = reta.length - 2; q >= 0; q -= 2) volta.push(reta[q], reta[q + 1]);
  // O lado que já tem linha sai de graça.
  return [
    { pts: reta, rumo: c.rot[k] + Math.PI / 2, custo: 0 },
    { pts: volta, rumo: c.rot[k] - Math.PI / 2, custo: 0 },
  ];
}

function retaDaEstacao(x: number, z: number, rot: number): number[] {
  const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
  const l: number[] = [];
  for (let m = -RETA; m <= RETA; m += 7)
    l.push(x + (sen * LINHA_DA_ESTACAO + cos * m) * leste(z), z + cos * LINHA_DA_ESTACAO - sen * m);
  return l;
}

/** Onde fica a estação: na beira da cidade, de costas para ela, com lugar para os trilhos. */
export function lugarDaEstacao(s: Simulacao, g: number): { x: number; z: number; rot: number } | null {
  const t = tracadoDe(s, g);
  const grupo = s.grupos[g];
  let melhor: { x: number; z: number; rot: number } | null = null;
  let nota = Infinity;
  const tentar = (x: number, z: number, rot: number, custo: number) => {
    if (custo >= nota) return;
    const reta = retaDaEstacao(x, z, rot);
    let [min, max] = [Infinity, -Infinity];
    const mede = (px: number, pz: number): boolean => {
      if (!s.nav.passavel(px, pz) || !s.chaoSeco(px, pz, 6) || cidadeEm(s, px, pz, 5) >= 0) return false;
      const h = s.globo ? s.globo.terra.semEstradas(px, pz) : s.nav.altura(px, pz);
      [min, max] = [Math.min(min, h), Math.max(max, h)];
      return true;
    };
    for (let q = 0; q < reta.length; q += 2) {
      if (!mede(reta[q], reta[q + 1])) return;
      let livre = true;
      s.construcoes.perto(reta[q], reta[q + 1], 16, (k, d2) => {
        const tipo = s.construcoes.oQueE(k);
        if (tipo !== TipoConstrucao.Estacao && ehGrande(tipo) && Math.sqrt(d2) < s.construcoes.raioDe(k) + 5)
          livre = false;
      });
      if (!livre) return;
      // Melhor não fechar a passagem de quem chega pela estrada.
      if (naEstrada(s, reta[q], reta[q + 1], 0)) custo += 40;
    }
    // Depois da reta, o trem ainda precisa de espaço para começar a curva.
    for (const m of [-RETA - 34, RETA + 34]) {
      const [a, b] = [Math.cos(rot) * m, -Math.sin(rot) * m];
      if (cidadeEm(s, x + a * leste(z), z + b, 8) >= 0) custo += 60;
    }
    if (!s.chaoSeco(x, z, 9) || !s.cabe(TipoConstrucao.Estacao, x, z)) return;
    custo += Math.max(0, max - min - 3) * 14;
    if (custo < nota) [nota, melhor] = [custo, { x, z, rot }];
  };
  if (!t) {
    for (const r of [34, 46, 60])
      for (let n = 0; n < 12; n++) {
        const a = (n * Math.PI) / 6;
        tentar(grupo.x + Math.sin(a) * r * leste(grupo.z), grupo.z + Math.cos(a) * r, a, r);
      }
    return melhor;
  }
  const [pu, pv] = [t.praca[0] * QU, t.praca[1] * QV];
  const longe = CALCADA + 8;
  for (const r of [...t.ruas, ...t.fila]) {
    const m = trechoDe(r);
    const [cu, cv] = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2];
    for (const lado of [1, -1]) {
      const [u, v] = m.comprida ? [cu, cv + lado * longe] : [cu + lado * longe, cv];
      const [x, z] = daMalha(t.malha, u, v);
      if (cidadeEm(s, x, z, 2) >= 0) continue;
      tentar(
        x,
        z,
        rumoNaMalha(t, m.comprida ? 0 : lado, m.comprida ? lado : 0),
        Math.hypot(u - pu, v - pv) * 0.7,
      );
    }
  }
  return melhor;
}

/** Estação de antes, no meio das casas: vai para a beira da cidade, onde passa o trem. */
function mudarEstacao(s: Simulacao, g: number): void {
  const c = s.construcoes;
  const { x, z } = s.grupos[g];
  const l: number[] = [];
  c.doTipo(TipoConstrucao.Estacao, x, z, 700, (k) => {
    if (c.grupo[k] === g) l.push(k);
  });
  const serve = (k: number) => {
    if (cidadeEm(s, c.x[k], c.z[k], 0) >= 0) return false;
    const reta = retaDaEstacao(c.x[k], c.z[k], c.rot[k]);
    for (let q = 0; q < reta.length; q += 2) if (cidadeEm(s, reta[q], reta[q + 1], -2) >= 0) return false;
    return true;
  };
  const boa = l.find(serve) ?? -1;
  if (!l.length || (boa >= 0 && l.length === 1)) return;
  const [valor, uid] = [c.valor[l[0]], c.uid[l[0]]];
  for (const k of l) if (k !== boa) c.remover(k);
  const n = boa < 0 ? lugarDaEstacao(s, g) : null;
  if (n) c.criar(TipoConstrucao.Estacao, n.x, n.z, g, valor, n.rot, uid);
}

const medir = (pts: number[]): number[] => {
  const ate = [0];
  for (let k = 2; k < pts.length; k += 2)
    ate.push(ate[ate.length - 1] + dist(pts[k - 2], pts[k - 1], pts[k], pts[k + 1]));
  return ate;
};

/**
 * A cidade cresceu. A estrada que seguia reta em frente vira rua, e acaba na esquina nova; a que ficou
 * embaixo de um quarteirão ganha outra chegada; a que só passava por ali vira duas, uma de cada lado.
 */
export function cortarNaCidade(s: Simulacao, g: number): void {
  const t = tracadoDe(s, g);
  if (!t) return;
  const { x: gx, z: gz } = s.grupos[g];
  let mudou = false;
  for (const v of s.vias.slice()) {
    if (v.trem) continue;
    if (v.a !== g && v.b !== g) {
      if (dist(v.pts[0], v.pts[1], gx, gz) > comprimento(v) + t.raio + 30) continue;
      let passa = false;
      for (let k = 0; k < v.pts.length && !passa; k += 2)
        passa =
          dist(v.pts[k], v.pts[k + 1], gx, gz) < t.raio + 12 && cidadeEm(s, v.pts[k], v.pts[k + 1], 1) === g;
      if (!passa) continue;
      s.vias.splice(s.vias.indexOf(v), 1);
      for (const o of [v.a, v.b]) if (porEstrada(s, o, g) === Infinity) refazer(s, { ...v, a: o, b: g });
      mudou = true;
      continue;
    }
    if (naPorta(s, t, v, g)) continue;
    mudou = true;
    if (encurtar(s, t, v, g)) continue;
    s.vias.splice(s.vias.indexOf(v), 1);
    if (dist(...daPonta(v, g, 0), gx, gz) > t.raio + 60) {
      // Ela ia para uma vizinha que se mudou para cá. Se já se chega aqui por outra, fica sem uso.
      const outro = v.a === g ? v.b : v.a;
      if (v.sitio || porEstrada(s, outro, g) === Infinity) refazer(s, v);
      continue;
    }
    if (!chegarDeNovo(s, v, g)) refazer(s, v);
    else juntar(s, s.vias[s.vias.length - 1]);
  }
  if (mudou) redeMudou(s);
}

/** A via vista a partir do povo g: o ponto k, contado da ponta dele. */
const daPonta = (v: Via, g: number, k: number): [number, number] => {
  const q = v.a === g ? k : v.ate.length - 1 - k;
  return [v.pts[q * 2], v.pts[q * 2 + 1]];
};

/** Ela sai de uma ponta de rua que ainda serve, e por fora da cidade? */
function naPorta(s: Simulacao, t: Tracado, v: Via, g: number): boolean {
  const [x, z] = daPonta(v, g, 0);
  const [u, w] = naMalha(t.malha, x, z);
  if (!pontasDeRua(t).some((p) => Math.hypot(p.u - u, p.v - w) < 0.5 && saiReta(t, v, g, 0, p.du, p.dv)))
    return false;
  for (let k = 0; k < v.ate.length; k++) {
    const p = daPonta(v, g, k);
    if (dist(...p, x, z) > CALCADA + 5 && cidadeEm(s, ...p, 0) >= 0) return false;
  }
  return true;
}

/** Do ponto k em diante, ela segue o rumo da rua? */
function saiReta(t: Tracado, v: Via, g: number, k: number, du: number, dv: number): boolean {
  if (k + 2 >= v.ate.length) return false;
  const [a, b] = [naMalha(t.malha, ...daPonta(v, g, k)), naMalha(t.malha, ...daPonta(v, g, k + 2))];
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  return (x * du + y * dv) / (Math.hypot(x, y) || 1) > 0.94;
}

/** As ruas alcançaram a estrada: ela passa a começar na última esquina. */
function encurtar(s: Simulacao, t: Tracado, v: Via, g: number): boolean {
  const pontas = pontasDeRua(t);
  for (let k = 1; k + 5 < v.ate.length; k++) {
    const [u, w] = naMalha(t.malha, ...daPonta(v, g, k));
    const p = pontas.find((q) => Math.hypot(q.u - u, q.v - w) < 5 && saiReta(t, v, g, k, q.du, q.dv));
    if (!p) continue;
    const resto = v.a === g ? v.pts.slice(k * 2) : v.pts.slice(0, -k * 2);
    const [x, z] = daMalha(t.malha, p.u, p.v);
    if (v.a === g) resto.splice(0, 2, x, z);
    else resto.splice(-2, 2, x, z);
    const nova: Via = { ...v, pts: resto, ate: medir(resto) };
    if (!naPorta(s, t, nova, g)) continue;
    v.pts = nova.pts;
    v.ate = nova.ate;
    return true;
  }
  return false;
}

/** Fica com o que está longe da cidade e acha outra chegada. A via já saiu da lista. */
function chegarDeNovo(s: Simulacao, v: Via, g: number): boolean {
  const n = v.ate.length;
  let k = 0;
  // O último ponto que as ruas alcançam, e mais um tanto para a curva.
  for (let q = 0; q < n; q++) if (cidadeEm(s, ...daPonta(v, g, q), 14) === g) k = q;
  const corte = (v.a === g ? v.ate[k] : v.ate[n - 1] - v.ate[n - 1 - k]) + 110;
  while (k < n && (v.a === g ? v.ate[k] : v.ate[n - 1] - v.ate[n - 1 - k]) < corte) k++;
  if (k > n - 12) return false;
  const [p, q] = [daPonta(v, g, k), daPonta(v, g, k + 1)];
  const rumo = Math.atan2(dx(...q, ...p), p[1] - q[1]);
  const novo = tracar(s, saidas(s, g), [{ pts: [...p], rumo, custo: 0 }], false);
  if (!novo) return false;
  const resto: number[] = [];
  for (let m = k + 1; m < n; m++) resto.push(...daPonta(v, g, m));
  let pts = [...novo, ...resto];
  if (v.a !== g) {
    const l: number[] = [];
    for (let m = pts.length - 2; m >= 0; m -= 2) l.push(pts[m], pts[m + 1]);
    pts = l;
  }
  const nova: Via = { ...v, pts, ate: medir(pts) };
  s.vias.push(nova);
  if (nova.feito > 0) abrirFaixa(s, nova, 0, nova.feito * comprimento(nova));
  return true;
}

/** Risca de novo, do começo, uma estrada que já existia: o que estava feito continua feito. */
function refazer(s: Simulacao, v: Via): boolean {
  const nova = riscarDeNovo(s, v);
  if (!nova) {
    // Sem estrada, ninguém mais trabalha lá.
    if (v.sitio) fecharSitio(s, v);
    return false;
  }
  s.vias.push({ ...v, pts: nova.pts, ate: nova.ate, h: undefined });
  if (v.feito > 0) abrirFaixa(s, nova, 0, v.feito * comprimento(nova));
  return true;
}

const faixaZ = (v: Via): [number, number] => {
  let [a, b] = [Infinity, -Infinity];
  for (let k = 1; k < v.pts.length; k += 2) [a, b] = [Math.min(a, v.pts[k]), Math.max(b, v.pts[k])];
  return [a, b];
};

/** Quantos metros dela correm coladas a outra, em vez de seguir por ela. */
export function aoLado(s: Simulacao, v: Via, outras: Via[] = s.vias): number {
  const n = v.ate.length;
  const meus = new Uint8Array(n);
  const no = (x: number, z: number) => `${x}:${z}`;
  const [z0, z1] = faixaZ(v);
  for (const o of outras) {
    if (o === v || o.trem) continue;
    const [a0, a1] = faixaZ(o);
    if (a0 > z1 + 40 || a1 < z0 - 40) continue;
    if (dist(o.pts[0], o.pts[1], v.pts[0], v.pts[1]) > comprimento(o) + comprimento(v)) continue;
    const dele = new Set(o.ate.map((_, k) => no(o.pts[k * 2], o.pts[k * 2 + 1])));
    for (let k = 1; k < n; k++) {
      if (meus[k]) continue;
      const [x, z] = [v.pts[k * 2], v.pts[k * 2 + 1]];
      if (dele.has(no(x, z))) continue;
      const vou = [dx(v.pts[k * 2 - 2], v.pts[k * 2 - 1], x, z), z - v.pts[k * 2 - 1]];
      for (let q = 1; q < o.ate.length; q++) {
        const [ax, az] = [o.pts[q * 2 - 2], o.pts[q * 2 - 1]];
        const pz = z - az;
        if (Math.abs(pz) > 90) continue;
        const px = dx(ax, az, x, z);
        if (Math.abs(px) > 90) continue;
        const [bx, bz] = [dx(ax, az, o.pts[q * 2], o.pts[q * 2 + 1]), o.pts[q * 2 + 1] - az];
        const f = Math.max(0, Math.min(1, (px * bx + pz * bz) / (bx * bx + bz * bz || 1)));
        if (Math.hypot(px - bx * f, pz - bz * f) > 40) continue;
        const m = Math.hypot(bx, bz) * Math.hypot(vou[0], vou[1]);
        if (Math.abs(bx * vou[0] + bz * vou[1]) > m * 0.9) {
          meus[k] = 1;
          break;
        }
      }
    }
  }
  // Saindo de um entroncamento, elas ficam perto por um tempo: isso não conta.
  let [soma, corre] = [0, 0];
  for (let k = 1; k <= n; k++) {
    if (k < n && meus[k]) corre += v.ate[k] - v.ate[k - 1];
    else {
      if (corre > 120) soma += corre;
      corre = 0;
    }
  }
  return soma;
}

/** Duas estradas lado a lado não servem para nada: com o tempo, o povo passa a usar uma só. */
function juntar(s: Simulacao, v: Via): boolean {
  if (v.trem || !aoLado(s, v)) return false;
  const todas = s.vias.slice();
  // Quem mais corre junto dela: as duas procuram outro caminho, e a segunda aproveita o da primeira.
  let par: Via | null = null;
  let mais = 0;
  for (const o of todas) {
    if (o === v || o.trem) continue;
    const m = aoLado(s, v, [o]);
    if (m > mais) [par, mais] = [o, m];
  }
  const volta = () => s.vias.splice(0, s.vias.length, ...todas);
  const soma = (l: Via[]) => l.reduce((m, o) => m + aoLado(s, o), 0);
  for (const grupo of par ? [[v], [par], [v, par], [par, v]] : [[v]]) {
    const antes = soma(par ? [v, par] : [v]);
    const trocas = new Map<Via, Via>();
    for (const o of grupo) s.vias.splice(s.vias.indexOf(o), 1);
    for (const o of grupo) {
      const nova = riscarDeNovo(s, o);
      if (!nova || comprimento(nova) > comprimento(o) * 1.35) break;
      const troca = { ...o, pts: nova.pts, ate: nova.ate, h: undefined };
      trocas.set(o, troca);
      s.vias.push(troca);
    }
    const depois =
      trocas.size === grupo.length ? soma([v, par ?? v].map((o) => trocas.get(o) ?? o)) : Infinity;
    volta();
    if (depois > antes * 0.5) continue;
    for (const [o, troca] of trocas) {
      s.vias[s.vias.indexOf(o)] = troca;
      if (o.feito > 0) abrirFaixa(s, troca, 0, o.feito * comprimento(troca));
    }
    return true;
  }
  return false;
}

/** De tempos em tempos, o povo confere se ela ainda chega onde deve e se vale a pena. Mudou alguma coisa? */
function conferir(s: Simulacao, v: Via): boolean {
  if (!v.trem) {
    for (const g of [v.a, v.b]) {
      const t = tracadoDe(s, g);
      if (!t || naPorta(s, t, v, g)) continue;
      cortarNaCidade(s, g);
      return true;
    }
    return juntar(s, v);
  }
  if (!v.ate.some((_, k) => cidadeEm(s, v.pts[k * 2], v.pts[k * 2 + 1], -2) >= 0)) return false;
  // As ruas passaram por cima do trilho: a estação vai mais para fora, com todas as linhas dela.
  const velhas = s.vias.filter((o) => o.trem && [o.a, o.b].some((g) => g === v.a || g === v.b));
  for (const o of velhas) s.vias.splice(s.vias.indexOf(o), 1);
  for (const g of [v.a, v.b]) mudarEstacao(s, g);
  for (const o of velhas) refazer(s, o);
  return true;
}

/** Mundos de antes da rede: cada ligação que ainda faz falta é riscada de novo, uma aproveitando a outra. */
export function refazerRede(s: Simulacao): void {
  const velhas = s.vias.splice(0) as (Via & { trilho?: number })[];
  for (const g of s.grupos) if (g.ativo && g.aldeia) mudarEstacao(s, g.id);
  velhas.sort((a, b) => b.feito - a.feito || comprimento(a) - comprimento(b));
  for (const trem of [false, true])
    for (const { trilho = 0, melhora, ...v } of velhas) {
      const [a, b] = [s.grupos[v.a], s.grupos[v.b]];
      if (!a?.ativo || !b?.ativo || (trem && !trilho)) continue;
      if (
        trem &&
        [a, b].some((g) => s.vias.filter((o) => o.trem && (o.a === g.id || o.b === g.id)).length >= LINHAS)
      )
        continue;
      if (porEstrada(s, v.a, v.b, trem) < dist(a.x, a.z, b.x, b.z) * VOLTA) continue;
      if (trem)
        refazer(s, { ...v, trem, piso: Piso.Pedra, asfalto: undefined, feito: v.feito < 1 ? 0 : trilho });
      else refazer(s, { ...v, melhora: melhora === 'asfalto' ? melhora : undefined });
    }
  for (const v of s.vias.slice()) juntar(s, v);
  acertarEstradas(s);
}

/** Algum quarteirão aqui ficaria em cima dos trilhos ou da estação de alguém? */
export function trilhoEm(
  s: Simulacao,
  x: number,
  z: number,
  noQuarteirao: (x: number, z: number) => boolean,
): boolean {
  for (const v of s.vias) {
    if (!v.trem || dist(x, z, v.pts[0], v.pts[1]) > comprimento(v) + 60) continue;
    for (let k = 0; k < v.pts.length; k += 2) if (noQuarteirao(v.pts[k], v.pts[k + 1])) return true;
  }
  return false;
}

/** As estradas que chegam a esta cidade: em que esquina, e para que lado saem (u, v, du, dv). */
export function chegadas(s: Simulacao, g: number): number[][] {
  const t = tracadoDe(s, g);
  if (!t) return [];
  const pontas = pontasDeRua(t);
  const l: number[][] = [];
  for (const v of s.vias) {
    if (v.trem || (v.a !== g && v.b !== g) || (v.a !== g && v.feito < 1) || !v.feito) continue;
    const [u, w] = naMalha(t.malha, ...daPonta(v, g, 0));
    const p = pontas.find((q) => Math.hypot(q.u - u, q.v - w) < 0.5 && saiReta(t, v, g, 0, q.du, q.dv));
    if (p && !l.some((o) => o[0] === p.u && o[1] === p.v && o[2] === p.du)) l.push([p.u, p.v, p.du, p.dv]);
  }
  return l;
}

/** Dois números viram uma chave que não se confunde com as de `semFonte` (que são povo*64 + material). */
const chaveDe = (a: number, b: number, trem: boolean): number =>
  -1 - (Math.min(a, b) * 65536 + Math.max(a, b)) - (trem ? 2 ** 40 : 0);

/** Passa uma estrada por aqui? (Para ninguém construir em cima dela.) */
export function naEstrada(s: Simulacao, x: number, z: number, folga: number, soTrem = false): boolean {
  const perto = folga + FAIXA;
  const casas = casasDasVias(s, soTrem);
  // O leste encolhe perto dos polos: procura uma casa a mais para os lados.
  const li = Math.ceil(perto / leste(z) / CASA_VIA);
  const lj = Math.ceil(perto / CASA_VIA);
  const [ci, cj] = [Math.floor(x / CASA_VIA), Math.floor(z / CASA_VIA)];
  for (let j = cj - lj; j <= cj + lj; j++)
    for (let i = ci - li; i <= ci + li; i++) {
      const l = casas.get(i * 1e6 + j);
      if (l) for (let k = 0; k < l.length; k += 2) if (dist(x, z, l[k], l[k + 1]) < perto) return true;
    }
  return false;
}

const CASA_VIA = 16;
type Casas = Map<number, number[]>;
/** Os pontos de todas as estradas, e só os dos trilhos, por quadrado do mapa. */
const casasDe = new WeakMap<Simulacao, { versao: string; todas: Casas; trilhos: Casas }>();
function casasDasVias(s: Simulacao, soTrem: boolean): Casas {
  let c = casasDe.get(s);
  let pontos = 0;
  for (const v of s.vias) pontos += v.pts.length + v.pts[0];
  const versao = `${s.vias.length}:${pontos}`;
  if (c?.versao !== versao) {
    c = { versao, todas: new Map(), trilhos: new Map() };
    for (const { pts, trem } of s.vias)
      for (const casas of trem ? [c.todas, c.trilhos] : [c.todas])
        for (let k = 0; k < pts.length; k += 2) {
          const chave = Math.floor(pts[k] / CASA_VIA) * 1e6 + Math.floor(pts[k + 1] / CASA_VIA);
          const l = casas.get(chave);
          if (l) l.push(pts[k], pts[k + 1]);
          else casas.set(chave, [pts[k], pts[k + 1]]);
        }
    casasDe.set(s, c);
  }
  return soTrem ? c!.trilhos : c!.todas;
}

/** Metros do meio da rua até o poste, e de um poste ao outro. */
const BEIRA = 4.2;
const ENTRE_POSTES = 13;
/** Um lugar na beira das estradas do povo g, dentro da cidade, longe dos outros postes. */
export function beiraDaEstrada(s: Simulacao, g: number, ate: number): [number, number] | null {
  const { x: gx, z: gz } = s.grupos[g];
  const minhas = s.vias.filter((v) => !v.trem && v.feito >= 1 && (v.a === g || v.b === g));
  if (!minhas.length) return null;
  const c = s.construcoes;
  for (let t = 0; t < 24; t++) {
    const v = minhas[s.rng.inteiro(0, minhas.length - 1)];
    const n = v.pts.length / 2;
    if (n < 2) continue;
    // Os pontos do lado do povo: a ponta dele é o começo ou o fim do caminho.
    const k = v.a === g ? s.rng.inteiro(0, n - 2) : n - 2 - s.rng.inteiro(0, n - 2);
    const [ax, az, bx, bz] = [v.pts[k * 2], v.pts[k * 2 + 1], v.pts[k * 2 + 2], v.pts[k * 2 + 3]];
    const longo = Math.hypot(bx - ax, bz - az);
    if (longo < 0.5) continue;
    const f = s.rng.real();
    const lado = s.rng.chance(0.5) ? BEIRA : -BEIRA;
    const x = ax + (bx - ax) * f + ((bz - az) / longo) * lado;
    const z = az + (bz - az) * f - ((bx - ax) / longo) * lado;
    if (dist(x, z, gx, gz) > ate || !s.nav.passavel(x, z)) continue;
    let livre = true;
    c.perto(x, z, ENTRE_POSTES, (q) => {
      if (c.oQueE(q) === TipoConstrucao.Poste) livre = false;
    });
    if (livre && s.cabe(TipoConstrucao.Poste, x, z, s.grupos[g])) return [x, z];
  }
  return null;
}

/** Para que lado fica a estrada mais próxima, para o poste iluminar a rua. */
export function rumoDaEstrada(s: Simulacao, x: number, z: number): number | null {
  let melhor = 12;
  let rumo: number | null = null;
  for (const v of s.vias) {
    if (v.trem) continue;
    if (dist(x, z, v.pts[0], v.pts[1]) > comprimento(v) + 12) continue;
    for (let k = 0; k + 3 < v.pts.length; k += 2) {
      const [ax, az] = [v.pts[k], v.pts[k + 1]];
      const [dx, dz] = [v.pts[k + 2] - ax, v.pts[k + 3] - az];
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const [px, pz] = [ax + dx * f, az + dz * f];
      const d = dist(x, z, px, pz);
      if (d < melhor) [melhor, rumo] = [d, Math.atan2(px - x, pz - z)];
    }
  }
  return rumo;
}

/** Quantos portões tem a muralha, em cruz. */
export const PORTOES = 4;

/**
 * O caminho `campo` para quem está perto de uma cidade murada: passa pelos portões. `qual` diz que caminho
 * é (o povo a que ele leva, ou -1 para a água).
 */
export function porPortoes(s: Simulacao, i: number, campo: Campo, qual: number): Campo {
  const p = s.pessoas;
  const c = s.construcoes;
  // A cidade mais próxima manda: na divisa entre duas, ninguém fica indo e voltando.
  let k = -1;
  let menor = ALCANCE_MURADO;
  for (const q of s.muralhas) {
    const d = dist(p.x[i], p.z[i], c.x[q], c.z[q]);
    if (d < menor) [menor, k] = [d, q];
  }
  if (k < 0) return campo;
  const chave = k * 65536 + qual + 1;
  let m = s.murados.get(chave);
  if (m && m.base === campo && m.conferido === s.tick) return m;
  const muradas = [k, ...vizinhasMuradas(s, k)].map((q) => ({
    cx: c.x[q],
    cz: c.z[q],
    portoes: portoesDe(s, q),
  }));
  const mudou = () =>
    m!.muradas.length !== muradas.length ||
    m!.muradas.some(
      (a, n) =>
        a.cx !== muradas[n].cx ||
        (a.portoes !== muradas[n].portoes && a.portoes.join() !== muradas[n].portoes.join()),
    );
  if (!m || m.base !== campo || mudou()) {
    m = new CampoMurado(s.nav, campo, c.x[k], c.z[k], muradas);
    s.murados.set(chave, m);
  }
  m.conferido = s.tick;
  return m;
}

/**
 * Pedra não se atravessa. Quem vai para o outro lado anda junto da muralha até o portão que encurta o
 * caminho, e passa por ele. Quem só ia cortar por dentro dá a volta. Devolve verdadeiro se desviou.
 */
export function pelaMuralha(s: Simulacao, i: number, x0: number, z0: number, passo: number): boolean {
  const p = s.pessoas;
  const c = s.construcoes;
  const R = RAIO_MURALHA;
  const junto = Math.max(2.5, passo + 1);
  for (const k of s.muralhas) {
    const [cx, cz] = [c.x[k], c.z[k]];
    const d0 = dist(x0, z0, cx, cz);
    if (Math.abs(d0 - R) > junto) continue;
    const dentro = d0 < R;
    const [ax, az] = [p.alvoX[i], p.alvoZ[i]];
    const la = dist(ax, az, cx, cz);
    if (s.muralhas.some((q) => q !== k && dist(x0, z0, c.x[q], c.z[q]) < ENTRE_CIDADES)) continue;
    // O que fica bem na linha dela se alcança dos dois lados; e a beira da água a interrompe.
    if (Math.abs(la - R) < 3 || s.campoAgua.distanciaEm(x0, z0) < 8) continue;
    const cruza = dentro !== la < R;
    if (!cruza && dentro === dist(p.x[i], p.z[i], cx, cz) < R) continue;
    const eu = Math.atan2(dx(cx, cz, x0, z0), z0 - cz);
    const ate = (a: number) => Math.atan2(Math.sin(a - eu), Math.cos(a - eu));
    let [vira, r] = [0, d0];
    if (cruza) {
      let menor = Infinity;
      for (const a of portoesDe(s, k)) {
        const m = Math.abs(ate(a)) * R + dist(cx + Math.sin(a) * R * leste(cz), cz + Math.cos(a) * R, ax, az);
        if (m < menor) [menor, vira] = [m, ate(a)];
      }
      // Sem portão por onde se passe, há vãos: segue.
      if (menor === Infinity) return false;
      // No portão, atravessa reto.
      if (Math.abs(vira) * R < 1.6) [vira, r] = [0, d0 + (dentro ? passo : -passo)];
    } else vira = ate(Math.atan2(dx(cx, cz, ax, az), az - cz));
    if (r === d0) r = dentro ? Math.min(d0, R - 1.4) : Math.max(d0, R + 1.4);
    const a = eu + Math.sign(vira) * Math.min(Math.abs(vira), passo / R);
    const [nx, nz] = [cx + Math.sin(a) * r * leste(cz), cz + Math.cos(a) * r];
    if (!s.nav.passavel(nx, nz)) return false;
    p.rumo[i] = Math.atan2(dx(x0, z0, nx, nz), nz - z0);
    [p.x[i], p.z[i]] = [nx, nz];
    p.travado[i] = 0;
    return true;
  }
  return false;
}

/** As outras muralhas que tocam o pedaço de mapa em volta da muralha k. */
function vizinhasMuradas(s: Simulacao, k: number): number[] {
  if (s.muralhas.length < 2) return [];
  const c = s.construcoes;
  return s.muralhas.filter((q) => q !== k && dist(c.x[q], c.z[q], c.x[k], c.z[k]) < ALCANCE_MURADO * 2.1);
}

/** Ângulos em que se passa pela muralha k: os portões e onde uma estrada a cruza. */
function portoesDe(s: Simulacao, k: number): number[] {
  const c = s.construcoes;
  const guardados = s.portoes.get(k);
  if (guardados) return guardados;
  const [cx, cz] = [c.x[k], c.z[k]];
  const l: number[] = [];
  for (let n = 0; n < PORTOES; n++) {
    const a = c.rot[k] + (n / PORTOES) * Math.PI * 2;
    const em = (r: number) => s.nav.custoEm(cx + Math.sin(a) * r * leste(cz), cz + Math.cos(a) * r);
    if ([-4, 0, 4].every((r) => em(RAIO_MURALHA + r) !== Terreno.Bloqueado)) l.push(a);
  }
  for (const v of s.vias)
    if (!v.trem && v.feito >= 1 && (v.a === c.grupo[k] || v.b === c.grupo[k]))
      for (let n = 2; n < v.pts.length; n += 2) {
        const [x, z] = [v.pts[n], v.pts[n + 1]];
        const antes = dist(v.pts[n - 2], v.pts[n - 1], cx, cz) < RAIO_MURALHA;
        if (antes !== dist(x, z, cx, cz) < RAIO_MURALHA) l.push(Math.atan2(dx(cx, cz, x, z), z - cz));
      }
  s.portoes.set(k, l);
  return l;
}

/** Vai de um povo a outro pela estrada que os liga: o próximo ponto dela, ou null se não há. */
export function pelaEstrada(s: Simulacao, i: number, g: number): [number, number] | null {
  const p = s.pessoas;
  const v = s.vias.find(
    (v) =>
      !v.trem && v.feito >= 1 && ((v.a === g && v.b === p.bando[i]) || (v.b === g && v.a === p.bando[i])),
  );
  if (!v) return null;
  let melhor = -1;
  // Quem sai do meio de uma cidade grande procura a estrada onde as ruas acabam.
  let d = 60 + Math.max(tracadoDe(s, g)?.raio ?? 0, tracadoDe(s, p.bando[i])?.raio ?? 0);
  for (let k = 0; k < v.ate.length; k++) {
    const e = dist(p.x[i], p.z[i], v.pts[k * 2], v.pts[k * 2 + 1]);
    if (e < d) [d, melhor] = [e, k];
  }
  if (melhor < 0) return null;
  const passo = v.b === g ? 1 : -1;
  // O ponto uns 8 m à frente; no fim dela, segue como antes.
  const quer = v.ate[melhor] + passo * 8;
  if (quer <= 0 || quer >= comprimento(v)) return null;
  const [x, z] = pontoDaVia(v, quer);
  return [x, z];
}
