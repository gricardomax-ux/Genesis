import type { Simulacao } from '../../simulacao';
import type { Contexto } from '../contexto';

/**
 * Definição de uma ação da IA por utilidade.
 * - pontuar: quanto a pessoa quer fazer isso agora (-Infinity = impossível).
 * - iniciar: escolhe o alvo e começa (false = não deu, a pessoa decide outra coisa).
 * - chegar: chamado ao alcançar o alvo (padrão: começa a fazer por alguns segundos).
 * - fazer: chamado a cada tick enquanto faz a ação; deve chamar terminar() quando acabar.
 */
export interface DefAcao {
  nome: [indo: string, fazendo: string];
  /** O nome do que ela faz agora, quando depende de onde está. */
  chamar?(s: Simulacao, i: number, indo: boolean): string | undefined;
  /** Idade mínima para fazer a ação. */
  idadeMin: number;
  /** Se a ação se espalha por imitação (quem vê muitos fazendo tende a fazer também). */
  imitavel?: boolean;
  pontuar(s: Simulacao, i: number, c: Contexto): number;
  iniciar(s: Simulacao, i: number, c: Contexto): boolean;
  chegar?(s: Simulacao, i: number): void;
  fazer(s: Simulacao, i: number, dt: number): void;
  /** Pensamento em primeira pessoa; `alvo` é o nome de quem está envolvido, se houver. */
  pensar(s: Simulacao, i: number, indo: boolean, alvo: string): string;
}

/** Falta de uma necessidade (0 = satisfeita, 1 = crítica). */
export const falta = (v: number) => 1 - v / 100;

export const IMPOSSIVEL = -Infinity;

/** Escolhe uma frase de forma estável (pelo uid), para o pensamento não ficar trocando a cada atualização. */
export function frase(s: Simulacao, i: number, lista: string[]): string {
  return lista[(s.pessoas.uid[i] + s.pessoas.acao[i]) % lista.length];
}
