import { dist, leste } from '../mundo/geo';
import type { Modelo } from '../planejar';
import type { Simulacao } from '../simulacao';
import type { Tracado } from '../mundo/urbe';
import type { Campo } from '../mundo/campo-fluxo';
import { C } from '../cultura/crencas';
import type { Efeitos } from '../cultura/invencoes';
import { T } from '../pessoas/tracos';

/** Um grupo (bando/tribo) com acampamento, líder e alianças. */
export interface Grupo {
  id: number;
  nome: string;
  /** uid do líder (0 = sem líder). */
  lider: number;
  x: number;
  z: number;
  /** Caminho até o acampamento a partir de qualquer ponto. */
  campo: Campo | null;
  ativo: boolean;
  aliados: number[];
  fundado: number;
  /** Cor do grupo para a camada "por grupo" (RGB 0 a 1). */
  cor: [number, number, number];
  /** Último tempo em que alguém saiu para fundar outro grupo (evita divisões em cascata). */
  ultimaDivisao: number;
  /** O grupo já conhece a ideia de ter um líder (quando o líder morre, escolhem outro). */
  lideranca: boolean;
  /** Para que o bando se uniu (índice em OBJETIVOS), ou -1. */
  objetivo: number;
  /** Vive em casas firmes, da roça ou da criação, sem sair do lugar. */
  aldeia: boolean;
  aldeiaDesde: number;
  /** Quando saiu para atacar alguém e quando foi atacado pela última vez. */
  ultimoAtaque: number;
  ataqueSofrido: number;
  /** Até quando duram os potes de barro recebidos em troca. */
  potesAte: number;
  /** Misturas que este povo já testou (ver cultura/experimentos.ts), da mais velha à mais nova. */
  provas: number[];
  /** Quantos erros este povo já viu ao tentar cada conhecimento: quem tenta depois não os repete. */
  errosVistos: Record<number, number>;
  /** Coisas que alguém daqui inventou e o jogo não conhece, com o que se viu. */
  inventos: string[];
  modelos: Record<number, Modelo>;
  /** Costumes do povo, um por bit; parte dos adultos que segue cada um; e quando cada um foi praticado. */
  costumes: number;
  seguem: number[];
  usos: Record<number, number>;
  /** De que são as contas daqui (índice em CONTAS), ou -1 se ninguém fez nenhuma. */
  moeda: number;
  /** Bens que alguém daqui faz para trocar, um por bit. */
  vendem: number;
  /** Povo onde acontece a feira de que este participa, ou -1. */
  feira: number;
  ultimaAula: number;
  /** Dia do ano em que o povo faz festa, ou -1; e até quando dura uma festa fora de hora (casamento). */
  festa: number;
  festaAte: number;
  /** Gente da cidade que é só contada, além das pessoas acompanhadas uma a uma (ver cidade.ts). */
  fora: number;
  /** As ruas da cidade, se o povo já fez alguma. */
  tracado: Tracado | null;
  /** O que o saber do povo muda na vida dele. */
  avanco: Required<Efeitos> | null;
}

/** Campos novos de um grupo, com o valor de quem nunca viveu nada disso (serve para mundos antigos). */
export const GRUPO_NOVO = {
  aldeia: false,
  aldeiaDesde: 0,
  ultimoAtaque: -1e9,
  ataqueSofrido: -1e9,
  potesAte: 0,
  provas: [] as number[],
  errosVistos: {} as Record<number, number>,
  inventos: [] as string[],
  /** Como este povo costuma fazer cada construção (chave: tipo). */
  modelos: {} as Record<number, Modelo>,
  costumes: 0,
  seguem: [] as number[],
  usos: {} as Record<number, number>,
  moeda: -1,
  vendem: 0,
  feira: -1,
  ultimaAula: -1e9,
  festa: -1,
  festaAte: 0,
  fora: 0,
  tracado: null as Tracado | null,
  avanco: null as Required<Efeitos> | null,
};

