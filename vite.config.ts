// Vite settings for Prairie Proof Works.
//
// - `base: './'` makes every link relative, so the game works at any
//   address (GitHub Pages now, its own longlight.games address later).
// - The four-number game version comes from the VERSION file and is
//   baked into the build as __APP_VERSION__ (shown on the Shop screen).
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim();

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  build: {
    target: 'es2022',
    // Keep source maps out of the live site; it stays small.
    sourcemap: false,
    // three.js (the 3D) is one big download of its own, loaded only when a
    // 3D view is shown, so its size doesn't slow the first load.
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
