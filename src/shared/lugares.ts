/**
 * Lugares de trabalho e construções da escrita em diante: o que pedem, quantos um povo quer ter e o que
 * se faz neles. A simulação completa, os povos distantes, o cartão e a tela leem daqui.
 */
import { K } from '../sim/cultura/saberes';
import { Anim } from './anim';
import { TipoConstrucao as Tc } from './construcoes-tipos';
import { type Etapa, Gesto, M } from './materiais';

/** O que sai de uma tarefa no lugar. */
export type Sai =
  /** Material que vai para o monte, enquanto houver menos de `teto` lá. */
  | { que: 'material'; m: M; n: number; teto: number }
  | { que: 'comida'; n: number }
  /** Quem está em volta aprende algo que quem trabalha sabe. */
  | { que: 'saber' }
  /** Os doentes e feridos do povo melhoram. */
  | { que: 'cura' }
  | { que: 'fe' }
  /** Quem passa por ali fica mais contente. */
  | { que: 'alegria' }
  /** Um pedaço de estrada fica pronto. */
  | { que: 'estrada' };

export interface Trabalho {
  /** O que a pessoa está fazendo: indo e lá. */
  nome: [string, string];
  anim: Anim;
  segundos: number;
  /** O que se gasta do monte a cada vez. */
  gasta: [M, number][];
  sai: Sai;
  /** Quantos trabalham ali ao mesmo tempo. */
  postos: number;
  idade: number;
  /** O quanto atrai (perto de 0,3). */
  nota: number;
  pensa: [indo: string, fazendo: string];
}

export interface Lugar {
  tipo: Tc;
  nome: string;
  /** "a ferraria", "o templo". */
  o: string;
  k: K;
  /** Raio do chão que ocupa (m). */
  raio: number;
  /** Quantos um povo com tanta gente quer ter. */
  quantos: (gente: number) => number;
  receita: Etapa[];
  trabalho?: Trabalho;
  /** Quantos dormem ali. */
  vagas?: number;
  /** Quanto esquenta quem dorme dentro. */
  calor?: number;
  /** Só na beira da água. */
  naAgua?: boolean;
  /** Quem já sabe isto não ergue mais deste: há coisa melhor. */
  ate?: K;
  /** O que o cartão diz dele. */
  sobre: string;
  /** Quanto ocupa em volta, para apoiar no ponto mais baixo do chão (1 = 2,2 m). */
  pe: number;
}

const fase = (fazendo: string, gesto: Gesto, trabalho: number, ...opcoes: [M, number][]): Etapa => ({
  fazendo,
  gesto,
  trabalho,
  opcoes,
});
/** Um para cada `por` pessoas, a partir de `min`, até `max`. */
const um =
  (min: number, por = Infinity, max = 1) =>
  (n: number): number =>
    n < min ? 0 : Math.min(max, 1 + Math.floor((n - min) / por));

