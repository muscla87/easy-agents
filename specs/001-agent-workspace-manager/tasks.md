# Tasks: Agent Workspace Manager

**Input**: Design documents from `specs/001-agent-workspace-manager/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅, quickstart.md ✅

**Tests**: Included — constitution Principle II (Test-First) is NON-NEGOTIABLE; test tasks are written and confirmed failing before each implementation phase.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

All paths relative to repository root. Source: `src/`, Tests: `tests/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the Electron + TypeScript project, tooling, and project skeleton.

- [X] T001 Initialize Electron 30 project with Electron Forge, Vite plugin, and TypeScript (`package.json`, `forge.config.ts`, `vite.main.config.ts`, `vite.renderer.config.ts`, `tsconfig.json`)
- [X] T002 [P] Configure ESLint, Prettier, and TypeScript strict mode (`eslint.config.js`, `.prettierrc`, `tsconfig.json`)
- [X] T003 [P] Configure Vitest for unit and integration tests (`vitest.config.ts`, `tests/setup.ts`)
- [X] T004 [P] Configure Playwright with Electron driver for E2E tests (`playwright.config.ts`, `tests/e2e/electron-fixture.ts`)
- [X] T005 [P] Create full project directory structure (`src/main/git/`, `src/main/gh/`, `src/main/terminal/`, `src/main/storage/`, `src/main/ipc/`, `src/renderer/components/workspace/`, `src/renderer/components/sidebar/`, `src/renderer/components/common/`, `src/renderer/store/`, `src/renderer/pages/`, `src/shared/types/`, `tests/unit/`, `tests/integration/`, `tests/e2e/`)
- [X] T006 [P] Define shared TypeScript types for all entities and IPC payloads (`src/shared/types/entities.ts`, `src/shared/types/ipc.ts`, `src/shared/types/index.ts`)
- [X] T007 Set up Electron main process entry point with context isolation and CSP security configuration (`src/main/index.ts`, `src/main/preload.ts`)
- [X] T008 Set up React 18 renderer process entry point with Zustand provider (`src/renderer/index.tsx`, `src/renderer/App.tsx`)

**Checkpoint**: Project builds, Vitest and Playwright configs resolve, TypeScript compiles with 0 errors.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T009 Implement SQLite database initialization with migration runner and foreign-key enforcement (`src/main/storage/database.ts`, `src/main/storage/migrations/001-initial-schema.sql`)
- [X] T010 [P] Implement Repository DAO with insert, list, findByPath, rename, and remove operations (`src/main/storage/repository-dao.ts`)
- [X] T011 [P] Implement Workspace DAO with insert, list, findById, setStatus, and delete operations (`src/main/storage/workspace-dao.ts`)
- [X] T012 [P] Implement ReviewComment DAO with insert, listDraft, listArchived, markSent, and delete operations (`src/main/storage/review-comment-dao.ts`)
- [X] T013 [P] Implement PullRequest DAO with upsert, findByWorkspaceId, and delete operations (`src/main/storage/pull-request-dao.ts`)
- [X] T014 [P] Implement SessionLog DAO with insert, findLatestClaude, and markEnded operations (`src/main/storage/session-log-dao.ts`)
- [X] T015 Implement IPC channel registration framework that mounts all handler modules on app ready (`src/main/ipc/index.ts`)
- [X] T016 [P] Set up Zustand stores with typed state and IPC-calling actions for workspaces, repositories, and UI (`src/renderer/store/workspace-store.ts`, `src/renderer/store/repository-store.ts`, `src/renderer/store/ui-store.ts`)
- [X] T017 [P] Implement common UI components: Button, Dialog, ErrorBanner, EmptyState, Tooltip (`src/renderer/components/common/Button.tsx`, `src/renderer/components/common/Dialog.tsx`, `src/renderer/components/common/ErrorBanner.tsx`, `src/renderer/components/common/EmptyState.tsx`, `src/renderer/components/common/Tooltip.tsx`)
- [X] T018 Implement main application layout with collapsible sidebar and content area (`src/renderer/pages/MainLayout.tsx`)
- [X] T019 Implement `setup:check` IPC handler and `setup:statusChanged` push event for Claude Code, gh CLI, and git detection (`src/main/ipc/setup-handlers.ts`)
- [X] T019a [P] Write unit tests for `setup:check` IPC handler covering claude-installed, gh-installed, gh-not-authenticated, and git-not-found cases (`tests/unit/ipc/setup-handlers.test.ts`)

