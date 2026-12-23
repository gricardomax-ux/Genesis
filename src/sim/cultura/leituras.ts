/**
 * Como as pessoas explicam o que veem Deus (ou a natureza) fazer. Cada fenômeno tem várias
 * leituras possíveis; cada um escolhe a que combina com a própria personalidade, com o que já
 * acredita e com o que os outros do grupo estão dizendo. A leitura vira uma ideia como as que
 * Deus planta: tem efeitos no comportamento, passa de boca em boca e pode separar um povo.
 */
import type { Simulacao } from '../simulacao';
import type { LeituraDoPovo } from '../../shared/poderes';
import { Acao, Fase, N_ACOES } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import { nomeCom } from '../social/grupos';
import { SEGUNDOS_POR_DIA } from '../../shared/calendario';
import { C } from './crencas';

export type Fenomeno = 'raio' | 'cura' | 'fartura' | 'praga' | 'sinal' | 'tempestade' | 'seca' | 'chuva';

/** Tom da explicação: leituras de tons diferentes se contradizem. */
const enum Tom {
  Descrente,
  Bom,
  Irado,
}

interface Leitura {
  texto: string;
  tom: Tom;
  /** Traços que puxam para esta leitura (peso; o traço conta a partir de 0,5). */
  tracos: [T, number][];
  base: [C, number][];
  acoes: [Acao, number][];
  /** O que a pessoa pensa na hora. */
  pensa: string;
}

const NADA_DEMAIS: [C, number][] = [
  [C.Deus, -0.15],
  [C.CeuFala, -0.2],
];

