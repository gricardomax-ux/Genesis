/**
 * Inventar combinando. A pessoa pega o que tem, faz alguma coisa com aquilo e vê no que dá. O que
 * acontece sai das propriedades de cada material (o que é duro bate, o que boia fica em cima da água,
 * o que tem metal escorre no calor), e quase sempre não serve para nada. Quando mostra algo novo,
 * vira entendimento de um conhecimento. O povo lembra do que já foi testado e não repete à toa.
 */
import { M, MATERIAIS, N_MATERIAIS, PROPRIEDADES, type Propriedades } from '../../shared/materiais';
import { codigoDaProva, Jeito, type Prova, provaDoCodigo } from '../../shared/provas';
import type { Simulacao } from '../simulacao';
import { K } from './conhecimentos';
import { podeAprender } from './descobertas';

export { codigoDaProva, Jeito, type Prova, provaDoCodigo };

const N_JEITOS = 5;

/** Fogo e água pedem uma coisa só; o resto, duas. */
export const deUmSo = (j: Jeito) => j === Jeito.Fogo || j === Jeito.Agua;

/** O que quem testa já sabe, e com que conta. */
export interface Situacao {
  /** Este conhecimento ainda é novo e está ao alcance da pessoa? */
  novo(k: K): boolean;
  sabe(k: K): boolean;
  /** Já viu que madeira boia? */
  viuBoiar: boolean;
  /** Fogo fechado no forno, com carvão. */
  muitoQuente: boolean;
}

export interface Resultado {
  /** O que aconteceu, em uma frase. */
  texto: string;
  /** Conhecimento em que isso faz pensar, ou -1. */
  k: number;
  quanto: number;
  /** O material se perde. */
  gasta: boolean;
}

/** Como se fala da coisa em si, sem contar os pedaços: "a resina", e não "a bolota de resina". */
const EM_SI: Partial<Record<M, [string, boolean]>> = {
  [M.Palha]: ['palha', true],
  [M.Barro]: ['barro', false],
  [M.Ocre]: ['ocre', false],
  [M.Resina]: ['resina', true],
  [M.Carvao]: ['carvão', false],
  [M.Cobre]: ['cobre', false],
  [M.Fio]: ['fio', false],
  [M.Tecido]: ['pano', false],
  [M.Bronze]: ['bronze', false],
  [M.Ferro]: ['ferro', false],
  [M.Areia]: ['areia', true],
  [M.Vidro]: ['vidro', false],
  [M.Papel]: ['papel', false],
  [M.Hulha]: ['carvão de pedra', false],
  [M.Aco]: ['aço', false],
  [M.Polvora]: ['pólvora', true],
  [M.Cimento]: ['cimento', false],
  [M.Petroleo]: ['petróleo', false],
  [M.Plastico]: ['plástico', false],
};
export const emSi = (m: number): string => EM_SI[m as M]?.[0] ?? MATERIAIS[m].um;
export const ehFeminino = (m: number): boolean => EM_SI[m as M]?.[1] ?? !!MATERIAIS[m].feminino;
/** Quando são dois iguais: "galhos", mas "palha". */
const iguais = (m: number): string => (EM_SI[m as M] ? emSi(m) : MATERIAIS[m].varios);

const O = (m: number) => `${ehFeminino(m) ? 'A' : 'O'} ${emSi(m)}`;
const o = (m: number) => O(m).toLowerCase();
const fim = (m: number) => (ehFeminino(m) ? 'a' : 'o');

/** O que acontece. Só olha as propriedades e o que a pessoa já sabe: sem sorte nenhuma. */
export function resultado(p: Prova, s: Situacao): Resultado {
  const A = PROPRIEDADES[p.a];
  let r: Omit<Resultado, 'k' | 'quanto'>;
  let ideias: [K, number][];
  if (p.jeito === Jeito.Agua) [r, ideias] = naAgua(p.a, A);
  else if (p.jeito === Jeito.Fogo) [r, ideias] = noFogo(p.a, A, s);
  else {
    const B = PROPRIEDADES[p.b];
    const f = p.jeito === Jeito.Bater ? batendo : p.jeito === Jeito.Amarrar ? amarrando : misturando;
    [r, ideias] = f(p.a, A, p.b, B, s);
  }
  const boa = ideias.find(([k]) => s.novo(k));
  return { ...r, k: boa ? boa[0] : -1, quanto: boa ? boa[1] : 0 };
}

