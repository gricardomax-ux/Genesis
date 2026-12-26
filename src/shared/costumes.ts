/**
 * Os costumes que um povo pode inventar para conviver: trocar, dever, viver de um ofício, ensinar junto.
 * Nenhum vem pronto. Alguém tenta porque a situação pediu e porque é do jeito dela; se dá certo e os
 * outros copiam, vira costume. Pode nunca nascer, ser recusado ou se perder.
 */
import { T } from '../sim/pessoas/tracos';

/** A ordem vale nos mundos salvos: costumes novos entram no fim. */
export const enum Co {
  Presente,
  Troca,
  Fiado,
  Marca,
  Meu,
  Heranca,
  Oficio,
  Aprendiz,
  Feira,
  Dinheiro,
  Historias,
  Escola,
  Festa,
  Casamento,
  Conselho,
  Mercador,
  Moeda,
}
export const N_COSTUMES = 17;
/** Na linha do tempo, um costume é anotado como BASE_COSTUME + costume. */
export const BASE_COSTUME = 100;

export interface DefCostume {
  nome: string;
  /** Costumes que precisam existir antes entre quem tenta. */
  requer: Co[];
  /** Quem tende a começar e quem tende a resistir. */
  puxa: T[];
  freia: T[];
  /** Por que alguém recusa, em primeira pessoa. */
  recusa: string;
}

export const COSTUMES: DefCostume[] = [
  {
    nome: 'Dar presentes',
    requer: [],
    puxa: [T.Amabilidade, T.Empatia],
    freia: [T.Egoismo, T.Ganancia],
    recusa: 'O que é meu eu não dou a ninguém.',
  },
  {
    nome: 'Trocar uma coisa por outra',
    requer: [Co.Presente],
    puxa: [T.Abertura, T.Extroversao],
    freia: [T.Egoismo, T.Desconfianca],
    recusa: 'Prefiro fazer o que preciso a depender dos outros.',
  },
  {
    nome: 'Levar agora e pagar depois',
    requer: [Co.Troca],
    puxa: [T.Lealdade, T.Paciencia],
    freia: [T.Desconfianca, T.Ganancia],
    recusa: 'Promessa não enche a barriga de ninguém.',
  },
  {
    nome: 'Riscar o que cada um deve',
    requer: [Co.Fiado],
    puxa: [T.Conscienciosidade, T.Desconfianca],
    freia: [T.Preguica, T.Impulsividade],
    recusa: 'Ficar riscando osso por causa de dívida? Não eu.',
  },
  {
    nome: 'Cada um com o que é seu',
    requer: [],
    puxa: [T.Egoismo, T.Ganancia],
    freia: [T.Empatia, T.Lealdade],
    recusa: 'A terra e a comida são de todos.',
  },
  {
    nome: 'Deixar as coisas para os filhos',
    requer: [Co.Meu],
    puxa: [T.Lealdade, T.Tradicao],
    freia: [T.Inveja, T.Desconfianca],
    recusa: 'O que é de quem morreu vai com quem morreu.',
  },
  {
    nome: 'Viver de um ofício',
    requer: [Co.Troca],
    puxa: [T.Criatividade, T.Ambicao],
    freia: [T.Conformismo, T.Impulsividade],
    recusa: 'Quem não busca a própria comida um dia passa fome.',
  },
  {
    nome: 'Ter um aprendiz',
    requer: [Co.Oficio],
    puxa: [T.Paciencia, T.Curiosidade],
    freia: [T.Egoismo, T.Desconfianca],
    recusa: 'O que eu sei fazer, guardo para mim.',
  },
  {
    nome: 'Dia de feira',
    requer: [Co.Troca],
    puxa: [T.Extroversao, T.Ambicao],
    freia: [T.Desconfianca, T.Neuroticismo],
    recusa: 'Gente demais, de povo demais, num lugar só.',
  },
  {
    nome: 'Pagar com algo que todos aceitam',
    requer: [Co.Troca, Co.Feira],
    puxa: [T.Conformismo, T.Inteligencia],
    freia: [T.Teimosia, T.Desconfianca],
    recusa: 'Isso não se come. Só troco por coisa que serve.',
  },
  {
    nome: 'Contar histórias',
    requer: [],
    puxa: [T.Extroversao, T.Criatividade],
    freia: [T.Preguica, T.Neuroticismo],
    recusa: 'De noite eu quero é silêncio.',
  },
  {
    nome: 'Ensinar as crianças juntas',
    requer: [Co.Historias, Co.Aprendiz],
    puxa: [T.Paciencia, T.Amabilidade],
    freia: [T.Egoismo, T.Tradicao],
    recusa: 'Criança aprende com os pais, como sempre foi.',
  },
  {
    nome: 'Festa num dia certo do ano',
    requer: [Co.Historias],
    puxa: [T.Extroversao, T.Tradicao],
    freia: [T.Neuroticismo, T.Preguica],
    recusa: 'Barulho a noite inteira, e no outro dia ninguém trabalha.',
  },
  {
    nome: 'Casar na frente de todos',
    requer: [Co.Presente],
    puxa: [T.Lealdade, T.Tradicao],
    freia: [T.Impulsividade, T.Desconfianca],
    recusa: 'Com quem eu vivo é assunto meu.',
  },
  {
    nome: 'Decidir as coisas em conselho',
    requer: [Co.Historias],
    puxa: [T.Paciencia, T.Inteligencia],
    freia: [T.Impulsividade, T.Narcisismo],
    recusa: 'Muita conversa. Alguém manda e pronto.',
  },
  {
    nome: 'Viver de levar coisas de um povo a outro',
    requer: [Co.Troca, Co.Feira],
    puxa: [T.Ambicao, T.Abertura],
    freia: [T.Conformismo, T.Neuroticismo],
    recusa: 'Lugar de gente é em casa, não na estrada.',
  },
  {
    nome: 'Fazer moedas de metal',
    requer: [Co.Dinheiro],
    puxa: [T.Inteligencia, T.Ambicao],
    freia: [T.Tradicao, T.Desconfianca],
    recusa: 'Prefiro as contas de sempre. Essas aí eu não sei quanto valem.',
  },
];

