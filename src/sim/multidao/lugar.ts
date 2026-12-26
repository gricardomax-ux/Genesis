import { dist, dx, leste } from '../mundo/geo';
import { raioDaCidade } from '../cidade';
import { fertilidade } from '../mundo/terra-lugar';
import type { Simulacao } from '../simulacao';

/** Largura de água ou penhasco que ninguém atravessa a pé (m). */
const BARREIRA = 60;
const PASSO = 20;

/** Dá para ir a pé, mais ou menos em linha reta? */
function daParaIr(s: Simulacao, x: number, z: number, px: number, pz: number): boolean {
  const n = Math.ceil(dist(x, z, px, pz) / PASSO);
  const largo = dx(x, z, px, pz);
  let preso = 0;
  for (let k = 1; k < n; k++) {
    const f = k / n;
    const cz = z + (pz - z) * f;
    // `largo` já conta o quanto a Terra estreita longe do equador.
    const cx = x + largo * f * leste(cz);
    // Na Terra, basta não haver mar no caminho: calcular o chão de cada pedaço dele custaria caro.
    const passa = s.globo ? s.globo.terra.costa(cx, cz) > 0 : s.nav.passavel(cx, cz);
    preso = passa ? 0 : preso + PASSO;
    if (preso >= BARREIRA) return false;
  }
  return true;
}

/** Quantos cantos em volta têm chão firme e plano, de 0 a 12. */
function chaoBom(s: Simulacao, x: number, z: number): number {
  let bons = 0;
  for (let k = 0; k < 12; k++) {
    const [a, d] = [k * 2.4, 13 + k * 2.5];
    const [px, pz] = [x + Math.sin(a) * d * leste(z), z + Math.cos(a) * d];
    if (s.nav.passavel(px, pz) && s.planoEm(px, pz, 2.5)) bons++;
  }
  return bons;
}

/**
 * Onde um povo que vive em resumo pode ir morar: perto de água, com chão para as casas e longe dos
 * outros. As contas mais baratas vêm antes, porque num mundo cheio isto acontece muitas vezes.
 */
export function acharLugar(s: Simulacao, g: number, min: number, max: number): [number, number] | null {
  const { x, z } = s.grupos[g];
  const { rng, globo } = s;
  const bonsLugares: { x: number; z: number; nota: number }[] = [];
  for (let t = 0; t < 70 && bonsLugares.length < 6; t++) {
    const a = rng.entre(0, Math.PI * 2);
    const d = rng.entre(min, max * (1 + t / 70));
    const px = x + Math.sin(a) * d * leste(z);
    const pz = z + Math.cos(a) * d;
    if (
      s
        .gruposPerto(px, pz, 220)
        .some((o) => o.id !== g && dist(o.x, o.z, px, pz) < Math.max(75, raioDaCidade(s.tamanho(o.id)) + 45))
    )
      continue;
    const agua = globo ? globo.aguaReta(px, pz) : s.campoAgua.distanciaEm(px, pz);
    if (agua > 120 || agua < 8) continue;
    // Só daqui em diante o jogo precisa calcular o chão daquele pedaço do mundo.
    if (s.nav.altura(px, pz) < 1.5 || !s.nav.passavel(px, pz)) continue;
    if (!daParaIr(s, x, z, px, pz) || !s.chaoSeco(px, pz, 7)) continue;
    const bons = chaoBom(s, px, pz);
    if (bons < 6) continue;
    let gente = 0;
    for (const o of s.gruposPerto(px, pz, 300)) if (o.id !== g) gente += s.tamanho(o.id);
    const terra = globo ? fertilidade(globo.terra.clima(px, pz)) : 1;
    bonsLugares.push({ x: px, z: pz, nota: terra * 60 + bons * 2 - agua * 0.3 - gente * 0.4 });
  }
  // O caminho até a água é a conta mais cara: só do escolhido (e do próximo, se não der para beber ali).
  bonsLugares.sort((a, b) => b.nota - a.nota);
  for (const l of bonsLugares) {
    const caminho = s.campoAgua.distanciaEm(l.x, l.z);
    if (caminho >= 8 && caminho <= 120) return [l.x, l.z];
  }
  return null;
}
