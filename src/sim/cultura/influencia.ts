import type { Simulacao } from '../simulacao';
import { MAX_CRENCAS, MAX_RELACOES, N_ACOES } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import { ajustarRelacaoGrupos } from '../social/grupos';

/**
 * Influência social (uma vez por dia):
 * - cada pessoa puxa suas crenças na direção do que acreditam as pessoas que ela conhece,
 *   com peso pelo afeto, pelo respeito e pelo prestígio (líderes pesam mais);
 * - conformistas seguem a maioria; os "do contra" se afastam justamente do que todos pensam;
 * - abertura acelera, teimosia e apego à tradição freiam; crenças compatíveis entram mais fácil;
 * - crenças que ninguém reforça vão enfraquecendo;
 * - grupos com crenças diferentes passam a desconfiar uns dos outros.
 */

/** Velocidade de mudança das crenças por dia. */
/** Até onde um povo sabe do outro (m). */
const SE_CONHECEM = 3000;
const TAXA = 0.05;

let soma = new Float64Array(64);

export function influenciaDiaria(s: Simulacao): void {
  const p = s.pessoas;
  const nCrencas = s.crencas.lista.length;
  if (soma.length < nCrencas) soma = new Float64Array(nCrencas * 2);
  const lideres = new Set<number>();
  for (const g of s.grupos) if (g.ativo && g.lider) lideres.add(g.lider);

  // Calcula todos os novos valores antes de aplicar (para a ordem não importar).
  const mudancas: [number, number, number][] = [];
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i] || p.idade[i] < 6) continue;
    soma.fill(0, 0, nCrencas);
    let pesoTotal = 0;
    const o = i * MAX_RELACOES;
    for (let r = 0; r < MAX_RELACOES; r++) {
      const u = p.relUid[o + r];
      if (!u) continue;
      const j = p.indiceDoUid(u);
      if (j < 0) continue;
      const peso =
        0.1 + Math.max(0, p.relAfeto[o + r]) * 0.6 + p.relRespeito[o + r] * 0.6 + (lideres.has(u) ? 0.8 : 0);
      pesoTotal += peso;
      const oc = j * MAX_CRENCAS;
      for (let k = 0; k < MAX_CRENCAS; k++) {
        const id = p.crencaId[oc + k];
        if (id >= 0) soma[id] += peso * p.crencaForca[oc + k];
      }
    }
    const conformismo = p.traco(i, T.Conformismo);
    const abertura = 0.4 + p.traco(i, T.Abertura) * 0.6 - p.traco(i, T.Teimosia) * 0.5;
    const tradicao = 1 - p.traco(i, T.Tradicao) * 0.5;
    const forcaDe = (c: number) => p.crenca(i, c);
    for (let id = 0; id < nCrencas; id++) {
      const minha = p.crenca(i, id);
      if (pesoTotal === 0) {
        if (minha !== 0) mudancas.push([i, id, minha * 0.997]);
        continue;
      }
      const media = soma[id] / pesoTotal; // quem não tem a crença conta como neutro
      if (Math.abs(media) < 0.02 && minha === 0) continue;
      let delta: number;
      if (conformismo < 0.3 && Math.abs(media) > 0.4) {
        // "Do contra": quanto mais todo mundo acredita, mais ele rejeita.
        delta = -Math.sign(media) * (0.3 - conformismo) * TAXA * 2;
      } else {
        const compat = s.crencas.compatibilidade(id, forcaDe);
        delta = (media - minha) * TAXA * (0.3 + conformismo) * Math.max(0, abertura) * (1 + compat * 0.4);
      }
      // Ideias plantadas com "e ensinar aos outros" pegam mais; "em segredo", menos.
      const ideia = s.ideias.get(id);
      if (ideia && delta > 0 === media > 0) delta *= ideia.contagio;
      // Tradição freia, principalmente quando a mudança é para abandonar algo que já se acredita.
      if (minha !== 0 && Math.sign(delta) !== Math.sign(minha)) delta *= tradicao;
      let nova = minha + delta;
      nova *= 0.997; // sem reforço, a crença enfraquece devagar
      if (Math.abs(nova) < 0.02 && minha === 0) continue;
      if (Math.abs(nova - minha) > 1e-4) mudancas.push([i, id, nova]);
    }
  }
  for (const [i, id, v] of mudancas) p.definirCrenca(i, id, v);

  tensaoEntreGrupos(s, nCrencas);

  // Hábitos esquecem devagar se não são reforçados.
  for (let k = 0; k < p.usados * N_ACOES; k++) if (p.habito[k] !== 0) p.habito[k] *= 0.95;
}

/** Média das crenças de cada grupo, dissidência de cada pessoa e desconfiança entre grupos diferentes. */
function tensaoEntreGrupos(s: Simulacao, nCrencas: number): void {
  const p = s.pessoas;
  const medias: Float64Array[] = [];
  for (const g of s.gruposCheios) medias[g.id] = new Float64Array(nCrencas);
  const contagem = new Int32Array(s.grupos.length);
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i] || p.idade[i] < 12) continue;
    const g = p.bando[i];
    contagem[g]++;
    const oc = i * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const id = p.crencaId[oc + k];
      if (id >= 0) medias[g][id] += p.crencaForca[oc + k];
    }
  }
  medias.forEach((m, g) => {
    if (contagem[g]) for (let id = 0; id < nCrencas; id++) m[id] /= contagem[g];
  });
  // Dissidência: distância das crenças da pessoa para a média do grupo.
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    const m = medias[p.bando[i]];
    let d = 0;
    let n = 0;
    for (let id = 0; id < nCrencas; id++) {
      const minha = p.crenca(i, id);
      if (Math.abs(m[id]) < 0.15 && Math.abs(minha) < 0.15) continue;
      d += Math.abs(minha - m[id]);
      n++;
    }
    p.dissidencia[i] = n ? Math.min(1, d / n / 1.2) : 0;
  }
  // Grupos parecidos se aproximam; grupos com crenças opostas se estranham.
  for (const { id: a, x, z } of s.gruposCheios) {
    if (!contagem[a]) continue;
    // Quem vive longe demais nem sabe que o outro existe.
    for (const { id: b } of s.gruposPerto(x, z, SE_CONHECEM)) {
      if (b <= a || !contagem[b]) continue;
      let d = 0;
      let n = 0;
      for (let id = 0; id < nCrencas; id++) {
        if (Math.abs(medias[a][id]) < 0.1 && Math.abs(medias[b][id]) < 0.1) continue;
        d += Math.abs(medias[a][id] - medias[b][id]);
        n++;
      }
      const dist = n ? d / n : 0;
      ajustarRelacaoGrupos(s, a, b, (0.25 - dist) * 0.02);
    }
  }
}
