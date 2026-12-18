/**
 * Crenças: cada pessoa tem um mapa aberto "id da crença → força" (-1 rejeita, +1 acredita).
 * Aqui fica o registro das crenças conhecidas. Novas crenças podem ser criadas em tempo de
 * jogo (ideias plantadas por Deus, no marco 5), então o registro é uma lista que cresce.
 */

/** Ids das crenças básicas (as primeiras do registro). */
export const enum C {
  Espiritos,
  FogoSagrado,
  EnterrarMortos,
  DividirComida,
  ForteManda,
  EstranhosPerigosos,
  NaturezaTemDono,
  Sacrificios,
  RoubarComFome,
  ViolenciaResolve,
  TriboPrimeiro,
  CeuFala,
  RespeitarVelhos,
  CasalParaVida,
  Deus,
}

export interface DefCrenca {
  id: number;
  /** Frase curta, como a pessoa pensaria ("os espíritos existem"). */
  texto: string;
  /** Crença oposta "natural" (para medir compatibilidade), se houver. */
  conflita?: number[];
  /** Crenças que combinam com esta. */
  combina?: number[];
}

export const CRENCAS_BASICAS: DefCrenca[] = [
  {
    id: C.Espiritos,
    texto: 'Os espíritos existem',
    combina: [C.Sacrificios, C.CeuFala, C.EnterrarMortos, C.Deus],
  },
  { id: C.FogoSagrado, texto: 'O fogo é sagrado', combina: [C.Espiritos] },
  {
    id: C.EnterrarMortos,
    texto: 'Os mortos devem ser enterrados',
    combina: [C.Espiritos, C.RespeitarVelhos],
  },
  {
    id: C.DividirComida,
    texto: 'A comida deve ser dividida',
    conflita: [C.RoubarComFome],
    combina: [C.TriboPrimeiro],
  },
  {
    id: C.ForteManda,
    texto: 'O mais forte deve mandar',
    combina: [C.ViolenciaResolve],
    conflita: [C.RespeitarVelhos],
  },
  {
    id: C.EstranhosPerigosos,
    texto: 'Estranhos são perigosos',
    combina: [C.ViolenciaResolve, C.TriboPrimeiro],
  },
  { id: C.NaturezaTemDono, texto: 'A natureza tem dono', conflita: [C.DividirComida] },
  { id: C.Sacrificios, texto: 'Sacrifícios agradam os espíritos', combina: [C.Espiritos] },
  { id: C.RoubarComFome, texto: 'Roubar é aceitável quando se tem fome', conflita: [C.DividirComida] },
  { id: C.ViolenciaResolve, texto: 'A violência resolve', combina: [C.ForteManda] },
  { id: C.TriboPrimeiro, texto: 'A tribo vem antes do indivíduo', combina: [C.DividirComida] },
  { id: C.CeuFala, texto: 'O céu fala com a gente', combina: [C.Espiritos, C.Deus] },
  { id: C.RespeitarVelhos, texto: 'Os mais velhos merecem respeito', combina: [C.EnterrarMortos] },
  { id: C.CasalParaVida, texto: 'Casais devem ser para a vida toda' },
  { id: C.Deus, texto: 'Existe um Deus que nos observa', combina: [C.Espiritos, C.CeuFala] },
];

/** Registro global (as básicas e as criadas durante o jogo). */
export class RegistroCrencas {
  readonly lista: DefCrenca[] = CRENCAS_BASICAS.map((c) => ({ ...c }));

  criar(texto: string): number {
    const existente = this.lista.find((c) => c.texto.toLowerCase() === texto.toLowerCase());
    if (existente) return existente.id;
    const id = this.lista.length;
    this.lista.push({ id, texto });
    return id;
  }

  texto(id: number): string {
    return this.lista[id]?.texto ?? '?';
  }

  /** Compatibilidade de uma crença nova com as crenças atuais (-1 a 1). */
  compatibilidade(id: number, forcaDe: (id: number) => number): number {
    const def = this.lista[id];
    if (!def) return 0;
    let s = 0;
    for (const c of def.combina ?? []) s += forcaDe(c);
    for (const c of def.conflita ?? []) s -= forcaDe(c);
    for (const outra of this.lista) {
      if (outra.conflita?.includes(id)) s -= forcaDe(outra.id) * 0.5;
      if (outra.combina?.includes(id)) s += forcaDe(outra.id) * 0.5;
    }
    return Math.max(-1, Math.min(1, s / 2));
  }
}
