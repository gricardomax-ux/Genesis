/**
 * Povos que crescem até virar cidade. Quem o jogo acompanha um por um é uma parte da gente; o resto é
 * contado em `grupo.fora` e vive como essa parte vive: nasce, morre, sabe e trabalha na mesma medida.
 * Assim uma cidade de cem mil pesa o mesmo que uma aldeia, e a conta não muda por ninguém estar olhando.
 */
import { type Lugar, lugarDe, LUGARES } from '../shared/lugares';
import { K, N_CONHECIMENTOS } from './cultura/conhecimentos';
import { type Efeitos, efeitosDoSaber, type Invencao } from './cultura/invencoes';
import { RAIO_CONSTRUCAO, TipoConstrucao } from './mundo/construcoes';
import type { Multidao, Resumo } from './multidao/multidao';
import { deposito, entregar, falta, obrasDoGrupo, receitaDe, trabalhar } from './obras';
import type { Simulacao } from './simulacao';
import type { Grupo } from './social/grupos';

/** Quantos de uma cidade vivem um por um quando a câmera a vê. */
export const A_VISTA_NA_CIDADE = 320;
/** Quantos registros um povo distante tem, no mundo todo e em cada um. */
const REGISTROS = 7000;
const POR_POVO: [number, number] = [30, 140];

/** Até onde vai a cidade, a partir do meio dela (m). */
export const raioDaCidade = (gente: number): number =>
  Math.min(140, 54 + Math.sqrt(Math.max(0, gente - 40)) * 2.6);

/** Quantas casas de um andar cabem antes de a cidade crescer de outro jeito. */
export const casasDoPovo = (temSobrado: boolean): number => (temSobrado ? 26 : 40);

/** Quantas pessoas cada uma das acompanhadas representa. */
export function peso(s: Simulacao, g: number): number {
  const { fora } = s.grupos[g];
  if (!fora) return 1;
  const n = (s.membros[g]?.length ?? 0) + s.multidao.tamanho(g);
  return n ? (n + fora) / n : 1;
}

/** Mortes que atingem a cidade toda por igual; um raio ou uma briga pegam só quem estava lá. */
const DE_TODOS = /velhice|doença|fome|parto|exaustão|frio|sede/;

/** Alguém acompanhado nasceu ou morreu (chamar antes): no resto da cidade aconteceu o mesmo tanto. */
export function noResto(s: Simulacao, g: number, nasceu: boolean, causa = ''): void {
  const grupo = s.grupos[g];
  if (!grupo?.fora || (!nasceu && !DE_TODOS.test(causa))) return;
  const v = peso(s, g) - 1;
  const n = Math.floor(v) + (s.rng.chance(v % 1) ? 1 : 0);
  if (nasceu) {
    grupo.fora += n;
    s.nascimentos += n;
    s.stats.contarNascimento(n);
  } else {
    const m = Math.min(n, grupo.fora);
    grupo.fora -= m;
    s.mortes += m;
    s.stats.contarMorte(causa, m);
  }
}

// ---------------------------------------------------------------------------
// Quem é acompanhado e quem é contado
// ---------------------------------------------------------------------------

export function registrosPorPovo(m: Multidao): number {
  return Math.max(POR_POVO[0], Math.min(POR_POVO[1], Math.floor(REGISTROS / Math.max(1, m.resumos.size))));
}

/** Deixa o povo distante com perto de `quer` pessoas acompanhadas; as outras viram número, ou voltam dele. */
export function acertarCidade(s: Simulacao, g: number, r: Resumo, quer = registrosPorPovo(s.multidao)): void {
  const m = s.multidao;
  const grupo = s.grupos[g];
  if (r.gente.length > quer * 1.12) recolher(s, grupo, r, quer);
  else if (grupo.fora && r.gente.length < quer * 0.92) {
    const modelos = [...r.gente];
    if (!modelos.length) return;
    for (let n = Math.min(grupo.fora, quer - r.gente.length); n > 0; n--) {
      const de = modelos[s.rng.inteiro(0, modelos.length - 1)];
      const nasc = Math.min(s.tempo, m.nasc[de] + s.rng.entre(-36000, 36000));
      const q = m.criar(s.pessoas.proximoUid++, g, s.rng.chance(0.5) ? 1 : 0, nasc);
      m.copiarSaber(q, de);
      m.segue[q] = m.segue[de];
      m.recusa[q] = m.recusa[de];
      m.oficio[q] = m.oficio[de];
      m.contas[q] = m.contas[de];
      grupo.fora--;
    }
  }
}

function recolher(s: Simulacao, grupo: Grupo, r: Resumo, quer: number): void {
  const m = s.multidao;
  const importa = (q: number) =>
    m.uid[q] === grupo.lider || s.marcados.has(m.uid[q]) || m.parto[q] > 0 || s.ordens.has(m.uid[q]);
  // Quem ninguém conhece vai primeiro; de quem já tem nome, só se ainda sobrar muita gente.
  const sair = (l: number[], ate: number) => {
    for (let k = l.length - 1; k > 0; k--) {
      const j = s.rng.inteiro(0, k);
      [l[k], l[j]] = [l[j], l[k]];
    }
    for (const q of l) {
      if (r.gente.length <= ate) return;
      if (!m.uid[q]) continue;
      const par = m.registro(m.par[q]);
      for (const x of [q, par]) {
        if (x < 0 || m.grupo[x] !== grupo.id || importa(x) || (x === par && m.fichas[x])) continue;
        const f = m.fichas[x];
        if (f) s.lembrarNome(m.uid[x], f.nome);
        s.enviuvar(m.par[x], m.uid[x]);
        m.fechar(x);
        grupo.fora++;
      }
    }
  };
  sair(
    r.gente.filter((q) => !m.fichas[q] && !importa(q)),
    quer,
  );
  if (r.gente.length > quer * 1.35)
    sair(
      r.gente.filter((q) => !importa(q)),
      Math.round(quer * 1.2),
    );
}

