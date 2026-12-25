/**
 * O tempo gasta as construções: a palha apodrece, a chuva entra, o vento derruba o que foi mal feito.
 * Quem mora ali conserta; se ninguém conserta, um dia cai.
 */
import { efeitosDe, Forma, temPlano } from '../shared/plano';
import { TipoConstrucao } from './mundo/construcoes';
import { dist } from './mundo/geo';
import { aObra } from './obras';
import type { Simulacao } from './simulacao';

/** A partir daqui vale a pena trocar a cobertura; daqui em diante ela não segura mais nada. */
export const PRECISA_CONSERTO = 0.85;
const CAI_SOZINHA = 3;
/** Até onde o povo cuida do que é dele (m). */
const PERTO = 70;

/** Uma vez por dia. */
export function envelhecer(s: Simulacao): void {
  const c = s.construcoes;
  s.reformas.clear();
  for (let k = 0; k < c.usados; k++) {
    const tipo = c.tipo[k];
    if (!c.ativo[k] || !temPlano(tipo)) continue;
    const plano = c.planoDe(k)!;
    if (plano.forma === Forma.Mastro || plano.forma === Forma.Cercado) continue;
    const e = efeitosDe(plano, tipo);
    const antes = c.dano[k];
    c.dano[k] += 1 / e.dura;
    const g = s.grupos[c.grupo[k]];
    const usada = !!g?.ativo && dist(g.x, g.z, c.x[k], c.z[k]) < PERTO;
    if (s.climaEm(c.x[k], c.z[k]) === 'tempestade') {
      c.dano[k] += 0.03 + Math.max(0, 1 - e.firmeza) * 0.15;
      if (e.firmeza < 0.62 && s.rng.chance((0.68 - e.firmeza) * 0.6)) {
        cair(s, k, usada, 'O vento derrubou');
        continue;
      }
    }
    if (c.dano[k] > CAI_SOZINHA) {
      cair(s, k, usada, 'De tão velha e sem conserto, caiu');
      continue;
    }
    // A tela só precisa saber quando a diferença aparece.
    if (Math.floor(antes * 8) !== Math.floor(c.dano[k] * 8)) c.mudouNaTela();
    if (usada && c.dano[k] > PRECISA_CONSERTO) {
      const l = s.reformas.get(g.id);
      if (l) l.push(k);
      else s.reformas.set(g.id, [k]);
    }
  }
}

function cair(s: Simulacao, k: number, usada: boolean, como: string): void {
  const c = s.construcoes;
  const i = s.pessoas.indiceDoUid(c.uid[k]);
  const o = aObra(c.tipo[k]);
  if (usada && i >= 0) {
    s.pessoas.registrar(i, `${s.dataCurta()}: ${como.toLowerCase()} ${o} que tinha feito.`);
    s.eventoPessoal(i, 'outro', `${como} ${o} de ${s.pessoas.nomes[i]}.`);
  }
  c.remover(k);
}

/** Uma construção do povo que pede conserto, ou -1. */
export function reformaDoPovo(s: Simulacao, g: number): number {
  const c = s.construcoes;
  for (const k of s.reformas.get(g) ?? [])
    if (c.ativo[k] && c.grupo[k] === g && c.tipo[k] !== TipoConstrucao.Obra && c.dano[k] > PRECISA_CONSERTO)
      return k;
  return -1;
}
