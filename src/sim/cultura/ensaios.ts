/**
 * Do dizer ao fazer. Quando Deus dá uma ideia, a pessoa não sai sabendo: ela precisa tentar com as
 * próprias mãos. Aqui está o que cada invenção pede, como costuma dar errado e o que cada erro ensina.
 */
import { M } from '../../shared/materiais';
import type { Invento } from '../../shared/ordens';
import { TipoConstrucao } from '../mundo/construcoes';
import { CONHECIMENTOS, K } from './conhecimentos';
import { Jeito, type Prova } from './experimentos';

/** O que deu errado, e o que a pessoa decide mudar por causa disso. */
export type Erro = [deu: string, conserto: string];

export interface Ensaio {
  /** Jeitos de tentar, do preferido ao que serve se faltar material. */
  provas: Prova[];
  erros: Erro[];
  certo: string;
}

const com = (jeito: Jeito, a: M, b: M | -1 = -1): Prova => ({ jeito, a, b });

export const ENSAIOS: Partial<Record<K, Ensaio>> = {
  [K.Fogo]: {
    provas: [
      com(Jeito.Bater, M.Pedra, M.Silex),
      com(Jeito.Bater, M.Galho, M.Galho),
      com(Jeito.Bater, M.Pedra, M.Pedra),
    ],
    erros: [
      ['Saiu fumaça, mas nada pegou fogo.', 'Preciso de palha bem seca embaixo.'],
      ['Pegou na palha e apagou na hora.', 'Vou soprar devagar e proteger do vento.'],
      ['A chama morreu quando pus o galho grosso.', 'Primeiro os gravetos finos, depois os grossos.'],
    ],
    certo: 'Pegou! Com palha seca, sopro e graveto fino, o fogo fica.',
  },
  [K.Ferramenta]: {
    provas: [com(Jeito.Bater, M.Pedra, M.Silex), com(Jeito.Bater, M.Pedra, M.Pedra)],
    erros: [
      ['A pedra partiu ao meio e não ficou com corte.', 'Vou bater só na beirada.'],
      ['A lasca saiu fina demais e quebrou.', 'Vou bater mais inclinado, com menos força.'],
    ],
    certo: 'Batendo na beirada, a pedra solta uma lasca que corta.',
  },
  [K.Lanca]: {
    provas: [
      com(Jeito.Amarrar, M.Galho, M.Silex),
      com(Jeito.Amarrar, M.Galho, M.Osso),
      com(Jeito.Amarrar, M.Galho, M.Pedra),
    ],
    erros: [
      ['A ponta caiu no primeiro golpe.', 'Vou abrir uma fenda no pau para encaixar a ponta.'],
      ['O pau rachou onde eu amarrei.', 'Vou dar mais voltas antes de apertar.'],
    ],
    certo: 'Encaixada na fenda e bem amarrada, a ponta fura e não cai.',
  },
  [K.Armadilha]: {
    provas: [com(Jeito.Amarrar, M.Galho, M.Fibra), com(Jeito.Amarrar, M.Galho, M.Folha)],
    erros: [
      ['O bicho viu o laço e deu a volta.', 'Vou esconder o laço com folhas.'],
      ['O laço fechou, mas o bicho arrebentou o cipó.', 'Vou trançar dois cipós.'],
      ['O laço fechou cedo demais.', 'Vou deixar o galho menos esticado.'],
    ],
    certo: 'Escondido no caminho dos bichos, o laço fecha e segura.',
  },
  [K.Pesca]: {
    provas: [com(Jeito.Agua, M.Galho), com(Jeito.Agua, M.Osso)],
    erros: [
      ['Espetei a água e o peixe já tinha ido.', 'Vou ficar sem me mexer até ele chegar perto.'],
      ['Errei: o peixe não está onde parece.', 'Vou mirar um pouco abaixo dele.'],
    ],
    certo: 'Quieto na beira e mirando mais baixo, o peixe vem na ponta.',
  },
  [K.Cesto]: {
    provas: [com(Jeito.Amarrar, M.Palha, M.Fibra), com(Jeito.Amarrar, M.Fibra, M.Fibra)],
    erros: [
      ['A trama se desfez quando levantei.', 'Vou passar um fio por cima e o outro por baixo.'],
      ['O fundo abriu com o peso.', 'Vou começar pelo fundo, com fio dobrado.'],
    ],
    certo: 'Trançado desde o fundo, ele segura tudo o que eu ponho.',
  },
  [K.Abrigo]: {
    provas: [com(Jeito.Amarrar, M.Galho, M.Galho)],
    erros: [
      ['Os galhos caíram com o primeiro vento.', 'Vou fincar as pontas no chão.'],
      ['Ficou em pé, mas passa vento por todo lado.', 'Vou cobrir com folha e palha.'],
    ],
    certo: 'Fincado no chão e amarrado no alto, fica em pé e segura o vento.',
  },
  [K.Cabana]: {
    provas: [com(Jeito.Amarrar, M.Tronco, M.Fibra), com(Jeito.Amarrar, M.Tronco, M.Galho)],
    erros: [
      ['Os troncos tombaram para o lado.', 'Vou enterrar o pé de cada um.'],
      ['O teto pesou e abriu as paredes.', 'Vou amarrar uma trave de um lado ao outro.'],
    ],
    certo: 'Com o pé enterrado e a trave no alto, a parede não abre.',
  },
  [K.Roupa]: {
    provas: [com(Jeito.Amarrar, M.Pele, M.Osso), com(Jeito.Amarrar, M.Pele, M.Fibra)],
    erros: [
      ['A pele secou dura e rachou.', 'Vou raspar a gordura e amaciar antes.'],
      ['Rasgou onde eu furei.', 'Vou fazer furos menores, longe da beirada.'],
    ],
    certo: 'Raspada, macia e costurada, a pele veste e esquenta.',
  },
  [K.Pintura]: {
    provas: [com(Jeito.Misturar, M.Ocre, M.Barro), com(Jeito.Misturar, M.Barro, M.Carvao)],
    erros: [
      ['A cor escorreu e sumiu.', 'Vou pôr menos água.'],
      ['Secou e caiu em pó.', 'Vou misturar com gordura para grudar.'],
    ],
    certo: 'Grossa e com gordura, a tinta fica na pedra.',
  },
  [K.Musica]: {
    provas: [com(Jeito.Bater, M.Galho, M.Osso), com(Jeito.Bater, M.Galho, M.Galho)],
    erros: [
      ['Só fez barulho.', 'Vou bater sempre no mesmo tempo.'],
      ['Cada um foi para um lado.', 'Vou marcar com o pé para os outros seguirem.'],
    ],
    certo: 'Batendo sempre no mesmo tempo, dá vontade de cantar junto.',
  },
  [K.Arco]: {
    provas: [com(Jeito.Amarrar, M.Galho, M.Fibra)],
    erros: [
      ['O galho quebrou quando puxei.', 'Vou usar um galho verde, que dobra.'],
      ['A vara voou torta e caiu perto.', 'Vou pôr uma pena atrás e uma ponta na frente.'],
      ['O cipó arrebentou.', 'Vou torcer vários fios num só.'],
    ],
    certo: 'Galho verde, fio torcido e vara reta: acerta de longe.',
  },
  [K.Ceramica]: {
    provas: [com(Jeito.Fogo, M.Barro)],
    erros: [
      ['O pote estourou no fogo.', 'Vou deixar secar na sombra antes.'],
      ['Rachou de cima a baixo.', 'Vou misturar um pouco de areia no barro.'],
      ['Ficou mole por dentro e se desfez.', 'Vou deixar no fogo a noite toda.'],
    ],
    certo: 'Seco na sombra e queimado devagar, o pote não racha mais.',
  },
  [K.Casa]: {
    provas: [com(Jeito.Misturar, M.Barro, M.Palha)],
    erros: [
      ['O barro rachou todo quando secou.', 'Vou pôr mais palha na mistura.'],
      ['A chuva levou a parede.', 'Vou fazer o telhado passar da parede.'],
    ],
    certo: 'Barro com bastante palha seca firme, e a parede aguenta.',
  },
  [K.Celeiro]: {
    provas: [com(Jeito.Amarrar, M.Tronco, M.Galho), com(Jeito.Amarrar, M.Tronco, M.Fibra)],
    erros: [
      ['Os ratos subiram e comeram tudo.', 'Vou erguer do chão, em cima de estacas.'],
      ['A comida mofou lá dentro.', 'Vou deixar frestas para o ar passar.'],
    ],
    certo: 'No alto e com ar passando, a comida não estraga.',
  },
  [K.Cola]: {
    provas: [com(Jeito.Fogo, M.Resina)],
    erros: [
      ['A resina pegou fogo.', 'Vou esquentar longe da chama, só na brasa.'],
      ['Secou e quebrou como casca de ovo.', 'Vou misturar pó de carvão.'],
    ],
    certo: 'Derretida na brasa com pó de carvão, ela gruda e não quebra.',
  },
  [K.Machado]: {
    provas: [com(Jeito.Amarrar, M.Galho, M.Silex), com(Jeito.Amarrar, M.Galho, M.Pedra)],
    erros: [
      ['A pedra voou longe na primeira batida.', 'Vou cruzar o cipó por cima da pedra.'],
      ['O cabo partiu.', 'Vou usar um galho mais grosso.'],
    ],
    certo: 'Com cabo grosso e nó cruzado, bate forte e a pedra não solta.',
  },
  [K.Jangada]: {
    provas: [com(Jeito.Amarrar, M.Tronco, M.Fibra), com(Jeito.Agua, M.Tronco)],
    erros: [
      ['Sozinho, o tronco rola e me derruba.', 'Vou pôr vários, um do lado do outro.'],
      ['O nó afrouxou na água e os troncos se separaram.', 'Vou amarrar nas duas pontas.'],
      ['Ela torce toda quando eu piso.', 'Vou prender umas varas atravessadas.'],
    ],
    certo: 'Amarrados nas duas pontas, com varas por cima, os troncos aguentam gente.',
  },
  [K.Forno]: {
    provas: [com(Jeito.Misturar, M.Barro, M.Pedra), com(Jeito.Misturar, M.Barro, M.Palha)],
    erros: [
      ['A parede desabou ainda molhada.', 'Vou subir um pouco por dia.'],
      ['O fogo morreu lá dentro.', 'Vou abrir uma boca embaixo e um furo em cima.'],
      ['Rachou com o calor.', 'Vou acender um fogo fraco primeiro, para secar.'],
    ],
    certo: 'Com boca embaixo e furo em cima, o fogo puxa e esquenta muito mais.',
  },
  [K.Cobre]: {
    provas: [com(Jeito.Fogo, M.Malaquita)],
    erros: [
      ['A pedra só ficou preta.', 'Vou quebrar em pedaços pequenos.'],
      ['Umas gotas brilharam e sumiram na cinza.', 'Vou pôr carvão por cima e por baixo.'],
      ['Quase! Faltou calor.', 'Vou soprar o fogo por um canudo, sem parar.'],
    ],
    certo: 'Com carvão e sopro, a pedra verde solta um metal que brilha.',
  },
};

