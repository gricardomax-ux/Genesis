import { dist, leste } from '../mundo/geo';
import { campoDoGrupo } from '../social/grupos';
import type { Simulacao } from '../simulacao';
import { Fase, Visual } from '../pessoas/pessoas';

/** Como a pessoa chega ao alvo. */
export const enum Modo {
  Ponto = 0,
  CampoAgua = 1,
  CampoGrupo = 2,
  Pessoa = 3,
  Animal = 4,
  /** Caminho até o acampamento de outro grupo (o de alvoRecurso). */
  OutroGrupo = 5,
}

/** Começa a ir até um ponto. */
export function irPara(s: Simulacao, i: number, x: number, z: number, raio = 1.5): void {
  const p = s.pessoas;
  p.modo[i] = Modo.Ponto;
  p.alvoX[i] = x;
  p.alvoZ[i] = z;
  p.raio[i] = raio;
  p.fase[i] = Fase.Indo;
  p.travado[i] = 0;
  p.distAnterior[i] = Infinity;
}

/** Começa a ir até outra pessoa (o alvo é atualizado a cada tick). */
export function irAPessoa(s: Simulacao, i: number, j: number, raio = 1.8): void {
  const p = s.pessoas;
  p.modo[i] = Modo.Pessoa;
  p.alvoPessoa[i] = j;
  p.alvoUid[i] = p.uid[j];
  p.alvoX[i] = p.x[j];
  p.alvoZ[i] = p.z[j];
  p.raio[i] = raio;
  p.fase[i] = Fase.Indo;
  p.travado[i] = 0;
  p.distAnterior[i] = Infinity;
}

export function irAoAnimal(s: Simulacao, i: number, a: number, raio = 3): void {
  const p = s.pessoas;
  p.modo[i] = Modo.Animal;
  p.alvoRecurso[i] = a;
  p.alvoX[i] = s.animais.x[a];
  p.alvoZ[i] = s.animais.z[a];
  p.raio[i] = raio;
  p.fase[i] = Fase.Indo;
  p.travado[i] = 0;
  p.distAnterior[i] = Infinity;
}

/** Segue o campo de fluxo da água (margem mais próxima). */
export function irParaAgua(s: Simulacao, i: number): void {
  const p = s.pessoas;
  p.modo[i] = Modo.CampoAgua;
  p.raio[i] = 0.5;
  p.fase[i] = Fase.Indo;
}

/** Segue o campo de fluxo até o acampamento do grupo. */
export function irParaAcampamento(s: Simulacao, i: number, raio: number, ate = 900): boolean {
  const p = s.pessoas;
  const campo = campoDoGrupo(s, p.bando[i]);
  if (!campo || !(campo.distanciaEm(p.x[i], p.z[i]) <= ate)) return false;
  p.modo[i] = Modo.CampoGrupo;
  p.raio[i] = raio;
  p.fase[i] = Fase.Indo;
  return true;
}

/** Segue o caminho até o acampamento do grupo `g` (que fica em alvoRecurso). */
export function irParaOutroGrupo(s: Simulacao, i: number, g: number, raio: number, ate = 900): boolean {
  const p = s.pessoas;
  const campo = campoDoGrupo(s, g);
  if (!campo || !(campo.distanciaEm(p.x[i], p.z[i]) <= ate)) return false;
  p.modo[i] = Modo.OutroGrupo;
  p.alvoRecurso[i] = g;
  p.raio[i] = raio;
  p.fase[i] = Fase.Indo;
  return true;
}

/** Começa a fazer a ação ali mesmo, por `segundos`. */
export function fazerAqui(s: Simulacao, i: number, segundos: number): void {
  const p = s.pessoas;
  p.fase[i] = Fase.Fazendo;
  p.timer[i] = segundos;
}

export function terminar(s: Simulacao, i: number): void {
  s.pessoas.fase[i] = Fase.Livre;
  s.pessoas.visual[i] = Visual.Parado;
}

/** Índice do alvo-pessoa, se ainda for a mesma pessoa e estiver viva; senão -1. */
export function alvoValido(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const j = p.alvoPessoa[i];
  if (j < 0 || !p.vivo[j] || p.uid[j] !== p.alvoUid[i]) return -1;
  return j;
}

export function distancia(s: Simulacao, i: number, j: number): number {
  const p = s.pessoas;
  return dist(p.x[i], p.z[i], p.x[j], p.z[j]);
}

/** Ponto aleatório transitável a uma distância entre `dMin` e `dMax` de (x, z). */
export function pontoPerto(
  s: Simulacao,
  x: number,
  z: number,
  dMin: number,
  dMax: number,
): [number, number] | null {
  for (let t = 0; t < 10; t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = s.rng.entre(dMin, dMax);
    const px = x + Math.sin(a) * d * leste(z);
    const pz = z + Math.cos(a) * d;
    if (s.nav.passavel(px, pz)) return [px, pz];
  }
  return null;
}

/** Interrompe o que j está fazendo e coloca na ação dada, já "fazendo" (ex.: puxado para uma briga). */
export function envolver(s: Simulacao, j: number, acao: number, alvo: number, segundos: number): void {
  const p = s.pessoas;
  p.acao[j] = acao;
  p.fase[j] = Fase.Fazendo;
  p.timer[j] = segundos;
  p.alvoPessoa[j] = alvo;
  p.alvoUid[j] = alvo >= 0 ? p.uid[alvo] : 0;
  p.proximaDecisao[j] = s.tick + 20;
}
