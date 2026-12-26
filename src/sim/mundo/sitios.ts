/**
 * O que fica longe das ruas: mina, poço de petróleo, aeroporto, porto... Nada disso nasce no meio do mato.
 * Primeiro o povo escolhe o lugar e abre a estrada até lá; só com ela pronta a obra começa. E navio só existe
 * onde há cais em água funda.
 */
import { K } from '../cultura/saberes';
import { type Lugar, LUGARES, lugarDe } from '../../shared/lugares';
import type { Simulacao } from '../simulacao';
import type { Grupo } from '../social/grupos';
import { Bioma } from '../../shared/tipos';
import { limparLugar } from './arvores';
import { TipoConstrucao as Tc } from './construcoes';
import { abrirFaixa, comprimento, naEstrada, povoSabe, riscarAcesso, type Via } from './estradas';
import { dist, leste, rumoAte } from './geo';
import { redeMudou } from './rede';
import { juntarRocas } from './campos';
import {
  aplainarPara,
  porCidadeEmDia,
  cidadeEm,
  ficouParaTras,
  foraDasRuas,
  quantoSabe,
  raioDoPovo,
} from './urbe';

/** O lugar guardado no fim de uma estrada de acesso. */
export interface Sitio {
  tipo: number;
  x: number;
  z: number;
  rot: number;
}

/** Do meio da obra até onde a estrada chega (m). */
const PORTAO = 5;
/** Até onde se procura o que é de um povo no mar e na serra. */
export const LONGE_NO_MAR = 640;
/** Mais longe que isto, ninguém vai trabalhar lá. */
const ABANDONA = 760;

/** O portão fica do lado de trás: na frente deles há uma pista de pouso, ou o mar. */
export const portaoAtras = (tipo: number): boolean => tipo === Tc.Porto || tipo === Tc.Aeroporto;

export const lado = (s: { x: number; z: number; rot: number }, u: number, v: number): [number, number] => {
  const [sen, cos] = [Math.sin(s.rot), Math.cos(s.rot)];
  return [s.x + (u * cos + v * sen) * leste(s.z), s.z - u * sen + v * cos];
};

/** Onde a estrada chega, e para que lado ela sai dali. */
export function portaoDe(o: Sitio): [x: number, z: number, rumo: number] {
  const m = (lugarDe(o.tipo)?.raio ?? 5) + PORTAO;
  const atras = portaoAtras(o.tipo);
  return [...lado(o, 0, atras ? -m : m), atras ? o.rot + Math.PI : o.rot];
}

const listas = new WeakMap<Simulacao, { versao: string; l: Via[] }>();
/** Todas as estradas de acesso do mundo. */
export function acessos(s: Simulacao): Via[] {
  const versao = `${s.vias.length}:${s.versaoVias}`;
  let c = listas.get(s);
  if (c?.versao !== versao) listas.set(s, (c = { versao, l: s.vias.filter((v) => v.sitio) }));
  return c!.l;
}

/** O lugar está guardado para outra coisa? */
export const reservado = (s: Simulacao, x: number, z: number, raio: number, tipo: number): boolean =>
  acessos(s).some(
    ({ sitio: o }) =>
      dist(o!.x, o!.z, x, z) < lugarDe(o!.tipo)!.raio + raio + 3 &&
      !(o!.tipo === tipo && dist(o!.x, o!.z, x, z) < 2),
  );

/** Já há algo erguido (ou sendo erguido) no fim deste acesso? */
export function ocupado(s: Simulacao, v: Via): boolean {
  const o = v.sitio!;
  const guardadas = s.multidao.resumos.get(v.a)?.obras;
  if (guardadas) return guardadas.some((q) => q.tipo === o.tipo && dist(q.x, q.z, o.x, o.z) < 5);
  let sim = false;
  s.construcoes.perto(o.x, o.z, 5, (k) => {
    if (s.construcoes.oQueE(k) === o.tipo) sim = true;
  });
  return sim;
}

/** Lugares deste tipo com a estrada pronta: quantos há, e quantos já têm algo de pé. */
export function sitiosDe(s: Simulacao, g: number, tipo: number): { abertos: number; feitos: number } {
  let [abertos, feitos] = [0, 0];
  for (const v of acessos(s)) {
    if (v.a !== g || v.sitio!.tipo !== tipo) continue;
    if (ocupado(s, v)) feitos++;
    else if (v.feito < 1) continue;
    abertos++;
  }
  return { abertos, feitos };
}