const LEITURAS: Record<Fenomeno, Leitura[]> = {
  raio: [
    {
      texto: 'o raio é a ira do céu contra quem faz o mal',
      tom: Tom.Irado,
      tracos: [
        [T.Fe, 0.5],
        [T.Conscienciosidade, 0.3],
        [T.Neuroticismo, 0.3],
      ],
      base: [
        [C.CeuFala, 0.3],
        [C.Deus, 0.2],
        [C.ViolenciaResolve, -0.2],
        [C.RoubarComFome, -0.2],
      ],
      acoes: [
        [Acao.RoubarComida, -0.3],
        [Acao.Brigar, -0.2],
        [Acao.Matar, -0.3],
        [Acao.Ritual, 0.12],
      ],
      pensa: 'O céu viu o que a gente fez... e não gostou.',
    },
    {
      texto: 'o raio trouxe o fogo de presente',
      tom: Tom.Bom,
      tracos: [
        [T.Curiosidade, 0.5],
        [T.Coragem, 0.3],
        [T.Criatividade, 0.3],
      ],
      base: [
        [C.FogoSagrado, 0.4],
        [C.Espiritos, 0.1],
      ],
      acoes: [
        [Acao.FazerFogo, 0.15],
        [Acao.Aquecer, 0.08],
      ],
      pensa: 'O céu jogou fogo pra nós! É um presente!',
    },
    {
      texto: 'o céu mata os inimigos do nosso povo',
      tom: Tom.Irado,
      tracos: [
        [T.Agressividade, 0.6],
        [T.Desconfianca, 0.4],
        [T.Lealdade, 0.2],
      ],
      base: [
        [C.EstranhosPerigosos, 0.3],
        [C.ViolenciaResolve, 0.15],
        [C.CeuFala, 0.15],
      ],
      acoes: [
        [Acao.Ameacar, 0.1],
        [Acao.Brigar, 0.08],
        [Acao.Proteger, 0.08],
      ],
      pensa: 'O céu está do nosso lado. Os outros que se cuidem.',
    },
    {
      texto: 'o raio cai onde quer e não quer dizer nada',
      tom: Tom.Descrente,
      tracos: [
        [T.Fe, -0.7],
        [T.Inteligencia, 0.4],
        [T.Teimosia, 0.2],
      ],
      base: NADA_DEMAIS,
      acoes: [],
      pensa: 'Caiu ali. Podia ter caído em qualquer lugar.',
    },
  ],
  cura: [
    {
      texto: 'um Deus bondoso cura quem sofre',
      tom: Tom.Bom,
      tracos: [
        [T.Fe, 0.7],
        [T.Empatia, 0.3],
      ],
      base: [
        [C.Deus, 0.4],
        [C.DividirComida, 0.1],
      ],
      acoes: [
        [Acao.Ritual, 0.12],
        [Acao.DividirComida, 0.08],
        [Acao.CuidarFilho, 0.05],
      ],
      pensa: 'A dor sumiu... Alguém lá em cima cuida de nós.',
    },
    {
      texto: 'os espíritos curam quem reza junto',
      tom: Tom.Bom,
      tracos: [
        [T.Tradicao, 0.4],
        [T.Conformismo, 0.4],
        [T.Fe, 0.3],
      ],
      base: [
        [C.Espiritos, 0.35],
        [C.TriboPrimeiro, 0.1],
      ],
      acoes: [
        [Acao.Ritual, 0.18],
        [Acao.Conversar, 0.04],
      ],
      pensa: 'Os espíritos passaram por aqui. Eu senti.',
    },
    {
      texto: 'o corpo sara sozinho com descanso',
      tom: Tom.Descrente,
      tracos: [
        [T.Fe, -0.7],
        [T.Inteligencia, 0.4],
      ],
      base: NADA_DEMAIS,
      acoes: [[Acao.Descansar, 0.05]],
      pensa: 'Dormi bem, comi bem, sarei. Só isso.',
    },
  ],
  fartura: [
    {
      texto: 'a terra dá comida a quem agradece',
      tom: Tom.Bom,
      tracos: [
        [T.Fe, 0.5],
        [T.Conscienciosidade, 0.3],
      ],
      base: [
        [C.Espiritos, 0.2],
        [C.Deus, 0.15],
        [C.NaturezaTemDono, 0.1],
      ],
      acoes: [
        [Acao.Ritual, 0.1],
        [Acao.Plantar, 0.08],
        [Acao.Coletar, 0.05],
      ],
      pensa: 'Ontem não tinha nada aqui! Obrigado, terra.',
    },
    {
      texto: 'a comida do céu é de todos',
      tom: Tom.Bom,
      tracos: [
        [T.Empatia, 0.5],
        [T.Amabilidade, 0.4],
        [T.Egoismo, -0.4],
      ],
      base: [
        [C.DividirComida, 0.35],
        [C.RoubarComFome, -0.15],
      ],
      acoes: [
        [Acao.DividirComida, 0.18],
        [Acao.GuardarComida, 0.05],
        [Acao.RoubarComida, -0.2],
      ],
      pensa: 'Tem comida pra todo mundo. Vou chamar os outros!',
    },
    {
      texto: 'o céu escolheu o nosso povo',
      tom: Tom.Irado,
      tracos: [
        [T.Narcisismo, 0.5],
        [T.Ambicao, 0.4],
        [T.Lealdade, 0.2],
      ],
      base: [
        [C.TriboPrimeiro, 0.3],
        [C.EstranhosPerigosos, 0.25],
      ],
      acoes: [
        [Acao.Ameacar, 0.08],
        [Acao.Proteger, 0.1],
        [Acao.GuardarComida, 0.1],
      ],
      pensa: 'Isso é nosso. O céu escolheu a gente.',
    },
    {
      texto: 'foi só um ano bom de frutas',
      tom: Tom.Descrente,
      tracos: [
        [T.Fe, -0.6],
        [T.Inteligencia, 0.3],
      ],
      base: NADA_DEMAIS,
      acoes: [],
      pensa: 'Que sorte! As árvores carregaram.',
    },
  ],
  praga: [
    {
      texto: 'a doença é castigo pelos nossos erros',
      tom: Tom.Irado,
      tracos: [
        [T.Fe, 0.5],
        [T.Neuroticismo, 0.4],
        [T.Conscienciosidade, 0.2],
      ],
      base: [
        [C.Deus, 0.15],
        [C.Sacrificios, 0.3],
      ],
      acoes: [
        [Acao.Ritual, 0.18],
        [Acao.RoubarComida, -0.15],
      ],
      pensa: 'Estamos pagando por alguma coisa. O que foi que fizemos?',
    },
    {
      texto: 'os estranhos trouxeram a doença',
      tom: Tom.Irado,
      tracos: [
        [T.Desconfianca, 0.6],
        [T.Agressividade, 0.3],
        [T.Empatia, -0.2],
      ],
      base: [[C.EstranhosPerigosos, 0.45]],
      acoes: [
        [Acao.Ameacar, 0.12],
        [Acao.Expulsar, 0.12],
        [Acao.FazerAlianca, -0.2],
      ],
      pensa: 'Isso começou depois que aquela gente passou por aqui.',
    },
    {
      texto: 'quem está doente deve ser cuidado longe dos outros',
      tom: Tom.Descrente,
      tracos: [
        [T.Inteligencia, 0.6],
        [T.Empatia, 0.3],
        [T.Fe, -0.3],
      ],
      base: [[C.EnterrarMortos, 0.2]],
      acoes: [
        [Acao.CuidarFilho, 0.05],
        [Acao.Enterrar, 0.15],
        [Acao.Conversar, -0.08],
      ],
      pensa: 'Quem fica perto de doente adoece. Já reparei.',
    },
    {
      texto: 'o céu nos abandonou',
      tom: Tom.Descrente,
      tracos: [
        [T.Fe, -0.3],
        [T.Neuroticismo, 0.4],
        [T.Rancor, 0.3],
      ],
      base: [
        [C.Deus, -0.35],
        [C.CeuFala, -0.3],
        [C.Espiritos, -0.15],
      ],
      acoes: [
        [Acao.Ritual, -0.2],
        [Acao.Migrar, 0.08],
      ],
      pensa: 'Rezar pra quê? Ninguém está ouvindo.',
    },
  ],
  sinal: [
    {
      texto: 'a luz no céu é um Deus que nos observa',
      tom: Tom.Bom,
      tracos: [
        [T.Fe, 0.7],
        [T.Sugestionabilidade, 0.3],
      ],
      base: [
        [C.Deus, 0.5],
        [C.CeuFala, 0.3],
      ],
      acoes: [
        [Acao.Ritual, 0.18],
        [Acao.PintarCaverna, 0.08],
      ],
      pensa: 'Tem alguém lá em cima. Olhando pra mim.',
    },
    {
      texto: 'a luz no céu são os nossos mortos',
      tom: Tom.Bom,
      tracos: [
        [T.Tradicao, 0.5],
        [T.Empatia, 0.3],
      ],
      base: [
        [C.Espiritos, 0.4],
        [C.EnterrarMortos, 0.35],
        [C.RespeitarVelhos, 0.15],
      ],
      acoes: [
        [Acao.Enterrar, 0.2],
        [Acao.Ritual, 0.1],
      ],
      pensa: 'São eles... os que já se foram. Estão bem.',
    },
    {
      texto: 'a luz no céu mostra o caminho para uma terra melhor',
      tom: Tom.Bom,
      tracos: [
        [T.Curiosidade, 0.4],
        [T.Coragem, 0.4],
        [T.Abertura, 0.3],
      ],
      base: [[C.CeuFala, 0.3]],
      acoes: [
        [Acao.Migrar, 0.15],
        [Acao.Explorar, 0.15],
      ],
      pensa: 'Ela está mostrando pra onde ir. Eu vou!',
    },
    {
      texto: 'a luz no céu anuncia o fim',
      tom: Tom.Irado,
      tracos: [
        [T.Neuroticismo, 0.7],
        [T.Desconfianca, 0.3],
      ],
      base: [
        [C.Sacrificios, 0.35],
        [C.CeuFala, 0.2],
      ],
      acoes: [
        [Acao.Ritual, 0.15],
        [Acao.GuardarComida, 0.12],
        [Acao.Explorar, -0.1],
      ],
      pensa: 'Isso não é bom. Alguma coisa terrível vem aí.',
    },
    {
      texto: 'a luz no céu é só mais uma estrela',
      tom: Tom.Descrente,
      tracos: [
        [T.Fe, -0.7],
        [T.Inteligencia, 0.3],
      ],
      base: NADA_DEMAIS,
      acoes: [],
      pensa: 'Bonita. Amanhã já passou.',
    },
  ],
  tempestade: [
    {
      texto: 'a tempestade é um Deus gritando',
      tom: Tom.Irado,
      tracos: [
        [T.Fe, 0.5],
        [T.Neuroticismo, 0.4],
      ],
      base: [
        [C.CeuFala, 0.35],
        [C.Deus, 0.2],
      ],
      acoes: [
        [Acao.Ritual, 0.15],
        [Acao.Construir, 0.05],
      ],
      pensa: 'Ele está gritando! O que ele quer da gente?',
    },
    {
      texto: 'a tempestade lava o que é ruim',
      tom: Tom.Bom,
      tracos: [
        [T.Coragem, 0.4],
        [T.Amabilidade, 0.3],
        [T.Fe, 0.2],
      ],
      base: [
        [C.Espiritos, 0.2],
        [C.ViolenciaResolve, -0.1],
      ],
      acoes: [
        [Acao.Conversar, 0.05],
        [Acao.Vingar, -0.15],
      ],
      pensa: 'Deixa cair. Depois da chuva tudo fica limpo.',
    },
    {
      texto: 'tempestade se enfrenta com um teto firme',
      tom: Tom.Descrente,
      tracos: [
        [T.Inteligencia, 0.4],
        [T.Conscienciosidade, 0.4],
        [T.Fe, -0.3],
      ],
      base: [],
      acoes: [[Acao.Construir, 0.2]],
      pensa: 'Preciso de um teto melhor que este.',
    },
  ],
  seca: [
    {
      texto: 'a seca só acaba com sacrifícios',
      tom: Tom.Irado,
      tracos: [
        [T.Fe, 0.5],
        [T.Crueldade, 0.2],
        [T.Tradicao, 0.3],
      ],
      base: [
        [C.Sacrificios, 0.45],
        [C.Espiritos, 0.15],
      ],
      acoes: [[Acao.Ritual, 0.22]],
      pensa: 'O céu fechou a mão. Temos que dar alguma coisa a ele.',
    },
    {
      texto: 'é preciso guardar comida para os tempos ruins',
      tom: Tom.Descrente,
      tracos: [
        [T.Inteligencia, 0.4],
        [T.Conscienciosidade, 0.5],
        [T.Paciencia, 0.2],
      ],
      base: [[C.TriboPrimeiro, 0.1]],
      acoes: [
        [Acao.GuardarComida, 0.22],
        [Acao.Pescar, 0.08],
      ],
      pensa: 'Da próxima vez vou ter comida guardada.',
    },
    {
      texto: 'esta terra morreu e temos que partir',
      tom: Tom.Descrente,
      tracos: [
        [T.Coragem, 0.4],
        [T.Abertura, 0.3],
        [T.Tradicao, -0.4],
      ],
      base: [],
      acoes: [
        [Acao.Migrar, 0.2],
        [Acao.Explorar, 0.12],
      ],
      pensa: 'Não tem mais nada aqui. É hora de ir embora.',
    },
    {
      texto: 'a comida que resta é dos mais fortes',
      tom: Tom.Irado,
      tracos: [
        [T.Egoismo, 0.5],
        [T.Agressividade, 0.5],
        [T.Empatia, -0.3],
      ],
      base: [
        [C.ForteManda, 0.35],
        [C.RoubarComFome, 0.3],
        [C.DividirComida, -0.3],
      ],
      acoes: [
        [Acao.RoubarComida, 0.15],
        [Acao.Ameacar, 0.12],
        [Acao.DividirComida, -0.2],
      ],
      pensa: 'Pouca comida, muita gente. Eu é que não vou passar fome.',
    },
  ],
  chuva: [
    {
      texto: 'a chuva vem quando o povo reza',
      tom: Tom.Bom,
      tracos: [
        [T.Fe, 0.6],
        [T.Conformismo, 0.3],
      ],
      base: [
        [C.CeuFala, 0.4],
        [C.Deus, 0.3],
      ],
      acoes: [
        [Acao.Ritual, 0.2],
        [Acao.Plantar, 0.05],
      ],
      pensa: 'Chuva! Ele ouviu a gente!',
    },
    {
      texto: 'depois da seca sempre vem a chuva',
      tom: Tom.Descrente,
      tracos: [
        [T.Inteligencia, 0.4],
        [T.Paciencia, 0.4],
        [T.Fe, -0.4],
      ],
      base: [],
      acoes: [[Acao.GuardarComida, 0.06]],
      pensa: 'Até que enfim. Era só esperar.',
    },
  ],
};

