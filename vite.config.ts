import { svelte } from '@sveltejs/vite-plugin-svelte'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// Servi à la racine de robliv.robinmonteil.fr ; BASE_PATH permet un autre sous-chemin si besoin.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Robliv',
        short_name: 'Robliv',
        description: 'Vos livres, simplement.',
        lang: 'fr',
        theme_color: '#f9f9ff',
        background_color: '#f9f9ff',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Le moteur de scan ZXing (.wasm, ~1 Mo) est précaché pour scanner hors ligne.
        globPatterns: ['**/*.{js,css,html,svg,png,wasm}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Couvertures : gardées en cache sur l'appareil, consultables hors ligne.
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.hostname === 'books.google.com' ||
              url.hostname === 'books.googleusercontent.com' ||
              url.hostname === 'covers.openlibrary.org' ||
              url.hostname === 'archive.org' ||
              url.hostname.endsWith('.archive.org') ||
              (url.hostname === 'catalogue.bnf.fr' && url.pathname === '/couverture') ||
              url.hostname === 'products-images.di-static.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'covers',
              expiration: { maxEntries: 10000, maxAgeSeconds: 365 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'auth-worker/**/*.test.ts'],
  },
})
