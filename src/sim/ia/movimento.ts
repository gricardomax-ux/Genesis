import type { Navegacao } from '../mundo/navegacao';
import type { CampoFluxo } from '../mundo/campo-fluxo';
import type { Pessoas } from '../pessoas/pessoas';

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

/**
 * Anda um passo em direção ao alvo com desvio simples de obstáculos:
 * se o caminho direto está bloqueado (mar, penhasco), testa ângulos para os lados,
 * preferindo o lado que já vinha usando para não ficar indo e voltando.
 */
export function passo(p: Pessoas, nav: Navegacao, i: number, dt: number, raioChegada = 1.5): ResultadoPasso {
  const dx = p.alvoX[i] - p.x[i];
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
  if (!nav.passavel(x + Math.sin(desejado) * SONDA, z + Math.cos(desejado) * SONDA)) {
    let achou = false;
    const lado = p.desvio[i] || 1;
    for (const a of DESVIOS) {
      for (const s of [lado, -lado]) {
        const t = desejado + a * s;
        if (nav.passavel(x + Math.sin(t) * SONDA, z + Math.cos(t) * SONDA)) {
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
  }
  const avanco = Math.min(d, p.velocidade[i] * fator * dt);
  const nx = x + Math.sin(angulo) * avanco;
  const nz = z + Math.cos(angulo) * avanco;
  if (nav.passavel(nx, nz) || !nav.passavel(x, z)) {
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
  nav: Navegacao,
  campo: CampoFluxo,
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
  const tx = (prox[0] + prox2[0]) / 2;
  const tz = (prox[1] + prox2[1]) / 2;
  const dx = tx - x;
  const dz = tz - z;
  const dd = Math.sqrt(dx * dx + dz * dz);
  if (dd < 0.01) return ResultadoPasso.Chegou;
  let fator = nav.fatorVelocidade(x, z);
  if (fator === 0) fator = 0.5;
  const avanco = Math.min(dd, p.velocidade[i] * fator * dt);
  p.x[i] = x + (dx / dd) * avanco;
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