/** Nome do acontecimento dentro de uma frase. */
const NOME: Record<Fenomeno, string> = {
  raio: 'o raio',
  cura: 'a cura',
  fartura: 'a fartura',
  praga: 'a doença',
  sinal: 'a luz no céu',
  tempestade: 'a tempestade',
  seca: 'a seca',
  chuva: 'a chuva',
};

/** Registra a leitura como uma ideia viva do mundo e devolve o id da crença dela. */
function registrar(s: Simulacao, fenomeno: Fenomeno, l: Leitura): number {
  const id = s.crencas.criar(l.texto);
  if (s.ideias.has(id)) return id;
  const acoes = new Float32Array(N_ACOES);
  for (const [a, v] of l.acoes) acoes[a] += v;
  s.ideias.set(id, {
    crenca: id,
    texto: l.texto,
    acoes,
    base: l.base,
    conhecimentos: [],
    contagio: l.tom === Tom.Descrente ? 0.7 : 1.1,
    crentes: new Set(),
  });
  const def = s.crencas.lista[id];
  def.combina = l.base.filter(([, v]) => v > 0).map(([c]) => c);
  def.conflita = l.base.filter(([, v]) => v < 0).map(([c]) => c);
  // Explicações de tons diferentes para a mesma coisa se contradizem.
  for (const outra of LEITURAS[fenomeno]) {
    if (outra.tom === l.tom) continue;
    const k = s.crencas.lista.findIndex((c) => c.texto === outra.texto);
    if (k >= 0) def.conflita.push(k);
  }
  return id;
}

