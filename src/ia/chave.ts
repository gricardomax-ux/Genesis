/**
 * A chave da API que o jogador cola nas configurações. Fica só neste aparelho, numa entrada
 * própria do localStorage: nunca entra nas preferências, nos mundos salvos nem nos exportados.
 */
const CHAVE = 'genesis:chave-ia';

function ler(): string {
  try {
    return localStorage.getItem(CHAVE) ?? '';
  } catch {
    return '';
  }
}

let atual = ler();
const ouvintes: (() => void)[] = [];

export const chaveIA = () => atual;
export const temChaveIA = () => atual !== '';

/** Tira espaços e quebras de linha que vêm junto ao colar. */
export const limparChave = (t: string) => t.replace(/\s+/g, '');

/** Guarda a chave (texto vazio apaga). */
export function definirChaveIA(chave: string): void {
  atual = limparChave(chave);
  try {
    if (atual) localStorage.setItem(CHAVE, atual);
    else localStorage.removeItem(CHAVE);
  } catch {
    // Modo privado: vale só nesta sessão.
  }
  for (const f of ouvintes) f();
}

/** Avisa agora e a cada mudança. */
export function aoMudarChaveIA(f: () => void): void {
  ouvintes.push(f);
  f();
}
