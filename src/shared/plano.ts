/**
 * O plano de uma construção: quais peças ela tem, de que são feitas e onde cada uma encaixa. Quem
 * começa a obra tira o plano da própria cabeça (ver sim/planejar.ts); daqui saem o material que ela
 * pede, o que ela oferece a quem mora nela e o lugar de cada peça, que a tela desenha uma a uma.
 *
 * Medidas em metros, com a porta para +z. Um plano nunca muda: quem reforma cria outro.
 */
import { Gesto, M, RECEITAS, type Etapa } from './materiais';

export const enum Forma {
  Tenda,
  Redonda,
  Reta,
  /** Cerca e curral. */
  Cercado,
  /** Totem. */
  Mastro,
}
export const enum Parede {
  /** Varas trançadas. */
  Tranca,
  /** Varas trançadas com barro por cima. */
  Barro,
  Pedra,
  Tronco,
  Pele,
  Palha,
  /** Barro queimado no forno, em fiadas. */
  Tijolo,
}
export const enum Telhado {
  /** Duas águas; nas redondas, um cone. */
  Duas,
  /** Uma água só, caindo para os fundos. */
  Uma,
  Quatro,
  /** Vigas com barro batido por cima. */
  Reto,
}
export const enum Fogo {
  Sem,
  /** Roda de pedras no meio da casa. */
  Chao,
  Chamine,
}
/** Enfeites, somados. */
export const enum Enfeite {
  Faixa = 1,
  Maos = 2,
  Chifres = 4,
  Pedras = 8,
  Banco = 16,
  Cranio = 32,
}

export interface Plano {
  forma: Forma;
  /** Largura e fundura; nas redondas, as duas são o diâmetro. */
  larg: number;
  fundo: number;
  /** Altura da parede de cada andar. */
  alto: number;
  esteios: number;
  /** Fiadas de pedra no pé da parede. */
  base: number;
  parede: Parede;
  portas: number;
  janelas: number;
  /** Para que lado a porta foge do meio (m). */
  portaX: number;
  telhado: Telhado;
  /** Quanto o telhado sobe acima da parede. */
  subida: number;
  /** De que se quer cobrir (material). */
  cobre: number;
  /** Camadas da cobertura; no totem, os rostos; na cerca, as varas. */
  camadas: number;
  andares: number;
  /** Altura do piso, para quem mora sobre estacas. */
  piso: number;
  anexos: number;
  varanda: number;
  fogo: Fogo;
  enfeites: number;
  /** Tinta dos enfeites (ver TINTAS). */
  cor: number;
  /** Tom do barro e das varas, e a irregularidade das mãos. */
  semente: number;
  /** De quem a ideia veio (uid), ou 0. */
  origem: number;
  /** O que quem planejou mudou em relação ao que copiou. */
  toques: string[];
  /** O que não existia em nada que a pessoa tivesse visto, ou vazio. */
  novidade: string;
  /** Quantas vezes já caiu antes de ficar de pé. */
  quedas: number;
}

const BASE: Plano = {
  forma: Forma.Redonda,
  larg: 4.3,
  fundo: 4.3,
  alto: 1.7,
  esteios: 7,
  base: 0,
  parede: Parede.Barro,
  portas: 1,
  janelas: 0,
  portaX: 0,
  telhado: Telhado.Duas,
  subida: 1.95,
  cobre: M.Palha,
  camadas: 4,
  andares: 1,
  piso: 0,
  anexos: 0,
  varanda: 0,
  fogo: Fogo.Sem,
  enfeites: 0,
  cor: 0,
  semente: 1,
  origem: 0,
  toques: [],
  novidade: '',
  quedas: 0,
};

/** O jeito mais simples de cada coisa, de quem nunca viu outra (chave: TipoConstrucao). */
export const PADRAO: Record<number, Plano> = {
  1: {
    ...BASE,
    forma: Forma.Tenda,
    larg: 4.1,
    fundo: 4.1,
    alto: 2.9,
    esteios: 10,
    parede: Parede.Pele,
    cobre: M.Pele,
    camadas: 3,
  },
  2: BASE,
  3: {
    ...BASE,
    forma: Forma.Cercado,
    larg: 36,
    fundo: 36,
    alto: 1.4,
    esteios: 60,
    parede: Parede.Tranca,
    camadas: 2,
  },
  4: { ...BASE, forma: Forma.Mastro, larg: 0.9, fundo: 0.9, alto: 4.8, esteios: 1, camadas: 3 },
  10: {
    ...BASE,
    forma: Forma.Cercado,
    larg: 8,
    fundo: 8,
    alto: 1.25,
    esteios: 18,
    parede: Parede.Tranca,
    camadas: 3,
  },
  11: {
    ...BASE,
    forma: Forma.Reta,
    larg: 6.6,
    fundo: 4.3,
    alto: 1.85,
    esteios: 10,
    base: 2,
    subida: 2.3,
    camadas: 5,
  },
  12: { ...BASE, larg: 2.7, fundo: 2.7, esteios: 6, piso: 1.1, subida: 1.45, camadas: 3 },
};
/** Onde a obra guarda comida, e não gente. */
const CELEIRO = 12;

export const temPlano = (tipo: number): boolean => PADRAO[tipo] !== undefined;
export const ehMoradia = (tipo: number): boolean => tipo === 1 || tipo === 2 || tipo === 11;

const casa = (p: Plano) => p.forma === Forma.Reta || p.forma === Forma.Redonda;
const perimetro = (p: Plano) => (p.forma === Forma.Reta ? 2 * (p.larg + p.fundo) : Math.PI * p.larg);
export const areaDe = (p: Plano): number =>
  p.forma === Forma.Reta ? p.larg * p.fundo : (Math.PI * p.larg * p.larg) / 4;

/** Raio (m) do chão que a construção ocupa. */
export function raioDoPlano(p: Plano): number {
  switch (p.forma) {
    case Forma.Tenda:
      return p.larg / 2 + 0.55;
    case Forma.Redonda:
      return p.larg / 2 + 1.1 + (p.anexos ? 1.3 : 0);
    case Forma.Reta:
      return Math.max(
        Math.hypot(p.larg, p.fundo) / 2 + 0.45,
        p.anexos ? Math.hypot(p.larg / 2 + PUXADO, p.fundo * 0.35) + 0.3 : 0,
        p.varanda ? p.fundo / 2 + 2 : 0,
      );
    case Forma.Cercado:
      return p.larg > 20 ? 18.5 : 5;
    default:
      return 1.4;
  }
}

// ---------------------------------------------------------------------------
// O que cada parte pede
// ---------------------------------------------------------------------------

/** As partes de uma obra, na ordem em que sobem do chão. */
export const enum Parte {
  Base,
  Esteios,
  Piso,
  Parede,
  Barro,
  Puxado,
  Fogo,
  Chamine,
  Amarra,
  Entalhe,
  Pintura,
  Osso,
  Volta,
  Cobrir,
}

export interface EtapaDoPlano extends Etapa {
  parte: Parte;
  /** Se não houver o material por perto, a obra segue sem isso. */
  opcional?: boolean;
}

const quanto = (n: number) => Math.max(1, Math.round(n));

/** Quanto se gasta de cada cobertura para o lugar de um feixe de palha, e do melhor ao pior. */
const COBRE: [M, number][] = [
  [M.Palha, 1],
  [M.Folha, 0.9],
  [M.Casca, 0.5],
  [M.Pele, 0.35],
  [M.Galho, 1],
];

function cobertura(p: Plano, tipo: number): EtapaDoPlano {
  if (p.telhado === Telhado.Reto && casa(p)) {
    const n = quanto(areaDe(p) * 0.55);
    return {
      parte: Parte.Cobrir,
      fazendo: 'batendo o barro do teto',
      opcoes: [
        [M.Barro, n],
        [M.Palha, n],
        [M.Galho, n],
      ],
      trabalho: n * 5,
      gesto: Gesto.Barrear,
    };
  }
  const tenda = p.forma === Forma.Tenda;
  const comum = tenda ? 3 : p.forma === Forma.Reta ? 5 : tipo === CELEIRO ? 3 : 4;
  const beira = areaDe(p) * (p.forma === Forma.Reta ? 1.57 : 1.4);
  const n =
    (tenda ? 12 * (p.larg / 4.1) ** 2 : 6.5 + 0.26 * beira) * (0.4 + (0.6 * p.camadas) / comum) +
    p.anexos * 5 +
    p.varanda * 4;
  const opcoes = COBRE.map(([m, q]): [M, number] => [m, quanto(n * q)]);
  opcoes.sort((a, b) => (b[0] === p.cobre ? 1 : 0) - (a[0] === p.cobre ? 1 : 0));
  return {
    parte: Parte.Cobrir,
    fazendo: tenda ? 'cobrindo as varas' : 'cobrindo o telhado',
    opcoes,
    trabalho: quanto(n * (tenda ? 2.5 : 4.8)),
    gesto: Gesto.Cobrir,
  };
}

const amarrar = (n: number, trabalho: number): EtapaDoPlano => ({
  parte: Parte.Amarra,
  fazendo: 'amarrando tudo',
  opcoes: [
    [M.Fibra, n],
    [M.Pele, quanto(n / 2)],
  ],
  trabalho,
  gesto: Gesto.Trancar,
});

