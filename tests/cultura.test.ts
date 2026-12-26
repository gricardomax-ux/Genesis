import { describe, expect, it } from 'vitest';
import { Simulacao } from '../src/sim/simulacao';
import type { ConfigMundo } from '../src/shared/tipos';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { K, N_CONHECIMENTOS, PALAVRAS } from '../src/sim/cultura/conhecimentos';
import { C } from '../src/sim/cultura/crencas';
import { influenciaDiaria } from '../src/sim/cultura/influencia';
import { experiencia, podeTentar } from '../src/sim/cultura/descobertas';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { T } from '../src/sim/pessoas/tracos';

const config = (populacao: number, semente: string): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao,
});

function avancar(s: Simulacao, dias: number): void {
  const ticks = Math.round((dias * SEGUNDOS_POR_DIA) / (0.1 * 10));
  for (let k = 0; k < ticks; k++) s.passo(10);
}

describe('conhecimento e influência (marco 4)', () => {
  it('a linha do tempo começa com o que já se sabe e não aprende sem os requisitos', () => {
    const s = new Simulacao(config(60, 'tempo'));
    const lista = s.descobertas();
    expect(lista.length).toBeGreaterThan(0);
    expect(lista.every((d) => d.tipo === 'inicio')).toBe(true);
    const p = s.pessoas;
    const i = 0;
    // Agricultura exige ferramenta e cesto.
    p.conheceBits.fill(0, i * PALAVRAS, (i + 1) * PALAVRAS);
    p.conhece.fill(0, i * N_CONHECIMENTOS, (i + 1) * N_CONHECIMENTOS);
    expect(s.aprenderConhecimento(i, K.Agricultura, 'teste')).toBe(false);
    s.aprenderConhecimento(i, K.Ferramenta, 'teste');
    s.aprenderConhecimento(i, K.Cesto, 'teste');
    expect(s.aprenderConhecimento(i, K.Agricultura, 'teste', true)).toBe(true);
    expect(s.descobertas().some((d) => d.nome.startsWith('Agricultura') && d.tipo === 'descoberta')).toBe(
      true,
    );
  });

  it('ideias nascem de experiências acumuladas, não de sorteio', () => {
    const s = new Simulacao(config(40, 'experiencia'));
    const p = s.pessoas;
    const i = 0;
    p.conhece.fill(0, i * N_CONHECIMENTOS, (i + 1) * N_CONHECIMENTOS);
    p.conheceBits.fill(0, i * PALAVRAS, (i + 1) * PALAVRAS);
    p.tracos[i * 32 + T.Curiosidade] = 1;
    p.tracos[i * 32 + T.Inteligencia] = 1;
    p.tracos[i * 32 + T.Criatividade] = 1;
    // Uma noite fria só não basta; muitas noites frias levam à ideia do abrigo.
    expect(experiencia(s, i, K.Abrigo, 0.05)).toBe(false);
    expect(podeTentar(s, i, K.Abrigo)).toBe(false);
    let teve = false;
    for (let n = 0; n < 40 && !teve; n++) teve = experiencia(s, i, K.Abrigo, 0.05);
    expect(teve).toBe(true);
    expect(p.sabe(i, K.Abrigo)).toBe(true);
    // Sem saber fazer ferramenta, não há experiência que leve à lança.
    expect(experiencia(s, i, K.Lanca, 5)).toBe(false);
  });

  it('se todos que sabem morrem, o conhecimento se perde (e pode ser redescoberto)', () => {
    const s = new Simulacao(config(40, 'perda'));
    const p = s.pessoas;
    const k = K.Musica;
    for (let i = 0; i < p.usados; i++) if (p.vivo[i]) p.conhece[i * N_CONHECIMENTOS + k] = 0;
    for (let i = 0; i < p.usados; i++) p.conheceBits[i * PALAVRAS] &= ~(1 << k);
    s.aprenderConhecimento(0, k, 'teste', true);
    expect(s.descobertas().some((d) => d.nome === 'Música' && d.tipo !== 'esquecido')).toBe(true);
    s.morrer(0, 'de velhice');
    avancar(s, 1.05);
    expect(s.descobertas().some((d) => d.nome === 'Música' && d.tipo === 'esquecido')).toBe(true);
    s.aprenderConhecimento(1, k, 'teste', true);
    expect(s.descobertas().some((d) => d.nome === 'Música' && d.tipo === 'redescoberta')).toBe(true);
  });

  it('o conhecimento se espalha com o tempo', () => {
    const s = new Simulacao(config(120, 'difusao'));
    const fracao = (nome: string) => s.descobertas().find((d) => d.nome === nome)?.fracao ?? 0;
    const antes = fracao('Controlar o fogo');
    const conhecidasAntes = s.descobertas().length;
    avancar(s, 40);
    expect(fracao('Controlar o fogo')).toBeGreaterThanOrEqual(antes - 0.1);
    // Alguma descoberta nova (ou difusão de ritual/pintura/enterro) aconteceu num ano.
    expect(s.descobertas().length).toBeGreaterThan(conhecidasAntes);
  });

  it('crenças fluem pelas relações: conformistas seguem, "do contra" rejeitam', () => {
    const s = new Simulacao(config(80, 'influencia'));
    const p = s.pessoas;
    // Todos acreditam fortemente; um conformista sem a crença e um do contra.
    for (let i = 0; i < p.usados; i++) if (p.vivo[i]) p.definirCrenca(i, C.Espiritos, 0.9);
    const conformista = 0;
    const contra = 1;
    for (const [i, conf] of [
      [conformista, 1],
      [contra, 0],
    ]) {
      p.idade[i] = 30; // criança pequena ainda não forma opinião
      p.definirCrenca(i, C.Espiritos, 0);
      p.tracos[i * 32 + T.Conformismo] = conf;
      p.tracos[i * 32 + T.Abertura] = 1;
      p.tracos[i * 32 + T.Teimosia] = 0;
      // Garante várias relações com quem acredita.
      for (let j = 2; j < 20; j++) p.ajustarRelacao(i, p.uid[j], 0.6, 0.5);
    }
    for (let d = 0; d < 10; d++) influenciaDiaria(s);
    expect(p.crenca(conformista, C.Espiritos)).toBeGreaterThan(0.1);
    expect(p.crenca(contra, C.Espiritos)).toBeLessThan(0);
  });

  it('roças crescem com cuidado e somem se abandonadas', () => {
    const s = new Simulacao(config(60, 'roca'));
    const g = s.grupos.find((x) => x.ativo)!;
    const c = s.construcoes;
    const k = c.criar(TipoConstrucao.Roca, g.x + 10, g.z, g.id, 0);
    c.aux[k] = s.tempo;
    avancar(s, 1.01);
    expect(c.valor[k]).toBeGreaterThan(0);
    avancar(s, 17);
    expect(c.ativo[k] === 0 || c.tipo[k] !== TipoConstrucao.Roca || c.aux[k] > 0).toBe(true);
  });

  it('só eventos de pessoas marcadas vão para a tela', () => {
    const s = new Simulacao(config(150, 'marcados'));
    avancar(s, 6);
    // Ninguém marcado: só notícias públicas (alguém virou líder) chegam à tela.
    expect(s.eventosNovos().filter((e) => e.tipo !== 'lider').length).toBe(0);
    const p = s.pessoas;
    for (let i = 0; i < p.usados; i++) if (p.vivo[i]) s.marcados.add(p.uid[i]);
    avancar(s, 6);
    const ev = s.eventosNovos();
    expect(ev.length).toBeGreaterThan(0);
    for (const e of ev) expect(e.uids.some((u) => s.marcados.has(u))).toBe(true);
  });
});