/** Um lugar com estrada pronta e ainda vazio, ou null. */
export const sitioLivre = (s: Simulacao, g: number, tipo: number): Sitio | null =>
  acessos(s).find((v) => v.a === g && v.sitio!.tipo === tipo && v.feito >= 1 && !ocupado(s, v))?.sitio ??
  null;

/** Quantos barcos de cada tipo cabem amarrados ao que o povo tem. */
export const CAIS: Partial<Record<number, { em: Tc; cabem: number }>> = {
  [Tc.Veleiro]: { em: Tc.Trapiche, cabem: 2 },
  [Tc.Caravela]: { em: Tc.Porto, cabem: 2 },
  [Tc.Cargueiro]: { em: Tc.Porto, cabem: 1 },
};

/** Quantos deste tipo cabem no que o povo já preparou, além do quanto ele queria. */
export function cabemNoPovo(s: Simulacao, g: number, l: Lugar, tem: (t: number) => number): number {
  if (l.fora) return sitiosDe(s, g, l.tipo).abertos;
  const cais = CAIS[l.tipo];
  if (cais) return tem(cais.em) * cais.cabem;
  return l.tipo === Tc.Trapiche && !lugarDoTrapiche(s, g) ? 0 : Infinity;
}

/** Quantos o povo tem do que fica longe, na água ou na serra. */
export function quantosLonge(s: Simulacao, g: number, tipo: number): number {
  if (lugarDe(tipo)?.fora) return sitiosDe(s, g, tipo).feitos;
  const c = s.construcoes;
  const { x, z } = s.grupos[g];
  let n = 0;
  c.doTipo(tipo as Tc, x, z, LONGE_NO_MAR, (k) => {
    if (c.grupo[k] === g) n++;
  });
  c.doTipo(Tc.Obra, x, z, LONGE_NO_MAR, (k) => {
    if (c.grupo[k] === g && c.aux[k] === tipo) n++;
  });
  return n;
}
/** O que se conta por aqui, e não pelo que está perto da praça. */
export const ficaLonge = (tipo: number): boolean => {
  const l = lugarDe(tipo);
  return !!l && (!!l.fora || !!l.naAgua);
};

// ---------------------------------------------------------------------------
// Água funda
// ---------------------------------------------------------------------------

/** Metros mar (ou lago) adentro; negativo em terra. Rio não conta: é estreito demais. */
export function fundo(s: Simulacao, x: number, z: number): number {
  if (s.globo) return -s.globo.terra.costa(x, z);
  const b = s.nav.bioma(x, z);
  return b === Bioma.Mar ? 64 : b === Bioma.AguaDoce ? 20 : -8;
}
const temRio = (s: Simulacao, x: number, z: number, folga: number): boolean =>
  !!s.globo && s.globo.terra.rio(x, z) > -folga;

interface Beira {
  x: number;
  z: number;
  rot: number;
}

/** O ponto da margem mais perto do povo que serve, virado para a água, ou null. */
function procurarBeira(
  s: Simulacao,
  g: number,
  ate: number,
  serve: (b: Beira, longe: number) => number | null,
): Beira[] {
  const { x: gx, z: gz } = s.grupos[g];
  const achados: { b: Beira; nota: number }[] = [];
  for (let n = 0; n < 72; n++) {
    const a = (n / 72) * Math.PI * 2;
    const em = (r: number): [number, number] => [gx + Math.sin(a) * r * leste(gz), gz + Math.cos(a) * r];
    let r = 12;
    while (r < ate && fundo(s, ...em(r)) <= 0) r += 9;
    if (r >= ate || r === 12) continue;
    let [seco, molhado] = [r - 9, r];
    for (let k = 0; k < 6; k++) {
      const m = (seco + molhado) / 2;
      if (fundo(s, ...em(m)) > 0) molhado = m;
      else seco = m;
    }
    const [x, z] = em(seco);
    // Para o lado em que a água fica funda mais depressa.
    let rot = a;
    let mais = -Infinity;
    for (let k = 0; k < 16; k++) {
      const b = (k / 16) * Math.PI * 2;
      const f =
        fundo(s, x + Math.sin(b) * 26 * leste(z), z + Math.cos(b) * 26) +
        fundo(s, x + Math.sin(b) * 13 * leste(z), z + Math.cos(b) * 13);
      if (f > mais) [mais, rot] = [f, b];
    }
    const custo = serve({ x, z, rot }, r);
    if (custo !== null) achados.push({ b: { x, z, rot }, nota: custo });
  }
  return achados.sort((a, b) => a.nota - b.nota).map((a) => a.b);
}