function paredes(p: Plano): EtapaDoPlano[] {
  // Porta e janela são parede que não se faz.
  const area = (perimetro(p) - p.portas * 0.9 - p.janelas * 0.35) * p.alto * p.andares;
  const uma = (fazendo: string, m: M, n: number, cada: number, gesto: Gesto): EtapaDoPlano => ({
    parte: Parte.Parede,
    fazendo,
    opcoes: [[m, quanto(n)]],
    trabalho: quanto(n * cada),
    gesto,
  });
  switch (p.parede) {
    case Parede.Pedra:
      return [uma('assentando as paredes de pedra', M.Pedra, area * 0.72, 6, Gesto.Assentar)];
    case Parede.Tijolo:
      return [uma('subindo as fiadas de tijolo', M.Tijolo, area * 0.75, 5.5, Gesto.Assentar)];
    case Parede.Tronco:
      return [uma('empilhando os troncos da parede', M.Tronco, area * 0.3, 11, Gesto.Assentar)];
    case Parede.Pele:
      return [uma('esticando as peles da parede', M.Pele, area * 0.17, 9, Gesto.Trancar)];
    case Parede.Palha:
      return [uma('fechando as paredes de palha', M.Palha, area * 0.4, 4, Gesto.Trancar)];
  }
  const tranca = uma('trançando as paredes', M.Galho, area * 0.4, 3.6, Gesto.Trancar);
  if (p.parede === Parede.Tranca) return [tranca];
  const n = quanto(area * 0.46);
  return [
    tranca,
    {
      parte: Parte.Barro,
      fazendo: 'barreando as paredes',
      opcoes: [[M.Barro, n]],
      trabalho: n * 6,
      gesto: Gesto.Barrear,
    },
  ];
}

/** Uma etapa de um material só, com o trabalho por unidade. */
const parte = (
  q: Parte,
  fazendo: string,
  opcoes: [M, number][],
  trabalho: number,
  gesto: Gesto,
  opcional = false,
): EtapaDoPlano => ({ parte: q, fazendo, opcoes, trabalho, gesto, ...(opcional ? { opcional } : {}) });

function receita(p: Plano, tipo: number): EtapaDoPlano[] {
  const l: EtapaDoPlano[] = [];
  if (p.forma === Forma.Cercado) {
    const grande = tipo === 3;
    const n = p.esteios * (p.alto / (grande ? 1.4 : 1.25));
    return [
      parte(
        Parte.Esteios,
        'fincando os mourões',
        [
          [M.Galho, quanto(n * (grande ? 0.5 : 0.78))],
          [M.Tronco, quanto(n * (grande ? 0.25 : 0.33))],
        ],
        quanto(n * (grande ? 2 : 2.8)),
        Gesto.Fincar,
      ),
      parte(
        Parte.Parede,
        'passando as varas',
        [[M.Galho, quanto(p.esteios * p.camadas * 0.215)]],
        quanto(p.esteios * p.camadas * 0.7),
        Gesto.Trancar,
      ),
    ];
  }
  if (p.forma === Forma.Mastro) {
    const rostos = p.camadas;
    return [
      parte(
        Parte.Esteios,
        'erguendo o tronco',
        [[M.Tronco, quanto(rostos * 0.66)]],
        20 + rostos * 7,
        Gesto.Fincar,
      ),
      parte(Parte.Base, 'calçando com pedras', [[M.Pedra, 4]], 20, Gesto.Assentar),
      parte(
        Parte.Entalhe,
        'entalhando os rostos',
        [
          [M.Silex, 2],
          [M.Pedra, 1],
        ],
        rostos * 37,
        Gesto.Entalhar,
      ),
      parte(
        Parte.Pintura,
        'pintando os rostos',
        [
          [M.Ocre, 2],
          [M.Barro, 2],
          [M.Carvao, 2],
        ],
        30,
        Gesto.Barrear,
      ),
    ];
  }
  if (p.forma === Forma.Tenda) {
    l.push(
      parte(
        Parte.Esteios,
        'armando as varas',
        [
          [M.Galho, quanto(p.esteios * 0.9)],
          [M.Osso, quanto(p.esteios * 0.6)],
        ],
        p.esteios * 3,
        Gesto.Fincar,
      ),
      amarrar(2, 14),
    );
  } else {
    if (p.base) {
      const n = quanto((perimetro(p) * p.base) / 4.36);
      l.push(
        parte(Parte.Base, 'assentando a base de pedra', [[M.Pedra, n]], n * 6, Gesto.Assentar, p.base < 2),
      );
    }
    const n = quanto(p.esteios * 0.7 * (p.andares > 1 ? 1.5 : 1));
    l.push(
      parte(
        Parte.Esteios,
        p.piso ? 'fincando as estacas' : 'fincando os esteios',
        [
          [M.Tronco, n],
          [M.Galho, quanto(n * 2.86)],
          [M.Osso, quanto(n * 1.6)],
        ],
        20 + p.esteios * 5,
        Gesto.Fincar,
      ),
    );
    if (p.piso || p.andares > 1) {
      const q = quanto(6 + areaDe(p) * 0.6 * ((p.piso ? 1 : 0) + p.andares - 1));
      l.push(
        parte(
          Parte.Piso,
          p.piso ? 'armando o piso alto' : 'armando o andar de cima',
          [[M.Galho, q]],
          q * 4,
          Gesto.Trancar,
        ),
      );
    }
    l.push(...paredes(p));
    if (p.anexos || p.varanda) {
      const q = p.anexos * 10 + p.varanda * 5;
      l.push(
        parte(
          Parte.Puxado,
          p.anexos ? 'erguendo o cômodo de trás' : 'armando a varanda',
          [[M.Galho, q]],
          q * 4,
          Gesto.Fincar,
        ),
      );
    }
    if (p.fogo) {
      l.push(parte(Parte.Fogo, 'arrumando as pedras do fogo', [[M.Pedra, 4]], 20, Gesto.Assentar, true));
      if (p.fogo === Fogo.Chamine)
        l.push(parte(Parte.Chamine, 'subindo a chaminé', [[M.Barro, 6]], 45, Gesto.Barrear, true));
    }
    l.push(amarrar(quanto(perimetro(p) / 5.2), 20));
  }
  if (p.enfeites & (Enfeite.Faixa | Enfeite.Maos))
    l.push(
      parte(
        Parte.Pintura,
        'pintando a parede',
        [
          [M.Ocre, 2],
          [M.Carvao, 2],
        ],
        26,
        Gesto.Barrear,
        true,
      ),
    );
  if (p.enfeites & (Enfeite.Chifres | Enfeite.Cranio))
    l.push(parte(Parte.Osso, 'pendurando os ossos', [[M.Osso, 2]], 14, Gesto.Trancar, true));
  if (p.enfeites & (Enfeite.Pedras | Enfeite.Banco))
    l.push(parte(Parte.Volta, 'arrumando a entrada', [[M.Pedra, 3]], 18, Gesto.Assentar, true));
  l.push(cobertura(p, tipo));
  return l;
}

const receitas = new WeakMap<Plano, EtapaDoPlano[]>();
/** O que a obra pede, na ordem em que sobe do chão. */
export function receitaDoPlano(p: Plano, tipo: number): EtapaDoPlano[] {
  let r = receitas.get(p);
  if (!r) receitas.set(p, (r = receita(p, tipo)));
  return r;
}

/** Receita do jeito mais simples de cada coisa. */
export const receitaDoTipo = (tipo: number): Etapa[] =>
  PADRAO[tipo] ? receitaDoPlano(PADRAO[tipo], tipo) : (RECEITAS[tipo] ?? []);

// ---------------------------------------------------------------------------
// O que a construção oferece
// ---------------------------------------------------------------------------

export interface Efeitos {
  /** Quantos dormem dentro. */
  vagas: number;
  /** Quanto esquenta quem dorme nela. */
  calor: number;
  /** De 0 a 1 (ou pouco mais): abaixo de 0,6 pode cair. */
  firmeza: number;
  /** Quanto chama a atenção de quem passa. */
  graca: number;
  /** Dias que a cobertura aguenta sem conserto. */
  dura: number;
}

/** Vagas numa casa: cabem nos bits da máscara de quem dorme (ver sobrevivencia.ts). */
export const MAX_VAGAS = 16;
const CALOR_PAREDE = [17, 28, 25, 32, 19, 20, 33];
const CALOR_COBRE: Record<number, number> = {
  [M.Palha]: 10,
  [M.Folha]: 7,
  [M.Casca]: 8,
  [M.Pele]: 10,
  [M.Galho]: 4,
};
const DURA_COBRE: Record<number, number> = {
  [M.Palha]: 150,
  [M.Folha]: 85,
  [M.Casca]: 130,
  [M.Pele]: 115,
  [M.Galho]: 75,
};

/** Esteios que uma casa desse tamanho pede para ficar bem de pé. */
export const esteiosBons = (p: Plano): number =>
  Math.ceil((p.forma === Forma.Reta ? perimetro(p) / 2.3 : perimetro(p) / 2.1) * (p.andares > 1 ? 1.25 : 1));

