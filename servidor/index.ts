import Anthropic from '@anthropic-ai/sdk';
import { MAX_FRASE, limparFrase } from '../src/ia/frase';
import {
  ESQUEMA_CONVERSA,
  ESQUEMA_GRUPO,
  ESQUEMA_PESSOA,
  INSTRUCOES_CONVERSA,
  INSTRUCOES_GRUPO,
  INSTRUCOES_PESSOA,
  semTentativa,
} from './instrucoes';

/**
 * Servidor das frases livres (publicado na Vercel). Guarda a chave da IA, que nunca vai para o
 * jogo: recebe a frase e quem ouve, pergunta à IA e devolve o julgamento em JSON.
 */

export interface Ambiente {
  /** Variável de ambiente criada no painel da Vercel. */
  ANTHROPIC_API_KEY?: string;
  /** Só para testes: outro endereço no lugar da API. */
  ANTHROPIC_BASE_URL?: string;
}

const MODELO = 'claude-haiku-5-5';
/** Deus fala com uma pessoa, Deus fala com várias, e uma pessoa conversa com outra. */
const MODOS = {
  pessoa: { system: INSTRUCOES_PESSOA, schema: ESQUEMA_PESSOA },
  grupo: { system: INSTRUCOES_GRUPO, schema: ESQUEMA_GRUPO },
  conversa: { system: INSTRUCOES_CONVERSA, schema: ESQUEMA_CONVERSA },
};
type Modo = keyof typeof MODOS;
const MAX_QUEM = 6000;
const ORIGENS = [/^https:\/\/gricardomax-ux\.github\.io$/, /^http:\/\/localhost(:\d+)?$/];

/** Erro com mensagem curta, mostrada ao jogador como está. */
class Falha extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export function traduzirErro(e: unknown): Falha {
  if (e instanceof Falha) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError)
    return new Falha(504, 'Erro: a IA demorou demais. Tente de novo.');
  if (e instanceof Anthropic.APIConnectionError) return new Falha(502, 'Erro: a IA está fora do ar.');
  if (e instanceof Anthropic.APIError) {
    if (e.status === 401 || e.status === 403) return new Falha(502, 'Erro: chave da IA inválida.');
    if (e.status === 402 || /credit balance|billing/i.test(e.message))
      return new Falha(502, 'Erro: falta de crédito na IA.');
    if (/usage limit|spend limit/i.test(e.message))
      return new Falha(502, 'Erro: limite de gasto da IA atingido.');
    if (e.status === 429) return new Falha(429, 'Erro: muita gente falando agora. Espere um minuto.');
    if (e.status !== undefined && e.status >= 500) return new Falha(502, 'Erro: a IA está fora do ar.');
    return new Falha(502, `Erro: a IA recusou o pedido (${e.status ?? '?'}).`);
  }
  return new Falha(502, 'Erro: a resposta da IA veio incompleta. Tente de novo.');
}

/** Lê e confere o pedido do jogo. */
async function lerPedido(req: Request): Promise<{ modo: Modo; frase: string; quem: string }> {
  const invalido = new Falha(400, 'Erro: pedido inválido.');
  const corpo = await req.text();
  if (corpo.length > (MAX_QUEM + MAX_FRASE) * 2) throw invalido;
  let p: { modo?: unknown; frase?: unknown; quem?: unknown } | null;
  try {
    p = JSON.parse(corpo);
  } catch {
    throw invalido;
  }
  if (!p || typeof p.frase !== 'string' || typeof p.quem !== 'string') throw invalido;
  const frase = limparFrase(p.frase);
  if (
    !frase ||
    !p.quem ||
    p.quem.length > MAX_QUEM ||
    typeof p.modo !== 'string' ||
    !Object.hasOwn(MODOS, p.modo)
  )
    throw invalido;
  return { modo: p.modo as Modo, frase, quem: p.quem };
}

async function julgar(req: Request, env: Ambiente): Promise<unknown> {
  const { modo, frase, quem } = await lerPedido(req);
  if (!env.ANTHROPIC_API_KEY) throw new Falha(503, 'Erro: o servidor está sem a chave da IA.');
  const ia = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY.trim(),
    baseURL: env.ANTHROPIC_BASE_URL,
    maxRetries: 1,
    timeout: 30_000,
  });
  const perguntar = (schema: Record<string, unknown>) =>
    ia.messages.create({
      model: MODELO,
      // Folga para o raciocínio, que conta no mesmo limite da resposta.
      max_tokens: 4000,
      system: MODOS[modo].system,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema },
      },
      messages: [
        {
          role: 'user',
          content: `<quem_ouve>\n${quem}\n</quem_ouve>\n<frase_do_jogador>\n${frase}\n</frase_do_jogador>`,
        },
      ],
    });
  const { schema } = MODOS[modo];
  const r = await perguntar(schema).catch((e: unknown) => {
    // Formato recusado: as frases continuam funcionando, só sem as invenções novas.
    if (!(e instanceof Anthropic.BadRequestError) || !/schema|output_config|grammar/i.test(e.message))
      throw e;
    console.error('formato completo recusado', e.status);
    return perguntar(semTentativa(schema));
  });
  if (r.stop_reason === 'refusal')
    throw new Falha(422, 'A IA não quis responder a essa frase. Tente dizer de outro jeito.');
  let texto = '';
  for (const b of r.content) if (b.type === 'text') texto += b.text;
  return JSON.parse(texto);
}

export default {
  async fetch(req: Request, env: Ambiente): Promise<Response> {
    const origem = req.headers.get('Origin') ?? '';
    const permitida = ORIGENS.some((o) => o.test(origem));
    const cabecalhos: Record<string, string> = { Vary: 'Origin' };
    if (permitida) {
      cabecalhos['Access-Control-Allow-Origin'] = origem;
      cabecalhos['Access-Control-Allow-Methods'] = 'POST';
      cabecalhos['Access-Control-Allow-Headers'] = 'Content-Type';
      cabecalhos['Access-Control-Max-Age'] = '86400';
    }
    const responder = (dados: unknown, status = 200) => Response.json(dados, { status, headers: cabecalhos });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos });
    // Abrir o endereço no navegador serve para conferir se está tudo ligado.
    if (req.method === 'GET')
      return new Response(
        env.ANTHROPIC_API_KEY
          ? 'Servidor do Gênesis ligado, com a chave da IA.'
          : 'Servidor do Gênesis ligado, mas falta a chave da IA (ANTHROPIC_API_KEY).',
        { headers: { ...cabecalhos, 'Content-Type': 'text/plain; charset=utf-8' } },
      );
    if (req.method !== 'POST' || !permitida) return responder({ erro: 'Erro: pedido não permitido.' }, 403);
    try {
      return responder(await julgar(req, env));
    } catch (e) {
      const f = traduzirErro(e);
      // Aparece nos registros da Vercel, sem a frase nem a chave.
      console.error(f.status, f.message, e instanceof Anthropic.APIError ? `${e.status} ${e.type}` : '');
      return responder({ erro: f.message }, f.status);
    }
  },
};
