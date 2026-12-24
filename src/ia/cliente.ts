import type { RespostaConversa } from '../shared/encarnar';
import type { DetalhesPessoa } from '../shared/protocolo';
import { descreverPessoa, interpretar, type AlvoCitado, type Julgamento } from './julgamento';
import { descreverConversa, interpretarConversa, type Dito } from './conversa';
import { ENDERECO_IA } from './endereco';

/** Fala com o servidor do jogo (servidor/), que guarda a chave e pergunta à IA. */

/** Quem vai ouvir: uma pessoa (com os detalhes dela) ou várias (só uma descrição). */
export type Ouvinte = { pessoa: DetalhesPessoa } | { quem: string };

/** Manda o pedido ao servidor e confere a resposta. Os erros já vêm com a mensagem pronta para o jogador. */
async function pedir<R>(pedido: object, endereco: string, ler: (dados: unknown) => R): Promise<R> {
  let r: Response;
  try {
    r = await fetch(endereco, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pedido),
      signal: AbortSignal.timeout(70_000),
    });
  } catch {
    throw new Error('Erro: sem conexão com a IA.');
  }
  const dados: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const erro = (dados as { erro?: unknown } | null)?.erro;
    throw new Error(typeof erro === 'string' ? erro : `Erro: o servidor da IA falhou (${r.status}).`);
  }
  try {
    return ler(dados);
  } catch {
    throw new Error('Erro: a resposta da IA veio incompleta. Tente de novo.');
  }
}

/** Pede à IA para julgar a frase de Deus. */
export function julgar(
  frase: string,
  ouvinte: Ouvinte,
  acharAlvo: (nome: string) => AlvoCitado,
  endereco = ENDERECO_IA,
): Promise<Julgamento> {
  const pedido =
    'pessoa' in ouvinte
      ? { modo: 'pessoa', frase, quem: descreverPessoa(ouvinte.pessoa) }
      : { modo: 'grupo', frase, quem: ouvinte.quem };
  return pedir(pedido, endereco, (dados) => interpretar(dados, frase, acharAlvo));
}

/** O que a pessoa responde a outra pessoa (o jogador, num corpo). */
export function conversar(
  frase: string,
  ouvinte: DetalhesPessoa,
  fala: string,
  ditos: Dito[],
  endereco = ENDERECO_IA,
): Promise<RespostaConversa> {
  const quem = descreverConversa(ouvinte, fala, ditos);
  return pedir({ modo: 'conversa', frase, quem }, endereco, interpretarConversa);
}
