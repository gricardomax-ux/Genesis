import { dist, rumoAte } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import { K, N_CONHECIMENTOS, passaFacil } from '../../cultura/conhecimentos';
import { podeAprender } from '../../cultura/descobertas';
import { TipoConstrucao } from '../../mundo/construcoes';
import { SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../../../shared/calendario';
import { ajustarRelacaoGrupos, nomeCom, relacaoGrupos, saoAliados } from '../../social/grupos';
import {
  type Bem,
  CARGA_MINERIO,
  chaveGrupos,
  estoqueDoGrupo,
  MINERIO,
  NOMES_BENS,
} from '../../social/aldeias';
import { deposito, guardarNoMonte } from '../../obras';
import {
  acabarGuerra,
  type Ataque,
  ataqueDe,
  declararGuerra,
  guerraEntre,
  guerrasDe,
  VOLTANDO,
} from '../../social/guerras';
import { type DefAcao, IMPOSSIVEL } from './tipos';
import { Co } from '../../../shared/costumes';
import { adotar, mostrar, ousa, passarCostume, praticar, quantoSeguem, segue } from '../../cultura/costumes';
import { combinarFeira } from './costumes';
import { forcaLuta, fugir } from './conflito';
import {
  alvoValido,
  distancia,
  fazerAqui,
  irAPessoa,
  irParaAcampamento,
  irParaOutroGrupo,
  terminar,
} from '../util';

function souLider(s: Simulacao, i: number): boolean {
  const g = s.grupos[s.pessoas.bando[i]];
  return !!g && g.lider === s.pessoas.uid[i];
}

/** Volta para casa (sem escolher outra coisa pelo caminho). */
function voltar(s: Simulacao, i: number): void {
  s.pessoas.alvoRecurso[i] = VOLTANDO;
  s.pessoas.alvoPessoa[i] = -1;
  if (!irParaAcampamento(s, i, 8)) terminar(s, i);
}

// ---------------------------------------------------------------------------
// Trocas
// ---------------------------------------------------------------------------

/** Mãos cheias para uma troca. */
const CARGA = 60;

/** Pedra de metal sai mesmo do monte de quem a leva. Falso se já não há. */
function tirarMinerio(s: Simulacao, g: number, bem: Bem): boolean {
  const m = MINERIO[bem];
  if (!m) return true;
  const d = deposito(s, g);
  if (s.construcoes.quantos(d, m) < CARGA_MINERIO) return false;
  s.construcoes.mexer(d, m, -CARGA_MINERIO);
  return true;
}

/** O que chega a um povo muda a vida dele de verdade. */
function receberBem(s: Simulacao, g: number, bem: Bem, viajante: number, quanto = CARGA): void {
  const p = s.pessoas;
  const grupo = s.grupos[g];
  if (bem === 'comida') {
    const pilha = s.pilhaDoGrupo(g, true);
    if (pilha >= 0) s.construcoes.valor[pilha] += quanto;
  } else if (MINERIO[bem]) guardarNoMonte(s, g, MINERIO[bem], CARGA_MINERIO);
  else if (bem === 'pedra') {
    let n = 3;
    for (const j of s.membros[g]) {
      if (n <= 0) break;
      const meta = p.sabe(j, K.Lanca) ? 2 : 1;
      if (p.idade[j] < 12 || p.ferramenta[j] >= meta || !p.sabe(j, K.Ferramenta)) continue;
      p.ferramenta[j] = meta;
      n--;
    }
  } else if (bem === 'potes') grupo.potesAte = s.tempo + SEGUNDOS_POR_ANO;
  else if (bem === 'peles') {
    for (const j of s.membros[g].slice(0, 6)) p.calor[j] = Math.min(100, p.calor[j] + 25);
  } else if (p.bando[viajante] === g) p.status[viajante] = Math.min(100, p.status[viajante] + 8);
}

/** Quem viaja vê coisas novas e conta as suas: o saber passa de um povo ao outro. */
function trocarSaber(s: Simulacao, i: number, g: number): void {
  const p = s.pessoas;
  const perto = s.membros[g].filter((j) => p.idade[j] >= 12 && distancia(s, i, j) < 40);
  if (!perto.length) return;
  const j = perto[s.rng.inteiro(0, perto.length - 1)];
  p.ajustarRelacao(i, p.uid[j], 0.1, 0.1);
  p.ajustarRelacao(j, p.uid[i], 0.1, 0.1);
  mostrar(s, j, Co.Troca, p.nomes[i], 0.12);
  if (s.rng.chance(0.15)) passarCostume(s, i, j);
  if (s.rng.chance(0.15)) passarCostume(s, j, i);
  for (const [aluno, mestre] of [
    [i, j],
    [j, i],
  ]) {
    if (!s.rng.chance(0.3 + p.traco(aluno, T.Abertura) * 0.3)) continue;
    const novos: number[] = [];
    for (let k = 0; k < N_CONHECIMENTOS; k++)
      if (p.sabe(mestre, k) && !p.sabe(aluno, k) && podeAprender(s, aluno, k))
        if (passaFacil(k) === 1 || s.rng.chance(passaFacil(k))) novos.push(k);
    if (novos.length)
      s.aprenderConhecimento(
        aluno,
        novos[s.rng.inteiro(0, novos.length - 1)],
        `aprendeu com ${p.nomes[mestre]}, ${nomeCom(s.grupos[p.bando[mestre]], 'do')}`,
      );
  }
}

export const trocar: DefAcao = {
  nome: ['Levando coisas para trocar', 'Trocando'],
  idadeMin: 15,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || s.hora > 15 || p.gravidez[i] > 0) return IMPOSSIVEL;
    const g = p.bando[i];
    const negocio = s.negocios[g];
    if (!negocio || !s.grupos[negocio.com]?.ativo) return IMPOSSIVEL;
    if (p.comida[i] < 45 || p.agua[i] < 45 || p.energia[i] < 40) return IMPOSSIVEL;
    // Quem nunca trocou só tenta se for do jeito dela, e raramente.
    if (!segue(s, i, Co.Troca) && !ousa(s, i, Co.Troca)) return IMPOSSIVEL;
    // Um por vez: quem já está a caminho resolve.
    const feitas = s.trocas.get(chaveGrupos(g, negocio.com));
    if (feitas && s.tempo - feitas.ultima < (segue(s, i, Co.Mercador) ? 1 : 2.5) * SEGUNDOS_POR_DIA)
      return IMPOSSIVEL;
    return (
      0.02 +
      (ousa(s, i, Co.Troca) || ousa(s, i, Co.Feira) || ousa(s, i, Co.Mercador) ? 0.8 : 0) +
      (segue(s, i, Co.Mercador) ? 0.5 : 0) +
      p.traco(i, T.Extroversao) * 0.2 +
      p.traco(i, T.Abertura) * 0.15 +
      p.traco(i, T.Ganancia) * 0.1 +
      relacaoGrupos(s, g, negocio.com) * 0.25 +
      (s.grupos[g].aldeia ? 0.08 : 0) -
      Math.max(0, p.crenca(i, C.EstranhosPerigosos)) * 0.3 -
      p.traco(i, T.Preguica) * 0.2
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = p.bando[i];
    const negocio = s.negocios[g];
    const grupo = s.grupos[g];
    if (!negocio || dist(p.x[i], p.z[i], grupo.x, grupo.z) > 80) return false;
    if (!irParaOutroGrupo(s, i, negocio.com, 7)) return false;
    // A comida sai mesmo do celeiro.
    if (negocio.leva === 'comida') {
      const pilha = s.pilhaDoGrupo(g, false);
      if (pilha < 0 || s.construcoes.valor[pilha] < CARGA) return false;
      s.construcoes.valor[pilha] -= CARGA;
      p.carregando[i] += CARGA;
    }
    if (!tirarMinerio(s, g, negocio.leva)) return false;
    const chave = chaveGrupos(g, negocio.com);
    s.trocas.set(chave, { n: s.trocas.get(chave)?.n ?? 0, ultima: s.tempo });
    s.viagens.set(p.uid[i], negocio);
    return true;
  },
  chegar: (s, i) => {
    if (s.pessoas.alvoRecurso[i] === VOLTANDO) return terminar(s, i);
    fazerAqui(s, i, 15);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const negocio = s.viagens.get(p.uid[i]);
    s.viagens.delete(p.uid[i]);
    const g = p.bando[i];
    const outro = negocio ? s.grupos[negocio.com] : undefined;
    if (!negocio || !outro?.ativo || outro.id === g || p.alvoRecurso[i] !== outro.id) return terminar(s, i);
    const quanto = negocio.leva === 'comida' ? Math.min(CARGA, p.carregando[i]) : CARGA;
    if (negocio.leva === 'comida') p.carregando[i] -= quanto;
    receberBem(s, outro.id, negocio.leva, i, quanto);
    if (negocio.traz === 'comida') {
      const pilha = s.pilhaDoGrupo(outro.id, false);
      const v = pilha >= 0 ? Math.min(CARGA, s.construcoes.valor[pilha]) : 0;
      if (pilha >= 0) s.construcoes.valor[pilha] -= v;
      p.carregando[i] += v;
    } else if (tirarMinerio(s, outro.id, negocio.traz)) receberBem(s, g, negocio.traz, i);
    const chave = chaveGrupos(g, outro.id);
    const n = (s.trocas.get(chave)?.n ?? 0) + 1;
    s.trocas.set(chave, { n, ultima: s.tempo });
    ajustarRelacaoGrupos(s, g, outro.id, 0.03);
    if (!segue(s, i, Co.Troca))
      adotar(s, i, Co.Troca, `levou o que sobrava ${nomeCom(outro, 'ao')} e trouxe o que faltava`, true);
    praticar(s, g, Co.Troca);
    praticar(s, outro.id, Co.Troca);
    trocarSaber(s, i, outro.id);
    combinarFeira(s, i, outro.id);
    if (ousa(s, i, Co.Mercador) && n > 1)
      adotar(
        s,
        i,
        Co.Mercador,
        'gostou da estrada e passou a viver de levar coisas de um povo a outro',
        true,
      );
    if (segue(s, i, Co.Mercador)) praticar(s, g, Co.Mercador);
    p.status[i] = Math.min(100, p.status[i] + 4);
    p.curiosidade[i] = Math.min(100, p.curiosidade[i] + 40);
    const [leva, traz] = [NOMES_BENS[negocio.leva], NOMES_BENS[negocio.traz]];
    if (n === 1)
      s.evento(
        'troca',
        `${p.nomes[i]} levou ${leva} ${nomeCom(outro, 'ao')} e voltou com ${traz}. Os dois povos começaram a trocar.`,
        [p.uid[i]],
      );
    else s.eventoPessoal(i, 'troca', `${p.nomes[i]} trocou ${leva} por ${traz} com ${nomeCom(outro, 'o')}.`);
    p.registrar(i, `${s.dataCurta()}: trocou ${leva} por ${traz} com ${nomeCom(outro, 'o')}.`);
    voltar(s, i);
  },
  pensar: (s, i, indo) => {
    if (s.pessoas.alvoRecurso[i] === VOLTANDO) return 'Boa troca. Agora, para casa.';
    const negocio = s.viagens.get(s.pessoas.uid[i]);
    if (!negocio) return 'Vou ver o que os vizinhos têm.';
    const [leva, traz] = [NOMES_BENS[negocio.leva], NOMES_BENS[negocio.traz]];
    return indo
      ? `Eles não têm ${leva}. Quem sabe me dão ${traz} em troca.`
      : `Eu te dou ${leva}. E você, o que me dá?`;
  },
};