/** O quanto a leitura l convence a pessoa i. */
function convence(s: Simulacao, i: number, l: Leitura, id: number, noGrupo: number): number {
  const p = s.pessoas;
  let v = 0;
  for (const [t, w] of l.tracos) v += (p.traco(i, t) - 0.5) * w * 2;
  for (const [c, w] of l.base) v += p.crenca(i, c) * w * 0.8;
  v += p.crenca(i, id) * 0.8;
  v += Math.min(4, noGrupo) * 0.1 * (0.4 + p.traco(i, T.Conformismo));
  return v + s.rng.normal() * 0.22;
}

const DESACORDADO = (s: Simulacao, i: number) =>
  s.pessoas.acao[i] === Acao.Dormir && s.pessoas.fase[i] === Fase.Fazendo;

/**
 * Quem viu o fenômeno tira as suas conclusões. `impacto` (0 a 1) mede o quanto aquilo marca.
 * Devolve o resumo para mostrar ao jogador.
 */
export function interpretar(
  s: Simulacao,
  fenomeno: Fenomeno,
  testemunhas: number[],
  impacto: number,
  mortos = 0,
): LeituraDoPovo {
  const p = s.pessoas;
  const opcoes = LEITURAS[fenomeno];
  const total = opcoes.map(() => 0);
  // Coisas repetidas impressionam menos: o costume passa em alguns dias.
  const visto = s.costume.get(fenomeno);
  const costume = visto ? visto.n * Math.pow(0.5, (s.tempo - visto.tempo) / (4 * SEGUNDOS_POR_DIA)) : 0;
  s.costume.set(fenomeno, { n: costume + 1, tempo: s.tempo });
  const forcaBase = impacto / (1 + costume * 0.5);

  // Líderes e gente de muita fé falam primeiro, e os outros ouvem.
  const voz = (i: number) => p.traco(i, T.Fe) + (s.grupos[p.bando[i]]?.lider === p.uid[i] ? 1 : 0);
  const ordem = testemunhas
    .filter((i) => p.vivo[i] && p.idade[i] >= 5 && (fenomeno !== 'sinal' || !DESACORDADO(s, i)))
    .sort((a, b) => voz(b) - voz(a));
  const porGrupo = new Map<number, number[][]>();
  const ids = opcoes.map((l) => registrar(s, fenomeno, l));
  for (const i of ordem) {
    const g = p.bando[i];
    let lista = porGrupo.get(g);
    if (!lista) porGrupo.set(g, (lista = opcoes.map(() => [])));
    let melhor = 0;
    let maior = -Infinity;
    opcoes.forEach((l, k) => {
      const v = convence(s, i, l, ids[k], lista[k].length);
      if (v > maior) {
        maior = v;
        melhor = k;
      }
    });
    lista[melhor].push(i);
    total[melhor]++;
    marcar(s, i, fenomeno, opcoes[melhor], ids[melhor], forcaBase);
  }

  const profeta = surgeProfeta(s, porGrupo, opcoes, forcaBase);
  discutir(s, fenomeno, porGrupo, opcoes, forcaBase);
  baloes(s, porGrupo, opcoes);
  return {
    fenomeno: NOME[fenomeno],
    viram: ordem.length,
    mortos,
    leituras: opcoes
      .map((l, k) => ({ texto: l.texto, n: total[k] }))
      .filter((l) => l.n > 0)
      .sort((a, b) => b.n - a.n),
    profeta,
  };
}

