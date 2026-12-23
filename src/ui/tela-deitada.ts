/**
 * Tela na horizontal. No Android, entra em tela cheia e trava deitada (precisa de um toque do
 * jogador). Onde o aparelho não deixa travar (iPhone), pede para virar o celular.
 */
import { preferencias } from './config';

type OrientacaoTravavel = ScreenOrientation & { lock?: (o: string) => Promise<void> };

const ehToque = () => matchMedia('(pointer: coarse)').matches;
const emPe = () => matchMedia('(orientation: portrait)').matches;

async function travar(): Promise<boolean> {
  try {
    const o = screen.orientation as OrientacaoTravavel | undefined;
    if (!o?.lock) return false;
    await o.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

/** Chamar dentro de um toque. Devolve se conseguiu deitar. */
export async function deitarTela(): Promise<boolean> {
  if (!preferencias.deitar || !ehToque()) return false;
  // Instalado, o jogo já está em tela cheia e trava direto; no navegador, precisa da tela cheia antes.
  // A tela cheia é pedida primeiro porque só vale logo depois do toque.
  if (!document.fullscreenElement && !matchMedia('(display-mode: fullscreen)').matches) {
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    } catch {
      // O navegador não deixou: tenta travar assim mesmo.
    }
  }
  return travar();
}

/** Aviso que aparece se, dentro do mundo, a tela estiver em pé (ex.: saiu da tela cheia). */
export class AvisoDeitar {
  readonly el = document.createElement('button');
  private noMundo = false;
  private dispensado = false;

  constructor() {
    this.el.className = 'aviso-deitar';
    this.el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9a9 9 0 0 1 3-5M21 15a9 9 0 0 1-3 5"/></svg><span></span>`;
    this.el.onclick = async () => {
      if (await deitarTela()) return;
      // Sem trava neste aparelho: explica uma vez e some no próximo toque.
      const texto = this.el.querySelector('span')!;
      if (this.dispensado) this.el.hidden = true;
      this.dispensado = true;
      texto.textContent = 'Vire o celular de lado';
    };
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.atualizar());
    this.atualizar();
  }

  definirNoMundo(v: boolean): void {
    this.noMundo = v;
    this.dispensado = false;
    this.atualizar();
  }

  atualizar(): void {
    this.el.querySelector('span')!.textContent = 'Deitar a tela';
    this.el.hidden = !(this.noMundo && preferencias.deitar && ehToque() && emPe());
  }
}
