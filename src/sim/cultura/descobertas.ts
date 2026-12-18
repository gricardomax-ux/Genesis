import type { Simulacao } from '../simulacao';
import { Acao, Fase } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import { CONHECIMENTOS, type Era, K, N_CONHECIMENTOS } from './conhecimentos';
import { TipoConstrucao } from '../mundo/construcoes';

/**
 * Descobertas: por acaso (curiosidade, inteligência, criatividade e a situação da pessoa),
 * observando alguém que já sabe, ou ensinando (ação Ensinar). Deus plantando ideias vem no marco 5.
 */

/** Chance-base por pessoa por dia, antes dos multiplicadores. */
const CHANCE_BASE = 0.0009;

/** Os requisitos de um conhecimento já são conhecidos pela pessoa? */
export function podeAprender(s: Simulacao, i: number, k: number): boolean {
  const p = s.pessoas;
  if (!CONHECIMENTOS[k]) return false;
  for (const r of CONHECIMENTOS[k].requer) if (!p.sabe(i, r)) return false;
  return true;
}

/** O quanto a situação da pessoa favorece descobrir cada coisa (1 = neutro, 0 = impossível agora). */
function contexto(s: Simulacao, i: number, k: number): number {
  const p = s.pessoas;
  const inverno = s.estacao === 'Inverno';
  switch (k) {
    case K.Fogo:
      return inverno ? 2 : 1;
    case K.Ferramenta:
      return 1.2;
    case K.Lanca:
    case K.Armadilha:
      return p.ferramenta[i] > 0 ? 1.5 : 0.6;
    case K.Pesca:
      return s.campoAgua.distanciaEm(p.x[i], p.z[i]) < 80 ? 2 : 0.3;
    case K.Cesto:
      return s.estacao === 'Outono' ? 2 : 0.8;
    case K.Abrigo:
    case K.Cabana:
      return p.calor[i] < 50 ? 2 : 0.8;
    case K.Roupa:
      return inverno || p.calor[i] < 40 ? 3 : 0.4;
    case K.Pintura: {
      let perto = false;
      for (let c = 0; c < s.cavernas.length; c += 3)
        if (Math.abs(s.cavernas[c] - p.x[i]) < 250 && Math.abs(s.cavernas[c + 1] - p.z[i]) < 250)
          perto = true;
      return perto ? 1.5 : 0.2;
    }
    case K.Enterro:
      return p.tristeza[i] > 0.3 ? 4 : 0.3;
    case K.Ritual:
      return 0.5 + p.traco(i, T.Fe) * 2;
    case K.Musica:
      return 0.5 + p.felicidade[i] + (p.companhia[i] > 70 ? 0.5 : 0);
    case K.Arco:
      return p.ferramenta[i] === 2 ? 1.5 : 0.5;
    case K.Agricultura: {
      // Quem já guarda comida e vê sementes brotarem perto do acampamento tem a ideia.
      const pilha = s.pilhaDoGrupo(p.bando[i], false);
      return pilha >= 0 && s.construcoes.valor[pilha] > 30 ? 2 : 0.7;
    }
    case K.Domesticacao:
      return s.construcoes.contar(TipoConstrucao.Pilha, p.x[i], p.z[i], 60) > 0 ? 1.3 : 0.8;
    case K.Ceramica:
      return s.fogoAcesoPerto(p.x[i], p.z[i], 30) >= 0 && s.campoAgua.distanciaEm(p.x[i], p.z[i]) < 100
        ? 2
        : 0.6;
  }
  return 1;
}