type Saida = [Omit<Resultado, 'k' | 'quanto'>, [K, number][]];
const saida = (texto: string, ideias: [K, number][] = [], gasta = false): Saida => [{ texto, gasta }, ideias];

function naAgua(a: number, A: Propriedades): Saida {
  if (a === M.Cimento) return saida('O pó molhado endurece e vira pedra.', [[K.Predio, 0.05]], true);
  if (a === M.Petroleo) return saida('O óleo não se mistura: fica boiando, cheio de cores.');
  if ((A.molda ?? 0) > 0.5 || a === M.Papel || a === M.Polvora)
    return saida(`${O(a)} se desmancha na água.`, [], true);
  if ((A.cola ?? 0) > 0.5) return saida('A resina não molha: a água escorre por cima.', [[K.Cola, 0.1]]);
  if ((A.boia ?? 0) >= 0.5) {
    const firme = (A.longo ?? 0) > 0.5;
    return saida(
      a === M.Tronco ? 'O tronco boia, e nem afunda quando a gente se apoia nele.' : `${O(a)} boia.`,
      firme
        ? [
            [K.Jangada, 0.35 * (A.longo ?? 0)],
            [K.Canoa, 0.2 * (A.longo ?? 0)],
          ]
        : [],
    );
  }
  if ((A.tinge ?? 0) > 0.7) return saida(`${O(a)} deixa a água tingida.`, [[K.Pintura, 0.15]]);
  if (a === M.Pele) return saida('A pele molhada amolece, e encolhe quando seca.', [[K.Roupa, 0.15]]);
  return saida(`${O(a)} afunda na hora.`);
}

function noFogo(a: number, A: Propriedades, s: Situacao): Saida {
  if (a === M.Estanho)
    return s.muitoQuente
      ? saida('Da pedra escura pinga um metal branco e mole.', [[K.Bronze, 0.4]], true)
      : saida('A pedra escura só esquenta. Falta calor.', [[K.Forno, 0.3]]);
  if (a === M.Areia)
    return s.muitoQuente
      ? saida('Um punhado de areia vira uma gota dura que deixa a luz passar.', [[K.Vidro, 0.5]], true)
      : saida('A areia só esquenta.');
  if (a === M.Vidro) return saida('O vidro amolece e escorre como mel.', [[K.Lente, 0.1]], true);
  if (a === M.Polvora) return saida('A pólvora estoura de uma vez só, com um clarão!', [], true);
  if (a === M.Cimento) return saida('O pó cinza só esquenta.');
  if (a === M.Petroleo)
    return saida('O óleo pega fogo num instante e solta uma fumaça preta.', [[K.Motor, 0.1]], true);
  if (a === M.Plastico) return saida('O plástico amolece, pinga e cheira mal.', [], true);
  if (a === M.Hulha)
    return saida('O carvão de pedra custa a pegar, mas queima a noite inteira.', [[K.Aco, 0.15]], true);
  if (a === M.Ferro || a === M.Aco || a === M.Peca)
    return saida(`${O(a)} fica em brasa e amolece, mas não derrete.`, a === M.Ferro ? [[K.Aco, 0.2]] : []);
  if (a === M.Bronze) return saida('O bronze brilha no fogo, mas segura a forma.');
  if (A.metal) {
    if (s.muitoQuente)
      return a === M.Cobre
        ? saida('O cobre derrete e endurece na forma do buraco onde cai.', [[K.Cobre, 0.4]])
        : saida('Da pedra verde escorreu uma gota vermelha que brilha.', [[K.Cobre, 0.6]], true);
    return a === M.Cobre
      ? saida('O cobre amolece no fogo, mas não derrete.', [[K.Forno, 0.3]])
      : saida('A pedra verde ficou preta, mas não derreteu. Falta calor.', [[K.Forno, 0.3]], true);
  }
  if ((A.molda ?? 0) > 0.5)
    return saida(
      `${O(a)} fica duro como pedra no fogo.`,
      [
        [K.Ceramica, 0.3],
        [K.Forno, 0.2],
        [K.Tijolo, 0.3],
      ],
      true,
    );
  if ((A.cola ?? 0) > 0.5)
    return saida('A resina derrete, gruda em tudo e endurece quando esfria.', [[K.Cola, 0.4]], true);
  if (a === M.Carvao)
    return saida('O carvão queima sem chama, muito mais quente que a lenha.', [[K.Forno, 0.3]], true);
  if (a === M.Ocre) return saida('O ocre amarelo sai do fogo vermelho.', [[K.Pintura, 0.25]]);
  if (a === M.Tronco)
    return saida('O tronco queima por dentro primeiro, e a casca fica em pé, oca.', [[K.Canoa, 0.35]], true);
  if ((A.queima ?? 0) >= 0.5)
    return saida(`${O(a)} pega fogo e vira cinza.`, a === M.Palha ? [[K.Fogo, 0.1]] : [], true);
  if ((A.corta ?? 0) > 0.9)
    return saida('A pedra de lascar estala no fogo e solta lascas finas.', [[K.Ferramenta, 0.25]], true);
  if ((A.duro ?? 0) > 0.9)
    return saida('A pedra fica quente por muito tempo depois que o fogo apaga.', [[K.Forno, 0.2]]);
  if (a === M.Pele) return saida('A pele encolhe, cheira mal e fica dura.', [], true);
  return saida(`${O(a)} fica pret${fim(a)} e quebra à toa.`, [], true);
}

