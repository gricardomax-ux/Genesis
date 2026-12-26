import type { Aterro, Faixa } from './aterros';
import type { RuasNaCena } from './tracado';
import type { Plano } from './plano';
import type { CorpoVisto, MorteNoCorpo, RespostaConversa } from './encarnar';
import type { OrdemVista } from './ordens';
import type { TerraCompacta } from '../terra/dados';
import type { ConfigMundo, DadosCenario, DadosTerreno } from './tipos';
import type { IdeiaEscolhida, IdeiaResolvida } from '../ideias/gramatica';
import type { EfeitoVisto, LeituraDoPovo, Poder, TipoClima } from './poderes';

/** Uma construção tocada pelo jogador (ver sim/ver-construcao.ts). */
export interface ConstrucaoVista {
  lugar: number;
  nome: string;
  emObra: boolean;
  /** Quem planejou, se ainda vive. */
  autor: { uid: number; nome: string } | null;
  /** As partes dela, em palavras. */
  pecas: string[];
  linhas: string[];
}

/** Em quem plantar uma ideia. */
export type AlvoIdeia =
  | { tipo: 'pessoa'; uid: number }
  | { tipo: 'grupo'; id: number }
  | { tipo: 'raio'; x: number; z: number; r: number };

/** Como cada pessoa reagiu: 0 rejeitou, 1 ficou em dúvida, 2 aceitou. */
export interface ReacaoIdeia {
  uid: number;
  resultado: 0 | 1 | 2;
  frase: string;
}

/** Reação já decidida (pela IA), para uma pessoa só. */
export type VereditoImposto = Omit<ReacaoIdeia, 'uid'>;

/** Pensamentos prontos para cada reação: [rejeitou, dúvida, aceitou]. */
export type FalasIdeia = [string[], string[], string[]];

/** Uma relação mostrada no painel. */
export interface RelacaoVista {
  uid: number;
  nome: string;
  /** "Mãe", "Pai", "Parceira", "Filho"... ou vazio. */
  papel: string;
  afeto: number;
  confianca: number;
  respeito: number;
  medo: number;
  vivo: boolean;
}

/** Detalhes de uma pessoa, pedidos sob demanda pelo painel. */
export interface DetalhesPessoa {
  uid: number;
  indice: number;
  nome: string;
  sexo: string;
  idade: number;
  bando: string;
  lider: boolean;
  liderNome: string;
  /** Para que o bando se uniu ("caçar juntos"...), ou vazio. */
  objetivoBando: string;
  acao: string;
  pensamento: string;
  /** Ordem de Deus que a pessoa está cumprindo. */
  ordem?: OrdemVista;
  /** Jurou obedecer à voz em tudo. */
  devoto: boolean;
  /** Latitude e longitude (vazio nos mapas antigos). */
  onde: string;
  /** Necessidades (0 a 100) na ordem de NOMES_NECESSIDADES. */
  necessidades: number[];
  emocoes: { felicidade: number; medo: number; raiva: number; tristeza: number };
  /** Traços (0 a 1) na ordem da lista de traços. */
  tracos: number[];
  crencas: { id: number; texto: string; forca: number }[];
  conhecimentos: string[];
  /** De que vive e de quem é aprendiz (vazio = nada), o que tem para trocar e a quem deve. */
  oficio: string;
  mestre: string;
  tem: string[];
  divida: string;
  costumes: { segue: string[]; recusa: { nome: string; motivo: string }[] };
  /** O que o povo da pessoa já viu testando misturas, do mais novo ao mais velho. */
  provas: string[];
  relacoes: RelacaoVista[];
  memorias: { texto: string; forca: number; quando: string }[];
  historico: string[];
  parceiro: string;
  filhos: number;
  gravida: boolean;
  carregando: number;
  ferramenta: string;
}

/** Resultado da busca de pessoas. */
export interface BuscaPessoas {
  /** O texto procurado, para descartar respostas atrasadas. */
  texto: string;
  total: number;
  /** Quantos ainda não têm nome porque ninguém os viu de perto. */
  semNome: number;
  /** Como o texto foi entendido ("mulher", "coragem alta"...). */
  filtros: string[];
  lista: {
    uid: number;
    nome: string;
    sexo: string;
    idade: number;
    povo: string;
    lider: boolean;
    marcado: boolean;
    /** Por que apareceu ("Coragem 87%"). */
    detalhes: string[];
  }[];
}

