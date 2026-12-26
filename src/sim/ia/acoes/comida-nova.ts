/** Tirar mais da mesma terra: moer o grão, ordenhar a criação e levar água para a roça. */
import { K } from '../../cultura/conhecimentos';
import { ROCA_CHEIA, TipoConstrucao } from '../../mundo/construcoes';
import { dist, leste, rumoAte } from '../../mundo/geo';
import { noAcampamento } from '../../obras';
import { Acao, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import { precisaParar, Tarefa } from '../oficio';
import { fazerAqui, irPara, irParaAgua, Modo, terminar } from '../util';
import { doPovo, ocupada } from './oficina';
import { ateABeira } from './sobrevivencia';
import { IMPOSSIVEL, type DefAcao } from './tipos';

/** O que se mói de uma vez, e quanto rende a mais: farinha enche mais que grão inteiro. */
const GRAO = 40;
const FARINHA = 1.5;
/** Cada boca pede moer uma vez a cada tantos segundos. */
const MOER_CADA = 3200;

export const moer: DefAcao = {
  nome: ['Levando grão para moer', 'Moendo grão'],
  idadeMin: 9,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Moer) || p.carregando[i] > 20 || p.carga[i] || precisaParar(s, i)) return IMPOSSIVEL;
    const g = p.bando[i];
    if (!noAcampamento(s, i, 90) || !s.rocasDoGrupo(g).length) return IMPOSSIVEL;
    const m = doPovo(s, g, TipoConstrucao.Moenda);
    const c = s.construcoes;
    if (m < 0 || s.tempo - c.aux[m] < MOER_CADA / s.membros[g].length) return IMPOSSIVEL;
    const pilha = s.pilhaDoGrupo(g, false);
    if (pilha < 0 || c.valor[pilha] < GRAO * 1.3 || ocupada(s, i, m, Acao.Moer)) return IMPOSSIVEL;
    return 0.34 + p.traco(i, T.Conscienciosidade) * 0.2 - p.traco(i, T.Preguica) * 0.2;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const pilha = s.pilhaDoGrupo(p.bando[i], false);
    p.alvoRecurso[i] = doPovo(s, p.bando[i], TipoConstrucao.Moenda);
    if (pilha < 0 || p.alvoRecurso[i] < 0) return false;
    p.tarefa[i] = Tarefa.Pegar;
    p.fonte[i] = pilha;
    irPara(s, i, c.x[pilha], c.z[pilha], 2);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    if (p.tarefa[i] === Tarefa.Trabalhar) {
      const m = p.alvoRecurso[i];
      if (!c.ativo[m]) return terminar(s, i);
      p.rumo[i] = rumoAte(p.x[i], p.z[i], c.x[m], c.z[m]);
      c.aux[m] = s.tempo;
    }
    fazerAqui(s, i, p.tarefa[i] === Tarefa.Trabalhar ? 38 : 3);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const m = p.alvoRecurso[i];
    if (p.tarefa[i] === Tarefa.Pegar) {
      const k = p.fonte[i];
      if (!c.ativo[k] || c.valor[k] < GRAO || !c.ativo[m]) return terminar(s, i);
      c.valor[k] -= GRAO;
      p.carregando[i] += GRAO;
      p.tarefa[i] = Tarefa.Trabalhar;
      return irPara(
        s,
        i,
        c.x[m] + Math.sin(c.rot[m]) * 0.75 * leste(c.z[m]),
        c.z[m] + Math.cos(c.rot[m]) * 0.75,
        0.4,
      );
    }
    p.carregando[i] = Math.min(160, p.carregando[i] + GRAO * (FARINHA - 1));
    p.status[i] = Math.min(100, p.status[i] + 1);
    terminar(s, i);
  },
  pensar: (_s, _i, indo) =>
    indo ? 'Grão moído enche muito mais.' : 'Vai e volta, vai e volta... já virou pó.',
};

/** Comida que cada bicho dá em leite por dia. */
const LEITE = 6;

