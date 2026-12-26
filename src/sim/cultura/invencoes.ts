/**
 * Tudo sobre as invenções da escrita em diante, uma por linha da tabela: o que precisa existir antes,
 * por que alguém teria essa ideia, como as primeiras tentativas dão errado e o que muda na vida do povo.
 * O resto do jogo (tentativas, busca, ideias, povos distantes) lê daqui.
 */
import { M } from '../../shared/materiais';
import { Jeito, type Prova } from '../../shared/provas';
import { TipoConstrucao as Tc } from '../../shared/construcoes-tipos';
import { Acao } from '../pessoas/acoes';
import { K } from './saberes';

export interface Invencao {
  k: K;
  /** Como as ideias escrevem este conhecimento. */
  ref: string;
  /** Como se fala dela numa frase, com artigo. */
  alvo: string;
  nome: string;
  requer: K[];
  dificuldade: number;
  /** Ver DefConhecimento.raro. */
  raro: number;
  /** Só faz sentido para quem vive assim: gente que baste, e lugares que já precisam existir ali. */
  gente?: number;
  lugares?: Tc[];
  /** Quem está fazendo isto tem mais chance de ter a ideia. */
  fazendo: Acao[];
  /** "Ela ...": como a ideia veio. */
  motivo: string;
  fala: string;
  provas: Prova[];
  erros: [deu: string, conserto: string][];
  certo: string;
  /** O que se ergue logo depois de entender como. */
  obra?: Tc;
  /** Outras palavras para achar quem sabe. */
  busca: string;
  /** Ideia pronta para plantar, e palavras que levam a ela. */
  ideia: [texto: string, palavras: string];
  efeitos: Efeitos;
}

/** O que muda num povo em que todos conhecem isto (some conforme menos gente sabe). */
export interface Efeitos {
  /** A mesma terra alimenta tantas vezes mais. */
  comida?: number;
  /** Parte das doenças e das mortes de criança e de parto que deixa de acontecer. */
  saude?: number;
  /** Quanta gente a mais consegue viver junta, em vezes. */
  cidade?: number;
  /** Vantagem na guerra. */
  guerra?: number;
  /** O que se sabe passa mais depressa. */
  ensino?: number;
  /** Cada casal quer menos filhos. */
  filhos?: number;
}

const com = (jeito: Jeito, a: M, b: M | -1 = -1): Prova => ({ jeito, a, b });

