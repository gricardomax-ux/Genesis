import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import { fotografar, restaurar } from '../src/sim/salvar';
import { deArquivo, paraArquivo, type ResumoMundo } from '../src/shared/saves';
import { plantarIdeia } from '../src/sim/cultura/ideias';
import { BuscaIdeias } from '../src/ideias/busca';
import type { ConfigMundo } from '../src/shared/tipos';

const config: ConfigMundo = {
  nome: 'Mundo <b>1</b>',
  semente: 'salvar',
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 200,
};
const resumo = (s: Simulacao): ResumoMundo => ({
  id: 'x',
  config,
  tempo: s.tempo,
  populacao: s.pessoas.vivos,
  criadoEm: 1,
  salvoEm: 2,
});

describe('salvar e abrir', () => {
  it('o mundo aberto de um arquivo continua exatamente igual ao que não foi salvo', () => {
    const a = new Simulacao(config);
    for (let k = 0; k < 600 * 25; k++) a.passo(10);
    plantarIdeia(a, new BuscaIdeias().buscar('temer o fogo')[0].ideia, {
      tipo: 'pessoa',
      uid: a.pessoas.uid[0],
    });
    const texto = paraArquivo({ resumo: resumo(a), foto: fotografar(a), marcados: [[3, 'Ana']] });
    const lido = deArquivo(texto);
    expect(lido.marcados).toEqual([[3, 'Ana']]);
    const b = restaurar(lido.resumo.config, lido.foto);
    expect(fotografar(b)).toEqual(fotografar(a));
    for (let k = 0; k < 600 * 15; k++) {
      a.passo(10);
      b.passo(10);
    }
    expect(b.pessoas.vivos).toBe(a.pessoas.vivos);
    expect(fotografar(b)).toEqual(fotografar(a));
    expect(b.stats.vista(b)).toEqual(a.stats.vista(a));
  });

  it('salvar não mexe no mundo que está rodando', () => {
    const a = new Simulacao(config);
    const b = new Simulacao(config);
    for (let k = 0; k < 600 * 3; k++) {
      a.passo(10);
      b.passo(10);
      if (k % 300 === 0) fotografar(a);
    }
    expect(fotografar(a)).toEqual(fotografar(b));
  });

  it('abre um mundo de uma versão antiga, com menos colunas por pessoa', () => {
    const a = new Simulacao(config);
    const f = fotografar(a);
    const p = f.pessoas as Record<string, Float32Array>;
    const cap = a.pessoas.usados;
    const col = p.habito.length / cap;
    const velho = new Float32Array(cap * (col - 1));
    for (let i = 0; i < cap; i++) velho.fill(i, i * (col - 1), (i + 1) * (col - 1));
    p.habito = velho;
    const b = restaurar(config, f);
    expect(b.pessoas.habito[5 * col]).toBe(5);
    expect(b.pessoas.habito[5 * col + col - 2]).toBe(5);
    expect(b.pessoas.habito[6 * col]).toBe(6);
  });

  it('recusa arquivos que não são mundos', () => {
    expect(() => deArquivo('oi')).toThrow(/não é um mundo/);
    expect(() => deArquivo('{"a":1}')).toThrow(/não é um mundo/);
    expect(() => deArquivo('{"genesis":99}')).toThrow(/mais nova/);
    expect(() => deArquivo('{"genesis":1,"resumo":{}}')).toThrow(/danificado/);
  });
});
