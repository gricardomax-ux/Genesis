import Anthropic from '@anthropic-ai/sdk';
import type { DetalhesPessoa } from '../shared/protocolo';
import { chaveIA } from './chave';
import {
  ESQUEMA_GRUPO,
  ESQUEMA_PESSOA,
  INSTRUCOES_GRUPO,
  INSTRUCOES_PESSOA,
  interpretar,
  mensagemGrupo,
  mensagemPessoa,
  type AlvoCitado,
  type Julgamento,
} from './julgamento';

/**
 * Fala com a API da IA, direto do aparelho do jogador e com a chave dele.
 * Este arquivo é carregado só na primeira frase, para não pesar na abertura do jogo.
 */

const MODELO = 'claude-haiku-5-5';

/** Erro com mensagem pronta para o jogador. `semChave` = o problema é a chave ou a conta. */
export class ErroIA extends Error {
  constructor(
    mensagem: string,
    readonly semChave = false,
  ) {
    super(mensagem);
  }
}

function cliente(chave: string): Anthropic {
  return new Anthropic({
    apiKey: chave,
    // A chave é do próprio jogador e nunca sai do aparelho dele, a não ser para a API.
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
    timeout: 30_000,
  });
}

export function traduzirErro(e: unknown): ErroIA {
  if (e instanceof ErroIA) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError)
    return new ErroIA('A IA demorou demais para responder. Tente de novo.');
  if (e instanceof Anthropic.APIConnectionError)
    return new ErroIA('Sem conexão com a IA. Veja a internet ou use as ideias prontas.');
  if (e instanceof Anthropic.APIError) {
    const m = e.message;
    if (e.status === 401)
      return new ErroIA('A chave da IA não foi aceita. Confira em Menu, Configurações.', true);
    if (e.status === 402 || /credit balance|billing/i.test(m))
      return new ErroIA('Acabou o crédito da sua conta da IA. Coloque mais em platform.claude.com.', true);
    if (/usage limit|spend limit/i.test(m))
      return new ErroIA('Sua conta da IA chegou no limite de gasto que você definiu.', true);
    if (e.status === 403) return new ErroIA('Essa chave não tem permissão para usar a IA.', true);
    if (e.status === 429) return new ErroIA('Muitas frases seguidas. Espere um minuto e tente de novo.');
    if (e.status !== undefined && e.status >= 500)
      return new ErroIA('A IA está fora do ar ou cheia agora. Tente daqui a pouco.');
    return new ErroIA(`A IA recusou o pedido (erro ${e.status ?? '?'}).`);
  }
  return new ErroIA('A resposta da IA veio incompleta. Tente de novo.');
}

/** Confere se a chave funciona, sem gastar nada. */
export async function testarChave(chave: string): Promise<void> {
  try {
    await cliente(chave).models.retrieve(MODELO);
  } catch (e) {
    throw traduzirErro(e);
  }
}

/** Quem vai ouvir: uma pessoa (com os detalhes dela) ou várias (só uma descrição). */
export type Ouvinte = { pessoa: DetalhesPessoa } | { quem: string };

/** Pede à IA para julgar a frase. */
export async function julgar(
  frase: string,
  ouvinte: Ouvinte,
  acharAlvo: (nome: string) => AlvoCitado,
): Promise<Julgamento> {
  const paraPessoa = 'pessoa' in ouvinte;
  try {
    const r = await cliente(chaveIA()).messages.create({
      model: MODELO,
      // Folga para o raciocínio, que conta no mesmo limite da resposta.
      max_tokens: 4000,
      system: paraPessoa ? INSTRUCOES_PESSOA : INSTRUCOES_GRUPO,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: paraPessoa ? ESQUEMA_PESSOA : ESQUEMA_GRUPO },
      },
      messages: [
        {
          role: 'user',
          content: paraPessoa ? mensagemPessoa(frase, ouvinte.pessoa) : mensagemGrupo(frase, ouvinte.quem),
        },
      ],
    });
    if (r.stop_reason === 'refusal')
      throw new ErroIA('A IA não quis julgar essa frase. Tente dizer de outro jeito.');
    let texto = '';
    for (const b of r.content) if (b.type === 'text') texto += b.text;
    return interpretar(JSON.parse(texto), frase, acharAlvo);
  } catch (e) {
    throw traduzirErro(e);
  }
}
