import type { DetalhesPessoa } from '../shared/protocolo';
import { ATITUDES, REACOES, type RespostaConversa } from '../shared/encarnar';
import { CONHEC } from '../ideias/nomes';
import { descreverPessoa } from './julgamento';

/** Conversa de pessoa para pessoa, com o jogador num corpo: o que se conta à IA e a conferência da resposta. */

export interface Dito {
  /** Quem disse: o jogador ou a pessoa. */
  eu: boolean;
  texto: string;
}

/** Quantas falas anteriores vão junto. */
const LEMBRA = 6;
/** Tamanho máximo da descrição aceito pelo servidor, com folga. */
const MAX_DESCRICAO = 5800;

/** Quem ouve, quem fala e o que já foi dito. */
export function descreverConversa(ouvinte: DetalhesPessoa, fala: string, ditos: Dito[]): string {
  const antes = ditos
    .slice(-LEMBRA)
    .map((d) => `${d.eu ? 'Quem fala' : ouvinte.nome}: "${d.texto}"`)
    .join('\n');
  const fim = `\n\nQuem está falando com ${ouvinte.nome}: ${fala}${antes ? `\n\nA conversa até aqui:\n${antes}` : ''}`;
  return descreverPessoa(ouvinte).slice(0, MAX_DESCRICAO - fim.length) + fim;
}

const texto = (v: unknown, max: number) => {
  const t =
    typeof v === 'string'
      ? v
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^["“”]+|["“”]+$/g, '')
      : '';
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};
const umDe = <X extends string>(lista: readonly X[], v: unknown): X | undefined => lista.find((x) => x === v);

/** Confere a resposta da IA. Lança erro se não der para usar. */
export function interpretarConversa(dados: unknown): RespostaConversa {
  const r = (typeof dados === 'object' && dados ? dados : {}) as Record<string, unknown>;
  const fala = texto(r.fala, 260);
  if (!fala) throw new Error('sem fala');
  const k = typeof r.conhecimento === 'string' && Object.hasOwn(CONHEC, r.conhecimento);
  return {
    fala,
    reacao: umDe(REACOES, r.reacao) ?? 'indiferente',
    atitude: umDe(ATITUDES, r.atitude) ?? 'nenhuma',
    lembranca: texto(r.lembranca, 120),
    conhecimento: k ? CONHEC[r.conhecimento as string] : -1,
  };
}
