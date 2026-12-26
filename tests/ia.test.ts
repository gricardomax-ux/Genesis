import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  ESQUEMA_CONVERSA,
  ESQUEMA_GRUPO,
  ESQUEMA_PESSOA,
  INSTRUCOES_CONVERSA,
  INSTRUCOES_GRUPO,
  INSTRUCOES_PESSOA,
} from '../servidor/instrucoes';
import { descreverConversa, interpretarConversa } from '../src/ia/conversa';
import servidor, { traduzirErro } from '../servidor/index';
import { descreverPessoa, interpretar } from '../src/ia/julgamento';
import { julgar } from '../src/ia/cliente';
import { limparFrase } from '../src/ia/frase';
import { Simulacao } from '../src/sim/simulacao';
import { efeitosDiarios, plantarResolvida } from '../src/sim/cultura/ideias';
import { Acao, N_ACOES } from '../src/sim/pessoas/pessoas';
import { K } from '../src/sim/cultura/conhecimentos';
import { C } from '../src/sim/cultura/crencas';

const cfg = (semente: string) => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha' as const,
  abundancia: 0.5,
  populacao: 60,
});
const nada = () => null;
const resposta = (x: Record<string, unknown> = {}) => ({
  pensamento: '“Essa voz tem razão.”',
  veredito: 'aceitou',
  crenca: 'Devemos plantar perto do rio.',
  forca: 'forte',
  crencas: [{ nome: 'NaturezaTemDono', muda: 'menos' }],
  acoes: [{ nome: 'Plantar', muda: 'muito_mais' }],
  tracos: [{ nome: 'Paciencia', muda: 'mais' }],
  conhecimentos: ['Agricultura'],
  alvo_nome: '',
  alvo_sentimento: 'nenhum',
  ...x,
});

describe('resposta da IA', () => {
  it('vira uma ideia do jogo com veredito', () => {
    const j = interpretar(resposta(), 'plantem na beira do rio', nada);
    expect(j.veredito).toEqual({ resultado: 2, frase: 'Essa voz tem razão.' });
    expect(j.ideia.texto).toBe('plantem na beira do rio');
    expect(j.ideia.chave).toBe('Devemos plantar perto do rio');
    expect(j.ideia.efeito.acoes).toEqual([[Acao.Plantar, 0.35]]);
    expect(j.ideia.efeito.conhecimentos).toEqual([K.Agricultura]);
  });

  it('ignora nomes desconhecidos, repetidos e excesso', () => {
    const j = interpretar(
      resposta({
        acoes: [
          { nome: 'Voar', muda: 'mais' },
          { nome: 'constructor', muda: 'mais' },
          { nome: 'Pescar', muda: 'infinito' },
          { nome: 'Pescar', muda: 'mais' },
          { nome: 'Pescar', muda: 'mais' },
          'lixo',
        ],
        crencas: null,
        conhecimentos: ['Teletransporte', 3],
        forca: 'absurda',
      }),
      'x',
      nada,
    );
    expect(j.ideia.efeito.acoes).toEqual([[Acao.Pescar, 0.15]]);
    expect(j.ideia.efeito.crencas).toEqual([]);
    expect(j.ideia.efeito.conhecimentos).toEqual([]);
    expect(j.ideia.forca).toBe(0.55);
  });

  it('recusa resposta sem ideia ou sem veredito', () => {
    expect(() => interpretar('oi', 'x', nada)).toThrow();
    expect(() => interpretar(resposta({ crenca: ' ' }), 'x', nada)).toThrow();
    const rejeitou = interpretar(resposta({ crenca: '', veredito: 'rejeitou' }), 'compra bitcoin', nada);
    expect(rejeitou.ideia.chave).toBe('Compra bitcoin');
    expect(() => interpretar(resposta({ veredito: 'talvez' }), 'x', nada)).toThrow();
    expect(() => interpretar(resposta({ pensamento: '' }), 'x', nada)).toThrow();
  });

  it('não mexe numa crença básica do jogo', () => {
    const j = interpretar(resposta({ crenca: 'O fogo é sagrado' }), 'x', nada);
    expect(j.ideia.chave).toBe('Uma voz disse: o fogo é sagrado');
  });

  it('só liga a quem existe', () => {
    const r = resposta({ alvo_nome: 'Ayla', alvo_sentimento: 'seguir' });
    const j = interpretar(r, 'siga Ayla', (n) => (n === 'Ayla' ? { alvoUid: 7 } : null));
    expect(j.ideia).toMatchObject({ alvoUid: 7, rel: 'respeito', verboTexto: 'seguir' });
    expect(interpretar(r, 'siga Ayla', nada).ideia).toMatchObject({ verboTexto: '', val: 0 });
  });

  it('arruma a frase digitada', () => {
    expect(limparFrase('  a\n\n b ')).toBe('a b');
    expect(limparFrase('x'.repeat(999)).length).toBe(300);
  });
});

