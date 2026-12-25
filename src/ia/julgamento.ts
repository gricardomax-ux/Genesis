import type { DetalhesPessoa, FalasIdeia, VereditoImposto } from '../shared/protocolo';
import type { TipoRelacao } from '../ideias/verbos';
import { maiuscula, normalizar, type IdeiaResolvida } from '../ideias/gramatica';
import { ACAO, CONHEC, COSTUME, CRENCA, MATERIAL, TRACO, efeitoVazio } from '../ideias/nomes';
import { acertarOrdem, NUNCA } from '../ideias/ordem';
import type { Direcao, OrdemPedida, Pedido } from '../shared/ordens';
import { codigoDaProva, Jeito } from '../shared/provas';
import { CRENCAS_BASICAS } from '../sim/cultura/crencas';
import { T, TRACOS } from '../sim/pessoas/tracos';

/**
 * A parte da IA que não fala com a rede: o que se conta a ela sobre a pessoa e a conferência
 * da resposta. As instruções e o formato ficam em servidor/instrucoes.ts. Nada do que ela devolve entra na simulação sem passar por
 * `interpretar`, que só aceita nomes conhecidos e transforma palavras em números do jogo.
 */

export const MUDANCAS = ['muito_menos', 'menos', 'mais', 'muito_mais'] as const;
export const FORCAS = { leve: 0.3, media: 0.55, forte: 0.75, extrema: 0.95 } as const;
export const SENTIMENTOS: Record<string, { rel?: TipoRelacao; val: number; verbo: string } | null> = {
  nenhum: null,
  amar: { rel: 'afeto', val: 1, verbo: 'amar' },
  respeitar: { rel: 'respeito', val: 1, verbo: 'respeitar' },
  seguir: { rel: 'respeito', val: 1, verbo: 'seguir' },
  temer: { rel: 'medo', val: -1, verbo: 'temer' },
  odiar: { rel: 'raiva', val: -1, verbo: 'odiar' },
  desprezar: { rel: 'desprezo', val: -1, verbo: 'desprezar' },
};
export const VEREDITOS: Record<string, 0 | 1 | 2> = { rejeitou: 0, duvida: 1, aceitou: 2 };

/** O que a frase manda fazer, nas palavras que a IA usa. */
export const ORDENS = ['nenhuma', 'fazer', 'mudar_de_lugar', 'ir_ate_alguem'] as const;
export const DIRECOES: Record<string, Direcao> = {
  tanto_faz: 'qualquer',
  longe_dos_outros_povos: 'longe',
  norte: 'norte',
  sul: 'sul',
  leste: 'leste',
  oeste: 'oeste',
  para_perto_do_alvo: 'alvo',
};
export const DISTANCIAS = ['perto', 'longe', 'muito_longe'] as const;
export const PRIORIDADES = ['quando_der', 'importante', 'acima_de_tudo'] as const;
export const DURACOES = ['uma_vez', 'alguns_dias', 'sempre'] as const;
export const COMPANHIAS = ['sozinho', 'com_o_povo', 'com_quem_quiser'] as const;
/** O que se faz com os materiais para tentar algo. */
export const JEITOS: Record<string, Jeito> = {
  bater: Jeito.Bater,
  amarrar: Jeito.Amarrar,
  por_no_fogo: Jeito.Fogo,
  por_na_agua: Jeito.Agua,
  misturar: Jeito.Misturar,
};
/** Ações que podem ser mandadas. */
export const ACOES_MANDADAS = Object.keys(ACAO).filter((n) => !NUNCA.includes(ACAO[n]));

/** Peso de cada degrau de mudança, na mesma escala das ideias prontas. */
const PESOS = { crenca: [0.25, 0.5], acao: [0.15, 0.35], traco: [0.04, 0.1] } as const;
/** Quantos efeitos de cada tipo são aproveitados. */
export const MAX_EFEITOS = 5;

const nivel = (v: number, faixas: [number, string][], resto: string) =>
  faixas.find(([ate]) => v < ate)?.[1] ?? resto;