// ---------------------------------------------------------------------------
// Guerra
// ---------------------------------------------------------------------------

/** Gente em idade e condição de lutar. */
function podeLutar(s: Simulacao, j: number): boolean {
  const p = s.pessoas;
  return p.idade[j] >= 15 && p.idade[j] < 52 && p.saude[j] > 50 && p.gravidez[j] <= 0;
}

function forcaDoGrupo(s: Simulacao, g: number): number {
  let f = 0;
  for (const j of s.membros[g]) if (podeLutar(s, j)) f += forcaLuta(s, j);
  return f;
}

/** Contra quem o líder i levaria seu povo, com que vontade e por quê. */
function alvoDeGuerra(s: Simulacao, i: number): { g: number; vontade: number; motivo: string } | null {
  const p = s.pessoas;
  const meu = s.grupos[p.bando[i]];
  const n = s.membros[meu.id].length;
  const minha = forcaDoGrupo(s, meu.id);
  const fome = Math.max(0, 1 - estoqueDoGrupo(s, meu.id) / (n * 8)) * (1 - p.comida[i] / 100);
  let melhor: { g: number; vontade: number; motivo: string } | null = null;
  for (const o of s.gruposCheios) {
    if (o === meu || Math.abs(o.z - meu.z) > 480 || saoAliados(s, meu.id, o.id) || s.membros[o.id].length < 8)
      continue;
    // Quem acabou de ser saqueado não tem mais o que levar.
    if (s.tempo - o.ataqueSofrido < 8 * SEGUNDOS_POR_DIA) continue;
    const d = dist(o.x, o.z, meu.x, meu.z);
    if (d > 480) continue;
    const rel = relacaoGrupos(s, meu.id, o.id);
    const jaEmGuerra = !!guerraEntre(s, meu.id, o.id);
    const odio = Math.max(0, -rel - 0.2);
    const comida = estoqueDoGrupo(s, o.id);
    const cobica =
      comida > 80 && rel < 0.15
        ? (fome * 0.6 + p.traco(i, T.Ganancia) * 0.25) * Math.min(1, comida / 300)
        : 0;
    if (!jaEmGuerra && odio < 0.08 && cobica < 0.2) continue;
    // Ninguém ataca quem parece bem mais forte.
    const razao = minha / (forcaDoGrupo(s, o.id) + 0.5);
    if (razao < 0.75) continue;
    const vontade =
      odio * 0.9 + cobica + (jaEmGuerra ? 0.2 : 0) + Math.min(0.15, (razao - 1) * 0.1) - d / 3000;
    if (melhor && melhor.vontade >= vontade) continue;
    const motivo = cobica > odio ? 'pela comida deles' : 'por rixas antigas';
    melhor = { g: o.id, vontade, motivo };
  }
  return melhor;
}

