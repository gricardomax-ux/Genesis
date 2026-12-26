import { lugarDaRoca } from '../../mundo/campos';
import { foraDasRuas } from '../../mundo/urbe';
import { dist, dx, leste } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { K } from '../../cultura/conhecimentos';
import { TipoConstrucao } from '../../mundo/construcoes';
import { TipoAnimal } from '../../mundo/animais';
import { type DefAcao, falta, IMPOSSIVEL } from './tipos';
import { experiencia, podeTentar } from '../../cultura/descobertas';
import { Tarefa } from '../oficio';
import { livrePerto, pegar, puxando, soltar } from '../puxar';
import { querObra } from './trabalho';
import { irAoAnimal, irPara, Modo, terminar } from '../util';

/** Quantas roças o grupo cuida: quanto mais gente, mais terra (uma aldeia planta bem mais). */
function maxRocas(s: Simulacao, g: number): number {
  const n = s.membros[g].length;
  return s.grupos[g].aldeia
    ? Math.max(4, Math.min(14, Math.ceil(n / 4)))
    : Math.max(3, Math.min(6, Math.ceil(n / 6)));
}

/** Roça do grupo que mais precisa de cuidado, ou -1. */
function rocaParaCuidar(s: Simulacao, g: number): number {
  const grupo = s.grupos[g];
  const c = s.construcoes;
  let melhor = -1;
  let maisVelha = Infinity;
  for (const k of s.rocasDoGrupo(g)) {
    if (!c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca) continue;
    if (Math.abs(dx(grupo.x, grupo.z, c.x[k], c.z[k])) > 60 || Math.abs(c.z[k] - grupo.z) > 60) continue;
    if (c.aux[k] < maisVelha) {
      maisVelha = c.aux[k];
      melhor = k;
    }
  }
  return melhor;
}

/** Segundos para virar a terra de uma roça com o arado. */
const ARAR = 46;
const SULCOS = 7;
/** Vai e volta pela roça, um sulco ao lado do outro. `t`: de 0 a 1. */
function sulco(s: Simulacao, i: number, k: number, t: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const n = Math.min(SULCOS - 1, Math.floor(t * SULCOS));
  const f = t * SULCOS - n;
  const ida = n % 2 === 0;
  const lado = (n / (SULCOS - 1) - 0.5) * 5.6;
  const ao = (ida ? f : 1 - f) * 6.4 - 3.2;
  const [sen, cos] = [Math.sin(c.rot[k]), Math.cos(c.rot[k])];
  p.x[i] = c.x[k] + (lado * cos + ao * sen) * leste(c.z[k]);
  p.z[i] = c.z[k] - lado * sen + ao * cos;
  p.rumo[i] = c.rot[k] + (ida ? 0 : Math.PI);
}