function firmeza(p: Plano): number {
  if (p.forma === Forma.Tenda) return Math.min(1, 0.45 + p.esteios * 0.055);
  if (!casa(p)) return 1;
  const pesada = p.parede === Parede.Pedra || p.parede === Parede.Tronco || p.parede === Parede.Tijolo;
  let f = 0.24 + 0.55 * Math.min(1.2, p.esteios / esteiosBons(p)) + p.base * 0.035;
  f += pesada ? 0.1 : p.parede === Parede.Barro ? 0.04 : 0;
  f -= Math.max(0, p.alto - 2) * 0.3;
  if (p.andares > 1) f -= 0.5 - p.base * 0.05 - (pesada ? 0.12 : 0);
  if (p.telhado === Telhado.Reto) f -= 0.2;
  // Pedra em cima de estaca pesa demais.
  if (p.piso > 0.5) f -= p.larg < 3.5 ? 0 : p.parede === Parede.Pedra ? 0.5 : 0.1;
  f -= Math.max(0, Math.max(p.larg, p.fundo) - 7.5) * 0.06;
  f -= Math.max(0, (p.portas + p.janelas - 3) * 0.03);
  return Math.max(0, f);
}

function calcular(p: Plano, tipo: number): Efeitos {
  const tenda = p.forma === Forma.Tenda;
  const cabem = tenda ? areaDe(p) / 3.2 : p.forma === Forma.Reta ? areaDe(p) / 3.5 : areaDe(p) / 2.4;
  const moram = ehMoradia(tipo) && (tenda || casa(p));
  const vagas = moram ? Math.floor(cabem * (p.andares > 1 ? 1.7 : 1) + p.anexos * 3) : 0;
  const reto = p.telhado === Telhado.Reto;
  const cobre = (reto ? 10 : (CALOR_COBRE[p.cobre] ?? 6)) * (0.55 + 0.45 * Math.min(1.5, p.camadas / 4));
  const calor = tenda
    ? 14 + cobre * 1.15
    : 5 +
      CALOR_PAREDE[p.parede] +
      cobre +
      (p.forma === Forma.Reta ? 4 : 0) +
      p.base * 1.2 +
      [0, 7, 11][p.fogo] +
      (p.piso > 0.5 ? 2 : 0) -
      (p.portas - 1) * 4 -
      p.janelas * 1.4;
  let bits = 0;
  for (let e = p.enfeites; e; e >>= 1) bits += e & 1;
  const graca =
    bits * 0.09 +
    areaDe(p) * 0.008 +
    (p.andares - 1) * 0.35 +
    p.varanda * 0.15 +
    p.anexos * 0.1 +
    p.janelas * 0.03 +
    (p.fogo === Fogo.Chamine ? 0.12 : 0) +
    (p.parede === Parede.Pedra ? 0.2 : p.parede === Parede.Tronco ? 0.12 : 0);
  return {
    vagas: Math.max(0, Math.min(MAX_VAGAS, vagas)),
    calor,
    firmeza: firmeza(p),
    graca,
    dura: reto ? 150 : (DURA_COBRE[p.cobre] ?? 80) * (0.5 + p.camadas / 8),
  };
}
const efeitos = new WeakMap<Plano, Efeitos>();
export function efeitosDe(p: Plano, tipo: number): Efeitos {
  let e = efeitos.get(p);
  if (!e) efeitos.set(p, (e = calcular(p, tipo)));
  return e;
}

/** Onde fica a porta da frente, do lado de fora: [x, z] a partir do meio da casa. */
export function portaDo(p: Plano): [number, number] {
  if (p.forma === Forma.Reta) return [centrosDasPortas(p)[0], p.fundo / 2 + 1.3];
  return [0, p.larg / 2 + (p.forma === Forma.Tenda ? 0.4 : 0.85)];
}

/** Meio de cada porta na frente de uma casa reta. */
function centrosDasPortas(p: Plano): number[] {
  const folga = p.larg / 2 - 0.9;
  if (p.portas <= 1) return [Math.max(-folga, Math.min(folga, p.portaX))];
  return [-p.larg * 0.27, p.larg * 0.27];
}

/** Lugar para deitar: [x, z, giro] a partir do meio, com a cabeça para longe da parede. */
export function vagaDo(p: Plano, tipo: number, v: number): [number, number, number] {
  const n = efeitosDe(p, tipo).vagas;
  if (p.forma !== Forma.Reta) {
    // Deitados em estrela: pés junto da parede, cabeça para o meio.
    const dentro = Math.max(1, n - p.anexos * 3);
    const r = p.larg / 2 - (p.forma === Forma.Tenda ? 0.6 : 0.25);
    const a = Math.PI / dentro + ((v % dentro) / dentro) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r, a];
  }
  // Duas fileiras ao longo da casa, com um corredor no meio.
  const dentro = Math.max(2, n - p.anexos * 3);
  if (v >= dentro && p.anexos) {
    const q = v - dentro;
    const lado = q < 3 ? 1 : -1;
    return [lado * (p.larg / 2 + 1.1), ((q % 3) - 1) * 0.75, (lado * Math.PI) / 2];
  }
  const fila = Math.ceil(dentro / 2);
  const passo = (p.larg - 0.6) / fila;
  const lz = p.fundo / 2 - 1;
  return [-p.larg / 2 + 0.3 + passo * ((v % fila) + 0.5), v < fila ? -lz : lz, v < fila ? Math.PI : 0];
}

/** O ponto (l para o lado, f para a porta) fica dentro de uma parede? Conta a largura do corpo. */
export function naParedeDo(p: Plano, l: number, f: number): boolean {
  if (p.forma === Forma.Reta) {
    const [x, z] = [Math.abs(l), Math.abs(f)];
    const [mx, mz] = [p.larg / 2, p.fundo / 2];
    const vao = f > 0 && centrosDasPortas(p).some((c) => Math.abs(l - c) < 0.55);
    return x < mx + 0.3 && z < mz + 0.3 && !(x < mx - 0.35 && z < mz - 0.35) && !vao;
  }
  if (p.forma !== Forma.Redonda) return false;
  const d = Math.hypot(l, f);
  if (p.larg < 3.5) return d < p.larg / 2 + 0.3;
  const r = p.larg / 2;
  const vao = (f > 0 || p.portas > 1) && Math.abs(l) < 0.55;
  return d > r - 0.3 && d < r + 0.35 && !vao;
}

// ---------------------------------------------------------------------------
// As peças, uma a uma
// ---------------------------------------------------------------------------

/** Tipos de peça que a tela sabe desenhar. */
export const enum Pc {
  Galho,
  Tora,
  Tranca,
  Barro,
  Pedras,
  Troncos,
  Pele,
  Palha,
  /** Volta inteira de cobertura, mais estreita em cima. */
  Cone,
  /** Pano em volta das varas, aberto na frente. */
  Lona,
  /** Faixa reta de cobertura. */
  Agua,
  Cumeeira,
  Amarra,
  Pedra,
  ChaoReto,
  ChaoRedondo,
  Couro,
  Faixa,
  Maos,
  Chifres,
  Cranio,
  Chamine,
  Laje,
  Rosto,
  Tinta,
  Asa,
  /** Parede e telhado lisos, para ver de longe. */
  Liso,
  LisoCone,
}
export const N_PECAS = 28;

export interface Peca {
  pc: Pc;
  /** Em que parte da obra entra, e a ordem dentro dela. */
  parte: Parte;
  /** Pé da peça (ou começo dela, nas compridas). */
  x: number;
  y: number;
  z: number;
  /** Giro em volta do eixo vertical e tombo para trás. */
  giro: number;
  tombo: number;
  /** Largura, altura e grossura; nas compridas, raio, comprimento e raio. */
  larg: number;
  alto: number;
  fundo: number;
  /** Ângulo que a peça percorre, nas paredes redondas. */
  curva: number;
  /** Quanto a largura encolhe até o alto (1 = nada) e quanto o alto cai de um lado para o outro. */
  topo: number;
  queda: number;
  /** De que é feita, quando a mesma peça serve em vários materiais (ou -1). */
  m: number;
  /** Nas compridas, a outra ponta. */
  ate?: [number, number, number];
  /** Tinta (ver TINTAS), ou -1. */
  tinta: number;
  n: number;
  /** Entre que momentos da obra a peça é feita. */
  de: number;
  fim: number;
}

/** Lado (m) de um cômodo puxado para fora. */
const PUXADO = 2.2;
/** Largura de porta e de janela. */
const PORTA = 0.95;
const JANELA = 0.66;
const PECA_DA_PAREDE = [Pc.Tranca, Pc.Barro, Pc.Pedras, Pc.Troncos, Pc.Pele, Pc.Palha, Pc.Liso];
const GROSSURA = [0.09, 0.24, 0.4, 0.26, 0.06, 0.16, 0.22];

/** Sorteio fixo, igual na simulação e na tela. */
const sorte = (n: number): number => {
  const h = Math.sin(n * 78.233 + 3.1) * 43758.5453;
  return h - Math.floor(h);
};

class Montagem {
  readonly l: Peca[] = [];
  private n = 0;
  constructor(readonly p: Plano) {}

  por(pc: Pc, parte: Parte, x: number, y: number, z: number, o: Partial<Peca> = {}): Peca {
    const q: Peca = {
      pc,
      parte,
      x,
      y,
      z,
      giro: 0,
      tombo: 0,
      larg: 1,
      alto: 1,
      fundo: 1,
      curva: 0,
      topo: 1,
      queda: 0,
      m: -1,
      tinta: -1,
      n: this.n++,
      de: 0,
      fim: 0,
      ...o,
    };
    this.l.push(q);
    return q;
  }

