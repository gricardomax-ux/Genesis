/**
 * Verbos (ações/atitudes) das ideias, escritos à mão.
 *
 * - texto: como aparece na frase; se termina em preposição ("ter medo de"), ela se junta ao
 *   artigo do alvo ("ter medo do fogo").
 * - val: +1 aproxima (gostar, buscar), -1 afasta (temer, odiar), 0 neutro.
 * - aceita: tipos de alvo compatíveis (categorias ou etiquetas dos alvos; "*" = qualquer um).
 * - efeito: ações que o próprio verbo estimula (mini-linguagem de nomes.ts).
 * - rel: como muda a relação quando o alvo é uma pessoa ou grupo.
 * - ensina: o verbo leva a aprender o conhecimento ligado ao alvo (inventar, praticar...).
 */

export type TipoRelacao = 'afeto' | 'medo' | 'respeito' | 'raiva' | 'desprezo';

export interface Verbo {
  id: number;
  texto: string;
  val: number;
  aceita: string;
  efeito?: string;
  rel?: TipoRelacao;
  ensina?: boolean;
  sin?: string;
}

// Grupos de etiquetas para não repetir.
const TUDO = '*';
const GENTE = 'pessoas pessoa grupo';
const SERES = 'animal pessoas pessoa grupo deus';
const SAGRAVEL = 'elemento lugar animal planta objeto deus conceito pessoas pessoa grupo corpo comida';
const COISAS = 'objeto comida planta';

type Def = [
  texto: string,
  val: number,
  aceita: string,
  extra?: Omit<Verbo, 'id' | 'texto' | 'val' | 'aceita'>,
];