/** Uma vez por dia: cada pessoa pode ter uma ideia nova por conta própria. */
export function tentarDescobertas(s: Simulacao): void {
  const p = s.pessoas;
  const rng = s.rng;
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i] || p.idade[i] < 12) continue;
    const mente =
      (0.2 + p.traco(i, T.Inteligencia)) *
      (0.2 + p.traco(i, T.Curiosidade)) *
      (0.5 + p.traco(i, T.Criatividade));
    for (let k = 0; k < N_CONHECIMENTOS; k++) {
      if (p.sabe(i, k) || !podeAprender(s, i, k)) continue;
      const facilidade = 1 - CONHECIMENTOS[k].dificuldade;
      const chance = CHANCE_BASE * facilidade * facilidade * mente * contexto(s, i, k);
      if (rng.chance(chance)) s.aprenderConhecimento(i, k, 'teve uma ideia sozinho', true);
    }
  }
}

/** Conhecimento que fica visível quando alguém faz a ação (para quem observa), ou -1. */
export function conhecimentoVisivel(s: Simulacao, j: number): number {
  const p = s.pessoas;
  if (p.fase[j] !== Fase.Fazendo) return -1;
  switch (p.acao[j]) {
    case Acao.FazerFogo:
      return K.Fogo;
    case Acao.FazerFerramenta:
      return p.sabe(j, K.Lanca) ? K.Lanca : K.Ferramenta;
    case Acao.Pescar:
      return p.sabe(j, K.Pesca) ? K.Pesca : -1;
    case Acao.Construir:
      return p.alvoRecurso[j] === TipoConstrucao.Cabana ? K.Cabana : K.Abrigo;
    case Acao.Ritual:
      return p.sabe(j, K.Ritual) ? K.Ritual : p.sabe(j, K.Musica) ? K.Musica : -1;
    case Acao.PintarCaverna:
      return K.Pintura;
    case Acao.Enterrar:
      return K.Enterro;
    case Acao.Cacar:
      return p.sabe(j, K.Arco)
        ? K.Arco
        : p.ferramenta[j] === 2
          ? K.Lanca
          : p.sabe(j, K.Armadilha)
            ? K.Armadilha
            : -1;
    case Acao.Coletar:
      return p.sabe(j, K.Cesto) ? K.Cesto : -1;
    case Acao.Plantar:
      return K.Agricultura;
    case Acao.Domesticar:
      return K.Domesticacao;
    case Acao.GuardarComida:
      return p.sabe(j, K.Ceramica) ? K.Ceramica : -1;
    case Acao.Aquecer:
      return p.sabe(j, K.Roupa) ? K.Roupa : -1;
  }
  return -1;
}

/**
 * Na hora de decidir, a pessoa olha o que os vizinhos estão fazendo e pode aprender só de ver
 * (imitação). Quem é aberto a novidades e inteligente aprende mais rápido.
 */
export function observarVizinhos(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.contexto;
  if (p.idade[i] < 4) return;
  const talento =
    (0.3 + p.traco(i, T.Inteligencia)) * (0.3 + p.traco(i, T.Abertura)) - p.traco(i, T.Tradicao) * 0.2;
  if (talento <= 0) return;
  for (let n = 0; n < c.n; n++) {
    const j = c.viz[n];
    if (j === i) continue;
    const k = conhecimentoVisivel(s, j);
    if (k < 0 || p.sabe(i, k) || !podeAprender(s, i, k)) continue;
    const dificil = 0.5 + CONHECIMENTOS[k].dificuldade;
    if (s.rng.chance((0.012 * talento) / dificil)) {
      s.aprenderConhecimento(i, k, `aprendeu observando ${p.nomes[j]}`);
      return;
    }
  }
}

/** Era da sociedade: a mais avançada que alguém vivo já alcançou. */
export function eraAtual(s: Simulacao): Era {
  const p = s.pessoas;
  let bits = 0;
  for (let i = 0; i < p.usados; i++) if (p.vivo[i]) bits |= p.conheceBits[i];
  let era: Era = 'Paleolítico';
  for (let k = 0; k < N_CONHECIMENTOS; k++) {
    if (!(bits & (1 << k))) continue;
    const e = CONHECIMENTOS[k].era;
    if (e === 'Neolítico') return 'Neolítico';
    if (e === 'Mesolítico') era = 'Mesolítico';
  }
  return era;
}
