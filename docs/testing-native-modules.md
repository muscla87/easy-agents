# Testing with native modules (the ABI split)

This project depends on two native Node addons:

- **better-sqlite3** — local SQLite storage
- **node-pty** — PTY process management for the embedded terminal

Native addons are compiled against a specific Node ABI
(`NODE_MODULE_VERSION`). The two runtimes we use have **different** ABIs:

| Runtime | Used by | ABI (Electron 30 / Node 24) |
| --- | --- | --- |
| **Electron** | the packaged app, `npm start`, Playwright E2E | 123 |
| **System Node** | Vitest unit + integration tests | 137 |

A binary built for one runtime fails to load in the other:

```
Error: The module '…/better_sqlite3.node' was compiled against a different
Node.js version using NODE_MODULE_VERSION 123. This version of Node.js
requires NODE_MODULE_VERSION 137.
```

## How the test suites are split

| Command | Runtime | Native addons | Notes |
| --- | --- | --- | --- |
| `npm test` | system Node | **mocked** | Unit tests only (`tests/unit`). ABI-independent — always runnable. |
| `npm run test:integration` | system Node | **real, Node ABI** | Integration tests (`tests/integration`). Rebuilds addons for Node first. |
| `npm run test:e2e` | Electron | **real, Electron ABI** | Playwright drives the packaged app. Needs the Electron ABI build. |

Unit tests mock `better-sqlite3`/`node-pty`, so `npm test` never depends on a
particular ABI and is the default gate. Integration and E2E tests load the real
addons and therefore need the matching ABI on disk.

## Switching the on-disk ABI

Use the helper script (wired to npm scripts):

```bash
npm run rebuild:node       # build better-sqlite3 + node-pty for the system Node ABI
npm run rebuild:electron   # build them back for the Electron ABI
```

`npm run test:integration` runs `rebuild:node` automatically. **After running the
integration suite, switch back** before launching the app or E2E:

```bash
npm run test:integration
npm run rebuild:electron   # restore the Electron ABI so the app / E2E work again
```

## Toolchain requirement (Windows)

Rebuilding from source uses `node-gyp`, which on Windows requires the Visual
Studio Build Tools with:

- the **"Desktop development with C++"** workload, and
- the **"C++ Clang tools for Windows (ClangCL)"** component.

Without ClangCL the build fails with `MSB8020` (cannot find the v143/ClangCL
toolset). Install it via the Visual Studio Installer, then re-run the rebuild.

> If a from-source rebuild is interrupted on Windows and leaves
> `better-sqlite3` without a usable binary, restore the Electron prebuilt with:
> `npm run rebuild:electron`.

## CI

`.github/workflows/ci.yml` keeps the two ABIs in separate jobs:

- the **integration** job runs `npm run rebuild:node` (or `test:integration`)
  on a Linux runner that has the build toolchain preinstalled;
- the **e2e** job packages the app with Electron Forge (which rebuilds the
  addons for the Electron ABI) before running Playwright.
