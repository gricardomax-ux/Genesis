/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// O GitHub Pages publica o site em https://<usuario>.github.io/Genesis/,
// então todos os caminhos precisam partir de /Genesis/ (diferencia maiúsculas).
const base = '/Genesis/';

export default defineConfig({
  base,
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  plugins: [
    VitePWA({
      // "prompt": o novo service worker espera o jogador tocar em "atualizar".
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Gênesis',
        short_name: 'Gênesis',
        description: 'Simulador de civilização pré-histórica em que você é Deus.',
        lang: 'pt-BR',
        start_url: base,
        scope: base,
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1d1510',
        theme_color: '#2a1d14',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // O planeta (8 MB) só é baixado por quem abre, e depois funciona sem internet.
        runtimeCaching: [
          {
            urlPattern: /\/terra\/\w+\.(bin|webp)\?v=/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'terra',
              expiration: { maxEntries: 12 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    // O servidor do GitHub é mais lento: as simulações de teste precisam de folga.
    testTimeout: 60000,
  },
});
