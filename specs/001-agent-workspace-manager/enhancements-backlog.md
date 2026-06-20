# Enhancements Backlog (for discussion)

**Created**: 2026-06-20 | Grounded in the current codebase, not generic ideas.
Nothing here is committed work — it's a menu to prioritize together.

## 0. User-reported (prioritized)

> **Status: U1 and U2 implemented** (2026-06-20). Git + Claude now gate the app
> via a full-screen `StartupGate` with a Re-check button that auto-clears on the
> 60s `setup:statusChanged` poll; gh stays a soft banner. Terminal font fallback
> fixed (Cascadia Mono / Consolas before macOS fonts) and font family/size +
> shell/args are configurable in Settings (`app_settings`), applied live.

U1. **Blocking startup tooling check-up.** Today `setup:check`
   (`src/main/ipc/setup-handlers.ts`) already probes Claude, `gh`, and Git, but
   the UI (`SetupBanner`) only shows a *non-blocking* banner and only reacts to
   `claudeCode.installed`. Promote this to a real gate: on launch, if a
   **required** tool is missing (Claude + Git required; `gh` optional/auth a
   soft warning), show a full-screen blocker listing each missing tool with
   install guidance and a "Re-check" button, and prevent using the app until
   resolved. The 60s poll already exists to auto-clear it.

U2. **Terminal font + shell are wrong / not configurable.** Two concrete bugs:
   - *Font*: `session-registry.ts` font chain ends `... → Menlo → Monaco →
     Courier New → monospace`. Menlo/Monaco are macOS-only, so on Windows
     without a Nerd Font it falls back to **Courier New** ("weird font"). Fix
     the default chain to include Windows-native monospace (Cascadia Mono /
     Consolas) and expose **font family + size** in Settings (persist in
     `app_settings`; currently only a hidden `localStorage` override exists).
   - *Shell*: `pty-manager.ts resolveCommand('plain')` hardcodes
     `powershell.exe` (Windows PowerShell 5.1) with no args, so it ignores the
     user's preferred shell (e.g. `pwsh` / PowerShell 7, Git Bash, cmd). Add a
     configurable default shell + args in Settings, used by the plain terminal.

## A. Workflow / UX gaps (high value, low-ish effort)

1. **Repository rename UI.** The backend already has `repo:rename` + DAO
   `rename()` + store `renameRepository`, but no UI surfaces it. Add inline
   rename (double-click the repo name, or a context-menu item) in the tree.
2. **"Delete repo + all its workspaces" path.** We chose to BLOCK deletion when
   workspaces exist. Offer an explicit opt-in cascade ("Delete repo and its 3
   workspaces") that loops `workspace:delete --force` then removes the repo —
   so the user isn't forced to delete each workspace by hand.
3. **Open worktree externally.** Per-workspace actions: "Open in VS Code",
   "Open in file manager", "Copy path". Pure shell-out, no new storage.
4. **Persist UI state across restarts.** `ui-store` (sidebar collapsed, active
   tab) and the active workspace reset every launch. Now that we have the
   generic `app_settings` table, persist last-active workspace + sidebar state.
5. **File explorer quality of life.** Currently directory-listing only. Add:
   click a file to open it (read-only preview or in the diff/Monaco pane),
   manual refresh, and respect `.gitignore`/hide `node_modules` & `.git`.

## B. Settings page expansion (the page now exists — cheap to extend)

6. **Configurable Claude binary / launch command.** Today the Claude terminal
   presumably assumes `claude` on PATH (SetupBanner checks install). Let users
   point at a custom path or pass default flags.
7. **Default base branch override.** `handleWorkspaceCreate` uses current HEAD
   as base. Allow a per-repo or global default (e.g. always branch from
   `main`).
8. **Theme / appearance.** Light/dark/system toggle persisted in `app_settings`.
9. **Worktree naming scheme.** We now use `<root>/<repo>/<branch>`; let the
   user pick the template (some prefer flat `<root>/<repo>-<branch>`).

## C. Reliability / correctness

10. **Fix the axe-core E2E a11y harness.** All `assertA11y` steps fail
    environment-wide (`Target.createTarget: Not supported`). It's pre-existing,
    but it means a11y regressions currently go uncaught. Worth a focused fix or
    an alternative in-process axe run.
11. **Orphaned-worktree reconciliation.** If a worktree is deleted on disk
    outside the app, the DB row lingers. Add a startup reconcile / "prune
    missing" action. Also detect/repair when `git worktree` and the DB disagree.
12. **Graceful handling of a missing/moved repo path.** If a registered repo's
    `absolutePath` no longer exists, surface it (badge + re-locate action)
    rather than failing operations silently.

## D. Performance / scale

13. **Lazy PR fetching.** `WorkspaceList` fires `pr.fetch` for every workspace
    on mount and re-runs whenever the id set changes. With many workspaces this
    is N concurrent `gh` calls; consider batching/debouncing or fetch-on-visible.
14. **File tree virtualization.** Large directories render every node; virtualize
    for big repos (ties into SC perf goals in the plan).

## E. Testing / DX

15. **E2E coverage for the new flows.** Add Playwright specs for: add/delete
    repository from the unified tab, the HAS_WORKSPACES block, and changing the
    worktree folder via Settings then creating a workspace under it.
16. **Settings migration/round-trip test.** Already have unit tests; add an
    integration test that writes a setting, restarts the DB, and reads it back.

---

### Suggested first slice (my recommendation)
1, 2, 3 (workflow wins that finish the repo-management story we just touched),
then 10 (so a11y is actually enforced going forward). Items 4 and 6–8 are quick
follow-ons now that the Settings page + `app_settings` table exist.