**Checkpoint**: Foundation ready — database initializes, DAOs operate against real SQLite, IPC framework registers handlers, renderer compiles.

---

## Phase 3: User Story 1 — Register a Repository (Priority: P1) 🎯 MVP

**Goal**: Developer can register a local git repository by path; duplicates and invalid paths are rejected; repository list persists across restarts.

**Independent Test**: Launch app → Add Repository → provide valid path → verify repo appears in sidebar with folder name. Then try duplicate path (expect "already registered") and non-git path (expect error). Restart app and confirm list persists.

### Tests for User Story 1 ⚠️ WRITE FIRST — MUST FAIL BEFORE IMPLEMENTATION

- [X] T020 [P] [US1] Write unit tests for `repo:register` handler covering valid path, ALREADY_REGISTERED, NOT_A_GIT_REPO, and INVALID_PATH errors (`tests/unit/ipc/repo-register.test.ts`)
- [X] T021 [P] [US1] Write unit tests for `repo:list`, `repo:rename`, and `repo:remove` handlers (`tests/unit/ipc/repo-handlers.test.ts`)
- [X] T022 [P] [US1] Write integration test for repository registration against a real temp git repo on disk (`tests/integration/repo-registration.test.ts`)
- [X] T023 [US1] Write E2E test for the full repository registration user journey covering all three acceptance scenarios (`tests/e2e/repo-registration.spec.ts`)

### Implementation for User Story 1

- [X] T024 [US1] Implement `repo:register` IPC handler with absolute path resolution and `.git` directory validation (`src/main/ipc/repo-handlers.ts`)
- [X] T025 [US1] Implement `repo:list`, `repo:rename`, and `repo:remove` IPC handlers (`src/main/ipc/repo-handlers.ts`)
- [X] T026 [US1] Implement RepositoryList sidebar component with per-repo entry showing name and path (`src/renderer/components/sidebar/RepositoryList.tsx`)
- [X] T027 [US1] Implement AddRepositoryDialog with folder-path input, browse button, and inline validation feedback (`src/renderer/components/sidebar/AddRepositoryDialog.tsx`)

**Checkpoint**: User Story 1 fully functional — repository registration, duplicate detection, and invalid-path error all pass; data persists on app restart.

---

## Phase 4: User Story 2 — Create a Workspace (Priority: P1)

**Goal**: Developer selects a registered repo, receives a pre-filled funny branch name, optionally overrides it, confirms creation, and sees the new workspace with status "Started" in the list.

**Independent Test**: Select repo → click "New Workspace" → verify funny name pre-filled → accept name → workspace appears in list with status "Started". Then try a name that already exists (expect conflict warning). Try custom name override.

### Tests for User Story 2 ⚠️ WRITE FIRST — MUST FAIL BEFORE IMPLEMENTATION

- [X] T028 [P] [US2] Write unit tests for the branch name generator covering format (adjective-noun), length limit, git-safe characters, and collision retry (`tests/unit/branch-name-generator.test.ts`)
- [X] T029 [P] [US2] Write unit tests for `workspace:create` handler covering success, REPO_NOT_FOUND, BRANCH_ALREADY_EXISTS, and WORKTREE_CREATE_FAILED (`tests/unit/ipc/workspace-create.test.ts`)
- [X] T030 [P] [US2] Write unit tests for `workspace:list`, `workspace:setStatus`, `workspace:getPendingChangesCount`, and `workspace:delete` handlers (`tests/unit/ipc/workspace-handlers.test.ts`)
- [X] T031 [P] [US2] Write integration test for workspace creation that verifies a real git worktree is created on disk (`tests/integration/workspace-create.test.ts`)
- [X] T032 [US2] Write E2E test for the workspace creation user journey covering all four acceptance scenarios (`tests/e2e/workspace-create.spec.ts`)