/** A leitura entra na cabeça da pessoa: crença, lembrança e pensamento. */
function marcar(s: Simulacao, i: number, f: Fenomeno, l: Leitura, id: number, impacto: number): void {
  const p = s.pessoas;
  const forca = Math.min(
    0.95,
    impacto * (0.45 + p.traco(i, T.Sugestionabilidade) * 0.35 + p.traco(i, T.Fe) * 0.2),
  );
  p.definirCrenca(i, id, Math.max(p.crenca(i, id), forca));
  for (const [c, v] of l.base) p.definirCrenca(i, c, p.crenca(i, c) + v * impacto);
  if (forca >= 0.4) s.ideias.get(id)?.crentes.add(p.uid[i]);
  if (impacto < 0.3) return;
  p.sentido[i] = Math.min(100, p.sentido[i] + (l.tom === Tom.Descrente ? 0 : 25 * impacto));
  p.lembrar(i, {
    tipo: 'deus',
    texto: `Eu vi ${NOME[f]}. Para mim, ${l.texto}.`,
    forca: 0.5 + impacto * 0.4,
    tempo: s.tempo,
  });
  p.registrar(i, `${s.dataCurta()}: viu ${NOME[f]} e concluiu que ${l.texto}.`);
  s.pensamentosDeus.set(p.uid[i], { texto: l.pensa, ate: s.tempo + 90 });
}

