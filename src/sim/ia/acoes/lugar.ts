/**
 * Trabalhar num lugar da cidade: na ferraria, na casa de escrita, no moinho... O que se faz em cada um
 * está em shared/lugares.ts. Quem trabalha busca no monte o que vai gastar, vai até lá e, se fez alguma
 * coisa, leva de volta.
 */
import {
  ABRIR_ESTRADA,
  ASFALTAR,
  ASFALTAR_RUA,
  CALCAR,
  lugarDe,
  NIVELAR,
  POR_TRILHO,
  type Trabalho,
} from '../../../shared/lugares';
import { peso } from '../../cidade';
import { adiantarChao, chaoPorFazer, frenteNoChao, raioDoPovo } from '../../mundo/urbe';
import { CONHECIMENTOS, N_CONHECIMENTOS } from '../../cultura/conhecimentos';
import { C } from '../../cultura/crencas';
import { podeAprender } from '../../cultura/descobertas';
import { adiantarVia, frenteDaVia, viaEmObra } from '../../mundo/estradas';
import { leste, rumoAte } from '../../mundo/geo';
import { deposito, guardarCarga, noAcampamento } from '../../obras';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import { chegarNaFonte, colher, irBuscar, precisaParar, Tarefa } from '../oficio';
import { fazerAqui, irPara, terminar } from '../util';
import { IMPOSSIVEL, type DefAcao } from './tipos';
import { irGuardar } from './trabalho';

/** Somado ao número da estrada, quando é nela que se trabalha. */
const NA_VIA = 1 << 20;

/** Somado ao número do povo, quando se trabalha no chão da cidade dele. */
const NO_CHAO = 1 << 21;
const DO_CHAO = { terra: NIVELAR, rua: CALCAR, asfalto: ASFALTAR_RUA };

const trabalhoEm = (s: Simulacao, k: number): Trabalho | undefined =>
  k >= NO_CHAO
    ? DO_CHAO[chaoPorFazer(s, k - NO_CHAO) ?? ('nada' as 'rua')]
    : k >= NA_VIA
      ? s.vias[k - NA_VIA]?.feito < 1
        ? ABRIR_ESTRADA
        : s.vias[k - NA_VIA]?.melhora
          ? s.vias[k - NA_VIA].melhora === 'trilho'
            ? POR_TRILHO
            : ASFALTAR
          : undefined
      : k >= 0 && s.construcoes.ativo[k]
        ? lugarDe(s.construcoes.tipo[k])?.trabalho
        : undefined;

/** O lugar em que a pessoa trabalha: cada uma tem o seu, e às vezes olha outro. */
function escolher(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const l = s.lugaresDoGrupo[p.bando[i]] ?? [];
  // Quem ainda não tem outro trabalho vai abrir a cidade.
  if (s.grupos[p.bando[i]].tracado && (p.uid[i] % 4 === 1 || !l.length)) {
    const k = NO_CHAO + p.bando[i];
    if (serve(s, i, k)) return k;
  }
  if (s.vias.length && p.uid[i] % 3 === 0) {
    const v = viaEmObra(s, p.bando[i]);
    if (v >= 0 && serve(s, i, NA_VIA + v)) return NA_VIA + v;
  }
  if (!l.length) return -1;
  const dia = Math.floor(s.tempo / 600);
  for (const volta of [0, 1 + (dia % 3)]) {
    const k = l[(p.uid[i] + volta) % l.length];
    if (serve(s, i, k)) return k;
  }
  return -1;
}

function serve(s: Simulacao, i: number, k: number): boolean {
  const p = s.pessoas;
  const t = trabalhoEm(s, k);
  if (!t || p.idade[i] < t.idade) return false;
  if (k < NA_VIA && !p.sabe(i, lugarDe(s.construcoes.tipo[k])!.k)) return false;
  const c = s.construcoes;
  if (t.gasta.length || t.sai.que === 'material') {
    const d = deposito(s, p.bando[i]);
    if (d < 0 || t.gasta.some(([m, n]) => c.quantos(d, m) < n)) return false;
    if (t.sai.que === 'material' && c.quantos(d, t.sai.m) >= t.sai.teto) return false;
  }
  let n = 0;
  for (const j of s.membros[p.bando[i]])
    if (j !== i && p.acao[j] === Acao.Trabalhar && p.fase[j] !== Fase.Livre && p.alvoRecurso[j] === k) n++;
  return n < t.postos;
}