describe('pedido para a IA', () => {
  it('formato segue as regras da API', () => {
    const conferir = (x: unknown): void => {
      if (typeof x !== 'object' || x === null) return;
      const o = x as Record<string, unknown>;
      if (o.type === 'object') {
        expect(o.additionalProperties).toBe(false);
        expect(o.required).toEqual(Object.keys(o.properties as object));
      }
      Object.values(o).forEach(conferir);
    };
    conferir(ESQUEMA_PESSOA);
    conferir(ESQUEMA_GRUPO);
    for (const t of [INSTRUCOES_PESSOA, INSTRUCOES_GRUPO]) expect(t).not.toMatch(/undefined|NaN/);
  });

  it('conta quem é a pessoa', () => {
    const s = new Simulacao(cfg('descreve'));
    for (let k = 0; k < 600; k++) s.passo(5);
    const p = s.pessoas;
    for (let i = 0; i < 20; i++) {
      if (!p.vivo[i]) continue;
      const t = descreverPessoa(s.detalhes(p.uid[i])!);
      expect(t).toContain(p.nomes[i]);
      expect(t).toMatch(/Dá ouvidos a vozes/);
      if (p.idade[i] < 18) expect(t).not.toMatch(/libido/i);
      expect(t).not.toMatch(/undefined|NaN/);
      expect(t.length).toBeLessThan(4000);
    }
  });

  it('explica cada erro em português', () => {
    const erro = (status: number, m = 'x') =>
      traduzirErro(Anthropic.APIError.generate(status, { error: { message: m } }, m, new Headers()));
    expect(erro(401)).toMatchObject({ message: 'Erro: chave da IA inválida.' });
    expect(erro(400, 'Your credit balance is too low').message).toMatch(/crédito/);
    expect(erro(400, 'You have reached your specified API usage limits').message).toMatch(/limite de gasto/);
    expect(erro(429).message).toMatch(/Espere/);
    expect(erro(529).message).toMatch(/fora do ar/);
    expect(traduzirErro(new Anthropic.APIConnectionError({})).message).toMatch(/fora do ar/);
    expect(traduzirErro(new SyntaxError('json')).message).toMatch(/incompleta/);
  });
});

