import { describe, expect, it } from 'vitest';
import { ARVORE_BOA, M, rebrota } from '../src/shared/materiais';
import { receitaDoTipo } from '../src/shared/plano';
import { SEGUNDOS_POR_ANO } from '../src/shared/calendario';
import type { ConfigMundo } from '../src/shared/tipos';
import { K } from '../src/sim/cultura/conhecimentos';
import { acharFonte, derrubar } from '../src/sim/ia/oficio';
import { dePe, ehArvore, plantaMaisPerto, plantaProxima } from '../src/sim/mundo/arvores';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import {
  abrirObra,
  deposito,
  entregar,
  etapaAtual,
  falta,
  faltas,
  materialDaEtapa,
  trabalhar,
  trazidos,
} from '../src/sim/obras';
import { Simulacao } from '../src/sim/simulacao';
import { carregarTerra } from './carregar-terra';

const naTerra: ConfigMundo = {
  nome: 'T',
  semente: '7',
  tipoTerreno: 'terra',
  abundancia: 0.5,
  populacao: 80,
  lugar: { lat: 5.4, lon: 36.2 },
};
const novo = () => new Simulacao(naTerra, carregarTerra());
const adulto = (s: Simulacao) =>
  s.pessoas.idade.findIndex((v, i) => s.pessoas.vivo[i] === 1 && v > 20 && v < 40);

/** Abre uma obra perto do acampamento de alguém. */
function obraNova(s: Simulacao, tipo: TipoConstrucao): number {
  const g = s.grupos[s.pessoas.bando[adulto(s)]];
  const k = abrirObra(s, tipo, g.x + 6, g.z + 6, g.id, 0, 0, 60);
  expect(k).toBeGreaterThanOrEqual(0);
  return k;
}

describe('obras', () => {
  it('só sobe com material e trabalho, uma parte de cada vez', () => {
    const s = novo();
    const c = s.construcoes;
    const k = obraNova(s, TipoConstrucao.Cabana);
    expect(trabalhar(s, k, 500)).toBe('parada');
    expect(c.valor[k]).toBe(0);
    expect(faltas(s, k)).toBe('5 troncos e 9 galhos');
    // Dois troncos de cinco: o trabalho para no meio da primeira parte.
    expect(entregar(s, k, M.Tronco, 2)).toBe(0);
    expect(trabalhar(s, k, 500)).toBe('parada');
    expect(c.valor[k]).toBeCloseTo(0.4, 5);
    expect(etapaAtual(s, k)).toBe(0);
    // O que sobra volta na mão, e osso já não serve: a parte começou com madeira.
    expect(entregar(s, k, M.Tronco, 9)).toBe(6);
    expect(entregar(s, k, M.Osso, 3)).toBe(3);
    entregar(s, k, M.Galho, 9);
    entregar(s, k, M.Barro, 10);
    entregar(s, k, M.Fibra, 4);
    entregar(s, k, M.Folha, 14);
    expect(faltas(s, k)).toBe('');
    let vezes = 0;
    while (trabalhar(s, k, 10) !== 'pronta' && vezes < 100) vezes++;
    expect(vezes).toBeGreaterThan(15);
    expect(c.tipo[k]).toBe(TipoConstrucao.Cabana);
    expect(c.acabamento[k]).toBe(M.Folha + 1);
    expect(c.itens.has(k)).toBe(false);
  });

  it('o material trazido fica no chão e vai sendo gasto', () => {
    const s = novo();
    const k = obraNova(s, TipoConstrucao.Abrigo);
    entregar(s, k, M.Galho, 9);
    expect(materialDaEtapa(s, k, 0)).toBe(M.Galho);
    expect(falta(s, k, 0)).toBe(0);
    expect(trazidos(s, k)).toEqual([[M.Galho, 9]]);
    trabalhar(s, k, receitaDoTipo(TipoConstrucao.Abrigo)[0].trabalho / 3);
    expect(trazidos(s, k)).toEqual([[M.Galho, 6]]);
  });

  it('o povo inteiro, sem ninguém mandar, junta material e termina obras', () => {
    const s = novo();
    const p = s.pessoas;
    for (let i = 0; i < p.usados; i++) {
      p.aprender(i, K.Ferramenta);
      p.aprender(i, K.Cabana);
    }
    const c = s.construcoes;
    const viuObra = new Set<number>();
    let levando = 0;
    for (let k = 0; k < 600 * 8; k++) {
      s.passo(10);
      if (k % 20) continue;
      for (let q = 0; q < c.usados; q++) if (c.ativo[q] && c.tipo[q] === TipoConstrucao.Obra) viuObra.add(q);
      for (let i = 0; i < p.usados; i++) if (p.vivo[i] && p.carga[i]) levando++;
    }
    const prontas = [...viuObra].filter((q) => c.ativo[q] && c.tipo[q] === TipoConstrucao.Cabana);
    expect(prontas.length).toBeGreaterThan(2);
    expect(levando).toBeGreaterThan(20);
    // Nenhuma cabana existe sem ter sido obra antes.
    for (let q = 0; q < c.usados; q++)
      if (c.ativo[q] && c.tipo[q] === TipoConstrucao.Cabana) expect(viuObra.has(q)).toBe(true);
    expect(s.derrubadas.size).toBeGreaterThan(0);
    expect(s.grupos.some((g) => g.ativo && deposito(s, g.id) >= 0)).toBe(true);
  }, 30000);
});

describe('árvores', () => {
  it('cai com machado, vira tronco e galho, e rebrota em alguns anos', () => {
    const s = novo();
    const p = s.pessoas;
    const i = adulto(s);
    const a = plantaMaisPerto(s, p.x[i], p.z[i], 400, (pl, fruta) => ehArvore(pl) && !fruta)!;
    expect(a).not.toBeNull();
    [p.x[i], p.z[i], p.fonteX[i], p.fonteZ[i]] = [a.x + 1, a.z, a.x, a.z];
    // Sem ferramenta ninguém tira tronco de árvore em pé.
    p.ferramenta[i] = 0;
    expect(acharFonte(s, i, M.Tronco)).toBeNull();
    s.semFonte.clear();
    p.ferramenta[i] = 1;
    expect(acharFonte(s, i, M.Tronco)).not.toBeNull();
    const k = derrubar(s, i);
    const c = s.construcoes;
    expect(c.tipo[k]).toBe(TipoConstrucao.ArvoreCaida);
    expect(c.quantos(k, M.Tronco)).toBeGreaterThan(0);
    expect(c.quantos(k, M.Galho)).toBeGreaterThan(0);
    expect(dePe(s, a.chave)).toBe(0);
    expect(plantaProxima(s, a.x, a.z, 0.5, ehArvore)).toBeNull();
    s.tempo += SEGUNDOS_POR_ANO * 3;
    const meio = dePe(s, a.chave);
    expect(meio).toBeGreaterThan(0.2);
    expect(meio).toBeLessThan(ARVORE_BOA);
    s.tempo += SEGUNDOS_POR_ANO * 4;
    expect(plantaProxima(s, a.x, a.z, 0.5, ehArvore)?.chave).toBe(a.chave);
    expect(rebrota(20)).toBe(1);
  });
});