/** Vai até o seu posto: do lado da porta, um ao lado do outro. */
function irAoPosto(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const k = p.alvoRecurso[i];
  p.tarefa[i] = Tarefa.Trabalhar;
  if (k >= NO_CHAO) {
    const f = frenteNoChao(s, k - NO_CHAO, p.uid[i] % 20);
    return f ? irPara(s, i, f[0], f[1], 1) : terminar(s, i);
  }
  if (k >= NA_VIA) {
    // Cada um num lado e num ponto da frente de obra.
    const v = s.vias[k - NA_VIA];
    const n = p.uid[i] % 7;
    const [x, z, r] = frenteDaVia(v, (n % 4) * 1.3);
    const lado = n % 2 ? 1.5 : -1.5;
    return irPara(s, i, x + Math.cos(r) * lado * leste(z), z - Math.sin(r) * lado, 1);
  }
  const l = lugarDe(c.tipo[k])!;
  const lado = ((p.uid[i] % l.trabalho!.postos) - (l.trabalho!.postos - 1) / 2) * 1.1;
  const [frente, r] = [l.raio * 0.78 + 0.5, c.rot[k]];
  irPara(
    s,
    i,
    c.x[k] + (Math.sin(r) * frente + Math.cos(r) * lado) * leste(c.z[k]),
    c.z[k] + Math.cos(r) * frente - Math.sin(r) * lado,
    0.6,
  );
}

const perto = (s: Simulacao, i: number, raio: number): number[] => {
  const p = s.pessoas;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], raio, s.bufTemp);
  return Array.from(s.bufTemp.subarray(0, n)).filter(
    (j) => j !== i && p.vivo[j] && p.bando[j] === p.bando[i],
  );
};

/** O que sai do trabalho. Devolve verdadeiro se ficou algo nas mãos para guardar. */
function render(s: Simulacao, i: number, t: Trabalho): boolean {
  const p = s.pessoas;
  const { sai } = t;
  p.status[i] = Math.min(100, p.status[i] + 2);
  switch (sai.que) {
    case 'material':
      p.carga[i] = sai.m + 1;
      p.cargaQtd[i] = sai.n;
      return true;
    case 'comida': {
      const k = s.pilhaDoGrupo(p.bando[i], true);
      if (k >= 0) s.construcoes.valor[k] += sai.n;
      return false;
    }
    case 'saber':
      for (const j of perto(s, i, 14).slice(0, 8)) {
        if (p.idade[j] < 5) continue;
        const novos: number[] = [];
        for (let k = 0; k < N_CONHECIMENTOS; k++)
          if (p.sabe(i, k) && !p.sabe(j, k) && podeAprender(s, j, k)) novos.push(k);
        if (novos.length && s.rng.chance(0.25 + p.traco(j, T.Inteligencia) * 0.4)) {
          const k = novos[s.rng.inteiro(0, novos.length - 1)];
          s.aprenderConhecimento(j, k, `aprendeu ${CONHECIMENTOS[k].nome.toLowerCase()} com ${p.nomes[i]}`);
        }
      }
      p.sentido[i] = Math.min(100, p.sentido[i] + 10);
      return false;
    case 'cura':
      for (const j of s.membros[p.bando[i]])
        if (p.saude[j] < 75 && s.rng.chance(0.6)) {
          p.saude[j] = Math.min(100, p.saude[j] + 18);
          if (j !== i) p.ajustarRelacao(j, p.uid[i], 0.03, 0.05, 0.04);
        }
      return false;
    case 'fe':
      p.sentido[i] = Math.min(100, p.sentido[i] + 40);
      p.definirCrenca(i, C.Espiritos, Math.min(1, p.crenca(i, C.Espiritos) + 0.02));
      return false;
    case 'estrada':
      adiantarVia(s, s.vias[p.alvoRecurso[i] - NA_VIA], 1.6);
      return false;
    case 'chao':
      adiantarChao(s, p.bando[i], 1.8);
      return false;
    case 'alegria':
      for (const j of [i, ...perto(s, i, 12)]) {
        p.felicidade[j] = Math.min(1, p.felicidade[j] + 0.02);
        p.companhia[j] = Math.min(100, p.companhia[j] + 12);
      }
      return false;
  }
}