### Implementation for User Story 2

- [X] T033 [US2] Implement funny branch name generator with bundled adjective and noun word lists, git-name validation, and collision retry (`src/main/git/branch-name-generator.ts`)
- [X] T034 [US2] Implement `branchName:generate` IPC handler using the generator against the target repository (implemented in `src/main/ipc/workspace-handlers.ts` as `handleBranchNameGenerate`, not the originally-specced `utility-handlers.ts`; fully wired via `window.api.branchName.generate`)
- [X] T035 [US2] Implement `workspace:create` IPC handler: validate repo, validate branch name, run `git worktree add`, record baseBranch, insert Workspace row (`src/main/ipc/workspace-handlers.ts`)
- [X] T036 [US2] Implement `workspace:list`, `workspace:setStatus`, `workspace:getPendingChangesCount`, and `workspace:delete` IPC handlers (`src/main/ipc/workspace-handlers.ts`)
- [X] T037 [US2] Implement StatusBadge component with four status variants (Started, InProgress, WaitingForReview, Merged) (`src/renderer/components/sidebar/StatusBadge.tsx`)
- [X] T038 [US2] Implement WorkspaceList sidebar component showing branch name, repository name, status badge, and creation date per entry (`src/renderer/components/sidebar/WorkspaceList.tsx`)
- [X] T039 [US2] Implement NewWorkspaceDialog: fetch auto-generated name on open, allow override, show conflict error inline, confirm creation (`src/renderer/components/workspace/NewWorkspaceDialog.tsx`)

**Checkpoint**: User Story 2 fully functional — workspace created with real worktree, name generator works, conflict detected, status "Started" shown in list.

---

## Phase 5: User Story 3 — Work in a Workspace (Priority: P1)

**Goal**: Opening a workspace shows an active Claude Code terminal, a file explorer of the worktree, and the ability to open a plain terminal. Missing Claude Code or gh CLI shows a clear setup banner.

**Independent Test**: Open workspace → verify Claude terminal interactive → `pwd` returns worktree path. Browse file tree → expand directory → contents shown. Click "Open Terminal" → plain shell opens at worktree path.

### Tests for User Story 3 ⚠️ WRITE FIRST — MUST FAIL BEFORE IMPLEMENTATION

- [X] T040 [P] [US3] Write unit tests for `terminal:start`, `terminal:input`, `terminal:resize`, `terminal:kill`, and `terminal:getHistory` IPC handlers (`tests/unit/ipc/terminal-handlers.test.ts`)
- [X] T041 [P] [US3] Write unit tests for `fs:listDirectory` IPC handler covering directory listing, nested paths, and missing-path error (`tests/unit/ipc/fs-handlers.test.ts`)
- [X] T042 [P] [US3] Write integration test for PTY spawning via node-pty: spawn plain shell, send input, receive output, kill session (`tests/integration/terminal-pty.test.ts`) — written; runs under the Electron-ABI runner only (see T083)
- [X] T043 [US3] Write E2E test for the workspace work journey: terminal interactive, file explorer browse, plain terminal open, Claude-not-found banner (`tests/e2e/workspace-work.spec.ts`)

### Implementation for User Story 3

