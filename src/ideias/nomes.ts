import { M } from '../shared/materiais';
import { codigoDaProva, Jeito } from '../shared/provas';
import { Acao } from '../sim/pessoas/pessoas';
import { T } from '../sim/pessoas/tracos';
import { C } from '../sim/cultura/crencas';
import { K } from '../sim/cultura/conhecimentos';
import { INVENCOES } from '../sim/cultura/invencoes';
import { Co } from '../shared/costumes';

/**
 * Nomes legíveis → valores dos enums da simulação, para escrever os efeitos das ideias
 * numa mini-linguagem curta: "c:FogoSagrado+0.8 a:FazerFogo+0.3 k:Agricultura t:Coragem+0.05 o:Troca".
 */

export const ACAO: Record<string, number> = {
  Descansar: Acao.Descansar,
  Explorar: Acao.Explorar,
  Comer: Acao.Comer,
  Forragear: Acao.Forragear,
  Beber: Acao.Beber,
  Dormir: Acao.Dormir,
  Coletar: Acao.Coletar,
  Cacar: Acao.Cacar,
  Pescar: Acao.Pescar,
  FazerFogo: Acao.FazerFogo,
  FazerFerramenta: Acao.FazerFerramenta,
  Construir: Acao.Construir,
  GuardarComida: Acao.GuardarComida,
  DividirComida: Acao.DividirComida,
  RoubarComida: Acao.RoubarComida,
  Conversar: Acao.Conversar,
  Ensinar: Acao.Ensinar,
  Aprender: Acao.Aprender,
  Cortejar: Acao.Cortejar,
  Acasalar: Acao.Acasalar,
  CuidarFilho: Acao.CuidarFilho,
  AbandonarFilho: Acao.AbandonarFilho,
  Proteger: Acao.Proteger,
  Ameacar: Acao.Ameacar,
  Brigar: Acao.Brigar,
  Matar: Acao.Matar,
  Fugir: Acao.Fugir,
  Vingar: Acao.Vingar,
  Ritual: Acao.Ritual,
  PintarCaverna: Acao.PintarCaverna,
  Enterrar: Acao.Enterrar,
  Liderar: Acao.Liderar,
  SeguirLider: Acao.SeguirLider,
  SairGrupo: Acao.SairGrupo,
  FormarGrupo: Acao.FormarGrupo,
  Migrar: Acao.Migrar,
  Expulsar: Acao.Expulsar,
  FazerAlianca: Acao.FazerAlianca,
  TrairAlianca: Acao.TrairAlianca,
  Aquecer: Acao.Aquecer,
  Plantar: Acao.Plantar,
  Domesticar: Acao.Domesticar,
  Juntar: Acao.Juntar,
  Unir: Acao.Unir,
  Trocar: Acao.Trocar,
  Guerrear: Acao.Guerrear,
  FazerPaz: Acao.FazerPaz,
  Experimentar: Acao.Experimentar,
  Fundir: Acao.Fundir,
  Negociar: Acao.Negociar,
  Presentear: Acao.Presentear,
  FazerCoisas: Acao.FazerBem,
  ContarHistorias: Acao.Contar,
  Festejar: Acao.Festejar,
  EnsinarCriancas: Acao.DarAula,
  IrAFeira: Acao.IrAFeira,
  Fiar: Acao.Fiar,
  Tecer: Acao.Tecer,
  Moer: Acao.Moer,
  Ordenhar: Acao.Ordenhar,
  Regar: Acao.Regar,
  Trabalhar: Acao.Trabalhar,
};

export const TRACO: Record<string, number> = {
  Abertura: T.Abertura,
  Conscienciosidade: T.Conscienciosidade,
  Extroversao: T.Extroversao,
  Amabilidade: T.Amabilidade,
  Neuroticismo: T.Neuroticismo,
  Egoismo: T.Egoismo,
  Agressividade: T.Agressividade,
  Inveja: T.Inveja,
  Crueldade: T.Crueldade,
  Manipulacao: T.Manipulacao,
  Narcisismo: T.Narcisismo,
  Ganancia: T.Ganancia,
  Desonestidade: T.Desonestidade,
  Rancor: T.Rancor,
  Preguica: T.Preguica,
  Coragem: T.Coragem,
  Curiosidade: T.Curiosidade,
  Fe: T.Fe,
  Ambicao: T.Ambicao,
  Empatia: T.Empatia,
  Lealdade: T.Lealdade,
  Conformismo: T.Conformismo,
  Teimosia: T.Teimosia,
  Sugestionabilidade: T.Sugestionabilidade,
  Inteligencia: T.Inteligencia,
  Criatividade: T.Criatividade,
  Paciencia: T.Paciencia,
  Desconfianca: T.Desconfianca,
  Tradicao: T.Tradicao,
  Impulsividade: T.Impulsividade,
  Libido: T.Libido,
  Protecao: T.Protecao,
};

export const CRENCA: Record<string, number> = {
  Espiritos: C.Espiritos,
  FogoSagrado: C.FogoSagrado,
  EnterrarMortos: C.EnterrarMortos,
  DividirComida: C.DividirComida,
  ForteManda: C.ForteManda,
  EstranhosPerigosos: C.EstranhosPerigosos,
  NaturezaTemDono: C.NaturezaTemDono,
  Sacrificios: C.Sacrificios,
  RoubarComFome: C.RoubarComFome,
  ViolenciaResolve: C.ViolenciaResolve,
  TriboPrimeiro: C.TriboPrimeiro,
  CeuFala: C.CeuFala,
  RespeitarVelhos: C.RespeitarVelhos,
  CasalParaVida: C.CasalParaVida,
  Deus: C.Deus,
};

