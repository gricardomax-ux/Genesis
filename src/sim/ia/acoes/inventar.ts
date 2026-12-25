/** Experimentar misturas com o que o povo juntou, e tirar cobre da pedra verde. */
import { M } from '../../../shared/materiais';
import { CONHECIMENTOS, K } from '../../cultura/conhecimentos';
import { experiencia } from '../../cultura/descobertas';
import {
  codigoDaProva,
  deUmSo,
  escolherProva,
  Jeito,
  nomeDaProva,
  perguntaDaProva,
  type Prova,
  provaDoCodigo,
  resultado,
  situacao,
} from '../../cultura/experimentos';
import { TipoConstrucao } from '../../mundo/construcoes';
import { dist, leste, rumoAte } from '../../mundo/geo';
import { deposito, guardarCarga, noAcampamento } from '../../obras';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import { chegarNaFonte, colher, irBuscar, precisaParar, Tarefa } from '../oficio';
import { fazerAqui, irPara, irParaAgua, Modo, terminar } from '../util';
import { falta, IMPOSSIVEL, type DefAcao } from './tipos';
import { antesDeTentar, emTentativa, verTentativa } from '../tentar';
import { irGuardar } from './trabalho';

/** Dias entre uma tentativa e outra da mesma pessoa, e entre as de um povo. */
const DESCANSO = 1.2 * 600;
const VEZ = 0.12 * 600;
/** Até onde se vai para pôr algo na água. */
export const AGUA_PERTO = 160;
/** O que uma fornada pede e quanto tempo o forno fica aceso. */
const MINERIO = 2;
const CARVAO = 2;
const FORNADA = 40;

export function fornoDoGrupo(s: Simulacao, g: number): number {
  const grupo = s.grupos[g];
  const c = s.construcoes;
  return grupo ? c.maisProxima(TipoConstrucao.Forno, grupo.x, grupo.z, 48, (k) => c.grupo[k] === g) : -1;
}

/** Onde se queima algo: no forno com carvão, se houver; senão, na fogueira. Devolve -1 se não há fogo. */
export function lugarDoFogo(s: Simulacao, g: number): { k: number; quente: boolean } {
  const forno = fornoDoGrupo(s, g);
  if (forno >= 0 && s.construcoes.quantos(deposito(s, g), M.Carvao) >= 1) return { k: forno, quente: true };
  return { k: s.fogueiraDoGrupo(g), quente: false };
}

function irAte(s: Simulacao, i: number, k: number, d: number): void {
  const c = s.construcoes;
  const a = rumoAte(c.x[k], c.z[k], s.pessoas.x[i], s.pessoas.z[i]);
  irPara(s, i, c.x[k] + Math.sin(a) * d * leste(c.z[k]), c.z[k] + Math.cos(a) * d, 0.8);
}

/** Aconteceu: quem fez aprende, quem viu também aprende um pouco, e o povo lembra. */
export function verNoQueDeu(s: Simulacao, i: number, prova: Prova, quente: boolean, atencao = 1) {
  const p = s.pessoas;
  const r = resultado(prova, situacao(s, i, quente));
  const g = s.grupos[p.bando[i]];
  const codigo = codigoDaProva(prova);
  const repetida = !!g?.provas.includes(codigo);
  // Um resultado que só o forno dá não apaga o da fogueira: vale tentar de novo com mais calor.
  if (g && !repetida) g.provas = [...g.provas, codigo];
  p.curiosidade[i] = Math.min(100, p.curiosidade[i] + 25);
  p.provouEm[i] = s.tempo;
  if (!repetida && r.quanto > 0) p.registrar(i, `${s.dataCurta()}: testou e viu: ${r.texto}`);
  // Ver acontecer é uma coisa; entender para que serve, quando a ideia é difícil, leva muitas vezes.
  const ensina = r.k < 0 ? 0 : r.quanto * (1.05 - CONHECIMENTOS[r.k].dificuldade) * atencao;
  const entendeu = r.k >= 0 && experiencia(s, i, r.k, ensina);
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], 9, s.bufTemp);
  const perto = Array.from(s.bufTemp.subarray(0, n));
  for (const j of perto) {
    if (j === i || !p.vivo[j] || p.idade[j] < 5 || (p.acao[j] === Acao.Dormir && p.fase[j] === Fase.Fazendo))
      continue;
    p.curiosidade[j] = Math.min(100, p.curiosidade[j] + 6);
    if (r.k >= 0) experiencia(s, j, r.k, ensina * 0.3);
  }
  return { ...r, entendeu };
}