  /** Peça comprida, de um ponto a outro. */
  vara(
    parte: Parte,
    a: [number, number, number],
    b: [number, number, number],
    r: number,
    pc: Pc.Galho | Pc.Tora = Pc.Galho,
    m = -1,
  ): void {
    const alto = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.por(pc, parte, ...a, { ate: b, larg: r, fundo: r, alto, m });
  }

  /** Irregularidade da mão de quem fez, entre -1 e 1. */
  mao(k: number): number {
    return sorte(this.p.semente * 13.7 + k) * 2 - 1;
  }
}

/** Um pedaço de parede entre dois encaixes. */
interface Trecho {
  x: number;
  z: number;
  giro: number;
  larg: number;
  curva: number;
  vao: '' | 'porta' | 'janela';
}

/** Divide `de`..`ate` em pedaços de até ~1,3 m. */
function dividir(de: number, ate: number, passo: number): [number, number][] {
  const n = Math.max(1, Math.round((ate - de) / passo));
  const l: [number, number][] = [];
  for (let k = 0; k < n; k++) l.push([de + ((ate - de) * k) / n, de + ((ate - de) * (k + 1)) / n]);
  return l;
}

/** Corta uma linha de parede nos vãos: devolve [começo, fim, vão]. */
function cortar(
  de: number,
  ate: number,
  vaos: [number, number, 'porta' | 'janela'][],
  passo: number,
): [number, number, Trecho['vao']][] {
  const l: [number, number, Trecho['vao']][] = [];
  let em = de;
  for (const [meio, larg, tipo] of [...vaos].sort((a, b) => a[0] - b[0])) {
    const [a, b] = [meio - larg / 2, meio + larg / 2];
    if (a < em - 0.01 || b > ate + 0.01) continue;
    if (a - em > 0.05) for (const [u, v] of dividir(em, a, passo)) l.push([u, v, '']);
    l.push([a, b, tipo]);
    em = b;
  }
  if (ate - em > 0.05) for (const [u, v] of dividir(em, ate, passo)) l.push([u, v, '']);
  return l;
}

/** A volta da casa num andar, dividida em pedaços. */
export function trechos(p: Plano, andar: number, passo = 1.25): Trecho[] {
  const l: Trecho[] = [];
  const portas = andar ? 0 : p.portas;
  if (p.forma === Forma.Redonda) {
    const R = p.larg / 2;
    const volta = Math.PI * 2;
    const vaos: [number, number, 'porta' | 'janela'][] = [];
    if (portas) vaos.push([0, PORTA / R, 'porta']);
    if (portas > 1) vaos.push([Math.PI, PORTA / R, 'porta']);
    const onde = [1.25, -1.25, 2.2, -2.2, 1.75, -1.75];
    for (let k = 0; k < p.janelas && k < onde.length; k++)
      vaos.push([(onde[k] + volta) % volta, JANELA / R, 'janela']);
    // A volta começa na borda da porta, para nenhum vão ficar partido ao meio.
    const de = portas ? -PORTA / R / 2 : 0;
    for (const [a, b, vao] of cortar(de, de + volta, vaos, passo / R)) {
      const g = (a + b) / 2;
      l.push({ x: Math.sin(g) * R, z: Math.cos(g) * R, giro: g, larg: (b - a) * R, curva: b - a, vao });
    }
    return l;
  }
  const [mx, mz] = [p.larg / 2, p.fundo / 2];
  const frente: [number, number, 'porta' | 'janela'][] = [];
  if (portas) for (const c of centrosDasPortas(p)) frente.push([c, PORTA, 'porta']);
  const lados: [number, number, 'porta' | 'janela'][][] = [frente, [], [], []];
  // Janelas: primeiro na frente, onde se vê quem chega; depois em volta.
  const c0 = frente.map((v) => v[0]);
  const livre = (c: number) => c0.every((d) => Math.abs(c - d) > 1) && Math.abs(c) < mx - 0.4;
  const vagos: [number, number][] = [];
  for (const c of [mx * 0.62, -mx * 0.62, 0]) if (livre(c)) vagos.push([0, c]);
  if (p.anexos < 1 || andar) vagos.push([1, 0]);
  if (p.anexos < 2 || andar) vagos.push([3, 0]);
  vagos.push([2, mx * 0.5], [2, -mx * 0.5]);
  for (const [lado, c] of vagos.slice(0, p.janelas)) lados[lado].push([c, JANELA, 'janela']);
  lados.forEach((vaos, lado) => {
    const m = lado % 2 ? mz : mx;
    const giro = [0, Math.PI / 2, Math.PI, -Math.PI / 2][lado];
    const [cos, sen] = [Math.cos(giro), Math.sin(giro)];
    const longe = lado % 2 ? mx : mz;
    for (const [a, b, vao] of cortar(-m, m, vaos, passo)) {
      const c = (a + b) / 2;
      l.push({ x: c * cos + longe * sen, z: -c * sen + longe * cos, giro, larg: b - a, curva: 0, vao });
    }
  });
  return l;
}

function erguerParedes(o: Montagem, andar: number, longe: boolean): void {
  const { p } = o;
  const y = p.piso + andar * (p.alto + 0.14);
  const g = GROSSURA[p.parede] * (longe ? 1.2 : 1);
  // Barro vai por cima da trança: são duas peças em cada lugar.
  const camadas: [Pc, Parte, number][] = longe
    ? [[Pc.Liso, p.parede === Parede.Barro ? Parte.Barro : Parte.Parede, g]]
    : p.parede === Parede.Barro
      ? [
          [Pc.Tranca, Parte.Parede, 0.09],
          [Pc.Barro, Parte.Barro, g],
        ]
      : [[PECA_DA_PAREDE[p.parede], Parte.Parede, g]];
  const lista = trechos(p, andar, longe ? 99 : 1.25);
  // Embaixo do telhado que desce, a parede grossa para um pouco antes.
  const reta = p.forma === Forma.Reta;
  const inc =
    andar < p.andares - 1 || p.telhado === Telhado.Reto
      ? 0
      : (p.subida * (p.telhado === Telhado.Uma ? 0.6 : 1)) /
        (!reta ? p.larg / 2 : p.telhado === Telhado.Uma ? p.fundo : Math.min(p.larg, p.fundo) / 2);
  const desce = (t: Trecho) => {
    const lateral = reta && Math.abs(Math.cos(t.giro)) < 0.1;
    if (lateral && p.telhado !== Telhado.Quatro) return 0;
    return p.telhado === Telhado.Uma && Math.cos(t.giro) > 0.5 ? 0 : (g / 2) * inc;
  };
  for (const [pc, parte, fundo] of camadas)
    for (const t of lista) {
      const placa = (de: number, ate: number) =>
        o.por(pc, parte, t.x, y + de, t.z, {
          giro: t.giro,
          larg: t.larg + 0.02,
          alto: ate - de,
          fundo,
          curva: t.curva,
          m: p.parede,
        });
      const topo = p.alto - desce(t);
      if (!t.vao) placa(-0.03, topo);
      else if (t.vao === 'janela') {
        placa(-0.03, p.alto * 0.48);
        if (topo > p.alto * 0.85) placa(p.alto * 0.82, topo);
      } else if (topo > 1.72) placa(1.62, topo);
      if (longe && t.vao)
        o.por(Pc.Liso, Parte.Parede, t.x, t.vao === 'porta' ? y : y + p.alto * 0.45, t.z, {
          giro: t.giro,
          larg: t.larg,
          alto: t.vao === 'porta' ? Math.min(1.65, p.alto) : p.alto * 0.38,
          fundo: 0.05,
          curva: t.curva,
          tinta: ESCURO,
        });
    }
  if (longe) return;
  const c = p.alto;
  for (const t of lista) {
    if (!t.vao) continue;
    // Moldura: umbrais e verga.
    const R = p.larg / 2;
    const lado = (s: number, fora: number): [number, number] => {
      if (t.curva) {
        const a = t.giro + (s * t.curva) / 2;
        return [Math.sin(a) * (R + fora), Math.cos(a) * (R + fora)];
      }
      const m = (s * t.larg) / 2;
      return [
        t.x + m * Math.cos(t.giro) + fora * Math.sin(t.giro),
        t.z - m * Math.sin(t.giro) + fora * Math.cos(t.giro),
      ];
    };
    const [a, b] = [lado(-1.12, 0.09), lado(1.12, 0.09)];
    const porta = t.vao === 'porta';
    const [baixo, alto] = porta ? [0, Math.min(1.66, c)] : [c * 0.46, c * 0.83];
    for (const q of [a, b]) o.vara(Parte.Parede, [q[0], y + baixo, q[1]], [q[0], y + alto, q[1]], 0.05);
    o.vara(Parte.Parede, [a[0], y + alto, a[1]], [b[0], y + alto, b[1]], porta ? 0.075 : 0.045);
    if (!porta) o.vara(Parte.Parede, [a[0], y + baixo, a[1]], [b[0], y + baixo, b[1]], 0.045);
    else {
      // Uma pele caída na entrada.
      const [px, pz] = lado(-0.42, 0.12);
      o.por(Pc.Couro, Parte.Cobrir, px, y + 0.1, pz, {
        giro: t.giro,
        larg: 0.5,
        alto: alto - 0.12,
        fundo: 1,
      });
    }
  }
}