/** Costa reta, água funda na frente e terra baixa atrás. */
function lugaresDoPorto(s: Simulacao, g: number): Sitio[] {
  const alem = foraDasRuas(s, g);
  return procurarBeira(s, g, alem + 340, (b, r) => {
    for (const [u, v, min] of [
      [0, 42, 30],
      [0, 90, 40],
      [-17, 20, 9],
      [17, 20, 9],
      [-26, 34, 14],
      [26, 34, 14],
    ])
      if (fundo(s, ...lado(b, u, v)) < min) return null;
    let custo = r;
    const agua = s.nav.altura(b.x, b.z);
    for (const u of [-14, 0, 14]) {
      if (temRio(s, ...lado(b, u, 0), 8)) return null;
      for (const v of [-6, -13]) {
        const p = lado(b, u, v);
        if (fundo(s, ...p) > 0) return null;
        const h = s.nav.altura(...p) - agua;
        if (h > 5) return null;
        custo += Math.max(0, h - 1.2) * 14;
      }
    }
    const [x, z] = lado(b, 0, -3);
    if (!s.cabe(Tc.Porto, x, z)) return null;
    // A estrada chega reta por trás: precisa de lugar entre o cais e as casas.
    for (const v of [-14, -34, -56, -76]) if (cidadeEm(s, ...lado(b, 0, v), 10) >= 0) return null;
    return custo;
  }).map((b) => {
    const [x, z] = lado(b, 0, -3);
    return { tipo: Tc.Porto, x, z, rot: b.rot };
  });
}

const chaveDoTrapiche = (g: number): number => -5e12 - g * 128 - 127;
/** Mar ou lago largo o bastante para velejar. */
export function lugarDoTrapiche(s: Simulacao, g: number): Beira | null {
  if ((s.semFonte.get(chaveDoTrapiche(g)) ?? 0) > s.tempo) return null;
  const [b = null] = procurarBeira(s, g, foraDasRuas(s, g) + 170, (b, r) => {
    for (const [u, v, min] of [
      [0, 13, 5],
      [0, 28, 12],
      [-6, 9, 1],
      [6, 9, 1],
    ])
      if (fundo(s, ...lado(b, u, v)) < min) return null;
    if (temRio(s, b.x, b.z, 4) || cidadeEm(s, b.x, b.z, 1) >= 0) return null;
    return s.cabe(Tc.Trapiche, b.x, b.z, undefined, 2.6) ? r : null;
  });
  if (!b) s.semFonte.set(chaveDoTrapiche(g), s.tempo + 24000 * 3);
  return b;
}

// ---------------------------------------------------------------------------
// Onde cada um fica em terra
// ---------------------------------------------------------------------------

