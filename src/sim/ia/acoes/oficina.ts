/**
 * Fazer uma coisa de outra: fio do cipó, pano do fio, metal da pedra, tijolo do barro. Alguém pega o
 * material no monte, leva até onde se trabalha, faz, e guarda o que saiu.
 */
import { raioDoPovo } from '../../mundo/urbe';
import { M } from '../../../shared/materiais';
import { CONHECIMENTOS, K } from '../../cultura/conhecimentos';
import { experiencia } from '../../cultura/descobertas';
import { TipoConstrucao } from '../../mundo/construcoes';
import { dist, leste, rumoAte } from '../../mundo/geo';
import { deposito, guardarCarga, noAcampamento } from '../../obras';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import { chegarNaFonte, colher, irBuscar, precisaParar, Tarefa } from '../oficio';
import { fazerAqui, irPara, terminar } from '../util';
import { IMPOSSIVEL, type DefAcao } from './tipos';
import { irGuardar } from './trabalho';

/** Marca, em `primeiroCobre`, que o povo já fez esta coisa uma vez. */
export const chaveDoPrimeiro = (g: number, k: K): number => g + (k === K.Cobre ? 0 : (k + 1) * 1e6);

interface Produto {
  /** O que é preciso saber. */
  k: K;
  /** O que se leva nas mãos, e quanto; e o que mais se gasta do monte. */
  de: M;
  n: number;
  junto?: [M, number][];
  faz: M;
  /** Quanto sai de cada vez, e com quanto guardado já basta. */
  rende: number;
  teto: number;
  segundos: number;
  /** O que mais isso faz entender. */
  ensina?: [K, number][];
  indo: string;
  fazendo: string;
  feito: string;
  /** Como fica na história de quem fez primeiro. */
  primeiro: string;
}

/** Onde se faz: a construção do povo desse tipo mais perto do acampamento, ou -1. */
export function doPovo(s: Simulacao, g: number, tipo: TipoConstrucao): number {
  const grupo = s.grupos[g];
  const c = s.construcoes;
  return grupo
    ? c.maisProxima(tipo, grupo.x, grupo.z, Math.max(60, raioDoPovo(s, g)), (k) => c.grupo[k] === g)
    : -1;
}

/** Já há alguém trabalhando ali? */
function ocupada(s: Simulacao, i: number, k: number, a: Acao): boolean {
  const p = s.pessoas;
  return s.membros[p.bando[i]].some(
    (j) => j !== i && p.acao[j] === a && p.fase[j] !== Fase.Livre && p.alvoRecurso[j] === k,
  );
}

