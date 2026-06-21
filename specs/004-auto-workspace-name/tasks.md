# Tasks: Auto-Generated Workspace Title

**Input**: Design documents from `/specs/004-auto-workspace-name/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/title-generation.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing. Tests are REQUIRED (Constitution II — non-negotiable; each test must be confirmed failing before its implementation begins).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Electron three-layer layout: `src/main/` (Node main process), `src/main/preload.ts` / `src/shared/` (bridge), `src/renderer/` (React). Tests under `tests/unit/`, `tests/integration/`, `tests/e2e/`.

---

## Phase 1: Setup

**Purpose**: Create the `title/` module directory structure within the existing project

- [X] T001 Create `src/main/title/` directory with empty stub files: `transcript-locator.ts`, `transcript-reader.ts`, `title-summarizer.ts`, `title-scheduler.ts`
- [X] T002 Create `tests/unit/title/` directory for unit test files

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared type definitions, SQL schema migration, and DAO changes that BOTH user stories depend on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 [P] Write failing unit tests for `title` field on `Workspace` and `setTitle()` DAO method in `tests/unit/storage/workspace-dao.test.ts`
- [X] T004 [P] Add `title: string | null` to `Workspace` interface in `src/shared/types/entities.ts`
- [X] T005 [P] Add `WorkspaceTitleUpdatedEvent` interface (`workspaceId: string; title: string`) to `src/shared/types/ipc.ts`
- [X] T006 Create SQL migration `src/main/storage/migrations/004-workspace-title.sql` with `ALTER TABLE workspaces ADD COLUMN title TEXT`
- [X] T007 Update `src/main/storage/workspace-dao.ts`: map `title: row.title ?? null` in `rowToWorkspace`; add `setTitle(id: string, title: string): Workspace | null` mirroring `setStatus`; bump `updated_at`

**Checkpoint**: Types, schema, and DAO ready — user story implementation can now begin

---

## Phase 3: User Story 1 — See What Each Workspace Is Working On (Priority: P1) 🎯 MVP

**Goal**: Derive a short title from the workspace's JSONL session transcript via headless `claude -p --model haiku`; display it beside the branch name in the sidebar; persist across restarts; fail gracefully when `claude` is unavailable

**Independent Test**: Create a workspace, start a Claude session with a clear task, let output settle (8 s debounce), and confirm a concise title appears in the sidebar alongside (not replacing) the branch name; restart the app and confirm the title persists without regenerating

### Tests for User Story 1 ⚠️ Write FIRST — confirm each test FAILS before implementing

- [X] T008 [P] [US1] Write failing unit tests for `encodeProjectSlug` (`: \ / .` → `-`) and `locateTranscript` (most-recently-modified top-level `*.jsonl`, subagent dir exclusion, `null` when project dir or transcripts absent) in `tests/unit/title/transcript-locator.test.ts`
- [X] T009 [P] [US1] Write failing unit tests for `readTrimmedTranscript`: JSONL parsing, `user`/`assistant`-only extraction (tool calls and system entries stripped), `~8 KB` char budget truncation, `null` when content is insufficient in `tests/unit/title/transcript-reader.test.ts`
- [X] T010 [P] [US1] Write failing unit tests for `generateTitle`: first-gen path (no `currentTitle`), timeout/non-zero-exit/empty-output → `null`, output trimmed and clamped to 50 chars, churn-echo path (model returns `currentTitle` string unchanged), in `tests/unit/title/title-summarizer.test.ts`
- [X] T011 [P] [US1] Write failing unit tests for debounce (8 s timer, re-arm on activity before fire, single-fire on settle) and in-flight guard (second call during active generation is skipped; activity re-arms debounce instead) in `tests/unit/title/title-scheduler.test.ts`
- [X] T012 [US1] Write failing integration test: real `initDatabase` run (no stub) applies migration `004`, stub `claude` binary on PATH, full locate→read→generate→`workspaceDao.setTitle` pipeline produces a stored title in `tests/integration/title-generation.test.ts`
- [X] T013 [US1] Write failing e2e test: sidebar shows a generated title beside the branch name after session activity in `tests/e2e/workspace-title.spec.ts`

### Implementation for User Story 1

- [X] T014 [P] [US1] Implement `src/main/title/transcript-locator.ts`: `encodeProjectSlug(worktreePath)` replaces `: \ / .` with `-`; `locateTranscript(worktreePath)` resolves `~/.claude/projects/<slug>/`, lists top-level `*.jsonl` (skips subdirectories, excluding `subagents/`), returns path of most-recently-modified file or `null`; all I/O errors caught, logged, never thrown
- [X] T015 [P] [US1] Implement `src/main/title/transcript-reader.ts`: parse JSONL lines, keep `user` and `assistant` `text` content only (drop tool-call, tool-result, system entries), build `{ firstUserText: string; recentText: string }`, truncate total to ~8 KB, return `null` if too little content to summarize
- [X] T016 [US1] Implement `src/main/title/title-summarizer.ts`: resolve `claude` via `resolveExecutable('claude')` (mirrors `pty-manager.ts`); spawn `claude -p "<instruction>" --model haiku` with trimmed transcript on stdin; churn-aware instruction — when `currentTitle` is non-null include `"Current title: '<X>'. If '<X>' still accurately captures the task, reply with exactly '<X>' unchanged; otherwise reply with a new title. Output only the title."` — 30 s hard timeout; non-zero exit/timeout/empty output → `null` (non-fatal, logged); trim output and clamp to 50 chars
- [X] T017 [US1] Implement `src/main/title/title-scheduler.ts`: `Map<workspaceId, { debounceTimer: NodeJS.Timeout | null; inFlight: boolean }>` per-workspace state; on `ptyManager.onOutput` chunk resolve workspace via `getSession(terminalId)` (type `'claude'` only), (re)arm 8 s debounce; on debounce fire: fetch `currentTitle` from `workspaceDao.findById`, run locate→read→generate, if result differs from `currentTitle` call `workspaceDao.setTitle` and emit `workspace:titleUpdated`; if result equals `currentTitle` do nothing; new activity during in-flight re-arms debounce instead of spawning a second process; return disposer that clears all timers
- [X] T018 [US1] Create `src/main/ipc/title-handlers.ts`: export `registerTitleGeneration(mainWindow: BrowserWindow): () => void` — wires `title-scheduler.ts` to `ptyManager.onOutput`; on `workspace:titleUpdated` emit `mainWindow.webContents.send('workspace:titleUpdated', payload)`; calls disposer on `window-all-closed` (mirror `pr-handlers.ts` teardown)
- [X] T019 [US1] Edit `src/main/ipc/index.ts`: call `registerTitleGeneration(mainWindow)` inside `registerAllHandlers` alongside existing handler registrations
- [X] T020 [P] [US1] Edit `src/main/preload.ts`: add `workspace.onTitleUpdated(handler: EventHandler<WorkspaceTitleUpdatedEvent>): () => void` — subscribe via `ipcRenderer.on('workspace:titleUpdated', ...)`, return unsubscribe function (mirror `pr:updated` preload pattern)
- [X] T021 [P] [US1] Edit `src/renderer/store/workspace-store.ts`: add `updateWorkspaceTitle(id: string, title: string)` action that patches the matching workspace in place; subscribe to `window.electron.workspace.onTitleUpdated` and call it; clean up listener on store teardown
- [X] T022 [US1] Edit `src/renderer/components/sidebar/WorkspaceList.tsx`: render `workspace.title` as a secondary line beneath the branch name when non-null (use existing `workspace-list__item` markup — no new pattern); when `title` is `null`, show branch name only (FR-010); branch name is always shown and never replaced (FR-002)
- [X] T023 [US1] **Run-the-app verification (REQUIRED — Constitution VI)**: run `npm start`, confirm clean boot with zero unhandled errors; create a workspace, open a Claude session, give it a clear task; after output settles (~8 s), confirm a concise title appears in the sidebar beside the branch name; restart the app and confirm the title persists without regenerating (FR-003)

**Checkpoint**: US1 MUST be fully functional and verified in the running app before proceeding to US2

---

## Phase 4: User Story 2 — Title Tracks the Work Without Churn (Priority: P2)

**Goal**: Title re-evaluates as the task evolves but stays stable when meaning is unchanged; only updates when the model judges the task has materially shifted (churn guard via model-echo comparison, not string matching)

**Independent Test**: With a title already set, continue the session with only minor follow-up — confirm the title does NOT change; then steer the Claude session to a clearly different task and wait for the debounce — confirm the title updates to reflect the new focus

### Tests for User Story 2 ⚠️ Write FIRST — confirm each test FAILS before implementing

- [X] T024 [P] [US2] Write failing unit test for scheduler churn path: when `generateTitle` returns a title equal to the current stored title (after trim), `workspaceDao.setTitle` is NOT called and `workspace:titleUpdated` is NOT emitted in `tests/unit/title/title-scheduler.test.ts`
- [X] T025 [P] [US2] Write failing integration test: two evaluations of a stable transcript produce only one `setTitle` call (second evaluation is a no-op); a third evaluation with a materially different transcript triggers a second `setTitle` in `tests/integration/title-generation.test.ts`

### Implementation for User Story 2

- [X] T026 [US2] Verify churn guard completeness in `src/main/title/title-scheduler.ts`: confirm `currentTitle` from `workspaceDao.findById` is passed to `generateTitle`; confirm equality check (`generatedTitle?.trim() === currentTitle`) gates the persist+emit path; confirm all three T024 and T025 tests now pass
- [ ] T027 [US2] **Run-the-app verification (REQUIRED — Constitution VI)**: run `npm start`; with a title set, continue the Claude session with minor follow-up and confirm the title does NOT flicker or rewrite; steer the session to a clearly different task and confirm the title updates after the debounce; also verify the failure path: temporarily make `claude` unresolvable (rename or remove from PATH), trigger PTY activity, confirm the workspace continues showing its branch name with no crash and the failure is logged (FR-009/SC-005)

**Checkpoint**: Both US1 and US2 MUST be verified working in the running app

---

## Phase 5: User Story 3 — Disable Auto-Title Generation from Settings (Priority: P3)

**Goal**: A global "Auto-generate workspace titles" toggle (default on) in the settings panel that, when off, stops all headless `claude` spawns and hides generated titles from the sidebar without deleting them; persists across restarts; re-enabling resumes generation

**Independent Test**: Open settings, turn the toggle off, trigger workspace session activity, confirm no title appears and no `claude` process is spawned; turn it back on and confirm generation resumes

### Tests for User Story 3 ⚠️ Write FIRST — confirm each test FAILS before implementing

- [X] T031 [P] [US3] Write failing unit test for scheduler guard: when `autoWorkspaceTitles` setting is `false` (i.e. `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)` returns `'false'`), the debounce-fire handler returns early before spawning `claude` — `workspaceDao.setTitle` is never called and no event is emitted; the debounce itself IS armed by `onOutput` (the guard fires at execution time, not at arm time) in `tests/unit/title/title-scheduler.test.ts`
- [X] T032 [P] [US3] Write failing unit tests for the `autoWorkspaceTitles` key: `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)` returns `null` by default (absence = enabled per FR-013); after `settingsDao.set(SETTINGS_KEYS.autoWorkspaceTitles, 'false')` it returns `'false'`; and `SETTINGS_KEYS.autoWorkspaceTitles` is present in `src/shared/settings-keys.ts` — add to the existing settings DAO test file (locate the file under `tests/unit/storage/` or `tests/unit/settings/`)
- [X] T033 [US3] Write failing integration test: with `autoWorkspaceTitles = false` in settings, trigger PTY output on a Claude session and confirm `workspaceDao.setTitle` is never called in `tests/integration/title-generation.test.ts`

### Implementation for User Story 3

- [X] T034 [P] [US3] Add `autoWorkspaceTitles: 'autoWorkspaceTitles'` to `SETTINGS_KEYS` in `src/shared/settings-keys.ts`; the main-process scheduler reads this directly via `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)` — treat `null` (key absent = fresh install) and `'true'` as enabled; only `'false'` as disabled (FR-013 default-on requirement). No new DAO, IPC handler, or persistence layer needed — the existing `app_settings` key/value table and `settings-dao.ts` handle storage.
- [X] T035 [P] [US3] Extend `src/renderer/store/settings-store.ts`: add `autoWorkspaceTitles: boolean` (default `true`) to `SettingsState`; add `setAutoWorkspaceTitles(value: boolean): Promise<void>` to `SettingsActions`; load it in `fetchSettings` via `window.api.settings.get({ key: SETTINGS_KEYS.autoWorkspaceTitles })` (treat `null` as `true`); persist via `window.api.settings.set({ key: SETTINGS_KEYS.autoWorkspaceTitles, value: String(value) })`. The existing generic `settings:get` / `settings:set` IPC channels and `window.api.settings` preload already handle any key — no new IPC handlers or preload changes needed.
- [X] T036 [US3] Edit `src/main/title/title-scheduler.ts`: at the top of the debounce-fire handler (not the `onOutput` arm path), call `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)`; if the result is `'false'`, return early — no locate/read/generate pipeline, no `claude` spawn, no DAO write, no event emitted; the debounce timer is still created by `onOutput` (the guard applies at fire time so that toggling the setting takes effect within one debounce window without requiring a restart)
- [X] T037 [US3] Add "Workspace titles" section to `src/renderer/components/settings/SettingsPage.tsx`: a `<section>` with a checkbox/toggle labelled "Auto-generate workspace titles" (hint: "Summarizes each workspace's task and shows it in the sidebar"), bound to `autoWorkspaceTitles` from `useSettingsStore`; calls `setAutoWorkspaceTitles(checked)` on change; follows existing `settings-page__section` / `settings-page__label` markup patterns already in the file
- [X] T038 [US3] Edit `src/renderer/components/sidebar/WorkspaceList.tsx`: when `autoWorkspaceTitles` is `false`, suppress rendering of `workspace.title` even if a title is stored (branch name only shown while feature is off — existing titles not deleted, just hidden)
- [ ] T039 [US3] **Run-the-app verification (REQUIRED — Constitution VI)**: run `npm start`; open settings, disable the toggle, trigger Claude session activity, confirm no title appears and no headless `claude` process is visible in Task Manager; re-enable the toggle, trigger activity, confirm title generation resumes; restart the app and confirm the disabled state persists

**Checkpoint**: US1, US2, and US3 MUST all be verified working in the running app

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T040 [P] Run the full automated suite and confirm all green: `npm run typecheck && npm run lint && npm test && npm run test:integration && npm run test:e2e`
- [ ] T041 [P] Verify all quickstart.md edge-path scenarios: `claude` unavailable → branch name shown, no crash, failure logged; no JSONL transcript found → no fabricated title (FR-010); non-interference → developer's interactive session is uninterrupted while a title generates in the background (FR-008); settings toggle off → zero `claude` spawns and branch-name-only sidebar (SC-007)
- [ ] T042 **Packaged-build smoke test (REQUIRED — Constitution VI)**: run `npm run package`, launch the packaged artifact on a fresh environment, repeat the US1 happy path (session → title appears → restart → title persists); confirm migration `004` applied (title column present), confirm headless `claude` spawn resolves via PATH lookup (not a bundled path), confirm sidebar renders titles correctly, confirm the settings toggle persists across restarts — verifying runtime behavior in the packaged output, not just the dev run

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user story phases
- **US1 (Phase 3)**: Depends on Phase 2 completion — BLOCKS US2
- **US2 (Phase 4)**: Depends on Phase 3 completion (churn tests require a working title pipeline)
- **US3 (Phase 5)**: Depends on Phase 2 (needs the settings infrastructure and the scheduler); practically follows US1 (the scheduler is implemented in US1)
- **Polish (Phase 6)**: Depends on all story phases complete

### User Story Dependencies

- **US1 (P1)**: Foundation → US1 is the MVP; no dependency on US2 or US3
- **US2 (P2)**: Depends on US1 (churn guard is built into the same `title-summarizer.ts` and `title-scheduler.ts` files implemented in US1; US2 adds targeted tests and app-level verification of the churn-specific paths)
- **US3 (P3)**: Depends on Foundation (needs the settings layer) and US1 (the scheduler must exist to add the guard to); T034 and T035 can begin in parallel with US2, but T031 (which writes to `tests/unit/title/title-scheduler.test.ts`) MUST NOT run concurrently with T024/T026 (which write to the same file) — sequence T031 after US2 completes

### Within Each User Story

- Tests MUST be written and confirmed **failing** before implementation begins (Constitution II — non-negotiable)
- Locator (T014) and reader (T015) are independent — implement in parallel
- Summarizer (T016) depends on reader interface (`TrimmedTranscript`)
- Scheduler (T017) depends on locator, reader, and summarizer being complete
- IPC handler (T018) and registration (T019) depend on scheduler
- Preload (T020) and store (T021) edits are independent of each other
- UI (T022) depends on store being updated
- T038 (US3) modifies `WorkspaceList.tsx` rendering logic introduced by T022 (US1) — T022 MUST be complete before T038 begins

### Parallel Opportunities

- T003, T004, T005 can run in parallel (different files in Foundational)
- T008, T009, T010, T011 can run in parallel (different test files in US1)
- T014, T015 can run in parallel (different implementation files)
- T020, T021 can run in parallel (preload vs. store — different layers)
- T024, T025 can run in parallel (different test targets in US2)
- T031, T032, T033 can run in parallel (US3 test files)
- T034, T035 can run in parallel (settings store vs. IPC layer)
- T040, T041 can run in parallel (Polish)

---

## Parallel Example: User Story 1 Tests

```bash
# Write all failing tests in parallel (different files — no conflicts):
Task T008: tests/unit/title/transcript-locator.test.ts
Task T009: tests/unit/title/transcript-reader.test.ts
Task T010: tests/unit/title/title-summarizer.test.ts
Task T011: tests/unit/title/title-scheduler.test.ts