export const experimentar: DefAcao = {
  nome: ['Querendo testar uma coisa', 'Testando uma ideia'],
  idadeMin: 9,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || s.tempo - p.provouEm[i] < DESCANSO || p.carga[i]) return IMPOSSIVEL;
    const vontade = p.traco(i, T.Curiosidade) * (0.35 + p.traco(i, T.Criatividade));
    if (vontade < 0.12 || precisaParar(s, i)) return IMPOSSIVEL;
    const g = p.bando[i];
    if ((s.ultimaProva.get(g) ?? -1e9) > s.tempo - VEZ) return IMPOSSIVEL;
    if (!noAcampamento(s, i, 70) || deposito(s, g) < 0) return IMPOSSIVEL;
    return 0.05 + vontade * 0.42 + falta(p.curiosidade[i]) * 0.3 - p.traco(i, T.Tradicao) * 0.12;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const g = p.bando[i];
    const dep = deposito(s, g);
    // Não achou nada para testar: volta a pensar nisso mais tarde.
    p.provouEm[i] = s.tempo - DESCANSO * 0.7;
    if (dep < 0) return false;
    const fogo = lugarDoFogo(s, g);
    const mandada = emTentativa(s, i);
    const prova = mandada
      ? provaDoCodigo(mandada.passo!.prova)
      : escolherProva(
          s,
          {
            tem: (m) => c.quantos(dep, m),
            fogo: fogo.k >= 0,
            agua: s.campoAgua.distanciaEm(c.x[dep], c.z[dep]) < AGUA_PERTO,
          },
          situacao(s, i, fogo.quente),
          p.traco(i, T.Inteligencia) * (0.4 + p.traco(i, T.Criatividade)),
          s.grupos[g].provas,
        );
    if (!prova) return false;
    s.ultimaProva.set(g, s.tempo);
    irBuscar(s, i, prova.a, { tarefa: Tarefa.Pegar, x: c.x[dep], z: c.z[dep], k: dep, custo: 0 });
    p.alvoRecurso[i] = codigoDaProva(prova);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const prova = provaDoCodigo(p.alvoRecurso[i]);
    if (p.tarefa[i] === Tarefa.Pegar) {
      if (!chegarNaFonte(s, i)) terminar(s, i);
      return;
    }
    if (p.tarefa[i] === Tarefa.Guardar) return fazerAqui(s, i, 2);
    if (prova.jeito === Jeito.Agua) {
      const beira = s.beiraDaAgua(p.x[i], p.z[i]);
      if (beira && p.modo[i] === Modo.CampoAgua && dist(beira[0], beira[1], p.x[i], p.z[i]) > 0.8)
        return irPara(s, i, beira[0], beira[1], 0.4);
      if (beira) p.rumo[i] = beira[2];
    } else if (prova.jeito === Jeito.Fogo) {
      const f = lugarDoFogo(s, p.bando[i]);
      // O fogo apagou no caminho.
      if (f.k < 0) return void (irGuardar(s, i) || terminar(s, i));
      p.rumo[i] = rumoAte(p.x[i], p.z[i], s.construcoes.x[f.k], s.construcoes.z[f.k]);
    }
    const o = emTentativa(s, i);
    s.balao(p.uid[i], o ? antesDeTentar(o) : perguntaDaProva(prova));
    fazerAqui(s, i, o ? 22 : 14);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const g = p.bando[i];
    const prova = provaDoCodigo(p.alvoRecurso[i]);
    if (p.tarefa[i] === Tarefa.Pegar) {
      const r = colher(s, i, dt);
      if (r === 'fazendo') return;
      if (r === 'falhou') return terminar(s, i);
      // Pega só o que vai usar; o resto fica no monte.
      const dep = p.fonte[i];
      c.mexer(dep, prova.a, p.cargaQtd[i] - 1);
      p.cargaQtd[i] = 1;
      p.tarefa[i] = Tarefa.Trabalhar;
      if (prova.jeito === Jeito.Agua) return irParaAgua(s, i);
      const f = lugarDoFogo(s, g);
      if (prova.jeito === Jeito.Fogo && f.k >= 0) return irAte(s, i, f.k, 1.7);
      return irAte(s, i, dep, 2.8);
    }
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (p.tarefa[i] === Tarefa.Guardar) {
      guardarCarga(s, i);
      return terminar(s, i);
    }
    const fogo = lugarDoFogo(s, g);
    const dep = deposito(s, g);
    if (prova.jeito === Jeito.Fogo && fogo.quente) {
      c.mexer(dep, M.Carvao, -1);
      c.valor[fogo.k] = 30;
      c.versao++;
    }
    const o = emTentativa(s, i);
    const r = o ? verTentativa(s, i, o, fogo.quente) : verNoQueDeu(s, i, prova, fogo.quente);
    if ('entendeu' in r && !r.entendeu) s.balao(p.uid[i], r.texto);
    if (r.gasta) {
      p.carga[i] = p.cargaQtd[i] = 0;
      if (!deUmSo(prova.jeito)) c.mexer(dep, prova.b, -1);
      c.versao++;
      return terminar(s, i);
    }
    if (!irGuardar(s, i)) terminar(s, i);
  },
  pensar: (s, i, indo) => {
    if (s.pessoas.tarefa[i] === Tarefa.Guardar) return 'Vou guardar isso. Nunca se sabe.';
    const o = emTentativa(s, i);
    if (o) return antesDeTentar(o);
    const prova = provaDoCodigo(s.pessoas.alvoRecurso[i]);
    return indo ? perguntaDaProva(prova) : `${nomeDaProva(prova)}... vamos ver.`;
  },
};

