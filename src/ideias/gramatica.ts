import type { OrdemPedida, Pedido } from '../shared/ordens';
import { INTENSIDADES, INTENSIDADE_PADRAO, MODIFICADORES } from './partes';
import { VERBOS, type TipoRelacao, type Verbo } from './verbos';
import { ALVOS, alvoGrupo, alvoPessoa, type Alvo } from './alvos';
import { PRESETS } from './presets';
import { classeDoVerbo, comoCrenca, crencaDePronta, ehAfirmacao, falaInfinitivo, falaVerbo } from './fala';
import { efeitoVazio, lerEfeito, type EfeitoDados } from './nomes';

/**
 * Montagem das ideias: junta as partes numa frase em português, checa se combinam,
 * conta quantas ideias existem e transforma a escolha do jogador em dados de efeito.
 */

/** A escolha do jogador (pequena, para mandar ao worker). */
export type IdeiaEscolhida =
  | {
      tipo: 'gerada';
      verbo: number;
      /** Id do alvo fixo; para pessoa/bando, use alvoUid/alvoGrupo com alvoNome. */
      alvo: number;
      int: number;
      mod: number;
      alvoUid?: number;
      alvoGrupo?: number;
      alvoNome?: string;
    }
  | { tipo: 'preset'; id: number; int: number }
  /** Texto livre: verbo/alvo são os mais parecidos achados na busca (-1 = nenhum). */
  | { tipo: 'livre'; texto: string; verbo: number; alvo: number; int: number };

/** A ideia pronta para a simulação aplicar. */
export interface IdeiaResolvida {
  texto: string;
  /** Texto da crença criada (sem intensidade): plantar de novo reforça a mesma crença. */
  chave: string;
  /** A ideia curta no infinitivo, para o pensamento de quem ouve ("Ter medo do fogo"). */
  pensamento: string;
  forca: number;
  efeito: EfeitoDados;
  contagio: number;
  /** +1 aproxima, -1 afasta (para relação com pessoas e bandos). */
  val: number;
  rel?: TipoRelacao;
  alvoUid?: number;
  alvoGrupo?: number;
  /** Alvo e verbo (para a frase de pensamento ao aceitar/rejeitar). */
  verboTexto: string;
  alvoTexto: string;
  /** O que quem aceitar vai fazer (só nas frases livres; nas prontas, sai do efeito). */
  ordem?: OrdemPedida;
  /** Uma mistura para testar, ou uma coisa nova que a frase pede (os conhecimentos ficam em `efeito`). */
  tentar?: Omit<Pedido, 'ks'>;
  /** Quem aceitar passa a obedecer à voz em tudo. */
  juramento?: boolean;
}