/** Uma água de cobertura: faixas da beira ao alto, uma por cima da outra. */
function agua(
  o: Montagem,
  a: {
    /** Meio da beira de baixo. */
    x: number;
    z: number;
    y: number;
    giro: number;
    larg: number;
    /** Largura lá em cima. */
    larg1: number;
    /** Quanto anda para dentro e quanto sobe. */
    corre: number;
    sobe: number;
    camadas: number;
  },
  longe: boolean,
): void {
  const n = longe ? 1 : a.camadas;
  const comprido = Math.hypot(a.corre, a.sobe);
  const tombo = Math.atan2(a.corre, a.sobe);
  const [sen, cos] = [Math.sin(a.giro), Math.cos(a.giro)];
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const t1 = Math.min(1, (k + 1.3) / n);
    const w0 = a.larg + (a.larg1 - a.larg) * t;
    const w1 = a.larg + (a.larg1 - a.larg) * t1;
    const sobra = longe ? 0 : 0.05 - k * 0.004;
    o.por(
      longe ? Pc.Liso : Pc.Agua,
      Parte.Cobrir,
      a.x - sen * a.corre * t,
      a.y + a.sobe * t + sobra,
      a.z - cos * a.corre * t,
      {
        giro: a.giro,
        tombo,
        larg: w0,
        topo: Math.max(0.001, w1 / w0),
        alto: comprido * (t1 - t),
        fundo: longe ? 0.16 : 1,
        m: o.p.cobre,
      },
    );
  }
}

/** Empena: o pedaço de parede entre a parede e o telhado. */
function empena(
  o: Montagem,
  x: number,
  y: number,
  z: number,
  giro: number,
  larg: number,
  alto: number,
  queda: number,
) {
  o.por(Pc.Tranca, Parte.Parede, x, y, z, {
    giro,
    larg,
    alto: queda ? alto / 2 : alto,
    fundo: 0.08,
    topo: queda ? 1 : 0.02,
    queda: queda * 2,
    m: Parede.Tranca,
  });
}

function cobrirReta(o: Montagem, longe: boolean): void {
  const { p } = o;
  const [mx, mz] = [p.larg / 2, p.fundo / 2];
  const y = p.piso + p.alto + (p.andares - 1) * (p.alto + 0.14);
  const beira = 0.6;
  const varas = (n: number, f: (t: number) => [[number, number, number], [number, number, number]]) => {
    if (!longe) for (let k = 0; k < n; k++) o.vara(Parte.Amarra, ...f(n > 1 ? k / (n - 1) : 0.5), 0.05);
  };
  const nv = Math.max(4, Math.round(p.larg * 1.1));
  if (p.telhado === Telhado.Reto) {
    if (!longe)
      for (let k = 0; k < Math.round(p.larg / 0.95); k++) {
        const x = -mx + 0.4 + k * ((p.larg - 0.8) / Math.max(1, Math.round(p.larg / 0.95) - 1));
        o.vara(Parte.Amarra, [x, y + 0.06, -mz - 0.4], [x, y + 0.08, mz + 0.45], 0.085, Pc.Tora);
      }
    o.por(longe ? Pc.Liso : Pc.Barro, Parte.Cobrir, 0, y + 0.26, mz + 0.12, {
      tombo: Math.PI / 2,
      larg: p.larg + 0.3,
      alto: p.fundo + 0.24,
      fundo: 0.24,
      m: Parede.Barro,
    });
    // A beirada que segura a água da chuva.
    for (const t of trechos({ ...p, portas: 0, janelas: 0 }, 0, 99))
      o.por(longe ? Pc.Liso : Pc.Barro, Parte.Cobrir, t.x, y + 0.3, t.z, {
        giro: t.giro,
        larg: t.larg + 0.2,
        alto: 0.26,
        fundo: 0.2,
        m: Parede.Barro,
      });
    return;
  }
  const c = { camadas: p.camadas };
  if (p.telhado === Telhado.Uma) {
    // Sobe dos fundos para a frente: a parede da frente fica mais alta.
    const sobe = p.subida * 0.6;
    const corre = p.fundo + beira * 1.6;
    const inc = sobe / p.fundo;
    agua(
      o,
      {
        x: 0,
        z: -mz - beira,
        y: y - beira * inc,
        giro: Math.PI,
        larg: p.larg + 1,
        larg1: p.larg + 1,
        corre,
        sobe: corre * inc,
        ...c,
      },
      longe,
    );
    o.por(longe ? Pc.Liso : Pc.Tranca, Parte.Parede, 0, y - 0.03, mz, {
      larg: p.larg,
      alto: sobe,
      fundo: 0.08,
      m: Parede.Tranca,
    });
    empena(o, mx, y - 0.03, 0, Math.PI / 2, p.fundo, sobe, -1);
    empena(o, -mx, y - 0.03, 0, -Math.PI / 2, p.fundo, sobe, 1);
    varas(nv, (t) => {
      const x = -mx - 0.3 + t * (p.larg + 0.6);
      return [
        [x, y - beira * inc - 0.05, -mz - beira],
        [x, y + sobe + 0.6 * inc - 0.05, mz + 0.6],
      ];
    });
    return;
  }
  const inc = p.subida / mz;
  // Na frente a beira é curta, para não tapar a porta.
  const frente = p.varanda ? 0 : 0.38;
  if (p.telhado === Telhado.Quatro) {
    const inc4 = p.subida / Math.min(mx, mz);
    const corre = Math.min(mx, mz) + beira;
    const [L, F] = [p.larg + beira * 2, p.fundo + beira * 2];
    const cume = Math.max(0.05, L - corre * 2);
    const lado = Math.max(0.05, F - corre * 2);
    const base = { y: y - beira * inc4, corre, sobe: corre * inc4, ...c };
    agua(o, { ...base, x: 0, z: mz + beira, giro: 0, larg: L, larg1: cume }, longe);
    agua(o, { ...base, x: 0, z: -mz - beira, giro: Math.PI, larg: L, larg1: cume }, longe);
    agua(o, { ...base, x: mx + beira, z: 0, giro: Math.PI / 2, larg: F, larg1: lado }, longe);
    agua(o, { ...base, x: -mx - beira, z: 0, giro: -Math.PI / 2, larg: F, larg1: lado }, longe);
    const alto = y + p.subida;
    if (!longe) {
      o.vara(Parte.Amarra, [-cume / 2, alto, 0], [cume / 2, alto, 0], 0.09, Pc.Tora);
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        o.vara(
          Parte.Amarra,
          [sx * (mx + 0.4), y - 0.4 * inc4, sz * (mz + 0.4)],
          [(sx * cume) / 2, alto + 0.05, 0],
          0.06,
        );
      varas(Math.max(2, nv - 3), (t) => {
        const x = (t - 0.5) * cume;
        return [
          [x, y - 0.4 * inc4, mz + 0.4],
          [x, alto + 0.05, 0],
        ];
      });
      o.por(Pc.Cumeeira, Parte.Cobrir, 0, alto + 0.07, 0, {
        larg: cume + 0.5,
        alto: 1,
        fundo: 1,
        m: p.cobre,
      });
    }
    return;
  }
  // Duas águas.
  const cume = y + p.subida;
  const W = p.larg + 1.05;
  for (const s of [1, -1]) {
    const b = s > 0 ? frente : beira;
    const corre = mz + b;
    agua(
      o,
      {
        x: 0,
        z: s * corre,
        y: cume - corre * inc,
        giro: s > 0 ? 0 : Math.PI,
        larg: W,
        larg1: W,
        corre,
        sobe: corre * inc,
        ...c,
      },
      longe,
    );
    varas(nv, (t) => {
      const x = -mx - 0.25 + t * (p.larg + 0.5);
      return [
        [x, cume - (mz + b - 0.1) * inc - 0.05, s * (mz + b - 0.1)],
        [x + 0.04, cume + 0.26, -s * 0.3],
      ];
    });
    if (longe)
      o.por(Pc.Liso, Parte.Parede, s * mx, y - 0.05, 0, {
        giro: (s * Math.PI) / 2,
        larg: p.fundo,
        alto: p.subida,
        fundo: 0.1,
        topo: 0.02,
        m: Parede.Tranca,
      });
    else empena(o, s * mx, y - 0.05, 0, (s * Math.PI) / 2, p.fundo, p.subida - 0.05, 0);
  }
  if (longe) return;
  for (let k = 0; k < nv; k += 2)
    o.por(Pc.Amarra, Parte.Amarra, -mx - 0.25 + (k / (nv - 1)) * (p.larg + 0.5), cume + 0.02, 0, {
      larg: 0.13,
      alto: 0.13,
      fundo: 0.13,
    });
  for (const s of [-1, 1]) o.vara(Parte.Esteios, [s * mx, -0.5, 0], [s * mx, cume - 0.08, 0], 0.11, Pc.Tora);
  o.vara(Parte.Esteios, [-mx - 0.45, cume - 0.06, 0], [mx + 0.45, cume - 0.04, 0], 0.095, Pc.Tora);
  o.por(Pc.Cumeeira, Parte.Cobrir, 0, cume + 0.07, 0, { larg: W + 0.15, alto: 1, fundo: 1, m: p.cobre });
}

