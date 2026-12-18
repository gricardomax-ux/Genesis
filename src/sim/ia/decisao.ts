import { Acao, Fase } from '../pessoas/pessoas';
import { Bioma } from '../../shared/tipos';
import type { Simulacao } from '../simulacao';

/**
 * IA por utilidade (versão do marco 2: só necessidades básicas).
 * Cada ação recebe uma pontuação; a escolha é um sorteio "softmax":
 * a melhor costuma ganhar, mas nem sempre. No marco 3 entram personalidade,
 * crenças, memória e relações na pontuação.
 */
const TEMPERATURA = 0.12;
/** Só vale a pena andar até frutas relativamente perto; senão coleta raízes ali mesmo. */
const RAIO_BUSCA_FRUTA = 130;
/** Marca em alvoRecurso: a pessoa segue um campo de fluxo em vez de um ponto. */
export const ALVO_CAMPO = -2;

export function pontuar(s: Simulacao, i: number): number[] {
  const p = s.pessoas;
  const sede = 1 - p.agua[i] / 100;
  const fome = 1 - p.comida[i] / 100;
  const cansaco = 1 - p.energia[i] / 100;
  const noite = s.ehNoite;
  const u: number[] = [];
  u[Acao.Beber] = sede * sede * 2.2 + (p.agua[i] < 30 ? 1.5 : 0) - (p.agua[i] > 85 ? 1 : 0);
  u[Acao.Comer] = fome * fome * 2 + (p.comida[i] < 25 ? 1.2 : 0) - (p.comida[i] > 85 ? 1 : 0);
  u[Acao.Forragear] = -10; // só entra como alternativa ao Comer
  u[Acao.Dormir] = noite
    ? 0.45 + cansaco * 1.6
    : cansaco * cansaco * cansaco * 1.6 + (p.energia[i] < 12 ? 2 : 0);
  u[Acao.Vagar] = noite ? 0.02 : 0.28;
  u[Acao.Descansar] = noite ? 0.1 : 0.16;
  return u;
}

/** Escolhe e inicia uma nova ação para a pessoa i. */
export function decidir(s: Simulacao, i: number): void {
  const u = pontuar(s, i);
  const pesos = u.map((v) => Math.exp(v / TEMPERATURA));
  const total = pesos.reduce((a, b) => a + b, 0);
  let r = s.rng.real() * total;
  let escolha: Acao = Acao.Descansar;
  for (let a = 0; a < pesos.length; a++) {
    r -= pesos[a];
    if (r <= 0) {
      escolha = a as Acao;
      break;
    }
  }
  iniciarAcao(s, i, escolha);
}

/** Configura o alvo e a fase de uma ação. */
export function iniciarAcao(s: Simulacao, i: number, acao: Acao): void {
  const p = s.pessoas;
  const rng = s.rng;
  p.fase[i] = Fase.Indo;
  p.alvoRecurso[i] = -1;
  p.travado[i] = 0;
  p.distAnterior[i] = Infinity;
  const x = p.x[i];
  const z = p.z[i];

  switch (acao) {
    case Acao.Comer: {
      const fx = p.falhaX[i];
      const fz = p.falhaZ[i];
      const f = s.recursos.grade.maisProximo(
        x,
        z,
        RAIO_BUSCA_FRUTA,
        (k) =>
          s.recursos.frutos[k] >= 1 && (s.recursos.x[k] - fx) ** 2 + (s.recursos.z[k] - fz) ** 2 > 30 * 30,
      );
      if (f < 0) return iniciarAcao(s, i, Acao.Forragear);
      p.acao[i] = Acao.Comer;
      p.alvoRecurso[i] = f;
      // Para um pouco ao lado da árvore, não dentro dela.
      const a = rng.entre(0, Math.PI * 2);
      p.alvoX[i] = s.recursos.x[f] + Math.sin(a) * 1.8;
      p.alvoZ[i] = s.recursos.z[f] + Math.cos(a) * 1.8;
      return;
    }
    case Acao.Forragear: {
      p.acao[i] = Acao.Forragear;
      // Procura um ponto de campo ou floresta por perto.
      for (let t = 0; t < 12; t++) {
        const a = rng.entre(0, Math.PI * 2);
        const d = rng.entre(8, 45);
        const tx = x + Math.sin(a) * d;
        const tz = z + Math.cos(a) * d;
        const b = s.nav.bioma(tx, tz);
        if ((b === Bioma.Campo || b === Bioma.Floresta) && s.nav.passavel(tx, tz)) {
          p.alvoX[i] = tx;
          p.alvoZ[i] = tz;
          return;
        }
      }
      p.alvoX[i] = x;
      p.alvoZ[i] = z;
      return;
    }
    case Acao.Beber: {
      // A água é alcançada pelo campo de fluxo (caminho garantido até a margem mais próxima).
      if (s.campoAgua.distanciaEm(x, z) === Infinity) return iniciarAcao(s, i, Acao.Vagar);
      p.acao[i] = Acao.Beber;
      p.alvoRecurso[i] = ALVO_CAMPO;
      return;
    }
    case Acao.Dormir: {
      p.acao[i] = Acao.Dormir;
      const b = s.bandos[p.bando[i]];
      // Volta ao acampamento pelo campo de fluxo do bando; se não dá para chegar, dorme onde está.
      const d = b.campo ? b.campo.distanciaEm(x, z) : Infinity;
      if (d < 700) {
        p.alvoRecurso[i] = ALVO_CAMPO;
        p.timer[i] = rng.entre(2, 9); // raio de chegada: cada um deita num canto
      } else {
        p.alvoX[i] = x;
        p.alvoZ[i] = z;
      }
      return;
    }
    case Acao.Vagar: {
      p.acao[i] = Acao.Vagar;
      // Explora em volta, mas puxado de leve para o acampamento do bando.
      const b = s.bandos[p.bando[i]];
      for (let t = 0; t < 10; t++) {
        const a = rng.entre(0, Math.PI * 2);
        const d = rng.entre(20, 110);
        let tx = x + Math.sin(a) * d;
        let tz = z + Math.cos(a) * d;
        tx += (b.x - tx) * 0.25;
        tz += (b.z - tz) * 0.25;
        if (s.nav.passavel(tx, tz)) {
          p.alvoX[i] = tx;
          p.alvoZ[i] = tz;
          return;
        }
      }
      p.alvoX[i] = x;
      p.alvoZ[i] = z;
      return;
    }
    default: {
      p.acao[i] = Acao.Descansar;
      p.fase[i] = Fase.Fazendo;
      p.timer[i] = rng.entre(8, 30);
      return;
    }
  }
}