export const plantar: DefAcao = {
  nome: ['Indo à roça', 'Cuidando da roça'],
  idadeMin: 10,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || s.estacao === 'Inverno' || !podeTentar(s, i, K.Agricultura)) return IMPOSSIVEL;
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
    const precisaNova = roca < 0 || (s.tempo - c.aux[roca] < 300 && contarRocas(s, g) < maxRocas(s, g));
    if (precisaNova) {
      // Abre uma roça nova num ponto passável perto do acampamento.
      const l = lugarDaRoca(s, g);
      if (l) {
        roca = c.criar(TipoConstrucao.Roca, l.x, l.z, g, 0, l.rot, p.uid[i]);
        if (roca >= 0) {
          c.aux[roca] = s.tempo;
          s.rocasDoGrupo(g).push(roca);
          s.versaoAparencia++;
        }
      }
      for (let t = 0; t < 8 && !l; t++) {
        const ang = s.rng.entre(0, Math.PI * 2);
        const alem = foraDasRuas(s, g);
        const d = alem + s.rng.entre(alem ? 4 : 24, 50);
        const x = grupo.x + Math.cos(ang) * d * leste(grupo.z);
        const z = grupo.z + Math.sin(ang) * d;
        if (!s.nav.passavel(x, z) || !s.chaoSeco(x, z, 4.5) || !s.cabe(TipoConstrucao.Roca, x, z, grupo))
          continue;
        roca = c.criar(TipoConstrucao.Roca, x, z, g, 0, ang, p.uid[i]);
        if (roca >= 0) {
          c.aux[roca] = s.tempo;
          s.rocasDoGrupo(g).push(roca);
          s.versaoAparencia++;
        }
        break;
      }
    }
    if (roca < 0) return false;
    p.alvoRecurso[i] = roca;
    p.tarefa[i] = Tarefa.Trabalhar;
    // Terra que ainda não foi virada: antes, passa para pegar o arado.
    if (!(c.acabamento[roca] & 15) && p.idade[i] >= 14 && p.gravidez[i] <= 0) {
      const a = livrePerto(s, i, TipoConstrucao.Arado, 60);
      if (a >= 0) {
        p.tarefa[i] = Tarefa.PegarCarrinho;
        p.alvoPessoa[i] = a;
        irPara(s, i, c.x[a], c.z[a], 1.4);
        return true;
      }
    }
    irPara(s, i, c.x[roca] + s.rng.entre(-2, 2), c.z[roca] + s.rng.entre(-2, 2), 1.5);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = p.alvoRecurso[i];
    if (p.tarefa[i] === Tarefa.PegarCarrinho) {
      pegar(s, i, p.alvoPessoa[i]);
      p.alvoPessoa[i] = -1;
      p.tarefa[i] = Tarefa.Trabalhar;
      return irPara(s, i, c.x[k], c.z[k], 1.5);
    }
    p.fase[i] = Fase.Fazendo;
    p.timer[i] = puxando(s, i) === TipoConstrucao.Arado ? ARAR : s.rng.entre(15, 30);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = p.alvoRecurso[i];
    const arando = puxando(s, i) === TipoConstrucao.Arado;
    p.visual[i] = arando ? Visual.Andando : Visual.Agachado;
    if (k < 0 || !c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca) return terminar(s, i);
    c.aux[k] = s.tempo;
    if (arando) sulco(s, i, k, 1 - Math.max(0, p.timer[i] - dt) / ARAR);
    p.energia[i] = Math.max(0, p.energia[i] - dt * 0.01);
    p.timer[i] -= dt;
    if (p.timer[i] <= 0) {
      if (arando) {
        // Terra virada fica solta por umas duas semanas.
        c.acabamento[k] = (c.acabamento[k] & 0xf0) | 14;
        c.mudouNaTela();
        soltar(s, i);
      } else if (!(c.acabamento[k] & 15)) experiencia(s, i, K.Arado, 0.003);
      p.sentido[i] = Math.min(100, p.sentido[i] + 4);
      terminar(s, i);
    }
  },
  pensar: (s, i, indo) =>
    !s.pessoas.sabe(i, K.Agricultura)
      ? indo
        ? 'Onde a comida velha caiu, nasceu planta... e se eu enterrar umas sementes?'
        : 'Vou cuidar disso aqui e ver se brota.'
      : indo
        ? 'A terra precisa de cuidado para dar comida.'
        : puxando(s, i) >= 0
          ? 'O arado abre a terra, e eu só puxo.'
          : 'Arranco o mato, a planta cresce.',
};

function contarRocas(s: Simulacao, g: number): number {
  return s.rocasDoGrupo(g).length;
}

export const domesticar: DefAcao = {
  nome: ['Tocaiando um bicho', 'Domando um bicho'],
  idadeMin: 13,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || !podeTentar(s, i, K.Domesticacao)) return IMPOSSIVEL;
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
    const g = s.grupos[p.bando[i]];
    // Só a cabra aceita viver presa: cervo foge e javali ataca.
    // Antes do bicho, o cercado: sem ele não há onde prender.
    if (s.curralDoGrupo(p.bando[i], false) < 0 && dist(g.x, g.z, p.x[i], p.z[i]) < 300)
      return querObra(s, i, TipoConstrucao.Curral);
    const a = s.animais.maisProximo(p.x[i], p.z[i], 450, (k) => s.animais.tipo[k] === TipoAnimal.Cabra);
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
    if (dist(s.animais.x[a], s.animais.z[a], p.x[i], p.z[i]) > 6) {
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
      // Deu certo prender um bicho: agora entende de verdade.
      if (!p.sabe(i, K.Domesticacao))
        s.aprenderConhecimento(i, K.Domesticacao, 'conseguiu prender um bicho vivo', true);
      terminar(s, i);
    } else if (s.rng.chance(0.25)) terminar(s, i); // o bicho escapou
  },
  pensar: (_s, _i, indo) =>
    indo ? 'Se eu prender esse bicho, teremos carne sem caçar.' : 'Calma... calma... vem comigo.',
};

/** Ações que servem para contar quem está fazendo trabalho da terra (usado pelos testes). */
export const ACOES_NEOLITICAS = [Acao.Plantar, Acao.Domesticar];