const DEFS: Def[] = [
  // Sentimentos e atitudes (qualquer alvo).
  ['temer', -1, TUDO, { rel: 'medo', efeito: 'a:Fugir+0.1', sin: 'medo receio assustar' }],
  ['ter medo de', -1, TUDO, { rel: 'medo', efeito: 'a:Fugir+0.1', sin: 'temer assustado' }],
  ['adorar', 1, TUDO, { rel: 'afeto', sin: 'amar gostar' }],
  ['amar', 1, TUDO, { rel: 'afeto', sin: 'adorar gostar' }],
  ['odiar', -1, TUDO, { rel: 'raiva', efeito: 't:Agressividade+0.02', sin: 'detestar raiva' }],
  ['detestar', -1, TUDO, { rel: 'raiva', sin: 'odiar' }],
  ['desejar', 1, TUDO, { rel: 'afeto', sin: 'querer vontade' }],
  ['evitar', -1, TUDO, { sin: 'fugir afastar' }],
  ['respeitar', 1, TUDO, { rel: 'respeito', sin: 'honrar' }],
  ['desprezar', -1, TUDO, { rel: 'desprezo', sin: 'despreza' }],
  ['invejar', 0, SERES, { rel: 'raiva', efeito: 't:Inveja+0.03', sin: 'inveja' }],
  ['admirar', 1, TUDO, { rel: 'respeito', sin: 'admiracao' }],
  ['ter nojo de', -1, TUDO, { rel: 'desprezo', sin: 'nojo asco' }],
  ['ter pena de', 1, SERES, { rel: 'afeto', efeito: 't:Empatia+0.02', sin: 'pena dó' }],
  ['sentir saudade de', 1, TUDO, { rel: 'afeto', sin: 'saudade' }],
  ['confiar em', 1, TUDO, { rel: 'afeto', sin: 'confianca' }],
  ['desconfiar de', -1, TUDO, { rel: 'medo', efeito: 't:Desconfianca+0.02', sin: 'suspeitar' }],
  ['duvidar de', -1, TUDO, { sin: 'duvida' }],
  ['acreditar em', 1, TUDO, { sin: 'crer fe' }],
  ['negar a existência de', -1, 'deus conceito elemento', { sin: 'negar existe' }],
  ['ignorar', 0, TUDO, { sin: 'nao ligar' }],
  ['esquecer', 0, TUDO, { sin: 'esquece' }],
  ['pensar em', 1, TUDO, { sin: 'pensar' }],
  ['sonhar com', 1, TUDO, { sin: 'sonho' }],
  ['rir de', -1, TUDO, { rel: 'desprezo', efeito: 'a:Conversar+0.05', sin: 'zombar' }],
  ['zombar de', -1, TUDO, { rel: 'desprezo', sin: 'rir caçoar' }],
  ['ter vergonha de', -1, TUDO, { sin: 'vergonha' }],
  ['ter orgulho de', 1, TUDO, { efeito: 't:Narcisismo+0.02', sin: 'orgulho' }],
  ['ter curiosidade por', 1, TUDO, { efeito: 'a:Explorar+0.1 t:Curiosidade+0.03', sin: 'curioso' }],
  ['se fascinar por', 1, TUDO, { sin: 'fascinado encantado' }],
  ['se encantar com', 1, TUDO, { sin: 'encanto' }],
  ['se irritar com', -1, TUDO, { rel: 'raiva', sin: 'irritado' }],
  ['sentir paz perto de', 1, TUDO, { sin: 'paz calma' }],
  ['ter esperança em', 1, TUDO, { sin: 'esperanca' }],
  ['esperar por', 1, TUDO, { sin: 'aguardar' }],
  ['sentir gratidão por', 1, TUDO, { rel: 'afeto', sin: 'grato obrigado' }],
  ['sentir culpa por', -1, TUDO, { sin: 'culpa' }],
  ['estranhar', -1, TUDO, { sin: 'estranho' }],

  // Religião e sagrado.
  ['cultuar', 1, SAGRAVEL, { efeito: 'a:Ritual+0.25 c:Espiritos+0.1', sin: 'culto religiao' }],
  ['venerar', 1, SAGRAVEL, { efeito: 'a:Ritual+0.2', sin: 'veneracao' }],
  ['rezar para', 1, SAGRAVEL, { efeito: 'a:Ritual+0.25', sin: 'orar reza' }],
  ['agradecer a', 1, SAGRAVEL, { efeito: 'a:Ritual+0.1', rel: 'afeto', sin: 'obrigado gratidao' }],
  ['pedir ajuda a', 1, SAGRAVEL, { efeito: 'a:Ritual+0.1', sin: 'pedir socorro' }],
  ['fazer oferendas a', 1, SAGRAVEL, { efeito: 'a:Ritual+0.2 c:Sacrificios+0.15', sin: 'oferenda oferecer' }],
  [
    'sacrificar animais para',
    1,
    SAGRAVEL,
    { efeito: 'a:Ritual+0.15 a:Cacar+0.1 c:Sacrificios+0.3', sin: 'sacrificio' },
  ],
  ['oferecer comida a', 1, SAGRAVEL, { efeito: 'a:Ritual+0.1 c:Sacrificios+0.1', sin: 'oferecer' }],
  ['cantar para', 1, SAGRAVEL, { efeito: 'a:Ritual+0.15 k:Musica', sin: 'canto cancao' }],
  ['dançar para', 1, SAGRAVEL, { efeito: 'a:Ritual+0.15', sin: 'danca' }],
  ['jejuar por', 1, SAGRAVEL, { efeito: 'a:Ritual+0.1', sin: 'jejum' }],
  ['fazer festa para', 1, SAGRAVEL, { efeito: 'a:Ritual+0.1 a:Conversar+0.1', sin: 'festa festejar' }],
  ['celebrar', 1, TUDO, { efeito: 'a:Conversar+0.1', sin: 'comemorar festa' }],
  ['lamentar', -1, TUDO, { sin: 'lamento' }],
  ['chorar por', 1, TUDO, { sin: 'chorar' }],
  ['abençoar', 1, TUDO, { efeito: 'a:Ritual+0.05', sin: 'bencao' }],
  ['amaldiçoar', -1, TUDO, { rel: 'raiva', efeito: 'a:Ritual+0.05', sin: 'maldicao praga' }],
  ['purificar', 1, TUDO, { efeito: 'a:Ritual+0.05', sin: 'limpar puro' }],
  ['purificar-se com', 1, 'elemento lugar planta objeto', { efeito: 'a:Ritual+0.05', sin: 'purificar' }],
  ['honrar', 1, TUDO, { rel: 'respeito', efeito: 'a:Ritual+0.05', sin: 'honra' }],
  ['erguer um totem para', 1, SAGRAVEL, { efeito: 'a:Ritual+0.2 k:Ritual', sin: 'totem' }],
  ['pintar', 1, TUDO, { efeito: 'a:PintarCaverna+0.3 k:Pintura', sin: 'pintura desenhar' }],
  ['desenhar', 1, TUDO, { efeito: 'a:PintarCaverna+0.25 k:Pintura', sin: 'desenho' }],
  ['contar histórias sobre', 1, TUDO, { efeito: 'a:Conversar+0.15 o:Historias', sin: 'historia contar' }],
  ['falar de', 1, TUDO, { efeito: 'a:Conversar+0.1', sin: 'falar' }],
  ['dar um nome a', 1, TUDO, { sin: 'nomear nome' }],

  // Conhecer e aprender.
  ['estudar', 1, TUDO, { efeito: 'a:Explorar+0.1 t:Curiosidade+0.02', ensina: true, sin: 'aprender estudo' }],
  ['observar', 1, TUDO, { efeito: 'a:Explorar+0.05', sin: 'olhar ver' }],
  ['descobrir os segredos de', 1, TUDO, { ensina: true, efeito: 'a:Explorar+0.1', sin: 'segredo descobrir' }],
  ['perguntar sobre', 1, TUDO, { efeito: 'a:Conversar+0.1', sin: 'perguntar' }],
  ['aprender com', 1, TUDO, { efeito: 'a:Aprender+0.2', ensina: true, rel: 'respeito', sin: 'aprender' }],
  ['ensinar sobre', 1, TUDO, { efeito: 'a:Ensinar+0.2', sin: 'ensinar' }],
  [
    'inventar',
    1,
    'k objeto atividade',
    { ensina: true, efeito: 't:Criatividade+0.03', sin: 'criar invencao' },
  ],
  ['aprender a fazer', 1, 'k objeto atividade', { ensina: true, sin: 'fazer aprender' }],
  ['praticar', 1, 'atividade', { ensina: true, sin: 'fazer treinar' }],
  ['fazer', 1, 'k objeto', { ensina: true, efeito: 'a:FazerFerramenta+0.1', sin: 'construir criar' }],
  ['imitar o som de', 1, 'animal elemento', { efeito: 'a:Cacar+0.05 k:Musica', sin: 'imitar som' }],
  ['imitar', 1, SERES, { rel: 'respeito', sin: 'copiar' }],
  ['contar', 0, 'animal planta objeto pessoas comida', { sin: 'contar numero' }],

  // Busca e distância.
  ['buscar', 1, TUDO, { efeito: 'a:Explorar+0.1', sin: 'procurar achar' }],
  ['procurar', 1, TUDO, { efeito: 'a:Explorar+0.1', sin: 'buscar' }],
  ['perseguir', 1, SERES, { efeito: 'a:Cacar+0.1', rel: 'raiva', sin: 'correr atras' }],
  ['fugir de', -1, TUDO, { efeito: 'a:Fugir+0.2 a:Migrar+0.05', rel: 'medo', sin: 'fugir correr' }],
  ['se esconder de', -1, TUDO, { efeito: 'a:Fugir+0.1', rel: 'medo', sin: 'esconder' }],
  ['enfrentar', -1, TUDO, { efeito: 't:Coragem+0.04 a:Brigar+0.05', sin: 'encarar' }],
  ['ficar perto de', 1, TUDO, { sin: 'perto junto' }],
  ['morar perto de', 1, 'lugar elemento planta objeto', { sin: 'viver morar' }],
  ['viver longe de', -1, TUDO, { efeito: 'a:Migrar+0.1', sin: 'longe' }],
  ['visitar', 1, 'lugar pessoas pessoa grupo', { efeito: 'a:Explorar+0.1', sin: 'ir visitar' }],
  ['explorar', 1, 'lugar elemento', { efeito: 'a:Explorar+0.3', sin: 'explorar conhecer' }],
  ['atravessar', 1, 'lugar agua', { efeito: 'a:Explorar+0.1 a:Migrar+0.1', sin: 'passar cruzar' }],
  ['subir em', 1, 'lugar planta', { efeito: 'a:Explorar+0.1 t:Coragem+0.02', sin: 'escalar' }],
  ['banhar-se em', 1, 'agua elemento', { sin: 'banho nadar' }],
  ['mergulhar em', 1, 'agua', { efeito: 'a:Pescar+0.1 t:Coragem+0.02', sin: 'nadar mergulho' }],
  ['voltar para', 1, 'lugar pessoas pessoa grupo', { efeito: 'a:Migrar+0.05', sin: 'retornar' }],
  ['abandonar', -1, TUDO, { efeito: 'a:Migrar+0.05', sin: 'deixar largar' }],
  ['migrar para', 1, 'lugar', { efeito: 'a:Migrar+0.3', sin: 'mudar ir' }],
  ['conquistar', 1, 'lugar grupo pessoas', { efeito: 'a:Brigar+0.1 c:ForteManda+0.1', sin: 'tomar dominar' }],

  // Cuidado e poder.
  ['proteger', 1, TUDO, { efeito: 'a:Proteger+0.2 t:Protecao+0.02', rel: 'afeto', sin: 'defender cuidar' }],
  ['defender', 1, TUDO, { efeito: 'a:Proteger+0.2', rel: 'afeto', sin: 'proteger' }],
  [
    'cuidar de',
    1,
    TUDO,
    { efeito: 'a:CuidarFilho+0.1 a:Proteger+0.05 t:Empatia+0.02', rel: 'afeto', sin: 'cuidado' },
  ],
  ['guardar', 1, 'objeto comida planta lugar elemento', { efeito: 'a:GuardarComida+0.15', sin: 'guardar' }],
  ['servir', 1, SERES, { rel: 'respeito', efeito: 'a:SeguirLider+0.1', sin: 'servo' }],
  [
    'obedecer',
    1,
    'pessoas pessoa grupo deus conceito',
    { rel: 'respeito', efeito: 'a:SeguirLider+0.2 t:Conformismo+0.03', sin: 'obedecer ouvir' },
  ],
  ['desafiar', -1, TUDO, { rel: 'raiva', efeito: 'a:Ameacar+0.1 t:Conformismo-0.03', sin: 'enfrentar' }],
  [
    'seguir',
    1,
    'pessoas pessoa grupo deus conceito animal',
    { rel: 'respeito', efeito: 'a:SeguirLider+0.2', sin: 'acompanhar' },
  ],
  [
    'seguir',
    1,
    GENTE,
    { rel: 'respeito', efeito: 'a:SeguirLider+0.2', sin: 'seguidor juntar unir obedecer' },
  ],
  ['liderar', 1, GENTE, { efeito: 'a:Liderar+0.3 t:Ambicao+0.03', sin: 'chefiar comandar' }],
  ['dominar', 1, TUDO, { rel: 'desprezo', efeito: 'c:ForteManda+0.15 t:Agressividade+0.02', sin: 'mandar' }],
  [
    'mandar em',
    1,
    GENTE,
    { rel: 'desprezo', efeito: 'a:Liderar+0.15 c:ForteManda+0.1', sin: 'mandar comandar' },
  ],
  ['se submeter a', 1, SERES, { rel: 'medo', efeito: 'a:SeguirLider+0.15', sin: 'submeter' }],
  [
    'escolher como líder',
    1,
    'pessoa pessoas',
    { rel: 'respeito', efeito: 'a:SeguirLider+0.25', sin: 'lider chefe eleger' },
  ],
  [
    'expulsar',
    -1,
    'pessoas pessoa grupo animal',
    { rel: 'raiva', efeito: 'a:Expulsar+0.3', sin: 'expulsar mandar embora' },
  ],
  [
    'acolher',
    1,
    'pessoas pessoa grupo animal',
    { rel: 'afeto', efeito: 't:Empatia+0.03', sin: 'receber abrigar' },
  ],
  ['adotar', 1, 'pessoas pessoa animal', { rel: 'afeto', efeito: 'a:CuidarFilho+0.1', sin: 'adotar criar' }],
  ['consolar', 1, GENTE, { rel: 'afeto', efeito: 'a:Conversar+0.1', sin: 'confortar' }],
  ['abraçar', 1, 'pessoas pessoa grupo animal planta', { rel: 'afeto', sin: 'abraco' }],
  ['ajudar', 1, SERES, { rel: 'afeto', efeito: 'a:DividirComida+0.1 t:Empatia+0.02', sin: 'ajuda socorrer' }],
  ['ser leal a', 1, SERES, { rel: 'afeto', efeito: 't:Lealdade+0.04', sin: 'lealdade fiel' }],
  ['perdoar', 1, TUDO, { rel: 'afeto', efeito: 't:Rancor-0.04', sin: 'perdao' }],
  [
    'punir',
    -1,
    TUDO,
    { rel: 'raiva', efeito: 'a:Ameacar+0.1 c:ViolenciaResolve+0.05', sin: 'castigar punicao' },
  ],
  ['se vingar de', -1, TUDO, { rel: 'raiva', efeito: 'a:Vingar+0.3 t:Rancor+0.03', sin: 'vinganca' }],
  ['trair', -1, SERES, { rel: 'desprezo', efeito: 'a:TrairAlianca+0.15 t:Lealdade-0.03', sin: 'traicao' }],
  ['mentir para', -1, SERES, { rel: 'desprezo', efeito: 't:Desonestidade+0.04', sin: 'mentira enganar' }],
  ['enganar', -1, SERES, { rel: 'desprezo', efeito: 't:Manipulacao+0.03', sin: 'mentir' }],
  ['escutar', 1, TUDO, { rel: 'respeito', sin: 'ouvir' }],
  ['conversar com', 1, SERES, { rel: 'afeto', efeito: 'a:Conversar+0.2', sin: 'falar papo' }],
  ['falar com', 1, TUDO, { efeito: 'a:Conversar+0.1', sin: 'conversar' }],
  ['calar diante de', 0, TUDO, { rel: 'respeito', sin: 'silencio' }],

  // Troca e posse.
  [
    'presentear',
    1,
    SERES,
    { rel: 'afeto', efeito: 'a:DividirComida+0.1 a:Presentear+0.1 o:Presente', sin: 'presente dar' },
  ],
  [
    'dividir com',
    1,
    SERES,
    { rel: 'afeto', efeito: 'a:DividirComida+0.25 c:DividirComida+0.1', sin: 'partilhar' },
  ],
  ['dividir', 1, COISAS, { efeito: 'a:DividirComida+0.25 c:DividirComida+0.1', sin: 'partilhar repartir' }],
  [
    'trocar com',
    1,
    GENTE,
    {
      rel: 'afeto',
      efeito: 'a:FazerAlianca+0.05 a:Conversar+0.05 a:Negociar+0.1 o:Troca',
      sin: 'troca escambo',
    },
  ],
  [
    'roubar de',
    -1,
    SERES,
    { rel: 'desprezo', efeito: 'a:RoubarComida+0.25 c:RoubarComFome+0.1', sin: 'roubar furtar' },
  ],
  ['roubar', 1, COISAS, { efeito: 'a:RoubarComida+0.25', sin: 'furtar pegar' }],
  ['colecionar', 1, 'objeto planta animal comida corpo', { sin: 'juntar colecao' }],
  ['juntar', 1, 'objeto planta comida', { efeito: 'a:Coletar+0.15', sin: 'coletar' }],
  ['carregar', 1, 'objeto planta comida', { sin: 'levar' }],
  ['usar', 1, 'objeto planta elemento', { ensina: true, sin: 'usar' }],
  ['enfeitar-se com', 1, 'objeto planta animal', { efeito: 't:Narcisismo+0.02', sin: 'enfeite adorno' }],
  ['esconder', 0, 'objeto comida planta', { efeito: 'a:GuardarComida+0.1 t:Egoismo+0.02', sin: 'ocultar' }],
  ['mostrar a todos', 1, TUDO, { efeito: 'a:Conversar+0.05', sin: 'exibir mostrar' }],
  [
    'possuir',
    1,
    'objeto comida lugar animal planta',
    { efeito: 'c:NaturezaTemDono+0.15 t:Ganancia+0.02', sin: 'ter dono' },
  ],
  ['cobiçar', 1, TUDO, { efeito: 't:Ganancia+0.03', sin: 'querer cobica' }],
  ['renunciar a', -1, TUDO, { sin: 'desistir' }],

  // Violência.
  [
    'atacar',
    -1,
    SERES,
    { rel: 'raiva', efeito: 'a:Brigar+0.25 c:ViolenciaResolve+0.1', sin: 'atacar bater' },
  ],
  ['brigar com', -1, SERES, { rel: 'raiva', efeito: 'a:Brigar+0.25', sin: 'briga lutar' }],
  ['lutar contra', -1, TUDO, { rel: 'raiva', efeito: 'a:Brigar+0.2 t:Coragem+0.02', sin: 'luta' }],
  ['lutar por', 1, TUDO, { efeito: 't:Coragem+0.03', sin: 'luta' }],
  ['ameaçar', -1, SERES, { rel: 'raiva', efeito: 'a:Ameacar+0.25', sin: 'ameaca intimidar' }],
  [
    'matar',
    -1,
    'animal pessoas pessoa grupo',
    { rel: 'raiva', efeito: 'a:Matar+0.25 c:ViolenciaResolve+0.15', sin: 'matar assassinar' },
  ],
  [
    'destruir',
    -1,
    'lugar objeto planta grupo conceito',
    { efeito: 't:Agressividade+0.03', sin: 'quebrar acabar' },
  ],
  [
    'fazer guerra contra',
    -1,
    GENTE,
    { rel: 'raiva', efeito: 'a:Brigar+0.3 c:ViolenciaResolve+0.2', sin: 'guerra' },
  ],
  [
    'fazer paz com',
    1,
    GENTE,
    { rel: 'afeto', efeito: 'a:FazerAlianca+0.15 c:ViolenciaResolve-0.1', sin: 'paz' },
  ],
  ['fazer aliança com', 1, GENTE, { rel: 'afeto', efeito: 'a:FazerAlianca+0.3', sin: 'alianca aliado' }],
  ['competir com', -1, SERES, { rel: 'raiva', efeito: 't:Ambicao+0.03', sin: 'competicao disputar' }],
  ['caçar', 1, 'caca', { efeito: 'a:Cacar+0.3', sin: 'caca cacar' }],
  ['caçar em grupo', 1, 'caca', { efeito: 'a:Cacar+0.3 a:Conversar+0.05', sin: 'caca grupo' }],
  ['pescar', 1, 'aquatico', { efeito: 'a:Pescar+0.3 k:Pesca', sin: 'pesca peixe' }],
  ['domar', 1, 'domavel', { efeito: 'a:Domesticar+0.3 k:Domesticacao', sin: 'domesticar amansar' }],
  ['criar', 1, 'domavel', { efeito: 'a:Domesticar+0.25 k:Domesticacao', sin: 'criacao criar' }],

  // Comida e corpo.
  ['comer', 1, 'comestivel', { efeito: 'a:Forragear+0.1', sin: 'comer comida' }],
  ['nunca comer', -1, 'comestivel', { sin: 'proibido comer' }],
  ['beber', 1, 'bebivel', { efeito: 'a:Beber+0.05', sin: 'beber' }],
  ['cozinhar', 1, 'comestivel', { efeito: 'a:FazerFogo+0.1', sin: 'assar cozinhar' }],
  ['secar ao sol', 1, 'comestivel', { efeito: 'a:GuardarComida+0.15', sin: 'secar' }],
  [
    'guardar para o inverno',
    1,
    'comestivel planta',
    { efeito: 'a:GuardarComida+0.3 a:Coletar+0.1', sin: 'estocar inverno' },
  ],
  ['plantar', 1, 'semeavel', { efeito: 'a:Plantar+0.35 k:Agricultura', sin: 'plantio semear' }],
  ['colher', 1, 'planta comestivel', { efeito: 'a:Coletar+0.2', sin: 'colheita coletar' }],
  ['usar como remédio', 1, 'planta animal objeto', { sin: 'remedio cura' }],
  ['queimar', -1, 'objeto planta lugar corpo', { efeito: 'a:FazerFogo+0.1', sin: 'fogo queimar' }],
  [
    'enterrar',
    1,
    'objeto corpo pessoas animal comida',
    { efeito: 'a:Enterrar+0.2 c:EnterrarMortos+0.1 k:Enterro', sin: 'enterro sepultar' },
  ],
  ['desenhar no corpo', 1, TUDO, { efeito: 't:Narcisismo+0.01', sin: 'tatuagem pintar corpo' }],
  ['construir para', 1, SAGRAVEL, { efeito: 'a:Construir+0.15', sin: 'construir' }],
  ['construir perto de', 1, 'lugar elemento planta', { efeito: 'a:Construir+0.15', sin: 'construir' }],

  // Família e amor.
  [
    'casar com',
    1,
    'pessoas pessoa grupo',
    { rel: 'afeto', efeito: 'a:Cortejar+0.2 c:CasalParaVida+0.1', sin: 'casamento' },
  ],
  ['cortejar', 1, 'pessoas pessoa', { rel: 'afeto', efeito: 'a:Cortejar+0.25', sin: 'namorar paquerar' }],
  [
    'ter filhos com',
    1,
    'pessoas pessoa',
    { rel: 'afeto', efeito: 'a:Cortejar+0.15 a:Acasalar+0.1', sin: 'filhos' },
  ],
  ['viver por', 1, TUDO, { sin: 'viver' }],
  ['morrer por', 1, TUDO, { efeito: 't:Coragem+0.04', sin: 'morrer dar a vida' }],
  ['trabalhar por', 1, TUDO, { efeito: 't:Conscienciosidade+0.03 t:Preguica-0.03', sin: 'trabalho' }],
  ['sacrificar-se por', 1, TUDO, { efeito: 't:Egoismo-0.04', sin: 'sacrificio' }],
  ['chorar a morte de', 1, 'pessoas pessoa animal', { sin: 'luto' }],
];

export const VERBOS: Verbo[] = DEFS.map(([texto, val, aceita, extra], id) => ({
  id,
  texto,
  val,
  aceita,
  ...extra,
}));