/** O quanto a pessoa tende a aceitar uma voz, pelos mesmos traços que o jogo usa sem a IA. */
function daOuvidos(t: number[]): string {
  const v =
    t[T.Sugestionabilidade] * 0.45 +
    t[T.Fe] * 0.15 +
    t[T.Abertura] * 0.2 -
    t[T.Teimosia] * 0.35 -
    t[T.Tradicao] * 0.1;
  return nivel(
    v,
    [
      [0.02, 'quase nunca'],
      [0.12, 'pouco'],
      [0.24, 'mais ou menos'],
      [0.36, 'bastante'],
    ],
    'acredita em quase tudo',
  );
}

/** Conta à IA quem é a pessoa, em poucas linhas. */
export function descreverPessoa(d: DetalhesPessoa): string {
  const linhas: string[] = [];
  const por = (rotulo: string, itens: string[]) => {
    if (itens.length) linhas.push(`${rotulo}: ${itens.join('; ')}.`);
  };
  const mulher = d.sexo === 'Mulher';
  const crianca = d.idade < 13;
  const quem = crianca ? (mulher ? 'menina' : 'menino') : d.idade < 18 ? 'adolescente' : d.sexo.toLowerCase();
  linhas.push(
    `${d.nome}, ${quem}${quem === 'adolescente' ? (mulher ? ' (moça)' : ' (rapaz)') : ''}, ${d.idade} anos.`,
  );
  if (d.bando)
    linhas.push(
      `Vive em: ${d.bando}${d.lider ? ' (é quem lidera)' : d.liderNome ? ` (quem lidera é ${d.liderNome})` : ''}.`,
    );
  linhas.push(`Dá ouvidos a vozes e ideias novas: ${daOuvidos(d.tracos)}.`);
  if (d.devoto) linhas.push('Jurou obedecer a esta voz em tudo.');
  if (d.ordem) linhas.push(`Já está cumprindo uma ordem da voz: "${d.ordem.texto}".`);
  if (d.onde) linhas.push(`Lugar do planeta: ${d.onde}.`);
  por(
    'Personalidade (5/10 é gente comum)',
    d.tracos
      .map((v, i) => ({ v, i, nome: TRACOS[i].nome.toLowerCase() }))
      .filter((t) => t.i !== T.Libido || d.idade >= 18)
      .filter((t) => Math.abs(t.v - 0.5) > 0.15)
      .sort((a, b) => Math.abs(b.v - 0.5) - Math.abs(a.v - 0.5))
      .slice(0, 12)
      .map((t) => `${t.nome} ${Math.round(t.v * 10)}/10`),
  );
  const [comida, agua, energia] = d.necessidades;
  const e = d.emocoes;
  por('Agora', [
    d.acao.toLowerCase(),
    ...(comida < 30 ? ['com muita fome'] : comida < 55 ? ['com fome'] : []),
    ...(agua < 30 ? ['com muita sede'] : []),
    ...(energia < 25 ? ['com muito cansaço'] : []),
    ...(d.gravida ? ['grávida'] : []),
    nivel(
      e.felicidade,
      [
        [0.3, 'infeliz'],
        [0.6, 'nem feliz nem triste'],
      ],
      'feliz',
    ),
    ...(e.medo > 0.4 ? ['com medo'] : []),
    ...(e.raiva > 0.4 ? ['com raiva'] : []),
    ...(e.tristeza > 0.4 ? ['de luto ou triste'] : []),
  ]);
  por(
    'Acredita ou rejeita',
    d.crencas
      .slice(0, 12)
      .map(
        (c) =>
          `${c.forca > 0 ? 'acredita' : 'rejeita'}${Math.abs(c.forca) > 0.6 ? ' muito' : Math.abs(c.forca) < 0.25 ? ' um pouco' : ''} que "${c.texto}"`,
      ),
  );
  por('Sabe fazer', d.conhecimentos);
  if (d.oficio) linhas.push(`Vive de um ofício: ${d.oficio.toLowerCase()}.`);
  por('Costumes que segue', d.costumes.segue);
  por(
    'Costumes que conhece e recusa',
    d.costumes.recusa.map((c) => c.nome),
  );
  por(
    'Pessoas da vida',
    d.relacoes.slice(0, 10).map(
      (r) =>
        `${r.nome}${r.papel ? ` (${r.papel.toLowerCase()})` : ''}${r.vivo ? '' : ', já morreu'}: ${nivel(
          r.afeto,
          [
            [-0.4, 'odeia'],
            [-0.1, 'não gosta'],
            [0.25, 'conhece'],
            [0.6, 'gosta'],
          ],
          'ama',
        )}${r.medo > 0.4 ? ', tem medo' : ''}`,
    ),
  );
  por(
    'Lembranças',
    [...d.memorias]
      .sort((a, b) => b.forca - a.forca)
      .slice(0, 8)
      .map((m) => `${m.quando}: ${m.texto.replace(/\.$/, '')}`),
  );
  return linhas.join('\n');
}