export const LUGARES: Lugar[] = [
  {
    tipo: Tc.Ferraria,
    nome: 'ferraria',
    o: 'a ferraria',
    k: K.Ferro,
    raio: 3.4,
    pe: 1,
    quantos: um(14, 160, 4),
    receita: [
      fase('fincando os esteios', Gesto.Fincar, 60, [M.Tronco, 4]),
      fase('assentando a forja', Gesto.Assentar, 90, [M.Pedra, 10]),
      fase('cobrindo o telheiro', Gesto.Cobrir, 60, [M.Palha, 10], [M.Folha, 14]),
      fase('pondo a bigorna no toco', Gesto.Assentar, 30, [M.Pedra, 2]),
    ],
    trabalho: {
      nome: ['Indo para a ferraria', 'Forjando ferro'],
      anim: Anim.Martelar,
      segundos: 46,
      gasta: [
        [M.Ocre, 2],
        [M.Carvao, 2],
      ],
      sai: { que: 'material', m: M.Ferro, n: 1, teto: 10 },
      postos: 2,
      idade: 14,
      nota: 0.42,
      pensa: ['O fogo da forja já deve estar no ponto.', 'Enquanto está vermelho, ele obedece.'],
    },
    sobre: 'Aqui a pedra vermelha vira ferro.',
  },
  {
    tipo: Tc.Escola,
    nome: 'casa de escrita',
    o: 'a casa de escrita',
    k: K.Escrita,
    raio: 4,
    pe: 1.2,
    quantos: um(25, 250, 4),
    receita: [
      fase('assentando a base', Gesto.Assentar, 60, [M.Pedra, 10]),
      fase('subindo as paredes', Gesto.Barrear, 110, [M.Tijolo, 24], [M.Barro, 16]),
      fase('armando o telhado', Gesto.Fincar, 50, [M.Tronco, 4]),
      fase('cobrindo', Gesto.Cobrir, 60, [M.Palha, 14], [M.Folha, 18]),
    ],
    trabalho: {
      nome: ['Indo para a casa de escrita', 'Ensinando a ler e escrever'],
      anim: Anim.Gesticular,
      segundos: 40,
      gasta: [],
      sai: { que: 'saber' },
      postos: 2,
      idade: 16,
      nota: 0.34,
      pensa: ['As crianças já devem estar esperando.', 'Este risco é sempre o mesmo som. Repitam.'],
    },
    sobre: 'Aqui se aprende a ler, e o que se sabe fica guardado.',
  },
  {
    tipo: Tc.Templo,
    nome: 'templo',
    o: 'o templo',
    k: K.Templo,
    raio: 5.2,
    pe: 1.8,
    quantos: um(30, 900, 3),
    receita: [
      fase('fazendo a base de degraus', Gesto.Assentar, 150, [M.Pedra, 26]),
      fase('erguendo as colunas', Gesto.Assentar, 160, [M.Pedra, 20]),
      fase('subindo as paredes de dentro', Gesto.Assentar, 90, [M.Pedra, 10], [M.Tijolo, 20]),
      fase('pondo as pedras do alto', Gesto.Assentar, 120, [M.Pedra, 12]),
    ],
    trabalho: {
      nome: ['Indo ao templo', 'Rezando no templo'],
      anim: Anim.Rezar,
      segundos: 30,
      gasta: [],
      sai: { que: 'fe' },
      postos: 8,
      idade: 10,
      nota: 0.2,
      pensa: ['Preciso de um pouco de silêncio.', 'Aqui dentro até o vento fala baixo.'],
    },
    sobre: 'Um lugar só para rezar, feito para durar mais que quem o fez.',
  },
  {
    tipo: Tc.Moinho,
    nome: 'moinho',
    o: 'o moinho',
    k: K.Moinho,
    raio: 3.4,
    pe: 1.1,
    quantos: um(30, 180, 6),
    receita: [
      fase('subindo a torre de pedra', Gesto.Assentar, 150, [M.Pedra, 22], [M.Tijolo, 40]),
      fase('encaixando as rodas de dentes', Gesto.Entalhar, 120, [M.Tronco, 4]),
      fase('assentando a pedra de moer', Gesto.Assentar, 50, [M.Pedra, 4]),
      fase('armando as pás', Gesto.Fincar, 60, [M.Galho, 8]),
      fase('esticando o pano das pás', Gesto.Trancar, 50, [M.Tecido, 3], [M.Pele, 5]),
    ],
    trabalho: {
      nome: ['Indo para o moinho', 'Cuidando do moinho'],
      anim: Anim.Levar,
      segundos: 36,
      gasta: [],
      sai: { que: 'comida', n: 26 },
      postos: 2,
      idade: 13,
      nota: 0.36,
      pensa: ['O vento está bom hoje.', 'Escuta a pedra girando... e eu nem encosto nela.'],
    },
    sobre: 'O vento gira as pás, e as pás giram a pedra de moer.',
  },
  {
    tipo: Tc.Mercado,
    nome: 'mercado',
    o: 'o mercado',
    k: K.Numeros,
    raio: 4.6,
    pe: 1.2,
    quantos: um(35, 500, 4),
    receita: [
      fase('aplainando o chão', Gesto.Cavar, 40, [M.Pedra, 6]),
      fase('armando as bancas', Gesto.Fincar, 80, [M.Galho, 16]),
      fase('esticando os panos', Gesto.Trancar, 50, [M.Tecido, 4], [M.Pele, 6]),
    ],
    trabalho: {
      nome: ['Indo para o mercado', 'Vendendo no mercado'],
      anim: Anim.Gesticular,
      segundos: 34,
      gasta: [],
      sai: { que: 'alegria' },
      postos: 5,
      idade: 14,
      nota: 0.24,
      pensa: ['Hoje vem gente de fora.', 'Pese de novo, se quiser. A conta está certa.'],
    },
    sobre: 'Quem tem demais encontra quem tem de menos.',
  },
  {
    tipo: Tc.Muralha,
    nome: 'muralha',
    o: 'a muralha',
    k: K.Muralha,
    raio: 0,
    pe: 0,
    quantos: um(40),
    receita: [
      fase('cavando o pé do muro', Gesto.Cavar, 160, [M.Pedra, 16]),
      fase('empilhando as pedras', Gesto.Assentar, 320, [M.Pedra, 44], [M.Tijolo, 90]),
      fase('fechando as ameias e o portão', Gesto.Assentar, 120, [M.Tronco, 5]),
    ],
    sobre: 'Quem quiser entrar à força vai ter de passar por ela.',
  },
  {
    tipo: Tc.Veleiro,
    nome: 'veleiro',
    o: 'o veleiro',
    k: K.Vela,
    raio: 2.6,
    pe: 0.9,
    naAgua: true,
    quantos: um(14, 120, 4),
    receita: [
      fase('armando o casco', Gesto.Fincar, 110, [M.Tronco, 5]),
      fase('vedando com resina', Gesto.Barrear, 50, [M.Resina, 4], [M.Fibra, 8]),
      fase('erguendo o mastro', Gesto.Fincar, 40, [M.Tronco, 1]),
      fase('prendendo a vela', Gesto.Trancar, 40, [M.Tecido, 3], [M.Pele, 5]),
    ],
    sobre: 'Vai longe sem ninguém remar.',
  },
  {
    tipo: Tc.Sobrado,
    nome: 'sobrado',
    o: 'o sobrado',
    k: K.Sobrado,
    raio: 4.2,
    pe: 1.3,
    quantos: (n) => (n < 45 ? 0 : Math.min(36, Math.ceil((n - 30) / 13))),
    vagas: 14,
    calor: 26,
    receita: [
      fase('assentando a base', Gesto.Assentar, 60, [M.Pedra, 12]),
      fase('subindo o primeiro andar', Gesto.Assentar, 120, [M.Tijolo, 32]),
      fase('pondo as vigas do chão de cima', Gesto.Fincar, 60, [M.Tronco, 5]),
      fase('subindo o segundo andar', Gesto.Assentar, 120, [M.Tijolo, 28]),
      fase('armando e cobrindo o telhado', Gesto.Cobrir, 90, [M.Tijolo, 16], [M.Palha, 20]),
    ],
    sobre: 'Duas ou três famílias moram aqui, uma em cima da outra.',
  },
  {
    tipo: Tc.Fonte,
    nome: 'fonte',
    o: 'a fonte',
    k: K.Fonte,
    raio: 2.3,
    pe: 0.8,
    quantos: um(45, 350, 5),
    receita: [
      fase('cavando a calha desde o rio', Gesto.Cavar, 180, [M.Tijolo, 20], [M.Pedra, 14]),
      fase('assentando o tanque', Gesto.Assentar, 90, [M.Pedra, 14]),
      fase('talhando a coluna do meio', Gesto.Entalhar, 70, [M.Pedra, 4]),
    ],
    sobre: 'A água chega do rio por uma calha enterrada. É limpa, e fica no meio de casa.',
  },
  {
    tipo: Tc.CasaDeCura,
    nome: 'casa de cura',
    o: 'a casa de cura',
    k: K.Ervas,
    raio: 3.6,
    pe: 1.1,
    ate: K.Vacina,
    quantos: um(22, 260, 4),
    receita: [
      fase('fincando os esteios', Gesto.Fincar, 50, [M.Tronco, 3], [M.Galho, 10]),
      fase('barreando as paredes', Gesto.Barrear, 90, [M.Barro, 14]),
      fase('cobrindo', Gesto.Cobrir, 60, [M.Palha, 14], [M.Folha, 18]),
      fase('pendurando as ervas', Gesto.Trancar, 25, [M.Folha, 6]),
    ],
    trabalho: {
      nome: ['Indo para a casa de cura', 'Preparando remédio'],
      anim: Anim.Barrear,
      segundos: 38,
      gasta: [],
      sai: { que: 'cura' },
      postos: 2,
      idade: 15,
      nota: 0.3,
      pensa: ['Alguém tossiu a noite inteira.', 'Ferve, coa, deixa amornar. Amargo é que é bom.'],
    },
    sobre: 'Para onde se leva quem adoece.',
  },
  {
    tipo: Tc.Vidraria,
    nome: 'vidraria',
    o: 'a vidraria',
    k: K.Vidro,
    raio: 4,
    pe: 1.2,
    quantos: um(45, 500, 3),
    receita: [
      fase('assentando a base', Gesto.Assentar, 60, [M.Pedra, 8]),
      fase('subindo o forno redondo', Gesto.Assentar, 130, [M.Tijolo, 30]),
      fase('fechando o galpão', Gesto.Fincar, 80, [M.Tronco, 5]),
      fase('cobrindo', Gesto.Cobrir, 60, [M.Tijolo, 12], [M.Palha, 14]),
    ],
    trabalho: {
      nome: ['Indo para a vidraria', 'Soprando vidro'],
      anim: Anim.Beber,
      segundos: 44,
      gasta: [
        [M.Areia, 2],
        [M.Carvao, 1],
      ],
      sai: { que: 'material', m: M.Vidro, n: 1, teto: 10 },
      postos: 2,
      idade: 15,
      nota: 0.36,
      pensa: ['O forno já deve estar branco.', 'Devagar... se eu parar de girar, ele cai.'],
    },
    sobre: 'Aqui a areia vira vidro.',
  },
  {
    tipo: Tc.Papelaria,
    nome: 'casa do papel',
    o: 'a casa do papel',
    k: K.Papel,
    raio: 4,
    pe: 1.2,
    quantos: um(45, 600, 3),
    receita: [
      fase('assentando a base', Gesto.Assentar, 60, [M.Pedra, 10]),
      fase('subindo as paredes', Gesto.Barrear, 110, [M.Tijolo, 24], [M.Barro, 16]),
      fase('armando os tanques e o varal', Gesto.Fincar, 60, [M.Tronco, 4]),
      fase('cobrindo', Gesto.Cobrir, 60, [M.Tijolo, 12], [M.Palha, 14]),
    ],
    trabalho: {
      nome: ['Indo para a casa do papel', 'Fazendo papel'],
      anim: Anim.Tecer,
      segundos: 40,
      gasta: [[M.Palha, 2]],
      sai: { que: 'material', m: M.Papel, n: 2, teto: 12 },
      postos: 2,
      idade: 13,
      nota: 0.32,
      pensa: ['As folhas de ontem já secaram.', 'Balança a peneira, deixa escorrer. Mais uma.'],
    },
    sobre: 'A palha batida seca no varal, folha por folha.',
  },
  {
    tipo: Tc.Tipografia,
    nome: 'tipografia',
    o: 'a tipografia',
    k: K.Imprensa,
    raio: 4.2,
    pe: 1.3,
    quantos: um(90, 700, 3),
    receita: [
      fase('assentando a base', Gesto.Assentar, 60, [M.Pedra, 10]),
      fase('subindo as paredes', Gesto.Assentar, 130, [M.Tijolo, 34]),
      fase('pondo os vidros e o telhado', Gesto.Cobrir, 90, [M.Vidro, 3], [M.Tijolo, 14]),
      fase('montando a prensa', Gesto.Entalhar, 80, [M.Ferro, 2], [M.Tronco, 3]),
    ],
    trabalho: {
      nome: ['Indo para a tipografia', 'Imprimindo livros'],
      anim: Anim.Puxar,
      segundos: 38,
      gasta: [[M.Papel, 1]],
      sai: { que: 'saber' },
      postos: 3,
      idade: 15,
      nota: 0.38,
      pensa: ['Falta montar a página três.', 'Tinta, papel, puxa a alavanca. Mais uma.'],
    },
    sobre: 'O mesmo livro sai daqui muitas vezes, e o que ele conta se espalha.',
  },
  {
    tipo: Tc.Universidade,
    nome: 'universidade',
    o: 'a universidade',
    k: K.Ciencia,
    raio: 6.4,
    pe: 2.2,
    quantos: um(150, 3000, 2),
    receita: [
      fase('assentando a base', Gesto.Assentar, 140, [M.Pedra, 24]),
      fase('subindo o primeiro andar', Gesto.Assentar, 170, [M.Tijolo, 44], [M.Pedra, 30]),
      fase('subindo o segundo andar', Gesto.Assentar, 170, [M.Tijolo, 40], [M.Pedra, 26]),
      fase('pondo os vidros', Gesto.Assentar, 60, [M.Vidro, 6]),
      fase('fechando o telhado', Gesto.Cobrir, 90, [M.Tijolo, 20]),
    ],
    trabalho: {
      nome: ['Indo para a universidade', 'Dando aula na universidade'],
      anim: Anim.Gesticular,
      segundos: 40,
      gasta: [],
      sai: { que: 'saber' },
      postos: 5,
      idade: 18,
      nota: 0.36,
      pensa: ['Hoje vou mostrar a prova, não só contar.', 'Alguém repete e me diz se deu o mesmo?'],
    },
    sobre: 'Aqui ninguém acredita sem ver a prova.',
  },
  {
    tipo: Tc.Observatorio,
    nome: 'observatório',
    o: 'o observatório',
    k: K.Lente,
    raio: 3.6,
    pe: 1.1,
    quantos: um(60, 5000, 2),
    receita: [
      fase('subindo a torre redonda', Gesto.Assentar, 150, [M.Pedra, 24], [M.Tijolo, 40]),
      fase('fechando a cúpula', Gesto.Cobrir, 90, [M.Cobre, 3], [M.Tronco, 4]),
      fase('montando a luneta', Gesto.Entalhar, 70, [M.Vidro, 2]),
    ],
    trabalho: {
      nome: ['Indo para o observatório', 'Olhando o céu pela luneta'],
      anim: Anim.Pintar,
      segundos: 40,
      gasta: [],
      sai: { que: 'saber' },
      postos: 1,
      idade: 16,
      nota: 0.26,
      pensa: ['Tomara que não nuble.', 'Aquela luz andou de ontem para hoje. Não é estrela.'],
    },
    sobre: 'Daqui a Lua tem montanhas, e cada luz do céu tem um caminho.',
  },
  {
    tipo: Tc.TorreDoRelogio,
    nome: 'torre do relógio',
    o: 'a torre do relógio',
    k: K.Relogio,
    raio: 2.6,
    pe: 0.9,
    quantos: um(80),
    receita: [
      fase('subindo a torre', Gesto.Assentar, 190, [M.Pedra, 30], [M.Tijolo, 50]),
      fase('encaixando as rodas de dentes', Gesto.Entalhar, 110, [M.Ferro, 3]),
      fase('pondo o mostrador e o sino', Gesto.Assentar, 60, [M.Bronze, 1], [M.Cobre, 2]),
      fase('fechando o topo', Gesto.Cobrir, 50, [M.Tijolo, 10]),
    ],
    sobre: 'Mostra a mesma hora para todo mundo.',
  },
  {
    tipo: Tc.Mina,
    nome: 'mina',
    o: 'a mina',
    k: K.Mina,
    raio: 4.6,
    pe: 1.2,
    quantos: um(60, 500, 4),
    receita: [
      fase('abrindo a boca do túnel', Gesto.Cavar, 160, [M.Pedra, 6]),
      fase('escorando com troncos', Gesto.Fincar, 100, [M.Tronco, 8]),
      fase('pondo os trilhos do carrinho', Gesto.Assentar, 60, [M.Ferro, 2], [M.Tronco, 3]),
    ],
    trabalho: {
      nome: ['Indo para a mina', 'Tirando carvão da mina'],
      anim: Anim.Martelar,
      segundos: 46,
      gasta: [],
      sai: { que: 'material', m: M.Hulha, n: 3, teto: 24 },
      postos: 4,
      idade: 16,
      nota: 0.38,
      pensa: ['Levar água. Lá embaixo faz calor.', 'Se a madeira estalar, eu corro.'],
    },
    sobre: 'Um túnel morro adentro, atrás da pedra que queima.',
  },
  {
    tipo: Tc.Siderurgica,
    nome: 'siderúrgica',
    o: 'a siderúrgica',
    k: K.Aco,
    raio: 7,
    pe: 2.4,
    quantos: um(150, 1500, 3),
    receita: [
      fase('assentando a base', Gesto.Assentar, 120, [M.Pedra, 24]),
      fase('subindo o alto-forno', Gesto.Assentar, 200, [M.Tijolo, 60]),
      fase('armando o galpão', Gesto.Fincar, 120, [M.Ferro, 6], [M.Tronco, 10]),
      fase('fechando com chapas', Gesto.Cobrir, 90, [M.Ferro, 3], [M.Tijolo, 24]),
    ],
    trabalho: {
      nome: ['Indo para a siderúrgica', 'Vazando aço'],
      anim: Anim.Cavar,
      segundos: 44,
      gasta: [
        [M.Ocre, 2],
        [M.Hulha, 2],
      ],
      sai: { que: 'material', m: M.Aco, n: 2, teto: 20 },
      postos: 4,
      idade: 16,
      nota: 0.4,
      pensa: ['O turno já vai trocar.', 'Longe da boca do forno. Agora... deixa correr!'],
    },
    sobre: 'O alto-forno não apaga nem de noite.',
  },
  {
    tipo: Tc.Fabrica,
    nome: 'fábrica',
    o: 'a fábrica',
    k: K.Vapor,
    raio: 7.4,
    pe: 2.6,
    quantos: um(180, 700, 8),
    receita: [
      fase('assentando a base', Gesto.Assentar, 120, [M.Pedra, 24]),
      fase('subindo as paredes', Gesto.Assentar, 200, [M.Tijolo, 64]),
      fase('armando o telhado em dentes', Gesto.Fincar, 120, [M.Ferro, 5], [M.Tronco, 10]),
      fase('pondo os vidros', Gesto.Assentar, 60, [M.Vidro, 6]),
      fase('subindo a chaminé e a caldeira', Gesto.Assentar, 140, [M.Tijolo, 40]),
    ],
    trabalho: {
      nome: ['Indo para a fábrica', 'Trabalhando na fábrica'],
      anim: Anim.Martelar,
      segundos: 40,
      gasta: [
        [M.Hulha, 1],
        [M.Ferro, 1],
      ],
      sai: { que: 'material', m: M.Peca, n: 2, teto: 24 },
      postos: 8,
      idade: 15,
      nota: 0.4,
      pensa: ['O apito já tocou uma vez.', 'O barulho entra na cabeça e não sai mais.'],
    },
    sobre: 'Uma caldeira move todas as máquinas lá dentro.',
  },
  {
    tipo: Tc.Estacao,
    nome: 'estação de trem',
    o: 'a estação de trem',
    k: K.Trem,
    raio: 7,
    pe: 2.4,
    quantos: um(250),
    receita: [
      fase('assentando a plataforma', Gesto.Assentar, 130, [M.Pedra, 26]),
      fase('subindo o prédio', Gesto.Assentar, 150, [M.Tijolo, 44]),
      fase('armando a cobertura', Gesto.Fincar, 120, [M.Aco, 5]),
      fase('pondo os vidros e o relógio', Gesto.Assentar, 60, [M.Vidro, 4]),
    ],
    trabalho: {
      nome: ['Indo para a estação', 'Atendendo na estação'],
      anim: Anim.Gesticular,
      segundos: 32,
      gasta: [],
      sai: { que: 'alegria' },
      postos: 3,
      idade: 16,
      nota: 0.24,
      pensa: ['O das dez vem cheio.', 'Atrás da faixa, por favor. Atrás da faixa!'],
    },
    sobre: 'Daqui se chega ao povo vizinho antes de o café esfriar.',
  },
  {
    tipo: Tc.Hospital,
    nome: 'hospital',
    o: 'o hospital',
    k: K.Vacina,
    raio: 6.2,
    pe: 2.1,
    quantos: um(150, 1200, 4),
    receita: [
      fase('assentando a base', Gesto.Assentar, 110, [M.Pedra, 20]),
      fase('subindo o primeiro andar', Gesto.Assentar, 150, [M.Tijolo, 42]),
      fase('subindo o segundo andar', Gesto.Assentar, 150, [M.Tijolo, 38]),
      fase('pondo os vidros e o telhado', Gesto.Cobrir, 90, [M.Vidro, 6]),
    ],
    trabalho: {
      nome: ['Indo para o hospital', 'Cuidando dos doentes'],
      anim: Anim.Barrear,
      segundos: 34,
      gasta: [],
      sai: { que: 'cura' },
      postos: 5,
      idade: 18,
      nota: 0.36,
      pensa: ['Quantos chegaram hoje?', 'Lave as mãos antes. E depois também.'],
    },
    sobre: 'Quem entra doente quase sempre sai andando.',
  },
  {
    tipo: Tc.Canhao,
    nome: 'canhão',
    o: 'o canhão',
    k: K.Polvora,
    raio: 1.8,
    pe: 0.7,
    quantos: um(60, 200, 6),
    receita: [
      fase('fundindo o cano', Gesto.Entalhar, 120, [M.Bronze, 2], [M.Ferro, 3]),
      fase('montando nas rodas', Gesto.Fincar, 50, [M.Tronco, 3]),
    ],
    sobre: 'Apontado para fora. Ninguém gosta de ouvir quando ele fala.',
  },
  {
    tipo: Tc.Caravela,
    nome: 'navio',
    o: 'o navio',
    k: K.Caravela,
    raio: 5,
    pe: 1.6,
    naAgua: true,
    quantos: um(70, 500, 3),
    receita: [
      fase('armando a quilha e as costelas', Gesto.Fincar, 180, [M.Tronco, 10]),
      fase('pregando as tábuas do casco', Gesto.Entalhar, 160, [M.Tronco, 8]),
      fase('vedando as frestas', Gesto.Barrear, 70, [M.Resina, 6], [M.Fibra, 12]),
      fase('erguendo os mastros', Gesto.Fincar, 90, [M.Tronco, 3]),
      fase('prendendo as velas', Gesto.Trancar, 70, [M.Tecido, 6], [M.Pele, 9]),
    ],
    sobre: 'Vai a lugares que daqui não se vê.',
  },
];

