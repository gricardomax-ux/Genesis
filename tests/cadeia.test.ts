import { describe, expect, it } from 'vitest';
import type { ConfigMundo } from '../src/shared/tipos';
import { SEGUNDOS_POR_DIA } from '../src/shared/calendario';
import { M } from '../src/shared/materiais';
import { K, N_CONHECIMENTOS, PALAVRAS } from '../src/sim/cultura/conhecimentos';
import { ACOES } from '../src/sim/ia/acoes';
import type { Contexto } from '../src/sim/ia/contexto';
import { pegar, puxando, recolherPuxados, soltar } from '../src/sim/ia/puxar';
import { TipoAnimal } from '../src/sim/mundo/animais';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { deposito } from '../src/sim/obras';
import { Acao } from '../src/sim/pessoas/pessoas';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';

const config = (populacao: number, semente: string): ConfigMundo => ({
  nome: 'Teste',
  semente,
  tipoTerreno: 'ilha',
  abundancia: 0.6,
  populacao,
});
const SEM_CONTEXTO = {} as Contexto;
const NOVOS = [
  TipoConstrucao.Tear,
  TipoConstrucao.Moenda,
  TipoConstrucao.Poco,
  TipoConstrucao.Carrinho,
  TipoConstrucao.Arado,
  TipoConstrucao.Canoa,
];

function avancar(s: Simulacao, dias: number): void {
  for (let k = 0; k < dias * SEGUNDOS_POR_DIA; k++) s.passo(10);
}
/** Tudo até o bronze: com fábricas e trator, tear e arado já teriam ficado para trás. */
function ensinar(s: Simulacao): void {
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++)
    if (p.vivo[i] && p.idade[i] >= 10)
      for (let k = 0; k <= K.Bronze; k++) if (!p.sabe(i, k)) p.aprender(i, k);
}
const quantas = (s: Simulacao, tipos: number[]) => {
  let n = 0;
  for (let k = 0; k < s.construcoes.usados; k++)
    if (s.construcoes.ativo[k] && tipos.includes(s.construcoes.tipo[k])) n++;
  return n;
};
/** Um adulto num lugar aberto, com um ponto livre a `d` metros. */
function adulto(s: Simulacao): number {
  const p = s.pessoas;
  for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.idade[i] > 18 && p.idade[i] < 45) return i;
  throw new Error('sem adultos');
}

