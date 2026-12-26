/**
 * Quem está longe da câmera passa a viver em resumo; quem ela alcança volta a viver por inteiro.
 * O povo muda junto: pessoas, casas, comida e tudo o que ergueu enquanto ninguém olhava.
 */
import { SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../../shared/calendario';
import { porCidadeEmDia } from '../mundo/urbe';
import { A_VISTA_NA_CIDADE, acertarCidade } from '../cidade';
import { K, N_CONHECIMENTOS } from '../cultura/conhecimentos';
import { C, CRENCAS_BASICAS } from '../cultura/crencas';
import { TipoConstrucao } from '../mundo/construcoes';
import { dist, leste } from '../mundo/geo';
import { gerarAparencia } from '../pessoas/aparencia';
import { usarPano } from '../ia/acoes/oficina';
import { Lamina, MAX_CRENCAS } from '../pessoas/pessoas';
import { herdarTracos, N_TRACOS, T } from '../pessoas/tracos';
import type { Simulacao } from '../simulacao';
import { recontarMembros } from '../social/grupos';
import { guardarCostumes, trazerCostumes } from './costumes';
import { erguerOFeito, tirarObras } from './erguer';
import { abrirFicha, fazerFicha } from './ficha';
import type { Resumo } from './multidao';

/** Com tão pouca gente no mundo, todos vivem por inteiro. */
export const CHEIA = 500;
/** Até quantos vivem por inteiro quando a câmera vê muita gente junta. */
const MAIS_PERTO = 1700;
/** Lugares que ficam livres para quem nascer. */
const FOLGA = 300;
/** Povos de marcados, longe: até quantas pessoas a mais seguem vivendo por inteiro. */
const MARCADOS = 300;
/** Distância da câmera em que as construções saem do mundo e em que voltam (de longe elas somem na tela). */
const GUARDA_OBRAS = 3400;
const TRAZ_OBRAS = 2900;
/** De quantos povos voltam as construções por vez. */
const OBRAS_POR_VEZ = 6;
/** Quantos povos à vista aparecem por vez, do mais perto ao mais longe. */
const A_VISTA = 8;
/** Quantos povos mudam por vez, quando ninguém está vendo. */
const POR_VEZ = 3;

const ANO = SEGUNDOS_POR_ANO;

// ---------------------------------------------------------------------------
// Guardar
// ---------------------------------------------------------------------------

/** O povo g passa a viver em resumo. */
export function guardarPovo(s: Simulacao, g: number): Resumo {
  const p = s.pessoas;
  const m = s.multidao;
  const membros = [...s.membros[g]];
  const adultos = membros.filter((i) => p.idade[i] >= 12);
  const n = Math.max(1, adultos.length);
  const tracos = new Array<number>(N_TRACOS).fill(0);
  let variou = 0;
  for (let t = 0; t < N_TRACOS; t++) {
    for (const i of adultos) tracos[t] += p.traco(i, t) / n;
    for (const i of adultos) variou += (p.traco(i, t) - tracos[t]) ** 2 / n / N_TRACOS;
  }
  const crencas: Record<number, number> = {};
  for (const i of adultos)
    for (let k = i * MAX_CRENCAS; k < (i + 1) * MAX_CRENCAS; k++)
      if (p.crencaId[k] >= 0) crencas[p.crencaId[k]] = (crencas[p.crencaId[k]] ?? 0) + p.crencaForca[k] / n;
  const pele: [number, number, number] = [0, 0, 0];
  let comida = 0;
  let feliz = 0;
  for (const i of membros) {
    for (let c = 0; c < 3; c++) pele[c] += (p.aparencias[i]?.pele[c] ?? 0.5) / membros.length;
    comida += p.comida[i] / membros.length;
    feliz += p.felicidade[i] / membros.length;
  }
  const r: Resumo = {
    gente: [],
    desde: s.tempo,
    ultimo: s.tempo,
    tracos,
    desvio: Math.max(0.06, Math.min(0.25, Math.sqrt(variou))),
    crencas,
    pele,
    fartura: Math.min(1, comida / 70),
    felicidade: feliz,
    obras: null,
    fazer: [],
  };
  m.resumos.set(g, r);
  for (const i of membros) {
    const q = m.criar(p.uid[i], g, p.sexo[i], s.tempo - p.idade[i] * ANO);
    m.mae[q] = p.mae[i];
    m.pai[q] = p.pai[i];
    m.par[q] = p.parceiro[i];
    m.ultimoParto[q] = s.ultimoParto[i];
    m.parto[q] = p.gravidez[i] > 0 ? s.tempo + p.gravidez[i] * SEGUNDOS_POR_DIA : 0;
    m.paiBebe[q] = p.paiBebe[i];
    m.guardarSaber(q, p, i);
    guardarCostumes(s, i, q);
    m.fichas[q] = fazerFicha(p, i);
    s.cama[i] = -1;
    p.sair(i);
  }
  s.grupos[g].campo = null;
  s.gradeVelha = true;
  s.versaoAparencia++;
  recontarMembros(s);
  acertarCidade(s, g, r);
  return r;
}

// ---------------------------------------------------------------------------
// Trazer de volta
// ---------------------------------------------------------------------------

const temTear = (s: Simulacao, r: Resumo): boolean => r.gente.some((q) => s.multidao.sabeDe(q, K.Tear));

/** Alguém da multidão ganha nome, rosto e jeito, e de agora em diante é essa pessoa. */
function nascerDoResumo(s: Simulacao, r: Resumo, q: number, i: number): void {
  const p = s.pessoas;
  const m = s.multidao;
  const { rng } = s;
  const idade = p.idade[i];
  const [mae, pai] = [p.indiceDoUid(m.mae[q]), p.indiceDoUid(m.pai[q])];
  const ap = gerarAparencia(rng, 2.5);
  const [a, b] = [p.aparencias[mae], p.aparencias[pai]];
  const base = a && b ? a.pele.map((v, c) => (v + b.pele[c]) / 2) : (a ?? b)?.pele;
  const d = rng.entre(-0.03, 0.03);
  ap.pele = (base ?? r.pele).map((v) => Math.max(0, Math.min(1, v + d))) as [number, number, number];
  const de = a && (!b || rng.chance(0.5)) ? a : b;
  if (de) ap.cabelo = de.cabelo;
  p.aparencias[i] = ap;
  const o = i * N_TRACOS;
  const [x, y] = mae >= 0 ? [mae, pai] : [pai, -1];
  if (x >= 0) herdarTracos(rng, p.tracos, x * N_TRACOS, y >= 0 ? y * N_TRACOS : -1, o);
  else
    for (let t = 0; t < N_TRACOS; t++)
      p.tracos[o + t] = Math.max(0, Math.min(1, r.tracos[t] + rng.normal() * r.desvio));
  // Criança acredita mais fraco no que o povo acredita.
  const forca = idade >= 12 ? 1 : 0.7;
  for (const [id, v] of Object.entries(r.crencas)) {
    const f = (v + rng.normal() * (+id < CRENCAS_BASICAS.length && +id !== C.Deus ? 0.22 : 0.12)) * forca;
    if (Math.abs(f) > 0.12) p.definirCrenca(i, +id, f);
  }
  for (let k = 0; k < N_CONHECIMENTOS; k++) if (m.sabeDe(q, k)) p.aprender(i, k);
  if (idade >= 12 && p.sabe(i, K.Ferramenta) && rng.chance(0.7))
    p.ferramenta[i] = p.sabe(i, K.Lanca) && rng.chance(0.6) ? 2 : 1;
  if (idade >= 14 && rng.chance(0.4))
    p.lamina[i] = p.sabe(i, K.Ferro)
      ? Lamina.Ferro
      : p.sabe(i, K.Bronze)
        ? Lamina.Bronze
        : p.sabe(i, K.Cobre)
          ? Lamina.Cobre
          : p.lamina[i];
  // Num povo que tece, boa parte já se veste de pano.
  const fazem = (k: number) => p.sabe(i, k) || (mae >= 0 && p.sabe(mae, k));
  const vestem = fazem(K.Fabrica) ? 1 : fazem(K.Ferro) ? 0.92 : 0.65;
  if (idade >= (vestem > 0.9 ? 1 : 5) && temTear(s, r) && rng.chance(vestem))
    usarPano(s, i, rng.real() * 0.9);
  p.mae[i] = m.mae[q];
  p.pai[i] = m.pai[q];
  const ano = Math.floor(m.nasc[q] / ANO) + 1;
  const [nm, np] = [s.nomeConhecido(m.mae[q]), s.nomeConhecido(m.pai[q])];
  if (ano >= 1)
    p.registrar(
      i,
      `Ano ${ano}: nasceu${nm ? `, ${p.sexo[i] ? 'filho' : 'filha'} de ${nm}${np ? ` e ${np}` : ''}` : ''}.`,
    );
  p.registrar(i, `Sempre viveu com o mesmo povo: ${s.grupos[p.bando[i]].nome}.`);
}

/** Põe o registro q no mundo como pessoa inteira. Devolve o lugar dela, ou -1 se não cabe mais ninguém. */
function porNoMundo(s: Simulacao, r: Resumo, q: number, x: number, z: number): number {
  const p = s.pessoas;
  const m = s.multidao;
  const f = m.fichas[q];
  const sexo = m.sexo[q];
  const i = p.criar({
    uid: m.uid[q],
    nome: f?.nome ?? s.nomes.gerar(sexo === 0),
    sexo,
    idade: (s.tempo - m.nasc[q]) / ANO,
    bando: m.grupo[q],
    x,
    z,
    aparencia: null,
  });
  if (i < 0) return -1;
  if (f) {
    abrirFicha(p, i, f);
    // O que aprendeu enquanto ninguém via.
    for (let k = 0; k < N_CONHECIMENTOS; k++) if (m.sabeDe(q, k) && !p.sabe(i, k)) p.aprender(i, k);
  } else nascerDoResumo(s, r, q, i);
  trazerCostumes(s, m, q, i);
  p.parceiro[i] = m.par[q];
  p.gravidez[i] = m.parto[q] ? Math.max(0.1, (m.parto[q] - s.tempo) / SEGUNDOS_POR_DIA) : 0;
  p.paiBebe[i] = m.paiBebe[q];
  s.ultimoParto[i] = m.ultimoParto[q];
  return i;
}

/** Como a pessoa está agora: o que o povo tem de comida e o tempo que passou. */
function comoEsta(s: Simulacao, r: Resumo, i: number): void {
  const p = s.pessoas;
  const { rng } = s;
  p.comida[i] = Math.max(15, Math.min(100, r.fartura * 70 + rng.entre(-18, 22)));
  p.agua[i] = rng.entre(50, 95);
  p.energia[i] = rng.entre(55, 95);
  p.saude[i] = Math.max(35, Math.min(100, 100 - Math.max(0, rng.normal()) * 14 - (1 - r.fartura) * 25));
  p.calor[i] = rng.entre(60, 85);
  p.seguranca[i] = p.companhia[i] = rng.entre(60, 90);
  p.felicidade[i] = Math.max(0.1, Math.min(1, r.felicidade + rng.normal() * 0.1));
  p.medo[i] = p.raiva[i] = 0;
  p.tristeza[i] = Math.min(p.tristeza[i], 0.2);
  p.carregando[i] = 0;
  p.doente[i] = 0;
  p.abandonado[i] = 0;
}

/** Liga quem ainda não tinha nome à família e a alguns conhecidos. */
function conhecer(s: Simulacao, i: number, todos: number[]): void {
  const p = s.pessoas;
  const { rng } = s;
  const [mae, pai] = [p.indiceDoUid(p.mae[i]), p.indiceDoUid(p.pai[i])];
  if (mae >= 0 && !p.filhos[mae].includes(p.uid[i])) s.ligarFamilia(mae, pai, i);
  else if (mae < 0 && pai >= 0 && !p.filhos[pai].includes(p.uid[i])) {
    p.filhos[pai].push(p.uid[i]);
    p.ajustarRelacao(pai, p.uid[i], 0.65, 0.5, 0);
    p.ajustarRelacao(i, p.uid[pai], 0.65, 0.7, 0.5);
  }
  const par = p.indiceDoUid(p.parceiro[i]);
  if (par >= 0 && p.relacao(i, p.uid[par]) < 0)
    for (const [a, b] of [
      [i, par],
      [par, i],
    ])
      p.ajustarRelacao(a, p.uid[b], 0.55 + rng.entre(-0.25, 0.3), 0.5, 0.3);
  for (let n = 0; n < 7; n++) {
    const j = todos[rng.inteiro(0, todos.length - 1)];
    if (j === i || p.relacao(i, p.uid[j]) >= 0) continue;
    const parecidos = 1 - Math.abs(p.traco(i, T.Amabilidade) - p.traco(j, T.Amabilidade));
    const afeto = rng.normal() * 0.22 + 0.14 + (parecidos - 0.7) * 0.4;
    const respeito = 0.15 + Math.min(0.4, Math.max(0, p.idade[j] - p.idade[i]) / 60);
    p.ajustarRelacao(i, p.uid[j], afeto, afeto * 0.6, respeito - 0.2);
  }
}

/** Um ponto onde se pode estar, em volta do acampamento. */
function lugarNaVolta(s: Simulacao, g: number, raio: number): [number, number] {
  const { x, z } = s.grupos[g];
  for (let t = 0; t < 12; t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = s.rng.entre(2, raio);
    const px = x + Math.sin(a) * d * leste(z);
    const pz = z + Math.cos(a) * d;
    if (s.nav.passavel(px, pz) && s.construcoes.maisProxima(TipoConstrucao.Fogueira, px, pz, 1.6) < 0)
      return [px, pz];
  }
  return [x, z];
}

/** O povo g volta a viver por inteiro. Falso se não há lugar para tanta gente. */
export function trazerPovo(s: Simulacao, g: number): boolean {
  const p = s.pessoas;
  const m = s.multidao;
  const r = m.resumos.get(g);
  if (!r) return true;
  if (p.vivos + Math.min(A_VISTA_NA_CIDADE, s.tamanho(g)) > p.cap - 20) return false;
  s.viverResumo(g);
  // Vivendo este último pedaço, o povo pode ter acabado ou se juntado a outro.
  if (m.resumos.get(g) !== r) return true;
  acertarCidade(s, g, r, A_VISTA_NA_CIDADE);
  if (r.obras) {
    porObras(s, g, r);
    porCidadeEmDia(s, g, r.fazer.length);
  }
  const { x, z } = s.grupos[g];
  s.situar(x, z);
  const noite = s.ehNoite;
  s.situarEmCasa();
  const novos: number[] = [];
  const semNome: number[] = [];
  // Primeiro os mais velhos: quem nasce depois puxa aos pais.
  for (const q of [...r.gente].sort((a, b) => m.nasc[a] - m.nasc[b] || m.uid[a] - m.uid[b])) {
    const crianca = s.tempo - m.nasc[q] < 8 * ANO;
    const i = porNoMundo(s, r, q, ...lugarNaVolta(s, g, noite ? 14 : crianca ? 16 : 45));
    if (i < 0) continue;
    if (!m.fichas[q]) semNome.push(i);
    p.rumo[i] = s.rng.entre(-Math.PI, Math.PI);
    p.proximaDecisao[i] = s.tick + (i % 15);
    comoEsta(s, r, i);
    novos.push(i);
    m.fechar(q);
  }
  for (const i of semNome) conhecer(s, i, novos);
  m.resumos.delete(g);
  recontarMembros(s);
  const autores = novos.filter((i) => p.idade[i] >= 14 && p.idade[i] < 60);
  erguerOFeito(s, g, r, autores);
  const pilha = novos.length ? s.pilhaDoGrupo(g, true) : -1;
  if (pilha >= 0)
    s.construcoes.valor[pilha] = Math.max(s.construcoes.valor[pilha], novos.length * r.fartura * 9);
  s.gradeVelha = true;
  s.versaoAparencia++;
  return true;
}

/** As construções do povo voltam para o mundo, gastas do tempo que passou. */
export function porObras(s: Simulacao, g: number, r: Resumo): void {
  if (!r.obras) return;
  const c = s.construcoes;
  const anos = (s.tempo - r.desde) / ANO;
  for (const o of r.obras) {
    const k = c.criar(o.tipo, o.x, o.z, g, o.valor, o.rot, o.uid);
    if (k < 0) continue;
    c.aux[k] = o.tipo === TipoConstrucao.Roca ? s.tempo : o.aux;
    c.acabamento[k] = o.acabamento;
    // O povo consertou o que ia caindo.
    c.dano[k] = o.plano && anos > 0.5 ? s.rng.real() ** 1.5 * 0.8 : o.dano;
    if (o.plano) c.definirPlano(k, o.plano);
    if (o.itens) c.itens.set(k, o.itens);
    if (o.tipo === TipoConstrucao.Fogueira) c.valor[k] = 1200;
  }
  r.obras = null;
  c.versao++;
}

/**
 * Traz só a pessoa do registro q por um instante, para algo que precisa dela inteira, e a guarda de
 * volta. É assim que alguém da multidão que faz algo grande ganha nome na hora.
 */
export function comPessoa<R>(s: Simulacao, q: number, f: (i: number) => R): R | undefined {
  const p = s.pessoas;
  const m = s.multidao;
  const g = m.grupo[q];
  const r = m.resumos.get(g)!;
  const i = porNoMundo(s, r, q, s.grupos[g].x, s.grupos[g].z);
  if (i < 0) return undefined;
  const v = f(i);
  m.guardarSaber(q, p, i);
  guardarCostumes(s, i, q);
  m.fichas[q] = fazerFicha(p, i);
  p.sair(i);
  return v;
}

// ---------------------------------------------------------------------------
// Quem vive por inteiro
// ---------------------------------------------------------------------------

/** Povos que não podem ser guardados agora: o jogador mexe com eles, ou há luta. */
function presos(s: Simulacao): Set<number> {
  const p = s.pessoas;
  const l = new Set<number>(s.marchas.keys());
  const por = (uid: number) => {
    const i = p.indiceDoUid(uid);
    if (i >= 0) l.add(p.bando[i]);
  };
  for (const u of s.ordens.keys()) por(u);
  if (s.encarnado) por(s.encarnado.uid);
  for (const a of s.ataques) {
    l.add(a.de);
    l.add(a.contra);
    for (const g of a.ajuda) l.add(g);
  }
  for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.doente[i] > 0) l.add(p.bando[i]);
  // Povos que encontraram alguém que vive por inteiro (uma guerra, uma união) seguem assim um tempo.
  for (const [g, ate] of s.acordados)
    if (ate > s.tempo) l.add(g);
    else s.acordados.delete(g);
  return l;
}

