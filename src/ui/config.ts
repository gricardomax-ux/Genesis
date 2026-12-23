/** Preferências do jogador (valem para todos os mundos, guardadas no aparelho). */
export type Qualidade = 'baixa' | 'media' | 'alta';

export interface Preferencias {
  qualidade: Qualidade;
  fps: boolean;
  /** Deitar a tela ao entrar num mundo. */
  deitar: boolean;
  vibrar: boolean;
}

const CHAVE = 'genesis:preferencias';
const PADRAO: Preferencias = { qualidade: 'media', fps: false, deitar: true, vibrar: true };

function ler(): Preferencias {
  try {
    const fps = localStorage.getItem('genesis:fps') === '1'; // chave das versões antigas
    return { ...PADRAO, fps, ...(JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias>) };
  } catch {
    return { ...PADRAO };
  }
}

export const preferencias: Preferencias = ler();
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

/** Lista de configurações, usada no menu inicial e no menu do jogo. */
export function montarConfiguracoes(alvo: HTMLElement): void {
  alvo.innerHTML = `
    <div class="linha"><label>Qualidade</label><div class="grupo-botoes" role="group" aria-label="Qualidade">${QUALIDADES.map(
      ([q, n]) => `<button data-q="${q}">${n}</button>`,
    ).join('')}</div></div>
    <label class="opcao"><input type="checkbox" data-p="deitar" /> Deitar a tela ao entrar no mundo</label>
    <label class="opcao"><input type="checkbox" data-p="vibrar" /> Vibrar ao usar poderes</label>
    <label class="opcao"><input type="checkbox" data-p="fps" /> Mostrar fps</label>`;
  const botoes = alvo.querySelectorAll<HTMLButtonElement>('[data-q]');
  const caixas = alvo.querySelectorAll<HTMLInputElement>('[data-p]');
  botoes.forEach((b) => (b.onclick = () => mudarPreferencias({ qualidade: b.dataset.q as Qualidade })));
  caixas.forEach(
    (c) =>
      (c.onchange = () => mudarPreferencias({ [c.dataset.p as 'fps' | 'deitar' | 'vibrar']: c.checked })),
  );
  aoMudarPreferencias((p) => {
    botoes.forEach((b) => {
      b.classList.toggle('ativo', b.dataset.q === p.qualidade);
      b.setAttribute('aria-pressed', String(b.dataset.q === p.qualidade));
    });
    caixas.forEach((c) => (c.checked = p[c.dataset.p as 'fps' | 'deitar' | 'vibrar']));
  });
}
