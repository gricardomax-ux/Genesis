/**
 * Como um costume nasce, passa de um para o outro, é recusado ou se perde. Quem começa é sempre alguém
 * a quem a situação pediu aquilo (ver ia/acoes/costumes.ts); aqui fica o que acontece depois. As mesmas
 * contas valem para quem vive por inteiro e para os povos distantes (ver multidao/costumes.ts).
 */
import { DIAS_POR_ANO, SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../../shared/calendario';
import {
  BASE_COSTUME,
  BENS,
  Bem,
  Co,
  CONTAS,
  COSTUMES,
  DE_METAL,
  N_COSTUMES,
  N_FEITOS,
  N_PRONTOS,
  nomeDoOficio,
} from '../../shared/costumes';
import { type Rng } from '../../shared/rng';
import { N_TRACOS, T } from '../pessoas/tracos';
import type { Simulacao } from '../simulacao';
import { type Grupo, nomeCom } from '../social/grupos';
import { K } from './conhecimentos';

const ANO = SEGUNDOS_POR_ANO;
const DIA = SEGUNDOS_POR_DIA;

/** O que é preciso saber para fazer cada bem. */
export const SABER_DO_BEM: K[] = [K.Ferramenta, K.Ceramica, K.Cesto, K.Roupa, K.Cobre, K.Ferramenta];

/** Quantos anos um costume aguenta sem ninguém praticar, antes de começar a ser esquecido. */
const AGUENTA = [2, 2, 3, 3, 1e9, 20, 3, 6, 2, 2, 2, 3, 4, 8, 6, 4, 10];

/** Quantas vezes por ano quem tem cabeça para isso sente vontade de tentar cada costume. */
export const VONTADE = [
  0.08, 0.035, 0.03, 0.03, 0.02, 0.03, 0.03, 0.04, 0.035, 0.03, 0.06, 0.03, 0.04, 0.04, 0.03, 0.03, 0.03,
];
/** O quanto o costume precisa ser do jeito de quem o inventa, e o quanto essa pessoa precisa criar. */
export const GOSTO = 0.57;
export const CRIA = 1.05;

/** Parte dos adultos que faz de um hábito um costume do povo, e abaixo da qual deixa de ser. */
const VIROU = 0.5;
const DEIXOU = 0.15;

/** O quanto um costume é do jeito de alguém: 0 detesta, 1 adora. */
export function jeito(traco: (t: number) => number, co: number): number {
  const { puxa, freia } = COSTUMES[co];
  const v = 0.5 + ((traco(puxa[0]) + traco(puxa[1]) - traco(freia[0]) - traco(freia[1])) / 2) * 0.9;
  return Math.max(0, Math.min(1, v));
}
export const jeitoDe = (s: Simulacao, i: number, co: number): number =>
  jeito((t) => s.pessoas.traco(i, t), co);

export const segue = (s: Simulacao, i: number, co: Co): boolean => (s.pessoas.segue[i] & (1 << co)) !== 0;
export const recusa = (s: Simulacao, i: number, co: Co): boolean => (s.pessoas.recusa[i] & (1 << co)) !== 0;

/** Já conhece tudo de que este costume depende (mesmo que não goste). */
const entende = (sabe: number, co: number) => COSTUMES[co].requer.every((r) => sabe & (1 << r));
/** Pratica tudo de que este costume depende: só assim alguém o inventa. */
export const pronto = (s: Simulacao, i: number, co: Co): boolean => entende(s.pessoas.segue[i], co);

/** Anda com vontade de tentar um costume que ninguém lhe mostrou. */
export const ousa = (s: Simulacao, i: number, co: Co): boolean => s.pessoas.vontade[i] === co + 1;

/** O quanto o povo g pratica um costume (parte dos adultos). */
export const quantoSeguem = (g: Grupo, co: Co): number => g.seguem[co] ?? 0;

/** Alguém do povo praticou o costume: ele segue vivo. */
export function praticar(s: Simulacao, g: number, co: Co): void {
  const grupo = s.grupos[g];
  if (grupo && s.tempo - (grupo.usos[co] ?? -1e9) > DIA) grupo.usos = { ...grupo.usos, [co]: s.tempo };
}

/** Quem ouve ou vê um costume decide: adota, recusa, ou ainda não sabe. */
function decidir(rng: Rng, gosto: number, parte: number, conformismo: number): 0 | 1 | -1 {
  const v = gosto + (parte - 0.3) * conformismo * 0.45 + rng.normal() * 0.09;
  return v > 0.47 ? 1 : v < 0.36 ? -1 : 0;
}

/** A pessoa i passa a seguir o costume. `como` conta de onde veio ("aprendeu com Ana"). */
export function adotar(s: Simulacao, i: number, co: Co, como: string, inventou = false): boolean {
  const p = s.pessoas;
  const bit = 1 << co;
  if (p.segue[i] & bit) return false;
  p.segue[i] |= bit;
  p.recusa[i] &= ~bit;
  p.vontade[i] = 0;
  const nome = COSTUMES[co].nome;
  p.registrar(i, `${s.dataCurta()}: ${como} (${nome.toLowerCase()}).`);
  const g = s.grupos[p.bando[i]];
  const novo = s.anotarNaLinha(BASE_COSTUME + co, i);
  if (novo)
    s.evento(
      'costume',
      `${p.nomes[i]}, ${nomeCom(g, 'do')}, ${como}. ${novo === 'redescoberta' ? 'Ninguém mais fazia isso.' : 'Ninguém tinha feito isso antes.'}`,
      [p.uid[i]],
    );
  else s.eventoPessoal(i, 'costume', `${p.nomes[i]} ${como} (${nome.toLowerCase()}).`);
  if (inventou) {
    praticar(s, g.id, co);
    p.status[i] = Math.min(100, p.status[i] + 8);
  }
  return true;
}

export function recusar(s: Simulacao, i: number, co: Co): void {
  const p = s.pessoas;
  p.segue[i] &= ~(1 << co);
  p.recusa[i] |= 1 << co;
}

/** A pessoa i vê de perto alguém praticando o costume. `peso` é o quanto aquilo a tocou. */
export function mostrar(s: Simulacao, i: number, co: Co, de: string, peso = 0): void {
  const p = s.pessoas;
  const bit = 1 << co;
  if (p.segue[i] & bit || p.idade[i] < 8 || !entende(p.segue[i] | p.recusa[i], co)) return;
  // Quem já disse não só volta atrás se aquilo mexer mesmo com a pessoa.
  if (p.recusa[i] & bit && peso < 0.1) return;
  const parte = quantoSeguem(s.grupos[p.bando[i]], co);
  const d = decidir(s.rng, jeitoDe(s, i, co) + peso, parte, p.traco(i, T.Conformismo));
  if (d > 0) adotar(s, i, co, `aprendeu com ${de}`);
  else if (d < 0) recusar(s, i, co);
}

/** Um costume qualquer que `de` segue passa, ou não, para `para`. */
export function passarCostume(s: Simulacao, de: number, para: number, peso = 0): void {
  const p = s.pessoas;
  const novos = p.segue[de] & ~p.segue[para];
  if (!novos) return;
  const l: number[] = [];
  for (let c = 0; c < N_COSTUMES; c++) if (novos & (1 << c)) l.push(c);
  mostrar(s, para, l[s.rng.inteiro(0, l.length - 1)], p.nomes[de], peso);
}

/** Um povo, visto só pelo que importa aos costumes. */
export interface Gente {
  quem: number[];
  segue: Uint32Array;
  recusa: Uint32Array;
  idade(q: number): number;
  jeito(q: number, co: number): number;
  conformismo(q: number): number;
}

/** Parte dos adultos que segue cada costume. */
export function contarCostumes(g: Gente): number[] {
  const n = new Array<number>(N_COSTUMES).fill(0);
  let adultos = 0;
  for (const q of g.quem) {
    if (g.idade(q) < 12) continue;
    adultos++;
    const b = g.segue[q];
    if (b) for (let c = 0; c < N_COSTUMES; c++) if (b & (1 << c)) n[c]++;
  }
  return n.map((v) => v / Math.max(1, adultos));
}

/** Passa o tempo (em anos): uns copiam, uns recusam, uns mudam de ideia, e o que ninguém faz se esquece. */
export function espalhar(s: Simulacao, grupo: Grupo, g: Gente, anos: number): void {
  const { rng } = s;
  const parte = contarCostumes(g);
  let usados = 0;
  let algum = 0;
  for (let c = 0; c < N_COSTUMES; c++) {
    if (!parte[c]) {
      // Morreu aqui: se um dia voltar, começa a contar de novo.
      if (grupo.usos[c] !== undefined) {
        grupo.usos = { ...grupo.usos };
        delete grupo.usos[c];
      }
      continue;
    }
    algum |= 1 << c;
    if (s.tempo - (grupo.usos[c] ?? s.tempo) < AGUENTA[c] * ANO) usados |= 1 << c;
    if (grupo.usos[c] === undefined) praticar(s, grupo.id, c);
  }
  grupo.seguem = parte;
  if (!algum) return;
  for (const q of g.quem) {
    if (g.idade(q) < 8) continue;
    for (let c = 0; c < N_COSTUMES; c++) {
      const bit = 1 << c;
      if (!(algum & bit)) continue;
      const f = parte[c];
      if (g.segue[q] & bit) {
        if (!(usados & bit) && rng.chance(0.3 * anos)) g.segue[q] &= ~bit;
      } else if (!(usados & bit)) {
        // Ninguém mais faz: não há o que copiar.
        continue;
      } else if (g.recusa[q] & bit) {
        // Todo mundo faz: um dia o mais cabeça-dura experimenta. Ou não.
        if (rng.chance(0.12 * f * f * g.conformismo(q) * anos)) {
          g.recusa[q] &= ~bit;
          g.segue[q] |= bit;
        }
      } else if (rng.chance(1.2 * f * anos) && entende(g.segue[q] | g.recusa[q], c)) {
        const d = decidir(rng, g.jeito(q, c), f, g.conformismo(q));
        if (d > 0) g.segue[q] |= bit;
        else if (d < 0) g.recusa[q] |= bit;
      }
    }
  }
}

/** Tem cabeça para começar algo que ninguém faz. */
const cria = (s: Simulacao, i: number) =>
  s.pessoas.traco(i, T.Criatividade) + s.pessoas.traco(i, T.Abertura) > CRIA;

const contarBits = (b: number) => {
  let n = 0;
  for (; b; b &= b - 1) n++;
  return n;
};

/** Costumes do povo que estas pessoas recusam: destoar junto aproxima. */
export function recusamJuntos(s: Simulacao, i: number, j: number): number {
  const p = s.pessoas;
  return contarBits(p.recusa[i] & p.recusa[j] & s.grupos[p.bando[i]].costumes);
}

/** Uma vez por dia, para quem vive por inteiro. */
export function costumesDiarios(s: Simulacao): void {
  const p = s.pessoas;
  const gente: Gente = {
    quem: [],
    segue: p.segue,
    recusa: p.recusa,
    idade: (q) => p.idade[q],
    jeito: (q, c) => jeitoDe(s, q, c),
    conformismo: (q) => p.traco(q, T.Conformismo),
  };
  for (const g of s.gruposCheios) {
    gente.quem = s.membros[g.id];
    espalhar(s, g, gente, DIA / ANO);
    virarCostume(s, g, true);
    g.vendem = 0;
    for (const i of [...gente.quem]) {
      if (!p.vivo[i]) continue;
      if (p.oficio[i]) g.vendem |= 1 << (p.oficio[i] - 1);
      const contra = contarBits(p.recusa[i] & g.costumes);
      if (contra) p.dissidencia[i] = Math.min(1, p.dissidencia[i] + contra * 0.09);
      gastar(s, i);
      cobrar(s, i);
      if (p.idade[i] >= 16) impulsos(s, g, i);
      viverDoOficio(s, i);
    }
  }
}

/** Anota o que já é, ou deixou de ser, costume do povo inteiro. */
export function virarCostume(s: Simulacao, g: Grupo, contar: boolean): void {
  for (let c = 0; c < N_COSTUMES; c++) {
    const f = g.seguem[c] ?? 0;
    const bit = 1 << c;
    if (!(g.costumes & bit) && f >= VIROU) {
      g.costumes |= bit;
      if (contar && s.tamanho(g.id) >= 8)
        s.evento('costume', `Virou costume ${nomeCom(g, 'no')}: ${COSTUMES[c].nome.toLowerCase()}.`, []);
    } else if (g.costumes & bit && f < DEIXOU) {
      g.costumes &= ~bit;
      if (contar)
        s.evento(
          'costume',
          `Quase ninguém ${nomeCom(g, 'no')} segue mais o costume: ${COSTUMES[c].nome.toLowerCase()}.`,
          [],
        );
    }
  }
}

/** O que a pessoa tem gasta com o uso; o que vendeu há muito tempo deixa de contar. */
function gastar(s: Simulacao, i: number): void {
  const p = s.pessoas;
  for (let b = i * N_FEITOS; b < (i + 1) * N_FEITOS; b++)
    if (p.posses[b] > 0) p.posses[b] = Math.max(0, p.posses[b] - DIA / ANO);
  p.vendas[i] *= 0.985;
}

/** Passou da hora de pagar: quem emprestou desconfia, ou aprende a anotar. */
function cobrar(s: Simulacao, i: number): void {
  const p = s.pessoas;
  if (!p.deve[i]) return;
  const j = p.indiceDoUid(p.deveA[i]);
  if (j < 0) {
    // Mudou-se, morreu, vive longe: ninguém mais cobra.
    if (s.tempo > p.deveAte[i]) p.deve[i] = p.deveA[i] = 0;
    return;
  }
  if (s.tempo < p.deveAte[i]) return;
  const g = s.grupos[p.bando[j]];
  p.ajustarRelacao(j, p.uid[i], -0.1, -0.2, -0.05);
  if (segue(s, j, Co.Marca)) {
    // Está riscado no osso: não dá para dizer que não lembra.
    praticar(s, g.id, Co.Marca);
    p.deveAte[i] = s.tempo + 12 * DIA;
    p.status[i] = Math.max(0, p.status[i] - 8);
    return;
  }
  p.lembrar(j, {
    tipo: 'divida',
    texto: `${p.nomes[i]} nunca me pagou o que devia.`,
    uid: p.uid[i],
    forca: 0.7,
    tempo: s.tempo,
  });
  p.registrar(i, `${s.dataCurta()}: não pagou o que devia a ${p.nomes[j]}.`);
  p.deve[i] = p.deveA[i] = 0;
  if (
    !segue(s, j, Co.Marca) &&
    pronto(s, j, Co.Marca) &&
    cria(s, j) &&
    s.rng.chance(jeitoDe(s, j, Co.Marca) * 0.3)
  ) {
    adotar(
      s,
      j,
      Co.Marca,
      `cansou de ser ${p.sexo[j] ? 'enganado' : 'enganada'} e riscou num osso o que cada um deve`,
      true,
    );
    s.balao(p.uid[j], 'Agora risco aqui. Ninguém mais esquece.');
  } else if (jeitoDe(s, j, Co.Fiado) < 0.5 && s.rng.chance(0.5)) recusar(s, j, Co.Fiado);
}

/** A festa do povo passa a ser todo ano neste dia. */
export function marcarFesta(s: Simulacao, g: Grupo): void {
  g.festa = diaDoAno(s);
  g.festaAte = s.tempo + DIA * 0.7;
  praticar(s, g.id, Co.Festa);
}
const diaDoAno = (s: Simulacao) => Math.floor(s.tempo / DIA) % DIAS_POR_ANO;

/** Hoje é dia de festa, ou alguém acabou de se casar. */
export const emFesta = (s: Simulacao, g: Grupo): boolean =>
  s.tempo < g.festaAte || (g.festa >= 0 && quantoSeguem(g, Co.Festa) > 0.05 && diaDoAno(s) === g.festa);

/** Dois que passaram a viver juntos: se é do jeito deles, prometem isso na frente de todos. */
export function casar(s: Simulacao, i: number, j: number): void {
  const p = s.pessoas;
  const quem = [i, j].find((q) => segue(s, q, Co.Casamento) || ousa(s, q, Co.Casamento));
  if (quem === undefined || recusa(s, quem === i ? j : i, Co.Casamento)) return;
  const outro = quem === i ? j : i;
  const g = s.grupos[p.bando[quem]];
  if (!segue(s, quem, Co.Casamento))
    adotar(s, quem, Co.Casamento, `prometeu na frente de todos viver com ${p.nomes[outro]}`, true);
  adotar(s, outro, Co.Casamento, `casou com ${p.nomes[quem]} na frente de todos`);
  praticar(s, g.id, Co.Casamento);
  g.festaAte = Math.max(g.festaAte, s.tempo + DIA * 0.7);
  p.ajustarRelacao(i, p.uid[j], 0.2, 0.1, 0.2);
  p.ajustarRelacao(j, p.uid[i], 0.2, 0.1, 0.2);
  s.eventoPessoal(quem, 'casal', `${p.nomes[i]} e ${p.nomes[j]} se casaram, e o povo todo foi ver.`);
}

/** O que nasce de uma situação que dura, e não de um encontro. */
function impulsos(s: Simulacao, g: Grupo, i: number): void {
  const p = s.pessoas;
  const { rng } = s;
  if (p.vontade[i] && rng.chance(0.08)) p.vontade[i] = 0;
  if (!p.vontade[i]) {
    // Só quem tem mais criatividade se arrisca com uma coisa que ninguém faz.
    const co = rng.inteiro(0, N_COSTUMES - 1);
    if (
      rng.chance((VONTADE[co] * N_COSTUMES * DIA) / ANO) &&
      !((p.segue[i] | p.recusa[i]) & (1 << co)) &&
      pronto(s, i, co) &&
      cria(s, i) &&
      jeitoDe(s, i, co) > GOSTO
    )
      p.vontade[i] = co + 1;
  }
  // Quem planta, guarda ou foi roubado quer que se saiba de quem é cada coisa.
  if (ousa(s, i, Co.Meu) && rng.chance(0.1)) {
    const roubado = p.memorias[i].some((m) => m.tipo === 'roubou');
    if (roubado || g.aldeia) {
      const foi = p.sexo[i] ? 'foi roubado' : 'foi roubada';
      adotar(
        s,
        i,
        Co.Meu,
        `${roubado ? `${foi} e` : 'cansou de dividir tudo e'} disse a todos o que era seu`,
        true,
      );
      s.balao(p.uid[i], 'Isto aqui é meu. Que fique dito.');
    }
  }
  if (
    ousa(s, i, Co.Heranca) &&
    p.idade[i] > 30 &&
    p.filhos[i].some((u) => p.indiceDoUid(u) >= 0) &&
    p.contas[i] + estoqueTotal(s, i) * 3 + (p.oficio[i] ? 3 : 0) >= 3
  ) {
    adotar(s, i, Co.Heranca, 'decidiu que o que é seu vai ficar para os filhos', true);
    s.balao(p.uid[i], 'Quando eu me for, isto fica para os meus filhos.');
  }
  if (
    ousa(s, i, Co.Festa) &&
    p.comida[i] > 50 &&
    s.membros[g.id].length >= 8 &&
    s.fogueiraDoGrupo(g.id) >= 0 &&
    rng.chance(0.15)
  ) {
    adotar(s, i, Co.Festa, 'chamou todos para dançar em volta do fogo e disse: todo ano, neste dia', true);
    marcarFesta(s, g);
    s.balao(p.uid[i], 'Hoje ninguém trabalha. Hoje a gente dança!');
  }
  // Uma briga feia, ou uma guerra, faz pensar se não era melhor ter conversado antes.
  if (
    ousa(s, i, Co.Conselho) &&
    g.lideranca &&
    p.idade[i] > 25 &&
    s.membros[g.id].length >= 10 &&
    rng.chance(0.08)
  ) {
    adotar(s, i, Co.Conselho, 'juntou os mais ouvidos para decidirem em conjunto', true);
    s.balao(p.uid[i], 'Antes de resolver, vamos ouvir todos.');
  }
  if (ousa(s, i, Co.Moeda) && p.sabe(i, K.Cobre) && p.contas[i] > 0 && rng.chance(0.1)) {
    adotar(s, i, Co.Moeda, 'bateu pedacinhos de cobre todos iguais para pagar com eles', true);
    s.balao(p.uid[i], 'Todas do mesmo peso. Pode conferir.');
  }
  if (g.moeda !== DE_METAL && quantoSeguem(g, Co.Moeda) > 0.3) g.moeda = DE_METAL;
  // Fome e teimosia: quem não aceitava dinheiro às vezes acaba cedendo, e muda um pouco por dentro.
  if (
    recusa(s, i, Co.Dinheiro) &&
    p.comida[i] < 25 &&
    quantoSeguem(g, Co.Dinheiro) > 0.4 &&
    rng.chance(0.12)
  ) {
    const o = i * N_TRACOS;
    p.tracos[o + T.Teimosia] = Math.max(0, p.tracos[o + T.Teimosia] - 0.05);
    p.tracos[o + T.Conformismo] = Math.min(1, p.tracos[o + T.Conformismo] + 0.05);
    adotar(s, i, Co.Dinheiro, 'passou fome e acabou aceitando pagar como os outros');
  }
}

export function estoqueTotal(s: Simulacao, i: number): number {
  const { estoque } = s.pessoas;
  let n = 0;
  for (let b = i * N_PRONTOS; b < (i + 1) * N_PRONTOS; b++) n += estoque[b];
  return n;
}

/** Começa a viver de fazer uma coisa. */
export function tomarOficio(s: Simulacao, i: number, b: Bem): void {
  const p = s.pessoas;
  p.oficio[i] = b + 1;
  praticar(s, p.bando[i], Co.Oficio);
  const nome = nomeDoOficio(b, p.sexo[i] === 0).toLowerCase();
  p.registrar(i, `${s.dataCurta()}: passou a viver do que faz: ${nome}.`);
  s.eventoPessoal(i, 'costume', `${p.nomes[i]} passou a viver do que faz: ${nome}.`);
}

/** Aprendizes, e quem desiste do ofício porque ninguém quer o que faz. */
function viverDoOficio(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const { rng } = s;
  const m = p.mestre[i] ? p.indiceDoUid(p.mestre[i]) : -1;
  if (p.mestre[i]) {
    if (m < 0 || p.bando[m] !== p.bando[i] || !p.oficio[m]) p.mestre[i] = 0;
    else {
      const b = p.oficio[m] - 1;
      const [a, q] = [i * N_FEITOS + b, m * N_FEITOS + b];
      if (p.pratica[a] < p.pratica[q] * 0.9)
        p.pratica[a] += 0.004 * (0.5 + p.traco(i, T.Inteligencia) + p.traco(i, T.Paciencia) * 0.5);
      const k = SABER_DO_BEM[b];
      if (!p.sabe(i, k) && rng.chance(0.06))
        s.aprenderConhecimento(i, k, `aprendeu o ofício com ${p.nomes[m]}`);
      if (p.idade[i] >= 16) {
        p.mestre[i] = 0;
        if (!p.oficio[i] && p.sabe(i, k) && segue(s, i, Co.Oficio) && jeitoDe(s, i, Co.Oficio) > 0.42)
          tomarOficio(s, i, b);
      }
    }
    return;
  }
  if (!p.oficio[i]) return;
  praticar(s, p.bando[i], Co.Oficio);
  if (p.vendas[i] < 0.4 && rng.chance(0.03)) {
    p.registrar(i, `${s.dataCurta()}: ninguém queria o que fazia. Voltou a buscar a própria comida.`);
    p.oficio[i] = 0;
    return;
  }
  // Quem vai ficando velho, ou não dá conta dos pedidos, chama alguém novo para aprender.
  const chama = segue(s, i, Co.Aprendiz);
  if (chama ? !rng.chance(0.05) : !ousa(s, i, Co.Aprendiz)) return;
  const jovem = s.membros[p.bando[i]].filter(
    (j) =>
      p.vivo[j] &&
      p.idade[j] >= 8 &&
      p.idade[j] < 15 &&
      !p.mestre[j] &&
      (p.ehFamilia(i, p.uid[j]) || p.afeto(j, p.uid[i]) > 0.05),
  );
  if (!jovem.length || s.membros[p.bando[i]].some((j) => p.mestre[j] === p.uid[i])) return;
  const j = jovem.reduce((a, b) =>
    p.traco(b, T.Curiosidade) + p.traco(b, T.Paciencia) > p.traco(a, T.Curiosidade) + p.traco(a, T.Paciencia)
      ? b
      : a,
  );
  p.mestre[j] = p.uid[i];
  praticar(s, p.bando[i], Co.Aprendiz);
  if (!chama) {
    adotar(s, i, Co.Aprendiz, `chamou ${p.nomes[j]} para aprender o que sabe fazer`, true);
    s.balao(p.uid[i], `${p.nomes[j]}, senta aqui. Vou te mostrar como se faz.`);
  }
  p.registrar(j, `${s.dataCurta()}: virou aprendiz de ${p.nomes[i]}.`);
  p.ajustarRelacao(j, p.uid[i], 0.1, 0.15, 0.2);
}

/** Morreu: o que era dela vai para os filhos, se é costume; se não, vai com ela. */
export function repartir(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const tem = p.contas[i] + estoqueTotal(s, i);
  if (!tem || !g) return;
  if (segue(s, i, Co.Heranca) || quantoSeguem(g, Co.Heranca) > 0.5) {
    const l = [...p.filhos[i], p.parceiro[i]].map((u) => p.indiceDoUid(u)).filter((j) => j >= 0 && j !== i);
    if (l.length) {
      l.forEach((j, n) => {
        p.contas[j] += Math.floor(p.contas[i] / l.length) + (n < p.contas[i] % l.length ? 1 : 0);
        p.registrar(j, `${s.dataCurta()}: ficou com o que era de ${p.nomes[i]}.`);
      });
      const j = l[0];
      for (let b = 0; b < N_PRONTOS; b++)
        p.estoque[j * N_PRONTOS + b] = Math.min(
          9,
          p.estoque[j * N_PRONTOS + b] + p.estoque[i * N_PRONTOS + b],
        );
      praticar(s, g.id, Co.Heranca);
    }
  }
  p.contas[i] = 0;
  p.estoque.fill(0, i * N_PRONTOS, (i + 1) * N_PRONTOS);
}

/** O que falta para este costume: o primeiro da corrente que a pessoa ainda não segue. */
function primeiroPasso(sabe: number, co: Co): Co {
  for (const r of COSTUMES[co].requer) if (!(sabe & (1 << r))) return primeiroPasso(sabe, r);
  return co;
}

/** Uma voz (ou uma ideia forte) dá vontade de tentar um costume: começa pelo que vem antes dele. */
export function inspirar(s: Simulacao, i: number, co: Co): void {
  const p = s.pessoas;
  if (p.segue[i] & (1 << co) || p.idade[i] < 14) return;
  const passo = primeiroPasso(p.segue[i], co);
  p.recusa[i] &= ~(1 << passo);
  p.vontade[i] = passo + 1;
}

/** Mundos de antes dos costumes: quem já trocava com os vizinhos continua sabendo trocar. */
export function costumesDeAntes(s: Simulacao): void {
  const p = s.pessoas;
  const m = s.multidao;
  const trocam = new Set<number>();
  for (const [chave, h] of s.trocas) if (h.n) for (const g of chave.split(':')) trocam.add(+g);
  const bits = (1 << Co.Presente) | (1 << Co.Troca);
  for (let i = 0; i < p.usados; i++)
    if (p.vivo[i] && p.idade[i] >= 12 && trocam.has(p.bando[i])) p.segue[i] |= bits;
  for (let q = 0; q < m.usados; q++)
    if (m.uid[q] && s.tempo - m.nasc[q] > 12 * ANO && trocam.has(m.grupo[q])) m.segue[q] |= bits;
  // Já era assim: não é notícia.
  for (const g of trocam) if (s.grupos[g]) s.grupos[g].costumes |= bits;
  if (trocam.size) for (const co of [Co.Presente, Co.Troca]) s.jaExistia(BASE_COSTUME + co);
}

/** "3 potes e 5 conchas": o que a pessoa tem para trocar. */
export function oQueTem(s: Simulacao, i: number, contas: { uma: string; varias: string }): string[] {
  const p = s.pessoas;
  const l: string[] = [];
  for (let b = 0; b < N_PRONTOS; b++) {
    const n = p.estoque[i * N_PRONTOS + b];
    if (n) l.push(n === 1 ? BENS[b].um.replace(/^uma? /, '1 ') : `${n} ${BENS[b].varios}`);
  }
  if (p.contas[i]) l.push(p.contas[i] === 1 ? `1 ${contas.uma}` : `${p.contas[i]} ${contas.varias}`);
  return l;
}

/** O que o painel mostra dos costumes de alguém. */
export function costumesDe(s: Simulacao, i: number) {
  const p = s.pessoas;
  const contas = CONTAS[Math.max(0, s.grupos[p.bando[i]]?.moeda ?? 0)];
  const lista = (b: number) => COSTUMES.filter((_, c) => b & (1 << c));
  return {
    oficio: p.oficio[i] ? nomeDoOficio(p.oficio[i] - 1, p.sexo[i] === 0) : '',
    mestre: p.mestre[i] ? s.nomeConhecido(p.mestre[i]) : '',
    tem: oQueTem(s, i, contas),
    divida: p.deve[i] ? s.nomeConhecido(p.deveA[i]) : '',
    costumes: {
      segue: lista(p.segue[i]).map((c) => c.nome),
      recusa: lista(p.recusa[i]).map((c) => ({ nome: c.nome, motivo: c.recusa })),
    },
  };
}

/** O que a tela conta dos costumes de um povo. */
export function costumesDoPovo(s: Simulacao, g: Grupo) {
  const { pessoas: p, multidao: m } = s;
  const n = new Array<number>(N_FEITOS).fill(0);
  const contar = (oficio: number) => oficio && n[oficio - 1]++;
  for (const i of s.membros[g.id]) contar(p.oficio[i]);
  for (const q of m.resumos.get(g.id)?.gente ?? []) contar(m.oficio[q]);
  return {
    costumes: COSTUMES.filter((_, c) => g.costumes & (1 << c)).map((c) => c.nome),
    moeda: g.costumes & (1 << Co.Dinheiro) ? CONTAS[Math.max(0, g.moeda)].varias : '',
    oficios: n
      .map((v, b) => (v ? `${v} ${v === 1 ? 'vive' : 'vivem'} de ${FAZER[b]}` : ''))
      .filter(Boolean)
      .join(' · '),
  };
}
const FAZER = [
  'fazer ferramentas',
  'fazer potes',
  'trançar cestos',
  'costurar',
  'trabalhar o cobre',
  'fazer contas',
];