/** Resumo da sociedade para a tela de estatísticas (séries por amostra diária). */
export interface EstatisticasVistas {
  dias: number[];
  populacao: number[];
  nascimentos: number[];
  mortes: number[];
  violencia: number[];
  felicidade: number[];
  /** Quantos povos existem (`grupos` traz os maiores) e quantos têm líder. */
  totalGrupos: number;
  comLider: number;
  grupos: {
    id: number;
    nome: string;
    tamanho: number;
    lider: string;
    liderUid: number;
    objetivo: string;
    cor: [number, number, number];
    x: number;
    z: number;
    /** Há quantos anos é uma aldeia (-1 = não é). */
    aldeiaHa: number;
    /** O que o povo tem no lugar ("5 casas", "celeiro com comida"...). */
    obras: string[];
    aliados: string[];
    guerras: string[];
    trocas: string[];
    costumes: string[];
    /** O que serve de dinheiro ali, e quantos vivem de cada ofício. */
    moeda: string;
    oficios: string;
  }[];
  /** As crenças com mais crentes hoje, com a evolução (crentes por amostra). */
  crencas: { id: number; texto: string; crentes: number; serie: number[] }[];
  causas: [string, number][];
  totalNascimentos: number;
  totalMortes: number;
  totalViolencia: number;
}

/** Nomes das necessidades para a interface (mesma ordem de NECESSIDADES na simulação). */
export const NOMES_NECESSIDADES = [
  'Comida',
  'Água',
  'Energia',
  'Saúde',
  'Calor',
  'Segurança',
  'Companhia',
  'Reprodução',
  'Status',
  'Sentido',
  'Curiosidade',
];

/** Uma aldeia no mapa. */
export interface AldeiaVista {
  id: number;
  nome: string;
  x: number;
  z: number;
  gente: number;
  cor: [number, number, number];
  emGuerra: boolean;
}

/** Um acontecimento do diário enviado à tela. */
export interface EventoVisto {
  tempo: number;
  tipo: string;
  texto: string;
  uids: number[];
}

/** Uma descoberta na linha do tempo da sociedade. */
export interface DescobertaVista {
  nome: string;
  tempo: number;
  /** inicio = já se sabia quando o mundo começou; esquecido = ninguém vivo sabe mais. */
  tipo: 'inicio' | 'descoberta' | 'redescoberta' | 'esquecido';
  /** É um costume, e não uma técnica: a fração conta os adultos que o seguem. */
  costume: boolean;
  quem: string;
  uid: number;
  grupo: string;
  /** Parte da população viva que conhece hoje (0 a 1). */
  fracao: number;
}

