import path from 'node:path';
import fs from 'node:fs';
import type { ForgeConfig } from '@electron-forge/shared-types';
import { AutoUnpackNativesPlugin } from '@electron-forge/plugin-auto-unpack-natives';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

// The Forge Vite plugin ignores everything outside `.vite/` when copying the
// app, so the externalized native addons (and their runtime deps) never make it
// into the package. Copy just those modules into the packaged `node_modules`
// ourselves; AutoUnpackNativesPlugin then unpacks their `.node` binaries out of
// the asar so they load at runtime.
//
//   better-sqlite3 -> loads its binary via `bindings` -> `file-uri-to-path`
//   node-pty       -> loads its `.node` files directly by path (no extra deps)
const NATIVE_RUNTIME_MODULES = ['better-sqlite3', 'node-pty', 'bindings', 'file-uri-to-path'];

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    name: 'Easy Agents',
    executableName: 'easy-agents',
  },
  rebuildConfig: {
    onlyModules: ['better-sqlite3', 'node-pty'],
  },
  hooks: {
    packageAfterCopy: async (_config, buildPath) => {
      const projectRoot = __dirname;
      for (const mod of NATIVE_RUNTIME_MODULES) {
        const src = path.join(projectRoot, 'node_modules', mod);
        const dest = path.join(buildPath, 'node_modules', mod);
        if (!fs.existsSync(src)) {
          throw new Error(
            `packageAfterCopy: native runtime module "${mod}" not found at ${src}. ` +
              `Run "npm install" before packaging.`,
          );
        }
        fs.cpSync(src, dest, { recursive: true });
      }
    },
  },
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {
        name: 'easy_agents',
      },
    },
    {
      name: '@electron-forge/maker-zip',
      config: {},
      platforms: ['darwin', 'linux'],
    },
    {
      name: '@electron-forge/maker-dmg',
      config: {
        format: 'ULFO',
      },
    },
  ],
  plugins: [
    // Unpacks native .node addons (better-sqlite3, node-pty) out of the asar so
    // the packaged app can load them at runtime — without this they stay packed
    // inside app.asar and fail to load.
    new AutoUnpackNativesPlugin({}),
    new VitePlugin({
      build: [
        {
          entry: 'src/main/index.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/main/preload.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