export const ordenhar: DefAcao = {
  nome: ['Indo ao curral', 'Tirando leite'],
  idadeMin: 9,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Leite) || p.carregando[i] > 60 || precisaParar(s, i)) return IMPOSSIVEL;
    const k = s.curralDoGrupo(p.bando[i], false);
    const c = s.construcoes;
    // Cada bicho dá leite uma vez por dia; `aux` guarda quando foi a última.
    if (k < 0 || c.valor[k] < 2 || s.tempo - c.aux[k] < 560 || ocupada(s, i, k, Acao.Ordenhar))
      return IMPOSSIVEL;
    return 0.38 + p.traco(i, T.Paciencia) * 0.15 + (s.hora < 11 ? 0.1 : 0) - p.traco(i, T.Preguica) * 0.15;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = s.curralDoGrupo(p.bando[i], false);
    if (k < 0) return false;
    p.alvoRecurso[i] = k;
    irPara(s, i, c.x[k], c.z[k], 2.6);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    p.rumo[i] = rumoAte(p.x[i], p.z[i], c.x[p.alvoRecurso[i]], c.z[p.alvoRecurso[i]]);
    fazerAqui(s, i, 26);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = p.alvoRecurso[i];
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (c.ativo[k] && c.tipo[k] === TipoConstrucao.Curral && s.tempo - c.aux[k] >= 560) {
      c.aux[k] = s.tempo;
      p.carregando[i] = Math.min(160, p.carregando[i] + c.valor[k] * LEITE);
      p.comida[i] = Math.min(100, p.comida[i] + 10);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo) => (indo ? 'A cabra já deve estar cheia.' : 'Quieta... isso. Leite morno todo dia.'),
};

/** A roça que está seca há mais tempo, ou -1. */
function rocaSeca(s: Simulacao, g: number): number {
  const c = s.construcoes;
  return (
    s
      .rocasDoGrupo(g)
      .find(
        (k) =>
          c.ativo[k] &&
          c.tipo[k] === TipoConstrucao.Roca &&
          c.acabamento[k] >> 4 === 0 &&
          c.valor[k] < ROCA_CHEIA * 0.9,
      ) ?? -1
  );
}
const AGUA_DA_ROCA = 170;

export const regar: DefAcao = {
  nome: ['Levando água para a roça', 'Regando a roça'],
  idadeMin: 9,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Rega) || s.estacao === 'Inverno' || p.carga[i] || precisaParar(s, i)) return IMPOSSIVEL;
    const k = rocaSeca(s, p.bando[i]);
    const c = s.construcoes;
    if (k < 0 || dist(c.x[k], c.z[k], p.x[i], p.z[i]) > 120) return IMPOSSIVEL;
    if (/chuva|tempestade/.test(s.climaEm(c.x[k], c.z[k]))) return IMPOSSIVEL;
    if (
      doPovo(s, p.bando[i], TipoConstrucao.Poco) < 0 &&
      s.campoAgua.distanciaEm(p.x[i], p.z[i]) > AGUA_DA_ROCA
    )
      return IMPOSSIVEL;
    const seca = 1 - Math.min(1, s.crescimentoEm(c.x[k], c.z[k]));
    return 0.24 + seca * 0.25 + p.traco(i, T.Conscienciosidade) * 0.2 - p.traco(i, T.Preguica) * 0.25;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    p.alvoRecurso[i] = rocaSeca(s, p.bando[i]);
    if (p.alvoRecurso[i] < 0) return false;
    p.tarefa[i] = Tarefa.Colher;
    const poco = doPovo(s, p.bando[i], TipoConstrucao.Poco);
    const rio = s.campoAgua.distanciaEm(p.x[i], p.z[i]);
    if (poco >= 0 && dist(c.x[poco], c.z[poco], p.x[i], p.z[i]) < rio)
      irPara(s, i, c.x[poco], c.z[poco], 1.9);
    else irParaAgua(s, i);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    if (p.tarefa[i] === Tarefa.Colher && p.modo[i] === Modo.CampoAgua && ateABeira(s, i)) return;
    fazerAqui(s, i, p.tarefa[i] === Tarefa.Colher ? 5 : 13);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = p.alvoRecurso[i];
    p.visual[i] = p.tarefa[i] === Tarefa.Colher ? Visual.Agachado : Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (!c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca) return terminar(s, i);
    if (p.tarefa[i] === Tarefa.Colher) {
      p.tarefa[i] = Tarefa.Entregar;
      const a = s.rng.entre(0, Math.PI * 2);
      return irPara(s, i, c.x[k] + Math.sin(a) * 2.4 * leste(c.z[k]), c.z[k] + Math.cos(a) * 2.4, 0.9);
    }
    // Dois dias de terra molhada.
    c.acabamento[k] = (c.acabamento[k] & 15) | (2 << 4);
    c.aux[k] = s.tempo;
    c.mudouNaTela();
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    !indo
      ? 'Bebe, terra.'
      : s.pessoas.tarefa[i] === Tarefa.Colher
        ? 'A roça está seca. Vou buscar água.'
        : 'Devagar para não derramar.',
};
