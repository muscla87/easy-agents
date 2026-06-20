import { defineConfig } from 'vitest/config';
import path from 'path';

/**
 * Integration test config. These tests exercise real native modules
 * (better-sqlite3, node-pty) and the real filesystem/git, so they require the
 * native addons to be built for the runtime executing Vitest (the system Node ABI).
 *
 * Run with: `npm run test:integration` — which first rebuilds the native modules
 * for the Node ABI via scripts/rebuild-native.mjs. Afterwards, switch the addons
 * back to the Electron ABI with `npm run rebuild:electron` before launching the
 * app or the Playwright E2E suite.
 */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/integration/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'tests/unit/**', 'node_modules/**'],
    // Native addons hold process-global state; keep integration suites isolated.
    pool: 'forks',
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
});