/**
 * Decide quem vive por inteiro: quem a câmera vê, os povos mais perto dela e os que o jogador
 * acompanha.
 */
export function arrumarMultidao(s: Simulacao): void {
  s.faltaTrazer = false;
  const { olhar, multidao: m, pessoas: p } = s;
  if (!olhar || !s.globo) return;
  if (!m.resumos.size && p.vivos <= CHEIA * 1.15) return;
  const seguros = presos(s);
  const lista = s.grupos
    .filter((g) => g.ativo)
    .map((g) => {
      const cheio = !m.resumos.has(g.id);
      const longe = dist(g.x, g.z, olhar.x, olhar.z);
      // Quem já está de um jeito tende a ficar assim, para ninguém ir e voltar à toa.
      const n = cheio ? s.membros[g.id].length : Math.min(A_VISTA_NA_CIDADE, s.tamanho(g.id));
      return { g: g.id, n, cheio, longe, ordem: cheio ? longe * 0.85 - 60 : longe };
    })
    .sort((a, b) => a.ordem - b.ordem || a.g - b.g);
  const marcados = new Set<number>();
  for (const u of s.marcados) {
    const i = p.indiceDoUid(u);
    const q = i < 0 ? m.registro(u) : -1;
    if (i >= 0) marcados.add(p.bando[i]);
    else if (q >= 0) marcados.add(m.grupo[q]);
  }
  const vistos = new Set<number>();
  if (olhar.raio)
    for (let i = 0; i < p.usados; i++)
      if (p.vivo[i] && dist(p.x[i], p.z[i], olhar.x, olhar.z) < olhar.raio) vistos.add(p.bando[i]);
  // Pulando anos, ninguém está vendo: só os marcados e quem o jogador vive seguem passo a passo.
  const cheia = olhar.pulo ? 0 : CHEIA;
  let gente = 0;
  let deMarcados = 0;
  let mudam = 0;
  let visto = 0;
  for (const l of lista) {
    const vista = !olhar.pulo && l.longe < olhar.raio + 120;
    let cabe = gente + l.n <= cheia || (vista && gente + l.n <= MAIS_PERTO);
    if (!cabe && marcados.has(l.g) && deMarcados + l.n <= MARCADOS) {
      cabe = true;
      deMarcados += l.n;
    }
    if (cabe || seguros.has(l.g)) {
      gente += l.n;
      if (l.cheio || !l.n) continue;
      // À vista, todos de uma vez; fora dela, aos poucos.
      if (vista && visto >= A_VISTA) s.faltaTrazer = true;
      else if (vista ? ++visto : mudam++ < POR_VEZ) {
        if (p.vivos + l.n > p.cap - FOLGA) continue;
        trazerPovo(s, l.g);
      }
    } else if (l.cheio && l.n && mudam < POR_VEZ * (olhar.raio ? 1 : 4) && !vistos.has(l.g)) {
      mudam++;
      guardarPovo(s, l.g);
    }
  }
  if (visto) s.animais.povoar();
  // As construções saem e voltam mais longe que as pessoas: elas se veem de mais longe.
  const longe = (g: number) => dist(s.grupos[g].x, s.grupos[g].z, olhar.x, olhar.z);
  const saem = new Map<number, Resumo>();
  let k = 0;
  for (const [g, r] of m.resumos) {
    if (!r.obras) {
      if (longe(g) > GUARDA_OBRAS) saem.set(g, r);
    } else if (longe(g) < TRAZ_OBRAS) {
      if (k++ >= OBRAS_POR_VEZ) {
        s.faltaTrazer = true;
        break;
      }
      porObras(s, g, r);
      porCidadeEmDia(s, g, r.fazer.length);
      erguerOFeito(s, g, r, []);
    }
  }
  if (saem.size) tirarObras(s, saem);
}