# Then implement core modules in parallel:
Task T014: src/main/title/transcript-locator.ts
Task T015: src/main/title/transcript-reader.ts
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Verify US1 in the running app (T023)
5. Demo: sidebar shows auto-generated workspace titles

### Incremental Delivery

1. Setup + Foundational → types, schema, and DAO ready
2. US1 complete → developers can see titles in the sidebar (MVP)
3. US2 complete → titles stay stable on minor activity; update on real task shifts
4. US3 complete → users can disable the feature globally from settings
5. Polish → packaged artifact verified; all edge paths confirmed

---

## Notes

- [P] tasks = different files, no dependencies, safe to run concurrently
- Tests MUST be confirmed failing before their corresponding implementation task begins (Constitution II — non-negotiable)
- The churn guard (US2) is embedded in `title-summarizer.ts` and `title-scheduler.ts` — the same files used for US1. The churn-specific test paths (T024, T025) and app-level verification (T027) are in US2's phase; the same-file implementation is confirmed correct via those tests (T026)
- Failure paths (claude unavailable, no transcript found, timeout, empty output) MUST be handled non-fatally with explicit `console.error`/logging — never an empty `catch` block (Constitution VI + FR-009)
- Title generation MUST NOT block the UI thread and MUST NOT interfere with the developer's interactive Claude session — it runs as a separate short-lived `child_process` with its own session (FR-008/SC-004)
- **Working software over green tests (Constitution VI)**: T023 and T027 run-the-app verifications are REQUIRED acceptance criteria, not optional steps
- Migration `004-workspace-title.sql` MUST be confirmed loadable in BOTH the dev run and the packaged artifact (T042) — it must be bundled via the existing `import.meta.glob('./migrations/*.sql', { query: '?raw', eager: true })` pattern
- The `autoWorkspaceTitles` setting is **global** — it MUST use the application's existing global settings mechanism, not workspace-level or repo-level storage