function cobrirRedonda(o: Montagem, longe: boolean): void {
  const { p } = o;
  const y = p.piso + p.alto + (p.andares - 1) * (p.alto + 0.14);
  const r = p.larg / 2;
  const inc = p.subida / r;
  const beira = r < 1.6 ? 0.42 : 0.62;
  const R = r + beira;
  const y0 = y - beira * inc * 0.75;
  const cume = y + p.subida;
  if (longe) {
    o.por(Pc.LisoCone, Parte.Cobrir, 0, y0, 0, {
      larg: R,
      fundo: R,
      alto: cume - y0 + 0.1,
      topo: 0.04,
      m: p.cobre,
    });
    return;
  }
  const nv = Math.max(7, Math.round(p.larg * 2.6));
  for (let k = 0; k < nv; k++) {
    const a = (k / nv) * Math.PI * 2 + 0.1;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    o.vara(
      Parte.Amarra,
      [s * (R - 0.12), y0 + 0.02, c * (R - 0.12)],
      [-s * 0.1, cume + 0.18 + sorte(k + p.semente) * 0.3, -c * 0.1],
      0.045,
    );
  }
  for (let k = 0; k < 3; k++)
    o.por(Pc.Amarra, Parte.Amarra, 0, cume + 0.05 + k * 0.07, 0, { larg: 0.16, alto: 0.16, fundo: 0.16 });
  const n = p.camadas;
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [k / n, Math.min(1, (k + 1.28) / n)];
    const raio = (t: number) => R * (1 - t) + 0.1 * t + 0.05;
    o.por(Pc.Cone, Parte.Cobrir, 0, y0 + (cume - y0 + 0.12) * t0 + 0.04, 0, {
      giro: k * 1.9 + p.semente,
      larg: raio(t0),
      fundo: raio(t0),
      alto: (cume - y0 + 0.12) * (t1 - t0),
      topo: raio(t1) / raio(t0),
      m: p.cobre,
    });
  }
}

/** Cômodos e varanda encostados na casa. */
function puxados(o: Montagem, longe: boolean): void {
  const { p } = o;
  const reta = p.forma === Forma.Reta;
  const mx = reta ? p.larg / 2 : p.larg / 2 - 0.25;
  const y = p.piso;
  for (let k = 0; k < p.anexos; k++) {
    const s = k ? -1 : 1;
    const f = reta ? p.fundo * 0.7 : p.larg * 0.55;
    const [alto, baixo] = [p.alto * 0.98, Math.max(1.15, p.alto * 0.68)];
    const fora = s * (mx + PUXADO);
    const giro = (s * Math.PI) / 2;
    const pc = longe ? Pc.Liso : Pc.Tranca;
    const comum = { fundo: 0.09, m: Parede.Tranca };
    o.por(pc, Parte.Puxado, fora, y - 0.03, 0, { giro, larg: f, alto: baixo, ...comum });
    const queda = (alto - baixo) / ((alto + baixo) / 2);
    for (const q of [1, -1])
      o.por(pc, Parte.Puxado, s * (mx + PUXADO / 2), y - 0.03, (q * f) / 2, {
        giro: q > 0 ? 0 : Math.PI,
        larg: PUXADO,
        alto: (alto + baixo) / 2,
        queda: -queda * s * q,
        ...comum,
      });
    if (!longe)
      for (const q of [-1, 0, 1])
        o.vara(Parte.Puxado, [fora, -0.4, (q * f) / 2], [fora, y + baixo + 0.05, (q * f) / 2], 0.075);
    const inc = (alto - baixo) / PUXADO;
    const corre = PUXADO + 0.45;
    agua(
      o,
      {
        x: fora + s * 0.45,
        z: 0,
        y: y + baixo - 0.45 * inc + 0.06,
        giro,
        larg: f + 0.5,
        larg1: f + 0.5,
        corre,
        sobe: corre * inc,
        camadas: 3,
      },
      longe,
    );
  }
  if (!p.varanda || !reta) return;
  const mz = p.fundo / 2;
  const cai = 0.38;
  const corre = 1.75;
  const L = p.larg + 0.7;
  const alto = y + p.alto + 0.1;
  agua(
    o,
    { x: 0, z: mz + corre, y: alto - cai, giro: 0, larg: L, larg1: L, corre, sobe: cai, camadas: 2 },
    longe,
  );
  if (longe) return;
  const n = Math.max(2, Math.round(p.larg / 2.2));
  for (let k = 0; k < n; k++) {
    const x = -p.larg / 2 + (k / (n - 1)) * p.larg;
    o.vara(Parte.Puxado, [x, -0.4, mz + 1.5], [x, alto - cai + 0.02, mz + 1.5], 0.08, Pc.Tora);
  }
  o.vara(Parte.Puxado, [-L / 2, alto - cai + 0.02, mz + 1.5], [L / 2, alto - cai + 0.02, mz + 1.5], 0.07);
}

/** Base, esteios, piso, fogo e enfeites. */
function estrutura(o: Montagem): void {
  const { p } = o;
  const reta = p.forma === Forma.Reta;
  const volta = trechos(p, 0, 0.42);
  // Fiadas de pedra no pé da parede.
  for (let f = 0; f < p.base; f++)
    volta.forEach((t, k) => {
      if (t.vao === 'porta') return;
      const n = Math.max(1, Math.round(t.larg / 0.42));
      for (let q = 0; q < n; q++) {
        const u = ((q + 0.5) / n - 0.5) * t.larg + (f % 2) * 0.16;
        const r = 0.23 + sorte(k * 3 + q + f * 50) * 0.07 - f * 0.03;
        o.por(Pc.Pedra, Parte.Base, t.x + u * Math.cos(t.giro), 0.04 + f * 0.2, t.z - u * Math.sin(t.giro), {
          giro: k * 1.7 + f,
          larg: r,
          alto: r,
          fundo: r,
        });
      }
    });
  // Esteios: primeiro os cantos (ou a porta), depois os do meio, por igual.
  const y1 = p.piso + p.alto + (p.andares - 1) * (p.alto + 0.14) + 0.05;
  const pontos: [number, number][] = [];
  if (reta) {
    const [mx, mz] = [p.larg / 2, p.fundo / 2];
    pontos.push([-mx, -mz], [mx, -mz], [-mx, mz], [mx, mz]);
    for (const c of centrosDasPortas(p)) pontos.push([c - 0.55, mz + 0.02], [c + 0.55, mz + 0.02]);
    const resto = Math.max(0, p.esteios - pontos.length);
    const alvos: [number, number][] = [];
    for (let k = 0; k < resto; k++) {
      const lado = k % 4;
      const f = (Math.floor(k / 4) + 1) / (Math.floor((resto - 1 - lado) / 4) + 2);
      if (lado === 0) alvos.push([-mx + f * p.larg, -mz]);
      else if (lado === 1) alvos.push([(-mx + centrosDasPortas(p)[0]) / 2 - (f - 0.5) * 0.6, mz]);
      else if (lado === 2) alvos.push([mx, -mz + f * p.fundo + 0.3]);
      else alvos.push([-mx, -mz + f * p.fundo - 0.3]);
    }
    pontos.push(...alvos);
  } else {
    const r = p.larg / 2;
    const folga = p.piso && r < 1.6 ? 0 : 0.62 / r;
    for (let k = 0; k < p.esteios; k++) {
      const a =
        folga + (k / (folga ? p.esteios - 1 : p.esteios)) * (Math.PI * 2 - folga * 2) + (folga ? 0 : 0.3);
      pontos.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
  }
  const cesto = p.piso > 0.5 && p.larg < 3.5;
  pontos.slice(0, Math.max(p.esteios, 4)).forEach(([x, z], k) => {
    const r = (k < 4 ? 0.12 : 0.1) * (1 + o.mao(k) * 0.12);
    if (cesto) {
      o.vara(Parte.Esteios, [x, -0.5, z], [x * 0.86, p.piso - 0.05, z * 0.86], r, Pc.Tora);
      // Pedra chata em cima de cada estaca, para o rato não subir.
      o.por(Pc.Laje, Parte.Esteios, x * 0.86, p.piso - 0.06, z * 0.86, {
        larg: 0.27,
        alto: 0.05,
        fundo: 0.27,
      });
    } else o.vara(Parte.Esteios, [x, -0.5, z], [x * 0.985, y1, z * 0.985], r, Pc.Tora);
  });
  // Pisos: varas lado a lado sobre as travessas.
  const tablado = (y: number) => {
    const [mx, mz] = reta ? [p.larg / 2, p.fundo / 2] : [p.larg / 2 + 0.12, p.larg / 2 + 0.12];
    const passo = Math.max(0.3, p.larg / 14);
    for (let x = -mx + passo / 2; x < mx; x += passo) {
      const m = reta ? mz : Math.sqrt(Math.max(0, mx * mx - x * x));
      if (m > 0.2) o.vara(Parte.Piso, [x, y, -m], [x, y, m], passo * 0.42);
    }
  };
  if (p.piso > 0.3) {
    tablado(p.piso + 0.02);
    // Escada encostada na porta.
    const z = portaDo(p)[1] - (reta ? 1.2 : 0.75);
    const x0 = reta ? portaDo(p)[0] : 0;
    const topo = p.piso + (cesto ? 0.9 : 0.05);
    const sai = topo * 0.55;
    for (const s of [-0.26, 0.26])
      o.vara(Parte.Piso, [x0 + s, -0.1, z + sai], [x0 + s, topo, z + 0.02], 0.05);
    const n = Math.max(3, Math.round(topo / 0.3));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      o.vara(
        Parte.Piso,
        [x0 - 0.3, topo * t, z + sai * (1 - t) + 0.04],
        [x0 + 0.3, topo * t, z + sai * (1 - t) + 0.04],
        0.035,
      );
    }
  } else
    o.por(reta ? Pc.ChaoReto : Pc.ChaoRedondo, Parte.Parede, 0, 0.06, 0, {
      larg: p.larg - 0.05,
      alto: 1,
      fundo: reta ? p.fundo - 0.05 : p.larg - 0.05,
    });
  if (p.andares > 1) tablado(p.piso + p.alto + 0.07);
  if (cesto) {
    // Aros que seguram o cesto, e a janelinha por onde a comida entra.
    for (const t of [0.18, 0.52, 0.86])
      for (let k = 0; k < 14; k++) {
        const [a, b] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
        const r = p.larg / 2 + 0.13;
        const y = p.piso + p.alto * t;
        o.vara(
          p.parede === Parede.Barro ? Parte.Barro : Parte.Parede,
          [Math.sin(a) * r, y, Math.cos(a) * r],
          [Math.sin(b) * r, y, Math.cos(b) * r],
          0.035,
        );
      }
  }
  if (p.fogo) {
    const [fx, fz] = p.fogo === Fogo.Chamine && reta ? [-p.larg / 2 + 0.75, -p.fundo / 2 + 0.75] : [0, 0];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      o.por(Pc.Pedra, Parte.Fogo, fx + Math.sin(a) * 0.42, p.piso + 0.07, fz + Math.cos(a) * 0.42, {
        giro: k,
        larg: 0.13,
        alto: 0.13,
        fundo: 0.13,
      });
    }
  }
}