function batendo(a: number, A: Propriedades, b: number, B: Propriedades): Saida {
  const [da, db] = [A.duro ?? 0, B.duro ?? 0];
  const tem = (m: number) => a === m || b === m;
  if (Math.max(da, db) < 0.5) return saida(`Bater ${o(a)} com ${o(b)} não faz nada.`);
  // O mais duro é quem bate.
  const mole = da <= db ? a : b;
  const P = PROPRIEDADES[mole];
  if (tem(M.Cobre))
    return saida('O cobre amassa sem quebrar, e dá para afinar a beirada.', [[K.Cobre, 0.25]]);
  if (tem(M.Tronco) && Math.max(A.corta ?? 0, B.corta ?? 0) >= 0.9)
    return saida('A fatia que se tira da ponta do tronco sai redonda e rola sozinha.', [
      [K.Roda, 0.3],
      [K.Musica, 0.2],
    ]);
  if (tem(M.Palha))
    return saida('Da palha seca caem uns grãos, e a pedra faz deles um pó branco.', [[K.Moer, 0.35]], true);
  if ((P.tinge ?? 0) > 0.6) return saida(`${O(mole)} vira um pó que tinge a mão.`, [[K.Pintura, 0.3]], true);
  if (tem(M.Silex) && Math.min(da, db) >= 0.9)
    return saida(
      'A pedra solta uma lasca que corta, e saltam faíscas.',
      [
        [K.Ferramenta, 0.4],
        [K.Fogo, 0.3],
      ],
      true,
    );
  if (Math.min(da, db) > 0.9)
    return saida('Uma pedra quebra a outra. A beirada nova corta um pouco.', [[K.Ferramenta, 0.25]]);
  if (tem(M.Tronco) && Math.min(da, db) >= 0.3)
    return saida(`${O(a === M.Tronco ? b : a)} no tronco oco faz um som bonito.`, [[K.Musica, 0.25]]);
  if (tem(M.Osso))
    return saida('O osso racha no comprido e fica pontudo.', [
      [K.Lanca, 0.2],
      [K.Roupa, 0.15],
    ]);
  if (tem(M.Casca) || tem(M.Fibra))
    return saida(`${O(mole)} se abre em fios finos e fortes.`, [[K.Cesto, 0.25]]);
  if ((P.molda ?? 0) > 0) return saida('O barro só espirra para todo lado.', [], true);
  return saida(`${O(mole)} só amassa.`, [], (P.duro ?? 0) < 0.2);
}

