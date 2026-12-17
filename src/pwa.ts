import { registerSW } from 'virtual:pwa-register';

/**
 * Registra o service worker. Quando houver versão nova publicada, chama `aoTerNovaVersao`
 * com uma função que ativa a atualização e recarrega a página.
 * Também verifica atualizações a cada 30 minutos e quando o app volta ao primeiro plano.
 */
export function iniciarPwa(aoTerNovaVersao: (atualizar: () => void) => void): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const atualizarSW = registerSW({
    onNeedRefresh() {
      aoTerNovaVersao(() => void atualizarSW(true));
    },
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const verificar = () => void registro.update().catch(() => undefined);
      setInterval(verificar, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') verificar();
      });
    },
  });
}