export const guerrear: DefAcao = {
  nome: ['Chamando os guerreiros', 'Chamando para a guerra'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || s.ehNoite || s.hora > 14 || !s.deVezEmQuando(i, 5)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (s.tempo - g.ultimoAtaque < 12 * SEGUNDOS_POR_DIA || s.membros[g.id].length < 8) return IMPOSSIVEL;
    const alvo = alvoDeGuerra(s, i);
    if (!alvo) return IMPOSSIVEL;
    return (
      alvo.vontade +
      p.traco(i, T.Agressividade) * 0.3 +
      p.traco(i, T.Crueldade) * 0.15 +
      p.raiva[i] * 0.2 +
      p.crenca(i, C.ViolenciaResolve) * 0.25 +
      p.crenca(i, C.ForteManda) * 0.1 -
      p.traco(i, T.Amabilidade) * 0.3 -
      p.traco(i, T.Empatia) * 0.25 -
      p.medo[i] * 0.3 -
      // O conselho quase sempre acha outro jeito.
      quantoSeguem(g, Co.Conselho) * 0.25 -
      0.12
    );
  },
  iniciar: (s, i) => {
    const alvo = alvoDeGuerra(s, i);
    if (!alvo) return false;
    s.pessoas.alvoRecurso[i] = alvo.g;
    if (!irParaAcampamento(s, i, 5)) return false;
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 14),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const contra = p.alvoRecurso[i];
    if (!s.grupos[contra]?.ativo || !souLider(s, i)) return terminar(s, i);
    partirParaAtaque(s, i, contra);
  },
  pensar: (s, i, indo) => {
    const o = s.grupos[s.pessoas.alvoRecurso[i]];
    if (!o) return 'Chega de aguentar calado.';
    return indo ? `${nomeCom(o, 'O')} vai pagar.` : `Peguem as lanças! Vamos ${nomeCom(o, 'ao')}!`;
  },
};