function acharSitios(s: Simulacao, g: number, l: Lugar): Sitio[] {
  if (l.tipo === Tc.Porto) return lugaresDoPorto(s, g).slice(0, 5);
  const { x: gx, z: gz } = s.grupos[g];
  const alem = foraDasRuas(s, g);
  const [de, ate] = l.fora!;
  const mina = l.tipo === Tc.Mina;
  const altura = (x: number, z: number) => (s.globo ? s.globo.terra.semEstradas(x, z) : s.nav.altura(x, z));
  const vizinhos = s.gruposPerto(gx, gz, alem + ate + 260).filter((o) => o.id !== g && o.ativo && o.aldeia);
  const outros = acessos(s).filter((v) => dist(v.sitio!.x, v.sitio!.z, gx, gz) < 900);
  const achados: { o: Sitio; nota: number }[] = [];
  for (let n = 0; n < 70; n++) {
    const [r, a] = [alem + s.rng.entre(de, ate), s.rng.entre(0, Math.PI * 2)];
    const [x, z] = [gx + Math.sin(a) * r * leste(gz), gz + Math.cos(a) * r];
    if (!s.nav.passavel(x, z) || !s.chaoSeco(x, z, l.raio + 5)) continue;
    if (cidadeEm(s, x, z, l.raio + 14) >= 0) continue;
    if (vizinhos.some((o) => dist(o.x, o.z, x, z) < raioDoPovo(s, o.id) * 0.8 + l.raio + 20)) continue;
    let [min, max] = [Infinity, -Infinity];
    let [sobeX, sobeZ] = [0, 0];
    for (let k = 0; k < 8; k++) {
      const b = (k * Math.PI) / 4;
      const h = altura(x + Math.sin(b) * (l.raio + 6) * leste(z), z + Math.cos(b) * (l.raio + 6));
      [min, max] = [Math.min(min, h), Math.max(max, h)];
      sobeX += Math.sin(b) * h;
      sobeZ += Math.cos(b) * h;
    }
    const barranco = max - min;
    if (barranco > (mina ? 11 : 9 + Math.min(12, l.raio) * 0.3)) continue;
    // O morro certo para a mina; para o resto, o chão mais plano.
    let nota = r * 0.6 + (mina ? -Math.min(6, barranco) * 34 : barranco * 11);
    let rot = rumoAte(x, z, gx, gz);
    if (portaoAtras(l.tipo)) rot += Math.PI;
    if (mina && barranco > 1.2) rot = Math.atan2(-sobeX, -sobeZ);
    if (naEstrada(s, x, z, 45)) nota -= 50;
    if (l.tipo === Tc.UsinaNuclear && s.globo) {
      const agua = s.globo.beira(x, z);
      nota += agua < 55 ? -130 : 0;
    }
    // Poços vizinhos tiram do mesmo campo de petróleo.
    const irmao = outros.some((v) => v.sitio!.tipo === l.tipo && dist(v.sitio!.x, v.sitio!.z, x, z) < 75);
    if (irmao) nota += l.tipo === Tc.TorreDePetroleo || l.tipo === Tc.ParqueSolar ? -90 : 80;
    if (!s.cabe(l.tipo, x, z, undefined, l.raio + 4)) continue;
    achados.push({ o: { tipo: l.tipo, x, z, rot }, nota });
  }
  return achados
    .sort((a, b) => a.nota - b.nota)
    .slice(0, 3)
    .map((q) => q.o);
}

const chaveDoSitio = (g: number, tipo: number): number => -5e12 - g * 128 - tipo;

/** Escolhe o lugar e risca a estrada até ele. Falso se não deu. */
export function abrirSitio(s: Simulacao, g: number, tipo: number): boolean {
  const { raio } = lugarDe(tipo)!;
  for (const o of acharSitios(s, g, lugarDe(tipo)!)) {
    // Nem em cima, nem colado no que já tem dono.
    if (acessos(s).some(({ sitio: q }) => dist(q!.x, q!.z, o.x, o.z) < raio + lugarDe(q!.tipo)!.raio + 6))
      continue;
    const v = riscarAcesso(s, g, o);
    if (!v || comprimento(v) > 900) continue;
    s.vias.push(v);
    limparLugar(s, o.x, o.z, lugarDe(tipo)!.raio + 6, true);
    redeMudou(s);
    return true;
  }
  s.semFonte.set(chaveDoSitio(g, tipo), s.tempo + 24000 * 4);
  return false;
}

/** O que o povo quer ter fora da cidade e ainda não tem onde, ou -1. */
export function querSitio(s: Simulacao, g: Grupo): number {
  const meus = acessos(s).filter((v) => v.a === g.id);
  // Uma estrada de cada vez.
  if (meus.some((v) => v.feito < 1)) return -1;
  const n = s.tamanho(g.id);
  const quanto = quantoSabe(s, g.id);
  const sabe = (k: K) => quanto(k) > 0.15;
  for (const l of LUGARES) {
    if (!l.fora || !sabe(l.k) || (l.pedeRuas && !g.tracado)) continue;
    if ((l.ate !== undefined && sabe(l.ate)) || ficouParaTras(l.tipo, n, !!g.tracado, sabe)) continue;
    if (meus.filter((v) => v.sitio!.tipo === l.tipo).length >= l.quantos(n, !!g.tracado)) continue;
    if ((s.semFonte.get(chaveDoSitio(g.id, l.tipo)) ?? 0) > s.tempo) continue;
    return l.tipo;
  }
  return -1;
}