/** Mensagens da interface para o worker da simulação. */
export type MsgParaSim =
  | { tipo: 'criarMundo'; id: string; config: ConfigMundo }
  /** O mapa da Terra, mandado uma vez, antes de criar ou abrir um mundo nela. */
  | { tipo: 'terra'; dados: TerraCompacta }
  /** Para onde a câmera olha na Terra: frutas e trilhas só vêm dali. */
  | { tipo: 'olhar'; x: number; z: number; dist: number }
  /** Abre um mundo salvo no aparelho. */
  | { tipo: 'abrirMundo'; id: string }
  /** Grava o mundo atual no aparelho (responde 'salvo'). */
  | { tipo: 'salvar' }
  | { tipo: 'fecharMundo' }
  /** O jogo foi para segundo plano (para de simular) ou voltou. */
  | { tipo: 'segundoPlano'; valor: boolean }
  | { tipo: 'velocidade'; valor: number }
  | { tipo: 'pularAnos'; anos: number }
  /** Para um pulo no meio: o mundo fica no dia em que está. */
  | { tipo: 'pararPulo' }
  | { tipo: 'detalhes'; uid: number }
  /** Uma construção, pelo lugar dela na lista. */
  | { tipo: 'construcao'; lugar: number }
  | { tipo: 'marcados'; uids: number[] }
  /** Deus mexe na mente: traços (0 a 1) e crenças (-1 a 1) de uma pessoa. */
  | { tipo: 'editarMente'; uid: number; tracos?: [number, number][]; crencas?: [number, number][] }
  | { tipo: 'descobertas' }
  | { tipo: 'buscarPessoas'; texto: string }
  | { tipo: 'estatisticas' }
  | { tipo: 'diario'; tipos: string[]; busca: string; soMarcados: boolean; limite: number }
  | { tipo: 'camada'; modo: ModoCamada; crenca?: number }
  | { tipo: 'plantarIdeia'; ideia: IdeiaEscolhida; alvo: AlvoIdeia }
  /** Frase livre já interpretada pela IA. Sem veredito, cada pessoa decide pelas regras do jogo. */
  | {
      tipo: 'plantarFrase';
      ideia: IdeiaResolvida;
      alvo: AlvoIdeia;
      veredito?: VereditoImposto;
      falas?: FalasIdeia;
    }
  | { tipo: 'poder'; poder: Poder; x: number; z: number }
  /** Entrar no corpo de uma pessoa, mandar nele e sair. */
  | { tipo: 'encarnar'; uid: number }
  | { tipo: 'andar'; x: number; z: number; correr: boolean }
  | { tipo: 'agir'; acao: string }
  /** O jogador tocou numa pessoa (0 = em ninguém). */
  | { tipo: 'mirar'; uid: number }
  /** Pede como é a pessoa com quem se conversa; `fim` encerra a conversa. */
  | { tipo: 'conversa'; uid: number; fim?: boolean }
  | { tipo: 'respondeu'; uid: number; resposta: RespostaConversa }
  /** Nascer: bebê desta mãe, ou de alguém do povo dado (ou de qualquer um). */
  | { tipo: 'nascer'; mae?: number; povo?: number }
  | { tipo: 'desencarnar' }
  /** Pede os nomes de pessoas vivas e bandos (para a busca de ideias) e o resumo das ideias. */
  | { tipo: 'listaNomes' }
  /** Só para testes automatizados (?debug): ensina um conhecimento a todos. */
  | { tipo: 'debugEnsinar'; k: number }
  /** Só para testes (?debug): vai para a véspera de um ano. */
  | { tipo: 'debugAno'; ano: number };

/** Mensagens do worker para a interface. */
/** Uma estrada pronta, de ponta a ponta, para quem anda nela. */
export interface ViaVista {
  trem: boolean;
  liso: boolean;
  /** x, z de cada ponto, e a altura do piso (vazio nos mapas planos). */
  pts: number[];
  h: number[];
  /** Gente nas duas pontas, para o tanto de movimento que ela tem. */
  gente: number;
  /** Postes de luz acompanham a estrada até a obra que fica no fim dela. */
  fios: boolean;
}

/** Um pedaço de pista ou de trilho para desenhar. O que várias estradas dividem vem uma vez só. */
export interface TrechoVisto {
  trem: boolean;
  liso: boolean;
  pts: number[];
  h: number[];
}

