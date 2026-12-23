import { describe, expect, it } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  ESQUEMA_GRUPO,
  ESQUEMA_PESSOA,
  INSTRUCOES_GRUPO,
  INSTRUCOES_PESSOA,
  descreverPessoa,
  interpretar,
} from '../src/ia/julgamento';
import { limparFrase } from '../src/ia/frase';
import { traduzirErro } from '../src/ia/cliente';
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
        conhecimentos: ['Internet', 3],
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
    expect(erro(401)).toMatchObject({ semChave: true });
    expect(erro(400, 'Your credit balance is too low').message).toMatch(/crédito/);
    expect(erro(400, 'You have reached your specified API usage limits').message).toMatch(/limite de gasto/);
    expect(erro(429).message).toMatch(/Espere/);
    expect(erro(529).message).toMatch(/cheia/);
    expect(traduzirErro(new Anthropic.APIConnectionError({})).message).toMatch(/Sem conexão/);
    expect(traduzirErro(new SyntaxError('json')).message).toMatch(/incompleta/);
  });
});

describe('frase julgada na simulação', () => {
  it('o veredito da IA vale: aceitar muda a pessoa, rejeitar não ensina nada', () => {
    const s = new Simulacao(cfg('veredito'));
    const p = s.pessoas;
    const [a, b] = [0, 1];
    const sim = interpretar(resposta(), 'plantem', nada);
    const nao = interpretar(resposta({ veredito: 'rejeitou', pensamento: 'Não quero.' }), 'plantem', nada);
    const r1 = plantarResolvida(s, sim.ideia, { tipo: 'pessoa', uid: p.uid[a] }, sim.veredito);
    const r2 = plantarResolvida(s, nao.ideia, { tipo: 'pessoa', uid: p.uid[b] }, nao.veredito);
    expect(r1.resultados).toEqual([{ uid: p.uid[a], resultado: 2, frase: 'Essa voz tem razão.' }]);
    expect(r2.resultados[0]).toMatchObject({ resultado: 0, frase: 'Não quero.' });
    expect(p.sabe(a, K.Agricultura)).toBe(true);
    expect(p.sabe(b, K.Agricultura)).toBe(false);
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