/** O povo não vai mais lá: o que havia é desmontado e a estrada some no mato. */
export function fecharSitio(s: Simulacao, v: Via): void {
  const o = v.sitio!;
  const c = s.construcoes;
  c.perto(o.x, o.z, 5, (k) => {
    if (c.oQueE(k) === o.tipo) c.remover(k);
  });
  const r = s.multidao.resumos.get(v.a);
  if (r?.obras) r.obras = r.obras.filter((q) => q.tipo !== o.tipo || dist(q.x, q.z, o.x, o.z) >= 5);
  const k = s.vias.indexOf(v);
  if (k >= 0) s.vias.splice(k, 1);
  redeMudou(s);
}

/** Um lugar que a cidade engoliu, ou que ficou longe demais de quem se mudou, não serve mais. */
export function sitioPerdido(s: Simulacao, v: Via): boolean {
  const o = v.sitio!;
  const g = s.grupos[v.a];
  return dist(o.x, o.z, g.x, g.z) > ABANDONA || cidadeEm(s, o.x, o.z, 1) >= 0;
}

// ---------------------------------------------------------------------------
// Barcos no cais
// ---------------------------------------------------------------------------

/** Lugar de cada barco no cais: para o lado, para a frente e quanto vira. */
const VAGAS: Partial<Record<number, [number, number, number][]>> = {
  [Tc.Veleiro]: [
    [2.5, 6.2, 0],
    [-2.5, 6.2, 0],
  ],
  [Tc.Caravela]: [
    [-8, 8.6, Math.PI / 2],
    [8, 8.6, Math.PI / 2],
  ],
  [Tc.Cargueiro]: [[0, 9.4, Math.PI / 2]],
};

/** Uma vaga livre no cais do povo para este barco: [x, z, rumo], ou null. `menos`: ele mesmo. */
export function vagaNoCais(
  s: Simulacao,
  g: number,
  tipo: number,
  menos = -1,
): [number, number, number] | null {
  const c = s.construcoes;
  const { x, z } = s.grupos[g];
  let achei: [number, number, number] | null = null;
  c.doTipo(CAIS[tipo]!.em, x, z, LONGE_NO_MAR, (k) => {
    if (achei || c.grupo[k] !== g) return;
    const cais = { x: c.x[k], z: c.z[k], rot: c.rot[k] };
    for (const [u, v, vira] of VAGAS[tipo]!) {
      const p = lado(cais, u, v);
      let livre = true;
      const folga = tipo === Tc.Veleiro ? 3 : tipo === Tc.Cargueiro ? 17 : 8;
      c.perto(...p, folga + 6, (q, d2) => {
        const t = c.tipo[q];
        if (q === menos || !CAIS[t]) return;
        if (Math.sqrt(d2) < (t === Tc.Cargueiro ? 17 : folga)) livre = false;
      });
      if (livre) return void (achei = [...p, cais.rot + vira]);
    }
  });
  return achei;
}

/** Terra firme ao lado do cais, onde o casco é armado antes de ir para a água. */
export function estaleiro(s: Simulacao, g: number, tipo: number): [number, number] | null {
  if (!vagaNoCais(s, g, tipo)) return null;
  const c = s.construcoes;
  const k = c.maisProxima(
    CAIS[tipo]!.em,
    s.grupos[g].x,
    s.grupos[g].z,
    LONGE_NO_MAR,
    (q) => c.grupo[q] === g,
  );
  if (k < 0) return null;
  const cais = { x: c.x[k], z: c.z[k], rot: c.rot[k] };
  const r = lugarDe(tipo)!.raio;
  for (const [u, v] of [
    [24, -10],
    [-24, -10],
    [9, -9],
    [-9, -9],
    [32, -18],
    [-32, -18],
  ]) {
    const p = s.lugarSeco(...lado(cais, u, v), r * 0.8, 12);
    if (p && s.cabe(tipo, ...p)) return p;
  }
  return null;
}