export type MsgDaSim =
  | { tipo: 'salvo'; erro?: string }
  /** Não deu para criar ou abrir o mundo. */
  | { tipo: 'mundoFalhou'; mensagem: string }
  | {
      tipo: 'mundoPronto';
      config: ConfigMundo;
      /** O mapa antigo, ou null na Terra. */
      mapa: { terreno: DadosTerreno; cenario: DadosCenario } | null;
      /** Onde o povo está (o berço, num mundo novo). */
      casa: [number, number];
    }
  | {
      tipo: 'quadro';
      tempo: number;
      /** [x, z, rumo, visual, animação] por espaço de pessoa; visual -1 = espaço vazio. */
      posicoes: Float32Array;
      populacao: number;
      mortes: number;
      /** Nível de frutas (0 a 255) por fonte, enviado de vez em quando. */
      frutos?: Uint8Array;
      /** Fontes de comida perto da câmera, na Terra: [x, z, tamanho, giro, planta, nível]. */
      frutas?: Float32Array;
      /** [x, z, rumo, tipo, espaço] por animal vivo. */
      animais: Float32Array;
      /** Construções (ver CAMPOS_CONSTRUCAO), enviadas de vez em quando. */
      construcoes?: Float32Array;
      /** Planos das construções que mudaram, pelo lugar delas na lista (null: não tem mais). */
      planos?: [number, Plano | null][];
      /** `planos` traz todos: é a primeira vez neste mundo. */
      planosTodos?: boolean;
      /** Materiais empilhados no chão: [x, z, material, quantos]. Vem junto com as construções. */
      montes?: Float32Array;
      /** Árvores cortadas perto da câmera: [identidade, quanto já rebrotou (0 a 1)]. */
      tocos?: Float64Array;
      /** Acontecimentos novos do diário. */
      eventos?: EventoVisto[];
      /** Alguém teve uma ideia: balão sobre a cabeça. */
      baloes?: { uid: number; texto: string }[];
      /** O tempo que faz onde a câmera está. */
      clima: TipoClima;
      /** Ali a chuva cai como neve. */
      neve: boolean;
      /** Chuvas do planeta: [x, z, raio, força, tempestade], de tempos em tempos. */
      nuvens?: Float32Array;
      /** Raios, curas... que aconteceram agora. */
      efeitos?: EfeitoVisto[];
      /** O que o povo concluiu de algo que Deus fez. */
      leituras?: LeituraDoPovo[];
      /** Quantos grupos ativos existem. */
      grupos: number;
      /** Trilhas batidas (0 a 255 por quadradinho do mapa), de tempos em tempos. */
      trilhas?: Uint8Array;
      /** Na Terra: só uma janela do mapa, com o canto e o lado dela em metros. */
      trilhasTerra?: { dados: Uint8Array; x: number; z: number; lado: number };
      /** Estradas em volta da câmera, quando mudam ou ela anda. */
      vias?: { rotas: ViaVista[]; trechos: TrechoVisto[] };
      /** Ruas das cidades em volta da câmera, quando mudam ou ela anda. */
      cidades?: RuasNaCena[];
      /** Toda a terra que os povos mexeram, quando muda. */
      aterros?: Aterro[];
      /** As estradas com a terra acertada embaixo; vem junto com os aterros. */
      faixas?: Faixa[];
      /** Aldeias, para os nomes no mapa, de tempos em tempos. */
      aldeias?: AldeiaVista[];
      /** Povos que vivem longe, em resumo: [x, z, quanta gente]. Vem junto com as aldeias. */
      longe?: Float32Array;
      /** Cidades com luz elétrica: [x, z, quanta gente]. Vem junto com as aldeias. */
      luzes?: Float32Array;
    }
  | { tipo: 'aparencias'; dados: Float32Array; uids: Uint32Array }
  /** `lugar`: onde a pessoa está no mapa. */
  | { tipo: 'detalhes'; detalhes: DetalhesPessoa | null; uid: number; lugar?: [number, number] }
  | { tipo: 'construcao'; construcao: ConstrucaoVista | null }
  | { tipo: 'descobertas'; lista: DescobertaVista[]; populacao: number }
  | { tipo: 'estatisticas'; dados: EstatisticasVistas }
  | { tipo: 'diario'; eventos: EventoVisto[]; total: number; contagem: Record<string, number> }
  | {
      tipo: 'camada';
      modo: ModoCamada;
      cores: Uint32Array;
      legenda: ItemLegenda[];
      crencas: { id: number; texto: string }[];
    }
  | { tipo: 'ideiaPlantada'; texto: string; resultados: ReacaoIdeia[] }
  | {
      tipo: 'nomes';
      pessoas: { uid: number; nome: string }[];
      grupos: { id: number; nome: string }[];
      ideias: { texto: string; crentes: number }[];
    }
  /** O corpo em que o jogador está (null = saiu dele), e a morte dele, se morreu. */
  | { tipo: 'corpo'; corpo: CorpoVisto | null; morte?: MorteNoCorpo }
  /** Quem ouve e quem fala, para a IA responder por quem ouve. */
  | { tipo: 'conversa'; ouvinte: DetalhesPessoa; fala: string }
  /** uid do bebê em que o jogador nasceu, ou 0 se não há de quem nascer. */
  | { tipo: 'nasceu'; uid: number }
  | { tipo: 'progresso'; fracao: number; anos: number; ano: number }
  | { tipo: 'pessoasAchadas'; busca: BuscaPessoas }
  | { tipo: 'erro'; mensagem: string };

/** Como pintar as pessoas no mapa (camadas de visualização). */
export type ModoCamada = 'nenhuma' | 'grupo' | 'humor' | 'crenca' | 'forca';

/** Um item da legenda de uma camada. cor = RGB empacotado (r*65536 + g*256 + b). */
export interface ItemLegenda {
  cor: number;
  texto: string;
}