/** Remove acentos e pontuação, deixa minúsculo. */
export function normalizar(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CONTRACOES: Record<string, Record<string, string>> = {
  de: { o: 'do', a: 'da', os: 'dos', as: 'das' },
  em: { o: 'no', a: 'na', os: 'nos', as: 'nas' },
  a: { o: 'ao', a: 'à', os: 'aos', as: 'às' },
  por: { o: 'pelo', a: 'pela', os: 'pelos', as: 'pelas' },
};

/** Junta verbo e alvo, contraindo preposição e artigo ("ter medo de" + "o fogo" = "ter medo do fogo"). */
export function juntar(verbo: string, alvo: string): string {
  const pv = verbo.split(' ');
  const prep = pv[pv.length - 1];
  const pa = alvo.split(' ');
  const art = pa[0];
  const c = CONTRACOES[prep]?.[art];
  if (c && pv.length > 1) return `${pv.slice(0, -1).join(' ')} ${c} ${pa.slice(1).join(' ')}`;
  return `${verbo} ${alvo}`;
}

export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O verbo combina com o alvo? */
export function compativel(v: Verbo, a: Alvo): boolean {
  if (v.aceita === '*') return true;
  for (const t of v.aceita.split(' ')) if (a.etiquetas.has(t)) return true;
  return false;
}

/** Quantos alvos fixos cada verbo aceita (calculado uma vez). */
const compatPorVerbo = VERBOS.map((v) => ALVOS.filter((a) => compativel(v, a)).length);
const pessoaOk = VERBOS.map((v) => v.aceita === '*' || /\bpessoa\b/.test(v.aceita));
const grupoOk = VERBOS.map((v) => v.aceita === '*' || /\bgrupo\b/.test(v.aceita));

/** Total de ideias possíveis (com as pessoas e bandos que existem agora). */
export function contarIdeias(nPessoas = 0, nGrupos = 0): number {
  let pares = 0;
  VERBOS.forEach((_, i) => {
    pares += compatPorVerbo[i] + (pessoaOk[i] ? nPessoas : 0) + (grupoOk[i] ? nGrupos : 0);
  });
  return pares * INTENSIDADES.length * (MODIFICADORES.length + 1) + PRESETS.length * INTENSIDADES.length;
}

/** Acha o alvo da escolha (fixo ou dinâmico). */
export function alvoDe(e: { alvo: number; alvoUid?: number; alvoGrupo?: number; alvoNome?: string }): Alvo {
  if (e.alvoUid !== undefined) return alvoPessoa(e.alvoUid, e.alvoNome ?? 'alguém');
  if (e.alvoGrupo !== undefined) return alvoGrupo(e.alvoGrupo, e.alvoNome ?? 'bando');
  return ALVOS[e.alvo];
}

const PREPOSICOES = new Set(['de', 'em', 'com', 'para', 'a', 'por', 'sobre', 'contra', 'perto', 'diante']);

/** Texto do alvo como entra na frase ("Deus" depois de verbo sem preposição vira "a Deus"). */
function alvoNaFrase(v: Verbo, a: Alvo): string {
  const ultima = v.texto.split(' ').pop() ?? '';
  if (a.categoria === 'deus' && !PREPOSICOES.has(ultima) && !/^(o|a|os|as) /.test(a.texto))
    return `a ${a.texto}`;
  return a.texto;
}

/** Verbo + alvo no infinitivo, já contraído: "ter medo do fogo", "amar a Deus". */
export function baseIdeia(v: Verbo, a: Alvo): string {
  return juntar(v.texto, alvoNaFrase(v, a));
}

/** Frase da ideia, como Deus fala: "Tenham muito medo do fogo, só à noite". */
export function textoIdeia(e: IdeiaEscolhida): string {
  if (e.tipo === 'preset') return falaInfinitivo(PRESETS[e.id].texto);
  if (e.tipo === 'livre') return maiuscula(e.texto);
  const v = VERBOS[e.verbo];
  // "todo dia" no detalhe já diz a frequência: não repete a intensidade de costume.
  const repete = MODIFICADORES[e.mod]?.texto === 'todo dia' && classeDoVerbo(v.texto) !== 'sentimento';
  const fala = falaVerbo(v.texto, alvoNaFrase(v, alvoDe(e)), repete ? -1 : e.int, juntar);
  const mod = e.mod >= 0 ? `, ${MODIFICADORES[e.mod].texto}` : '';
  return fala + mod;
}

/** Transforma a escolha em dados de efeito. */
export function resolver(e: IdeiaEscolhida): IdeiaResolvida {
  const int = INTENSIDADES[e.int] ?? INTENSIDADES[INTENSIDADE_PADRAO];
  if (e.tipo === 'preset') {
    const p = PRESETS[e.id];
    const efeito = lerEfeito(p.efeito);
    return {
      texto: textoIdeia(e),
      chave: crencaDePronta(p.texto),
      pensamento: ehAfirmacao(p.texto) ? p.texto : p.texto.split(':')[0],
      forca: int.forca,
      efeito,
      tentar: efeito.prova === undefined ? undefined : { prova: efeito.prova },
      contagio: 1,
      val: 1,
      verboTexto: '',
      alvoTexto: p.texto.toLowerCase(),
    };
  }
  if (e.tipo === 'livre' && (e.verbo < 0 || e.alvo < 0)) {
    // Texto livre sem verbo/alvo conhecidos: vira só uma crença nova, sem efeito direto.
    return {
      texto: textoIdeia(e),
      chave: textoIdeia(e),
      pensamento: textoIdeia(e),
      forca: int.forca,
      efeito: efeitoVazio(),
      contagio: 1,
      val: 0,
      verboTexto: '',
      alvoTexto: e.texto,
    };
  }
  const v = VERBOS[e.verbo];
  const a = alvoDe(e);
  const efeito = efeitoVazio();
  lerEfeito(v.efeito, efeito);
  // O que o alvo puxa vai na direção do verbo (adorar puxa, temer empurra).
  if (a.efeito && v.val !== 0) {
    const ef = lerEfeito(a.efeito);
    for (const [c, x] of ef.crencas) efeito.crencas.push([c, x * v.val]);
    for (const [ac, x] of ef.acoes) efeito.acoes.push([ac, x * v.val]);
    if (v.val > 0 || v.ensina) efeito.conhecimentos.push(...ef.conhecimentos);
    if (ef.costumes) efeito[v.val > 0 || v.ensina ? 'costumes' : 'recusas'] = ef.costumes;
  }
  let contagio = 1;
  let forca = int.forca;
  if (e.tipo === 'gerada' && e.mod >= 0) {
    const m = MODIFICADORES[e.mod];
    lerEfeito(m.efeito, efeito);
    contagio = m.contagio ?? 1;
    forca = Math.min(1, forca * (m.mult ?? 1));
  }
  const base = baseIdeia(v, a);
  const chave = e.tipo === 'livre' ? maiuscula(e.texto) : comoCrenca(base);
  return {
    texto: textoIdeia(e),
    chave,
    pensamento: e.tipo === 'livre' ? maiuscula(e.texto) : maiuscula(base),
    forca,
    efeito,
    contagio,
    val: v.val,
    rel: v.rel,
    alvoUid: a.uid,
    alvoGrupo: a.grupo,
    verboTexto: v.texto,
    alvoTexto: a.texto,
  };
}

/** Uma ideia aleatória coerente ("surpreenda-me"). `aleatorio` devolve 0..1. */
export function ideiaAleatoria(aleatorio: () => number): IdeiaEscolhida {
  if (aleatorio() < 0.25)
    return { tipo: 'preset', id: Math.floor(aleatorio() * PRESETS.length), int: INTENSIDADE_PADRAO };
  for (;;) {
    const verbo = Math.floor(aleatorio() * VERBOS.length);
    const alvo = Math.floor(aleatorio() * ALVOS.length);
    if (!compativel(VERBOS[verbo], ALVOS[alvo])) continue;
    const mod = aleatorio() < 0.4 ? Math.floor(aleatorio() * MODIFICADORES.length) : -1;
    return { tipo: 'gerada', verbo, alvo, int: Math.floor(aleatorio() * INTENSIDADES.length), mod };
  }
}