/** O líder chamou: quem tem coragem, raiva ou lealdade vai junto. */
function partirParaAtaque(s: Simulacao, i: number, contra: number): void {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const vao: number[] = [i];
  for (const j of s.membros[g.id]) {
    if (j === i || vao.length >= 14 || !podeLutar(s, j) || p.agua[j] < 35 || p.comida[j] < 30) continue;
    if (dist(p.x[j], p.z[j], g.x, g.z) > 160) continue;
    const r = p.relacao(j, p.uid[i]);
    const vontade =
      p.traco(j, T.Coragem) * 0.35 +
      p.traco(j, T.Agressividade) * 0.35 +
      p.traco(j, T.Lealdade) * 0.25 +
      p.traco(j, T.Conformismo) * 0.15 +
      p.raiva[j] * 0.3 +
      (r >= 0 ? p.relRespeito[r] * 0.3 : 0) +
      (p.sexo[j] === 1 ? 0.1 : -0.1) -
      p.traco(j, T.Empatia) * 0.2 -
      p.medo[j] * 0.3;
    if (s.rng.chance(Math.max(0, Math.min(0.95, vontade)))) vao.push(j);
  }
  g.ultimoAtaque = s.tempo;
  if (vao.length < 4) {
    p.status[i] = Math.max(0, p.status[i] - 6);
    s.pensamentosDeus.set(p.uid[i], { texto: 'Ninguém quis lutar comigo...', ate: s.tempo + 300 });
    return terminar(s, i);
  }
  let guerra = guerraEntre(s, g.id, contra);
  const alvo = s.grupos[contra];
  if (!guerra) {
    const motivo = relacaoGrupos(s, g.id, contra) < -0.3 ? 'por rixas antigas' : 'pela comida guardada lá';
    guerra = declararGuerra(s, g.id, contra, motivo);
    s.evento(
      'guerra',
      `${p.nomes[i]} levou ${nomeCom(g, 'o')} à guerra contra ${nomeCom(alvo, 'o')}, ${motivo}.`,
      [p.uid[i]],
    );
    // Os amigos de quem foi atacado tomam partido.
    for (const a of alvo.aliados) ajustarRelacaoGrupos(s, a, g.id, -0.25);
  }
  guerra.ultimo = s.tempo;
  const ataque: Ataque = {
    de: g.id,
    contra,
    inicio: s.tempo,
    chegou: 0,
    lutadores: vao.map((j) => p.uid[j]),
    mortesDe: 0,
    mortesContra: 0,
    saque: 0,
    queimadas: 0,
    ajuda: [],
  };
  s.ataques.push(ataque);
  s.balao(p.uid[i], `Vamos ${nomeCom(alvo, 'ao')}!`);
  for (const j of vao) marchar(s, j, contra);
}