- [X] T044 [US3] Implement node-pty PTY manager: spawn claude or plain shell in worktree directory, stream output to session log file, handle exit (`src/main/terminal/pty-manager.ts`)
- [X] T045 [US3] Implement `terminal:output` and `terminal:exit` push event emitters wired to PTY data and close events (`src/main/terminal/pty-manager.ts`)
- [X] T046 [US3] Implement `terminal:start`, `terminal:input`, `terminal:resize`, and `terminal:kill` IPC handlers (`src/main/ipc/terminal-handlers.ts`)
- [X] T047 [US3] Implement `terminal:getHistory` IPC handler: read most recent Claude SessionLog file for the workspace and return content (`src/main/ipc/terminal-handlers.ts`)
- [X] T048 [P] [US3] Implement `fs:listDirectory` IPC handler returning FileTreeNode[] for a worktree-relative path (`src/main/ipc/fs-handlers.ts`)
- [X] T049 [US3] Implement TerminalPanel component: xterm.js terminal, IPC bridge for input/output/resize, read-only history replay above live session (`src/renderer/components/workspace/TerminalPanel.tsx`)
- [X] T050 [US3] Implement FileExplorer component with lazy-loading directory expansion via `fs:listDirectory` IPC calls (`src/renderer/components/workspace/FileExplorer.tsx`)
- [X] T051 [US3] Implement WorkspaceView layout: TerminalPanel, FileExplorer, and DiffPanel (placeholder) in a three-panel layout (`src/renderer/components/workspace/WorkspaceView.tsx`)
- [X] T052 [US3] Implement SetupBanner component displayed when `setup:check` returns Claude Code or gh CLI unavailable (`src/renderer/components/common/SetupBanner.tsx`)
- [X] T053 [US3] Implement workspace switching: keep PTY alive in main process when user clicks a different workspace; remount xterm.js in renderer without killing the session (`src/renderer/store/workspace-store.ts`, `src/renderer/components/workspace/TerminalPanel.tsx`, `src/renderer/terminal/session-registry.ts`)

**Checkpoint**: User Story 3 fully functional — Claude terminal interactive in worktree, file explorer shows tree, plain terminal opens at correct path, setup banner appears when Claude not found.

---

## Phase 6: User Story 4 — Review Pending Changes (Priority: P2)

**Goal**: Developer sees a live diff of uncommitted changes, can toggle to full branch diff, adds inline comments to specific lines, and sends all comments to the Claude session as a structured prompt block (within 3s, SC-003). Diff panel auto-refreshes within 5s of a file save (SC-004).

**Independent Test**: Make a file change → diff panel refreshes and shows the change. Click changed line → submit comment → overlay appears. Click "Send to Claude" → structured block appears in terminal within 3s. Comment moves to history panel.

### Tests for User Story 4 ⚠️ WRITE FIRST — MUST FAIL BEFORE IMPLEMENTATION

- [X] T054 [P] [US4] Write unit tests for `diff:getUncommitted` and `diff:getBranchDiff` handlers covering DiffResult shape, empty-diff case, and WORKTREE_NOT_ACCESSIBLE error (`tests/unit/ipc/diff-handlers.test.ts`)
- [X] T055 [P] [US4] Write unit tests for `comment:add`, `comment:sendAll`, `comment:listDraft`, `comment:listArchived`, and `comment:delete` handlers (`tests/unit/ipc/comment-handlers.test.ts`)
- [X] T056 [P] [US4] Write integration test for diff computation against a real git worktree with staged and unstaged file changes (`tests/integration/diff-computation.test.ts`)
- [X] T057 [US4] Write E2E test covering diff view, mode toggle, inline comment add, send-to-claude flow, and comment history; assert SC-003 (< 3s injection) and SC-004 (< 5s refresh) timing (`tests/e2e/review-comment.spec.ts`, `tests/e2e/diff-refresh.spec.ts`)

### Implementation for User Story 4

- [X] T058 [US4] Implement git diff computation: `git diff HEAD` for uncommitted mode and `git diff <baseBranch>...HEAD` for branch diff mode; parse into DiffResult shape (`src/main/git/diff-computer.ts`)
- [X] T059 [US4] Implement `diff:getUncommitted` and `diff:getBranchDiff` IPC handlers (`src/main/ipc/diff-handlers.ts`)
- [X] T060 [US4] Implement chokidar file watcher per workspace worktree directory; emit `diff:changed` push event on any file change (`src/main/git/file-watcher.ts`)
- [X] T061 [US4] Implement `comment:add`, `comment:listDraft`, `comment:listArchived`, and `comment:delete` IPC handlers (`src/main/ipc/comment-handlers.ts`)
- [X] T062 [US4] Implement `comment:sendAll`: format all draft comments as structured Markdown block, write to Claude PTY stdin, transition status to Sent (`src/main/ipc/comment-handlers.ts`)
- [X] T063 [US4] Implement DiffPanel component: uncommitted/branch-diff mode toggle, auto-refresh on `diff:changed` event (debounced 500ms); renders parsed unified hunks directly rather than embedding Monaco (full-text + web-worker wiring is brittle in the packaged Electron build, and the parsed-hunk view supports the inline comment overlay natively) (`src/renderer/components/workspace/DiffPanel.tsx`)
- [X] T064 [US4] Implement inline comment overlay on DiffPanel diff lines: click line to add comment, submit and delete actions, draft comment display (`src/renderer/components/workspace/DiffPanel.tsx`)
- [X] T065 [US4] Implement CommentHistory panel: list archived (Sent) comments per workspace ordered by sentAt DESC (`src/renderer/components/workspace/CommentHistory.tsx`)