/** Alguém de muita fé e boa de conversa pode começar a pregar o que viu. */
function surgeProfeta(
  s: Simulacao,
  porGrupo: Map<number, number[][]>,
  opcoes: Leitura[],
  impacto: number,
): LeituraDoPovo['profeta'] {
  const p = s.pessoas;
  if (impacto < 0.45) return undefined;
  let melhor = -1;
  let qual = 0;
  let maior = 1.85;
  for (const lista of porGrupo.values())
    lista.forEach((quem, k) => {
      if (opcoes[k].tom === Tom.Descrente || quem.length < 3) return;
      for (const i of quem) {
        if (p.idade[i] < 16) continue;
        const v = p.traco(i, T.Fe) + p.traco(i, T.Extroversao) * 0.7 + p.traco(i, T.Ambicao) * 0.6;
        if (v + s.rng.real() * 0.4 <= maior) continue;
        maior = v;
        melhor = i;
        qual = k;
      }
    });
  if (melhor < 0) return undefined;
  const texto = opcoes[qual].texto;
  const g = s.grupos[p.bando[melhor]];
  for (const j of porGrupo.get(p.bando[melhor])![qual]) p.ajustarRelacao(j, p.uid[melhor], 0.1, 0.15, 0.3);
  p.status[melhor] = Math.min(100, p.status[melhor] + 25);
  const def = s.ideias.get(s.crencas.criar(texto));
  if (def) {
    def.contagio = Math.min(1.8, def.contagio + 0.3);
    p.definirCrenca(melhor, def.crenca, 1);
  }
  p.registrar(melhor, `${s.dataCurta()}: começou a pregar que ${texto}.`);
  s.evento('deus', `${p.nomes[melhor]}, ${nomeCom(g, 'do')}, começou a pregar que ${texto}.`, [
    p.uid[melhor],
  ]);
  return { uid: p.uid[melhor], nome: p.nomes[melhor], texto };
}