/** Põe alguém a caminho da luta, no acampamento `g`. */
function marchar(s: Simulacao, j: number, g: number): void {
  const p = s.pessoas;
  p.acao[j] = Acao.Atacar;
  p.alvoPessoa[j] = -1;
  p.alvoUid[j] = 0;
  if (!irParaOutroGrupo(s, j, g, 12)) terminar(s, j);
}

/** Os atacantes chegaram: uns pegam em armas, outros correm. Aliados por perto vêm ajudar. */
function alarme(s: Simulacao, at: Ataque, primeiro: number): void {
  const p = s.pessoas;
  at.chegou = s.tempo;
  const alvo = s.grupos[at.contra];
  alvo.ataqueSofrido = s.tempo;
  for (const j of [...s.membros[at.contra]]) {
    if (!p.vivo[j] || dist(p.x[j], p.z[j], alvo.x, alvo.z) > 90) continue;
    p.medo[j] = Math.min(1, p.medo[j] + 0.3);
    p.seguranca[j] = Math.max(0, p.seguranca[j] - 30);
    const coragem =
      0.35 +
      p.traco(j, T.Coragem) * 0.4 +
      p.traco(j, T.Protecao) * 0.25 +
      p.traco(j, T.Agressividade) * 0.2 -
      p.traco(j, T.Neuroticismo) * 0.2;
    if (podeLutar(s, j) && s.rng.chance(Math.min(0.95, coragem))) {
      p.acao[j] = Acao.Atacar;
      p.alvoPessoa[j] = -1;
      p.alvoRecurso[j] = at.contra;
      fazerAqui(s, j, 0.5);
    } else if (p.idade[j] >= 3) {
      p.alvoPessoa[j] = primeiro;
      p.alvoUid[j] = p.uid[primeiro];
      p.acao[j] = Acao.Fugir;
      s.contexto.ameaca = primeiro;
      if (!fugir.iniciar(s, j, s.contexto)) terminar(s, j);
    }
  }
  for (const a of alvo.aliados) {
    const g = s.grupos[a];
    if (!g?.ativo || dist(g.x, g.z, alvo.x, alvo.z) > 260) continue;
    let n = 0;
    for (const j of s.membros[a]) {
      if (n >= 5) break;
      if (!podeLutar(s, j) || p.traco(j, T.Coragem) + p.traco(j, T.Lealdade) < 1.1) continue;
      marchar(s, j, at.contra);
      n++;
    }
    if (n && !at.ajuda.includes(a)) at.ajuda.push(a);
  }
}

