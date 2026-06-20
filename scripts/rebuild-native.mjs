#!/usr/bin/env node
/**
 * Rebuild the project's native modules for a target JavaScript runtime.
 *
 *   node scripts/rebuild-native.mjs electron   # ABI for the packaged app + Playwright E2E
 *   node scripts/rebuild-native.mjs node       # ABI for the Vitest integration suite
 *
 * Why this exists
 * ---------------
 * `better-sqlite3` and `node-pty` are native addons compiled against a specific
 * Node ABI (NODE_MODULE_VERSION). Electron 30 ships ABI 123 while a modern system
 * Node (e.g. v24) is ABI 137, so a binary built for one runtime fails to load in
 * the other with "NODE_MODULE_VERSION X. This version of Node.js requires Y".
 *
 *   - The packaged app and the Playwright E2E tests run inside Electron  -> need the Electron ABI.
 *   - The Vitest integration tests run under the system Node             -> need the Node ABI.
 *
 * Run this script to switch the on-disk binaries before running each suite, then
 * switch back. CI does the same (see .github/workflows/ci.yml): the integration
 * job rebuilds for Node, the E2E job rebuilds for Electron.
 *
 * Toolchain note (Windows): building from source uses node-gyp, which on Windows
 * requires the "Desktop development with C++" workload AND the "C++ Clang tools
 * for Windows (ClangCL)" component from the Visual Studio Build Tools. Without it
 * the build fails with MSB8020. See docs/testing-native-modules.md.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NATIVE_MODULES = ['better-sqlite3', 'node-pty'];

// Keep in sync with the `electron` devDependency in package.json.
const ELECTRON_VERSION = '30.5.1';

const target = process.argv[2];
if (target !== 'node' && target !== 'electron') {
  console.error('Usage: node scripts/rebuild-native.mjs <node|electron>');
  process.exit(1);
}

function run(command, args) {
  console.log(`> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
}

try {
  if (target === 'electron') {
    // @electron/rebuild compiles the addons against the Electron headers/ABI.
    run('node', [
      path.join('node_modules', '@electron', 'rebuild', 'lib', 'cli.js'),
      '--version',
      ELECTRON_VERSION,
      '--only',
      NATIVE_MODULES.join(','),
      '--force',
    ]);
  } else {
    // Plain npm rebuild compiles the addons against the system Node ABI.
    run('npm', ['rebuild', ...NATIVE_MODULES]);
  }
  console.log(`\nNative modules rebuilt for the ${target} ABI.`);
} catch (err) {
  console.error(`\nFailed to rebuild native modules for the ${target} ABI.`);
  if (process.platform === 'win32') {
    console.error(
      'On Windows this usually means the build toolchain is missing. Install the\n' +
        'Visual Studio Build Tools with the "Desktop development with C++" workload\n' +
        'and the "C++ Clang tools for Windows (ClangCL)" component, then retry.\n' +
        'See docs/testing-native-modules.md for details.',
    );
  }
  process.exit(1);
}