function oficina(
  nome: [string, string],
  acao: Acao,
  onde: TipoConstrucao | -1,
  idadeMin: number,
  nota: number,
  produtos: Produto[],
): DefAcao {
  /** O que dá para fazer agora com o que há no monte. */
  const escolher = (s: Simulacao, i: number): Produto | undefined => {
    const c = s.construcoes;
    const d = deposito(s, s.pessoas.bando[i]);
    return d < 0
      ? undefined
      : produtos.find(
          (q) =>
            s.pessoas.sabe(i, q.k) &&
            c.quantos(d, q.faz) < q.teto &&
            c.quantos(d, q.de) >= q.n &&
            (q.junto ?? []).every(([m, n]) => c.quantos(d, m) >= n),
        );
  };
  const atual = (s: Simulacao, i: number) => produtos.find((q) => q.de === s.pessoas.material[i])!;
  const desistir = (s: Simulacao, i: number) =>
    void ((s.pessoas.carga[i] && irGuardar(s, i)) || terminar(s, i));
  return {
    nome,
    idadeMin,
    imitavel: true,
    pontuar: (s, i) => {
      const p = s.pessoas;
      if (p.carga[i] || !produtos.some((q) => p.sabe(i, q.k)) || precisaParar(s, i)) return IMPOSSIVEL;
      if (!noAcampamento(s, i, 90) || !escolher(s, i)) return IMPOSSIVEL;
      const k = onde === -1 ? -1 : doPovo(s, p.bando[i], onde);
      if (onde !== -1 && (k < 0 || ocupada(s, i, k, acao))) return IMPOSSIVEL;
      return (
        nota +
        p.traco(i, T.Conscienciosidade) * 0.2 +
        p.traco(i, T.Paciencia) * 0.1 -
        p.traco(i, T.Preguica) * 0.15
      );
    },
    iniciar: (s, i) => {
      const p = s.pessoas;
      const c = s.construcoes;
      const q = escolher(s, i);
      const d = deposito(s, p.bando[i]);
      if (!q || d < 0) return false;
      const k = onde === -1 ? d : doPovo(s, p.bando[i], onde);
      if (k < 0) return false;
      p.alvoRecurso[i] = k;
      irBuscar(s, i, q.de, { tarefa: Tarefa.Pegar, x: c.x[d], z: c.z[d], k: d, custo: 0 });
      return true;
    },
    chegar: (s, i) => {
      const p = s.pessoas;
      const c = s.construcoes;
      if (p.tarefa[i] === Tarefa.Pegar) {
        if (!chegarNaFonte(s, i)) terminar(s, i);
        return;
      }
      if (p.tarefa[i] === Tarefa.Guardar) return fazerAqui(s, i, 2);
      const q = atual(s, i);
      const k = p.alvoRecurso[i];
      const d = deposito(s, p.bando[i]);
      if (!c.ativo[k] || (q.junto ?? []).some(([m, n]) => c.quantos(d, m) < n)) return desistir(s, i);
      for (const [m, n] of q.junto ?? []) c.mexer(d, m, -n);
      if (onde === TipoConstrucao.Forno) c.valor[k] = q.segundos + 25;
      c.versao++;
      p.rumo[i] = rumoAte(p.x[i], p.z[i], c.x[k], c.z[k]);
      fazerAqui(s, i, q.segundos);
    },
    fazer: (s, i, dt) => {
      const p = s.pessoas;
      const c = s.construcoes;
      const q = atual(s, i);
      if (p.tarefa[i] === Tarefa.Pegar) {
        const r = colher(s, i, dt);
        if (r === 'fazendo') return;
        const k = p.alvoRecurso[i];
        if (r === 'falhou' || !c.ativo[k] || p.cargaQtd[i] < q.n) return desistir(s, i);
        // Leva só o que vai usar.
        c.mexer(p.fonte[i], q.de, p.cargaQtd[i] - q.n);
        p.cargaQtd[i] = q.n;
        p.tarefa[i] = Tarefa.Trabalhar;
        const [x, z] = [c.x[k], c.z[k]];
        if (onde === -1) {
          const a = s.rng.entre(0, Math.PI * 2);
          return irPara(s, i, x + Math.sin(a) * 3.4 * leste(z), z + Math.cos(a) * 3.4, 0.8);
        }
        // De frente para a boca do forno, ou para o pano.
        const d = onde === TipoConstrucao.Forno ? 1.9 : 1.05;
        return irPara(s, i, x + Math.sin(c.rot[k]) * d * leste(z), z + Math.cos(c.rot[k]) * d, 0.5);
      }
      p.visual[i] = Visual.Agachado;
      p.timer[i] -= dt;
      if (p.timer[i] > 0) return;
      if (p.tarefa[i] === Tarefa.Guardar) {
        guardarCarga(s, i);
        return terminar(s, i);
      }
      p.carga[i] = q.faz + 1;
      p.cargaQtd[i] = q.rende;
      p.status[i] = Math.min(100, p.status[i] + 3);
      for (const [k, v] of q.ensina ?? []) experiencia(s, i, k, v);
      const chave = chaveDoPrimeiro(p.bando[i], q.k);
      if (!s.primeiroCobre.has(chave)) {
        s.primeiroCobre.add(chave);
        p.registrar(i, `${s.dataCurta()}: ${q.primeiro} do seu povo.`);
        s.eventoPessoal(
          i,
          'descoberta',
          `${p.nomes[i]} ${q.primeiro} do seu povo (${CONHECIMENTOS[q.k].nome.toLowerCase()}).`,
        );
      }
      if (!irGuardar(s, i)) terminar(s, i);
    },
    pensar: (s, i, indo) => {
      const q = atual(s, i);
      if (!q) return 'Vou guardar isso.';
      return s.pessoas.tarefa[i] === Tarefa.Guardar ? q.feito : indo ? q.indo : q.fazendo;
    },
  };
}

export const fiar = oficina(['Buscando com que fiar', 'Fiando'], Acao.Fiar, -1, 7, 0.24, [
  {
    k: K.Fiar,
    de: M.Fibra,
    n: 2,
    faz: M.Fio,
    rende: 2,
    teto: 8,
    segundos: 34,
    ensina: [[K.Tear, 0.018]],
    indo: 'Vou desfiar esse cipó e torcer bem fino.',
    fazendo: 'Gira o fuso, puxa, gira... o fio não acaba.',
    feito: 'Um fio só, comprido e forte.',
    primeiro: 'torceu o primeiro novelo de fio',
  },
]);

export const tecer = oficina(
  ['Levando fio para o tear', 'Tecendo'],
  Acao.Tecer,
  TipoConstrucao.Tear,
  11,
  0.36,
  [
    {
      k: K.Tear,
      de: M.Fio,
      n: 3,
      faz: M.Tecido,
      rende: 1,
      teto: 6,
      segundos: 55,
      indo: 'Com esse fio dá para mais um pano.',
      fazendo: 'Um fio por cima, outro por baixo. O pano vai descendo.',
      feito: 'Ficou macio. Alguém vai gostar de vestir.',
      primeiro: 'tirou do tear o primeiro pano',
    },
  ],
);

