/**
 * Coisas que se levam puxando: o carrinho e o arado. Ficam paradas no acampamento até alguém pegar; de
 * quem puxa, `valor` guarda o uid. Quem solta deixa a coisa onde estiver.
 */
import { M } from '../../shared/materiais';
import { TipoConstrucao } from '../mundo/construcoes';
import { dist } from '../mundo/geo';
import { Acao, Fase } from '../pessoas/pessoas';
import type { Simulacao } from '../simulacao';
import { Tarefa } from './oficio';
import { irPara } from './util';

/** Vai buscar o carrinho até esta distância, e só para viagens mais longas que isto (m). */
const CARRINHO_PERTO = 45;
const VALE_A_PENA = 22;
/** Quantas vezes mais cabe no carrinho do que nos braços. */
export const CARRINHO_LEVA = 4;

export const sePuxa = (tipo: number): boolean =>
  tipo === TipoConstrucao.Carrinho || tipo === TipoConstrucao.Arado;

/** O tipo do que a pessoa puxa agora, ou -1. */
export function puxando(s: Simulacao, i: number): number {
  const k = s.pessoas.veiculo[i] - 1;
  const c = s.construcoes;
  return k >= 0 && c.ativo[k] && c.valor[k] === s.pessoas.uid[i] ? c.tipo[k] : -1;
}

/** Para o quadro: 0 = nada, 1 = carrinho, 2 = arado. */
export const oQuePuxa = (tipo: number): number =>
  tipo === TipoConstrucao.Carrinho ? 1 : tipo === TipoConstrucao.Arado ? 2 : 0;

/** Um carrinho (ou arado) do povo, parado, perto da pessoa; senão, -1. */
export function livrePerto(s: Simulacao, i: number, tipo: TipoConstrucao, raio: number): number {
  const p = s.pessoas;
  const c = s.construcoes;
  return c.maisProxima(tipo, p.x[i], p.z[i], raio, (k) => c.grupo[k] === p.bando[i] && c.valor[k] === 0);
}

export function pegar(s: Simulacao, i: number, k: number): boolean {
  const c = s.construcoes;
  if (k < 0 || !c.ativo[k] || !sePuxa(c.tipo[k]) || c.valor[k]) return false;
  c.valor[k] = s.pessoas.uid[i];
  s.pessoas.veiculo[i] = k + 1;
  c.mudouNaTela();
  return true;
}

/** Deixa ali mesmo o que vinha puxando. */
export function soltar(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const k = p.veiculo[i] - 1;
  p.veiculo[i] = 0;
  if (k < 0 || !c.ativo[k] || c.valor[k] !== p.uid[i]) return;
  [c.x[k], c.z[k], c.rot[k], c.valor[k]] = [p.x[i], p.z[i], p.rumo[i], 0];
  c.versao++;
}

/** A viagem é longa e pesada: antes, passa para pegar o carrinho. Falso se vai de mãos livres. */
export function passarNoCarrinho(s: Simulacao, i: number, m: number, longe: number): boolean {
  const p = s.pessoas;
  if (p.veiculo[i] || p.idade[i] < 12 || longe < VALE_A_PENA || m === M.Resina) return false;
  if (p.acao[i] !== Acao.Juntar && p.acao[i] !== Acao.Construir) return false;
  const k = livrePerto(s, i, TipoConstrucao.Carrinho, CARRINHO_PERTO);
  if (k < 0) return false;
  p.alvoPessoa[i] = k;
  p.tarefa[i] = Tarefa.PegarCarrinho;
  irPara(s, i, s.construcoes.x[k], s.construcoes.z[k], 1.4);
  return true;
}

const USAM = new Set<number>([Acao.Juntar, Acao.Construir, Acao.Plantar]);

/** Uma vez por segundo: quem parou de usar, ou não está mais aqui, solta. */
export function recolherPuxados(s: Simulacao): void {
  const p = s.pessoas;
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || !sePuxa(c.tipo[k]) || !c.valor[k]) continue;
    const i = p.indiceDoUid(c.valor[k]);
    if (i >= 0 && p.vivo[i] && p.veiculo[i] === k + 1) {
      if (USAM.has(p.acao[i]) && p.fase[i] !== Fase.Livre && dist(p.x[i], p.z[i], c.x[k], c.z[k]) < 900)
        continue;
      soltar(s, i);
    } else {
      c.valor[k] = 0;
      c.versao++;
    }
  }
}