export const fundir: DefAcao = {
  nome: ['Levando pedra verde ao forno', 'Derretendo cobre'],
  idadeMin: 13,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Cobre) || precisaParar(s, i) || p.carga[i]) return IMPOSSIVEL;
    const g = p.bando[i];
    if (!noAcampamento(s, i, 90) || fornoDoGrupo(s, g) < 0) return IMPOSSIVEL;
    const c = s.construcoes;
    const d = deposito(s, g);
    if (c.quantos(d, M.Malaquita) < MINERIO || c.quantos(d, M.Carvao) < CARVAO) return IMPOSSIVEL;
    if (c.quantos(d, M.Cobre) >= 6) return IMPOSSIVEL;
    return 0.42 + p.traco(i, T.Conscienciosidade) * 0.2 + p.traco(i, T.Curiosidade) * 0.1;
  },
  iniciar: (s, i) => {
    const c = s.construcoes;
    const k = deposito(s, s.pessoas.bando[i]);
    if (k < 0) return false;
    irBuscar(s, i, M.Malaquita, { tarefa: Tarefa.Pegar, x: c.x[k], z: c.z[k], k, custo: 0 });
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    if (p.tarefa[i] === Tarefa.Pegar) {
      if (!chegarNaFonte(s, i)) terminar(s, i);
      return;
    }
    if (p.tarefa[i] === Tarefa.Guardar) return fazerAqui(s, i, 2);
    const c = s.construcoes;
    const forno = fornoDoGrupo(s, p.bando[i]);
    const dep = deposito(s, p.bando[i]);
    if (forno < 0 || c.quantos(dep, M.Carvao) < CARVAO) return void (irGuardar(s, i) || terminar(s, i));
    c.mexer(dep, M.Carvao, -CARVAO);
    c.valor[forno] = FORNADA + 25;
    c.versao++;
    p.rumo[i] = rumoAte(p.x[i], p.z[i], c.x[forno], c.z[forno]);
    fazerAqui(s, i, FORNADA);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    if (p.tarefa[i] === Tarefa.Pegar) {
      const r = colher(s, i, dt);
      if (r === 'fazendo') return;
      const forno = fornoDoGrupo(s, p.bando[i]);
      if (r === 'falhou' || forno < 0 || p.cargaQtd[i] < MINERIO)
        return void ((p.carga[i] && irGuardar(s, i)) || terminar(s, i));
      p.tarefa[i] = Tarefa.Trabalhar;
      // De frente para a boca do forno.
      const [x, z] = [c.x[forno], c.z[forno]];
      return irPara(s, i, x + Math.sin(c.rot[forno]) * 1.9 * leste(z), z + Math.cos(c.rot[forno]) * 1.9, 0.6);
    }
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (p.tarefa[i] === Tarefa.Guardar) {
      guardarCarga(s, i);
      return terminar(s, i);
    }
    // A pedra some; o metal que escorreu cabe na palma da mão.
    p.cargaQtd[i] = Math.max(1, Math.floor(p.cargaQtd[i] / MINERIO));
    p.carga[i] = M.Cobre + 1;
    p.status[i] = Math.min(100, p.status[i] + 6);
    if (!s.primeiroCobre.has(p.bando[i])) {
      s.primeiroCobre.add(p.bando[i]);
      p.registrar(i, `${s.dataCurta()}: tirou do forno o primeiro cobre do seu povo.`);
      s.eventoPessoal(
        i,
        'descoberta',
        `${p.nomes[i]} tirou cobre do forno (${CONHECIMENTOS[K.Cobre].nome.toLowerCase()}).`,
      );
    }
    if (!irGuardar(s, i)) terminar(s, i);
  },
  pensar: (s, i, indo) =>
    s.pessoas.tarefa[i] === Tarefa.Guardar
      ? 'Olha como brilha. Isso vai dar uma lâmina boa.'
      : indo
        ? 'Com carvão bem aceso, essa pedra verde vira metal.'
        : 'Mais ar, mais calor... já está escorrendo.',
};
