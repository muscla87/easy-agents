# Implementation Plan: Auto-Generated Workspace Title

**Branch**: `004-auto-workspace-name` | **Date**: 2026-06-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-auto-workspace-name/spec.md`

## Summary

Give each workspace a short, human-readable **title** (≈50 chars / ~6 words)
summarizing the task its Claude session is working on, shown in the sidebar
alongside — never replacing — the random branch name. The title is derived from
the workspace's **Claude Code JSONL session transcript**, produced by a **headless
`claude -p --model haiku`** call that uses the user's existing local Claude Code
install and authentication (no external API key). Generation is **debounced on
session activity**, runs in the main process off the UI/interactive-session path,
persists in SQLite, and only replaces an existing title when the **model judges the
task meaning materially changed** (no churn). Failures are non-fatal: the workspace
falls back to its branch name.

## Technical Context

**Language/Version**: TypeScript 5.4, Node 20 (Electron 30 main process), React 18 (renderer)

**Primary Dependencies**: Electron 30, better-sqlite3 9, node-pty 1.1, Zustand 4,
React 18; local Claude Code CLI (`claude`) invoked headless via `child_process`

**Storage**: SQLite (better-sqlite3) at `app.getPath('userData')/easy-agents.db`;
schema via numbered SQL migrations bundled with `import.meta.glob('./migrations/*.sql', { query: '?raw', eager: true })`

**Testing**: Vitest (unit + integration), Playwright (e2e); native modules rebuilt
via `scripts/rebuild-native.mjs` for the integration config

**Target Platform**: Desktop (Electron) — Windows primary, macOS supported; both the
dev run (`npm start`) and packaged build (`npm run package`)

**Project Type**: Desktop app — `src/main` (Node main process), `src/renderer`
(React), `src/preload`/`src/shared` bridge

**Performance Goals** (resolves the clarify "Deferred" performance budget):
- Headless title generation completes p95 ≤ 10 s on Haiku-class model; a single
  generation is hard-capped at 30 s (timeout → abandon, keep current title).
- Debounce window: re-evaluate **8 s after the workspace's Claude output last
  settled** (no new PTY data), coalescing bursts into one generation.
- At most **one in-flight generation per workspace**; new activity during a run
  re-arms the debounce rather than starting a second process.

**Constraints**:
- MUST NOT block the UI thread or the renderer; generation runs async in main.
- MUST NOT read, write, or interfere with the developer's interactive `claude`
  PTY session — the transcript is read **read-only**; the headless summarizer is a
  **separate** short-lived `claude` process with its own session.
- MUST NOT require or use any external LLM API key (uses local Claude Code auth).
- MUST work in the packaged artifact (asar): `claude` resolved via PATH lookup
  (mirror `resolveExecutable('claude')` from `pty-manager.ts`), not a bundled path.

**Scale/Scope**: Up to ~10 concurrent workspaces; one short-lived headless process
per generation; transcript input trimmed before being sent to the model.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Code Quality | New `title/` module with SRP files; reuse `resolveExecutable`, the PR-poller pattern, and the migration/DAO/preload/store conventions — no speculative abstractions | PASS |
| II. Test-First | Each task writes a failing test first (transcript locator, churn decision, debounce, DAO migration, scheduler) | PASS (enforced in tasks) |
| III. Comprehensive Coverage | Unit (locator, summarizer prompt/parse, churn equality, debounce timing); integration (real migration + DAO round-trip, scheduler with a stubbed `claude` binary on the real spawn path); e2e (sidebar shows title) — happy + ≥1 failure path (claude unavailable) | PASS |
| IV. UX Consistency | Title rendered with existing `workspace-list__item` markup beside the branch; absent → branch only; no new pattern | PASS |
| V. Performance by Design | Budget defined above (p95 ≤ 10 s, 30 s cap, 8 s debounce, 1 in-flight/workspace); generation off the UI path | PASS |
| VI. Working Software | Migration bundled via existing `import.meta.glob` and verified loadable in dev **and** packaged; real boot exercised; headless `claude` spawn verified in both runs; startup/wiring not mocked; failures surface (no empty catch that hides a non-bootable build) | PASS (verified per-story in quickstart) |

**Note on VI vs. FR-009**: A *generation* failure (claude missing / summary fails)
is non-fatal **by design** and is handled with an explicit, logged fallback to the
branch name — this is distinct from swallowing a *startup/wiring* failure, which
remains prohibited. The non-fatal path MUST log, not silently empty-catch.

No violations — Complexity Tracking left empty.

## Project Structure

### Documentation (this feature)

```text
specs/004-auto-workspace-name/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
└── contracts/
    └── title-generation.md   # Phase 1 output (IPC push event + internal module contracts)