**Checkpoint**: User Story 4 fully functional — diff updates within 5s, comments added and sent to Claude within 3s, history panel shows archived comments.

---

## Phase 7: User Story 5 — Manage Workspace Lifecycle (Priority: P2)

**Goal**: Developer can change workspace status (freely, any direction), see linked PR info from gh CLI, switch between workspaces without losing terminal state, and delete workspaces with a safeguard when uncommitted changes exist.

**Independent Test**: Change status → persists after restart. Link PR branch → PR number/title/link appear in list. Delete workspace with no changes → removed. Delete workspace with changes → warning shown with file count, cancel keeps it, confirm removes it.

### Tests for User Story 5 ⚠️ WRITE FIRST — MUST FAIL BEFORE IMPLEMENTATION

- [X] T066 [P] [US5] Write unit tests for `pr:fetch` IPC handler covering success (PullRequest returned), GH_NOT_AVAILABLE, GH_RATE_LIMITED, and no-PR-found (null) (`tests/unit/ipc/pr-fetch.test.ts`)
- [X] T067 [P] [US5] Write integration test for workspace status transitions and SQLite persistence across simulated restarts (`tests/integration/workspace-lifecycle.test.ts`) — file-backed DB closed/reopened; runs under the Electron-ABI runner (see T083)
- [X] T068 [US5] Write E2E test for full lifecycle: status change, PR placeholder, delete without changes, delete with changes (file-count safeguard, cancel + confirm) (`tests/e2e/workspace-lifecycle.spec.ts`) — restart persistence is covered by T067, since the E2E app uses a throwaway DB per launch
- [X] T069 [P] [US5] Write E2E performance test for workspace switch < 2s with two open workspaces and active Claude sessions (`tests/e2e/workspace-switch.spec.ts`)
- [X] T070 [P] [US5] Write E2E scale test: open 10 workspaces, assert UI input latency < 500ms (`tests/e2e/scale.spec.ts`)

### Implementation for User Story 5

- [X] T071 [US5] Implement gh CLI PR fetcher: run `gh pr list --head <branchName> --json number,title,url,state` in repo directory, parse output, handle rate-limit and auth errors (`src/main/gh/pr-fetcher.ts`)
- [X] T072 [US5] Implement `pr:fetch` IPC handler and 5-minute background poll that emits `pr:updated` push event when PR data changes; pause poll when app is minimized (`src/main/ipc/pr-handlers.ts`)
- [X] T073 [US5] Implement PR display in WorkspaceList entry: PR number, title, and link; staleness indicator when last fetch is stale; "Set up gh CLI" placeholder when GH_NOT_AVAILABLE (`src/renderer/components/sidebar/WorkspaceList.tsx`)
- [X] T074 [US5] Implement status change picker UI in WorkspaceList: inline dropdown or button group for four status values, calls `workspace:setStatus` IPC (`src/renderer/components/sidebar/WorkspaceList.tsx`)
- [X] T075 [US5] Implement DeleteWorkspaceDialog: check pending changes count via `workspace:getPendingChangesCount`, show file count warning if > 0, require explicit confirmation (`src/renderer/components/workspace/DeleteWorkspaceDialog.tsx`)

**Checkpoint**: User Story 5 fully functional — status persists, PR data shown when gh is available, workspace switch preserves terminal state, delete confirmation enforced.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Accessibility enforcement, build packaging, CI pipeline, and final validation.

