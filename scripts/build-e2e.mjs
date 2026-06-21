/**
 * Build the app for E2E testing (production-mode, no dev server URL).
 * Mirrors the output structure that electron-forge package produces:
 *   .vite/build/index.js          — main process
 *   .vite/build/preload.js        — preload
 *   .vite/renderer/main_window/   — renderer (HTML + assets)
 */
import { build } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');

// 1. Renderer → .vite/renderer/main_window/
//    base:'./' makes asset paths relative so they work with file:// in Electron.
await build({
  configFile: path.join(root, 'vite.renderer.config.ts'),
  base: './',
  build: {
    outDir: path.join(root, '.vite/renderer/main_window'),
    emptyOutDir: true,
  },
});

// 2. Main process → .vite/build/
//    SSR mode targets Node, avoiding Vite's browser preload-error helper.
//    MAIN_WINDOW_VITE_DEV_SERVER_URL is left undefined → app loads from files.
await build({
  configFile: path.join(root, 'vite.main.config.ts'),
  build: {
    outDir: path.join(root, '.vite/build'),
    emptyOutDir: false,
    ssr: path.join(root, 'src/main/index.ts'),
    rollupOptions: {
      external: ['electron', 'better-sqlite3', 'node-pty', 'path', 'fs', 'os', 'child_process', 'crypto'],
      output: { format: 'cjs', entryFileNames: 'index.js', chunkFileNames: '[name]-[hash].js' },
    },
  },
  define: {
    MAIN_WINDOW_VITE_DEV_SERVER_URL: 'undefined',
    MAIN_WINDOW_VITE_NAME: JSON.stringify('main_window'),
  },
});

// 3. Preload → .vite/build/preload.js
await build({
  configFile: path.join(root, 'vite.preload.config.ts'),
  build: {
    outDir: path.join(root, '.vite/build'),
    emptyOutDir: false,
    rollupOptions: {
      input: path.join(root, 'src/main/preload.ts'),
      external: ['electron'],
      output: { format: 'cjs', entryFileNames: 'preload.js' },
    },
  },
});

console.log('E2E build complete → .vite/build/ + .vite/renderer/main_window/');
