import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte(), tailwindcss()],
  // Względne ścieżki — aplikacja działa pod subścieżką GitHub Pages
  // (https://<user>.github.io/math-trainer/) bez psucia lokalnego dev.
  base: './',
})
