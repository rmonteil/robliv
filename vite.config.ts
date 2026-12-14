import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// Servi à la racine de robliv.robinmonteil.fr ; BASE_PATH permet un autre sous-chemin si besoin.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [svelte()],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