export const trabalharNoLugar: DefAcao = {
  nome: ['Indo trabalhar', 'Trabalhando'],
  chamar: (s, i, indo) => trabalhoEm(s, s.pessoas.alvoRecurso[i])?.nome[indo ? 0 : 1],
  idadeMin: 10,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (
      (!s.lugaresDoGrupo[p.bando[i]]?.length && !s.vias.length && !s.comRuas) ||
      p.carga[i] ||
      precisaParar(s, i)
    )
      return IMPOSSIVEL;
    if (!noAcampamento(s, i, raioDoPovo(s, p.bando[i]) + 40)) return IMPOSSIVEL;
    const t = trabalhoEm(s, escolher(s, i));
    if (!t) return IMPOSSIVEL;
    if (t.sai.que === 'fe') return t.nota + (1 - p.sentido[i] / 100) * 0.5 * (0.4 + p.traco(i, T.Fe));
    // Numa cidade, cada um vive do seu trabalho.
    return (
      t.nota +
      Math.min(0.12, (peso(s, p.bando[i]) - 1) * 0.05) +
      p.traco(i, T.Conscienciosidade) * 0.2 -
      p.traco(i, T.Preguica) * 0.15
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const k = escolher(s, i);
    const t = trabalhoEm(s, k);
    if (!t) return false;
    p.alvoRecurso[i] = k;
    const d = deposito(s, p.bando[i]);
    if (t.gasta.length)
      irBuscar(s, i, t.gasta[0][0], { tarefa: Tarefa.Pegar, x: c.x[d], z: c.z[d], k: d, custo: 0 });
    else irAoPosto(s, i);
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
    const k = p.alvoRecurso[i];
    const t = trabalhoEm(s, k);
    const d = deposito(s, p.bando[i]);
    const resto = t?.gasta.slice(1) ?? [];
    if (!t || resto.some(([m, n]) => c.quantos(d, m) < n))
      return void ((p.carga[i] && irGuardar(s, i)) || terminar(s, i));
    for (const [m, n] of resto) c.mexer(d, m, -n);
    c.mudouNaTela();
    if (k >= NO_CHAO) {
      const f = frenteNoChao(s, k - NO_CHAO, p.uid[i] % 20);
      if (f) p.rumo[i] = f[2] + (p.uid[i] % 2 ? -1.2 : 1.2);
      return fazerAqui(s, i, t.segundos);
    }
    if (k >= NA_VIA) {
      p.rumo[i] = frenteDaVia(s.vias[k - NA_VIA], 0)[2] + (p.uid[i] % 2 ? -1.2 : 1.2);
      return fazerAqui(s, i, t.segundos);
    }
    p.rumo[i] =
      t.sai.que === 'saber' || t.sai.que === 'alegria' ? c.rot[k] : rumoAte(p.x[i], p.z[i], c.x[k], c.z[k]);
    if (c.valor[k] === 0) c.mudouNaTela();
    c.valor[k] = Math.max(c.valor[k], t.segundos + 30);
    fazerAqui(s, i, t.segundos);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const t = trabalhoEm(s, p.alvoRecurso[i]);
    if (p.tarefa[i] === Tarefa.Pegar) {
      const r = colher(s, i, dt);
      if (r === 'fazendo') return;
      const n = t?.gasta[0]?.[1] ?? 0;
      if (r === 'falhou' || !t || p.cargaQtd[i] < n)
        return void ((p.carga[i] && irGuardar(s, i)) || terminar(s, i));
      c.mexer(p.fonte[i], t.gasta[0][0], p.cargaQtd[i] - n);
      p.cargaQtd[i] = n;
      return irAoPosto(s, i);
    }
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (p.tarefa[i] === Tarefa.Guardar) guardarCarga(s, i);
    else {
      p.carga[i] = p.cargaQtd[i] = 0;
      if (t && render(s, i, t) && irGuardar(s, i)) return;
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    if (s.pessoas.tarefa[i] === Tarefa.Guardar) return 'Vou deixar isto onde todos possam usar.';
    return trabalhoEm(s, s.pessoas.alvoRecurso[i])?.pensa[indo ? 0 : 1] ?? 'Tenho trabalho a fazer.';
  },
};