export const INVENCOES: Invencao[] = [
  {
    k: K.Escrita,
    ref: 'Escrita',
    alvo: 'a escrita',
    nome: 'Escrita',
    requer: [K.Ceramica, K.Pintura],
    dificuldade: 0.9,
    raro: 0.78e-5,
    gente: 25,
    fazendo: [Acao.Contar, Acao.Negociar, Acao.PintarCaverna, Acao.DarAula, Acao.FazerBem],
    motivo: 'riscou no barro um desenho para cada coisa, e outra pessoa entendeu',
    fala: 'Se cada risco for sempre a mesma coisa, o barro lembra por mim!',
    provas: [com(Jeito.Bater, M.Barro, M.Galho), com(Jeito.Bater, M.Barro, M.Osso)],
    erros: [
      ['Só eu entendi os riscos.', 'Vou combinar com os outros o que cada um quer dizer.'],
      ['Eram desenhos demais para lembrar.', 'Vou usar poucos riscos, e repetir.'],
    ],
    certo: 'Poucos sinais, sempre iguais: quem não estava aqui consegue saber o que eu disse.',
    obra: Tc.Escola,
    busca: 'escrever, ler, escriba, letra, letras',
    ideia: ['Riscar sinais no barro para guardar o que se diz', 'escrever ler letras escrita'],
    efeitos: { ensino: 0.8, cidade: 0.25 },
  },
  {
    k: K.Numeros,
    ref: 'Numeros',
    alvo: 'as contas',
    nome: 'Contas e medidas',
    requer: [K.Escrita],
    dificuldade: 0.9,
    raro: 1e-5,
    gente: 25,
    fazendo: [Acao.Negociar, Acao.IrAFeira, Acao.Trocar, Acao.Construir, Acao.GuardarComida],
    motivo: 'mediu a mesma coisa duas vezes com a mesma corda e anotou',
    fala: 'Com uma corda de nós iguais, eu sei o tamanho antes de cortar!',
    provas: [com(Jeito.Amarrar, M.Fibra, M.Fibra), com(Jeito.Bater, M.Barro, M.Osso)],
    erros: [
      ['Medi com o passo, e o passo dos outros é maior.', 'Vou usar a mesma corda para todos.'],
      ['Perdi a conta no meio.', 'Vou juntar de dez em dez.'],
    ],
    certo: 'De dez em dez e com a mesma medida, a conta fecha para todo mundo.',
    obra: Tc.Mercado,
    busca: 'contar, medir, número, números, matemática, contador, contadora',
    ideia: ['Contar de dez em dez e medir tudo com a mesma corda', 'numeros contas medir matematica'],
    efeitos: { ensino: 0.2, cidade: 0.3 },
  },
  {
    k: K.Ferro,
    ref: 'Ferro',
    alvo: 'o ferro',
    nome: 'Ferro',
    requer: [K.Cobre],
    dificuldade: 0.95,
    raro: 0.91e-5,
    lugares: [Tc.Forno],
    fazendo: [Acao.Fundir, Acao.FazerFerramenta, Acao.FazerBem],
    motivo: 'esquentou pedra vermelha até ela virar uma massa que se bate',
    fala: 'A pedra vermelha não derrete como o cobre... mas batida em brasa, ela obedece!',
    provas: [com(Jeito.Fogo, M.Ocre)],
    erros: [
      ['Só saiu uma pedra preta cheia de buracos.', 'Vou bater nela ainda em brasa, para soltar a sujeira.'],
      ['O calor não chegou.', 'Vou usar o dobro de carvão e soprar sem parar.'],
      ['Partiu quando bati fria.', 'Vou esquentar de novo a cada pancada.'],
    ],
    certo: 'Muito carvão, sopro e martelo em brasa: a pedra vermelha dá um metal duro.',
    obra: Tc.Ferraria,
    busca: 'ferro, ferreiro, ferreira, forjar',
    ideia: ['Bater a pedra vermelha em brasa até virar ferro', 'ferro ferreiro metal ferraria'],
    efeitos: { comida: 0.2, cidade: 0.15, guerra: 0.5 },
  },
  {
    k: K.Estrada,
    ref: 'Estrada',
    alvo: 'a estrada',
    nome: 'Estrada',
    requer: [K.Roda],
    dificuldade: 0.85,
    raro: 1.3e-5,
    gente: 20,
    fazendo: [Acao.Trocar, Acao.IrAFeira, Acao.Juntar, Acao.Migrar],
    motivo: 'cansou de atolar o carrinho e forrou o caminho de pedra',
    fala: 'Se o chão for firme até lá, a roda não atola nunca mais!',
    provas: [com(Jeito.Bater, M.Pedra, M.Pedra), com(Jeito.Misturar, M.Barro, M.Pedra)],
    erros: [
      ['As pedras afundaram na lama.', 'Vou cavar e pôr cascalho embaixo.'],
      ['A água ficou parada em cima.', 'Vou deixar o meio mais alto que as beiras.'],
    ],
    certo: 'Cascalho embaixo, pedra em cima e o meio mais alto: o caminho aguenta a chuva e o peso.',
    busca: 'estrada, caminho, rua',
    ideia: ['Forrar de pedra o caminho até o povo vizinho', 'estrada caminho rua pedra'],
    efeitos: { comida: 0.12, cidade: 0.5 },
  },
  {
    k: K.Muralha,
    ref: 'Muralha',
    alvo: 'a muralha',
    nome: 'Muralha',
    requer: [K.Casa, K.Machado],
    dificuldade: 0.82,
    raro: 1.2e-5,
    gente: 40,
    fazendo: [Acao.Guerrear, Acao.Atacar, Acao.Proteger, Acao.Construir],
    motivo: 'viu a cerca queimar e quis pedra em volta da aldeia',
    fala: 'Cerca queima. Pedra empilhada, da altura de dois homens, não.',
    provas: [com(Jeito.Misturar, M.Barro, M.Pedra), com(Jeito.Bater, M.Pedra, M.Pedra)],
    erros: [
      ['Alta e fina, ela tombou.', 'Vou fazer o pé bem mais largo que o topo.'],
      ['A chuva cavou por baixo.', 'Vou começar de um buraco, com as pedras maiores.'],
    ],
    certo: 'Larga embaixo e com o pé enterrado, a parede de pedra não cai.',
    obra: Tc.Muralha,
    busca: 'muralha, muro, defender',
    ideia: ['Erguer um muro de pedra em volta da aldeia', 'muralha muro defesa pedra'],
    efeitos: { cidade: 0.35, guerra: 0.4 },
  },
  {
    k: K.Vela,
    ref: 'Vela',
    alvo: 'a vela do barco',
    nome: 'Vela',
    requer: [K.Canoa, K.Tear],
    dificuldade: 0.86,
    raro: 1.6e-5,
    fazendo: [Acao.Pescar, Acao.Tecer],
    motivo: 'abriu um pano na canoa e o vento a levou',
    fala: 'O vento empurra o pano, e o pano puxa a canoa!',
    provas: [com(Jeito.Amarrar, M.Galho, M.Tecido), com(Jeito.Amarrar, M.Galho, M.Pele)],
    erros: [
      ['O vento virou a canoa.', 'Vou alargar o casco e baixar o pano.'],
      ['Só andei para onde o vento queria.', 'Vou deixar o pano girar no mastro.'],
    ],
    certo: 'Casco largo e pano que gira: o vento rema por mim.',
    obra: Tc.Veleiro,
    busca: 'vela, veleiro, navegar, marinheiro, marinheira',
    ideia: ['Abrir um pano no barco para o vento empurrar', 'vela veleiro barco navegar vento'],
    efeitos: { comida: 0.1, cidade: 0.1 },
  },
  {
    k: K.Moinho,
    ref: 'Moinho',
    alvo: 'o moinho',
    nome: 'Moinho',
    requer: [K.Moer, K.Roda, K.Tear],
    dificuldade: 0.92,
    raro: 0.91e-5,
    gente: 30,
    fazendo: [Acao.Moer, Acao.Juntar, Acao.Tecer],
    motivo: 'viu o vento girar um pano preso numa roda e pensou na pedra de moer',
    fala: 'Se o vento gira a roda, a roda pode girar a pedra... e ninguém mais se ajoelha!',
    provas: [com(Jeito.Amarrar, M.Galho, M.Tecido), com(Jeito.Amarrar, M.Tronco, M.Galho)],
    erros: [
      ['As pás giraram e a pedra ficou parada.', 'Vou prender dentes de madeira numa roda e na outra.'],
      ['O vento mudou de lado e ela parou.', 'Vou virar as pás inclinadas, todas para o mesmo lado.'],
    ],
    certo: 'Pás inclinadas, duas rodas de dentes e a pedra gira sozinha o dia inteiro.',
    obra: Tc.Moinho,
    busca: 'moinho, moleiro, moleira',
    ideia: ['Fazer o vento girar a pedra de moer', 'moinho vento moer farinha'],
    efeitos: { comida: 0.2, cidade: 0.4 },
  },
  {
    k: K.Templo,
    ref: 'Templo',
    alvo: 'o templo',
    nome: 'Templo',
    requer: [K.Ritual, K.Casa],
    dificuldade: 0.85,
    raro: 1.2e-5,
    gente: 30,
    fazendo: [Acao.Ritual, Acao.Enterrar, Acao.Construir],
    motivo: 'quis um lugar para rezar que durasse mais que uma vida',
    fala: 'Uma casa que não é de ninguém, só do que está acima da gente.',
    provas: [com(Jeito.Bater, M.Pedra, M.Pedra)],
    erros: [
      ['A pedra de cima partiu no meio.', 'Vou pôr as colunas mais juntas.'],
      ['Uma coluna afundou e tudo entortou.', 'Vou fazer uma base de degraus.'],
    ],
    certo: 'Uma base de degraus, colunas juntas e pedra por cima: vai durar mais que nós.',
    obra: Tc.Templo,
    busca: 'templo, sacerdote, sacerdotisa',
    ideia: ['Erguer uma casa de pedra só para rezar', 'templo igreja rezar altar'],
    efeitos: { cidade: 0.3 },
  },
  {
    k: K.Sobrado,
    ref: 'Sobrado',
    alvo: 'as casas de dois andares',
    nome: 'Casa de dois andares',
    requer: [K.Tijolo, K.Numeros],
    dificuldade: 0.86,
    raro: 1.6e-5,
    gente: 45,
    fazendo: [Acao.Construir, Acao.Fundir],
    motivo: 'não achou mais chão livre e subiu a casa para cima',
    fala: 'Não cabe mais do lado. E se a gente morar em cima?',
    provas: [com(Jeito.Misturar, M.Tijolo, M.Barro), com(Jeito.Amarrar, M.Tronco, M.Tronco)],
    erros: [
      ['O chão de cima cedeu.', 'Vou pôr as vigas mais perto uma da outra.'],
      ['A parede abriu com o peso.', 'Vou cruzar os tijolos e engrossar embaixo.'],
    ],
    certo: 'Vigas juntas e parede grossa embaixo: dá para morar um em cima do outro.',
    obra: Tc.Sobrado,
    busca: 'sobrado, pedreiro de sobrado, mestre de obras',
    ideia: ['Morar um em cima do outro, numa casa de dois andares', 'sobrado andar casa alta'],
    efeitos: { cidade: 0.7 },
  },
  {
    k: K.Fonte,
    ref: 'Fonte',
    alvo: 'a água encanada',
    nome: 'Água encanada',
    requer: [K.Poco, K.Tijolo, K.Numeros],
    dificuldade: 0.9,
    raro: 1.3e-5,
    gente: 45,
    fazendo: [Acao.Beber, Acao.Regar, Acao.Construir],
    motivo: 'viu a água descer sozinha por uma calha e quis que ela chegasse na praça',
    fala: 'A água só desce. Se eu fizer o caminho descer um pouquinho o tempo todo, ela vem até aqui.',
    provas: [com(Jeito.Agua, M.Tijolo), com(Jeito.Misturar, M.Barro, M.Tijolo)],
    erros: [
      ['A água vazou toda no caminho.', 'Vou alisar a calha por dentro.'],
      ['Ela parou no meio e apodreceu.', 'Vou medir a descida com corda e nível.'],
    ],
    certo: 'Calha lisa e uma descida leve o caminho todo: a água limpa chega sozinha.',
    obra: Tc.Fonte,
    busca: 'água encanada, fonte, encanador, encanadora, aqueduto',
    ideia: ['Trazer a água do rio por uma calha até a praça', 'aqueduto fonte agua encanada'],
    efeitos: { saude: 0.25, cidade: 0.6 },
  },
  {
    k: K.Ervas,
    ref: 'Ervas',
    alvo: 'os remédios',
    nome: 'Remédio de ervas',
    requer: [K.Ceramica],
    dificuldade: 0.8,
    raro: 1.3e-5,
    fazendo: [Acao.CuidarFilho, Acao.Coletar, Acao.Descansar, Acao.Enterrar],
    motivo: 'deu uma folha amarga a quem tinha febre, e a febre passou',
    fala: 'O bicho doente come essa folha... e se ela servir para a gente?',
    provas: [com(Jeito.Agua, M.Folha), com(Jeito.Misturar, M.Folha, M.Resina)],
    erros: [
      ['Piorou: era a folha errada.', 'Vou provar pouquinho, uma de cada vez.'],
      ['Não fez nada.', 'Vou ferver em vez de dar crua.'],
    ],
    certo: 'Fervida e em pouca quantidade, a folha amarga baixa a febre.',
    obra: Tc.CasaDeCura,
    busca: 'remédio, erva, ervas, curar, curandeiro, curandeira',
    ideia: ['Ferver folhas amargas para dar a quem tem febre', 'remedio ervas curar doenca febre'],
    efeitos: { saude: 0.2 },
  },
];

const DE_K = new Map<number, Invencao>(INVENCOES.map((v) => [v.k, v]));
export const invencaoDe = (k: number): Invencao | undefined => DE_K.get(k);

/** Soma dos efeitos no povo, dada a parte da gente (0 a 1) que sabe cada coisa. */
export function efeitosDoSaber(parte: (k: number) => number): Required<Efeitos> {
  const e = { comida: 1, saude: 0, cidade: 1, guerra: 1, ensino: 1, filhos: 0 };
  for (const { k, efeitos: v } of INVENCOES) {
    // Não é preciso que todos saibam fazer para que todos vivam disso.
    const f = Math.min(1, parte(k) * 2.5);
    if (!f) continue;
    e.comida *= 1 + (v.comida ?? 0) * f;
    e.cidade *= 1 + (v.cidade ?? 0) * f;
    e.guerra *= 1 + (v.guerra ?? 0) * f;
    e.ensino *= 1 + (v.ensino ?? 0) * f;
    e.saude = 1 - (1 - e.saude) * (1 - (v.saude ?? 0) * f);
    e.filhos = 1 - (1 - e.filhos) * (1 - (v.filhos ?? 0) * f);
  }
  return e;
}
