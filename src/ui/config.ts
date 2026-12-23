/** Preferências do jogador (valem para todos os mundos, guardadas no aparelho). */
export type Qualidade = 'baixa' | 'media' | 'alta';

export interface Preferencias {
  qualidade: Qualidade;
  fps: boolean;
  /** Deitar a tela ao entrar num mundo. */
  deitar: boolean;
  vibrar: boolean;
  /** Volume dos sons: 0, 0.4 ou 1. */
  volume: number;
}

const CHAVE = 'genesis:preferencias';
const PADRAO: Preferencias = { qualidade: 'media', fps: false, deitar: true, vibrar: true, volume: 1 };

function ler(): Preferencias {
  try {
    const fps = localStorage.getItem('genesis:fps') === '1'; // chave das versões antigas
    return { ...PADRAO, fps, ...(JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias>) };
  } catch {
    return { ...PADRAO };
  }
}

export const preferencias: Preferencias = ler();
try {
  // Uma versão anterior guardava uma chave da IA no aparelho. Agora ela fica só no servidor.
  localStorage.removeItem('genesis:chave-ia');
} catch {
  // Sem armazenamento, não há o que apagar.
}
const ouvintes: ((p: Preferencias) => void)[] = [];

/** Avisa agora e a cada mudança. */
export function aoMudarPreferencias(f: (p: Preferencias) => void): void {
  ouvintes.push(f);
  f(preferencias);
}

export function mudarPreferencias(p: Partial<Preferencias>): void {
  Object.assign(preferencias, p);
  try {
    localStorage.setItem(CHAVE, JSON.stringify(preferencias));
  } catch {
    // Modo privado: vale só nesta sessão.
  }
  for (const f of ouvintes) f(preferencias);
}

export function vibrar(padrao: number | number[]): void {
  if (preferencias.vibrar) navigator.vibrate?.(padrao);
}

const QUALIDADES: [Qualidade, string][] = [
  ['baixa', 'Baixa'],
  ['media', 'Média'],
  ['alta', 'Alta'],
];

const VOLUMES: [number, string][] = [
  [0, 'Mudo'],
  [0.4, 'Baixo'],
  [1, 'Normal'],
];

/** Lista de configurações, usada no menu inicial e no menu do jogo. */
export function montarConfiguracoes(alvo: HTMLElement): void {
  alvo.innerHTML = `
    <div class="linha"><label>Qualidade</label><div class="grupo-botoes" role="group" aria-label="Qualidade">${QUALIDADES.map(
      ([q, n]) => `<button data-q="${q}">${n}</button>`,
    ).join('')}</div></div>
    <div class="linha"><label>Som</label><div class="grupo-botoes" role="group" aria-label="Som">${VOLUMES.map(
      ([v, n]) => `<button data-v="${v}">${n}</button>`,
    ).join('')}</div></div>
    <label class="opcao"><input type="checkbox" data-p="deitar" /> Deitar a tela ao entrar no mundo</label>
    <label class="opcao"><input type="checkbox" data-p="vibrar" /> Vibrar ao usar poderes</label>
    <label class="opcao"><input type="checkbox" data-p="fps" /> Mostrar fps</label>`;
  const botoes = alvo.querySelectorAll<HTMLButtonElement>('[data-q]');
  const caixas = alvo.querySelectorAll<HTMLInputElement>('[data-p]');
  botoes.forEach((b) => (b.onclick = () => mudarPreferencias({ qualidade: b.dataset.q as Qualidade })));
  const sons = alvo.querySelectorAll<HTMLButtonElement>('[data-v]');
  sons.forEach((b) => (b.onclick = () => mudarPreferencias({ volume: Number(b.dataset.v) })));
  caixas.forEach(
    (c) =>
      (c.onchange = () => mudarPreferencias({ [c.dataset.p as 'fps' | 'deitar' | 'vibrar']: c.checked })),
  );
  aoMudarPreferencias((p) => {
    botoes.forEach((b) => {
      b.classList.toggle('ativo', b.dataset.q === p.qualidade);
      b.setAttribute('aria-pressed', String(b.dataset.q === p.qualidade));
    });
    sons.forEach((b) => {
      b.classList.toggle('ativo', Number(b.dataset.v) === p.volume);
      b.setAttribute('aria-pressed', String(Number(b.dataset.v) === p.volume));
    });
    caixas.forEach((c) => (c.checked = p[c.dataset.p as 'fps' | 'deitar' | 'vibrar']));
  });
}