// ---------------------------------------------------------------------------
// O que o saber muda na vida
// ---------------------------------------------------------------------------

export function contarAvanco(grupo: Grupo, sabe: ArrayLike<number>, n: number): void {
  grupo.avanco = efeitosDoSaber((k) => sabe[k] / Math.max(1, n));
}

const NADA: Required<Efeitos> = efeitosDoSaber(() => 0);
export const avancoDe = (s: Simulacao, g: number): Required<Efeitos> => s.grupos[g]?.avanco ?? NADA;

/** O risco de morrer de velho num ano: com remédio, a velhice chega bem mais tarde. */
export function riscoDeVelhice(idade: number, saude: number): number {
  const i = idade - saude * 30;
  return i > 40 ? 0.02 * Math.exp((i - 40) / 6) : 0;
}

/** O povo está em condições de ter esta ideia (gente que baste, e os lugares que ela pede)? */
export const noMomento = (v: Invencao, gente: number, tem: (t: TipoConstrucao) => number): boolean =>
  gente >= (v.gente ?? 0) && (v.lugares ?? []).every((t) => tem(t) > 0);

/** Onde fica, em `semFonte`, que este tipo não achou lugar na cidade: ela cuida das outras obras antes. */
export const chaveSemVaga = (g: number, tipo: number): number => -1e7 - (g * 128 + tipo);

/** O lugar de trabalho ou a construção da cidade que mais falta, ou -1. */
export function faltaLugar(
  sabe: (k: K) => boolean,
  gente: number,
  tem: (t: TipoConstrucao) => number,
  /** Quantos deste cabem no que o povo já preparou: estrada até lá, vaga no cais... */
  cabem: (l: Lugar) => number,
  urbana = false,
  passou: (t: TipoConstrucao) => boolean = () => false,
): TipoConstrucao | -1 {
  let falta: TipoConstrucao | -1 = -1;
  for (const l of LUGARES) {
    if (!sabe(l.k) || (l.ate !== undefined && sabe(l.ate)) || passou(l.tipo)) continue;
    if ((l.pedeRuas && !urbana) || (falta >= 0 && !l.fora)) continue;
    const quer = l.quantos(gente, urbana);
    if (!quer || tem(l.tipo) >= quer) continue;
    if ((l.fora || l.naAgua) && tem(l.tipo) >= cabem(l)) continue;
    // Quem já abriu a estrada até lá não a deixa acabar no nada.
    if (l.fora) return l.tipo;
    falta = l.tipo;
  }
  return falta;
}

// ---------------------------------------------------------------------------
// O resto da cidade também trabalha
// ---------------------------------------------------------------------------

const ate = (s: Simulacao, d: number, m: number, n: number, teto: number) =>
  s.construcoes.mexer(d, m, Math.max(0, Math.min(n, teto - s.construcoes.quantos(d, m))));

/** Uma vez por dia, no que está à vista: quem é só contado leva material e adianta as obras. */
export function trabalhoDaCidade(s: Simulacao): void {
  for (const g of s.gruposCheios) {
    if (!g.fora) continue;
    const forca = Math.min(1, g.fora / 400);
    for (const k of obrasDoGrupo(s, g.id).slice(0, 6)) {
      const receita = receitaDe(s, k);
      receita.forEach((e, n) => {
        const f = falta(s, k, n);
        if (f > 0) entregar(s, k, e.opcoes[0][0], Math.ceil(f * forca * 0.5));
      });
      trabalhar(s, k, 60 + 260 * forca);
    }
    const d = deposito(s, g.id);
    if (d < 0) continue;
    for (const l of LUGARES) {
      if (!l.trabalho || !s.lugaresDoGrupo[g.id]?.some((k) => s.construcoes.tipo[k] === l.tipo)) continue;
      for (const [m, n] of l.trabalho.gasta) ate(s, d, m, Math.ceil(n * 2 * forca), 14);
      const { sai } = l.trabalho;
      if (sai.que === 'material') ate(s, d, sai.m, sai.n * forca, sai.teto);
    }
    s.construcoes.mudouNaTela();
  }
}

/** Uma vez por dia: o que cada povo à vista sabe fazer passa a valer na vida dele. */
export function avancosDiarios(s: Simulacao): void {
  const n = new Uint16Array(N_CONHECIMENTOS);
  for (const g of s.gruposCheios) {
    const membros = s.membros[g.id];
    n.set(s.saberDoGrupo(g.id));
    contarAvanco(g, n, membros.length);
  }
}

/** Raio que uma construção ocupa, para quem escolhe lugar na cidade. */
export const raioDoLugar = (t: TipoConstrucao): number => lugarDe(t)?.raio ?? RAIO_CONSTRUCAO[t];
