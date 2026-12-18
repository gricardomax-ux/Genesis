import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { K } from '../../cultura/conhecimentos';
import { TipoConstrucao } from '../../mundo/construcoes';
import { TipoAnimal } from '../../mundo/animais';
import { type DefAcao, falta, IMPOSSIVEL } from './tipos';
import { irAoAnimal, irPara, Modo, terminar } from '../util';

/** Máximo de roças por grupo. */
const MAX_ROCAS = 4;

/** Roça do grupo que mais precisa de cuidado, ou -1. */
function rocaParaCuidar(s: Simulacao, g: number): number {
  const grupo = s.grupos[g];
  const c = s.construcoes;
  let melhor = -1;
  let maisVelha = Infinity;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca || c.grupo[k] !== g) continue;
    if (Math.abs(c.x[k] - grupo.x) > 60 || Math.abs(c.z[k] - grupo.z) > 60) continue;
    if (c.aux[k] < maisVelha) {
      maisVelha = c.aux[k];
      melhor = k;
    }
  }
  return melhor;
}

export const plantar: DefAcao = {
  nome: ['Indo à roça', 'Cuidando da roça'],
  idadeMin: 10,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || s.estacao === 'Inverno' || !p.sabe(i, K.Agricultura)) return IMPOSSIVEL;
    const roca = rocaParaCuidar(s, p.bando[i]);
    // Roça sem cuidado há mais de um dia pede atenção; sem roça, vale abrir uma.
    const abandono = roca < 0 ? 1 : Math.min(1, (s.tempo - s.construcoes.aux[roca]) / 1200);
    return (
      (0.1 + abandono * 0.3 + falta(p.comida[i]) * 0.1) * (0.6 + p.traco(i, T.Conscienciosidade) * 0.8) -
      p.traco(i, T.Preguica) * 0.25
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = p.bando[i];
    const grupo = s.grupos[g];
    if (!grupo) return false;
    let roca = rocaParaCuidar(s, g);
    const c = s.construcoes;
    const precisaNova = roca < 0 || (s.tempo - c.aux[roca] < 300 && contarRocas(s, g) < MAX_ROCAS);
    if (precisaNova) {
      // Abre uma roça nova num ponto passável perto do acampamento.
      for (let t = 0; t < 8; t++) {
        const ang = s.rng.entre(0, Math.PI * 2);
        const d = s.rng.entre(12, 26);
        const x = grupo.x + Math.cos(ang) * d;
        const z = grupo.z + Math.sin(ang) * d;
        if (!s.nav.passavel(x, z) || !s.lugarLivre(x, z, 6)) continue;
        roca = c.criar(TipoConstrucao.Roca, x, z, g, 0, ang);
        if (roca >= 0) {
          c.aux[roca] = s.tempo;
          s.versaoAparencia++;
        }
        break;
      }
    }
    if (roca < 0) return false;
    p.alvoRecurso[i] = roca;
    irPara(s, i, c.x[roca] + s.rng.entre(-2, 2), c.z[roca] + s.rng.entre(-2, 2), 1.5);
    return true;
  },
  chegar: (s, i) => {
    s.pessoas.fase[i] = Fase.Fazendo;
    s.pessoas.timer[i] = s.rng.entre(15, 30);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = p.alvoRecurso[i];
    p.visual[i] = Visual.Agachado;
    if (k < 0 || !c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca) return terminar(s, i);
    c.aux[k] = s.tempo;
    p.energia[i] = Math.max(0, p.energia[i] - dt * 0.01);
    p.timer[i] -= dt;
    if (p.timer[i] <= 0) {
      p.sentido[i] = Math.min(100, p.sentido[i] + 4);
      terminar(s, i);
    }
  },
  pensar: (_s, _i, indo) =>
    indo ? 'A terra precisa de cuidado para dar comida.' : 'Arranco o mato, a planta cresce.',
};

function contarRocas(s: Simulacao, g: number): number {
  const c = s.construcoes;
  let n = 0;
  for (let k = 0; k < c.usados; k++)
    if (c.ativo[k] && c.tipo[k] === TipoConstrucao.Roca && c.grupo[k] === g) n++;
  return n;
}

export const domesticar: DefAcao = {
  nome: ['Tocaiando um bicho', 'Domando um bicho'],
  idadeMin: 13,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || !p.sabe(i, K.Domesticacao)) return IMPOSSIVEL;
    const curral = s.curralDoGrupo(p.bando[i], false);
    const animais = curral >= 0 ? s.construcoes.valor[curral] : 0;
    if (animais >= 8) return IMPOSSIVEL;
    return (
      (0.2 + (1 - animais / 8) * 0.25) *
        (0.5 + p.traco(i, T.Paciencia) * 0.5 + p.traco(i, T.Conscienciosidade) * 0.5) -
      p.traco(i, T.Preguica) * 0.2
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const a = s.animais.maisProximo(p.x[i], p.z[i], 300, (k) => s.animais.tipo[k] !== TipoAnimal.Mamute);
    if (a < 0) return false;
    p.timer[i] = 60;
    irAoAnimal(s, i, a, 3);
    return true;
  },
  chegar: (s, i) => {
    s.pessoas.fase[i] = Fase.Fazendo;
    s.pessoas.timer[i] = 3;
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const a = p.alvoRecurso[i];
    p.visual[i] = Visual.Agachado;
    if (a < 0 || !s.animais.vivo[a]) return terminar(s, i);
    if (Math.hypot(s.animais.x[a] - p.x[i], s.animais.z[a] - p.z[i]) > 6) {
      p.fase[i] = Fase.Indo;
      p.modo[i] = Modo.Animal;
      return;
    }
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 3;
    if (s.rng.chance(0.15 + p.traco(i, T.Paciencia) * 0.2)) {
      const curral = s.curralDoGrupo(p.bando[i], true);
      if (curral < 0) return terminar(s, i);
      s.animais.matar(a); // sai da natureza e vai para o curral
      s.construcoes.valor[curral] += 1;
      s.versaoAparencia++;
      p.status[i] = Math.min(100, p.status[i] + 10);
      p.registrar(i, `${s.dataCurta()}: trouxe um animal para o curral.`);
      terminar(s, i);
    } else if (s.rng.chance(0.25)) terminar(s, i); // o bicho escapou
  },
  pensar: (_s, _i, indo) =>
    indo ? 'Se eu prender esse bicho, teremos carne sem caçar.' : 'Calma... calma... vem comigo.',
};

/** Ações que servem para contar quem está fazendo trabalho da terra (usado pelos testes). */
export const ACOES_NEOLITICAS = [Acao.Plantar, Acao.Domesticar];