/** O que uma pessoa faz com as mãos para si e, se for do jeito dela, para os outros. */
export const enum Bem {
  Ferramenta,
  Pote,
  Cesto,
  Roupa,
  Cobre,
  /** Enfeite de concha, osso ou pedra; pode virar dinheiro. */
  Contas,
  /** Não se fabrica, mas é o que mais se troca. */
  Comida,
}
/** Os que se guardam prontos, à espera de quem queira. */
export const N_PRONTOS = 5;
export const N_FEITOS = 6;

export interface DefBem {
  um: string;
  varios: string;
  /** Como se chama quem vive de fazer isso (ela, ele). */
  oficio: [string, string];
  /** Quanto vale, em pontos de comida. */
  vale: number;
  /** Anos que dura um bem feito. */
  dura: number;
  /** Segundos de trabalho. */
  tempo: number;
}
export const BENS: DefBem[] = [
  {
    um: 'uma ferramenta',
    varios: 'ferramentas',
    oficio: ['Fazedora de ferramentas', 'Fazedor de ferramentas'],
    vale: 30,
    dura: 1.2,
    tempo: 40,
  },
  { um: 'um pote', varios: 'potes', oficio: ['Oleira', 'Oleiro'], vale: 40, dura: 2.5, tempo: 75 },
  { um: 'um cesto', varios: 'cestos', oficio: ['Cesteira', 'Cesteiro'], vale: 25, dura: 1.5, tempo: 70 },
  {
    um: 'uma roupa',
    varios: 'roupas',
    oficio: ['Costureira', 'Costureiro'],
    vale: 50,
    dura: 2.5,
    tempo: 100,
  },
  {
    um: 'uma lâmina de cobre',
    varios: 'lâminas de cobre',
    oficio: ['Trabalha o cobre', 'Trabalha o cobre'],
    vale: 80,
    dura: 6,
    tempo: 75,
  },
  {
    um: 'uma conta',
    varios: 'contas',
    oficio: ['Fazedora de contas', 'Fazedor de contas'],
    vale: 8,
    dura: 0,
    tempo: 45,
  },
  { um: 'comida', varios: 'comida', oficio: ['', ''], vale: 1, dura: 0, tempo: 0 },
];

/** De que são as contas de um povo (guardado no grupo). */
export const CONTAS: { uma: string; varias: string }[] = [
  { uma: 'conta de osso', varias: 'contas de osso' },
  { uma: 'concha', varias: 'conchas' },
  { uma: 'conta de pedra verde', varias: 'contas de pedra verde' },
  { uma: 'moeda de cobre', varias: 'moedas de cobre' },
];

/** Em CONTAS, as de metal. */
export const DE_METAL = 3;

/** O que um povo sabe fazer, dito como ofício. */
export const nomeDoOficio = (b: number, mulher: boolean): string => BENS[b].oficio[mulher ? 0 : 1];