/** Quem a frase cita, já achado entre os vivos. */
export type AlvoCitado = { alvoUid: number } | { alvoGrupo: number } | null;

export interface Julgamento {
  ideia: IdeiaResolvida;
  veredito?: VereditoImposto;
  falas?: FalasIdeia;
}

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function frase(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  const t = v
    .replace(/\s+/g, ' ')
    .replace(/^["“”\s]+|["“”\s]+$/g, '')
    .trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max - 1);
  return `${c.slice(0, Math.max(c.lastIndexOf(' '), 1))}…`;
}

const doMapa = (mapa: Record<string, number>, nome: unknown) =>
  typeof nome === 'string' && Object.hasOwn(mapa, nome) ? mapa[nome] : undefined;

function lerMudancas(
  v: unknown,
  mapa: Record<string, number>,
  [pouco, muito]: readonly [number, number],
): [number, number][] {
  const saida = new Map<number, number>();
  for (const x of Array.isArray(v) ? v : []) {
    if (!ehObjeto(x) || saida.size >= MAX_EFEITOS) continue;
    const id = doMapa(mapa, x.nome);
    const k = MUDANCAS.indexOf(x.muda as (typeof MUDANCAS)[number]);
    if (id === undefined || k < 0) continue;
    saida.set(id, [-muito, -pouco, pouco, muito][k]);
  }
  return [...saida];
}

const escolha = (lista: readonly string[], v: unknown, padrao: number) => {
  const k = lista.indexOf(v as string);
  return k < 0 ? padrao : k;
};

/** A ordem que a frase dá, se der alguma que se possa cumprir. */
function lerOrdem(v: unknown, alvo: AlvoCitado): OrdemPedida | undefined {
  if (!ehObjeto(v)) return undefined;
  const tipo = escolha(ORDENS, v.tipo, 0);
  if (!tipo) return undefined;
  const acao = doMapa(ACAO, v.acao);
  if (tipo === 1 && acao === undefined) return undefined;
  const quem = escolha(COMPANHIAS, v.quem, 0);
  return acertarOrdem({
    tipo: (['fazer', 'mudar', 'ir'] as const)[tipo - 1],
    acao: tipo === 1 ? acao! : ACAO.Migrar,
    comPovo: quem > 0,
    separar: quem === 2,
    direcao:
      typeof v.direcao === 'string' && Object.hasOwn(DIRECOES, v.direcao) ? DIRECOES[v.direcao] : 'qualquer',
    distancia: escolha(DISTANCIAS, v.distancia, 1) as 0 | 1 | 2,
    prioridade: escolha(PRIORIDADES, v.prioridade, 1) as 0 | 1 | 2,
    dura: DURACOES[escolha(DURACOES, v.duracao, 0)],
    ...alvo,
  });
}

/** A mistura para testar, ou a coisa nova que a frase pede. */
function lerTentativa(v: unknown): Omit<Pedido, 'ks'> | undefined {
  if (!ehObjeto(v)) return undefined;
  const jeito = doMapa(JEITOS, v.jeito);
  let a = doMapa(MATERIAL, v.material_1);
  let b = doMapa(MATERIAL, v.material_2);
  if (a === undefined) [a, b] = [b, undefined];
  if (jeito === undefined || a === undefined) return undefined;
  const so = jeito === Jeito.Fogo || jeito === Jeito.Agua;
  const par = so ? -1 : (b ?? a);
  const nome = frase(v.o_que, 40).replace(/[.!]$/, '');
  // Misturar uma coisa com ela mesma não é mistura.
  if (!nome)
    return jeito === Jeito.Misturar && par === a ? undefined : { prova: codigoDaProva({ jeito, a, b: par }) };
  const certo = frase(v.final, 110);
  if (!certo) return undefined;
  const erros = (Array.isArray(v.erros) ? v.erros : [])
    .filter(ehObjeto)
    .map((e): [string, string] => [frase(e.deu_errado, 90), frase(e.conserto, 80)])
    .filter(([x, y]) => x && y)
    .slice(0, 3);
  return {
    invento: {
      nome: nome.charAt(0).toLowerCase() + nome.slice(1),
      jeito,
      a,
      b: par,
      erros,
      certo,
      possivel: v.funciona === true,
    },
  };
}

