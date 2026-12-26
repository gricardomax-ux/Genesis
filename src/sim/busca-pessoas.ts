import { comPessoa } from './multidao/trazer';
import type { Simulacao } from './simulacao';
import type { BuscaPessoas } from '../shared/protocolo';
import { normalizar } from '../ideias/gramatica';
import { MAX_CRENCAS } from './pessoas/pessoas';
import { N_TRACOS, T, TRACOS } from './pessoas/tracos';
import { C } from './cultura/crencas';
import { CONHECIMENTOS, K } from './cultura/conhecimentos';
import { INVENCOES } from './cultura/invencoes';

/**
 * Busca de pessoas vivas por nome, povo ou atributo, em texto livre:
 * "mulher corajosa", "líder doente", "sabe pescar", "mais de 40 anos", "Bando de Ayla".
 * Cada pedaço reconhecido vira um filtro, e todos precisam valer.
 */

interface Filtro {
  rotulo: string;
  vale: (s: Simulacao, i: number) => boolean;
  /** Quanto maior, mais no topo da lista. */
  ordem?: (s: Simulacao, i: number) => number;
  /** O que mostrar da pessoa sobre este filtro ("Coragem 87%"). */
  detalhe?: (s: Simulacao, i: number) => string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const traco = (s: Simulacao, i: number, t: number) => s.pessoas.tracos[i * N_TRACOS + t];
const lider = (s: Simulacao, i: number) => s.grupos[s.pessoas.bando[i]]?.lider === s.pessoas.uid[i];

const TERMOS = new Map<string, Filtro>();
/** Junta plural, masculino e feminino: "corajosas" e "corajoso" viram a mesma coisa. */
const raiz = (p: string) => (p.length > 3 ? p.replace(/s$/, '').replace(/[oa]$/, '') : p);
const chaveDe = (t: string) => normalizar(t).split(' ').map(raiz).join(' ');
/** Registra um filtro com todas as formas de escrever (separadas por vírgula). */
function termo(formas: string, f: Filtro): void {
  for (const t of formas.split(',')) TERMOS.set(chaveDe(t), f);
}

termo('homem, homens, menino', { rotulo: 'homem', vale: (s, i) => s.pessoas.sexo[i] !== 0 });
termo('mulher, mulheres, menina', { rotulo: 'mulher', vale: (s, i) => s.pessoas.sexo[i] === 0 });
termo('criança, bebê', { rotulo: 'criança', vale: (s, i) => s.pessoas.idade[i] < 13 });
termo('jovem, jovens, adolescente', {
  rotulo: 'jovem',
  vale: (s, i) => s.pessoas.idade[i] >= 13 && s.pessoas.idade[i] < 25,
});
termo('adulto', { rotulo: 'adulto', vale: (s, i) => s.pessoas.idade[i] >= 18 });
termo('velho, idoso, ancião, anciã, anciões', {
  rotulo: '50 anos ou mais',
  vale: (s, i) => s.pessoas.idade[i] >= 50,
  ordem: (s, i) => s.pessoas.idade[i],
});
termo('mais velho, mais velhos', {
  rotulo: 'mais velhos primeiro',
  vale: () => true,
  ordem: (s, i) => s.pessoas.idade[i],
});
termo('mais novo, mais jovem, mais jovens', {
  rotulo: 'mais novos primeiro',
  vale: () => true,
  ordem: (s, i) => -s.pessoas.idade[i],
});
termo('líder, líderes, chefe, manda', { rotulo: 'líder', vale: lider });
termo('marcado, estrela, favorito', {
  rotulo: 'marcado com ★',
  vale: (s, i) => s.marcados.has(s.pessoas.uid[i]),
});
termo('grávida', { rotulo: 'grávida', vale: (s, i) => s.pessoas.gravidez[i] > 0 });
termo('doente, doença', { rotulo: 'doente', vale: (s, i) => s.pessoas.doente[i] > 0 });
termo('ferido, fraco, machucado, morrendo, saúde baixa', {
  rotulo: 'saúde baixa',
  vale: (s, i) => s.pessoas.saude[i] < 50,
  ordem: (s, i) => -s.pessoas.saude[i],
  detalhe: (s, i) => `Saúde ${Math.round(s.pessoas.saude[i])}%`,
});
termo('fome, faminto, com fome', {
  rotulo: 'com fome',
  vale: (s, i) => s.pessoas.comida[i] < 40,
  ordem: (s, i) => -s.pessoas.comida[i],
  detalhe: (s, i) => `Comida ${Math.round(s.pessoas.comida[i])}%`,
});
termo('sede, com sede', {
  rotulo: 'com sede',
  vale: (s, i) => s.pessoas.agua[i] < 40,
  ordem: (s, i) => -s.pessoas.agua[i],
  detalhe: (s, i) => `Água ${Math.round(s.pessoas.agua[i])}%`,
});
termo('feliz, felizes, alegre', {
  rotulo: 'feliz',
  vale: (s, i) => s.pessoas.felicidade[i] > 0.6,
  ordem: (s, i) => s.pessoas.felicidade[i],
  detalhe: (s, i) => `Felicidade ${pct(s.pessoas.felicidade[i])}`,
});
termo('infeliz, infelizes, triste, tristeza', {
  rotulo: 'triste',
  vale: (s, i) => s.pessoas.tristeza[i] > 0.4 || s.pessoas.felicidade[i] < 0.3,
  ordem: (s, i) => s.pessoas.tristeza[i] - s.pessoas.felicidade[i],
  detalhe: (s, i) => `Felicidade ${pct(s.pessoas.felicidade[i])}`,
});
termo('raiva, com raiva, bravo, irritado', {
  rotulo: 'com raiva',
  vale: (s, i) => s.pessoas.raiva[i] > 0.35,
  ordem: (s, i) => s.pessoas.raiva[i],
  detalhe: (s, i) => `Raiva ${pct(s.pessoas.raiva[i])}`,
});
termo('medo, com medo, assustado', {
  rotulo: 'com medo',
  vale: (s, i) => s.pessoas.medo[i] > 0.35,
  ordem: (s, i) => s.pessoas.medo[i],
  detalhe: (s, i) => `Medo ${pct(s.pessoas.medo[i])}`,
});
termo('casado, com parceiro, casal', {
  rotulo: 'com parceiro',
  vale: (s, i) => s.vive(s.pessoas.parceiro[i]),
});
termo('solteiro, sem parceiro, viúvo', {
  rotulo: 'adulto sem parceiro',
  vale: (s, i) => s.pessoas.idade[i] >= 18 && !s.vive(s.pessoas.parceiro[i]),
});

const crer = (formas: string, rotulo: string, c: number, sinal: number) =>
  termo(formas, {
    rotulo,
    vale: (s, i) => s.pessoas.crenca(i, c) * sinal > 0.25,
    ordem: (s, i) => s.pessoas.crenca(i, c) * sinal,
    detalhe: (s, i) =>
      `${sinal > 0 ? 'Fé em Deus' : 'Rejeita Deus'} ${pct(Math.abs(s.pessoas.crenca(i, c)))}`,
  });
crer('acredita em deus, acreditam em deus, crente, deus', 'acredita em Deus', C.Deus, 1);
crer('ateu, ateia, não acredita em deus', 'rejeita Deus', C.Deus, -1);

/** Traço alto (o próprio nome do traço ou um adjetivo) e o oposto. */
const ADJETIVOS: [T, string, string][] = [
  [T.Abertura, 'aberto, mente aberta', 'fechado, mente fechada'],
  [T.Conscienciosidade, 'responsável, responsáveis, cuidadoso, organizado', 'irresponsável, descuidado'],
  [T.Extroversao, 'extrovertido, sociável', 'introvertido, tímido, quieto'],
  [T.Amabilidade, 'amável, gentil, gentis, bondoso, bonzinho', 'grosso, rude'],
  [T.Neuroticismo, 'ansioso, nervoso, neurótico', 'calmo, tranquilo'],
  [T.Egoismo, 'egoísta', 'generoso, altruísta'],
  [T.Agressividade, 'agressivo, violento, briguento', 'pacífico, manso'],
  [T.Inveja, 'invejoso', ''],
  [T.Crueldade, 'cruel, cruéis, malvado, mau', ''],
  [T.Manipulacao, 'manipulador, manipuladora', ''],
  [T.Narcisismo, 'narcisista, vaidoso, arrogante', 'humilde, modesto'],
  [T.Ganancia, 'ganancioso', ''],
  [T.Desonestidade, 'desonesto, mentiroso, falso', 'honesto, sincero'],
  [T.Rancor, 'rancoroso, vingativo', ''],
  [T.Preguica, 'preguiçoso', 'trabalhador, trabalhadora, esforçado'],
  [T.Coragem, 'corajoso, valente, bravura', 'covarde, medroso'],
  [T.Curiosidade, 'curioso', ''],
  [T.Fe, 'religioso, devoto', 'cético, descrente'],
  [T.Ambicao, 'ambicioso', ''],
  [T.Empatia, 'empático, compreensivo', 'frio, insensível'],
  [T.Lealdade, 'leal, leais, fiel, fiéis', 'desleal, traidor, traidora'],
  [T.Conformismo, 'conformado, obediente', 'rebelde, rebeldes'],
  [T.Teimosia, 'teimoso, cabeça dura', ''],
  [T.Sugestionabilidade, 'sugestionável, influenciável, ingênuo', ''],
  [T.Inteligencia, 'inteligente, esperto, gênio', 'burro, ignorante'],
  [T.Criatividade, 'criativo, inventor, inventora', ''],
  [T.Paciencia, 'paciente', 'impaciente'],
  [T.Desconfianca, 'desconfiado', 'confiante'],
  [T.Tradicao, 'tradicional, conservador, conservadora, tradição', ''],
  [T.Impulsividade, 'impulsivo', ''],
  [T.Libido, '', ''],
  [T.Protecao, 'protetor, protetora, proteção', ''],
];
for (const [t, alto, baixo] of ADJETIVOS) {
  const nome = TRACOS[t].nome;
  const masculino = /[ií]smo$|^(rancor|instinto|apego)/i.test(nome);
  const pode = (s: Simulacao, i: number) => t !== T.Libido || s.pessoas.idade[i] >= 18;
  const detalhe = (s: Simulacao, i: number) => `${nome} ${pct(traco(s, i, t))}`;
  termo(alto ? `${nome}, ${alto}` : nome, {
    rotulo: `${nome.toLowerCase()} ${masculino ? 'alto' : 'alta'}`,
    vale: (s, i) => pode(s, i) && traco(s, i, t) >= 0.62,
    ordem: (s, i) => traco(s, i, t),
    detalhe,
  });
  if (baixo)
    termo(baixo, {
      rotulo: `${nome.toLowerCase()} ${masculino ? 'baixo' : 'baixa'}`,
      vale: (s, i) => traco(s, i, t) <= 0.38,
      ordem: (s, i) => -traco(s, i, t),
      detalhe,
    });
}

const SABERES: Partial<Record<K, string>> = {
  [K.Fogo]: 'fogo, fazer fogo',
  [K.Ferramenta]: 'ferramenta, lascar pedra',
  [K.Lanca]: 'caçar, caçador, caçadora',
  [K.Pesca]: 'pescar, pescador, pescadora',
  [K.Abrigo]: 'abrigo',
  [K.Roupa]: 'roupa, costurar',
  [K.Pintura]: 'pintar, pintor, pintora, artista',
  [K.Enterro]: 'enterrar',
  [K.Musica]: 'cantar, músico, cantor, cantora',
  [K.Arco]: 'arco, flecha, arqueiro',
  [K.Agricultura]: 'agricultura, plantar, agricultor, agricultora',
  [K.Domesticacao]: 'domesticar, criar animais, pastor, pastora',
  [K.Ceramica]: 'pote, oleiro',
  [K.Casa]: 'casa, construir casa',
  [K.Cola]: 'cola, colar, resina',
  [K.Machado]: 'machado, lenhador, lenhadora',
  [K.Jangada]: 'jangada, barco',
  [K.Forno]: 'forno',
  [K.Cobre]: 'cobre, metal, fundir, ferreiro',
  [K.Moer]: 'moer, farinha',
  [K.Fiar]: 'fiar, fio, fiandeiro, fiandeira',
  [K.Tear]: 'tear, tecer, pano, tecelão, tecelã',
  [K.Leite]: 'leite, ordenhar',
  [K.Poco]: 'poço, cavar poço',
  [K.Arado]: 'arado, arar',
  [K.Rega]: 'regar, irrigar',
  [K.Tijolo]: 'tijolo, pedreiro, pedreira',
  [K.Canoa]: 'canoa, canoeiro, canoeira',
  [K.Roda]: 'roda, carrinho',
  [K.Bronze]: 'bronze, estanho',
  ...Object.fromEntries(INVENCOES.map((v) => [v.k, v.busca])),
};
for (const c of CONHECIMENTOS)
  termo([c.nome, SABERES[c.id]].filter(Boolean).join(','), {
    rotulo: `sabe: ${c.nome.toLowerCase()}`,
    vale: (s, i) => s.pessoas.sabe(i, c.id),
  });

/** Palavras que só ligam a frase. "Bando" fica: serve para achar pelo nome do povo. */
const LIGACAO = new Set(
  'a o e as os de do da dos das com em no na que quem um uma mais muito muita bem sao esta estao pessoa pessoas gente todos todas sabe sabem saber anos ano tem ser alguem procurar'.split(
    ' ',
  ),
);

/** Filtros de idade: "30 anos", "mais de 40 anos", "menos de 10", "entre 20 e 30". */
function idades(texto: string, filtros: Filtro[]): string {
  const por = (rotulo: string, vale: (idade: number) => boolean) => {
    filtros.push({ rotulo, vale: (s, i) => vale(Math.floor(s.pessoas.idade[i])) });
    return ' ';
  };
  return texto
    .replace(/\b(?:entre|de) (\d+) (?:e|a) (\d+)(?: anos?)?\b/g, (_, a, b) =>
      por(`de ${a} a ${b} anos`, (x) => x >= +a && x <= +b),
    )
    .replace(/\b(?:mais de|acima de|maior que) (\d+)(?: anos?)?\b/g, (_, a) =>
      por(`mais de ${a} anos`, (x) => x > +a),
    )
    .replace(/\b(?:menos de|abaixo de|menor que) (\d+)(?: anos?)?\b/g, (_, a) =>
      por(`menos de ${a} anos`, (x) => x < +a),
    )
    .replace(/\b(\d+)(?: anos?)?\b/g, (_, a) => por(`${a} anos`, (x) => x === +a));
}

/** Até uma letra trocada, sobrando ou faltando. */
function quaseIgual(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

/** Separa o texto em filtros conhecidos e palavras soltas (nome, povo ou crença). */
function interpretar(s: Simulacao, texto: string): { filtros: Filtro[]; soltas: string[] } {
  const filtros: Filtro[] = [];
  const p = s.pessoas;
  const palavras = idades(normalizar(texto), filtros).split(' ').filter(Boolean);
  const raizes = palavras.map(raiz);
  const soltas: string[] = [];
  for (let k = 0; k < palavras.length;) {
    let n = Math.min(5, palavras.length - k);
    let f: Filtro | undefined;
    for (; n > 0; n--) if ((f = TERMOS.get(raizes.slice(k, k + n).join(' ')))) break;
    if (f) {
      if (!filtros.includes(f)) filtros.push(f);
      k += n;
      continue;
    }
    const w = palavras[k++];
    if (LIGACAO.has(w)) continue;
    // Ainda digitando ("cora..."): completa o termo, a não ser que alguém tenha esse nome.
    if (w.length >= 4) {
      let alguem = false;
      for (let i = 0; i < p.usados && !alguem; i++)
        alguem = p.vivo[i] === 1 && normalizar(p.nomes[i]).startsWith(w);
      if (!alguem) for (const [t, x] of TERMOS) if (t.startsWith(w) && (f = x)) break;
    }
    if (!f) soltas.push(w);
    else if (!filtros.includes(f)) filtros.push(f);
  }
  return { filtros, soltas };
}

/** Procura entre os vivos. Texto vazio devolve todo mundo, em ordem de nome. */
export function buscarPessoas(s: Simulacao, texto: string, limite = 60): BuscaPessoas {
  const p = s.pessoas;
  const { filtros, soltas } = interpretar(s, texto);
  const povos = s.grupos.map((g) => normalizar(g.nome));
  // Crenças cujo texto tem a palavra (só palavras de verdade, não pedaços de nome).
  const crencas = soltas.map((w) =>
    w.length < 3
      ? new Set<number>()
      : new Set(
          s.crencas.lista
            .filter((c) =>
              normalizar(c.texto)
                .split(' ')
                .some((x) => raiz(x) === raiz(w)),
            )
            .map((c) => c.id),
        ),
  );
  type Item = BuscaPessoas['lista'][number];
  type Achado = { pontos: number; ordem: number[]; item: Item };
  const ordens = filtros.flatMap((f) => (f.ordem ? [f.ordem] : []));
  const { multidao } = s;

  const procurar = (tolerante: boolean): Achado[] => {
    const achados: Achado[] = [];
    const olhar = (i: number) => {
      for (const f of filtros) if (!f.vale(s, i)) return;
      const nome = normalizar(p.nomes[i]);
      let pontos = 0;
      let crenca = '';
      for (let k = 0; k < soltas.length; k++) {
        const w = soltas[k];
        if (nome === w) pontos += 5;
        else if (nome.startsWith(w)) pontos += 4;
        else if (w.length > 1 && nome.includes(w)) pontos += 3;
        else if (w.length > 2 && povos[p.bando[i]]?.includes(w)) pontos += 2;
        else {
          let melhor = 0.25;
          let qual = -1;
          for (let q = i * MAX_CRENCAS; crencas[k].size && q < (i + 1) * MAX_CRENCAS; q++)
            if (p.crencaForca[q] > melhor && crencas[k].has(p.crencaId[q])) {
              melhor = p.crencaForca[q];
              qual = p.crencaId[q];
            }
          if (qual >= 0) {
            pontos += melhor;
            crenca = s.crencas.texto(qual);
          } else if (tolerante && w.length >= 4 && quaseIgual(nome, w)) pontos += 1;
          else return;
        }
      }
      achados.push({
        pontos,
        ordem: ordens.map((o) => o(s, i)),
        item: {
          uid: p.uid[i],
          nome: p.nomes[i],
          sexo: p.sexo[i] === 0 ? 'Mulher' : 'Homem',
          idade: Math.floor(p.idade[i]),
          povo: s.grupos[p.bando[i]]?.nome ?? '',
          lider: lider(s, i),
          marcado: s.marcados.has(p.uid[i]),
          detalhes: [
            ...filtros.flatMap((f) => (f.detalhe ? [f.detalhe(s, i)] : [])),
            ...(crenca ? [`Acredita: ${crenca}`] : []),
          ],
        },
      });
    };
    for (let i = 0; i < p.usados; i++) if (p.vivo[i]) olhar(i);
    // Quem vive longe, mas já tem nome.
    for (let q = 0; q < multidao.usados; q++) if (multidao.fichas[q]) comPessoa(s, q, olhar);
    return achados;
  };
  let achados = procurar(false);
  if (!achados.length && soltas.length) achados = procurar(true);

  achados.sort((a, b) => {
    if (a.pontos !== b.pontos) return b.pontos - a.pontos;
    for (let k = 0; k < ordens.length; k++) if (a.ordem[k] !== b.ordem[k]) return b.ordem[k] - a.ordem[k];
    return a.item.nome.localeCompare(b.item.nome, 'pt-BR') || a.item.uid - b.item.uid;
  });
  let semNome = multidao.total + s.foraDeVista;
  for (const f of multidao.fichas) if (f) semNome--;
  return {
    texto,
    total: achados.length,
    semNome,
    filtros: [...filtros.map((f) => f.rotulo), ...soltas.map((w) => `“${w}”`)],
    lista: achados.slice(0, limite).map((a) => a.item),
  };
}
