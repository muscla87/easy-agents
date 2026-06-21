# Quickstart & Validation: Auto-Generated Workspace Title

Validates the feature end-to-end per Constitution VI — green tests are necessary but
not sufficient; the running app must show titles in both the dev run and the packaged
build. Details live in [plan.md](./plan.md), [data-model.md](./data-model.md), and
[contracts/title-generation.md](./contracts/title-generation.md).

## Prerequisites
- Node 20, repo installed (`npm install`).
- **Claude Code CLI authenticated locally** (`claude` on PATH, logged in) — the
  feature uses it headless with **no API key**.
- Native modules built for the right runtime: `npm run rebuild:electron` for app
  runs; `npm run rebuild:node` (done by `test:integration`) for integration tests.

## Automated checks
```bash
npm run typecheck
npm run lint
npm test                     # unit: locator, reader, summarizer (churn echo test), debounce, DAO title
npm run test:integration     # real migration 004 + real spawn pipeline with a stub `claude`
npm run test:e2e             # sidebar shows a generated title
```
Expected: all green. Per Constitution II, each test is written **failing first**.
The integration suite MUST exercise the real boot/migration path (no stubbed
`initDatabase`/migrations) and the real `child_process` spawn path (stub the `claude`
binary, not the spawn wiring).

## Manual validation — dev run (Story 1: see what a workspace is doing)
1. `npm start`.
2. Boot must be **clean**: zero unhandled errors in the main log / renderer console.
3. Add a repo, create a workspace → sidebar shows it by its **branch name** only,
   **no title** yet (FR-010).
4. Open the workspace, start the **Claude** session, give it a clear task
   (e.g. "fix the login redirect loop"). Let it work.
5. Within a few seconds of output settling (8 s debounce), a concise title
   (≈"Fix login redirect loop") appears **beside** the branch name; the branch name
   is unchanged (FR-001/FR-002).
6. Restart the app → the title is still there without regenerating (FR-003).

## Manual validation — Story 2: tracks work without churn
1. With a title set, continue the session with minor follow-up activity → the title
   does **not** change (no flicker) (SC-003/FR-007).
2. Steer the session to a clearly different task → after the debounce, the title
   updates to the new focus (FR-007).

## Manual validation — failure & edge paths
- **Claude unavailable**: temporarily make `claude` unresolvable (rename/remove from
  PATH) and trigger activity → workspace keeps showing its branch name, app stays
  fully usable, failure is logged (not an empty catch), nothing crashes
  (FR-009/SC-005).
- **No task content yet**: a freshly created workspace with no real Claude activity
  shows no title (FR-010).
- **Non-interference**: while a title generates, the developer's interactive Claude
  session continues uninterrupted — same conversation, no injected input (FR-008).

## Manual validation — Story 3: global settings toggle
1. `npm start`.
2. Open the settings panel → confirm the **"Auto-generate workspace titles"** toggle is
   visible and **on** by default (FR-013).
3. **Disable** the toggle.
4. Open a workspace, start the Claude session, give it a clear task.
5. Wait for output to settle (>8 s) → confirm **no title appears** in the sidebar and
   no headless `claude` process is spawned (check Task Manager / Activity Monitor)
   (FR-012/SC-007).
6. **Re-enable** the toggle (no restart required).
7. Trigger further Claude session activity → confirm title generation **resumes** within
   ~8 s of output settling (SC-007).
8. Restart the app → confirm the toggle returns to its last-set state (FR-014).
9. Disable the toggle on a workspace that already has a title → confirm the title
   **disappears from the sidebar** but is not deleted (re-enable and confirm it
   reappears without regenerating) (FR-013).

## Manual validation — packaged build (Constitution VI)
1. `npm run package`.
2. Launch the packaged app and repeat the Story 1 happy path.
3. Confirm migration `004` applied (workspace titles persist) and the headless
   `claude` spawn works from the packaged artifact (PATH resolution, not a bundled
   path) — verifying runtime behavior in the **packaged** output, not just source.

## Done when
- All automated checks pass AND the Story 1/2/3 happy paths + the claude-unavailable
  fallback + the settings toggle scenarios are observed working in **both** the dev
  run and the packaged build, with zero unhandled startup errors.