/** Nome do grupo com o artigo certo ("do Bando de Ana", "da Família de Beto"). */
export function nomeCom(g: { nome: string }, forma: 'o' | 'O' | 'do' | 'no' | 'ao'): string {
  const fem = /^(Família|Tribo|Aldeia|Vila|Cidade|Metrópole)/.test(g.nome);
  const artigos = { o: ['o', 'a'], O: ['O', 'A'], do: ['do', 'da'], no: ['no', 'na'], ao: ['ao', 'à'] }[
    forma
  ];
  return `${artigos[fem ? 1 : 0]} ${g.nome}`;
}

/** Motivos para unir famílias num bando (o objetivo do bando). */
export const OBJETIVOS = ['caçar juntos', 'se proteger', 'ninguém passar fome', 'enfrentar o frio'] as const;

/** Caminho até o acampamento, calculado só quando alguém precisa (são muitas famílias). */
export function campoDoGrupo(s: Simulacao, g: number): Campo | null {
  const grupo = s.grupos[g];
  if (!grupo || !grupo.ativo) return null;
  if (!grupo.campo) grupo.campo = s.criarCampo(grupo.x, grupo.z);
  return grupo.campo;
}

/** Paleta de cores bem distintas para os grupos. */
/**
 * Cor de cada povo (marca o líder de longe): matizes espalhados pelo ângulo de ouro,
 * para que grupos vizinhos quase nunca tenham cores parecidas.
 */
export function corDoGrupo(id: number): [number, number, number] {
  const h = (id * 0.618034 + 0.08) % 1;
  const sat = id % 2 === 0 ? 0.85 : 0.65;
  const luz = id % 3 === 0 ? 0.55 : 0.62;
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = sat * Math.min(luz, 1 - luz);
    return luz - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

export function criarGrupo(s: Simulacao, nome: string, x: number, z: number): number {
  const id = s.grupos.length;
  s.grupos.push({
    id,
    nome,
    lider: 0,
    x,
    z,
    campo: null,
    ativo: true,
    aliados: [],
    fundado: s.tempo,
    cor: corDoGrupo(id),
    ultimaDivisao: s.tempo,
    lideranca: false,
    objetivo: -1,
    ...GRUPO_NOVO,
  });
  s.membros.push([]);
  s.versaoGrupos++;
  return id;
}

/** O povo g não existe mais (acabou, ou se juntou a outro). */
export function acabarGrupo(s: Simulacao, g: number): void {
  const grupo = s.grupos[g];
  grupo.ativo = false;
  grupo.lider = 0;
  grupo.campo = null;
  for (const outro of s.grupos)
    if (outro.aliados.includes(g)) outro.aliados = outro.aliados.filter((a) => a !== g);
  // O que só servia a ele não precisa ir para o mundo salvo.
  grupo.fora = 0;
  grupo.tracado = null;
  grupo.avanco = null;
  grupo.provas = [];
  grupo.inventos = [];
  grupo.errosVistos = {};
  grupo.modelos = {};
  grupo.usos = {};
  grupo.seguem = [];
  s.versaoGrupos++;
}

/** Quem muda de povo conta aos outros o que já viu dar certo e dar errado. */
export function juntarHerancas(de: Grupo, para: Grupo): void {
  if (de.provas.length) para.provas = [...new Set([...para.provas, ...de.provas])];
  para.modelos = { ...de.modelos, ...para.modelos };
  para.usos = { ...de.usos, ...para.usos };
  if (para.moeda < 0) para.moeda = de.moeda;
  if (para.feira < 0) para.feira = de.feira;
  if (para.festa < 0) para.festa = de.festa;
  for (const [k, n] of Object.entries(de.errosVistos))
    if (n > (para.errosVistos[+k] ?? 0)) para.errosVistos = { ...para.errosVistos, [k]: n };
}

/** Muda o acampamento do grupo (recalcula o caminho até ele). */
export function mudarAcampamento(s: Simulacao, g: number, x: number, z: number): void {
  const grupo = s.grupos[g];
  // As ruas ficam para trás com o lugar.
  grupo.tracado = null;
  grupo.x = x;
  grupo.z = z;
  grupo.campo = null;
  s.versaoGrupos++;
}

/** Relação entre dois grupos (-1 a 1). */
export function relacaoGrupos(s: Simulacao, a: number, b: number): number {
  if (a === b) return 1;
  return s.relGrupos.get(a < b ? `${a}:${b}` : `${b}:${a}`) ?? 0;
}

export function ajustarRelacaoGrupos(s: Simulacao, a: number, b: number, delta: number): void {
  if (a === b || a < 0 || b < 0) return;
  const chave = a < b ? `${a}:${b}` : `${b}:${a}`;
  s.relGrupos.set(chave, Math.max(-1, Math.min(1, (s.relGrupos.get(chave) ?? 0) + delta)));
}

export function saoAliados(s: Simulacao, a: number, b: number): boolean {
  return s.grupos[a]?.aliados.includes(b) ?? false;
}

/** Recalcula a lista de membros de cada grupo. */
export function recontarMembros(s: Simulacao): void {
  for (const m of s.membros) m.length = 0;
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++) if (p.vivo[i]) s.membros[p.bando[i]]?.push(i);
  verGruposCheios(s);
}