export const CONHEC: Record<string, number> = {
  Fogo: K.Fogo,
  Ferramenta: K.Ferramenta,
  Lanca: K.Lanca,
  Armadilha: K.Armadilha,
  Pesca: K.Pesca,
  Cesto: K.Cesto,
  Abrigo: K.Abrigo,
  Cabana: K.Cabana,
  Roupa: K.Roupa,
  Pintura: K.Pintura,
  Enterro: K.Enterro,
  Ritual: K.Ritual,
  Musica: K.Musica,
  Arco: K.Arco,
  Agricultura: K.Agricultura,
  Domesticacao: K.Domesticacao,
  Ceramica: K.Ceramica,
  Casa: K.Casa,
  Celeiro: K.Celeiro,
  Cola: K.Cola,
  Machado: K.Machado,
  Jangada: K.Jangada,
  Forno: K.Forno,
  Cobre: K.Cobre,
  Moer: K.Moer,
  Fiar: K.Fiar,
  Tear: K.Tear,
  Leite: K.Leite,
  Poco: K.Poco,
  Arado: K.Arado,
  Rega: K.Rega,
  Tijolo: K.Tijolo,
  Canoa: K.Canoa,
  Roda: K.Roda,
  Bronze: K.Bronze,
  ...Object.fromEntries(INVENCOES.map((v) => [v.ref, v.k])),
};

export const COSTUME: Record<string, Co> = {
  Presente: Co.Presente,
  Troca: Co.Troca,
  Fiado: Co.Fiado,
  MarcarDividas: Co.Marca,
  CadaUmComOSeu: Co.Meu,
  Heranca: Co.Heranca,
  Oficio: Co.Oficio,
  Aprendiz: Co.Aprendiz,
  Feira: Co.Feira,
  Dinheiro: Co.Dinheiro,
  Historias: Co.Historias,
  Escola: Co.Escola,
  Festa: Co.Festa,
  Casamento: Co.Casamento,
  Conselho: Co.Conselho,
  Mercador: Co.Mercador,
  Moeda: Co.Moeda,
};

export const JEITO: Record<string, Jeito> = {
  Bater: Jeito.Bater,
  Amarrar: Jeito.Amarrar,
  Fogo: Jeito.Fogo,
  Agua: Jeito.Agua,
  Misturar: Jeito.Misturar,
};

export const MATERIAL: Record<string, number> = {
  Tronco: M.Tronco,
  Galho: M.Galho,
  Casca: M.Casca,
  Folha: M.Folha,
  Palha: M.Palha,
  Cipo: M.Fibra,
  Pedra: M.Pedra,
  PedraDeLascar: M.Silex,
  Barro: M.Barro,
  Pele: M.Pele,
  Osso: M.Osso,
  Ocre: M.Ocre,
  Resina: M.Resina,
  PedraVerde: M.Malaquita,
  Carvao: M.Carvao,
  Cobre: M.Cobre,
  Fio: M.Fio,
  Pano: M.Tecido,
  Tijolo: M.Tijolo,
  PedraEscura: M.Estanho,
  Bronze: M.Bronze,
  Ferro: M.Ferro,
  Areia: M.Areia,
  Vidro: M.Vidro,
  Papel: M.Papel,
  CarvaoDePedra: M.Hulha,
  Aco: M.Aco,
  Polvora: M.Polvora,
  Cimento: M.Cimento,
  Petroleo: M.Petroleo,
  Plastico: M.Plastico,
};

/** Efeito já decodificado (números dos enums). */
export interface EfeitoDados {
  crencas: [number, number][];
  acoes: [number, number][];
  tracos: [number, number][];
  conhecimentos: number[];
  /** Costumes que a ideia pede, e os que ela condena. */
  costumes?: Co[];
  recusas?: Co[];
  /** Mistura para testar (código da prova). */
  prova?: number;
}

export function efeitoVazio(): EfeitoDados {
  return { crencas: [], acoes: [], tracos: [], conhecimentos: [] };
}

/** Lê a mini-linguagem de efeitos. Nome desconhecido é erro (pego pelos testes). */
export function lerEfeito(texto: string | undefined, destino = efeitoVazio()): EfeitoDados {
  if (!texto) return destino;
  for (const parte of texto.trim().split(/\s+/)) {
    // p:Misturar.Resina.Carvao = testar uma mistura.
    if (parte.startsWith('p:')) {
      const [jeito, a, b] = parte.slice(2).split('.');
      if (JEITO[jeito] === undefined || MATERIAL[a] === undefined || (b && MATERIAL[b] === undefined))
        throw new Error(`Mistura inválida: ${parte}`);
      destino.prova = codigoDaProva({ jeito: JEITO[jeito], a: MATERIAL[a], b: b ? MATERIAL[b] : -1 });
      continue;
    }
    const m = /^([catko]):([A-Za-z]+)([+-][\d.]+)?$/.exec(parte);
    if (!m) throw new Error(`Efeito inválido: ${parte}`);
    const [, tipo, nome, valor] = m;
    const v = valor ? Number(valor) : 0;
    if (tipo === 'o') {
      if (COSTUME[nome] === undefined) throw new Error(`Costume desconhecido em efeito: ${parte}`);
      (destino.costumes ??= []).push(COSTUME[nome]);
      continue;
    }
    const mapa = tipo === 'c' ? CRENCA : tipo === 'a' ? ACAO : tipo === 't' ? TRACO : CONHEC;
    const id = mapa[nome];
    if (id === undefined) throw new Error(`Nome desconhecido em efeito: ${parte}`);
    if (tipo === 'c') destino.crencas.push([id, v]);
    else if (tipo === 'a') destino.acoes.push([id, v]);
    else if (tipo === 't') destino.tracos.push([id, v]);
    else destino.conhecimentos.push(id);
  }
  return destino;
}