/** Inimigo mais perto de i nesta luta: antes quem está lutando; indefesos, só os cruéis atacam. */
function inimigoNaLuta(s: Simulacao, at: Ataque, i: number): number {
  const p = s.pessoas;
  const atacante = at.lutadores.includes(p.uid[i]);
  let melhor = -1;
  let dm = 45;
  const considerar = (j: number, peso: number) => {
    if (j < 0 || !p.vivo[j]) return;
    const d = distancia(s, i, j) * peso;
    if (d < dm) {
      dm = d;
      melhor = j;
    }
  };
  if (!atacante) {
    for (const u of at.lutadores) {
      const j = p.indiceDoUid(u);
      if (j >= 0 && p.acao[j] === Acao.Atacar && p.alvoRecurso[j] !== VOLTANDO) considerar(j, 1);
    }
    return melhor;
  }
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], 45, s.bufTemp);
  const cruel = p.traco(i, T.Crueldade) > 0.65;
  for (let k = 0; k < n; k++) {
    const j = s.bufTemp[k];
    if (at.lutadores.includes(p.uid[j])) continue;
    const defende = p.acao[j] === Acao.Atacar && p.alvoRecurso[j] === at.contra;
    if (defende) considerar(j, 1);
    else if (cruel && p.bando[j] === at.contra && p.idade[j] >= 14) considerar(j, 2.5);
  }
  return melhor;
}

