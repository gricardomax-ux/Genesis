import type { Rng } from '../../shared/rng';

/**
 * Traços de personalidade (0 a 1). Fixos ao nascer, mas podem mudar devagar
 * com experiências e com a influência de Deus. Há traços bons E ruins.
 */
export const enum T {
  // Big Five
  Abertura,
  Conscienciosidade,
  Extroversao,
  Amabilidade,
  Neuroticismo,
  // Traços "sombrios"
  Egoismo,
  Agressividade,
  Inveja,
  Crueldade,
  Manipulacao,
  Narcisismo,
  Ganancia,
  Desonestidade,
  Rancor,
  Preguica,
  // Outros
  Coragem,
  Curiosidade,
  Fe,
  Ambicao,
  Empatia,
  Lealdade,
  Conformismo,
  Teimosia,
  Sugestionabilidade,
  Inteligencia,
  Criatividade,
  Paciencia,
  Desconfianca,
  Tradicao,
  Impulsividade,
  Libido,
  Protecao,
}

export const N_TRACOS = 32;

/** Nome de cada traço para a interface, na ordem do enum, e o grupo a que pertence. */
export const TRACOS: { nome: string; grupo: 'Big Five' | 'Sombrios' | 'Outros' }[] = [
  { nome: 'Abertura a novidades', grupo: 'Big Five' },
  { nome: 'Conscienciosidade', grupo: 'Big Five' },
  { nome: 'Extroversão', grupo: 'Big Five' },
  { nome: 'Amabilidade', grupo: 'Big Five' },
  { nome: 'Neuroticismo', grupo: 'Big Five' },
  { nome: 'Egoísmo', grupo: 'Sombrios' },
  { nome: 'Agressividade', grupo: 'Sombrios' },
  { nome: 'Inveja', grupo: 'Sombrios' },
  { nome: 'Crueldade', grupo: 'Sombrios' },
  { nome: 'Manipulação', grupo: 'Sombrios' },
  { nome: 'Narcisismo', grupo: 'Sombrios' },
  { nome: 'Ganância', grupo: 'Sombrios' },
  { nome: 'Desonestidade', grupo: 'Sombrios' },
  { nome: 'Rancor', grupo: 'Sombrios' },
  { nome: 'Preguiça', grupo: 'Sombrios' },
  { nome: 'Coragem', grupo: 'Outros' },
  { nome: 'Curiosidade', grupo: 'Outros' },
  { nome: 'Fé', grupo: 'Outros' },
  { nome: 'Ambição', grupo: 'Outros' },
  { nome: 'Empatia', grupo: 'Outros' },
  { nome: 'Lealdade', grupo: 'Outros' },
  { nome: 'Conformismo', grupo: 'Outros' },
  { nome: 'Teimosia', grupo: 'Outros' },
  { nome: 'Sugestionabilidade', grupo: 'Outros' },
  { nome: 'Inteligência', grupo: 'Outros' },
  { nome: 'Criatividade', grupo: 'Outros' },
  { nome: 'Paciência', grupo: 'Outros' },
  { nome: 'Desconfiança', grupo: 'Outros' },
  { nome: 'Apego à tradição', grupo: 'Outros' },
  { nome: 'Impulsividade', grupo: 'Outros' },
  { nome: 'Libido', grupo: 'Outros' },
  { nome: 'Instinto protetor', grupo: 'Outros' },
];

const SOMBRIOS = [
  T.Egoismo,
  T.Agressividade,
  T.Inveja,
  T.Crueldade,
  T.Manipulacao,
  T.Narcisismo,
  T.Ganancia,
  T.Desonestidade,
  T.Rancor,
  T.Preguica,
];

const limitar = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Gera traços para uma pessoa da população inicial.
 * `maldade` (0 a 1) desloca os traços sombrios; `diversidade` (0 a 1) controla o quanto as pessoas variam.
 * Um fator latente "escuro" correlaciona os traços ruins entre si e contra empatia e amabilidade.
 */
export function gerarTracos(
  rng: Rng,
  maldade: number,
  diversidade: number,
  saida: Float32Array,
  o: number,
): void {
  const desvio = 0.08 + 0.17 * diversidade;
  const escuro = rng.normal();
  for (let t = 0; t < N_TRACOS; t++) saida[o + t] = 0.5 + rng.normal() * desvio;
  const deslocamento = (maldade - 0.5) * 0.45 - 0.1; // por padrão, um pouco menos maus que a média
  for (const t of SOMBRIOS) saida[o + t] += deslocamento + escuro * 0.1;
  saida[o + T.Empatia] -= escuro * 0.1 + deslocamento * 0.5;
  saida[o + T.Amabilidade] -= escuro * 0.08 + deslocamento * 0.5;
  saida[o + T.Crueldade] -= 0.08; // crueldade alta é rara
  for (let t = 0; t < N_TRACOS; t++) saida[o + t] = limitar(saida[o + t]);
}

/** Filhos herdam a média dos pais, com mutação. */
export function herdarTracos(
  rng: Rng,
  tracos: Float32Array,
  mae: number,
  pai: number,
  filho: number,
  mutacao = 0.09,
): void {
  for (let t = 0; t < N_TRACOS; t++) {
    const base = pai >= 0 ? (tracos[mae + t] + tracos[pai + t]) / 2 : tracos[mae + t];
    tracos[filho + t] = limitar(base + rng.normal() * mutacao);
  }
}

/** Traços que a criação influencia (a criança fica parecida com quem a cria). */
export const TRACOS_DE_CRIACAO = [
  T.Amabilidade,
  T.Empatia,
  T.Agressividade,
  T.Crueldade,
  T.Fe,
  T.Tradicao,
  T.Conformismo,
  T.Desonestidade,
  T.Lealdade,
];
