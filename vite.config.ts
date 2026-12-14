import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// BASE_PATH vaut "/robliv/" pour GitHub Pages, "/" en local et pour Capacitor.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [svelte()],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