/** Anota os povos com gente vivendo por inteiro. */
export function verGruposCheios(s: Simulacao): void {
  s.gruposCheios = s.grupos.filter((g) => g.ativo && s.membros[g.id].length > 0);
}

/** Afeto médio de i pelos membros do seu grupo que ele conhece. */
export function afetoPeloGrupo(s: Simulacao, i: number): number {
  const p = s.pessoas;
  let soma = 0;
  let n = 0;
  for (const j of s.membros[p.bando[i]]) {
    if (j === i) continue;
    const r = p.relacao(i, p.uid[j]);
    if (r >= 0) {
      soma += p.relAfeto[r];
      n++;
    }
  }
  return n === 0 ? 0 : soma / n;
}

/** Move a pessoa para outro grupo (e os filhos pequenos vão junto). */
export function trocarDeGrupo(s: Simulacao, i: number, g: number): void {
  const p = s.pessoas;
  const antigo = p.bando[i];
  p.bando[i] = g;
  const [de, para] = [s.grupos[antigo], s.grupos[g]];
  if (de && para && de !== para) juntarHerancas(de, para);
  for (const uidFilho of p.filhos[i]) {
    const f = p.indiceDoUid(uidFilho);
    if (f >= 0 && p.idade[f] < 12 && p.bando[f] === antigo) p.bando[f] = g;
  }
  if (s.grupos[antigo]?.lider === p.uid[i]) s.grupos[antigo].lider = 0;
  recontarMembros(s);
}

/**
 * Eleição informal do líder (uma vez por dia): quem os membros mais respeitam,
 * com peso para ambição e status. Se o grupo acredita que "o mais forte deve mandar",
 * força e agressividade contam mais; se acredita em respeitar os velhos, a idade conta.
 */
