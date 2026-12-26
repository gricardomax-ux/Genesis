import type { Aterro, Faixa } from '../shared/aterros';
import {
  acharLote,
  cidadeEm,
  ficouParaTras,
  foraDasRuas,
  quantoSabe,
  pelaRua,
  raioDoPovo,
  sairAVelha,
  urbanizar,
  vale,
} from './mundo/urbe';
import { BASE_COSTUME, Co, COSTUMES, N_COSTUMES } from '../shared/costumes';
import { costumesDe, costumesDiarios, passarCostume, repartir, segue } from './cultura/costumes';
import { recolherEsteiras } from './ia/acoes/costumes';
import { astros } from '../shared/astros';
import { ALTURA, coordenadas, paraMapa, type Terra } from '../terra/dados';
import { dist, dist2, dx, leste, rumoAte, usarGeometria } from './mundo/geo';
import { acharBerco, CampoTerra, ChaoTerra, RAIO_TERRA } from './mundo/terra-chao';
import {
  caca,
  calorDoClima,
  estacaoNoLugar,
  fertilidade,
  horaEm,
  noiteEm,
  terraDeMamute,
} from './mundo/terra-lugar';
import { NaturezaTerra } from './mundo/terra-natureza';
import { TrilhasTerra } from './mundo/terra-trilhas';
import { nomeCom } from './social/grupos';
import { IndiceGrupos } from './multidao/indice-grupos';
import { Multidao } from './multidao/multidao';
import { arrumarMultidao, trazerPovo } from './multidao/trazer';
import { viverMultidao, viverResumo } from './multidao/vida';
import { juntarFamilias } from './ia/acoes/grupo';
import { acimaDaAgua, indiceMaisProximo } from '../shared/terreno-util';
import { BERCO, Bioma } from '../shared/tipos';
import { Rng } from '../shared/rng';
import { dataDoTempo, DIAS_POR_ANO, SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../shared/calendario';
import type { ConfigMundo, DadosCenario, DadosTerreno } from '../shared/tipos';
import type { DescobertaVista, DetalhesPessoa, EventoVisto, RelacaoVista } from '../shared/protocolo';
import { Anim, LEVANDO, PUXANDO } from '../shared/anim';
import {
  CAMPOS_APARENCIA,
  CAMPOS_QUADRO,
  MAX_PESSOAS,
  MUITA_GENTE,
  TICK_DT,
  TICKS_ENTRE_DECISOES,
} from './constantes';
import { GradeEstatica } from './espacial';
import { GradeDinamica, GradeTerra, type Vizinhos } from './espacial-dinamico';
import { gerarCenario, gerarTerreno } from './mundo/terreno';
import { type Chao, Navegacao } from './mundo/navegacao';
import { type Campo, CampoFluxo } from './mundo/campo-fluxo';
import type { CampoMurado } from './mundo/campo-murado';
import { Recursos } from './mundo/recursos';
import { Animais } from './mundo/animais';
import {
  Construcoes,
  ehBarco,
  ehVolta,
  RAIO_CERCA,
  RAIO_MURALHA,
  MAIOR_RAIO,
  RAIO_CONSTRUCAO,
  ROCA_CHEIA,
  TipoConstrucao,
} from './mundo/construcoes';
import {
  Acao,
  Fase,
  MAX_CRENCAS,
  MAX_RELACOES,
  N_ACOES,
  NECESSIDADES,
  Pessoas,
  Visual,
} from './pessoas/pessoas';
import { GeradorNomes } from './pessoas/nomes';
import { cabeloPorIdade, corDoPano, escalaPorIdade, gerarAparencia } from './pessoas/aparencia';
import { gerarTracos, herdarTracos, N_TRACOS, T, TRACOS_DE_CRIACAO } from './pessoas/tracos';
import { C, CRENCAS_BASICAS, RegistroCrencas } from './cultura/crencas';
import { efeitosDiarios, type DefIdeia } from './cultura/ideias';
import { oQueViram } from './cultura/experimentos';
import {
  CHANCE_INICIAL,
  CONHECIMENTOS,
  K,
  N_CONHECIMENTOS,
  PALAVRAS,
  somarSaber,
} from './cultura/conhecimentos';
import { Diario, type TipoEvento } from './social/diario';
import { Estatisticas } from './social/estatisticas';
import { surgirPovos } from './social/povos';
import {
  acabarGrupo,
  ajustarRelacaoGrupos,
  criarGrupo,
  elegerLideres,
  campoDoGrupo,
  OBJETIVOS,
  type Grupo,
  recontarMembros,
  saoAliados,
} from './social/grupos';
import { dePe, rebrotar, temObstaculo } from './mundo/arvores';
import {
  lancarNaAgua,
  lugarDaJangada,
  naJangada,
  pescandoNoMeio,
  RAIO_JANGADA,
  recolherJangadas,
} from './ia/jangada';
import { guardarNoMonte, montes, obrasDoTipo, umaObra } from './obras';
import { efeitosDe, ehMoradia } from '../shared/plano';
import { cabemNoPovo, CAIS, ficaLonge, LONGE_NO_MAR, quantosLonge, reservado } from './mundo/sitios';
import { lugarDe, LUGARES, vagasFixas, alcanceDe } from '../shared/lugares';
import {
  avancoDe,
  avancosDiarios,
  casasDoPovo,
  faltaLugar,
  noResto,
  chaveSemVaga,
  riscoDeVelhice,
  trabalhoDaCidade,
} from './cidade';
import { envelhecer } from './desgaste';
import { guardarModelo, nomeDaNovidade } from './planejar';
import { calorDaCama, CAMA, casaDaCama } from './ia/acoes/sobrevivencia';
import { M } from '../shared/materiais';
import { Clima, crescimento, frioDoTempo } from './mundo/clima';
import { ClimaTerra, neva } from './mundo/clima-terra';
import { abrigado, cairRaio, passoClima, sofrerPraga } from './deus';
import type { EfeitoVisto, LeituraDoPovo, TipoClima } from '../shared/poderes';
import { Contexto } from './ia/contexto';
import { ACOES } from './ia/acoes';
import { conduzir, type Encarnado, morrerEncarnado, vivePorSi } from './encarnar';
import type { MorteNoCorpo } from '../shared/encarnar';
import { marcarFeita, obraDaOrdem, type Ordem, ordemVista, passoOrdens, seguirOrdem } from './ia/ordens';
import { feitio, gastarPanos } from './ia/acoes/oficina';
import { animDoTrabalho, materialNasMaos, pegarCarrinho, Tarefa } from './ia/oficio';
import { oQuePuxa, puxando, recolherPuxados, sePuxa } from './ia/puxar';
import { Modo, alvoValido, fazerAqui, irAPessoa, terminar } from './ia/util';
import {
  FALAS_IDEIA,
  experiencia,
  estalosDiarios,
  experienciasDiarias,
  observarVizinhos,
  podeAprender,
} from './cultura/descobertas';
import { influenciaDiaria } from './cultura/influencia';
import { passo, passoFluxo, ResultadoPasso } from './ia/movimento';
import {
  estradasDiarias,
  naEstrada,
  pelaEstrada,
  pelaMuralha,
  porPortoes,
  povoSabe,
  type Via,
} from './mundo/estradas';
import { Trilhas } from './mundo/trilhas';
import {
  type HistoricoTrocas,
  medirCidades,
  type Negocio,
  procurarNegocios,
  rotinaAldeias,
} from './social/aldeias';
import { type Ataque, contarBaixa, type Guerra, passoAtaques, rotinaGuerras } from './social/guerras';

/** Taxas das necessidades, em pontos por dia de jogo. */
const TAXA = {
  comida: 55,
  agua: 75,
  energiaAcordado: 60,
  energiaDormindo: 260,
  saudeFome: 30,
  saudeSede: 70,
  saudeExaustao: 10,
  saudeFrio: 12,
  saudeRecupera: 12,
};

/** Temperatura ambiente (0 a 100) por estação. */
const CALOR_ESTACAO: Record<string, number> = { Primavera: 70, Verão: 90, Outono: 60, Inverno: 25 };

/** Duração da gravidez, em dias de jogo (o ano tem 40 dias). */
const DIAS_GRAVIDEZ = 24;
/** Intervalo mínimo entre partos, em dias. */
const INTERVALO_PARTOS = 14;

/** Acontecimentos que mudam a sociedade inteira: aparecem na tela mesmo sem ninguém marcado. */
const GRANDES = new Set<TipoEvento>(['lider', 'aldeia', 'povo', 'guerra']);

/** Ações em que a pessoa corre. */
const CORRENDO = new Set<number>([
  Acao.Fugir,
  Acao.Brigar,
  Acao.Matar,
  Acao.Proteger,
  Acao.Cacar,
  Acao.Vingar,
  Acao.Atacar,
]);

/** Crença inicial média de cada grupo (antes da variação). */
const CRENCA_BASE: Partial<Record<C, number>> = {
  [C.Espiritos]: 0.35,
  [C.EnterrarMortos]: 0.1,
  [C.DividirComida]: 0.3,
  [C.RespeitarVelhos]: 0.3,
  [C.TriboPrimeiro]: 0.2,
  [C.FogoSagrado]: 0.1,
  [C.CasalParaVida]: 0.2,
};

/**
 * O mundo simulado. Roda dentro do worker; a tela só recebe "fotografias" (quadros).
 * Tudo aqui é determinístico: mesma configuração => mesma história.
 */
/** Ações que cada objetivo de bando estimula (mesma ordem de OBJETIVOS). */
const SEM_BONUS = new Float32Array(N_ACOES);
/** No escuro, o trabalho de mato perde a graça: quase todo mundo volta para o acampamento. */
const PENA_NOITE = new Float32Array(N_ACOES);
for (const [a, v] of [
  [Acao.Explorar, 0.3],
  [Acao.Forragear, 0.25],
  [Acao.Cacar, 0.45],
  [Acao.Pescar, 0.3],
  [Acao.FazerFerramenta, 0.15],
  [Acao.PintarCaverna, 0.2],
  [Acao.Plantar, 0.3],
  [Acao.Domesticar, 0.3],
  [Acao.Migrar, 0.4],
  [Acao.Trocar, 0.4],
] as const)
  PENA_NOITE[a] = v;
const BONUS_OBJETIVO: Float32Array[] = [
  [
    [Acao.Cacar, 0.12],
    [Acao.FazerFerramenta, 0.05],
  ],
  [
    [Acao.Proteger, 0.1],
    [Acao.Construir, 0.05],
  ],
  [
    [Acao.Coletar, 0.06],
    [Acao.GuardarComida, 0.08],
    [Acao.DividirComida, 0.08],
  ],
  [
    [Acao.Construir, 0.1],
    [Acao.FazerFogo, 0.08],
  ],
].map((l) => {
  const v = new Float32Array(N_ACOES);
  for (const [a, x] of l) v[a] = x;
  return v;
});

const BUSCAR_COMIDA = new Set<number>([Acao.Cacar, Acao.Coletar, Acao.Forragear, Acao.Pescar, Acao.Plantar]);

/** Lugar do mapa antigo num mundo que é a Terra. */
/** Construções que ficam: não cabem em cima de árvore, de pedra grande nem na boca de uma caverna. */
const FIRMES = new Set([
  TipoConstrucao.Abrigo,
  TipoConstrucao.Cabana,
  TipoConstrucao.Casa,
  TipoConstrucao.Celeiro,
  TipoConstrucao.Totem,
  TipoConstrucao.Forno,
  TipoConstrucao.Esteira,
  TipoConstrucao.Tear,
  TipoConstrucao.Moenda,
  TipoConstrucao.Poco,
  ...LUGARES.filter((l) => l.raio > 0 && !l.naAgua).map((l) => l.tipo),
]);
const SEM_TERRENO: DadosTerreno = {
  n: 2,
  tamanho: 1,
  alturas: new Float32Array(4),
  biomas: new Uint8Array(4),
  aguaDoce: new Float32Array(4).fill(NaN),
};

/** O quanto a roça cresce: terra virada pelo arado dá mais, e a que alguém regou não sente o sol. */
const viço = (terra: number, tempo: number): number =>
  (terra & 15 ? 1.4 : 1) * (terra >> 4 ? Math.max(1, tempo) * 1.15 : tempo);

export class Simulacao {
  readonly rng: Rng;
  readonly terreno: DadosTerreno;
  readonly cenario: DadosCenario;
  readonly nav: Chao;
  /** O planeta, quando o mundo é a Terra (nos mapas antigos, null). */
  readonly globo: ChaoTerra | null = null;
  readonly natureza: NaturezaTerra | null = null;
  /** Onde a civilização começou: a data e o tempo do mundo são os de lá. */
  readonly casa: [number, number] = [0, 0];
  /** Caminho até a água doce mais próxima a partir de qualquer ponto. */
  readonly campoAgua: Campo;
  readonly recursos: Recursos | NaturezaTerra;
  readonly pessoas = new Pessoas();
  readonly nomes: GeradorNomes;
  readonly grupos: Grupo[] = [];
  /** Quem vive longe da câmera, em resumo (ver multidao/). */
  readonly multidao = new Multidao();
  /** Povos com gente vivendo por inteiro. */
  gruposCheios: Grupo[] = [];
  /** Alguém entrou ou saiu do mundo: a lista de quem está perto de quem precisa ser refeita. */
  gradeVelha = false;
  /** Ainda há povos à vista da câmera esperando a vez de aparecer (ver multidao/trazer.ts). */
  faltaTrazer = false;
  /** Muda quando um povo nasce, acaba ou muda de lugar. */
  versaoGrupos = 0;
  /** Povos trazidos para viver algo por inteiro, e até quando ficam assim. */
  readonly acordados = new Map<number, number>();
  private readonly indiceGrupos = new IndiceGrupos();
  /** Índices dos membros vivos de cada grupo que vivem por inteiro. */
  readonly membros: number[][] = [];
  /** Último dia em que Deus mexeu na mente de cada pessoa (para o histórico). */
  private readonly ultimaEdicao = new Map<number, number>();
  /** Balões de ideia ainda não enviados à tela. */
  private baloes: { uid: number; texto: string }[] = [];
  /** Ordens de Deus em andamento, por uid; povos em mudança (povo → uid de quem conduz); e quem jurou obedecer. */
  readonly ordens = new Map<number, Ordem>();
  readonly marchas = new Map<number, number>();
  readonly devotos = new Set<number>();
  /** Onde cada pessoa dorme: casa * 8 + vaga, ou -1 (só vale enquanto a ação é Dormir). */
  readonly cama = new Int32Array(MAX_PESSOAS).fill(-1);
  /** Como a vaga foi contada em `cama` (para abrir mundos de quando era de outro jeito). */
  readonly vagasPorCasa: number = CAMA;
  /** Construções de cada povo que pedem conserto, vistas uma vez por dia. */
  readonly reformas = new Map<number, number[]>();
  /** Jeitos de construir que alguém já inventou no mundo (tipo:novidade). */
  readonly novidades = new Set<string>();
  /** Relação entre grupos (-1 a 1), chave "a:b" com a < b. */
  readonly relGrupos = new Map<string, number>();
  readonly animais: Animais;
  readonly construcoes = new Construcoes();
  /** Caminhos batidos de tanto passar gente. */
  readonly trilhas: Trilhas | TrilhasTerra;
  readonly guerras: Guerra[] = [];
  readonly ataques: Ataque[] = [];
  /** Estradas entre povos, e quantas vezes elas mudaram (para a tela). */
  readonly vias: Via[] = [];
  versaoVias = 0;
  /** Povos que já têm ruas. */
  comRuas = 0;
  /** Muda quando uma cidade abre, calça ou asfalta uma rua. */
  versaoRuas = 0;
  /** A terra que os povos mexeram, e quantas vezes mudou (para a tela). */
  aterros: Aterro[] = [];
  /** A terra acertada embaixo das estradas (ver mundo/rede.ts). */
  faixas: Faixa[] = [];
  versaoAterros = 0;
  /** A terra mudou desde que as estradas foram niveladas. */
  terraMexida = false;
  /** Alguma obra de estrada avançou: falta cortar a terra embaixo dela. */
  cortar = false;
  /** Onde ela mudou: x, z e raio. */
  readonly mexidos: [number, number, number][] = [];
  /** Quantas vezes a rede de estradas mudou de desenho. */
  versaoRede = 0;
  /** Muralhas prontas e por onde se passa em cada uma: refeito a cada segundo. */
  readonly muralhas: number[] = [];
  readonly portoes = new Map<number, number[]>();
  /** Povos com luz elétrica (1) e com trator (2): refeito a cada dia, só para a tela. */
  private readonly modernos = new Map<number, number>();
  private diaDosModernos = -1;
  /** Os caminhos refeitos em volta das cidades muradas (ver porPortoes). */
  readonly murados = new Map<number, CampoMurado>();
  /** Trocas já feitas entre dois grupos (chave "a:b"). */
  readonly trocas = new Map<string, HistoricoTrocas>();
  /** A melhor troca possível de cada grupo hoje. */
  negocios: (Negocio | null)[] = [];
  /** O que cada viajante (uid) foi trocar. */
  readonly viagens = new Map<number, Negocio>();
  readonly diario = new Diario();
  readonly crencas = new RegistroCrencas();
  /** Ideias plantadas por Deus (id da crença → efeitos). */
  readonly ideias = new Map<number, DefIdeia>();
  /** Reação recente a uma ideia (uid → pensamento até um tempo), mostrada no lugar do pensamento normal. */
  /** Última vez que cada pessoa propôs unir famílias (uid → tempo). */
  readonly ultimaProposta = new Map<number, number>();
  readonly pensamentosDeus = new Map<number, { texto: string; ate: number }>();
  /** O tempo que faz, com sorteio próprio. */
  readonly clima = new Clima();
  /** Na Terra, o tempo de cada região (null nos mapas antigos, em que ele é um só). */
  readonly ceus: ClimaTerra | null = null;
  readonly rngClima: Rng;
  /** Quantas vezes o povo viu cada fenômeno há pouco (o que se repete impressiona menos). */
  readonly costume = new Map<string, { n: number; tempo: number }>();
  /** Raios, curas... e o que o povo concluiu, ainda não enviados à tela. */
  efeitos: EfeitoVisto[] = [];
  /** Árvores pegando fogo depois de um raio. */
  queimando: { x: number; z: number; ate: number }[] = [];
  /** Versão do terreno em que este mundo vive (ver `restaurar`). */
  versaoTerreno = 2;
  leituras: LeituraDoPovo[] = [];
  /** Árvores cortadas: identidade → quando. Rebrotam em alguns anos (ver mundo/arvores.ts). */
  readonly derrubadas = new Map<number, number>();
  /** Materiais que um povo procurou e não achou (povo * 64 + material → até quando nem tenta). */
  readonly semFonte = new Map<number, number>();
  /** Última vez que alguém de cada povo disse em voz alta o que falta na obra. */
  readonly ultimoAviso = new Map<number, number>();
  /** Quando alguém de cada povo testou uma mistura pela última vez. */
  readonly ultimaProva = new Map<number, number>();
  /** Povos que já tiraram cobre do forno. */
  readonly primeiroCobre = new Set<number>();
  /** A pessoa em cujo corpo o jogador está. */
  encarnado: Encarnado | null = null;
  /** Ela acabou de morrer (ainda não enviado à tela). */
  morteNoCorpo: MorteNoCorpo | null = null;
  readonly gradePessoas: Vizinhos;
  readonly gradePedras: Pick<GradeEstatica, 'maisProximo'>;
  /** Entradas de cavernas alcançáveis: [x, z, rotação] por caverna. */
  private readonly cavernasFixas: Float32Array = new Float32Array(0);
  get cavernas(): Float32Array {
    return this.natureza ? this.natureza.cenario.cavernas : this.cavernasFixas;
  }
  /** Buffer temporário para consultas espaciais. */
  readonly bufTemp = new Int32Array(256);
  readonly contexto = new Contexto();
  readonly maldade: number;
  readonly diversidade: number;

  tick = 0;
  tempo = 0;
  ehNoite = false;
  hora = 7;
  estacao = 'Primavera';
  /** Quanto se acha de raiz e folha onde a pessoa da vez está. */
  fertilidade = 1;
  /** Relógio e estação do planeta: hora na longitude 0, estação do norte e onde o Sol está. */
  private relogio = { hora: 7, estacao: 'Primavera', sol: 0 };
  private calorDoLugar = 0;
  mortes = 0;
  /** Séries diárias para a tela de estatísticas. */
  readonly stats = new Estatisticas();
  nascimentos = 0;
  /** Os povos das terras vazias já apareceram (ano 100)? */
  povosSurgidos = false;
  /** Versão da aparência: muda quando alguém nasce, morre ou cresce. */
  versaoAparencia = 0;

  private ultimoCrescimento = 0;
  /** Ticks entre decisões no passo atual (menos ticks quando cada tick vale mais tempo). */
  private intervaloDecisao = TICKS_ENTRE_DECISOES;
  decisoes = 0;
  /** Onde a câmera está e até onde ela vê gente (null = ninguém está olhando). Não faz parte do mundo salvo. */
  /* `pulo`: os anos estão sendo pulados, e ninguém está vendo. */
  olhar: { x: number; z: number; raio: number; pulo?: boolean } | null = null;
  private ritmoDeLonge = 1;
  /** Passando anos de uma vez. */
  private pulando = false;
  private dtAnimais = 0;
  private dtConstrucoes = 0;
  private readonly calorAlvo = new Float32Array(this.pessoas.cap).fill(70);
  private readonly vizinhosPerto = new Uint8Array(this.pessoas.cap);
  readonly ultimoParto = new Float32Array(this.pessoas.cap).fill(-1e9);
  private readonly pontos = new Float64Array(N_ACOES);
  private readonly nomesMortos = new Map<number, string>();
  private readonly descobertos = new Set<number>();
  /** Linha do tempo das descobertas (primeira vez de cada conhecimento no mundo). */
  readonly linhaDoTempo: {
    k: number;
    tempo: number;
    uid: number;
    nome: string;
    grupo: string;
    tipo: 'inicio' | 'descoberta' | 'redescoberta' | 'esquecido';
  }[] = [];
  /** Conhecimentos que já existiram alguma vez (para distinguir redescoberta). */
  private readonly jaExistiu = new Set<number>();
  /** Pessoas marcadas pelo jogador (uids): só elas geram notificações. */
  readonly marcados = new Set<number>();

  constructor(
    readonly config: ConfigMundo,
    terra?: Terra,
  ) {
    usarGeometria(config.tipoTerreno === 'terra' ? RAIO_TERRA : 0);
    this.rng = new Rng(config.semente + ':sim');
    this.rngClima = new Rng(config.semente + ':clima');
    this.maldade = config.maldade ?? 0.5;
    this.diversidade = config.diversidade ?? 0.5;
    this.nomes = new GeradorNomes(new Rng(config.semente + ':nomes'));
    const rngAnimais = new Rng(config.semente + ':animais');
    if (config.tipoTerreno === 'terra') {
      if (!terra) throw new Error('Faltou o mapa da Terra.');
      terra.aterros.por([]);
      terra.aterros.porFaixas([]);
      const globo = (this.globo = new ChaoTerra(terra));
      const natureza = (this.natureza = new NaturezaTerra(terra, config.abundancia));
      natureza.cortada = (chave) => dePe(this, chave) < 0.3;
      this.terreno = SEM_TERRENO;
      this.cenario = natureza.cenario;
      this.nav = globo;
      this.trilhas = new TrilhasTerra();
      this.campoAgua = globo.agua;
      this.recursos = natureza;
      this.gradePedras = natureza.gradePedras;
      this.gradePessoas = new GradeTerra(16, this.pessoas.cap);
      this.animais = new Animais(globo, rngAnimais, config.abundancia, {
        povos: () => this.gruposCheios,
        caca: (x, z) => caca(terra.clima(x, z)),
        elefante: (x, z) => !terraDeMamute(terra.clima(x, z)),
      });
      const { lat, lon } = config.lugar ?? BERCO;
      const p = paraMapa(lat, lon);
      this.casa = acharBerco(globo, p.x, p.z);
      this.ceus = new ClimaTerra((x, z) => terra.clima(x, z), 0, dataDoTempo(0).estacao, this.rngClima);
      this.semearGente(config.populacao, this.casa);
      this.animais.povoar();
      this.primeiroDia();
      return;
    }
    this.terreno = gerarTerreno(config);
    this.cenario = gerarCenario(this.terreno, config);
    const nav = new Navegacao(this.terreno);
    this.nav = nav;
    this.trilhas = new Trilhas(this.terreno.tamanho);
    this.campoAgua = new CampoFluxo(nav, nav.aguaX, nav.aguaZ);
    this.recursos = new Recursos(this.cenario, this.terreno.tamanho, config.abundancia);
    this.animais = new Animais(nav, rngAnimais, config.abundancia, this.terreno.tamanho);
    this.gradePessoas = new GradeDinamica(this.terreno.tamanho, 16, this.pessoas.cap);
    const pd = this.cenario.pedras;
    const px: number[] = [];
    const pz: number[] = [];
    for (let k = 0; k < pd.length; k += 4) {
      px.push(pd[k]);
      pz.push(pd[k + 1]);
    }
    this.gradePedras = new GradeEstatica(
      new Float32Array(px),
      new Float32Array(pz),
      this.terreno.tamanho,
      40,
    );
    this.cavernasFixas = this.ajustarCavernas(this.cenario.cavernas);
    this.semearGente(config.populacao, this.casa);
    this.primeiroDia();
  }

  /** Últimos passos da criação, iguais em qualquer mapa. */
  private primeiroDia(): void {
    this.atualizarRelogio();
    this.gradePessoas.reconstruir(this.pessoas.usados, this.pessoas.vivo, this.pessoas.x, this.pessoas.z);
    // Primeira amostra, para a tela Sociedade já ter números no primeiro dia.
    this.stats.amostrar(this, 0);
  }

  /** Caminhos até um acampamento. */
  criarCampo(x: number, z: number): Campo {
    return this.globo ? new CampoTerra(this.globo, x, z) : new CampoFluxo(this.nav as Navegacao, [x], [z]);
  }

  /**
   * Passa a valer a hora, a estação e o clima deste ponto da Terra (nos mapas antigos é tudo igual).
   * Quem usa volta depois com `situarEmCasa`.
   */
  situar(x: number, z: number): void {
    if (!this.globo) return;
    const c = this.globo.terra.clima(x, z);
    this.hora = horaEm(this.relogio.hora, x);
    this.ehNoite = noiteEm(this.relogio.sol, this.hora, z);
    this.estacao = estacaoNoLugar(this.relogio.estacao, c, z);
    this.fertilidade = fertilidade(c);
    this.calorDoLugar = calorDoClima(c);
  }

  /** O tempo que faz num ponto. */
  climaEm(x: number, z: number): TipoClima {
    return this.ceus ? this.ceus.em(x, z, this.tempo) : this.clima.tipo;
  }

  nevaEm(x: number, z: number): boolean {
    if (!this.globo) return false;
    const c = this.globo.terra.clima(x, z);
    return neva(c, estacaoNoLugar(this.relogio.estacao, c, z));
  }

  readonly crescimentoEm = (x: number, z: number): number => crescimento(this.climaEm(x, z));

  situarEmCasa(): void {
    this.situar(...this.casa);
  }

  /** Garante que a entrada de cada caverna fica num ponto onde dá para andar. */
  private ajustarCavernas(cav: Float32Array): Float32Array {
    const out: number[] = [];
    for (let k = 0; k < cav.length; k += 3) {
      const rot = cav[k + 2];
      for (let d = 0; d <= 24; d += 2) {
        const x = cav[k] + Math.sin(rot) * d * leste(cav[k + 1]);
        const z = cav[k + 1] + Math.cos(rot) * d;
        if (this.nav.passavel(x, z) && this.campoAgua.distanciaEm(x, z) < Infinity) {
          out.push(x, z, rot);
          break;
        }
      }
    }
    return new Float32Array(out);
  }

  // ---------------------------------------------------------------------------
  // População inicial
  // ---------------------------------------------------------------------------

  /**
   * Espalha gente em volta de um lugar, em bandos com famílias, cultura, conhecimentos e relações.
   * `depois`: o mundo já existia, e este é um povo que surgiu numa terra vazia. Devolve quem nasceu assim.
   */
  semearGente(total: number, centro: [number, number], depois = false): number[] {
    const rng = this.rng;
    const p = this.pessoas;
    const primeiro = this.grupos.length;
    const gente: number[] = [];
    // No começo só existem famílias (pequenos grupos de parentes), sem líder e sem tribo organizada.
    const nGrupos = Math.max(2, Math.round(total / 9));
    const meio = this.terreno.tamanho / 2;
    const acampamentos: [number, number][] = [];
    const { globo } = this;
    for (let b = 0; b < nGrupos; b++) {
      for (let t = 0; t < (globo ? 900 : 300); t++) {
        let x: number;
        let z: number;
        if (globo) {
          // Na Terra, os acampamentos se espalham em volta do berço, sempre perto de água doce.
          const a = rng.entre(0, Math.PI * 2);
          const d = b ? Math.sqrt(rng.real()) * (110 + nGrupos * 14 + t * 0.6) : 0;
          x = centro[0] + Math.sin(a) * d * leste(centro[1]);
          z = centro[1] + Math.cos(a) * d;
          if (globo.aguaReta(x, z) === Infinity || !globo.passavel(x, z)) continue;
        } else {
          x = rng.entre(-meio * 0.85, meio * 0.85);
          z = rng.entre(-meio * 0.85, meio * 0.85);
          if (!this.nav.passavel(x, z) || this.nav.altura(x, z) < 1.5 || this.nav.altura(x, z) > 40) continue;
        }
        // Cabe um acampamento em terra seca.
        if (!this.chaoSeco(x, z, 7)) continue;
        // Acampa perto da água (mas não na beira): ninguém quer andar horas para beber.
        const agua = this.campoAgua.distanciaEm(x, z);
        if (agua < 8 || agua > 45 + t * 0.5) continue;
        const distMin = Math.max(28, 150 - t * 0.5);
        if (acampamentos.some(([ax, az]) => dist(ax, az, x, z) < distMin)) continue;
        acampamentos.push([x, z]);
        break;
      }
    }
    if (acampamentos.length === 0) acampamentos.push(centro);

    const tamanhos = acampamentos.map(() => 0);
    for (let k = 0; k < total; k++) tamanhos[k % acampamentos.length]++;

    // Povos: famílias vizinhas vêm do mesmo povo (mesma cultura, aparência e saberes parecidos).
    const nPovos = Math.max(2, Math.round(total / 45));
    const povos = acampamentos.slice(0, nPovos).map(([x, z]) => {
      const cultura = CRENCAS_BASICAS.map((c) => (CRENCA_BASE[c.id as C] ?? 0) + rng.normal() * 0.3);
      cultura[C.Deus] = 0;
      const saberes: number[] = [];
      for (let k = 0; k < N_CONHECIMENTOS; k++) if (rng.chance(CHANCE_INICIAL[k as K] ?? 0)) saberes.push(k);
      return { x, z, cultura, saberes, tom: rng.entre(0, 5) };
    });

    for (let g = 0; g < acampamentos.length; g++) {
      const [gx, gz] = acampamentos[g];
      const bando = criarGrupo(this, '', gx, gz);
      let povo = povos[0];
      for (const pv of povos) if (dist(pv.x, pv.z, gx, gz) < dist(povo.x, povo.z, gx, gz)) povo = pv;
      const tom = povo.tom + rng.entre(-0.4, 0.4);
      const cultura = povo.cultura.map((v) => v + rng.normal() * 0.1);
      cultura[C.Deus] = 0;
      const saberes = povo.saberes;
      const novos: number[] = [];
      const criar = (sexo: number, idade: number): number => {
        let x = gx;
        let z = gz;
        for (let t = 0; t < 10; t++) {
          const tx = gx + rng.entre(-18, 18) * leste(gz);
          const tz = gz + rng.entre(-18, 18);
          if (this.nav.passavel(tx, tz)) {
            x = tx;
            z = tz;
            break;
          }
        }
        const i = p.criar({
          nome: this.nomes.gerar(sexo === 0),
          sexo,
          idade,
          bando,
          x,
          z,
          aparencia: gerarAparencia(rng, tom),
        });
        if (i < 0) return -1;
        p.rumo[i] = rng.entre(-Math.PI, Math.PI);
        gerarTracos(rng, this.maldade, this.diversidade, p.tracos, i * N_TRACOS);
        for (const c of CRENCAS_BASICAS) {
          const v = cultura[c.id] + rng.normal() * 0.25 * (0.5 + this.diversidade);
          if (Math.abs(v) > 0.12) p.definirCrenca(i, c.id, v);
        }
        novos.push(i);
        gente.push(i);
        this.ultimoParto[i] = -1e9;
        if (depois) p.proximaDecisao[i] = this.tick + (i % 20);
        return i;
      };

      let restante = tamanhos[g];
      while (restante > 0) {
        if (restante >= 2 && rng.chance(0.72)) {
          // Família: mulher, talvez um parceiro, e filhos.
          const idadeM = rng.entre(18, 40);
          const mae = criar(0, idadeM);
          restante--;
          let pai = -1;
          if (restante > 0 && rng.chance(0.8)) {
            pai = criar(1, Math.max(17, idadeM + rng.entre(-4, 7)));
            restante--;
            if (pai >= 0 && mae >= 0) {
              p.parceiro[mae] = p.uid[pai];
              p.parceiro[pai] = p.uid[mae];
              p.ajustarRelacao(mae, p.uid[pai], 0.6 + rng.entre(-0.3, 0.3), 0.5, 0.3);
              p.ajustarRelacao(pai, p.uid[mae], 0.6 + rng.entre(-0.3, 0.3), 0.5, 0.3);
            }
          }
          const maxFilhos = Math.min(4, Math.floor((idadeM - 16) / 3));
          const nFilhos = Math.min(restante, rng.inteiro(0, Math.max(0, maxFilhos)));
          for (let f = 0; f < nFilhos && mae >= 0; f++) {
            const idade = rng.entre(0.3, Math.min(15, idadeM - 16));
            const filho = criar(rng.chance(0.5) ? 1 : 0, idade);
            restante--;
            if (filho < 0) continue;
            herdarTracos(rng, p.tracos, mae * N_TRACOS, pai >= 0 ? pai * N_TRACOS : -1, filho * N_TRACOS);
            this.ligarFamilia(mae, pai, filho);
          }
          if (mae >= 0 && pai >= 0 && rng.chance(0.1) && idadeM < 38) {
            p.gravidez[mae] = rng.entre(2, DIAS_GRAVIDEZ);
            p.paiBebe[mae] = p.uid[pai];
          }
        } else {
          const r = rng.real();
          criar(rng.chance(0.5) ? 1 : 0, r < 0.6 ? rng.entre(15, 35) : rng.entre(36, 66));
          restante--;
        }
      }

      // Conhecimentos e ferramentas.
      for (const i of novos) {
        const idade = p.idade[i];
        for (const k of saberes) if (idade >= 10 && rng.chance(idade >= 16 ? 0.85 : 0.4)) p.aprender(i, k);
        if (idade >= 16 && rng.chance(0.03)) p.aprender(i, rng.inteiro(0, 6));
        if (p.sabe(i, K.Ferramenta) && idade >= 12 && rng.chance(0.6))
          p.ferramenta[i] = p.sabe(i, K.Lanca) ? 2 : 1;
        this.calorAlvo[i] = 70;
      }

      // Relações dentro do grupo: cada um conhece alguns outros.
      for (const i of novos) {
        for (let r = 0; r < 7; r++) {
          const j = novos[rng.inteiro(0, novos.length - 1)];
          if (j === i || p.relacao(i, p.uid[j]) >= 0) continue;
          const afinidade = 1 - Math.abs(p.traco(i, T.Amabilidade) - p.traco(j, T.Amabilidade));
          const afeto = rng.normal() * 0.22 + 0.12 + (afinidade - 0.7) * 0.4;
          const respeito = 0.15 + Math.min(0.4, Math.max(0, p.idade[j] - p.idade[i]) / 60);
          p.ajustarRelacao(i, p.uid[j], afeto, afeto * 0.6, respeito - 0.2);
        }
      }
    }

    recontarMembros(this);
    // Relações iniciais entre famílias: vizinhas se conhecem um pouco.
    for (let a = primeiro; a < this.grupos.length; a++)
      for (let b = a + 1; b < this.grupos.length; b++) {
        const d = dist(this.grupos[a].x, this.grupos[a].z, this.grupos[b].x, this.grupos[b].z);
        const r = rng.normal() * 0.15;
        // Quem vive longe demais nem sabe que o outro existe.
        if (d < 1500) ajustarRelacaoGrupos(this, a, b, r + (d < 200 ? 0.1 : 0));
      }
    for (const i of gente) {
      if (p.idade[i] < 12) continue;
      const g = this.grupos[p.bando[i]];
      for (let t = 0; t < 3; t++) {
        const j = gente[rng.inteiro(0, gente.length - 1)];
        if (p.bando[j] === p.bando[i] || p.idade[j] < 12) continue;
        const outro = this.grupos[p.bando[j]];
        if (dist(outro.x, outro.z, g.x, g.z) > 260) continue;
        const afeto = rng.normal() * 0.2 + 0.08;
        p.ajustarRelacao(i, p.uid[j], afeto, afeto * 0.5, 0);
        p.ajustarRelacao(j, p.uid[i], afeto, afeto * 0.5, 0);
      }
    }
    // Cada família leva o nome do mais velho.
    for (const g of this.grupos.slice(primeiro)) {
      let ref = -1;
      for (const i of this.membros[g.id]) if (ref < 0 || p.idade[i] > p.idade[ref]) ref = i;
      g.nome = ref >= 0 ? `Família de ${p.nomes[ref]}` : `Família ${g.id + 1}`;
    }
    if (!depois) {
      this.diario.eventos.length = 0;
      for (const k of Object.keys(this.diario.contagem)) this.diario.contagem[k as TipoEvento] = 0;
    }
    const quando = depois ? this.dataCurta() : 'Ano 1';
    for (const i of gente) p.registrar(i, `${quando}: vive com a ${this.grupos[p.bando[i]].nome}.`);
    for (let k = 0; k < N_CONHECIMENTOS; k++)
      if (!this.descobertos.has(k)) {
        const i = gente.find((q) => p.sabe(q, k));
        if (i === undefined) continue;
        this.descobertos.add(k);
        this.linhaDoTempo.push(
          depois
            ? {
                k,
                tempo: this.tempo,
                uid: p.uid[i],
                nome: p.nomes[i],
                grupo: this.grupos[p.bando[i]].nome,
                tipo: this.jaExistiu.has(k) ? 'redescoberta' : 'descoberta',
              }
            : { k, tempo: 0, uid: 0, nome: '', grupo: '', tipo: 'inicio' },
        );
        this.jaExistiu.add(k);
      }
    return gente;
  }

  /** Liga mãe, pai e filho (uids, listas de filhos e afeto). */
  ligarFamilia(mae: number, pai: number, filho: number): void {
    const p = this.pessoas;
    p.mae[filho] = p.uid[mae];
    p.filhos[mae].push(p.uid[filho]);
    p.ajustarRelacao(mae, p.uid[filho], 0.8, 0.6, 0);
    p.ajustarRelacao(filho, p.uid[mae], 0.8, 0.8, 0.5);
    if (pai >= 0) {
      p.pai[filho] = p.uid[pai];
      p.filhos[pai].push(p.uid[filho]);
      p.ajustarRelacao(pai, p.uid[filho], 0.65, 0.5, 0);
      p.ajustarRelacao(filho, p.uid[pai], 0.65, 0.7, 0.5);
    }
    // Irmãos se conhecem.
    for (const u of p.filhos[mae]) {
      const irmao = p.indiceDoUid(u);
      if (irmao < 0 || irmao === filho) continue;
      p.ajustarRelacao(filho, u, 0.45, 0.4, 0.1);
      p.ajustarRelacao(irmao, p.uid[filho], 0.45, 0.4, 0);
    }
  }

  velocidadeBase(i: number): number {
    const p = this.pessoas;
    const idade = p.idade[i];
    const v = idade < 6 ? 1.3 : idade < 14 ? 1.8 : idade > 55 ? 1.5 : 2.1;
    return v * (p.saude[i] < 30 ? 0.6 : 1);
  }

  atualizarRelogio(): void {
    const d = dataDoTempo(this.tempo);
    this.hora = d.hora + d.minuto / 60;
    this.ehNoite = this.hora >= 20 || this.hora < 6;
    this.estacao = d.estacao;
    if (!this.globo) return;
    this.relogio = { hora: this.hora, estacao: d.estacao, sol: astros(this.tempo).sol[1] };
    this.situarEmCasa();
  }

  /** Data curta para históricos: "Ano 2, Verão". */
  dataCurta(): string {
    const d = dataDoTempo(this.tempo);
    return `Ano ${d.ano}, ${this.globo ? this.estacao : d.estacao}`;
  }

  evento(tipo: TipoEvento, texto: string, uids: number[] = []): void {
    if (tipo === 'violencia') this.stats.contarViolencia();
    this.diario.registrar(this.tempo, tipo, texto, uids);
  }

  /** Evento pequeno da vida de alguém: só vai para o diário se a pessoa estiver marcada. */
  eventoPessoal(i: number, tipo: TipoEvento, texto: string): void {
    if (this.marcados.has(this.pessoas.uid[i])) this.evento(tipo, texto, [this.pessoas.uid[i]]);
    else if (tipo === 'violencia') this.stats.contarViolencia();
  }

  nomeDoMorto(uid: number): string {
    return this.nomeConhecido(uid) || 'alguém';
  }

  /** O nome de alguém, vivo ou morto, ou vazio se ninguém o conheceu. */
  nomeConhecido(uid: number): string {
    if (!uid) return '';
    const i = this.pessoas.indiceDoUid(uid);
    if (i >= 0) return this.pessoas.nomes[i];
    const q = this.multidao.registro(uid);
    return (q >= 0 ? this.multidao.fichas[q]?.nome : this.nomesMortos.get(uid)) ?? '';
  }

  lembrarNome(uid: number, nome: string): void {
    this.nomesMortos.set(uid, nome);
  }

  // ---------------------------------------------------------------------------
  // Povos vistos e em resumo
  // ---------------------------------------------------------------------------

  /** Todos os vivos, perto e longe. */
  get populacao(): number {
    return this.pessoas.vivos + this.multidao.total + this.foraDeVista;
  }

  /** Gente das cidades que é só contada. */
  get foraDeVista(): number {
    let n = 0;
    for (const g of this.grupos) n += g.fora;
    return n;
  }

  tamanho(g: number): number {
    return (this.membros[g]?.length ?? 0) + this.multidao.tamanho(g) + (this.grupos[g]?.fora ?? 0);
  }

  /** Vive, por inteiro ou em resumo? */
  vive(uid: number): boolean {
    return this.pessoas.indiceDoUid(uid) >= 0 || this.multidao.registro(uid) >= 0;
  }

  /** Povos com acampamento a menos de `raio` metros. */
  gruposPerto(x: number, z: number, raio: number): Grupo[] {
    return this.indiceGrupos.perto(this, x, z, raio);
  }

  viverResumo(g: number): void {
    viverResumo(this, g);
  }

  /** `par` perdeu o companheiro `uid`, que vivia noutro lugar. */
  enviuvar(par: number, uid: number): void {
    const q = this.multidao.registro(par);
    if (q >= 0 && this.multidao.par[q] === uid) this.multidao.par[q] = 0;
  }

  /** O que se vê na cidade de um povo: 1, luz elétrica; 2, trator; 4, satélite (somados). */
  readonly temDeNovo = (g: number): number => {
    const dia = Math.floor(this.tempo / 600);
    if (dia !== this.diaDosModernos) {
      this.diaDosModernos = dia;
      this.modernos.clear();
    }
    let t = this.modernos.get(g);
    if (t === undefined) {
      t =
        g < 0
          ? 0
          : (povoSabe(this, g, K.Lampada) ? 1 : 0) +
            (povoSabe(this, g, K.Trator) ? 2 : 0) +
            (povoSabe(this, g, K.Satelite) ? 4 : 0) +
            (this.grupos[g].tracado ? 8 : 0);
      this.modernos.set(g, t);
    }
    return t;
  };

  /** Neste mundo, o que fica fora das ruas já tem estrada de acesso (ver mundo/sitios.ts). */
  comAcessos = 1;

  /** Quantas pessoas do povo sabem cada coisa. */
  saberDoGrupo(g: number): Uint16Array {
    const n = new Uint16Array(N_CONHECIMENTOS);
    for (const i of this.membros[g] ?? []) somarSaber(this.pessoas.conheceBits, i, n);
    return n;
  }

  /** A família `de` vai viver com o povo `para`; quem fala por ele é o líder, ou o mais velho. */
  receberFamilia(para: number, de: number): void {
    const p = this.pessoas;
    if (!this.membros[de]?.length || !this.membros[para]?.length) return;
    let chefe = p.indiceDoUid(this.grupos[para].lider);
    if (chefe < 0)
      for (const i of this.membros[para]) if (chefe < 0 || p.idade[i] > p.idade[chefe]) chefe = i;
    juntarFamilias(this, chefe, de, Math.max(0, this.grupos[para].objetivo));
  }

  /** Traz para viver por inteiro o povo de alguém, ou o povo g, porque o jogador quer mexer com ele. */
  acordar(alvo: { uid: number } | { grupo: number }): void {
    const m = this.multidao;
    const q = 'uid' in alvo ? m.registro(alvo.uid) : -1;
    const i = 'uid' in alvo ? this.pessoas.indiceDoUid(alvo.uid) : -1;
    const g = 'grupo' in alvo ? alvo.grupo : q >= 0 ? m.grupo[q] : i >= 0 ? this.pessoas.bando[i] : -1;
    if (g < 0 || !this.olhar) return;
    usarGeometria(this.globo ? RAIO_TERRA : 0);
    if (m.resumos.has(g)) trazerPovo(this, g);
    this.arrumarGrade();
    this.acordados.set(g, Math.max(this.acordados.get(g) ?? 0, this.tempo + SEGUNDOS_POR_DIA / 2));
  }

  private arrumarGrade(): void {
    if (!this.gradeVelha) return;
    this.gradeVelha = false;
    const p = this.pessoas;
    this.gradePessoas.reconstruir(p.usados, p.vivo, p.x, p.z);
  }

  /** Põe para viver por inteiro quem a câmera vê, e em resumo quem ficou longe. */
  arrumarMultidao(): void {
    usarGeometria(this.globo ? RAIO_TERRA : 0);
    arrumarMultidao(this);
    this.arrumarGrade();
  }

  // ---------------------------------------------------------------------------
  // Passo da simulação
  // ---------------------------------------------------------------------------

  /**
   * Avança a simulação em um tick de TICK_DT × escala segundos de jogo.
   * Escala 1 é o normal; em velocidades muito altas e no "pular 1 ano" usamos passos maiores
   * (menos ticks, mesma lógica) para não travar o celular.
   */
  passo(escala = 1): void {
    usarGeometria(this.globo ? RAIO_TERRA : 0);
    const dt = TICK_DT * escala;
    const antes = this.tempo;
    this.pulando = escala >= 10;
    this.intervaloDecisao = Math.max(2, Math.ceil(TICKS_ENTRE_DECISOES / escala));
    this.tick++;
    this.tempo += dt;
    const p = this.pessoas;
    if (escala >= 4 || this.tick % 3 === 0) this.gradePessoas.reconstruir(p.usados, p.vivo, p.x, p.z);

    if (this.tick % 25 === 0) this.arrumarMultidao();

    this.dtAnimais += dt;
    if (this.tick % (this.pulando ? 10 : 5) === 0) {
      this.animais.atualizar(this.dtAnimais, this.gradePessoas, p.x, p.z);
      this.dtAnimais = 0;
    }
    this.dtConstrucoes += dt;
    const passada = this.pulando ? 4 : 1;
    if (Math.floor(this.tempo) !== Math.floor(antes)) this.atualizarRelogio();
    if (Math.floor(this.tempo / passada) !== Math.floor(antes / passada)) {
      this.recursos.crescer(
        (this.tempo - this.ultimoCrescimento) / SEGUNDOS_POR_DIA,
        this.globo ? this.relogio.estacao : this.estacao,
        this.crescimentoEm,
      );
      this.ultimoCrescimento = this.tempo;
      this.construcoes.atualizar(this.dtConstrucoes, SEGUNDOS_POR_DIA);
      passoClima(this, this.dtConstrucoes);
      this.dtConstrucoes = 0;
      this.listarRocas();
      recolherJangadas(this);
      recolherPuxados(this);
      passoAtaques(this);
      passoOrdens(this);
    }
    if (Math.floor(this.tempo / SEGUNDOS_POR_DIA) !== Math.floor(antes / SEGUNDOS_POR_DIA))
      this.rotinaDiaria();

    const porDia = dt / SEGUNDOS_POR_DIA;
    this.ritmoDeLonge = this.ritmoPara(escala);
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      // Quem está longe da câmera vive o mesmo tempo em passos maiores.
      const k = this.ritmo(i);
      if (k > 1 && (this.tick + i) % k !== 0) continue;
      this.situar(p.x[i], p.z[i]);
      this.necessidadesRapidas(i, porDia * k, dt * k);
      const lento = this.pulando ? 20 : 10;
      if ((this.tick + i) % lento === 0) {
        this.necessidadesLentas(i, porDia * lento);
        if (!p.vivo[i]) continue;
      }
      this.executar(i, dt * k);
    }
    this.situarEmCasa();
  }

  /**
   * De quantos em quantos ticks se cuida de quem está longe da câmera (sempre um divisor de 10).
   * Com pouca gente, ou sem câmera, todos são cuidados em todos os ticks.
   */
  private ritmoPara(escala: number): number {
    if (!this.olhar || !this.globo || this.pessoas.vivos < MUITA_GENTE) return 1;
    return escala <= 4 ? 5 : 2;
  }

  /** De quantos em quantos ticks a pessoa i é cuidada agora. */
  private ritmo(i: number): number {
    if (this.pulando) return this.ritmoNoPulo(i);
    const k = this.ritmoDeLonge;
    if (k === 1) return 1;
    const { x, z, raio } = this.olhar!;
    const p = this.pessoas;
    if (this.encarnado?.uid === p.uid[i]) return 1;
    return Math.abs(p.z[i] - z) < raio && Math.abs(dx(p.x[i], p.z[i], x, z)) < raio ? 1 : k;
  }

  /**
   * Pulando anos, cada um é visitado só quando algo pode mudar: quem dorme, a cada 10 s; quem
   * trabalha parado ou anda, a cada 5. Briga e fuga continuam segundo a segundo.
   */
  private ritmoNoPulo(i: number): number {
    const p = this.pessoas;
    const fase = p.fase[i];
    const a = p.acao[i];
    if (fase === Fase.Livre || CORRENDO.has(a) || this.encarnado?.uid === p.uid[i]) return 1;
    return a === Acao.Dormir ? 10 : 5;
  }

  /** Para o que se avalia só de vez em quando: verdadeiro em 1 de cada `n` vezes da pessoa i. */
  deVezEmQuando(i: number, n: number): boolean {
    const k = this.ritmo(i);
    return (k === 1 ? this.tick : Math.floor((this.tick + i) / k)) % n === i % n;
  }

  /** Necessidades rápidas: a cada tick. */
  private necessidadesRapidas(i: number, porDia: number, dt: number): void {
    const p = this.pessoas;
    const dormindo = p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo;
    const fator = (dormindo ? 0.5 : 1) * (p.idade[i] < 3 ? 0.6 : 1) * porDia;
    p.idade[i] += dt / SEGUNDOS_POR_ANO;
    p.comida[i] = Math.max(0, p.comida[i] - TAXA.comida * fator);
    p.agua[i] = Math.max(0, p.agua[i] - TAXA.agua * fator);
    if (dormindo) p.energia[i] = Math.min(100, p.energia[i] + TAXA.energiaDormindo * porDia);
    else p.energia[i] = Math.max(0, p.energia[i] - TAXA.energiaAcordado * porDia);
  }

  /** Necessidades lentas, emoções e saúde: a cada 10 ticks (porDia já vem multiplicado). */
  private necessidadesLentas(i: number, porDia: number): void {
    const p = this.pessoas;
    const dormindo = p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo;
    const idade = p.idade[i];
    let alvo = (CALOR_ESTACAO[this.estacao] ?? 60) - (this.ehNoite ? 25 : 0);
    alvo += this.calorDoLugar;
    const vestido = p.sabe(i, K.Roupa) || p.tecido[i] > 0;
    if (vestido) alvo += p.tecido[i] > 0 ? 25 : 20;
    if (dormindo) {
      const g = this.grupos[p.bando[i]];
      if (g && Math.abs(dx(p.x[i], p.z[i], g.x, g.z)) < 30 && Math.abs(g.z - p.z[i]) < 30) {
        alvo += calorDaCama(this, i);
      }
      // Dormir colado nos outros aquece; sozinho, não.
      alvo += Math.min(4, this.vizinhosPerto[i]) * 3;
    }
    const frio = frioDoTempo(this.climaEm(p.x[i], p.z[i]));
    if (frio && !abrigado(this, i)) alvo -= frio;
    const fogoPerto = this.fogoAcesoPerto(p.x[i], p.z[i], 7) >= 0;
    if (fogoPerto) alvo = Math.max(alvo, 95);
    this.calorAlvo[i] = Math.min(100, alvo);
    this.vizinhosPerto[i] = Math.min(255, this.gradePessoas.consultar(p.x[i], p.z[i], 10, this.bufTemp) - 1);
    const velCalor = (vestido ? 20 : 40) * porDia * 4;
    p.calor[i] += Math.max(-velCalor, Math.min(velCalor * 2, this.calorAlvo[i] - p.calor[i]));

    const adulto = idade >= 16;
    p.companhia[i] = Math.max(
      0,
      Math.min(100, p.companhia[i] + (this.vizinhosPerto[i] > 0 ? 50 : -40) * porDia),
    );
    if (adulto && idade < 55)
      p.reproducao[i] = Math.max(0, p.reproducao[i] - 30 * (0.3 + p.traco(i, T.Libido)) * porDia);
    // Status tende ao respeito que a pessoa tem (líderes e pais de família ficam mais altos).
    const piso =
      (this.grupos[p.bando[i]]?.lider === p.uid[i] ? 60 : 20) + Math.min(20, p.filhos[i].length * 5);
    p.status[i] = Math.max(Math.min(p.status[i], piso), p.status[i] - 5 * porDia);
    p.sentido[i] = Math.max(0, p.sentido[i] - 8 * (0.2 + p.traco(i, T.Fe)) * porDia);
    p.curiosidade[i] = Math.max(0, p.curiosidade[i] - 14 * (0.2 + p.traco(i, T.Curiosidade)) * porDia);
    // Sozinho no mato a pessoa fica insegura (de noite, muito mais); junto dos outros, tranquila.
    const sozinho = this.vizinhosPerto[i] === 0;
    p.seguranca[i] = Math.max(
      0,
      Math.min(100, p.seguranca[i] + (sozinho ? (this.ehNoite ? -45 : -12) : 15) * porDia),
    );
    if (sozinho && this.ehNoite && !fogoPerto) this.perigoDaNoite(i, dormindo);

    // Emoções voltam ao normal com o tempo.
    const k = porDia * 3;
    p.medo[i] = Math.max(0, p.medo[i] - k * 0.5);
    p.raiva[i] = Math.max(0, p.raiva[i] - k * 0.3 * (1.2 - p.traco(i, T.Rancor)));
    p.tristeza[i] = Math.max(0, p.tristeza[i] - k * 0.05);
    const bem =
      (p.comida[i] + p.agua[i] + p.energia[i] + p.saude[i] + p.calor[i] + p.companhia[i] + p.sentido[i]) /
      700;
    const alvoFel = Math.max(
      0,
      Math.min(1, bem * 1.1 - p.tristeza[i] * 0.6 - p.medo[i] * 0.3 - p.traco(i, T.Neuroticismo) * 0.15),
    );
    p.felicidade[i] += (alvoFel - p.felicidade[i]) * Math.min(1, k);

    let saude = p.saude[i];
    if (p.comida[i] <= 0) saude -= TAXA.saudeFome * porDia;
    if (p.agua[i] <= 0) saude -= TAXA.saudeSede * porDia;
    if (p.energia[i] <= 0) saude -= TAXA.saudeExaustao * porDia;
    if (p.calor[i] < 15) saude -= TAXA.saudeFrio * porDia;
    if (!p.doente[i] && p.comida[i] > 35 && p.agua[i] > 35 && p.energia[i] > 20 && p.calor[i] > 25)
      saude += TAXA.saudeRecupera * porDia;
    p.saude[i] = Math.min(100, saude);
    const comPraga = p.doente[i] > 0;
    if (comPraga) sofrerPraga(this, i, porDia);
    if (p.saude[i] <= 0) {
      const causa = comPraga
        ? 'da praga'
        : p.agua[i] <= 0
          ? 'de sede'
          : p.comida[i] <= 0
            ? 'de fome'
            : p.calor[i] < 15
              ? 'de frio'
              : p.energia[i] <= 0
                ? 'de exaustão'
                : 'de doença';
      this.morrer(i, causa);
    }
  }

  /**
   * De noite, quem está sozinho longe do fogo pode ser atacado por uma fera
   * (dormindo, a chance é bem maior). Em grupo ou perto do fogo, nada acontece.
   */
  private perigoDaNoite(i: number, dormindo: boolean): void {
    const p = this.pessoas;
    const dentro =
      dormindo &&
      this.cama[i] >= 0 &&
      this.construcoes.ativo[casaDaCama(this.cama[i])] &&
      this.construcoes.tipo[casaDaCama(this.cama[i])] !== TipoConstrucao.Abrigo;
    if (dentro) return;
    // ~6% por noite dormindo sozinho ao relento, ~1,5% acordado.
    if (!this.rng.chance(dormindo ? 0.0003 : 0.000075)) return;
    const grave = this.rng.entre(25, 70) * (p.idade[i] < 12 ? 1.5 : 1);
    p.saude[i] = Math.max(0, p.saude[i] - grave);
    p.medo[i] = 1;
    p.seguranca[i] = 0;
    const nome = p.nomes[i];
    const o = p.sexo[i] === 0 ? 'a' : 'o';
    if (p.saude[i] <= 0) {
      this.morrer(i, `atacad${o} por uma fera, sozinh${o} na noite`);
      return;
    }
    p.lembrar(i, {
      tipo: 'fera',
      texto: `Uma fera me atacou quando eu estava sozinh${o} no escuro.`,
      forca: 1,
      tempo: this.tempo,
      x: p.x[i],
      z: p.z[i],
    });
    p.registrar(i, `${this.dataCurta()}: foi atacad${o} por uma fera durante a noite, sozinh${o}.`);
    this.eventoPessoal(
      i,
      'violencia',
      `${nome} foi atacad${o} por uma fera enquanto estava sozinh${o} no escuro.`,
    );
    // Aprende do jeito difícil que é perigoso ficar longe do grupo.
    if (p.idade[i] >= 6) p.definirCrenca(i, C.TriboPrimeiro, p.crenca(i, C.TriboPrimeiro) + 0.08);
  }

  /** Executa a ação atual de uma pessoa e decide uma nova quando for a hora. */
  private executar(i: number, dt: number): void {
    const p = this.pessoas;
    if (this.encarnado?.uid === p.uid[i] && !vivePorSi(this, i)) return conduzir(this, i, dt);
    // Interrupção por urgência: sede, fome ou frio críticos no meio de outra coisa.
    const k = this.ritmo(i);
    if (
      Math.floor((this.tick + i) / k) % Math.ceil(this.intervaloDecisao / k) === 0 &&
      p.fase[i] !== Fase.Livre
    ) {
      const acao = p.acao[i];
      const luta = acao === Acao.Brigar || acao === Acao.Matar || acao === Acao.Fugir || acao === Acao.Atacar;
      const urgenteAgua = p.agua[i] < 15 && acao !== Acao.Beber;
      const urgenteComida =
        p.comida[i] < 12 && acao !== Acao.Comer && acao !== Acao.Forragear && acao !== Acao.Beber;
      const urgenteFrio =
        p.calor[i] < 12 && acao !== Acao.Aquecer && acao !== Acao.Dormir && acao !== Acao.FazerFogo;
      if (!luta && (urgenteAgua || urgenteComida || urgenteFrio) && !naJangada(this, i)) terminar(this, i);
    }
    if (p.fase[i] === Fase.Livre) {
      if (this.tick >= p.proximaDecisao[i]) {
        this.decidir(i);
        this.decisoes++;
        p.proximaDecisao[i] = this.tick + this.intervaloDecisao;
      } else {
        p.visual[i] = Visual.Parado;
        return;
      }
    }
    if (p.fase[i] === Fase.Indo) {
      // Pelos caminhos curvos, passos curtos; em linha reta, um só.
      const n = dt > 2.5 && p.modo[i] !== Modo.Ponto ? 2 : 1;
      for (let k = 0; k < n && p.fase[i] === Fase.Indo; k++) this.mover(i, dt / n);
    } else if (p.fase[i] === Fase.Fazendo) {
      if (this.ordens.size) marcarFeita(this, i);
      if (!this.pulando) return ACOES[p.acao[i]].fazer(this, i, dt);
      // Um passo longo vale vários curtos: cada etapa do trabalho termina na hora certa.
      for (let resta = dt; resta > 1e-3 && p.vivo[i] && p.fase[i] === Fase.Fazendo;) {
        const t = p.timer[i];
        const q = p.acao[i] === Acao.Dormir ? resta : Math.min(resta, t > 0.05 && t < 1e5 ? t : 1);
        ACOES[p.acao[i]].fazer(this, i, q);
        resta -= q;
      }
    }
  }

  /** Um passo até um ponto do caminho, sem perder o alvo de verdade. */
  private passoPara(i: number, [x, z]: [number, number], dt: number): ResultadoPasso {
    const p = this.pessoas;
    const [ax, az] = [p.alvoX[i], p.alvoZ[i]];
    [p.alvoX[i], p.alvoZ[i]] = [x, z];
    const r = passo(p, this.nav, i, dt, 0.6);
    [p.alvoX[i], p.alvoZ[i]] = [ax, az];
    return r === ResultadoPasso.Chegou ? ResultadoPasso.Andando : r;
  }

  /** Anda em direção ao alvo da ação atual. */
  mover(i: number, dt: number): void {
    const p = this.pessoas;
    const correndo = CORRENDO.has(p.acao[i]);
    const [x, z] = [p.x[i], p.z[i]];
    // Na terra batida se anda mais rápido.
    p.velocidade[i] =
      this.velocidadeBase(i) * (correndo ? 1.7 : 1) * (1 + 0.25 * this.trilhas.desgaste(x, z));
    const fator = this.nav.fatorVelocidade(x, z);
    // Na ponte não se anda com água na cintura.
    if (fator < 0.5 && this.vias.length && this.trilhas.desgaste(x, z) > 0.8) p.velocidade[i] *= 1.25 / fator;
    if (fator === 1) {
      // Num passo longo, a trilha fica marcada no caminho todo.
      const n = dt > 1.5 ? 3 : 1;
      const v = (p.velocidade[i] * dt) / n;
      for (let k = 0; k < n; k++)
        this.trilhas.pisar(
          x + Math.sin(p.rumo[i]) * v * k * leste(z),
          z + Math.cos(p.rumo[i]) * v * k,
          dt / n,
        );
    }
    let r: ResultadoPasso;
    // Os caminhos já medidos passam pelos portões por conta própria (ver porPortoes).
    let peloCampo = false;
    const porta = (c: Campo, qual: number) => (this.muralhas.length ? porPortoes(this, i, c, qual) : c);
    switch (p.modo[i]) {
      case Modo.CampoAgua:
        peloCampo = true;
        r = passoFluxo(p, this.nav, porta(this.campoAgua, -1), i, dt, p.raio[i]);
        break;
      case Modo.CampoGrupo: {
        const rua = pelaRua(this, i, this.grupos[p.bando[i]].x, this.grupos[p.bando[i]].z);
        if (rua) {
          r = this.passoPara(i, rua, dt);
          if (r === ResultadoPasso.Andando) break;
        }
        const campo = campoDoGrupo(this, p.bando[i]);
        peloCampo = true;
        r = campo
          ? passoFluxo(p, this.nav, porta(campo, p.bando[i]), i, dt, p.raio[i])
          : ResultadoPasso.Chegou;
        break;
      }
      case Modo.OutroGrupo: {
        const campo = campoDoGrupo(this, p.alvoRecurso[i]);
        if (!campo) return terminar(this, i);
        const pela = this.vias.length ? pelaEstrada(this, i, p.alvoRecurso[i]) : null;
        if (pela) {
          [p.alvoX[i], p.alvoZ[i]] = pela;
          r = passo(p, this.nav, i, dt, 0.5);
          if (r === ResultadoPasso.Travado) r = passoFluxo(p, this.nav, campo, i, dt, p.raio[i]);
          break;
        }
        peloCampo = true;
        r = passoFluxo(p, this.nav, porta(campo, p.alvoRecurso[i]), i, dt, p.raio[i]);
        break;
      }
      case Modo.Pessoa: {
        const j = alvoValido(this, i);
        if (j < 0) return terminar(this, i);
        p.alvoX[i] = p.x[j];
        p.alvoZ[i] = p.z[j];
        if (dist(p.x[j], p.z[j], p.x[i], p.z[i]) > 450) return terminar(this, i);
        r = passo(p, this.nav, i, dt, p.raio[i]);
        break;
      }
      case Modo.Animal: {
        const a = p.alvoRecurso[i];
        p.timer[i] -= dt;
        if (a < 0 || !this.animais.vivo[a] || p.timer[i] <= 0) return terminar(this, i);
        p.alvoX[i] = this.animais.x[a];
        p.alvoZ[i] = this.animais.z[a];
        r = passo(p, this.nav, i, dt, p.raio[i]);
        break;
      }
      default: {
        const rua = correndo ? null : pelaRua(this, i, p.alvoX[i], p.alvoZ[i]);
        if (rua && (r = this.passoPara(i, rua, dt)) === ResultadoPasso.Andando) break;
        r = passo(p, this.nav, i, dt, p.raio[i], correndo ? null : this.trilhas);
      }
    }
    if (!peloCampo && this.muralhas.length && pelaMuralha(this, i, x, z, p.velocidade[i] * dt))
      r = ResultadoPasso.Andando;
    p.visual[i] = correndo ? Visual.Correndo : Visual.Andando;
    if (r === ResultadoPasso.Chegou) {
      const def = ACOES[p.acao[i]];
      p.visual[i] = Visual.Parado;
      if (p.tarefa[i] === Tarefa.PegarCarrinho && p.acao[i] !== Acao.Plantar) return pegarCarrinho(this, i);
      if (def.chegar) def.chegar(this, i);
      else fazerAqui(this, i, this.rng.entre(8, 20));
      // Já mostra a postura no mesmo tick em que chega.
      if (p.fase[i] === Fase.Fazendo) {
        const a = p.acao[i];
        if (a === Acao.Dormir) p.visual[i] = Visual.Dormindo;
        else if (a === Acao.Comer || a === Acao.Beber || a === Acao.Forragear) p.visual[i] = Visual.Agachado;
      }
    } else if (r === ResultadoPasso.Travado) {
      // Não conseguiu chegar: lembra do lugar para tentar outro.
      p.falhaX[i] = p.alvoX[i];
      p.falhaZ[i] = p.alvoZ[i];
      terminar(this, i);
    }
  }

  /**
   * IA por utilidade: pontua todas as ações possíveis e sorteia uma com softmax.
   * Pessoas impulsivas escolhem de forma mais aleatória; as outras, quase sempre a melhor.
   */
  private decidir(i: number): void {
    const p = this.pessoas;
    const c = this.contexto;
    c.calcular(this, i);
    observarVizinhos(this, i);
    if (this.ordens.size && seguirOrdem(this, i, c)) return;
    const pts = this.pontos;
    const idade = p.idade[i];
    const conformismo = p.traco(i, T.Conformismo);
    const o = i * N_ACOES;
    // O bando trabalha pelo objetivo que o uniu (caçar juntos, se proteger...).
    const bonusObjetivo = BONUS_OBJETIVO[this.grupos[p.bando[i]]?.objetivo ?? -1] ?? SEM_BONUS;
    const vive = p.oficio[i] > 0 && p.comida[i] > 45;
    let max = -Infinity;
    for (let a = 0; a < N_ACOES; a++) {
      const def = ACOES[a];
      if (idade < def.idadeMin) {
        pts[a] = -Infinity;
        continue;
      }
      let u = def.pontuar(this, i, c);
      if (u === -Infinity || Number.isNaN(u)) {
        pts[a] = -Infinity;
        continue;
      }
      u += p.pesoAcao[o + a] + p.habito[o + a] + bonusObjetivo[a];
      if (this.ehNoite) u -= PENA_NOITE[a];
      // Quem vive de um ofício deixa a caça e a coleta para os outros, enquanto a fome não aperta.
      if (vive && BUSCAR_COMIDA.has(a)) u -= 0.3;
      if (def.imitavel && c.acoes[a] > 0) u += Math.min(4, c.acoes[a]) * 0.04 * (0.3 + conformismo);
      pts[a] = u;
      if (u > max) max = u;
    }
    const temperatura = 0.08 + p.traco(i, T.Impulsividade) * 0.2;
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      if (max === -Infinity) break;
      let soma = 0;
      for (let a = 0; a < N_ACOES; a++)
        soma += pts[a] === -Infinity ? 0 : Math.exp((pts[a] - max) / temperatura);
      let r = this.rng.real() * soma;
      let escolhida = -1;
      for (let a = 0; a < N_ACOES; a++) {
        if (pts[a] === -Infinity) continue;
        r -= Math.exp((pts[a] - max) / temperatura);
        if (r <= 0) {
          escolhida = a;
          break;
        }
      }
      if (escolhida < 0) break;
      if (this.comecar(i, escolhida)) {
        // Hábitos: copiar o que muitos fazem vira costume; os "do contra" criam aversão.
        const viz = c.acoes[escolhida];
        if (ACOES[escolhida].imitavel && viz >= 2) {
          const h = o + escolhida;
          if (conformismo < 0.25 && viz >= 3) p.habito[h] = Math.max(-0.3, p.habito[h] - 0.05);
          else p.habito[h] = Math.min(0.3, p.habito[h] + 0.01 * (0.3 + conformismo));
        }
        return;
      }
      pts[escolhida] = -Infinity;
      max = -Infinity;
      for (let a = 0; a < N_ACOES; a++) if (pts[a] > max) max = pts[a];
    }
    this.comecar(i, Acao.Descansar);
  }

  /** Tenta começar uma ação (o contexto já deve estar calculado para i). */
  comecar(i: number, a: number): boolean {
    const p = this.pessoas;
    p.acao[i] = a;
    p.alvoPessoa[i] = -1;
    p.alvoUid[i] = 0;
    p.alvoRecurso[i] = -1;
    p.fase[i] = Fase.Livre;
    const ok = ACOES[a].iniciar(this, i, this.contexto);
    if (!ok) p.fase[i] = Fase.Livre;
    else if (
      p.fase[i] === Fase.Livre &&
      p.acao[i] === a &&
      a !== Acao.AbandonarFilho &&
      a !== Acao.TrairAlianca
    ) {
      // A ação terminou na hora (ex.: algo instantâneo); tudo bem.
    }
    return ok;
  }

  /** Começa uma ação escolhida por outro motivo (ex.: seguir o líder). */
  iniciarAcao(i: number, a: number): boolean {
    const p = this.pessoas;
    if (p.idade[i] < ACOES[a].idadeMin) return false;
    this.contexto.calcular(this, i);
    return this.comecar(i, a);
  }

  // ---------------------------------------------------------------------------
  // Ajudantes usados pelas ações
  // ---------------------------------------------------------------------------

  /** Onde o grupo guarda comida: o celeiro, se houver, ou uma pilha no chão (cria a pilha se `criar`). */
  pilhaDoGrupo(g: number, criar: boolean): number {
    const grupo = this.grupos[g];
    if (!grupo) return -1;
    const doGrupo = (c: number) => this.construcoes.grupo[c] === g;
    const longe = grupo.tracado ? raioDoPovo(this, g) : 0;
    const cel = this.construcoes.maisProxima(
      TipoConstrucao.Celeiro,
      grupo.x,
      grupo.z,
      Math.max(48, longe),
      doGrupo,
    );
    if (cel >= 0) return cel;
    const k = this.construcoes.maisProxima(
      TipoConstrucao.Pilha,
      grupo.x,
      grupo.z,
      Math.max(40, longe),
      (c) => this.construcoes.grupo[c] === g,
    );
    if (k >= 0 || !criar) return k;
    // Num canto livre em volta do fogo, sem ficar em cima dos materiais.
    if (grupo.tracado) {
      const l = acharLote(this, g, TipoConstrucao.Pilha, RAIO_CONSTRUCAO[TipoConstrucao.Pilha]);
      if (l) return this.construcoes.criar(TipoConstrucao.Pilha, l.x, l.z, g, 0, l.rot);
    }
    let [x, z] = [grupo.x + 3, grupo.z - 3];
    for (let n = 0; n < 16 && !this.cabe(TipoConstrucao.Pilha, x, z); n++) {
      const a = 2.4 * n;
      [x, z] = [grupo.x + Math.sin(a) * (4 + n * 0.4), grupo.z + Math.cos(a) * (4 + n * 0.4)];
    }
    return this.erguer(TipoConstrucao.Pilha, x, z, g, 0);
  }

  /** Pilha de outro grupo (não aliado) por perto, com comida. */
  pilhaAlheiaPerto(i: number): number {
    const p = this.pessoas;
    const g = p.bando[i];
    const alheia = (c: number) =>
      this.construcoes.grupo[c] !== g &&
      this.construcoes.valor[c] > 20 &&
      !saoAliados(this, g, this.construcoes.grupo[c]);
    const k = this.construcoes.maisProxima(TipoConstrucao.Pilha, p.x[i], p.z[i], 150, alheia);
    return k >= 0 ? k : this.construcoes.maisProxima(TipoConstrucao.Celeiro, p.x[i], p.z[i], 150, alheia);
  }

  /** Fogueira do grupo perto do acampamento (acesa, ou qualquer uma se `incluirApagada`). */
  fogueiraDoGrupo(g: number, incluirApagada = false): number {
    const grupo = this.grupos[g];
    if (!grupo) return -1;
    return this.construcoes.maisProxima(
      TipoConstrucao.Fogueira,
      grupo.x,
      grupo.z,
      30,
      (c) => this.construcoes.grupo[c] === g && (incluirApagada || this.construcoes.valor[c] > 0),
    );
  }

  fogoAcesoPerto(x: number, z: number, raio: number): number {
    const c = this.construcoes;
    return c.maisProxima(TipoConstrucao.Fogueira, x, z, raio, (k) => c.valor[k] > 0);
  }

  /** Recalcula a lista de roças de cada grupo (uma vez por segundo de jogo). */
  private listarRocas(): void {
    const c = this.construcoes;
    for (const l of this.rocas) l.length = 0;
    for (const l of this.lugaresDoGrupo) l.length = 0;
    this.muralhas.length = 0;
    this.portoes.clear();
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k]) continue;
      const g = c.grupo[k];
      if (g < 0) continue;
      if (c.tipo[k] === TipoConstrucao.Muralha) this.muralhas.push(k);
      if (c.tipo[k] === TipoConstrucao.Roca) {
        while (this.rocas.length <= g) this.rocas.push([]);
        this.rocas[g].push(k);
      } else if (lugarDe(c.tipo[k])?.trabalho) {
        while (this.lugaresDoGrupo.length <= g) this.lugaresDoGrupo.push([]);
        this.lugaresDoGrupo[g].push(k);
      }
    }
  }

  /** Roças de cada grupo (índices), recalculado a cada segundo de jogo. */
  readonly rocas: number[][] = [];
  /** Lugares de trabalho de cada grupo, do mesmo jeito. */
  readonly lugaresDoGrupo: number[][] = [];

  rocasDoGrupo(g: number): number[] {
    return this.rocas[g] ?? [];
  }

  /** O que o grupo precisa construir agora (abrigo, cabana, casa, celeiro ou cerca), ou -1. */
  obraNecessaria(g: number, i: number): number {
    const grupo = this.grupos[g];
    const p = this.pessoas;
    const c = this.construcoes;
    const urbana = !!grupo.tracado;
    // O que já está sendo erguido conta como feito: ninguém começa outra igual.
    const ha = (t: TipoConstrucao, raio: number) =>
      (urbana ? this.contarNoLugar(g, t, raio) : c.contar(t, grupo.x, grupo.z, raio)) +
      obrasDoTipo(this, g, t);
    const abrigos = ha(TipoConstrucao.Abrigo, 40);
    const cabanas = ha(TipoConstrucao.Cabana, 40);
    const total = this.tamanho(g);
    const raio = raioDoPovo(this, g);
    const sabem = quantoSabe(this, g);
    const passou = (t: TipoConstrucao) => ficouParaTras(t, total, urbana, (k) => sabem(k) > 0.15);
    const casas = ha(TipoConstrucao.Casa, raio);
    let vagas = 0;
    let emCasas = 0;
    c.perto(grupo.x, grupo.z, raio, (k) => {
      const t = c.oQueE(k);
      if (c.grupo[k] !== g || !vale(this, g, k)) return;
      vagas += vagasFixas(t);
      emCasas += vagasFixas(t);
      if (!ehMoradia(t)) return;
      const v = efeitosDe(c.planoDe(k)!, t).vagas;
      vagas += v;
      if (t === TipoConstrucao.Casa) emCasas += v;
    });
    const gente = total;
    // Casa firme só faz sentido para quem fica: tem roça ou criação e já está ali há um tempo.
    const fixo =
      this.tempo - grupo.fundado > SEGUNDOS_POR_ANO / 2 &&
      (this.rocasDoGrupo(g).length > 0 || this.curralDoGrupo(g, false) >= 0);
    if (
      fixo &&
      p.sabe(i, K.Casa) &&
      emCasas * 0.88 < gente &&
      casas < casasDoPovo(p.sabe(i, K.Sobrado)) &&
      !passou(TipoConstrucao.Casa)
    )
      return TipoConstrucao.Casa;
    if (
      vagas < gente &&
      abrigos + cabanas < 14 &&
      !passou(p.sabe(i, K.Cabana) ? TipoConstrucao.Cabana : TipoConstrucao.Abrigo)
    ) {
      return p.sabe(i, K.Cabana) ? TipoConstrucao.Cabana : TipoConstrucao.Abrigo;
    }
    if (
      fixo &&
      p.sabe(i, K.Celeiro) &&
      ha(TipoConstrucao.Celeiro, Math.max(48, urbana ? raio : 0)) < (gente > 45 ? 2 : 1)
    )
      return TipoConstrucao.Celeiro;
    if (
      gente >= 5 &&
      p.sabe(i, K.Jangada) &&
      !passou(TipoConstrucao.Jangada) &&
      ha(TipoConstrucao.Jangada, RAIO_JANGADA) < (gente > 40 ? 2 : 1)
    )
      if (lugarDaJangada(this, g)) return TipoConstrucao.Jangada;
    if (
      gente >= 5 &&
      p.sabe(i, K.Canoa) &&
      !passou(TipoConstrucao.Canoa) &&
      !ha(TipoConstrucao.Canoa, RAIO_JANGADA) &&
      lugarDaJangada(this, g)
    )
      return TipoConstrucao.Canoa;
    const falta = (k: K, t: TipoConstrucao, quantos = 1) =>
      p.sabe(i, k) && !passou(t) && ha(t, urbana ? raio : 60) < quantos;
    if (fixo && falta(K.Moer, TipoConstrucao.Moenda, gente > 30 ? 2 : 1)) return TipoConstrucao.Moenda;
    if (falta(K.Poco, TipoConstrucao.Poco) && fixo && this.campoAgua.distanciaEm(grupo.x, grupo.z) > 30)
      return TipoConstrucao.Poco;
    if (gente >= 5 && falta(K.Tear, TipoConstrucao.Tear, gente > 40 ? 2 : 1)) return TipoConstrucao.Tear;
    if (gente >= 5 && falta(K.Roda, TipoConstrucao.Carrinho, gente > 30 ? 2 : 1))
      return TipoConstrucao.Carrinho;
    if (fixo && falta(K.Arado, TipoConstrucao.Arado, gente > 40 ? 2 : 1)) return TipoConstrucao.Arado;
    if (
      gente >= 5 &&
      p.sabe(i, K.Forno) &&
      !passou(TipoConstrucao.Forno) &&
      !ha(TipoConstrucao.Forno, urbana ? raio : 48)
    )
      return TipoConstrucao.Forno;
    if (fixo) {
      const t = faltaLugar(
        (k) => p.sabe(i, k),
        gente,
        (t) =>
          (this.semFonte.get(chaveSemVaga(g, t)) ?? 0) > this.tempo
            ? Infinity
            : ficaLonge(t)
              ? quantosLonge(this, g, t)
              : ha(t, alcanceDe(t, raio)),
        (l) => cabemNoPovo(this, g, l, (t) => quantosLonge(this, g, t)),
        urbana,
        passou,
      );
      if (t >= 0) return t;
    }
    // Cerca: porque a terra tem dono, ou porque já vieram atacar.
    const atacado = this.tempo - grupo.ataqueSofrido < 2 * SEGUNDOS_POR_ANO;
    if (
      !passou(TipoConstrucao.Cerca) &&
      (atacado || p.crenca(i, C.NaturezaTemDono) > 0.4) &&
      ha(TipoConstrucao.Cerca, 20) === 0 &&
      this.chaoSeco(grupo.x, grupo.z, RAIO_CONSTRUCAO[TipoConstrucao.Cerca])
    )
      return TipoConstrucao.Cerca;
    return -1;
  }

  /** Quantos deste tipo o povo já tem na rua, no lugar certo. */
  private contarNoLugar(g: number, tipo: TipoConstrucao, raio: number): number {
    let n = 0;
    const { x, z } = this.grupos[g];
    this.construcoes.doTipo(tipo, x, z, raio, (k) => {
      if (this.construcoes.grupo[k] === g && vale(this, g, k)) n++;
    });
    return n;
  }

  /** O morro de uma caverna (que fica atrás da boca) ou a passagem na frente dela. */
  private naCaverna(x: number, z: number, raio: number): boolean {
    this.natureza?.buscarCavernas(x, z, 60);
    const c = this.cavernas;
    for (let k = 0; k < c.length; k += 3) {
      const [cx, cz] = [c[k] - Math.sin(c[k + 2]) * 4, c[k + 1] - Math.cos(c[k + 2]) * 4];
      if (dist(x, z, cx, cz) < raio + 9) return true;
    }
    return false;
  }

  /** Há espaço para uma obra desse tipo aqui, sem encostar nas outras nem cair na linha da cerca? */
  cabe(
    tipo: TipoConstrucao,
    x: number,
    z: number,
    grupo?: { x: number; z: number },
    raio = RAIO_CONSTRUCAO[tipo],
    /** Construção que não conta (a que vai crescer). */
    menos = -1,
  ): boolean {
    const c = this.construcoes;
    if (grupo) {
      const d = dist(x, z, grupo.x, grupo.z);
      if (Math.abs(d - RAIO_CERCA) < raio + 0.5 || Math.abs(d - RAIO_MURALHA) < raio + 1.4) return false;
    }
    if (this.vias.length && naEstrada(this, x, z, raio)) return false;
    if (this.vias.length && reservado(this, x, z, raio, tipo)) return false;
    // Nas ruas e quarteirões, cada coisa tem o seu lote (ver acharLote).
    if (this.comRuas && cidadeEm(this, x, z, raio) >= 0) return false;
    if (FIRMES.has(tipo) && (temObstaculo(this, x, z, raio) || this.naCaverna(x, z, raio))) return false;
    let livre = true;
    c.perto(x, z, raio + MAIOR_RAIO, (k, d2) => {
      const t = c.tipo[k];
      if (k === menos || t === TipoConstrucao.Corpo || ehVolta(t)) return;
      if (t === TipoConstrucao.ArvoreCaida || t === TipoConstrucao.Carcaca || sePuxa(t)) return;
      if (t === TipoConstrucao.Obra && ehVolta(c.aux[k])) return;
      if (Math.sqrt(d2) < (raio + c.raioDe(k)) * 0.95) livre = false;
    });
    return livre;
  }

  /** Terminou de erguer algo: a casa nova aproveita os galhos dos abrigos velhos, o celeiro recebe a pilha. */
  obraPronta(k: number): void {
    const c = this.construcoes;
    const g = c.grupo[k];
    const doGrupo = (q: number) => c.grupo[q] === g && q !== k;
    const grupo = this.grupos[g];
    guardarModelo(this, k);
    this.contarNovidade(k);
    obraDaOrdem(this, c.uid[k], c.tipo[k]);
    if (grupo?.tracado) sairAVelha(this, k);
    if (c.tipo[k] === TipoConstrucao.Totem)
      this.evento('outro', `${nomeCom(grupo, 'O')} ergueu um totem para os espíritos.`, [c.uid[k]]);
    if (ehBarco(c.tipo[k]) && !lancarNaAgua(this, k)) return c.remover(k);
    if (c.tipo[k] === TipoConstrucao.Celeiro) {
      const pilha = c.maisProxima(
        TipoConstrucao.Pilha,
        grupo.x,
        grupo.z,
        grupo.tracado ? raioDoPovo(this, g) : 48,
        doGrupo,
      );
      if (pilha >= 0) {
        c.valor[k] = c.valor[pilha];
        c.remover(pilha);
      }
    } else if (c.tipo[k] === TipoConstrucao.Casa) {
      for (let n = 0; n < 2; n++) {
        const velho = c.maisProxima(TipoConstrucao.Abrigo, grupo.x, grupo.z, 48, doGrupo);
        if (velho >= 0) c.remover(velho);
      }
    }
  }

  /** Ficou de pé algo que ninguém tinha feito: o primeiro do mundo vai para o diário. */
  private contarNovidade(k: number): void {
    const c = this.construcoes;
    const plano = c.planos.get(k);
    const i = this.pessoas.indiceDoUid(c.uid[k]);
    if (!plano?.novidade || i < 0) return;
    const p = this.pessoas;
    const oque = nomeDaNovidade(plano.novidade, c.tipo[k]);
    const chave = `${c.tipo[k]}:${plano.novidade}`;
    const texto = `${p.nomes[i]} fez ${umaObra(c.tipo[k]).split(' ')[0]} ${oque}, como ninguém tinha feito.`;
    if (this.novidades.has(chave)) this.eventoPessoal(i, 'descoberta', texto);
    else this.evento('descoberta', texto, [p.uid[i]]);
    this.novidades.add(chave);
    p.registrar(i, `${this.dataCurta()}: fez ${oque}, do seu jeito.`);
    p.status[i] = Math.min(100, p.status[i] + 6);
    p.felicidade[i] = Math.min(1, p.felicidade[i] + 0.15);
  }

  /** Filho (ou criança sob cuidado) que mais precisa de i agora, ou -1. */
  filhoQuePrecisa(i: number): number {
    const p = this.pessoas;
    let melhor = -1;
    let maior = 0;
    for (const u of p.filhos[i]) {
      const f = p.indiceDoUid(u);
      if (f < 0 || p.idade[f] >= 10 || p.abandonado[f]) continue;
      const longe = p.idade[f] < 4 && dist(p.x[f], p.z[f], p.x[i], p.z[i]) > 25 ? 0.5 : 0;
      const fome = p.comida[f] < 55 ? 1 - p.comida[f] / 55 : 0;
      const n = fome + longe;
      if (n > maior) {
        maior = n;
        melhor = f;
      }
    }
    return melhor;
  }

  /**
   * Alguém passou a saber ou a fazer algo que ninguém vivo sabia: entra na linha do tempo.
   * Vazio se não é novidade no mundo.
   */
  anotarNaLinha(k: number, i: number): '' | 'descoberta' | 'redescoberta' {
    if (this.descobertos.has(k)) return '';
    const p = this.pessoas;
    const tipo = this.jaExistiu.has(k) ? 'redescoberta' : 'descoberta';
    this.descobertos.add(k);
    this.jaExistiu.add(k);
    const grupo = this.grupos[p.bando[i]]?.nome ?? '';
    this.linhaDoTempo.push({ k, tempo: this.tempo, uid: p.uid[i], nome: p.nomes[i], grupo, tipo });
    return tipo;
  }

  /** Já fazia parte do mundo antes de a linha do tempo saber disso. */
  jaExistia(k: number): void {
    if (this.descobertos.has(k)) return;
    this.descobertos.add(k);
    this.jaExistiu.add(k);
    this.linhaDoTempo.push({ k, tempo: this.tempo, uid: 0, nome: '', grupo: '', tipo: 'inicio' });
  }

  /** i aprende um conhecimento (registra no histórico e no diário se for inédito no mundo). */
  aprenderConhecimento(i: number, k: number, motivo: string, porAcaso = false, fala?: string): boolean {
    const p = this.pessoas;
    if (p.sabe(i, k) || !podeAprender(this, i, k)) return false;
    p.aprender(i, k);
    const nome = CONHECIMENTOS[k]?.nome ?? '?';
    p.registrar(i, `${this.dataCurta()}: ${motivo} (${nome.toLowerCase()}).`);
    // Ninguém vivo sabia: é uma descoberta (ou redescoberta de algo que se perdeu).
    const novo = this.anotarNaLinha(k, i);
    if (novo) {
      const re = novo === 'redescoberta';
      this.evento(
        'descoberta',
        `${p.nomes[i]} ${re ? 'redescobriu' : porAcaso ? 'inventou' : 'foi a primeira pessoa a conhecer'}: ${nome}!`,
        [p.uid[i]],
      );
    } else this.eventoPessoal(i, 'descoberta', `${p.nomes[i]} ${motivo} (${nome.toLowerCase()}).`);
    p.status[i] = Math.min(100, p.status[i] + (porAcaso ? 15 : 3));
    if (porAcaso) this.ideiaAVista(i, k, fala);
    return true;
  }

  /**
   * Alguém teve uma ideia: um balão aparece sobre a cabeça dela, e quem está perto
   * e não está ocupado com algo urgente chega para ver como é. `fala` troca o texto do balão.
   */
  private ideiaAVista(i: number, k: number, fala?: string): void {
    const p = this.pessoas;
    // Só é ideia de verdade se ninguém do grupo já sabia.
    for (const j of this.membros[p.bando[i]] ?? []) if (j !== i && p.vivo[j] && p.sabe(j, k)) return;
    const falas = FALAS_IDEIA[k];
    const texto = fala ?? (falas ? falas[this.rng.inteiro(0, falas.length - 1)] : 'Tive uma ideia!');
    this.balao(p.uid[i], texto);
    this.pensamentosDeus.set(p.uid[i], { texto, ate: this.tempo + 40 });
    const n = this.gradePessoas.consultar(p.x[i], p.z[i], 20, this.bufTemp);
    for (let q = 0; q < n; q++) {
      const j = this.bufTemp[q];
      if (j === i || !p.vivo[j] || p.idade[j] < 3 || p.sabe(j, k)) continue;
      const a = p.acao[j];
      const ocupado =
        a === Acao.Dormir ||
        a === Acao.Brigar ||
        a === Acao.Matar ||
        a === Acao.Fugir ||
        a === Acao.Comer ||
        a === Acao.Beber ||
        p.agua[j] < 25 ||
        p.comida[j] < 20;
      if (ocupado || !this.rng.chance(0.35 + p.traco(j, T.Curiosidade) * 0.5)) continue;
      p.acao[j] = Acao.Aprender;
      p.alvoRecurso[j] = k;
      irAPessoa(this, j, i, this.rng.entre(1.8, 3.2));
    }
  }

  /**
   * Deus mexe direto na mente de alguém: traços (0 a 1) e força de crenças (-1 a 1).
   * Fica no histórico da pessoa uma vez por dia ("sentiu algo mudar por dentro").
   */
  editarMente(uid: number, tracos: [number, number][] = [], crencas: [number, number][] = []): boolean {
    const p = this.pessoas;
    const i = p.indiceDoUid(uid);
    if (i < 0 || !p.vivo[i]) return false;
    for (const [t, v] of tracos)
      if (t >= 0 && t < N_TRACOS) p.tracos[i * N_TRACOS + t] = Math.max(0, Math.min(1, v));
    for (const [id, v] of crencas) if (id >= 0) p.definirCrenca(i, id, Math.max(-1, Math.min(1, v)));
    const dia = Math.floor(this.tempo / SEGUNDOS_POR_DIA);
    if (this.ultimaEdicao.get(uid) !== dia) {
      this.ultimaEdicao.set(uid, dia);
      p.registrar(i, `${this.dataCurta()}: sentiu algo mudar por dentro, sem saber por quê.`);
    }
    return true;
  }

  /** Alguém diz algo em voz alta: aparece num balão. */
  balao(uid: number, texto: string): void {
    this.baloes.push({ uid, texto });
    if (this.baloes.length > 8) this.baloes.shift();
  }

  /** Balões de ideia novos (para a tela), esvaziando a lista. */
  baloesNovos(): { uid: number; texto: string }[] {
    const b = this.baloes;
    this.baloes = [];
    return b;
  }

  /** Roça madura do grupo perto do ponto, ou -1. */
  rocaParaColher(g: number, x: number, z: number): number {
    const c = this.construcoes;
    let melhor = -1;
    let d2m = 250 * 250;
    for (const k of this.rocasDoGrupo(g)) {
      if (!c.ativo[k] || c.tipo[k] !== TipoConstrucao.Roca || c.valor[k] < 40) continue;
      const d2 = dist2(c.x[k], c.z[k], x, z);
      if (d2 < d2m) {
        d2m = d2;
        melhor = k;
      }
    }
    return melhor;
  }

  /** Curral do grupo perto do acampamento; cria se `criar`. */
  curralDoGrupo(g: number, criar: boolean): number {
    const grupo = this.grupos[g];
    if (!grupo) return -1;
    const k = this.construcoes.maisProxima(
      TipoConstrucao.Curral,
      grupo.x,
      grupo.z,
      50 + foraDasRuas(this, g),
      (c) => this.construcoes.grupo[c] === g,
    );
    if (k >= 0 || !criar) return k;
    for (let t = 0; t < 12; t++) {
      const ang = this.rng.entre(0, Math.PI * 2);
      const r = 25 + t + foraDasRuas(this, g);
      const x = grupo.x + Math.cos(ang) * r * leste(grupo.z);
      const z = grupo.z + Math.sin(ang) * r;
      if (this.nav.passavel(x, z) && this.chaoSeco(x, z, 5) && this.cabe(TipoConstrucao.Curral, x, z, grupo))
        return this.construcoes.criar(TipoConstrucao.Curral, x, z, g, 0, ang);
    }
    return -1;
  }

  /** Todo o chão até `raio` do ponto é terra seca, com uma folga até a beira do mar, rio ou lago? */
  chaoSeco(x: number, z: number, raio: number): boolean {
    if (this.globo) return Math.abs(z) < ALTURA / 2 - 200 && this.globo.beira(x, z) > raio + 2.8;
    const t = this.terreno;
    const lim = t.tamanho / 2 - raio - 8;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
    for (const f of [0, 0.5, 1]) {
      const r = (raio + 0.8) * f;
      const n = f === 0 ? 1 : raio > 8 ? 32 : 10;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        if (acimaDaAgua(t, x + Math.sin(a) * r * leste(z), z + Math.cos(a) * r) < 0.4) return false;
      }
    }
    return true;
  }

  /** Ponto seco e passável mais perto de (x, z) onde cabe algo desse raio, ou null. */
  lugarSeco(x: number, z: number, raio: number, alcance = 30): [number, number] | null {
    for (let d = 0; d <= alcance; d += 1.5) {
      const n = d === 0 ? 1 : Math.max(8, Math.ceil(d));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const px = x + Math.sin(a) * d * leste(z);
        const pz = z + Math.cos(a) * d;
        if (this.nav.passavel(px, pz) && this.chaoSeco(px, pz, raio)) return [px, pz];
      }
    }
    return null;
  }

  /**
   * Ergue uma construção em terra seca. Se o lugar pedido invade a água, usa o ponto seco mais perto
   * dali; se não houver nenhum, não constrói (-1).
   */
  erguer(
    tipo: TipoConstrucao,
    x: number,
    z: number,
    grupo: number,
    valor: number,
    rot = 0,
    uid = 0,
    alcance = 14,
  ): number {
    const lugar = this.lugarSeco(x, z, RAIO_CONSTRUCAO[tipo], tipo === TipoConstrucao.Cerca ? 0 : alcance);
    return lugar ? this.construcoes.criar(tipo, lugar[0], lugar[1], grupo, valor, rot, uid) : -1;
  }

  /** O chão é plano o bastante em volta do ponto para construir? */
  planoEm(x: number, z: number, raio: number): boolean {
    let min = Infinity;
    let max = -Infinity;
    for (const [dx, dz] of [
      [0, 0],
      [raio, 0],
      [-raio, 0],
      [0, raio],
      [0, -raio],
    ]) {
      const h = this.nav.altura(x + dx * leste(z), z + dz);
      if (h < min) min = h;
      if (h > max) max = h;
    }
    // Também precisa ser seco: longe da praia e da beira do rio ou lago.
    return max - min < raio * 0.45 && (min > 1 || !!this.globo) && this.chaoSeco(x, z, raio + 1);
  }

  /**
   * Ponto na beira da água doce mais perto de (x, z), já virado para ela:
   * [x, z, rumo], ou null se não houver água a poucos metros.
   */
  beiraDaAgua(x: number, z: number): [number, number, number] | null {
    if (this.globo) return this.globo.margem(x, z);
    const t = this.terreno;
    const n = t.n;
    const passo = t.tamanho / (n - 1);
    const v = indiceMaisProximo(t, x, z);
    const vi = v % n;
    const vj = (v - vi) / n;
    let melhor = -1;
    let d2m = Infinity;
    for (let dj = -3; dj <= 3; dj++) {
      for (let di = -3; di <= 3; di++) {
        const i = vi + di;
        const j = vj + dj;
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const k = j * n + i;
        if (t.biomas[k] !== Bioma.AguaDoce) continue;
        const wx = i * passo - t.tamanho / 2;
        const wz = j * passo - t.tamanho / 2;
        const d2 = dist2(wx, wz, x, z);
        if (d2 < d2m) {
          d2m = d2;
          melhor = k;
        }
      }
    }
    if (melhor < 0) return null;
    const wi = melhor % n;
    const wx = wi * passo - t.tamanho / 2;
    const wz = ((melhor - wi) / n) * passo - t.tamanho / 2;
    const d = Math.sqrt(d2m);
    const rumo = rumoAte(x, z, wx, wz);
    // Para um pouco antes do ponto molhado: é onde a água aparece na margem.
    const recuo = Math.min(d, passo * 0.5);
    return [wx - Math.sin(rumo) * recuo * leste(wz), wz - Math.cos(rumo) * recuo, rumo];
  }

  /** Não há nenhuma construção (fora corpos) a menos de `raio` do ponto? */
  lugarLivre(x: number, z: number, raio: number): boolean {
    const c = this.construcoes;
    const r2 = raio * raio;
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k] || c.tipo[k] === TipoConstrucao.Corpo) continue;
      if (dist2(c.x[k], c.z[k], x, z) < r2) return false;
    }
    return true;
  }

  /** Restos de comida jogados em volta de cada acampamento (sementes, caroços), por grupo. */
  readonly sementes: number[] = [];

  /** Alguém comeu comida trazida perto do acampamento: os restos caem no chão. */
  jogarSementes(g: number, x: number, z: number, quanto: number): void {
    const grupo = this.grupos[g];
    if (!grupo || Math.abs(dx(grupo.x, grupo.z, x, z)) > 40 || Math.abs(z - grupo.z) > 40) return;
    this.sementes[g] = (this.sementes[g] ?? 0) + quanto;
  }

  /** Fogo natural (de raio): uma árvore perto de onde vive gente pega fogo e queima por um tempo. */
  raioIncendio(): void {
    if (this.natureza) {
      const i = this.rng.inteiro(0, Math.max(0, this.pessoas.usados - 1));
      const { x, z, vivo } = this.pessoas;
      const px = x[i] + this.rng.entre(-90, 90) * leste(z[i]);
      const arvore = vivo[i] ? this.natureza.arvorePerto(px, z[i] + this.rng.entre(-90, 90), 50) : null;
      if (arvore) cairRaio(this, ...arvore, false);
      return;
    }
    const a = this.cenario.arvores;
    const n = a.length / 4;
    if (!n) return;
    for (let t = 0; t < 6; t++) {
      const k = this.rng.inteiro(0, n - 1);
      const x = a[k * 4];
      const z = a[k * 4 + 1];
      if (this.gradePessoas.consultar(x, z, 150, this.bufTemp) === 0) continue;
      cairRaio(this, x, z, false);
      return;
    }
  }

  /** Um raio caiu aqui: se acertou uma árvore, ela fica em chamas por um tempo. */
  queimarArvore(x: number, z: number): boolean {
    this.queimando = this.queimando.filter((f) => f.ate > this.tempo);
    const l = this.arvorePerto(x, z, 5);
    if (l) this.queimando.push({ x: l[0], z: l[1], ate: this.tempo + 420 });
    return !!l;
  }

  /** Uma árvore até `raio` metros do ponto. */
  arvorePerto(x: number, z: number, raio: number): [number, number] | null {
    if (this.natureza) return this.natureza.arvorePerto(x, z, raio);
    const a = this.cenario.arvores;
    for (let k = 0; k < a.length; k += 4) {
      if (Math.abs(a[k] - x) < raio && dist(a[k], a[k + 1], x, z) <= raio && dePe(this, k / 4) > 0.3)
        return [a[k], a[k + 1]];
    }
    return null;
  }

  /** Há uma árvore em chamas por perto? */
  fogoNaturalPerto(x: number, z: number, raio: number): boolean {
    return this.queimando.some((f) => f.ate > this.tempo && dist(f.x, f.z, x, z) < raio);
  }

  /** Atualiza o que ainda é conhecido por alguém vivo; o que ninguém mais sabe se perde. */
  private conferirEsquecidos(): void {
    const p = this.pessoas;
    const bits = new Uint32Array(PALAVRAS);
    let costumes = 0;
    for (let i = 0; i < p.usados; i++)
      if (p.vivo[i]) {
        for (let w = 0; w < PALAVRAS; w++) bits[w] |= p.conheceBits[i * PALAVRAS + w];
        costumes |= p.segue[i];
      }
    const m = this.multidao;
    for (let q = 0; q < m.usados; q++)
      if (m.uid[q]) {
        for (let w = 0; w < PALAVRAS; w++) bits[w] |= m.sabe[q * PALAVRAS + w];
        costumes |= m.segue[q];
      }
    for (const k of [...this.descobertos]) {
      const co = k - BASE_COSTUME;
      if (co >= 0 ? costumes & (1 << co) : bits[k >> 5] & (1 << (k & 31))) continue;
      this.descobertos.delete(k);
      this.linhaDoTempo.push({ k, tempo: this.tempo, uid: 0, nome: '', grupo: '', tipo: 'esquecido' });
      if (co >= 0) {
        this.evento(
          'costume',
          `Ninguém mais segue o costume: ${COSTUMES[co].nome.toLowerCase()}. Ele se perdeu.`,
        );
        continue;
      }
      this.evento('descoberta', `Ninguém mais sabe: ${CONHECIMENTOS[k].nome}. O conhecimento se perdeu.`);
    }
  }

  /** Linha do tempo para a tela, com quanto da população conhece cada coisa hoje. */
  descobertas(): DescobertaVista[] {
    const p = this.pessoas;
    let vivos = 0;
    let adultos = 0;
    const conta = new Array<number>(N_CONHECIMENTOS).fill(0);
    const seguem = new Array<number>(N_COSTUMES).fill(0);
    const contarCostumes = (b: number, adulto: boolean) => {
      if (!adulto) return;
      adultos++;
      for (let c = 0; b && c < N_COSTUMES; c++) if (b & (1 << c)) seguem[c]++;
    };
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      vivos++;
      contarCostumes(p.segue[i], p.idade[i] >= 12);
      somarSaber(p.conheceBits, i, conta);
    }
    const m = this.multidao;
    for (let q = 0; q < m.usados; q++) {
      if (!m.uid[q]) continue;
      vivos++;
      contarCostumes(m.segue[q], this.tempo - m.nasc[q] >= 12 * SEGUNDOS_POR_ANO);
      somarSaber(m.sabe, q, conta);
    }
    return this.linhaDoTempo.map((d) => ({
      nome: d.k >= BASE_COSTUME ? COSTUMES[d.k - BASE_COSTUME].nome : CONHECIMENTOS[d.k].nome,
      costume: d.k >= BASE_COSTUME,
      tempo: d.tempo,
      tipo: d.tipo,
      quem: d.nome,
      uid: d.uid,
      grupo: d.grupo,
      fracao:
        d.k >= BASE_COSTUME
          ? seguem[d.k - BASE_COSTUME] / Math.max(1, adultos)
          : vivos
            ? conta[d.k] / vivos
            : 0,
    }));
  }

  /** Efeitos de uma conversa entre i e j. */
  aoConversar(i: number, j: number): void {
    const p = this.pessoas;
    for (const k of [i, j]) {
      p.companhia[k] = Math.min(100, p.companhia[k] + 30);
      p.sentido[k] = Math.min(100, p.sentido[k] + 6); // pertencer também dá sentido
      p.curiosidade[k] = Math.min(100, p.curiosidade[k] + 8); // novidades da conversa
      // Gente alegre junta bate palmas, cantarola... e às vezes nasce a música.
      if (p.felicidade[i] > 0.6 && p.felicidade[j] > 0.6) experiencia(this, k, K.Musica, 0.01);
    }
    // Afinidade: personalidades e crenças parecidas se dão melhor.
    let dif = 0;
    for (const t of [T.Amabilidade, T.Extroversao, T.Abertura, T.Fe, T.Agressividade])
      dif += Math.abs(p.traco(i, t) - p.traco(j, t));
    let crencas = 0;
    for (const c of [C.Espiritos, C.DividirComida, C.ForteManda, C.ViolenciaResolve])
      crencas += Math.abs(p.crenca(i, c) - p.crenca(j, c));
    const afinidade = 1 - dif / 5 - crencas / 16;
    const base = (afinidade - 0.72) * 0.25;
    p.ajustarRelacao(
      i,
      p.uid[j],
      base + p.traco(j, T.Amabilidade) * 0.04 - p.traco(j, T.Narcisismo) * 0.03,
      0.02,
    );
    p.ajustarRelacao(
      j,
      p.uid[i],
      base + p.traco(i, T.Amabilidade) * 0.04 - p.traco(i, T.Narcisismo) * 0.03,
      0.02,
    );
    // Influência: uma crença forte de um passa um pouco para o outro.
    const [fala, ouve] = this.rng.chance(0.5) ? [i, j] : [j, i];
    const o = fala * MAX_CRENCAS;
    let k = this.rng.inteiro(0, MAX_CRENCAS - 1);
    // Ideias novas são assunto: quem acredita numa fala dela com mais frequência.
    if (this.ideias.size && this.rng.chance(0.7)) {
      const vagas: number[] = [];
      for (let v = 0; v < MAX_CRENCAS; v++)
        if (this.ideias.has(p.crencaId[o + v]) && Math.abs(p.crencaForca[o + v]) > 0.3) vagas.push(v);
      if (vagas.length) k = vagas[this.rng.inteiro(0, vagas.length - 1)];
    }
    const id = p.crencaId[o + k];
    if (id >= 0 && Math.abs(p.crencaForca[o + k]) > 0.3) {
      const r = p.relacao(ouve, p.uid[fala]);
      const confia = r >= 0 ? Math.max(0, p.relConfianca[r]) + p.relRespeito[r] * 0.5 : 0.1;
      const aberto =
        (p.traco(ouve, T.Sugestionabilidade) + p.traco(ouve, T.Conformismo)) / 2 -
        p.traco(ouve, T.Teimosia) * 0.4;
      const compat = this.crencas.compatibilidade(id, (c) => p.crenca(ouve, c));
      const atual = p.crenca(ouve, id);
      const ideia = this.ideias.get(id);
      if (ideia) {
        // Ideia nova passa como boato: quem ouve adere (ou não) de uma vez.
        const forca = p.crencaForca[o + k];
        const chance =
          (0.1 + aberto * 0.5 + confia * 0.3 + compat * 0.3 + Math.max(-0.3, p.crenca(ouve, C.Deus)) * 0.1) *
          ideia.contagio *
          Math.abs(forca);
        if (this.rng.chance(Math.max(0, Math.min(0.9, chance)))) {
          // Ouvir de novo de outra pessoa reforça.
          const nova = Math.sign(forca) === Math.sign(atual) ? atual + forca * 0.08 : forca * 0.75;
          if (Math.abs(nova) > Math.abs(atual)) {
            p.definirCrenca(ouve, id, nova);
            if (nova > 0.3 && atual <= 0.3)
              this.eventoPessoal(
                ouve,
                'ideia',
                `${p.nomes[ouve]} ouviu de ${p.nomes[fala]}: “${ideia.texto}”.`,
              );
          }
        }
      } else {
        const peso = Math.max(0, 0.08 * confia * (0.3 + aberto) * (1 + compat * 0.5));
        p.definirCrenca(ouve, id, atual + (p.crencaForca[o + k] - atual) * peso);
      }
    }
    // Jeitos de viver também passam na conversa.
    if (p.segue[fala] && this.rng.chance(0.02)) passarCostume(this, fala, ouve);
    // Fofoca: más lembranças sobre alguém mancham a reputação dessa pessoa.
    for (const m of p.memorias[fala]) {
      if (
        m.uid &&
        m.uid !== p.uid[ouve] &&
        m.forca > 0.5 &&
        (m.tipo === 'roubou' || m.tipo === 'machucou' || m.tipo === 'morte')
      ) {
        p.ajustarRelacao(ouve, m.uid, -0.06, -0.06);
        break;
      }
    }
    // Felicidade contagia.
    const media = (p.felicidade[i] + p.felicidade[j]) / 2;
    p.felicidade[i] += (media - p.felicidade[i]) * 0.2;
    p.felicidade[j] += (media - p.felicidade[j]) * 0.2;
  }

  /** Tenta engravidar a mulher (chance depende de idade, saúde e fome). */
  /**
   * Amamentar segura a próxima gravidez (como na vida real): enquanto o caçula vivo é pequeno,
   * a mãe quase não engravida. Mãe bem alimentada volta a engravidar mais cedo; se o bebê morre, logo.
   */
  private amamentando(m: number): boolean {
    const p = this.pessoas;
    const bemNutrida = p.comida[m] > 70 && p.saude[m] > 70;
    const limite = bemNutrida ? 2 : 3;
    for (const u of p.filhos[m]) {
      const f = p.indiceDoUid(u);
      if (f >= 0 && p.mae[f] === p.uid[m] && p.idade[f] < limite) return true;
    }
    return false;
  }

  tentarEngravidar(mulher: number, homem: number): void {
    const p = this.pessoas;
    if (p.gravidez[mulher] > 0 || p.idade[mulher] < 16 || p.idade[mulher] > 42 || p.idade[homem] < 16) return;
    if (this.tempo - this.ultimoParto[mulher] < INTERVALO_PARTOS * SEGUNDOS_POR_DIA) return;
    const fome = p.comida[mulher] > 40 ? 1 : 0.35;
    const lotado = p.vivos > p.cap - 40 ? 0 : 1;
    if (this.amamentando(mulher)) return;
    if (this.rng.chance(0.22 * (p.saude[mulher] / 100) * fome * lotado)) {
      p.gravidez[mulher] = DIAS_GRAVIDEZ;
      p.paiBebe[mulher] = p.uid[homem];
      p.registrar(mulher, `${this.dataCurta()}: ficou grávida de ${p.nomes[homem]}.`);
      this.eventoPessoal(mulher, 'casal', `${p.nomes[mulher]} está grávida de ${p.nomes[homem]}.`);
    }
  }

  // ---------------------------------------------------------------------------
  // Vida e morte
  // ---------------------------------------------------------------------------

  /** Mata a pessoa i (com causa e, se houver, o assassino). */
  morrer(i: number, causa: string, assassino = -1): void {
    const p = this.pessoas;
    if (!p.vivo[i]) return;
    const uid = p.uid[i];
    const nome = p.nomes[i];
    const idade = Math.floor(p.idade[i]);
    if (this.encarnado?.uid === uid) morrerEncarnado(this, i, causa);
    repartir(this, i);
    if (assassino < 0) noResto(this, p.bando[i], false, causa);
    p.matar(i, causa);
    this.nomesMortos.set(uid, nome);
    this.mortes++;
    this.stats.contarMorte(assassino >= 0 ? 'violência' : causa);
    this.versaoAparencia++;
    this.construcoes.criar(
      TipoConstrucao.Corpo,
      p.x[i],
      p.z[i],
      p.bando[i],
      3 * SEGUNDOS_POR_DIA,
      p.rumo[i],
      uid,
    );
    this.enviuvar(p.parceiro[i], uid);
    const g = this.grupos[p.bando[i]];
    if (g && g.lider === uid) g.lider = 0;
    this.evento(
      assassino >= 0 ? 'violencia' : 'morte',
      `${nome} (${idade} anos) morreu ${causa}.`,
      assassino >= 0 ? [uid, p.uid[assassino]] : [uid],
    );
    if (assassino >= 0) {
      contarBaixa(this, i, assassino);
      p.registrar(assassino, `${this.dataCurta()}: matou ${nome}.`);
      if (p.bando[assassino] !== p.bando[i])
        ajustarRelacaoGrupos(this, p.bando[assassino], p.bando[i], -0.25);
    }
    // Luto: quem amava sente; se foi assassinato, quer justiça.
    for (let j = 0; j < p.usados; j++) {
      if (!p.vivo[j] || j === assassino) continue;
      const familia = p.ehFamilia(j, uid);
      const af = familia ? 0.8 : p.afeto(j, uid);
      if (p.parceiro[j] === uid) p.parceiro[j] = 0;
      if (af < 0.3) continue;
      p.tristeza[j] = Math.min(1, p.tristeza[j] + af * 0.7);
      if (assassino >= 0) {
        p.raiva[j] = Math.min(1, p.raiva[j] + af * 0.6);
        p.ajustarRelacao(j, p.uid[assassino], -af * 0.8, -af * 0.6);
        p.lembrar(j, {
          tipo: 'morte',
          texto: `${p.nomes[assassino]} matou ${nome}.`,
          uid: p.uid[assassino],
          forca: Math.min(1, af + 0.2),
          tempo: this.tempo,
        });
      } else {
        p.lembrar(j, { tipo: 'morte', texto: `${nome} morreu ${causa}.`, forca: af, tempo: this.tempo });
      }
      if (familia) p.registrar(j, `${this.dataCurta()}: perdeu ${nome}.`);
    }
    recontarMembros(this);
  }

  /** Parto: nasce um bebê da mãe m. */
  /** O bebê de `m` vem ao mundo. Devolve o lugar dele na lista, ou -1. */
  nascer(m: number): number {
    const p = this.pessoas;
    const rng = this.rng;
    const pai = p.indiceDoUid(p.paiBebe[m]);
    const nomePai = this.nomeConhecido(p.paiBebe[m]);
    p.gravidez[m] = 0;
    this.ultimoParto[m] = this.tempo;
    const sexo = rng.chance(0.5) ? 1 : 0;
    const apar = gerarAparencia(rng, 2.5);
    const am = p.aparencias[m];
    const ap = pai >= 0 ? p.aparencias[pai] : null;
    if (am) {
      const outro = ap ?? am;
      apar.pele = [0, 1, 2].map((c) => (am.pele[c] + outro.pele[c]) / 2 + rng.entre(-0.02, 0.02)) as [
        number,
        number,
        number,
      ];
      apar.cabelo = (rng.chance(0.5) ? am : outro).cabelo;
    }
    const b = p.criar({
      nome: this.nomes.gerar(sexo === 0),
      sexo,
      idade: 0,
      bando: p.bando[m],
      x: p.x[m],
      z: p.z[m],
      aparencia: apar,
    });
    if (b < 0) return -1;
    herdarTracos(rng, p.tracos, m * N_TRACOS, pai >= 0 ? pai * N_TRACOS : -1, b * N_TRACOS);
    if (pai < 0) p.pai[b] = p.paiBebe[m];
    this.ligarFamilia(m, pai, b);
    if (pai < 0 && p.paiBebe[m]) p.pai[b] = p.paiBebe[m];
    // Crenças dos pais passam para o filho, mais fracas.
    const o = m * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const id = p.crencaId[o + k];
      if (id < 0) continue;
      const v = (p.crencaForca[o + k] + (pai >= 0 ? p.crenca(pai, id) : p.crencaForca[o + k])) / 2;
      if (Math.abs(v) > 0.15) p.definirCrenca(b, id, v * 0.7);
    }
    p.comida[b] = p.agua[b] = 85;
    p.calor[b] = 85;
    this.calorAlvo[b] = 70;
    this.ultimoParto[b] = -1e9;
    noResto(this, p.bando[b], true);
    this.nascimentos++;
    this.stats.contarNascimento();
    this.versaoAparencia++;
    const filho = sexo === 0 ? 'filha' : 'filho';
    this.evento(
      'nascimento',
      `${p.nomes[b]} nasceu, ${filho} de ${p.nomes[m]}${nomePai ? ` e ${nomePai}` : ''}.`,
      pai >= 0 ? [p.uid[b], p.uid[m], p.uid[pai]] : [p.uid[b], p.uid[m]],
    );
    p.registrar(
      b,
      `${this.dataCurta()}: nasceu, ${filho} de ${p.nomes[m]}${nomePai ? ` e ${nomePai}` : ''}.`,
    );
    p.registrar(m, `${this.dataCurta()}: deu à luz ${p.nomes[b]}.`);
    p.lembrar(m, {
      tipo: 'filho',
      texto: `Meu bebê ${p.nomes[b]} nasceu.`,
      uid: p.uid[b],
      forca: 0.9,
      tempo: this.tempo,
    });
    p.felicidade[m] = Math.min(1, p.felicidade[m] + 0.3);
    if (pai >= 0) {
      p.registrar(
        pai,
        `${this.dataCurta()}: nasceu ${sexo === 0 ? 'sua filha' : 'seu filho'} ${p.nomes[b]}.`,
      );
      p.felicidade[pai] = Math.min(1, p.felicidade[pai] + 0.2);
    }
    recontarMembros(this);
    // O parto é perigoso.
    const risco =
      (0.012 + (p.saude[m] < 50 ? 0.03 : 0) + (p.idade[m] > 38 ? 0.02 : 0)) *
      (1 - avancoDe(this, p.bando[m]).saude);
    if (rng.chance(risco)) this.morrer(m, 'no parto');
    return b;
  }

  /** Uma vez por dia: envelhecimento, doenças, partos, líderes, memórias, adoções. */
  private rotinaDiaria(): void {
    const p = this.pessoas;
    this.stats.amostrar(this, Math.floor(this.tempo / SEGUNDOS_POR_DIA));
    const rng = this.rng;
    this.versaoAparencia++;
    this.animais.diario(this.estacao, SEGUNDOS_POR_DIA);
    if (this.ceus) this.ceus.diario(this.tempo, this.relogio.estacao, this.rngClima);
    else this.clima.diario(this.tempo, this.estacao, this.rngClima);
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      this.situar(p.x[i], p.z[i]);
      const inverno = this.estacao === 'Inverno';
      const idade = p.idade[i];
      const { saude: remedio } = avancoDe(this, p.bando[i]);
      // Velhice: risco cresce exponencialmente depois dos 40, ou bem mais tarde para quem tem remédio.
      if (idade > 40 && rng.chance(riscoDeVelhice(idade, remedio) / DIAS_POR_ANO)) {
        this.morrer(i, 'de velhice');
        continue;
      }
      // Doenças.
      // Crianças pequenas e gente com fome adoecem mais.
      const fraco = p.comida[i] < 35 || p.saude[i] < 50 ? 2 : 1;
      const chanceDoenca =
        ((inverno ? 0.004 : 0.002) + (idade < 5 ? 0.005 : 0) + (idade > 55 ? 0.002 : 0)) *
        fraco *
        (1 - remedio);
      if (rng.chance(chanceDoenca)) {
        p.saude[i] -= rng.entre(20, 60);
        p.registrar(i, `${this.dataCurta()}: ficou doente.`);
        this.eventoPessoal(i, 'outro', `${p.nomes[i]} ficou doente.`);
        // "Deu ruim": quem tem pouca fé passa a duvidar dos espíritos; quem tem muita, reza mais.
        const fe = p.traco(i, T.Fe);
        const esp = p.crenca(i, C.Espiritos);
        if (esp > 0)
          p.definirCrenca(i, C.Espiritos, Math.max(-1, Math.min(1, esp + (fe < 0.4 ? -0.1 : 0.05))));
        if (p.saude[i] <= 0) {
          this.morrer(i, 'de doença');
          continue;
        }
      }
      if (p.gravidez[i] > 0) {
        p.gravidez[i] -= 1;
        if (p.gravidez[i] <= 0) this.nascer(i);
      }
      // Memórias se apagam; relações esfriam devagar.
      const mem = p.memorias[i];
      for (let k = mem.length - 1; k >= 0; k--) {
        mem[k].forca *= mem[k].tipo === 'morte' ? 0.97 : 0.93;
        if (mem[k].forca < 0.08) mem.splice(k, 1);
      }
      const o = i * MAX_RELACOES;
      for (let k = 0; k < MAX_RELACOES; k++) {
        if (!p.relUid[o + k]) continue;
        p.relAfeto[o + k] *= 0.992;
        p.relMedo[o + k] *= 0.9;
      }
      // Crianças ficam parecidas com quem as cria.
      if (idade < 12) {
        const m = p.indiceDoUid(p.mae[i]);
        if (m >= 0 && !p.abandonado[i])
          for (const t of TRACOS_DE_CRIACAO) {
            const a = i * N_TRACOS + t;
            p.tracos[a] += (p.tracos[m * N_TRACOS + t] - p.tracos[a]) * 0.01;
          }
      }
      // Casais que se odeiam se separam.
      if (p.parceiro[i]) {
        const par = p.indiceDoUid(p.parceiro[i]);
        if (par < 0) {
          if (this.multidao.registro(p.parceiro[i]) < 0) p.parceiro[i] = 0;
        } else if (p.afeto(i, p.parceiro[i]) < (segue(this, i, Co.Casamento) ? -0.6 : -0.3)) {
          p.parceiro[i] = 0;
          p.parceiro[par] = 0;
          this.evento('casal', `${p.nomes[i]} e ${p.nomes[par]} se separaram.`, [p.uid[i], p.uid[par]]);
          p.registrar(i, `${this.dataCurta()}: separou-se de ${p.nomes[par]}.`);
          p.registrar(par, `${this.dataCurta()}: separou-se de ${p.nomes[i]}.`);
        }
      }
    }
    viverMultidao(this);
    this.arrumarGrade();
    surgirPovos(this);
    this.situarEmCasa();
    this.adotarOrfaos();
    experienciasDiarias(this);
    estalosDiarios(this);
    influenciaDiaria(this);
    costumesDiarios(this);
    recolherEsteiras(this);
    efeitosDiarios(this);
    for (const [u, pd] of this.pensamentosDeus) if (pd.ate <= this.tempo) this.pensamentosDeus.delete(u);
    this.conferirEsquecidos();
    this.rotinaNeolitica();
    this.situarEmCasa();
    this.ruinas();
    envelhecer(this);
    rebrotar(this);
    this.trilhas.diario();
    recontarMembros(this);
    for (const g of this.grupos) {
      if (g.ativo && this.membros[g.id].length === 0 && !this.multidao.resumos.has(g.id)) {
        acabarGrupo(this, g.id);
        this.evento('grupo', `${nomeCom(g, 'O')} deixou de existir.`);
      }
    }
    avancosDiarios(this);
    trabalhoDaCidade(this);
    urbanizar(this);
    estradasDiarias(this);
    elegerLideres(this);
    rotinaAldeias(this);
    medirCidades(this);
    rotinaGuerras(this);
    procurarNegocios(this);
    for (const u of this.viagens.keys()) {
      const i = p.indiceDoUid(u);
      if (i < 0 || p.acao[i] !== Acao.Trocar) this.viagens.delete(u);
    }
  }

  /** O que ninguém mais usa cai aos poucos: acampamentos abandonados somem em um ou dois anos. */
  private ruinas(): void {
    const c = this.construcoes;
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k]) continue;
      const t = c.tipo[k];
      if (t === TipoConstrucao.Tumulo) {
        if (this.rng.chance(1 / 800)) c.remover(k);
        continue;
      }
      if (
        t === TipoConstrucao.Pintura ||
        t === TipoConstrucao.Corpo ||
        t === TipoConstrucao.Roca ||
        t === TipoConstrucao.Curral ||
        t === TipoConstrucao.ArvoreCaida ||
        t === TipoConstrucao.Carcaca
      )
        continue;
      const g = this.grupos[c.grupo[k]];
      const longe = CAIS[t]
        ? LONGE_NO_MAR + 60
        : ehBarco(t)
          ? RAIO_JANGADA + 20
          : g
            ? alcanceDe(t, Math.max(70, raioDoPovo(this, g.id) + 30))
            : 70;
      const emUso =
        g?.ativo && Math.abs(dx(g.x, g.z, c.x[k], c.z[k])) < longe && Math.abs(c.z[k] - g.z) < longe;
      if (!emUso && this.rng.chance(1 / 45)) c.remover(k);
    }
  }

  /** Uma vez por dia: roças crescem, currais dão carne, armadilhas pegam bichos, potes guardam comida. */
  private rotinaNeolitica(): void {
    gastarPanos(this);
    const c = this.construcoes;
    const p = this.pessoas;
    const fator: Record<string, number> = { Primavera: 1.2, Verão: 1, Outono: 0.8, Inverno: 0 };
    const temCeramica = new Uint8Array(this.grupos.length);
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      if (p.sabe(i, K.Ceramica)) temCeramica[p.bando[i]] = 1;
      // Armadilhas armadas perto do acampamento às vezes pegam um bicho.
      if (p.idade[i] >= 12 && p.sabe(i, K.Armadilha) && this.rng.chance(0.2)) {
        p.carregando[i] = Math.min(160, p.carregando[i] + 20);
        // Às vezes o bicho cai vivo na armadilha: dá para ficar com ele?
        experiencia(this, i, K.Domesticacao, 0.03);
      }
    }
    for (let k = 0; k < c.usados; k++) {
      if (!c.ativo[k]) continue;
      const t = c.tipo[k];
      if (t === TipoConstrucao.Roca) {
        this.situar(c.x[k], c.z[k]);
        const semCuidado = (this.tempo - c.aux[k]) / SEGUNDOS_POR_DIA;
        if (semCuidado > 15 || !this.grupos[c.grupo[k]]?.ativo) {
          c.remover(k);
          this.versaoAparencia++;
          continue;
        }
        c.valor[k] = Math.min(
          ROCA_CHEIA,
          c.valor[k] +
            (semCuidado < 2 ? 40 : 10) *
              (fator[this.estacao] ?? 1) *
              viço(c.acabamento[k], this.crescimentoEm(c.x[k], c.z[k])) *
              Math.min(3, avancoDe(this, c.grupo[k]).comida),
        );
        // Um dia a menos de terra virada e de terra molhada.
        const [arada, molhada] = [c.acabamento[k] & 15, c.acabamento[k] >> 4];
        c.acabamento[k] = Math.max(0, arada - 1) | (Math.max(0, molhada - 1) << 4);
        // Deu certo! Quem plantou de tentativa vê a comida brotar e entende de verdade.
        if (c.valor[k] >= 120) {
          const autor = p.indiceDoUid(c.uid[k]);
          if (autor >= 0 && !p.sabe(autor, K.Agricultura))
            this.aprenderConhecimento(autor, K.Agricultura, 'viu a plantação dar comida', true);
        }
        this.versaoAparencia++;
      } else if (t === TipoConstrucao.Curral) {
        const g = c.grupo[k];
        if (!this.grupos[g]?.ativo) {
          c.remover(k);
          continue;
        }
        if (c.valor[k] >= 2) {
          // Abate parte da criação e o resto procria.
          const pilha = this.pilhaDoGrupo(g, true);
          if (pilha >= 0) c.valor[pilha] += Math.floor(c.valor[k] / 2) * 6;
          if (this.rng.chance(c.valor[k] * 0.04)) guardarNoMonte(this, g, M.Pele, 1);
          if (this.rng.chance(0.15) && c.valor[k] < 12) c.valor[k] += 1;
        }
      } else if (t === TipoConstrucao.Pilha) {
        const dono = this.grupos[c.grupo[k]];
        c.aux[k] = temCeramica[c.grupo[k]] || (dono && dono.potesAte > this.tempo) ? 1 : 0;
      }
    }
  }

  /** Crianças sem ninguém (órfãs ou abandonadas) são acolhidas por alguém do grupo. */
  private adotarOrfaos(): void {
    const p = this.pessoas;
    for (let f = 0; f < p.usados; f++) {
      if (!p.vivo[f] || p.idade[f] >= 10) continue;
      const temCuidador = !p.abandonado[f] && (this.vive(p.mae[f]) || this.vive(p.pai[f]));
      if (temCuidador) continue;
      // Já foi adotada por alguém vivo?
      let adotada = false;
      for (const j of this.membros[p.bando[f]])
        if (
          j !== f &&
          !adotada &&
          p.filhos[j].includes(p.uid[f]) &&
          p.uid[j] !== p.mae[f] &&
          p.uid[j] !== p.pai[f]
        )
          adotada = true;
      if (adotada && !p.abandonado[f]) continue;
      let melhor = -1;
      let maior = -Infinity;
      for (const j of this.membros[p.bando[f]]) {
        if (p.idade[j] < 16 || j === f || (p.uid[j] === p.mae[f] && p.abandonado[f])) continue;
        const v =
          p.traco(j, T.Protecao) +
          p.traco(j, T.Empatia) +
          p.afeto(j, p.uid[f]) +
          (p.ehFamilia(j, p.mae[f]) ? 0.5 : 0) -
          p.traco(j, T.Egoismo);
        if (v > maior) {
          maior = v;
          melhor = j;
        }
      }
      if (melhor < 0 || maior < 0.8) continue;
      p.filhos[melhor].push(p.uid[f]);
      p.abandonado[f] = 0;
      p.ajustarRelacao(melhor, p.uid[f], 0.4, 0.3);
      p.ajustarRelacao(f, p.uid[melhor], 0.5, 0.5, 0.3);
      this.evento('outro', `${p.nomes[melhor]} acolheu ${p.nomes[f]}, que estava sem família.`, [
        p.uid[melhor],
        p.uid[f],
      ]);
      p.registrar(
        f,
        `${this.dataCurta()}: foi ${p.sexo[f] === 0 ? 'acolhida' : 'acolhido'} por ${p.nomes[melhor]}.`,
      );
      p.registrar(melhor, `${this.dataCurta()}: acolheu ${p.nomes[f]}.`);
    }
  }

  // ---------------------------------------------------------------------------
  // Dados para a tela
  // ---------------------------------------------------------------------------

  /** Fotografia das posições para a tela: [x, z, rumo, visual] por espaço (-1 = vazio). */
  quadro(): Float32Array {
    const p = this.pessoas;
    const out = new Float32Array(p.usados * CAMPOS_QUADRO);
    for (let i = 0; i < p.usados; i++) {
      const o = i * CAMPOS_QUADRO;
      out[o] = p.x[i];
      out[o + 1] = p.z[i];
      out[o + 2] = p.rumo[i];
      out[o + 3] = p.vivo[i] ? p.visual[i] : -1;
      if (p.vivo[i]) {
        // O gesto e, junto, o material nas mãos (ver shared/anim.ts).
        const a = this.animDe(i);
        out[o + 4] =
          a +
          LEVANDO * materialNasMaos(this, i, a) +
          (p.veiculo[i] ? PUXANDO * oQuePuxa(puxando(this, i)) : 0);
      }
    }
    // Líderes levam a cor do povo, para serem achados de longe.
    for (const g of this.grupos) {
      if (!g.ativo || !g.lider || !g.lideranca) continue;
      const i = p.indiceDoUid(g.lider);
      if (i < 0 || !p.vivo[i] || p.bando[i] !== g.id) continue;
      const [r, gg, b] = g.cor;
      out[i * CAMPOS_QUADRO + 5] =
        Math.round(r * 255) * 65536 + Math.round(gg * 255) * 256 + Math.round(b * 255) + 1;
    }
    return out;
  }

  /** Montes de material no chão, para a tela. */
  montes(): Float32Array {
    return montes(this);
  }

  /** O que a pessoa está fazendo com as mãos, para a tela animar. */
  private animDe(i: number): Anim {
    const p = this.pessoas;
    const fazendo = p.fase[i] === Fase.Fazendo;
    const v = p.visual[i];
    if (v === Visual.Dormindo) return Anim.Nada;
    if (v === Visual.Lutando) return Anim.Socar;
    switch (p.acao[i]) {
      case Acao.Pescar:
        if (naJangada(this, i) && !pescandoNoMeio(this, i)) return Anim.Remar;
        return fazendo ? Anim.Pescar : Anim.Nada;
      case Acao.FazerFerramenta:
      case Acao.FazerFogo:
      case Acao.Construir:
      case Acao.Juntar:
      case Acao.Experimentar:
      case Acao.Fundir:
      case Acao.Fiar:
      case Acao.Tecer:
      case Acao.Moer:
      case Acao.FazerBem:
        return animDoTrabalho(this, i);
      case Acao.Cacar:
        return p.ferramenta[i] === 2 ? Anim.Lanca : Anim.PedraNaMao;
      case Acao.Coletar:
      case Acao.Forragear:
        if (fazendo) return Anim.Colher;
        break;
      case Acao.Conversar:
      case Acao.Ensinar:
      case Acao.Liderar:
      case Acao.Unir:
      case Acao.Cortejar:
      case Acao.FazerAlianca:
      case Acao.Ameacar:
      case Acao.Guerrear:
      case Acao.FazerPaz:
      case Acao.DividirComida:
      case Acao.Expulsar:
      case Acao.Negociar:
      case Acao.Contar:
      case Acao.DarAula:
        if (fazendo) return Anim.Gesticular;
        break;
      case Acao.Presentear:
      case Acao.Trocar:
        return fazendo ? Anim.Gesticular : Anim.Carregar;
      case Acao.Atacar:
        return p.ferramenta[i] === 2 ? Anim.Lanca : Anim.PedraNaMao;
      case Acao.Festejar:
        return fazendo ? Anim.Dancar : Anim.Nada;
      case Acao.Ritual:
        return fazendo ? Anim.Rezar : Anim.Nada;
      case Acao.Comer:
        return fazendo ? Anim.Comer : Anim.Nada;
      case Acao.Beber:
        return fazendo ? Anim.Beber : Anim.Nada;
      case Acao.PintarCaverna:
        return fazendo ? Anim.Pintar : Anim.Nada;
      case Acao.Ordenhar:
        return fazendo ? Anim.Ordenhar : Anim.Nada;
      case Acao.Vestir:
        return fazendo ? Anim.Cobrir : Anim.Nada;
      case Acao.Regar:
        if (p.tarefa[i] === Tarefa.Entregar) return fazendo ? Anim.Regar : Anim.Levar;
        return fazendo ? Anim.Beber : Anim.Nada;
      case Acao.Plantar:
        if (puxando(this, i) >= 0) return Anim.Puxar;
        return fazendo ? Anim.Cavar : Anim.Nada;
      case Acao.Enterrar:
        return fazendo ? Anim.Cavar : Anim.Nada;
      case Acao.Brigar:
      case Acao.Matar:
      case Acao.Vingar:
        return fazendo ? Anim.Socar : Anim.Nada;
      case Acao.CuidarFilho:
        return fazendo ? Anim.Ninar : Anim.Nada;
    }
    // Andando com madeira, pedra ou o que for.
    if (p.carga[i] && !fazendo) return Anim.Levar;
    // Voltando para o acampamento com comida nos braços.
    if (!fazendo && p.carregando[i] > 15) return Anim.Carregar;
    return Anim.Nada;
  }

  /** Aparência de cada espaço: pele, roupa, cabelo (RGB), escala, sexo. */
  aparencias(): { dados: Float32Array; uids: Uint32Array } {
    const p = this.pessoas;
    const out = new Float32Array(p.usados * CAMPOS_APARENCIA);
    const uids = new Uint32Array(p.usados);
    // Criança veste o que o povo dela faz.
    const saberes = new Map<number, Uint16Array>();
    const doPovo = (g: number, k: number) => {
      let n = saberes.get(g);
      if (!n) saberes.set(g, (n = this.saberDoGrupo(g)));
      return n[k] > (this.membros[g]?.length ?? 0) * 0.3;
    };
    for (let i = 0; i < p.usados; i++) {
      const a = p.aparencias[i];
      if (!p.vivo[i] || !a) continue;
      const o = i * CAMPOS_APARENCIA;
      const cabelo = cabeloPorIdade(a.cabelo, p.idade[i]);
      const veste =
        p.tecido[i] > 0 ? feitio((k) => p.sabe(i, k) || (p.idade[i] < 16 && doPovo(p.bando[i], k))) : 0;
      out.set(a.pele, o);
      out.set(veste ? corDoPano(p.uid[i], p.sabe(i, K.Pintura), veste === 3) : a.roupa, o + 3);
      out.set(cabelo, o + 6);
      out[o + 9] = escalaPorIdade(p.idade[i], a.altura);
      out[o + 10] = p.sexo[i];
      out[o + 11] = p.idade[i];
      out[o + 12] = veste;
      uids[i] = p.uid[i];
    }
    return { dados: out, uids };
  }

  gruposAtivos(): number {
    let n = 0;
    for (const g of this.grupos) if (g.ativo) n++;
    return n;
  }

  /** Eventos novos que envolvem alguém marcado (os outros ficam só no diário). */
  eventosNovos(): EventoVisto[] {
    return (
      this.diario
        .novos()
        // Só o que acontece com os marcados, mais os grandes momentos da sociedade (nasce um líder ou uma aldeia, surge um povo, povos em guerra).
        .filter((e) => GRANDES.has(e.tipo) || e.uids.some((u) => this.marcados.has(u)))
        .map((e) => ({ tempo: e.tempo, tipo: e.tipo, texto: e.texto, uids: e.uids }))
    );
  }

  /**
   * Diário do mundo filtrado: os eventos mais recentes primeiro. busca procura no texto (nomes),
   * sem diferenciar maiúsculas nem acentos.
   */
  diarioFiltrado(
    tipos: string[],
    busca: string,
    soMarcados: boolean,
    limite: number,
  ): { eventos: EventoVisto[]; total: number; contagem: Record<string, number> } {
    const norm = (t: string) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const b = norm(busca.trim());
    const aceitos = new Set(tipos);
    const eventos: EventoVisto[] = [];
    const contagem: Record<string, number> = {};
    let total = 0;
    const ev = this.diario.eventos;
    for (let k = ev.length - 1; k >= 0; k--) {
      const e = ev[k];
      if (soMarcados && !e.uids.some((u) => this.marcados.has(u))) continue;
      if (b && !norm(e.texto).includes(b)) continue;
      contagem[e.tipo] = (contagem[e.tipo] ?? 0) + 1;
      if (aceitos.size && !aceitos.has(e.tipo)) continue;
      total++;
      if (eventos.length < limite)
        eventos.push({ tempo: e.tempo, tipo: e.tipo, texto: e.texto, uids: e.uids });
    }
    return { eventos, total, contagem };
  }

  /** Detalhes de uma pessoa para o painel (pedido sob demanda pela tela). */
  detalhes(uid: number): DetalhesPessoa | null {
    const p = this.pessoas;
    const i = p.indiceDoUid(uid);
    if (i < 0) return null;
    const indo = p.fase[i] === Fase.Indo;
    const def = ACOES[p.acao[i]];
    const j = alvoValido(this, i);
    const g = this.grupos[p.bando[i]];
    const liderIdx = g ? p.indiceDoUid(g.lider) : -1;
    const fem = p.sexo[i] === 0;

    const relacoes: RelacaoVista[] = [];
    const o = i * MAX_RELACOES;
    for (let k = 0; k < MAX_RELACOES; k++) {
      const u = p.relUid[o + k];
      if (!u) continue;
      const jj = p.indiceDoUid(u);
      const q = jj < 0 ? this.multidao.registro(u) : -1;
      const fj = (jj >= 0 ? p.sexo[jj] : q >= 0 ? this.multidao.sexo[q] : 1) === 0;
      let papel = '';
      if (u === p.mae[i]) papel = 'Mãe';
      else if (u === p.pai[i]) papel = 'Pai';
      else if (u === p.parceiro[i]) papel = fj ? 'Parceira' : 'Parceiro';
      else if (p.filhos[i].includes(u))
        papel =
          jj >= 0 && p.mae[jj] !== p.uid[i] && p.pai[jj] !== p.uid[i]
            ? fj
              ? 'Acolhida'
              : 'Acolhido'
            : fj
              ? 'Filha'
              : 'Filho';
      else if (g && u === g.lider) papel = 'Líder';
      relacoes.push({
        uid: u,
        nome: this.nomeConhecido(u) || '?',
        papel,
        afeto: p.relAfeto[o + k],
        confianca: p.relConfianca[o + k],
        respeito: p.relRespeito[o + k],
        medo: p.relMedo[o + k],
        vivo: jj >= 0 || q >= 0,
      });
    }
    relacoes.sort((a, b) => (b.papel ? 1 : 0) - (a.papel ? 1 : 0) || Math.abs(b.afeto) - Math.abs(a.afeto));

    const crencas: { id: number; texto: string; forca: number }[] = [];
    const oc = i * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const id = p.crencaId[oc + k];
      if (id >= 0 && Math.abs(p.crencaForca[oc + k]) > 0.05)
        crencas.push({ id, texto: this.crencas.texto(id), forca: p.crencaForca[oc + k] });
    }
    crencas.sort((a, b) => Math.abs(b.forca) - Math.abs(a.forca));

    const conhecimentos: string[] = [];
    for (let k = 0; k < N_CONHECIMENTOS; k++) if (p.sabe(i, k)) conhecimentos.push(CONHECIMENTOS[k].nome);

    const tracos: number[] = [];
    for (let t = 0; t < N_TRACOS; t++) tracos.push(p.traco(i, t));

    let filhos = 0;
    for (const u of p.filhos[i]) if (this.vive(u)) filhos++;

    return {
      uid,
      indice: i,
      nome: p.nomes[i],
      sexo: fem ? 'Mulher' : 'Homem',
      idade: Math.floor(p.idade[i]),
      bando: g?.nome ?? '',
      lider: !!g && g.lider === uid,
      liderNome: liderIdx >= 0 ? p.nomes[liderIdx] : '',
      objetivoBando: g && g.objetivo >= 0 ? OBJETIVOS[g.objetivo] : '',
      acao:
        p.fase[i] === Fase.Livre
          ? 'Pensando no que fazer'
          : p.acao[i] === Acao.Migrar && this.marchas.has(p.bando[i])
            ? 'Mudando de lugar com o povo'
            : (def.chamar?.(this, i, indo) ?? def.nome[indo ? 0 : 1]),
      ordem: ordemVista(this, i),
      devoto: this.devotos.has(uid),
      onde: this.globo ? coordenadas(p.x[i], p.z[i]) : '',
      pensamento: this.pensamento(i, indo, j >= 0 ? p.nomes[j] : ''),
      necessidades: NECESSIDADES.map((n) => p[n][i]),
      emocoes: { felicidade: p.felicidade[i], medo: p.medo[i], raiva: p.raiva[i], tristeza: p.tristeza[i] },
      tracos,
      crencas,
      conhecimentos,
      ...costumesDe(this, i),
      provas: [...(g?.inventos ?? []), ...oQueViram(this, p.bando[i], 6)],
      relacoes,
      memorias: [...p.memorias[i]]
        .sort((a, b) => b.tempo - a.tempo)
        .map((m) => {
          const d = dataDoTempo(m.tempo);
          return { texto: m.texto, forca: m.forca, quando: `Ano ${d.ano}, ${d.estacao}` };
        }),
      historico: [...p.historico[i]].reverse(),
      parceiro: this.nomeConhecido(p.parceiro[i]),
      filhos,
      gravida: p.gravidez[i] > 0,
      carregando: Math.round(p.carregando[i]),
      ferramenta:
        p.ferramenta[i] === 0
          ? 'Nenhuma'
          : (p.ferramenta[i] === 2 ? 'Lança' : 'Ferramenta de pedra').replace(
              /( de pedra)?$/,
              ['$1', '$1 colada com resina', ' de cobre', ' de bronze', ' de ferro', ' de aço'][p.lamina[i]],
            ),
    };
  }

  /** Pensamento atual em primeira pessoa (necessidades urgentes falam mais alto). */
  private pensamento(i: number, indo: boolean, alvo: string): string {
    const p = this.pessoas;
    const a = p.acao[i];
    const deus = this.pensamentosDeus.get(p.uid[i]);
    if (deus) {
      if (deus.ate > this.tempo) return deus.texto;
      this.pensamentosDeus.delete(p.uid[i]);
    }
    if (p.doente[i] > 0 && a !== Acao.Dormir) return 'Minha cabeça queima... meu corpo todo dói.';
    if (p.fase[i] === Fase.Livre) return 'Hmm... o que eu faço agora?';
    if (p.saude[i] < 25 && a !== Acao.Dormir)
      return `Estou muito ${p.sexo[i] === 0 ? 'fraca' : 'fraco'}... não sei se aguento.`;
    if (p.tristeza[i] > 0.6 && a !== Acao.Dormir && a !== Acao.Comer && a !== Acao.Beber) {
      const luto = p.memorias[i].find((m) => m.tipo === 'morte');
      if (luto) return `${luto.texto} Não consigo parar de pensar nisso.`;
    }
    return ACOES[a].pensar(this, i, indo, alvo);
  }
}