/** De tempos em tempos: barco grande sem cais é desmontado, e o navio a vela dá lugar ao de aço. */
export function arrumarBarcos(s: Simulacao): void {
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || !CAIS[c.tipo[k]] || c.valor[k]) continue;
    const [tipo, g] = [c.tipo[k], c.grupo[k]];
    const l = lugarDe(tipo)!;
    if (tipo === Tc.Caravela && s.grupos[g]?.ativo && l.ate !== undefined && povoSabe(s, g, l.ate)) {
      c.remover(k);
      continue;
    }
    let preso = false;
    c.perto(c.x[k], c.z[k], 14, (q) => {
      if (c.tipo[q] === CAIS[tipo]!.em) preso = true;
    });
    if (preso) continue;
    const v = s.grupos[g]?.ativo ? vagaNoCais(s, g, tipo, k) : null;
    if (!v) c.remover(k);
    else {
      [c.x[k], c.z[k], c.rot[k]] = v;
      c.versao++;
    }
  }
}

/** Mundos de antes das estradas de acesso: o que estava solto no mato ganha estrada, cais, ou some. */
export function sitiosDeAntes(s: Simulacao): void {
  const c = s.construcoes;
  const tinha = new Map<number, number>();
  const chave = (g: number, tipo: number) => g * 128 + tipo;
  /** Verdadeiro se isto sai de onde está. */
  const sai = (g: number, tipo: number): boolean => {
    const l = lugarDe(tipo);
    if (!l || !(l.fora || l.industria || CAIS[tipo])) return false;
    const n = (tinha.get(chave(g, tipo)) ?? 0) + 1;
    tinha.set(chave(g, tipo), n);
    const grupo = s.grupos[g];
    // Fábrica de quem tem ruas muda para o distrito aos poucos (ver avancarCidade).
    return !(l.industria && grupo?.ativo && grupo.tracado && n <= l.quantos(s.tamanho(g), true));
  };
  for (let k = 0; k < c.usados; k++) if (c.ativo[k] && sai(c.grupo[k], c.oQueE(k))) c.remover(k);
  for (const [g, r] of s.multidao.resumos)
    if (r.obras) r.obras = r.obras.filter((o) => !sai(g, o.tipo === Tc.Obra ? o.aux : o.tipo));
  const por = (g: number, tipo: number, o: { x: number; z: number; rot: number }) => {
    const obras = s.multidao.resumos.get(g)?.obras;
    if (obras)
      obras.push({ ...o, tipo, valor: 0, uid: 0, aux: 0, acabamento: 0, dano: 0 } as (typeof obras)[number]);
    else c.criar(tipo as Tc, o.x, o.z, g, 0, o.rot);
  };
  juntarRocas(s);
  for (const g of s.grupos) {
    if (!g.ativo || !g.aldeia) continue;
    if (g.tracado && !s.multidao.resumos.get(g.id)?.obras) porCidadeEmDia(s, g.id, 0);
    const n = s.tamanho(g.id);
    for (const l of LUGARES) {
      const quer = l.quantos(n, !!g.tracado);
      if (l.fora) {
        const havia = tinha.get(chave(g.id, l.tipo === Tc.Porto ? Tc.Caravela : l.tipo)) ?? 0;
        if (l.pedeRuas && !g.tracado) continue;
        for (let k = Math.min(quer, l.tipo === Tc.Porto ? Math.min(1, havia) : havia); k > 0; k--) {
          if (!abrirSitio(s, g.id, l.tipo)) break;
          const v = s.vias[s.vias.length - 1];
          v.feito = 1;
          abrirFaixa(s, v);
          const o = v.sitio!;
          if (l.tipo !== Tc.Mina && l.tipo !== Tc.Porto) aplainarPara(s, g.id, l.tipo, o.x, o.z, l.raio);
          por(g.id, l.tipo, o);
        }
      } else if (l.tipo === Tc.Trapiche && tinha.has(chave(g.id, Tc.Veleiro))) {
        const o = lugarDoTrapiche(s, g.id);
        if (o) por(g.id, l.tipo, o);
      } else if (CAIS[l.tipo] && !s.multidao.resumos.get(g.id)?.obras) {
        for (let k = Math.min(quer, tinha.get(chave(g.id, l.tipo)) ?? 0); k > 0; k--) {
          const v = vagaNoCais(s, g.id, l.tipo);
          if (!v) break;
          por(g.id, l.tipo, { x: v[0], z: v[1], rot: v[2] });
        }
      }
    }
  }
}