function amarrando(a: number, A: Propriedades, b: number, B: Propriedades, s: Situacao): Saida {
  const tem = (m: number) => a === m || b === m;
  const dois = (m: number, n: number) => (a === m && b === n) || (a === n && b === m);
  if ((A.molda ?? 0) > 0 || (B.molda ?? 0) > 0) return saida('Não dá para amarrar barro: o nó atravessa.');
  const toras = (tem(M.Tronco) && a === b) || dois(M.Tronco, M.Fibra) || dois(M.Tronco, M.Galho);
  if (toras)
    return s.viuBoiar
      ? saida('Os troncos amarrados não rolam mais. Isso aguentaria alguém na água!', [[K.Jangada, 0.45]])
      : saida('Os troncos amarrados não rolam mais. Só não se sabe para quê.');
  const corta = Math.max(A.corta ?? 0, B.corta ?? 0);
  if (tem(M.Galho) && corta >= 0.4)
    return saida(`Com o galho de cabo, ${o(a === M.Galho ? b : a)} alcança mais longe e bate mais forte.`, [
      [K.Lanca, 0.35],
      [K.Machado, 0.4],
    ]);
  if (tem(M.Pele)) {
    if (tem(M.Tronco))
      return saida('A pele esticada no tronco oco ronca quando se bate.', [[K.Musica, 0.35]]);
    if (tem(M.Osso) || tem(M.Fibra) || a === b)
      return saida('Duas peles presas uma na outra cobrem o corpo todo.', [[K.Roupa, 0.35]]);
    if (tem(M.Galho)) return saida('A pele esticada nos galhos segura o vento.', [[K.Abrigo, 0.25]]);
  }
  if (dois(M.Galho, M.Fibra))
    return saida('O galho envergado com o cipó joga longe o que se encosta nele.', [
      [K.Cesto, 0.2],
      [K.Arco, 0.25],
      [K.Fiar, 0.2],
    ]);
  if (tem(M.Galho) && a === b) return saida('Os galhos amarrados ficam em pé sozinhos.', [[K.Abrigo, 0.3]]);
  if (tem(M.Fio) && tem(M.Galho))
    return saida('Os fios esticados no galho ficam lado a lado, e outro passa no meio.', [[K.Tear, 0.4]]);
  if (tem(M.Fibra) && a === b)
    return saida('Dois cipós torcidos juntos viram um só, bem mais forte.', [
      [K.Fiar, 0.4],
      [K.Cesto, 0.3],
    ]);
  const mole = (m: number) => m === M.Folha || m === M.Palha || m === M.Casca || m === M.Fibra;
  if (mole(a) && mole(b))
    return saida(
      `${a === b ? iguais(a).replace(/^./, (l) => l.toUpperCase()) : `${O(a)} e ${o(b)}`}, um por cima do outro, viram uma trama que segura coisas.`,
      [[K.Cesto, 0.35]],
    );
  return saida(`${O(a)} amarrad${fim(a)} n${o(b)} não serve para nada.`);
}

function misturando(a: number, A: Propriedades, b: number, B: Propriedades, s: Situacao): Saida {
  const tem = (m: number) => a === m || b === m;
  if (tem(M.Cobre) && (tem(M.Estanho) || tem(M.Malaquita)) && s.muitoQuente)
    return tem(M.Estanho)
      ? saida('Derretidos juntos, saem mais duros que o cobre sozinho.', [[K.Bronze, 0.6]], true)
      : saida('Derretidos juntos, dá só mais cobre.', [[K.Cobre, 0.2]]);
  const [cola, barro] = [Math.max(A.cola ?? 0, B.cola ?? 0), Math.max(A.molda ?? 0, B.molda ?? 0)];
  const tinta = Math.max(A.tinge ?? 0, B.tinge ?? 0);
  if (cola && tem(M.Carvao))
    return saida('Resina com pó de carvão vira uma cola que não quebra.', [[K.Cola, 0.45]], true);
  if (barro && tem(M.Palha)) return saida('O barro com palha seca sem rachar.', [[K.Casa, 0.35]], true);
  if (barro && (tem(M.Pedra) || tem(M.Silex)))
    return saida('O barro entre as pedras segura uma na outra, e tapa os buracos.', [[K.Forno, 0.35]], true);
  if (tinta >= 0.7 && (barro || cola))
    return saida('Vira uma tinta grossa, que gruda na pedra.', [[K.Pintura, 0.35]], true);
  if (cola && a !== b)
    return saida(`${O(a === M.Resina ? b : a)} fica grudad${fim(a === M.Resina ? b : a)} na resina.`, [
      [K.Cola, 0.3],
    ]);
  if (barro) return saida(`Barro com ${emSi(a === M.Barro ? b : a)} vira só lama suja.`, [], true);
  return saida(`${O(a)} e ${o(b)} não se misturam.`);
}

// ---------------------------------------------------------------------------
// O que tentar
// ---------------------------------------------------------------------------

export function situacao(s: Simulacao, i: number, muitoQuente: boolean): Situacao {
  const p = s.pessoas;
  const provas = s.grupos[p.bando[i]]?.provas ?? [];
  const viu = (m: number) => provas.includes(codigoDaProva({ jeito: Jeito.Agua, a: m, b: -1 }));
  return {
    novo: (k) => !p.sabe(i, k) && podeAprender(s, i, k),
    sabe: (k) => p.sabe(i, k),
    viuBoiar: viu(M.Tronco) || viu(M.Galho),
    muitoQuente,
  };
}

export interface Meios {
  /** Quantos há de cada material. */
  tem(m: number): number;
  fogo: boolean;
  agua: boolean;
}