/** A chaminé encosta por dentro da parede dos fundos e sai pelo telhado. */
function chamine(o: Montagem, longe: boolean): void {
  const { p } = o;
  if (p.fogo !== Fogo.Chamine) return;
  const [x, z] = bocaDaChamine(p);
  o.por(longe ? Pc.LisoCone : Pc.Chamine, Parte.Chamine, x, p.piso, z, {
    larg: 0.34,
    fundo: 0.34,
    alto: alturaDaChamine(p) - p.piso,
    topo: 0.72,
    m: longe ? M.Barro : -1,
  });
}
export function bocaDaChamine(p: Plano): [number, number] {
  return p.forma === Forma.Reta
    ? [-p.larg / 2 + 0.75, -p.fundo / 2 + 0.75]
    : [-p.larg * 0.22, -p.larg * 0.22];
}
/** Topo do telhado, sem contar a chaminé. */
export const cumeDo = (p: Plano): number =>
  p.forma === Forma.Tenda || p.forma === Forma.Mastro
    ? p.alto
    : p.piso +
      p.alto +
      (p.andares - 1) * (p.alto + 0.14) +
      (p.telhado === Telhado.Reto ? 0.4 : p.telhado === Telhado.Uma ? p.subida * 0.6 : p.subida);
export const alturaDaChamine = (p: Plano): number => cumeDo(p) + 0.45;

function enfeitar(o: Montagem): void {
  const { p } = o;
  const tenda = p.forma === Forma.Tenda;
  const reta = p.forma === Forma.Reta;
  const [px, pz0] = portaDo(p);
  const g = GROSSURA[p.parede] / 2;
  if (!tenda) {
    if (p.enfeites & Enfeite.Faixa)
      for (const t of trechos(p, 0))
        if (t.vao !== 'porta' && !(t.vao && !p.andares))
          o.por(
            Pc.Faixa,
            Parte.Pintura,
            t.x + Math.sin(t.giro) * (g + 0.035),
            p.piso + p.alto * 0.12,
            t.z + Math.cos(t.giro) * (g + 0.035),
            {
              giro: t.giro,
              larg: t.larg,
              alto: 0.3,
              fundo: 1,
              curva: t.curva,
              tinta: p.cor,
            },
          );
    if (p.enfeites & Enfeite.Maos) {
      const vizinhos = trechos(p, 0).filter((t) => !t.vao);
      // Dos dois lados da porta.
      vizinhos.sort((a, b) => Math.hypot(a.x - px, a.z - pz0) - Math.hypot(b.x - px, b.z - pz0));
      for (const t of vizinhos.slice(0, 2))
        o.por(
          Pc.Maos,
          Parte.Pintura,
          t.x + Math.sin(t.giro) * (g + 0.04),
          p.piso + p.alto * 0.42,
          t.z + Math.cos(t.giro) * (g + 0.04),
          {
            giro: t.giro + o.mao(t.larg) * 0.04,
            larg: Math.min(1, t.larg),
            alto: Math.min(1, t.larg) * 0.8,
            fundo: 1,
            curva: t.curva * 0.9,
            tinta: (p.cor + 1) % TINTAS.length,
          },
        );
    }
  }
  if (p.enfeites & Enfeite.Chifres) {
    // Em cima da porta, se a parede for alta; senão, ao lado dela, embaixo da beira do telhado.
    const cabe = p.alto > 2.15 && !tenda;
    const lado = tenda || cabe ? 0 : 0.95;
    const R = tenda ? p.larg * 0.27 : p.larg / 2 + g + 0.08;
    const [x, z] = reta
      ? [px + lado * (px > 0.8 ? -1 : 1), p.fundo / 2 + g + 0.08]
      : [Math.sin(lado / R) * R, Math.cos(lado / R) * R];
    const e = tenda ? 0.62 : 0.5;
    o.por(Pc.Chifres, Parte.Osso, x, p.piso + (tenda ? 1.75 : cabe ? 1.72 : p.alto - 0.62), z, {
      giro: reta ? 0 : lado / R,
      larg: e,
      alto: e,
      fundo: e,
    });
  }
  const r = reta ? p.fundo / 2 : p.larg / 2;
  if (p.enfeites & Enfeite.Cranio) {
    const x = px + 1.15;
    o.vara(Parte.Osso, [x, -0.3, r + 0.75], [x + 0.04, 1.75, r + 0.75], 0.045);
    o.por(Pc.Cranio, Parte.Osso, x + 0.04, 1.72, r + 0.78, { larg: 0.3, alto: 0.3, fundo: 0.3, giro: 0.2 });
  }
  if (p.enfeites & Enfeite.Pedras)
    for (let k = 0; k < 8; k++) {
      const s = k % 2 ? 1 : -1;
      const q = 0.13 + sorte(k + p.semente) * 0.05;
      o.por(Pc.Pedra, Parte.Volta, px + s * 0.72, 0.05, r + 0.55 + Math.floor(k / 2) * 0.42, {
        giro: k,
        larg: q,
        alto: q,
        fundo: q,
        tinta: BRANCO,
      });
    }
  if (p.enfeites & Enfeite.Banco) {
    const x = px - 1.55;
    for (const s of [-0.4, 0.4])
      o.por(Pc.Pedra, Parte.Volta, x + s, 0.14, r + 0.5, { larg: 0.2, alto: 0.2, fundo: 0.2, giro: s });
    o.por(Pc.Laje, Parte.Volta, x, 0.33, r + 0.5, { larg: 0.62, alto: 0.07, fundo: 0.24 });
  }
}

function tenda(o: Montagem, longe: boolean): void {
  const { p } = o;
  const r = p.larg / 2;
  const cume = p.alto;
  if (longe) {
    o.por(Pc.LisoCone, Parte.Cobrir, 0, 0, 0, {
      larg: r + 0.08,
      fundo: r + 0.08,
      alto: cume,
      topo: 0.08,
      m: p.cobre,
    });
    return;
  }
  for (let k = 0; k < p.esteios; k++) {
    // As três primeiras se apoiam umas nas outras; as demais completam a volta.
    const q = (k * 3) % p.esteios === 0 && k ? k : k;
    const a = (q / p.esteios) * Math.PI * 2 + 0.32;
    o.vara(
      Parte.Esteios,
      [Math.sin(a) * r, -0.1, Math.cos(a) * r],
      [-Math.sin(a) * 0.3, cume + sorte(k + p.semente) * 0.35, -Math.cos(a) * 0.3],
      0.05,
    );
  }
  for (let k = 0; k < 3; k++)
    o.por(Pc.Amarra, Parte.Amarra, 0, cume * 0.86 + k * 0.07, 0, { larg: 0.21, alto: 0.21, fundo: 0.21 });
  // Uma volta de varas finas segura a cobertura.
  for (let k = 0; k < 11; k++) {
    const ang = (q: number) => 0.45 + (q / 11) * (Math.PI * 2 - 0.9);
    const [a, b] = [ang(k), ang(k + 1)];
    const q = r * 0.62;
    o.vara(
      Parte.Amarra,
      [Math.sin(a) * q, cume * 0.34, Math.cos(a) * q],
      [Math.sin(b) * q, cume * 0.34, Math.cos(b) * q],
      0.028,
    );
  }
  const n = p.camadas;
  const alto = cume * 0.84;
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [k / n, Math.min(1, (k + 1.22) / n)];
    const raio = (t: number) => (r + 0.07) * (1 - t * 0.86) + 0.04;
    o.por(Pc.Lona, Parte.Cobrir, 0, alto * t0, 0, {
      larg: raio(t0),
      fundo: raio(t0),
      alto: alto * (t1 - t0),
      topo: raio(t1) / raio(t0),
      m: p.cobre,
    });
  }
  for (let k = 0; k < 12; k++) {
    const a = 0.55 + (k / 11) * (Math.PI * 2 - 1.1);
    const q = 0.13 + sorte(k + 20) * 0.08;
    o.por(Pc.Pedra, Parte.Cobrir, Math.sin(a) * (r + 0.13), 0.06, Math.cos(a) * (r + 0.13), {
      giro: k,
      larg: q,
      alto: q,
      fundo: q,
    });
  }
  o.por(Pc.ChaoRedondo, Parte.Cobrir, 0, 0.06, 0, { larg: r * 1.75, alto: 1, fundo: r * 1.75 });
}