```

### Source Code (repository root)

```text
src/
├── shared/
│   ├── settings-keys.ts                          # EDIT: add autoWorkspaceTitles key (US3)
│   └── types/
│       ├── entities.ts                           # EDIT: Workspace.title: string | null
│       └── ipc.ts                               # EDIT: WorkspaceTitleUpdatedEvent
├── main/
│   ├── storage/
│   │   ├── migrations/004-workspace-title.sql   # NEW: ALTER TABLE workspaces ADD COLUMN title
│   │   └── workspace-dao.ts                     # EDIT: map title; add setTitle()
│   ├── title/                                   # NEW module (SRP files)
│   │   ├── transcript-locator.ts                # find the Claude JSONL for a worktree path
│   │   ├── transcript-reader.ts                 # parse JSONL → trimmed task text
│   │   ├── title-summarizer.ts                  # headless `claude -p --model haiku`; churn-aware
│   │   └── title-scheduler.ts                   # debounce on PTY output; persist; emit event
│   └── ipc/
│       ├── index.ts                             # EDIT: registerTitleGeneration(mainWindow)
│       └── title-handlers.ts                    # NEW: wire scheduler to ptyManager.onOutput + mainWindow
├── preload.ts (src/main/preload.ts)             # EDIT: workspace.onTitleUpdated(...)
└── renderer/
    ├── store/
    │   ├── workspace-store.ts                   # EDIT: subscribe + updateWorkspaceTitle
    │   └── settings-store.ts                    # EDIT: add autoWorkspaceTitles field + setter (US3)
    └── components/
        ├── sidebar/WorkspaceList.tsx            # EDIT: render title beside branch name; hide when setting off (US3)
        └── settings/SettingsPage.tsx            # EDIT: add "Workspace titles" toggle section (US3)

tests/
├── unit/title/                                  # transcript-locator, reader, summarizer (churn), debounce, setting guard
├── unit/storage/workspace-dao.test.ts           # title persistence
├── integration/title-generation.test.ts         # real migration + real spawn path (stub `claude`); setting-off guard
└── e2e/workspace-title.spec.ts                  # sidebar shows generated title
```

**Structure Decision**: Existing Electron three-layer layout (`main` / `preload` +
`shared` / `renderer`). The feature adds one cohesive main-process module
(`src/main/title/`) plus the standard migration → DAO → IPC → preload → store → view
chain already used by every other feature (mirrors the PR poller in
`pr-handlers.ts`).

### US3 Settings Architecture

The global `autoWorkspaceTitles` toggle uses the **existing** application settings
infrastructure — no new persistence layer is introduced:

| Layer | File | Change |
|---|---|---|
| Shared key constant | `src/shared/settings-keys.ts` | Add `autoWorkspaceTitles: 'autoWorkspaceTitles'` to `SETTINGS_KEYS` |
| Persistence | `app_settings` table via `src/main/storage/settings-dao.ts` | No code change — generic `get`/`set` already handle any key |
| Main-process read | `src/main/title/title-scheduler.ts` | Call `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)` at debounce-fire time; treat `null` and `'true'` as enabled, `'false'` as disabled |
| IPC | `src/main/ipc/settings-handlers.ts` + `src/main/preload.ts` | No change — existing generic `settings:get` / `settings:set` channels handle the new key automatically |
| Renderer store | `src/renderer/store/settings-store.ts` | Add `autoWorkspaceTitles: boolean` state (default `true`); load in `fetchSettings`; expose `setAutoWorkspaceTitles(value)` action |
| Settings UI | `src/renderer/components/settings/SettingsPage.tsx` | Add a "Workspace titles" `<section>` with a checkbox labelled "Auto-generate workspace titles", bound to `useSettingsStore` |
| Sidebar | `src/renderer/components/sidebar/WorkspaceList.tsx` | Read `autoWorkspaceTitles` from store; suppress `workspace.title` rendering when `false` (title retained in DB, not deleted) |

**Default**: The key is absent from `app_settings` on a fresh install; absence is
treated as `true` (enabled) at every read site, satisfying FR-013 with no migration
or seed data required.

## Complexity Tracking

> No constitution violations — section intentionally empty.
