// Vite settings for Prairie Proof Works.
//
// - `base: './'` makes every link relative, so the game works at any
//   address (proofworks.longlight.games, or the old github.io one).
// - The four-number game version comes from the VERSION file and is
//   baked into the build as __APP_VERSION__ (shown on the Shop screen).
// - The `offline` plugin below writes dist/sw.js, the service worker that
//   lets the game play with no signal (see src/pwa/).
// - The `pagePolicyPlugin` below writes the page's safety policy into the
//   built index.html (see src/pwa/page-policy.ts).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { withPolicy } from './src/pwa/page-policy';

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim();

/**
 * Fills in src/pwa/sw-template.js with this version and every file the
 * build made (plus the files copied from public/), and adds it to the
 * build as sw.js. Builds only; `npm run dev` has no service worker.
 */
function offline(): Plugin {
  return {
    name: 'ppw-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      // The built scripts, styles and fonts, the page itself, and what's
      // copied as-is from public/ (icons, the manifest).
      const built = Object.keys(bundle).filter((f) => f !== 'index.html');
      const publicDir = fileURLToPath(new URL('./public', import.meta.url));
      const copied = readdirSync(publicDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(publicDir, join(entry.parentPath, entry.name)).split('\\').join('/'));
      const files = [...new Set(['./', './index.html', ...[...built, ...copied].map((f) => `./${f}`)])].sort();
      const template = readFileSync(new URL('./src/pwa/sw-template.js', import.meta.url), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__PPW_VERSION__', version).replace('__PPW_FILES__', JSON.stringify(files, null, 2)),
      });
    },
  };
}

/** Adds the page's safety policy to the built index.html. Builds only. */
function pagePolicyPlugin(): Plugin {
  return {
    name: 'ppw-page-policy',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => withPolicy(html) },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline(), pagePolicyPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  build: {
    target: 'es2022',
    // Keep source maps out of the live site; it stays small.
    sourcemap: false,
    // three.js (the 3D) is one big download of its own, loaded only when a
    // 3D view is shown, so its size doesn't slow the first load.
    chunkSizeWarningLimit: 760,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