export function elegerLideres(s: Simulacao): void {
  const p = s.pessoas;
  for (const g of s.gruposCheios) {
    // Só escolhe líder quem já conhece a ideia de liderança (ela nasce de alguém, não vem pronta).
    if (!g.ativo || !g.lideranca) continue;
    const membros = s.membros[g.id];
    if (membros.length < 3) {
      g.lider = 0;
      continue;
    }
    let forte = 0;
    let velhos = 0;
    for (const i of membros) {
      forte += p.crenca(i, C.ForteManda);
      velhos += p.crenca(i, C.RespeitarVelhos);
    }
    forte /= membros.length;
    velhos /= membros.length;
    let melhor = -1;
    let melhorPont = -Infinity;
    for (const c of membros) {
      if (p.idade[c] < 18) continue;
      let respeito = 0;
      let n = 0;
      for (const j of membros) {
        if (j === c) continue;
        const r = p.relacao(j, p.uid[c]);
        if (r >= 0) {
          respeito += p.relRespeito[r] + p.relAfeto[r] * 0.3;
          n++;
        }
      }
      respeito = n ? respeito / n : 0;
      let pont = respeito + p.status[c] / 200 + p.traco(c, T.Ambicao) * 0.3 + p.traco(c, T.Narcisismo) * 0.1;
      pont += forte * (p.saude[c] / 100) * p.traco(c, T.Agressividade) * 0.5;
      pont += velhos * Math.min(1, p.idade[c] / 50) * 0.4;
      if (p.uid[c] === g.lider) pont += 0.4; // quem já lidera só perde o posto para alguém bem mais respeitado
      if (pont > melhorPont) {
        melhorPont = pont;
        melhor = c;
      }
    }
    if (melhor < 0) continue;
    const novo = p.uid[melhor];
    if (novo !== g.lider) {
      g.lider = novo;
      p.status[melhor] = Math.min(100, p.status[melhor] + 25);
      p.registrar(melhor, `${s.dataCurta()}: virou líder ${nomeCom(g, 'do')}.`);
      s.diario.registrar(s.tempo, 'lider', `${p.nomes[melhor]} virou líder ${nomeCom(g, 'do')}.`, [novo]);
    }
  }
}

/** Escolhe um bom lugar para um acampamento novo perto de (x, z). */
export function escolherAcampamento(
  s: Simulacao,
  x: number,
  z: number,
  raioMin: number,
  raioMax: number,
  ignorarGrupo = -1,
  /** Quanto o ponto agrada por outro motivo (ex.: o rumo de uma viagem); -Infinity = não serve. */
  nota?: (x: number, z: number) => number,
): [number, number] | null {
  let melhor: [number, number] | null = null;
  let melhorPont = -Infinity;
  // Na Terra há mais espaço, e só interessa onde dá para chegar a pé.
  const { globo } = s;
  const campo = globo ? campoDoGrupo(s, ignorarGrupo) : null;
  let vistos = 0;
  for (let t = 0; t < (globo ? 120 : 30) * (nota ? 3 : 1) && vistos < (nota ? 16 : 10); t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = s.rng.entre(raioMin, globo ? raioMax * (1 + t / (nota ? 180 : 60)) : raioMax);
    const cx = x + Math.sin(a) * d * leste(z);
    const cz = z + Math.cos(a) * d;
    const extra = nota ? nota(cx, cz) : 0;
    if (extra === -Infinity) continue;
    if (globo && globo.aguaReta(cx, cz) === Infinity) continue;
    if (!s.nav.passavel(cx, cz) || s.nav.altura(cx, cz) < 1.5 || !s.chaoSeco(cx, cz, 7)) continue;
    const agua = s.campoAgua.distanciaEm(cx, cz);
    // Perto da água, mas não na beira (onde não dá para construir).
    if (agua > 120 || agua < 8) continue;
    if (globo) {
      if (campo && campo.distanciaEm(cx, cz) > d * 2.5 + 100) continue;
      vistos++;
    }
    const frutas = s.recursos.emVolta(cx, cz, 140, true);
    let vizinhos = 0;
    for (const g of s.gruposPerto(cx, cz, 120)) {
      if (g.id === ignorarGrupo) continue;
      const dg = dist(g.x, g.z, cx, cz);
      if (dg < 120) vizinhos += (120 - dg) / 120;
    }
    const pont = frutas - agua * 0.6 - vizinhos * 40 + extra;
    if (pont > melhorPont) {
      melhorPont = pont;
      melhor = [cx, cz];
    }
  }
  return melhor;
}
