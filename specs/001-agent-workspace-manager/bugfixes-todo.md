# Bugfixes & Improvements TODO

**Branch**: `bugfixes` | **Created**: 2026-06-20

Resumable task list for the round of fixes/improvements requested by the user.
Each task is independent enough to be picked up later. Check off items as they
land. Definition of Done (CLAUDE.md / Constitution VI) applies to every task:
the **running app** must do what the task promises — green tests are necessary
but not sufficient.

## Decisions (locked with user)

- **File-tree placement**: layout becomes `[Terminals | Files | Review]` — the
  Claude terminal column is leftmost, the file tree moves to its right, the
  diff/review panel stays on the far right.
- **Repo deletion with workspaces**: BLOCK with a warning. Refuse to delete a
  repository that still has workspaces; instruct the user to delete its
  workspaces first.

## Tasks

### T1 — Unify repository management into the Workspaces tab
- [x] The Workspaces tab (`WorkspaceList.tsx`) already renders repos as
      collapsible tree parents. Add a header **"+ Add repository"** action that
      opens the existing `AddRepositoryDialog`.
- [x] Add a per-repo **delete** affordance on each `workspace-tree__repo-row`
      (hover-reveal icon, like the workspace delete button).
- [x] Remove the separate **Repositories** tab from `MainLayout.tsx` (tablist,
      tab panel, `RepositoryList` import). Replaced the tab destination with a
      **Settings** tab (see T3). `RepositoryList.tsx`/`repository-store.ts` kept
      intact (store is reused; `WorkspaceList` now fetches repositories).
- Files: `src/renderer/pages/MainLayout.tsx`, `WorkspaceList.tsx`,
  `AddRepositoryDialog.tsx`, `ui-store.ts` (activeTab union), `styles.css`.

### T2 — Delete a repository (UI only; backend already exists)
- [x] Backend `repo:remove`, DAO `remove()`, store `removeRepository`, preload
      `repo.remove` ALL already exist — no backend work unless adding the
      "has workspaces" guard.
- [x] Added the delete button + `DeleteRepositoryDialog` (reuses `Dialog`).
      BLOCKS deletion when `workspacesForRepo(repo.id).length > 0`, showing the
      warning copy. Same guard enforced in `repo-handlers.ts handleRepoRemove`
      (throws `HAS_WORKSPACES`, checked via `workspaceDao.list()`) so it can't be
      bypassed. Unit test added for the server guard.
- Files: `WorkspaceList.tsx`, `repo-handlers.ts`, new confirm dialog if needed.

### T3 — Settings page: configurable worktree folder
- [x] New migration `002-app-settings.sql`: `app_settings(key TEXT PRIMARY KEY,
      value TEXT NOT NULL)`. Confirmed applied (schema_migrations version 2 +
      `app_settings` table) in the dev DB AND in a fresh DB created by the
      packaged build; the SQL is inlined into `app.asar` via `import.meta.glob`.
- [x] Settings DAO (`get(key)`, `set(key, value)`) + IPC handlers
      `settings:get` / `settings:set`, registered in `ipc/index.ts`, typed in
      `shared/types/ipc.ts`, exposed in `preload.ts`. Unit test added.
- [x] Folder picker: main-process `dialog:pickFolder` handler using Electron
      `dialog.showOpenDialog({ properties: ['openDirectory'] })`, exposed in
      preload as `api.dialog.pickFolder`. Wired the previously-disabled
      "Browse..." button in `AddRepositoryDialog`.
- [x] Settings page/tab in renderer (`SettingsPage.tsx`): shows current worktree
      root, "Browse" to change it, persists via `settings:set`. New
      `settings-store.ts`.
- [x] `workspace-handlers.ts` `handleWorkspaceCreate`: uses the configured
      worktree root as `<root>/<repoName>/<branch>` when set; falls back to the
      hardcoded `path.join(repo.absolutePath, '..', '.worktrees', branch)` when
      unset (back-compat). Unit tests added for both branches.
- Files: new migration, new `settings-dao.ts`, new `settings-handlers.ts`,
  `ipc/index.ts`, `shared/types/ipc.ts`, `preload.ts`, new Settings page +
  `settings-store.ts`, `workspace-handlers.ts`, `MainLayout.tsx`.

### T4 — Move file tree to the right of the Claude terminal
- [x] Reordered `WorkspaceView.tsx` columns to `[Terminals | Files | Review]`.
      The file explorer `<aside>` now sits between the center terminal column and
      the review panel; its border switched from `borderRight` to `borderLeft`,
      and the review panel keeps its `borderLeft`, so both dividers stay
      consistent.
- Files: `WorkspaceView.tsx`.

### T5 — Bug: clicking a subfolder closes its parent folder
- [x] In `FileExplorer.tsx` `TreeItem`, added `e.stopPropagation()` to the row
      `onClick` and `handleKeyDown` so a child click/keypress no longer bubbles
      up to toggle the parent. Only the clicked node toggles.
- Files: `FileExplorer.tsx`.

### T6 — Compact the workspace tree item padding
- [x] `.workspace-list__item` padding reduced to `5px 8px 5px 10px`, `gap`
      tightened to `2px`, and the `::before` accent bar `top/bottom` moved to
      `5px` to match. Hit area still keyboard-focusable / readable.
- Files: `styles.css`.

## Verification checklist (per Definition of Done)
- [x] `npm start` — app boots clean; only log line is the benign DevTools
      `Autofill.enable` message. Migration 002 applied to the dev DB
      (`schema_migrations` = {1,2}, `app_settings` present).
- [x] `npm run package` — exit 0; migration 002 SQL inlined into
      `resources/app.asar` (verified `app_settings` + `Migration 002` strings).
      Packaged binary booted with a fresh throwaway DB and applied migration 002
      (`schema_migrations` = {1,2}, `app_settings` present).
- [x] `npm run lint` + `tsc --noEmit` clean. Unit tests: 89 passing (added
      settings-handlers, repo HAS_WORKSPACES guard, workspace-create custom-root
      cases). E2E: all functional flows pass; the only failures are the
      `assertA11y` axe-core scans, which fail on the pre-existing,
      environment-wide `Target.createTarget: Not supported` Electron limitation
      (unrelated to these changes — same failure occurs on untouched a11y tests).
