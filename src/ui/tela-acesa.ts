let trava: WakeLockSentinel | null = null;
let querer = false;

/** Pular anos pode levar minutos: enquanto isso o celular não apaga a tela (apagada, o jogo pausa). */
export function manterTelaAcesa(sim: boolean): void {
  if (sim === querer) return;
  querer = sim;
  if (sim) void pedir();
  else {
    void trava?.release();
    trava = null;
  }
}

async function pedir(): Promise<void> {
  try {
    const t = await navigator.wakeLock?.request('screen');
    if (!t) return;
    if (querer) trava = t;
    else void t.release();
  } catch {
    // Bateria fraca ou navegador antigo: a tela segue o tempo normal do aparelho.
  }
}

// O navegador solta a trava quando o jogo sai da tela.
document.addEventListener('visibilitychange', () => {
  if (querer && document.visibilityState === 'visible') void pedir();
});