export const fundir = oficina(
  ['Levando material ao forno', 'Cuidando do forno'],
  Acao.Fundir,
  TipoConstrucao.Forno,
  13,
  0.42,
  [
    {
      k: K.Bronze,
      de: M.Cobre,
      n: 2,
      junto: [
        [M.Estanho, 1],
        [M.Carvao, 2],
      ],
      faz: M.Bronze,
      rende: 2,
      teto: 6,
      segundos: 44,
      indo: 'Cobre com um pouco da pedra escura. Junto fica mais duro.',
      fazendo: 'Está tudo líquido, da cor do sol.',
      feito: 'Bate e não amassa. Isso é melhor que cobre.',
      primeiro: 'derramou o primeiro bronze',
    },
    {
      k: K.Cobre,
      de: M.Malaquita,
      n: 2,
      junto: [[M.Carvao, 2]],
      faz: M.Cobre,
      rende: 1,
      teto: 6,
      segundos: 40,
      ensina: [[K.Bronze, 0.004]],
      indo: 'Com carvão bem aceso, essa pedra verde vira metal.',
      fazendo: 'Mais ar, mais calor... já está escorrendo.',
      feito: 'Olha como brilha. Isso vai dar uma lâmina boa.',
      primeiro: 'tirou do forno o primeiro cobre',
    },
    {
      k: K.Tijolo,
      de: M.Barro,
      n: 3,
      junto: [[M.Carvao, 1]],
      faz: M.Tijolo,
      rende: 8,
      teto: 40,
      segundos: 44,
      indo: 'Barro na forma, sol e depois forno.',
      fazendo: 'Fogo lento, senão racha.',
      feito: 'Todos do mesmo tamanho. A parede vai subir reta.',
      primeiro: 'queimou os primeiros tijolos',
    },
  ],
);

/** Trocar a pele velha pelo pano que alguém teceu. */
export const vestir: DefAcao = {
  nome: ['Indo buscar uma roupa de pano', 'Vestindo a roupa nova'],
  idadeMin: 5,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (p.tecido[i] > s.tempo || p.carga[i] || s.ehNoite) return IMPOSSIVEL;
    const d = deposito(s, p.bando[i]);
    if (s.construcoes.quantos(d, M.Tecido) < 1 || !noAcampamento(s, i, 90)) return IMPOSSIVEL;
    return 0.5 + (p.calor[i] < 55 ? 0.3 : 0) - p.traco(i, T.Tradicao) * 0.25;
  },
  iniciar: (s, i) => {
    const c = s.construcoes;
    const d = deposito(s, s.pessoas.bando[i]);
    if (d < 0) return false;
    irPara(s, i, c.x[d], c.z[d], 2);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 7),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const d = deposito(s, p.bando[i]);
    if (s.construcoes.quantos(d, M.Tecido) >= 1) {
      s.construcoes.mexer(d, M.Tecido, -1);
      s.construcoes.mudouNaTela();
      usarPano(s, i);
      p.felicidade[i] = Math.min(1, p.felicidade[i] + 0.08);
      p.registrar(i, `${s.dataCurta()}: vestiu uma roupa de pano.`);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo) => (indo ? 'Quero um pano desses para mim.' : 'Leve, e não coça como pele.'),
};

/** Dias que uma roupa de pano dura. */
const PANO_DURA = 110;
export function usarPano(s: Simulacao, i: number, gasto = 0): void {
  s.pessoas.tecido[i] = s.tempo + PANO_DURA * 600 * (1 - gasto) * s.rng.entre(0.8, 1.2);
  s.versaoAparencia++;
}

/**
 * Como é a roupa de quem veste pano: 1, enrolado na cintura; 2, túnica cortada com tesoura e cosida com
 * agulha de ferro; 3, camisa e calça (ou vestido) de fábrica.
 */
export const feitio = (sabe: (k: number) => boolean): number => (sabe(K.Fabrica) ? 3 : sabe(K.Ferro) ? 2 : 1);

/** Uma vez por dia: o pano que se gastou vira trapo, e a pessoa volta à pele. */
export function gastarPanos(s: Simulacao): void {
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++)
    if (p.vivo[i] && p.tecido[i] && p.tecido[i] <= s.tempo) {
      // Onde há fábrica, roupa nova é coisa de toda semana.
      if (p.sabe(i, K.Fabrica)) usarPano(s, i);
      else p.tecido[i] = 0;
      s.versaoAparencia++;
    }
}

/** Uma pessoa trabalhando com a comida ou a água do povo: perto de quê, no mapa. */
export const pertoDe = (s: Simulacao, i: number, k: number, d: number): boolean =>
  k >= 0 && dist(s.construcoes.x[k], s.construcoes.z[k], s.pessoas.x[i], s.pessoas.z[i]) < d;
export { ocupada };