/** Tudo o que dá para tentar com o que há. Amarrar pede sempre um cipó, ou algo que faça o papel dele. */
export function possiveis(meios: Meios): Prova[] {
  const ha: number[] = [];
  for (let m = 0; m < N_MATERIAIS; m++) if (meios.tem(m) >= 1) ha.push(m);
  const l: Prova[] = [];
  const cipo = meios.tem(M.Fibra) >= 1;
  for (let jeito = 0; jeito < N_JEITOS; jeito++) {
    if ((jeito === Jeito.Fogo && !meios.fogo) || (jeito === Jeito.Agua && !meios.agua)) continue;
    if (deUmSo(jeito)) for (const a of ha) l.push({ jeito, a, b: -1 });
    else
      for (const a of ha)
        for (const b of ha) {
          if (b < a || (a === b && (meios.tem(a) < 2 || jeito === Jeito.Misturar))) continue;
          const preso = (PROPRIEDADES[a].amarra ?? 0) >= 0.5 || (PROPRIEDADES[b].amarra ?? 0) >= 0.5;
          if (jeito === Jeito.Amarrar && !cipo && !preso) continue;
          // Carvão com carvão, osso com osso: nem passa pela cabeça.
          if (jeito === Jeito.Amarrar && a === b && !PROPRIEDADES[a].longo && !PROPRIEDADES[a].amarra)
            continue;
          l.push({ jeito, a, b });
        }
  }
  return l;
}

/**
 * O que esta pessoa vai tentar. Ela não sabe o que dá certo: quem é esperto só tem mais faro. O que o
 * povo já viu não dar em nada fica de fora.
 */
export function escolherProva(
  s: Simulacao,
  meios: Meios,
  sit: Situacao,
  faro: number,
  provas: number[],
): Prova | null {
  const l = possiveis(meios);
  const feitas = new Set(provas);
  let soma = 0;
  const pesos = l.map((p) => {
    const promete = resultado(p, sit).quanto > 0;
    const ja = feitas.has(codigoDaProva(p));
    const v = promete ? (ja ? 0.8 : 1) + faro * 5 : ja ? 0 : p.a === p.b ? 0.15 : 0.35;
    // Pôr no fogo e na água é o primeiro que se faz com coisa nova.
    soma += deUmSo(p.jeito) ? v * 2 : v;
    return soma;
  });
  if (soma <= 0) return null;
  const r = s.rng.real() * soma;
  return l[pesos.findIndex((v) => r < v)] ?? null;
}

const FAZER = ['Bater', 'Amarrar', 'Pôr', 'Pôr', 'Misturar'];
const ONDE = { [Jeito.Fogo]: 'no fogo', [Jeito.Agua]: 'na água' };

/** "bater pedra com osso", "pôr o barro no fogo". */
export function nomeDaProva({ jeito, a, b }: Prova): string {
  const f = FAZER[jeito];
  if (jeito === Jeito.Fogo || jeito === Jeito.Agua) return `${f} ${o(a)} ${ONDE[jeito]}`;
  if (a === b) return `${f} ${iguais(a)}`;
  return `${f} ${emSi(a)} ${jeito === Jeito.Amarrar ? 'em' : 'com'} ${emSi(b)}`;
}
/** O que passa pela cabeça antes: "E se eu puser essa resina no fogo?". */
export function perguntaDaProva(p: Prova): string {
  const n = nomeDaProva(p);
  if (p.jeito === Jeito.Fogo || p.jeito === Jeito.Agua)
    return `O que acontece se eu puser ${ehFeminino(p.a) ? 'essa' : 'esse'} ${emSi(p.a)} ${ONDE[p.jeito]}?`;
  if (p.a !== p.b || EM_SI[p.a as M]) return `E se eu ${n.toLowerCase()}?`;
  return `E se eu ${n.toLowerCase()} ${ehFeminino(p.a) ? 'umas nas outras' : 'uns nos outros'}?`;
}

/** O que o povo já viu com os próprios olhos, do mais novo ao mais velho. */
export function oQueViram(s: Simulacao, g: number, quantas: number): string[] {
  const provas = s.grupos[g]?.provas ?? [];
  const sit: Situacao = { novo: () => false, sabe: () => true, viuBoiar: true, muitoQuente: false };
  const vistos = new Set<string>();
  for (let k = provas.length - 1; k >= 0 && vistos.size < quantas; k--)
    vistos.add(resultado(provaDoCodigo(provas[k]), sit).texto);
  return [...vistos];
}