- [X] T076 [P] Added `@axe-core/playwright`; reusable scanner `tests/e2e/axe-helper.ts` (`assertA11y`/`expectNoA11yViolations`, tags wcag2a+wcag2aa, fails on critical/serious violations) wired into the 5 journey specs (repo-registration, workspace-create, workspace-work, workspace-lifecycle, review-comment) (`tests/e2e/`)
- [X] T077 [P] Audited all interactive components; fixed genuine gaps — `Dialog.tsx` now has explicit `role="dialog"`, a `useId()`-unique title id (fixes a real cross-dialog id collision), and focus-on-open; `WorkspaceList` uses valid `aria-current` instead of invalid `aria-selected` on a listitem; `FileExplorer` treeitem is now the focusable/interactive element. Remaining components were already compliant (`src/renderer/components/`)
- [X] T078 Wrote E2E onboarding performance test asserting register repo → create workspace → open Claude terminal completes in < 60s, with isolated temp-repo root cleanup (`tests/e2e/onboarding.spec.ts`)
- [X] T079 [P] Wired `AutoUnpackNativesPlugin` into `forge.config.ts`; also fixed a deeper packaging bug — the Forge Vite plugin's packager ignore strips `node_modules` from the bundle, so a `packageAfterCopy` hook now copies the externalized native runtime modules (better-sqlite3, node-pty, bindings, file-uri-to-path) into the package before AutoUnpackNatives unpacks their `.node` binaries. Verified: `electron-forge package` exits 0, native binaries are unpacked under `app.asar.unpacked`, and the packaged exe smoke-launches without ABI/missing-module errors. Squirrel (Windows) + DMG (macOS) makers confirmed; no icon asset exists so `icon` is intentionally unset (`forge.config.ts`)
- [X] T080 [P] Set up GitHub Actions CI pipeline (`.github/workflows/ci.yml`): lint, typecheck, unit, integration (with Node-ABI native rebuild), and E2E (package + xvfb Playwright, report artifact) jobs, plus a Windows package smoke check — all using the real npm scripts

---

## Follow-ups (discovered during US2 verification, 2026-06-19)

These were found while verifying US2 end-to-end but are out of US2 scope.

- [X] T081 [US5] Fix `workspace:getPendingChangesCount` channel mismatch: handler now registers `workspace:getPendingChangesCount` to match `preload.ts` and the contract — DeleteWorkspaceDialog (T075) count call works (`src/main/ipc/workspace-handlers.ts`)
- [X] T085 Fix IPC error `code` loss across the contextBridge: Electron reconstructs thrown Errors in the renderer world and strips custom props, so `err.code` was always undefined in the renderer (latent since US1). `preload.ts` now rejects with a plain `{ code, message, detail }` object; renderer reads via `src/renderer/lib/ipc-error.ts` helpers. Discovered during US5 PR-status work.
- [X] T082 [US1] Fix `repo-register` unit tests on Windows: path fixtures are now built with `path.resolve`/`path.join` so they match the handler's platform-native resolved paths — all 4 cases pass on win32 (`tests/unit/ipc/repo-register.test.ts`). Also corrected a pre-existing `repo-handlers.test.ts` NOT_FOUND case that asserted an unused `findByPath` code path.
- [X] T083 Make integration tests runnable locally + in CI: unit/integration vitest configs are split (`vitest.config.ts` = unit-only default, `vitest.integration.config.ts` = integration), a `scripts/rebuild-native.mjs` helper switches `better-sqlite3`/`node-pty` between the Node and Electron ABIs, npm scripts `test:integration`/`rebuild:node`/`rebuild:electron` wire it up, and `docs/testing-native-modules.md` documents the ABI split and the ClangCL toolchain requirement. CI rebuilds for Node before integration tests; the destructive local Node rebuild is intentionally not auto-run on the Electron-ABI dev machine.
- [X] T084 Fix ESLint config so `npm run lint` passes: upgraded `eslint-plugin-react-hooks`→v5 and `@typescript-eslint/*`→v8 (ESLint 9 compatible), moved config to `eslint.config.mjs` with node/browser globals, disabled `no-undef` (TS handles it; `NodeJS`/`Electron` were false positives) and the `only-throw-error`/`require-await` rules that conflict with the IPC plain-object error + async-handler contract, and fixed genuine issues in code (floating promise, useless escape, `react/no-children-prop` in FileExplorer, glob generic in database.ts). `npm run lint` and `npm run typecheck` both pass.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories
- **User Stories (Phases 3–7)**: All depend on Phase 2; stories are in priority order (P1 first, then P2)
  - US1 → US2 → US3 are all P1 and loosely sequential (each builds on the previous)
  - US4 and US5 are P2 and depend on US3 being functional; they can proceed in parallel if staffed
