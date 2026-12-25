import { dx as difX, leste } from '../mundo/geo';
import type { Chao } from '../mundo/navegacao';
import type { Campo } from '../mundo/campo-fluxo';
import type { Pessoas } from '../pessoas/pessoas';
import type { Trilhas } from '../mundo/trilhas';

export const enum ResultadoPasso {
  Andando = 0,
  Chegou = 1,
  Travado = 2,
}

/** Distância à frente onde a pessoa "olha" para ver se dá para passar. */
const SONDA = 3.5;
/** Desvios testados (radianos) quando o caminho direto está bloqueado. */
const DESVIOS = [0.5, 1.0, 1.5, 2.1, 2.7];
const GIRO_MAX = 7; // rad/s, só visual

/** Desvios (radianos) que valem a pena para seguir por uma trilha já batida. */
const PELA_TRILHA = [-0.35, 0.35, -0.7, 0.7];

/** Rumo levemente puxado para o chão batido, se houver uma trilha indo para o mesmo lado. */
function rumoPelaTrilha(
  trilhas: Pick<Trilhas, 'desgaste'>,
  nav: Chao,
  x: number,
  z: number,
  rumo: number,
): number {
  const olha = 5;
  let melhor = rumo;
  let nota = trilhas.desgaste(x + Math.sin(rumo) * olha * leste(z), z + Math.cos(rumo) * olha);
  for (const a of PELA_TRILHA) {
    const r = rumo + a;
    const v =
      trilhas.desgaste(x + Math.sin(r) * olha * leste(z), z + Math.cos(r) * olha) - Math.abs(a) * 0.45;
    if (v > nota && nav.passavel(x + Math.sin(r) * olha * leste(z), z + Math.cos(r) * olha)) {
      nota = v;
      melhor = r;
    }
  }
  return melhor;
}

/**
 * Anda um passo em direção ao alvo com desvio simples de obstáculos:
 * se o caminho direto está bloqueado (mar, penhasco), testa ângulos para os lados,
 * preferindo o lado que já vinha usando para não ficar indo e voltando.
 */
export function passo(
  p: Pessoas,
  nav: Chao,
  i: number,
  dt: number,
  raioChegada = 1.5,
  trilhas: Pick<Trilhas, 'desgaste'> | null = null,
): ResultadoPasso {
  const dx = difX(p.x[i], p.z[i], p.alvoX[i], p.alvoZ[i]);
  const dz = p.alvoZ[i] - p.z[i];
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < raioChegada) {
    p.travado[i] = 0;
    return ResultadoPasso.Chegou;
  }
  const x = p.x[i];
  const z = p.z[i];
  let fator = nav.fatorVelocidade(x, z);
  if (fator === 0) fator = 0.5; // se por algum motivo está num lugar bloqueado, deixa sair
  const desejado = Math.atan2(dx, dz);
  let angulo = desejado;
  if (!nav.passavel(x + Math.sin(desejado) * SONDA * leste(z), z + Math.cos(desejado) * SONDA)) {
    let achou = false;
    const lado = p.desvio[i] || 1;
    for (const a of DESVIOS) {
      for (const s of [lado, -lado]) {
        const t = desejado + a * s;
        if (nav.passavel(x + Math.sin(t) * SONDA * leste(z), z + Math.cos(t) * SONDA)) {
          angulo = t;
          p.desvio[i] = s;
          achou = true;
          break;
        }
      }
      if (achou) break;
    }
    if (!achou) {
      p.travado[i] += dt * 4;
      return p.travado[i] > 8 ? ResultadoPasso.Travado : ResultadoPasso.Andando;
    }
  } else {
    p.desvio[i] = 0;
    if (trilhas && d > 14) angulo = rumoPelaTrilha(trilhas, nav, x, z, desejado);
  }
  const avanco = Math.min(d, p.velocidade[i] * fator * dt);
  const nx = x + Math.sin(angulo) * avanco * leste(z);
  const nz = z + Math.cos(angulo) * avanco;
  const livre = nav.passavel(nx, nz) && (avanco < 6 || nav.passavel((x + nx) / 2, (z + nz) / 2));
  if (livre || !nav.passavel(x, z)) {
    p.x[i] = nx;
    p.z[i] = nz;
  }
  // Rumo visual gira suavemente.
  let diff = angulo - p.rumo[i];
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const giro = GIRO_MAX * dt;
  p.rumo[i] += diff > giro ? giro : diff < -giro ? -giro : diff;

  // Detecção de "travado": a distância ao alvo não diminui.
  if (d > p.distAnterior[i] - avanco * 0.25) p.travado[i] += dt;
  else if (p.travado[i] > 0) p.travado[i] = Math.max(0, p.travado[i] - dt * 0.5);
  p.distAnterior[i] = d;
  return p.travado[i] > 8 ? ResultadoPasso.Travado : ResultadoPasso.Andando;
}

/**
 * Anda um passo seguindo um campo de fluxo (caminho garantido até o destino mais próximo).
 * Olha dois vértices à frente para suavizar o zigue-zague da grade.
 */
export function passoFluxo(
  p: Pessoas,
  nav: Chao,
  campo: Campo,
  i: number,
  dt: number,
  raioChegada: number,
): ResultadoPasso {
  const x = p.x[i];
  const z = p.z[i];
  const d = campo.distanciaEm(x, z);
  if (d <= raioChegada) return ResultadoPasso.Chegou;
  const prox = campo.proximoPonto(x, z);
  if (!prox) return ResultadoPasso.Travado;
  const prox2 = campo.proximoPonto(prox[0], prox[1]) ?? prox;
  let tx = (prox[0] + prox2[0]) / 2;
  let tz = (prox[1] + prox2[1]) / 2;
  let fator = nav.fatorVelocidade(x, z);
  if (fator === 0) fator = 0.5;
  const v = p.velocidade[i] * fator * dt;
  // Suavizar o caminho pode cortar um canto de água: aí vai direto ao próximo vértice.
  // Em metros de verdade; no mapa, o lado leste-oeste volta multiplicado por `lx`.
  const lx = leste(z);
  let dx = difX(x, z, tx, tz);
  let dz = tz - z;
  let dd = Math.sqrt(dx * dx + dz * dz);
  if (dd > 0.01) {
    const a = Math.min(dd, v);
    if (!nav.passavel(x + (dx / dd) * a * lx, z + (dz / dd) * a)) {
      tx = prox[0];
      tz = prox[1];
      dx = difX(x, z, tx, tz);
      dz = tz - z;
      dd = Math.sqrt(dx * dx + dz * dz);
    }
  }
  if (dd < 0.01) return ResultadoPasso.Chegou;
  const avanco = Math.min(dd, v);
  p.x[i] = x + (dx / dd) * avanco * lx;
  p.z[i] = z + (dz / dd) * avanco;
  p.alvoX[i] = tx;
  p.alvoZ[i] = tz;
  const angulo = Math.atan2(dx, dz);
  let diff = angulo - p.rumo[i];
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const giro = GIRO_MAX * dt;
  p.rumo[i] += diff > giro ? giro : diff < -giro ? -giro : diff;
  return ResultadoPasso.Andando;
}