/** Abrir estrada: o lugar do trabalho é onde ela parou. */
export const ABRIR_ESTRADA: Trabalho = {
  nome: ['Indo abrir a estrada', 'Abrindo a estrada'],
  anim: Anim.Cavar,
  segundos: 34,
  gasta: [[M.Pedra, 2]],
  sai: { que: 'estrada' },
  postos: 7,
  idade: 14,
  nota: 0.38,
  pensa: [
    'Falta pouco para chegar do outro lado.',
    'Pedra grande embaixo, pedra miúda em cima. Assim a chuva não leva.',
  ],
};

/** Pôr trilhos ao lado de uma estrada pronta. */
export const POR_TRILHO: Trabalho = {
  nome: ['Indo pôr trilhos', 'Pregando os trilhos'],
  anim: Anim.Martelar,
  segundos: 34,
  gasta: [[M.Aco, 1]],
  sai: { que: 'estrada' },
  postos: 7,
  idade: 15,
  nota: 0.4,
  pensa: ['Dormente, trilho, prego. Dormente, trilho, prego.', 'Um dia eu vou sentado por aqui.'],
};

const DE_TIPO: (Lugar | undefined)[] = [];
for (const l of LUGARES) DE_TIPO[l.tipo] = l;
export const lugarDe = (tipo: number): Lugar | undefined => DE_TIPO[tipo];
/** Moradia que não sai do plano de ninguém. */
export const vagasFixas = (tipo: number): number => DE_TIPO[tipo]?.vagas ?? 0;