/** Ideias do convívio: basta entender, não há o que montar. */
export const SO_ENTENDER: number[] = [K.Enterro, K.Ritual];
/** Estas se aprendem no campo, com a planta crescendo ou o bicho preso. */
export const NO_CAMPO: number[] = [K.Agricultura, K.Domesticacao];

/** O que se ergue logo depois de entender como. */
export const OBRA_DE: Partial<Record<K, TipoConstrucao>> = {
  [K.Abrigo]: TipoConstrucao.Abrigo,
  [K.Cabana]: TipoConstrucao.Cabana,
  [K.Casa]: TipoConstrucao.Casa,
  [K.Celeiro]: TipoConstrucao.Celeiro,
  [K.Jangada]: TipoConstrucao.Jangada,
  [K.Forno]: TipoConstrucao.Forno,
};

/** O que precisa aprender primeiro para chegar em `k` (pode ser o próprio `k`), ou -1 se já sabe. */
export function proximaMeta(sabe: (k: number) => boolean, k: number): number {
  if (sabe(k)) return -1;
  for (const r of CONHECIMENTOS[k].requer) {
    const m = proximaMeta(sabe, r);
    if (m >= 0) return m;
  }
  return k;
}

/** Uma coisa que o jogo não conhece, contada por quem julgou a frase. */
export const ensaioDoInvento = (v: Invento): Ensaio => ({
  provas: [{ jeito: v.jeito, a: v.a, b: v.b }],
  erros: v.erros,
  certo: v.certo,
});