- **Polish (Phase 8)**: Depends on all user stories being complete

### User Story Dependencies

- **US1 (P1)**: Requires Phase 2 only
- **US2 (P1)**: Requires US1 (workspace list is displayed in the same sidebar; repo must be registered first)
- **US3 (P1)**: Requires US2 (a workspace must exist to be opened)
- **US4 (P2)**: Requires US3 (DiffPanel is part of WorkspaceView; PTY must exist to receive comment injection)
- **US5 (P2)**: Requires US3 (workspace switching requires PTY manager); PR display requires `workspace:list` from US2

### Within Each User Story

- Tests MUST be written and FAIL before implementation begins (constitution Principle II)
- DAOs (Phase 2) before IPC handlers; IPC handlers before renderer components
- Parallel [P] tasks within a phase can be worked simultaneously

### Parallel Opportunities

- T002, T003, T004, T005, T006 can all run in parallel once T001 completes
- T010–T014 (DAOs) can all run in parallel once T009 (schema) completes
- T016, T017 (store + common UI) can run in parallel once T007 and T008 complete
- Within each user story phase, test tasks marked [P] can run in parallel

---

## Parallel Example: User Story 4

```bash
# Launch all test tasks for US4 in parallel:
Task T054: unit tests for diff handlers
Task T055: unit tests for comment handlers
Task T056: integration test for diff computation

# Then implement in dependency order:
Task T058: diff computation logic     (no dependency on T059–T065)
Task T059: diff IPC handlers          (depends on T058)
Task T060: file watcher               (independent of T058, T059)
Task T061: comment IPC handlers       (independent of T058–T060)
Task T062: comment:sendAll            (depends on T061)
Task T063: DiffPanel component        (depends on T059, T060)
Task T064: comment overlay            (depends on T063)
Task T065: CommentHistory panel       (depends on T061)
```

---

## Implementation Strategy

### MVP First (User Stories 1–3 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (**CRITICAL** — blocks everything)
3. Complete Phase 3: US1 Register a Repository
4. Complete Phase 4: US2 Create a Workspace
5. Complete Phase 5: US3 Work in a Workspace
6. **STOP and VALIDATE**: All three P1 user stories independently testable
7. Demo: developer can register a repo, create a workspace, and run Claude Code inside it

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. US1 + US2 + US3 → MVP — core workflow functional
3. US4 → Review and feedback loop available
4. US5 → Full lifecycle management + PR tracking
5. Polish → Accessible, packaged, CI-gated build

### Parallel Team Strategy (if staffed)

1. All team members complete Setup + Foundational together
2. Once Phase 2 completes:
   - Developer A: US1 → US2 → US3 (sequential, P1 stories)
   - Developer B: US4 + US5 (can start once US3 is partially complete)
3. Polish phase: whole team

---

## Notes

- [P] tasks = different files, no shared state dependencies — safe to parallelize
- [USN] label maps each task to its user story for traceability
- Test tasks are constitution-mandated (Principle II): write → confirm red → implement → confirm green
- Commit after each logical group; each user story phase is a natural commit boundary
- Performance budgets (SC-001 through SC-005) are CI-enforceable via Playwright timing assertions
- Accessibility (WCAG 2.1 AA) is a required constraint, not a polish concern — enforce from Phase 3 onward