/** Confere a resposta da IA e a transforma numa ideia do jogo. Lança erro se não der para usar. */
export function interpretar(
  bruto: unknown,
  fraseJogador: string,
  acharAlvo: (nome: string) => AlvoCitado,
): Julgamento {
  if (!ehObjeto(bruto)) throw new Error('resposta fora do formato');
  let chave = maiuscula(frase(bruto.crenca, 90).replace(/\.$/, ''));
  // Quando a pessoa rejeita, a IA às vezes deixa a ideia vazia: vale a própria frase.
  if (!chave && bruto.veredito === 'rejeitou') chave = maiuscula(frase(fraseJogador, 90));
  if (!chave) throw new Error('resposta sem a ideia');
  // Uma crença básica do jogo não pode ganhar efeitos novos: valeriam para quem já acredita nela.
  if (CRENCAS_BASICAS.some((c) => normalizar(c.texto) === normalizar(chave)))
    chave = `Uma voz disse: ${chave.charAt(0).toLowerCase()}${chave.slice(1)}`;

  const efeito = efeitoVazio();
  efeito.crencas = lerMudancas(bruto.crencas, CRENCA, PESOS.crenca);
  efeito.acoes = lerMudancas(bruto.acoes, ACAO, PESOS.acao);
  efeito.tracos = lerMudancas(bruto.tracos, TRACO, PESOS.traco);
  const ensina = new Set<number>();
  const costumes = new Set<number>();
  for (const k of Array.isArray(bruto.conhecimentos) ? bruto.conhecimentos : []) {
    const id = doMapa(CONHEC, k);
    if (id !== undefined && ensina.size < 3) ensina.add(id);
    const co = doMapa(COSTUME, k);
    if (co !== undefined && costumes.size < 2) costumes.add(co);
  }
  efeito.conhecimentos = [...ensina];
  if (costumes.size) efeito.costumes = [...costumes];

  const s =
    typeof bruto.alvo_sentimento === 'string' && Object.hasOwn(SENTIMENTOS, bruto.alvo_sentimento)
      ? SENTIMENTOS[bruto.alvo_sentimento]
      : null;
  const nome = frase(bruto.alvo_nome, 60);
  const citado = nome ? acharAlvo(nome) : null;
  const alvo = s ? citado : null;
  const forca =
    typeof bruto.forca === 'string' && Object.hasOwn(FORCAS, bruto.forca)
      ? FORCAS[bruto.forca as keyof typeof FORCAS]
      : FORCAS.media;

  const ideia: IdeiaResolvida = {
    texto: fraseJogador,
    chave,
    pensamento: chave,
    forca,
    efeito,
    contagio: 1,
    val: alvo && s ? s.val : 0,
    rel: alvo ? s?.rel : undefined,
    verboTexto: alvo && s ? s.verbo : '',
    alvoTexto: chave.toLowerCase(),
    ...alvo,
    ordem: lerOrdem(bruto.ordem, citado),
    tentar: lerTentativa(bruto.tentativa),
    juramento: bruto.jura_obedecer === true,
  };
  if (bruto.veredito !== undefined) {
    const resultado =
      typeof bruto.veredito === 'string' && Object.hasOwn(VEREDITOS, bruto.veredito)
        ? VEREDITOS[bruto.veredito]
        : undefined;
    const pensou = frase(bruto.pensamento, 260);
    if (resultado === undefined || !pensou) throw new Error('resposta sem o veredito');
    return { ideia, veredito: { resultado, frase: pensou } };
  }
  const lista = (v: unknown) =>
    (Array.isArray(v) ? v : [])
      .map((x) => frase(x, 180))
      .filter(Boolean)
      .slice(0, 5);
  return {
    ideia,
    falas: [lista(bruto.falas_rejeitou), lista(bruto.falas_duvida), lista(bruto.falas_aceitou)],
  };
}