/** Sem ninguém no caminho: pega comida, e às vezes põe fogo numa casa. */
function saquear(s: Simulacao, at: Ataque, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const pilha = s.pilhaDoGrupo(at.contra, false);
  if (pilha >= 0 && c.valor[pilha] > 5) {
    const v = Math.min(70, c.valor[pilha]);
    c.valor[pilha] -= v;
    p.carregando[i] += v;
    at.saque += v;
  }
  const raiva =
    p.traco(i, T.Crueldade) * 0.4 + p.raiva[i] * 0.3 + Math.max(0, p.crenca(i, C.ViolenciaResolve)) * 0.2;
  if (at.queimadas >= 2 || !p.sabe(i, K.Fogo) || !s.rng.chance(raiva * 0.5)) return;
  for (const t of [TipoConstrucao.Casa, TipoConstrucao.Cabana, TipoConstrucao.Abrigo]) {
    const k = c.maisProxima(t, p.x[i], p.z[i], 30, (q) => c.grupo[q] === at.contra);
    if (k < 0) continue;
    s.efeitos.push({ tipo: 'incendio', x: c.x[k], z: c.z[k] });
    c.remover(k);
    at.queimadas++;
    return;
  }
}

/** Dentro de uma luta entre povos: atacando, defendendo ou voltando para casa. Só começa por outra pessoa. */
export const atacar: DefAcao = {
  nome: ['Marchando para a guerra', 'Lutando pelo seu povo'],
  idadeMin: 14,
  pontuar: () => IMPOSSIVEL,
  iniciar: () => false,
  chegar: (s, i) => {
    const p = s.pessoas;
    if (p.alvoRecurso[i] === VOLTANDO) return terminar(s, i);
    const at = ataqueDe(s, i);
    if (!at) return voltar(s, i);
    if (!at.chegou) alarme(s, at, i);
    fazerAqui(s, i, 0.8);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const at = ataqueDe(s, i);
    if (!at) return voltar(s, i);
    const atacante = at.lutadores.includes(p.uid[i]);
    // Machucado ou com gente demais caída, recua.
    const limite = 45 - p.traco(i, T.Coragem) * 25;
    if (p.saude[i] < limite || (atacante && at.mortesDe > at.lutadores.length * 0.35)) return voltar(s, i);
    let j = alvoValido(s, i);
    if (
      j >= 0 &&
      (p.acao[j] !== Acao.Atacar || p.alvoRecurso[j] === VOLTANDO) &&
      p.alvoRecurso[i] !== VOLTANDO
    ) {
      if (distancia(s, i, j) > 8 || p.traco(i, T.Crueldade) < 0.65) j = -1;
    }
    if (j < 0) {
      j = inimigoNaLuta(s, at, i);
      if (j < 0) {
        if (atacante) saquear(s, at, i);
        return atacante ? voltar(s, i) : terminar(s, i);
      }
      p.alvoPessoa[i] = j;
      p.alvoUid[i] = p.uid[j];
    }
    if (distancia(s, i, j) > 2.6) return irAPessoa(s, i, j, 1.6);
    p.visual[i] = Visual.Lutando;
    p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 1.5;
    const certeiro = s.rng.chance(0.14) ? 2.6 : 1;
    p.saude[j] -= s.rng.entre(3, 10) * forcaLuta(s, i) * 1.5 * certeiro;
    if (p.saude[j] <= 0) {
      s.morrer(j, `na guerra, pelas mãos de ${p.nomes[i]}`, i);
      p.alvoPessoa[i] = -1;
      return;
    }
    // Quem apanha sem estar na luta reage.
    if (p.acao[j] !== Acao.Atacar && p.acao[j] !== Acao.Fugir) {
      s.contexto.ameaca = i;
      p.acao[j] = Acao.Fugir;
      if (!fugir.iniciar(s, j, s.contexto)) p.fase[j] = Fase.Livre;
    }
  },
  pensar: (s, i, indo, alvo) => {
    const p = s.pessoas;
    if (p.alvoRecurso[i] === VOLTANDO)
      return p.saude[i] < 50 ? 'Preciso voltar... estou sangrando.' : 'Acabou. Vamos para casa.';
    if (!indo || alvo) return alvo ? `Por aqui você não passa, ${alvo}!` : 'Pelo meu povo!';
    return p.traco(i, T.Coragem) > 0.5
      ? 'Hoje eles vão aprender.'
      : 'Não sei se quero isso... mas vou com os outros.';
  },
};