describe('frase julgada na simulação', () => {
  it('se a IA recusa o formato completo, o servidor pergunta de novo sem as tentativas', async () => {
    const pedidos: { output_config: { format: { schema: { properties: object } } } }[] = [];
    const api = createServer((req, res) => {
      let corpo = '';
      req.on('data', (d) => (corpo += d));
      req.on('end', () => {
        pedidos.push(JSON.parse(corpo));
        const recusa = pedidos.length === 1;
        res.writeHead(recusa ? 400 : 200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify(
            recusa
              ? { type: 'error', error: { type: 'invalid_request_error', message: 'Schema is too complex' } }
              : {
                  type: 'message',
                  stop_reason: 'end_turn',
                  content: [{ type: 'text', text: '{"ok":true}' }],
                },
          ),
        );
      });
    });
    await new Promise<void>((ok) => api.listen(0, '127.0.0.1', ok));
    const { port } = api.address() as AddressInfo;
    const r = await servidor.fetch(
      new Request('http://localhost/', {
        method: 'POST',
        headers: { Origin: 'http://localhost:5173' },
        body: JSON.stringify({ modo: 'pessoa', frase: 'faça uma roda', quem: 'Ana' }),
      }),
      { ANTHROPIC_API_KEY: 'teste', ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}` },
    );
    api.close();
    expect(await r.json()).toEqual({ ok: true });
    const campos = pedidos.map((q) => Object.keys(q.output_config.format.schema.properties));
    expect(campos[0]).toContain('tentativa');
    expect(campos[1]).toEqual(campos[0].filter((n) => n !== 'tentativa'));
  });

  it('o veredito da IA vale: aceitar muda a pessoa, rejeitar não', () => {
    const s = new Simulacao(cfg('veredito'));
    const p = s.pessoas;
    const [a, b] = [0, 1];
    const sim = interpretar(resposta(), 'plantem', nada);
    const nao = interpretar(resposta({ veredito: 'rejeitou', pensamento: 'Não quero.' }), 'plantem', nada);
    const r1 = plantarResolvida(s, sim.ideia, { tipo: 'pessoa', uid: p.uid[a] }, sim.veredito);
    const r2 = plantarResolvida(s, nao.ideia, { tipo: 'pessoa', uid: p.uid[b] }, nao.veredito);
    expect(r1.resultados).toEqual([{ uid: p.uid[a], resultado: 2, frase: 'Essa voz tem razão.' }]);
    expect(r2.resultados[0]).toMatchObject({ resultado: 0, frase: 'Não quero.' });
    // Aceitar não ensina na hora: ela vai tentar.
    expect(p.sabe(a, K.Agricultura)).toBe(false);
    expect(s.ordens.get(p.uid[a])?.tentar?.ks).toEqual([K.Agricultura]);
    expect(s.ordens.has(p.uid[b])).toBe(false);
    const id = s.crencas.lista.findIndex((c) => c.texto === 'Devemos plantar perto do rio');
    expect(p.crenca(a, id)).toBeCloseTo(0.75);
    expect(p.crenca(b, id)).toBeLessThan(0);
    expect(s.detalhes(p.uid[a])!.pensamento).toBe('Essa voz tem razão.');
    // No fim do dia, a vontade de plantar já pesa nas escolhas.
    efeitosDiarios(s);
    expect(p.pesoAcao[a * N_ACOES + Acao.Plantar]).toBeGreaterThan(0);
  });

  it('num grupo cada um decide sozinho e usa as falas da IA', () => {
    const s = new Simulacao(cfg('grupo-ia'));
    const { veredito, falas, ideia } = interpretar(
      {
        ...resposta({ crencas: [{ nome: 'Deus', muda: 'mais' }] }),
        veredito: undefined,
        falas_aceitou: ['sim'],
        falas_duvida: ['talvez'],
        falas_rejeitou: ['não'],
      },
      'acreditem em mim',
      nada,
    );
    expect(veredito).toBeUndefined();
    expect(ideia.efeito.crencas[0][0]).toBe(C.Deus);
    const { resultados } = plantarResolvida(s, ideia, { tipo: 'raio', x: 0, z: 0, r: 1e5 }, undefined, falas);
    expect(new Set(resultados.map((x) => x.resultado)).size).toBeGreaterThan(1);
    for (const x of resultados) expect(x.frase).toBe(['não', 'talvez', 'sim'][x.resultado]);
  });
});

describe('conversa livre', () => {
  it('confere a resposta e ignora o que não conhece', () => {
    const r = interpretarConversa({
      fala: '“Não  sei, não.”',
      reacao: 'gostou',
      atitude: 'voar',
      lembranca: 'x'.repeat(300),
      conhecimento: 'Pesca',
    });
    expect(r).toMatchObject({ fala: 'Não sei, não.', reacao: 'gostou', atitude: 'nenhuma' });
    expect(r.conhecimento).toBe(K.Pesca);
    expect(r.lembranca.length).toBeLessThanOrEqual(120);
    expect(interpretarConversa({ fala: 'Oi', conhecimento: 'nenhum' }).conhecimento).toBe(-1);
    expect(() => interpretarConversa({ reacao: 'gostou' })).toThrow();
  });

  it('a descrição cabe no limite do servidor e leva o que já foi dito', () => {
    const s = new Simulacao(cfg('papo'));
    const d = s.detalhes(s.pessoas.uid[0])!;
    const ditos = Array.from({ length: 20 }, (_, k) => ({ eu: k % 2 === 0, texto: `${k}`.padEnd(290, 'a') }));
    const t = descreverConversa(d, 'Boro, homem, 30 anos: é pai dela.', ditos);
    expect(t.length).toBeLessThanOrEqual(6000);
    expect(t).toContain('Boro');
    expect(t).toContain('19a');
    expect(t).not.toContain('"13a');
  });
});

describe('servidor', () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = { ANTHROPIC_API_KEY: 'chave-secreta' };
  const site = 'https://gricardomax-ux.github.io';
  const post = (corpo: unknown, origem = site, e: object = env) =>
    servidor.fetch(
      new Request('https://servidor/', {
        method: 'POST',
        headers: { Origin: origem },
        body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
      }),
      e,
    );
  const pedido = { modo: 'pessoa', frase: 'plante', quem: 'Ayla, mulher, 20 anos.' };
  const fingirIA = (status: number, corpo: unknown) => {
    const f = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify(corpo), {
          status,
          headers: { 'content-type': 'application/json', 'x-should-retry': 'false' },
        }),
      ),
    );
    vi.stubGlobal('fetch', f);
    return f;
  };
  const fala = (t: string, stop = 'end_turn') => ({
    type: 'message',
    stop_reason: stop,
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text: t },
    ],
  });

  it('pergunta à IA e devolve o julgamento, sem mostrar a chave', async () => {
    const f = fingirIA(200, fala(JSON.stringify(resposta())));
    const r = await post(pedido);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(site);
    const texto = await r.text();
    expect(JSON.parse(texto).veredito).toBe('aceitou');
    expect(texto + JSON.stringify([...r.headers])).not.toContain('chave-secreta');
    const enviado = JSON.parse(f.mock.calls[0][1]!.body as string);
    expect(enviado.system).toBe(INSTRUCOES_PESSOA);
    expect(enviado.messages[0].content).toContain('Ayla');
  });

  it('só atende o jogo, com pedidos no formato certo', async () => {
    const f = fingirIA(200, fala('{}'));
    expect((await post(pedido, 'https://outro.com')).status).toBe(403);
    for (const ruim of [
      '{',
      'null',
      { ...pedido, modo: 'x' },
      { ...pedido, frase: ' ' },
      { ...pedido, quem: 'x'.repeat(7000) },
    ])
      expect((await post(ruim)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    expect((await post(pedido, site, {})).status).toBe(503);
  });

  it('a conversa entre pessoas tem as próprias instruções', async () => {
    const f = fingirIA(200, fala(JSON.stringify({ fala: 'Oi.' })));
    expect((await post({ ...pedido, modo: 'conversa' })).status).toBe(200);
    const enviado = JSON.parse(f.mock.calls[0][1]!.body as string);
    expect(enviado.system).toBe(INSTRUCOES_CONVERSA);
    expect(enviado.output_config.format.schema).toEqual(ESQUEMA_CONVERSA);
    expect((await post({ ...pedido, modo: 'toString' })).status).toBe(400);
  });

  it('o jogo mostra a mensagem do servidor', async () => {
    const pelo = async (status: number, corpo: unknown) => {
      fingirIA(status, corpo);
      const r = await post(pedido);
      vi.stubGlobal('fetch', () => Promise.resolve(r));
      return julgar('plante', { quem: 'x' }, nada, 'https://servidor/').then(
        () => 'ok',
        (e: Error) => e.message,
      );
    };
    const erro = (message: string) => ({ type: 'error', error: { type: 'invalid_request_error', message } });
    expect(await pelo(400, erro('Your credit balance is too low'))).toBe('Erro: falta de crédito na IA.');
    expect(await pelo(200, fala('', 'refusal'))).toMatch(/não quis/);
    expect(await pelo(200, fala('{"cre', 'max_tokens'))).toMatch(/incompleta/);
    expect(await pelo(200, fala(JSON.stringify(resposta())))).toBe('ok');
  });
});