/** Quem tirou conclusões opostas discute; gente teimosa e brava sai brigada. */
function discutir(
  s: Simulacao,
  f: Fenomeno,
  porGrupo: Map<number, number[][]>,
  opcoes: Leitura[],
  impacto: number,
): void {
  const p = s.pessoas;
  const calor = (i: number) => p.traco(i, T.Teimosia) + p.traco(i, T.Agressividade);
  const brigas: { a: number; b: number; quente: number }[] = [];
  for (const lista of porGrupo.values()) {
    // O mais esquentado de cada tom.
    const vozes = new Map<Tom, number>();
    lista.forEach((quem, k) => {
      for (const i of quem) {
        if (p.idade[i] < 14) continue;
        const atual = vozes.get(opcoes[k].tom);
        if (atual === undefined || calor(i) > calor(atual)) vozes.set(opcoes[k].tom, i);
      }
    });
    const v = [...vozes.values()].sort((a, b) => calor(b) - calor(a));
    if (v.length < 2) continue;
    const [a, b] = v;
    const quente = (calor(a) + calor(b)) / 4;
    p.ajustarRelacao(a, p.uid[b], -0.35 * quente * impacto, -0.2 * impacto);
    p.ajustarRelacao(b, p.uid[a], -0.35 * quente * impacto, -0.2 * impacto);
    if (quente * impacto > 0.38) brigas.push({ a, b, quente });
  }
  // Só as discussões mais quentes viram briga de verdade.
  brigas.sort((x, y) => y.quente - x.quente);
  for (const { a, b } of brigas.slice(0, 3)) {
    p.raiva[a] = Math.min(1, p.raiva[a] + 0.5);
    p.raiva[b] = Math.min(1, p.raiva[b] + 0.4);
    s.evento('deus', `${p.nomes[a]} e ${p.nomes[b]} brigaram por causa do que ${NOME[f]} quis dizer.`, [
      p.uid[a],
      p.uid[b],
    ]);
  }
}

/** Até três pessoas dizem em voz alta o que pensaram, uma de cada leitura. */
function baloes(s: Simulacao, porGrupo: Map<number, number[][]>, opcoes: Leitura[]): void {
  const p = s.pessoas;
  let maior: number[][] | null = null;
  let n = 0;
  for (const l of porGrupo.values()) {
    const t = l.reduce((x, q) => x + q.length, 0);
    if (t > n) {
      n = t;
      maior = l;
    }
  }
  if (!maior) return;
  maior
    .map((quem, k) => ({ quem, k }))
    .filter((x) => x.quem.length)
    .sort((a, b) => b.quem.length - a.quem.length)
    .slice(0, 3)
    .forEach(({ quem, k }) => s.balao(p.uid[quem[0]], opcoes[k].pensa));
}