export const fazerPaz: DefAcao = {
  nome: ['Indo pedir paz', 'Falando de paz'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || s.ehNoite || s.hora > 15 || !s.deVezEmQuando(i, 5)) return IMPOSSIVEL;
    const w = guerraMaisCansada(s, p.bando[i]);
    if (!w) return IMPOSSIVEL;
    return cansaco(s, i, w) - 0.15;
  },
  iniciar: (s, i) => {
    const g = s.pessoas.bando[i];
    const w = guerraMaisCansada(s, g);
    return !!w && irParaOutroGrupo(s, i, w.a === g ? w.b : w.a, 9);
  },
  chegar: (s, i) => {
    if (s.pessoas.alvoRecurso[i] === VOLTANDO) return terminar(s, i);
    fazerAqui(s, i, 14);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const g = s.grupos[p.bando[i]];
    const outro = s.grupos[p.alvoRecurso[i]];
    const w = outro && guerraEntre(s, g.id, outro.id);
    if (!w) return voltar(s, i);
    const l = p.indiceDoUid(outro.lider);
    const aceita = l < 0 ? 0.6 : cansaco(s, l, w) + 0.2;
    if (s.rng.chance(Math.max(0.08, Math.min(0.9, aceita)))) {
      acabarGuerra(s, w);
      const chave = chaveGrupos(g.id, outro.id);
      s.relGrupos.set(chave, Math.max(-0.08, relacaoGrupos(s, g.id, outro.id)));
      const mortos = w.mortesA + w.mortesB;
      s.evento(
        'guerra',
        `${p.nomes[i]} conseguiu a paz: ${nomeCom(g, 'o')} e ${nomeCom(outro, 'o')} param de lutar${mortos ? `, depois de ${mortos} ${mortos === 1 ? 'morte' : 'mortes'}` : ''}.`,
        [p.uid[i]],
      );
      p.status[i] = Math.min(100, p.status[i] + 10);
    } else
      s.evento(
        'guerra',
        `${nomeCom(outro, 'O')} recusou a paz oferecida por ${p.nomes[i]}, ${nomeCom(g, 'do')}.`,
        [p.uid[i]],
      );
    voltar(s, i);
  },
  pensar: (_s, _i, indo) =>
    indo ? 'Já enterramos gente demais. Vou falar com eles.' : 'Chega de sangue. Vamos parar com isso.',
};

type GuerraDe = ReturnType<typeof guerrasDe>[number];

/** Guerra em que o povo mais perdeu gente (só depois de alguns dias, com a poeira baixa). */
function guerraMaisCansada(s: Simulacao, g: number): GuerraDe | null {
  let melhor: GuerraDe | null = null;
  let maior = -1;
  for (const w of guerrasDe(s, g)) {
    if (s.tempo - w.ultimo < 3 * SEGUNDOS_POR_DIA) continue;
    const mortes = w.a === g ? w.mortesA : w.mortesB;
    if (mortes > maior) {
      maior = mortes;
      melhor = w;
    }
  }
  return melhor;
}

/** Quanto o líder i já quer parar de lutar. */
function cansaco(s: Simulacao, i: number, w: GuerraDe): number {
  const p = s.pessoas;
  const g = p.bando[i];
  const perdas = (w.a === g ? w.mortesA : w.mortesB) / Math.max(8, s.membros[g].length);
  return (
    Math.min(0.5, perdas * 1.8) +
    Math.min(0.3, ((s.tempo - w.desde) / SEGUNDOS_POR_ANO) * 0.15) +
    p.traco(i, T.Amabilidade) * 0.3 +
    p.traco(i, T.Empatia) * 0.2 -
    p.traco(i, T.Rancor) * 0.25 -
    p.traco(i, T.Agressividade) * 0.2 -
    p.crenca(i, C.ViolenciaResolve) * 0.2
  );
}