function totem(o: Montagem, longe: boolean): void {
  const { p } = o;
  const ALTO = 1.45;
  const rostos = p.camadas;
  if (longe) {
    o.por(Pc.LisoCone, Parte.Esteios, 0, -0.2, 0, {
      larg: 0.42,
      fundo: 0.42,
      alto: rostos * ALTO + 0.4,
      topo: 0.8,
      m: M.Tronco,
    });
    return;
  }
  // Um tronco só, inteiro, antes de alguém começar a cortar.
  o.vara(Parte.Esteios, [0, -0.4, 0], [0, rostos * ALTO + 0.35, 0], 0.43, Pc.Tora);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    o.por(Pc.Pedra, Parte.Base, Math.sin(a) * 0.65, 0.05, Math.cos(a) * 0.65, {
      giro: k,
      larg: 0.22,
      alto: 0.22,
      fundo: 0.22,
    });
  }
  for (let k = 0; k < rostos; k++) {
    const tam = { larg: 1, alto: 1, fundo: k === rostos - 1 ? 1.25 : 1 };
    const giro = p.enfeites & Enfeite.Faixa ? ((k % 3) - 1) * 0.5 : 0;
    o.por(Pc.Rosto, Parte.Entalhe, 0, k * ALTO + 0.1, 0, { ...tam, giro });
    o.por(Pc.Tinta, Parte.Pintura, 0, k * ALTO + 0.1, 0, { ...tam, giro, tinta: (p.cor + k) % 3 });
  }
  if (!(p.enfeites & Enfeite.Banco))
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++)
        o.por(Pc.Asa, k % 2 ? Parte.Pintura : Parte.Entalhe, s * 0.3, rostos * ALTO - 0.15 - k * 0.13, 0, {
          larg: s * (1.05 - k * 0.2),
          alto: 1,
          fundo: 1,
          tinta: k % 2 ? p.cor : -1,
        });
  if (p.enfeites & Enfeite.Chifres)
    o.por(Pc.Chifres, Parte.Entalhe, 0, rostos * ALTO + 0.2, 0.1, { larg: 0.9, alto: 0.9, fundo: 0.9 });
}

/** Tintas dos enfeites; as duas últimas são para pedra clara e vão escuro. */
export const TINTAS = ['#a8371f', '#c8933a', '#e4d8bf', '#2b211b', '#7d2a1c'];
export const BRANCO = 100;
export const ESCURO = 101;

/**
 * Todas as peças de uma construção, com o momento da obra em que cada uma entra. De `longe`, as
 * mesmas formas com poucas peças lisas.
 */
export function pecasDe(p: Plano, tipo: number, longe = false): Peca[] {
  const o = new Montagem(p);
  if (p.forma === Forma.Tenda) tenda(o, longe);
  else if (p.forma === Forma.Mastro) totem(o, longe);
  else if (casa(p)) {
    if (!longe) estrutura(o);
    for (let a = 0; a < p.andares; a++) erguerParedes(o, a, longe);
    if (p.forma === Forma.Reta) cobrirReta(o, longe);
    else cobrirRedonda(o, longe);
    puxados(o, longe);
    chamine(o, longe);
  }
  if (!longe && p.forma !== Forma.Mastro) enfeitar(o);
  // Cada parte da obra é dividida entre as peças dela, na ordem em que foram postas.
  const partes = receitaDoPlano(p, tipo).map((e) => e.parte);
  const quantas = new Map<number, number>();
  for (const q of o.l) quantas.set(q.parte, (quantas.get(q.parte) ?? 0) + 1);
  const feitas = new Map<number, number>();
  for (const q of o.l) {
    const e = Math.max(0, partes.indexOf(q.parte));
    const n = quantas.get(q.parte)!;
    const k = feitas.get(q.parte) ?? 0;
    feitas.set(q.parte, k + 1);
    q.de = e + k / n;
    q.fim = e + (k + 1) / n;
  }
  return o.l;
}

// ---------------------------------------------------------------------------
// Em palavras
// ---------------------------------------------------------------------------

const NOME_PAREDE = ['varas trançadas', 'barro', 'pedra', 'troncos', 'peles', 'palha', 'tijolo'];
const NOME_COBRE: Record<number, string> = {
  [M.Palha]: 'palha',
  [M.Folha]: 'folhas',
  [M.Casca]: 'casca de árvore',
  [M.Pele]: 'peles',
  [M.Galho]: 'galhos',
};
const FEMININO = /^(uma|porta|janela|vara|estaca|camada|fiada)/;
const POR_EXTENSO = ['três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
const conta = (n: number, um: string, varios: string) => {
  const fem = FEMININO.test(um);
  const q = n === 1 ? (fem ? 'uma' : 'um') : n === 2 ? (fem ? 'duas' : 'dois') : (POR_EXTENSO[n - 3] ?? n);
  return `${q} ${n === 1 ? um : varios}`;
};

/** "casa de pedra redonda", "cabana de barro". */
export function chamar(p: Plano, tipo: number): string {
  if (tipo === 1) return `abrigo de ${NOME_COBRE[p.cobre] ?? 'galhos'}`;
  const nome = { 2: 'cabana', 11: 'casa', 12: 'celeiro' }[tipo];
  if (!nome) return { 3: 'cerca', 4: 'totem', 10: 'curral' }[tipo] ?? 'construção';
  const fem = tipo !== 12;
  // A cabana costuma ser redonda e a casa, reta: só o contrário merece nota.
  const forma =
    tipo === 2 && p.forma === Forma.Reta
      ? fem
        ? ' quadrada'
        : ' quadrado'
      : tipo === 11 && p.forma === Forma.Redonda
        ? ' redonda'
        : tipo === 12 && p.forma === Forma.Reta
          ? ' quadrado'
          : '';
  return `${nome}${forma} de ${NOME_PAREDE[p.parede]}`;
}

/** As partes que se veem, para o cartão da construção. */
export function descrever(p: Plano, tipo: number): string[] {
  const l: string[] = [];
  if (p.forma === Forma.Mastro) return [conta(p.camadas, 'rosto entalhado', 'rostos entalhados')];
  if (p.forma === Forma.Cercado)
    return [conta(p.esteios, 'mourão', 'mourões'), conta(p.camadas, 'vara em cada vão', 'varas em cada vão')];
  if (p.forma === Forma.Tenda)
    return [
      conta(p.esteios, 'vara', 'varas'),
      `coberto de ${NOME_COBRE[p.cobre] ?? 'galhos'}`,
      ...enfeitesDe(p),
    ];
  if (p.base) l.push(conta(p.base, 'fiada de pedra no pé', 'fiadas de pedra no pé'));
  l.push(conta(p.esteios, p.piso ? 'estaca' : 'esteio', p.piso ? 'estacas' : 'esteios'));
  l.push(`paredes de ${NOME_PAREDE[p.parede]}`);
  if (tipo !== CELEIRO) {
    l.push(conta(p.portas, 'porta', 'portas'));
    if (p.janelas) l.push(conta(p.janelas, 'janela', 'janelas'));
  }
  l.push(
    p.telhado === Telhado.Reto
      ? 'teto reto de barro'
      : `telhado de ${NOME_COBRE[p.cobre] ?? 'galhos'}${p.forma === Forma.Redonda ? '' : [' de duas águas', ' de uma água', ' de quatro águas'][p.telhado]}, ${conta(p.camadas, 'camada', 'camadas')}`,
  );
  if (p.andares > 1) l.push('dois andares');
  if (p.piso > 0.3) l.push('piso sobre estacas');
  if (p.anexos) l.push(conta(p.anexos, 'cômodo a mais', 'cômodos a mais'));
  if (p.varanda) l.push('varanda');
  if (p.fogo) l.push(p.fogo === Fogo.Chamine ? 'fogo dentro, com chaminé' : 'fogo dentro');
  return [...l, ...enfeitesDe(p)];
}

const NOME_ENFEITE: [number, string][] = [
  [Enfeite.Faixa, 'faixa pintada'],
  [Enfeite.Maos, 'mãos pintadas'],
  [Enfeite.Chifres, 'chifres na entrada'],
  [Enfeite.Pedras, 'pedras claras no caminho'],
  [Enfeite.Banco, 'banco de pedra'],
  [Enfeite.Cranio, 'crânio na estaca'],
];
const enfeitesDe = (p: Plano): string[] => NOME_ENFEITE.filter(([b]) => p.enfeites & b).map(([, t]) => t);