describe('a cadeia: da roda ao bronze', () => {
  it('um mundo salvo antes, com menos saberes, abre sem trocar o que cada um sabe', () => {
    const a = new Simulacao(config(60, 'antes'));
    avancar(a, 1);
    const f = fotografar(a);
    const p = f.pessoas as Record<string, Uint32Array | Float32Array>;
    const n = p.vivo.length;
    const N_ANTES = 24;
    const bits = new Uint32Array(n);
    const forca = new Float32Array(n * N_ANTES);
    for (let i = 0; i < n; i++) {
      bits[i] = p.conheceBits[i * PALAVRAS];
      for (let k = 0; k < N_ANTES; k++) forca[i * N_ANTES + k] = p.conhece[i * N_CONHECIMENTOS + k];
    }
    p.conheceBits = bits;
    p.conhece = forca;
    const b = restaurar(config(60, 'antes'), f);
    let sabem = 0;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < N_CONHECIMENTOS; k++) {
        expect(b.pessoas.sabe(i, k)).toBe(a.pessoas.sabe(i, k));
        if (b.pessoas.sabe(i, k)) sabem++;
      }
    expect(sabem).toBeGreaterThan(0);
    avancar(b, 0.2);
    expect(b.pessoas.vivos).toBeGreaterThan(0);
  });

  it('quem não sabe não faz; quem sabe faz com as próprias mãos e usa', () => {
    const s = new Simulacao(config(70, 'oficinas'));
    avancar(s, 6);
    expect(quantas(s, NOVOS)).toBe(0);
    ensinar(s);
    let [panos, fios, teares] = [0, 0, 0];
    for (let d = 0; d < 40 && !(panos && teares && fios && quantas(s, NOVOS) > 1); d++) {
      avancar(s, 1);
      teares = Math.max(teares, quantas(s, [TipoConstrucao.Tear]));
      const p = s.pessoas;
      for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.tecido[i] > 0) panos++;
      for (const g of s.grupos) {
        const k = g.ativo ? deposito(s, g.id, false) : -1;
        if (k >= 0) fios += s.construcoes.quantos(k, M.Fio);
      }
    }
    expect(quantas(s, NOVOS)).toBeGreaterThan(1);
    expect(teares).toBeGreaterThan(0);
    expect(fios).toBeGreaterThan(0);
    expect(panos).toBeGreaterThan(0);
  });

  it('o carrinho tem um dono de cada vez, anda com ele e fica onde é largado', () => {
    const s = new Simulacao(config(40, 'carrinho'));
    const [p, c] = [s.pessoas, s.construcoes];
    const k = c.criar(TipoConstrucao.Carrinho, p.x[0], p.z[0], p.bando[0], 0);
    expect(pegar(s, 0, k)).toBe(true);
    expect(pegar(s, 1, k)).toBe(false);
    expect(puxando(s, 0)).toBe(TipoConstrucao.Carrinho);
    p.x[0] += 9;
    soltar(s, 0);
    expect(puxando(s, 0)).toBe(-1);
    expect(c.x[k]).toBeCloseTo(p.x[0], 3);
    // Quem morre puxando não leva o carrinho junto.
    expect(pegar(s, 1, k)).toBe(true);
    s.morrer(1, 'de velhice');
    recolherPuxados(s);
    expect(c.valor[k]).toBe(0);
    expect(c.ativo[k]).toBe(1);
  });

  it('bebe no poço de casa, mas com muita sede vai pelo caminho certo até o rio', () => {
    const s = new Simulacao(config(40, 'poco'));
    const [p, c] = [s.pessoas, s.construcoes];
    // Alguém com a água mais longe do que o poço.
    let i = -1;
    for (let j = 0; j < p.usados; j++) if (p.vivo[j] && s.campoAgua.distanciaEm(p.x[j], p.z[j]) > 12) i = j;
    expect(i).toBeGreaterThanOrEqual(0);
    c.criar(TipoConstrucao.Poco, p.x[i] + 3, p.z[i], p.bando[i], 0);
    p.agua[i] = 45;
    expect(ACOES[Acao.Beber].iniciar(s, i, SEM_CONTEXTO)).toBe(true);
    expect(p.alvoRecurso[i]).toBeLessThanOrEqual(-10);
    p.agua[i] = 12;
    expect(ACOES[Acao.Beber].iniciar(s, i, SEM_CONTEXTO)).toBe(true);
    expect(p.alvoRecurso[i]).toBe(-1);
  });

  it('só a cabra vai para o curral', () => {
    const s = new Simulacao(config(40, 'cabra'));
    const p = s.pessoas;
    const i = adulto(s);
    s.construcoes.criar(TipoConstrucao.Curral, p.x[i] + 15, p.z[i], p.bando[i], 0);
    const a = s.animais;
    expect(a.manadas.some((m) => m.tipo === TipoAnimal.Cabra)).toBe(true);
    let cabra = -1;
    for (let k = 0; k < a.usados; k++) {
      if (a.tipo[k] !== TipoAnimal.Cabra) [a.x[k], a.z[k]] = [p.x[i] + 20, p.z[i]];
      else if (cabra < 0) cabra = k;
      else a.matar(k);
    }
    [a.x[cabra], a.z[cabra]] = [p.x[i] - 40, p.z[i]];
    expect(ACOES[Acao.Domesticar].iniciar(s, i, SEM_CONTEXTO)).toBe(true);
    expect(p.alvoRecurso[i]).toBe(cabra);
    a.matar(cabra);
    expect(ACOES[Acao.Domesticar].iniciar(s, i, SEM_CONTEXTO)).toBe(false);
  });

  it('salvar no meio do trabalho e abrir continua igual', () => {
    const cfg = config(60, 'cadeia-salva');
    const a = new Simulacao(cfg);
    ensinar(a);
    avancar(a, 9);
    const b = restaurar(cfg, structuredClone(fotografar(a)));
    avancar(a, 3);
    avancar(b, 3);
    expect(b.pessoas.vivos).toBe(a.pessoas.vivos);
    expect(fotografar(b)).toEqual(fotografar(a));
  });
});
