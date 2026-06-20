# Quickstart Validation Guide: Agent Workspace Manager

**Phase 1 output** | **Date**: 2026-06-19

This guide documents the runnable validation scenarios that prove each user story
works end-to-end. Use this alongside the [spec](spec.md), [data model](data-model.md),
and [IPC contracts](contracts/) during development and PR review.

---

## Prerequisites

Before running any scenario, ensure:

1. **Node.js 20+** installed (`node --version`)
2. **Git** installed and on PATH (`git --version`)
3. **Claude Code** installed and on PATH (`claude --version`)
4. **gh CLI** installed and authenticated (`gh auth status`)
5. A local git repository available at a known path (used as test repo)
6. App built in development mode: `npm run start` from the project root

---

## Scenario 1 — Register a Repository (US1, P1)

**Goal**: Verify repository registration works correctly.

**Steps**:
1. Launch the app (`npm run start`).
2. Click "Add Repository" (or equivalent button in the sidebar).
3. Enter the path to a valid local git repository. Confirm.
4. **Expected**: Repository appears in the sidebar list with its folder name as the display name.
5. Attempt to register the same path again.
6. **Expected**: App shows "Already registered" message; no duplicate entry added.
7. Attempt to register a path that is not a git repository (e.g., an empty folder).
8. **Expected**: App shows a clear error: "Not a valid git repository."

**Pass criteria**: Steps 4, 6, 8 all match expected outcomes.

---

## Scenario 2 — Create a Workspace (US2, P1)

**Prerequisites**: At least one repository registered (Scenario 1 passed).

**Steps**:
1. In the Workspaces sidebar, find the registered repository node (repositories are
   the collapsible parents of the workspace tree).
2. Click the "+" (New workspace) control on that repository node.
3. **Expected**: A dialog appears with a pre-filled funny branch name (e.g., `cosmic-badger`).
4. Accept the generated name. Confirm creation.
5. **Expected**: New workspace appears nested under its repository in the sidebar tree,
   showing the branch name and a color-coded status icon (grey = "Started").
6. Open the workspace.
7. **Expected**: Workspace view shows three panels: embedded Claude terminal (active),
   file explorer (tree of worktree directory), and diff panel (showing "nothing to review").
8. Create a second workspace from the same repo; this time override the branch name
   with `my-custom-branch`.
9. **Expected**: Workspace created with branch name `my-custom-branch`.
10. Attempt to create a workspace using a branch name that already exists in the repo.
11. **Expected**: App warns of the conflict and prompts for a different name; does not create the workspace.

**Pass criteria**: Steps 5, 7, 9, 11 all match expected outcomes.

---

## Scenario 3 — Work in a Workspace (US3, P1)

**Prerequisites**: At least one workspace exists and is open (Scenario 2 passed).

**Steps**:
1. Open a workspace. Verify the Claude terminal is visible and interactive.
2. Type `pwd` in the Claude terminal and press Enter.
3. **Expected**: Output shows the worktree path (not the original repo path).
4. Browse the file explorer — expand a directory.
5. **Expected**: Directory expands to show its contents; files are listed correctly.
6. Click "Open Terminal" (plain terminal button).
7. **Expected**: A new terminal tab/panel opens with a plain shell; `pwd` shows the worktree path.
8. To test the missing-tool prompt: temporarily rename the `claude` binary on PATH,
   then close and reopen the workspace.
9. **Expected**: Terminal panel shows "Claude Code not found — please install it" message
   with a setup link; other workspace features remain accessible.
10. Restore the `claude` binary.

**Pass criteria**: Steps 3, 5, 7, 9 all match expected outcomes.

---

## Scenario 4 — Review Pending Changes (US4, P2)

**Prerequisites**: A workspace is open (Scenario 3 passed).

**Steps**:
1. In the open workspace's plain terminal (or externally), create a file change:
   ```
   echo "// test change" >> some-existing-file.ts
   ```
2. Wait up to 5 seconds and observe the diff panel.
3. **Expected (SC-004)**: Diff panel refreshes and shows the changed file with the added line highlighted.
4. Verify the diff panel is in "Uncommitted" mode (default). Toggle to "Branch Diff".
5. **Expected**: Branch diff view shows all changes on this branch since it was created.
6. Switch back to "Uncommitted" view. Click on the changed line in the diff.
7. Type a comment: "This line needs a JSDoc comment." Submit.
8. **Expected**: Comment appears as an overlay on the changed line in the diff panel.
9. Click "Send to Claude".
10. **Expected (SC-003)**: Within 3 seconds, the Claude terminal receives a structured
    prompt block listing the file, line, and comment text. The comment disappears from
    the diff overlay.
11. Open the "Comment History" panel.
12. **Expected**: The sent comment appears in the history, marked as sent with a timestamp.

**Pass criteria**: Steps 3, 5, 8, 10, 12 all match expected outcomes.

---

## Scenario 5 — Manage Workspace Lifecycle (US5, P2)

**Prerequisites**: At least two workspaces exist.

**Steps**:
1. On a workspace entry, click its color-coded status icon and pick "Waiting For
   Review" from the dropdown.
2. **Expected**: The status icon's color updates immediately (e.g. to the "waiting"
   color) in the tree.
3. Close and reopen the app.
4. **Expected**: Status is still "Waiting For Review" (persisted via SQLite).
5. Change the status back to "In Progress" via the same icon dropdown (verify free reversal works).
6. **Expected**: Status updates to "In Progress" with no error.
7. If the repo has a real GitHub remote with a PR open for the workspace branch:
   verify the PR number, title, and link appear in the workspace list entry.
8. Hover a workspace with no uncommitted changes; click the delete icon that appears. Confirm.
9. **Expected**: Workspace removed from list; worktree directory deleted from disk.
10. Make a file change in a second workspace's worktree. Hover it and click its delete icon.
11. **Expected**: App shows a warning: "This workspace has N file(s) with uncommitted
    changes. Deleting will permanently discard them. Confirm?"
12. Cancel. Verify the workspace is still present.
13. Confirm deletion.
14. **Expected**: Workspace deleted, worktree removed.

**Pass criteria**: Steps 2, 4, 6, 9, 11, 12, 14 all match expected outcomes.

---

## Scenario 6 — Workspace Switch Performance (SC-002)

**Prerequisites**: Two or more workspaces are open with active Claude sessions.

**Steps**:
1. Open Workspace A. Type something in the Claude terminal; scroll up in the history.
2. Click Workspace B in the sidebar. Note the time.
3. **Expected**: Workspace B's terminal and diff panel are visible within 2 seconds.
4. Click back to Workspace A.
5. **Expected**: Workspace A's terminal shows the same scroll position and history
   as before (session state preserved).

**Pass criteria**: Switch completes within 2 seconds; terminal state not lost.

---

## Scenario 7 — App Restart Session Recovery

**Prerequisites**: At least one workspace with a prior Claude session.

**Steps**:
1. Open a workspace. Type several commands in the Claude terminal. Note the output.
2. Close the app completely.
3. Relaunch the app.
4. **Expected**: Workspace list shows all workspaces in their last-known status.
   No terminals are auto-started.
5. Click to open the workspace from step 1.
6. **Expected**: The workspace view shows previous session output as read-only history
   (greyed out or otherwise distinguished), followed by a fresh Claude terminal prompt.

**Pass criteria**: Steps 4 and 6 match expected outcomes.

---

## Scenario 8 — gh CLI Not Available

**Prerequisites**: `gh` CLI is not installed or not authenticated on the test machine
(or test with a mock that returns auth failure).

**Steps**:
1. Launch the app.
2. **Expected**: A banner or prompt is shown explaining that `gh` CLI must be set up
   to enable PR tracking; all other features (workspace creation, terminal, diff) are
   fully functional.
3. Verify the workspace list shows workspaces without PR data, not an error state.

**Pass criteria**: Step 2 and 3 match expected outcomes.

---

## Performance Assertions (CI-enforceable)

The following thresholds are validated by Playwright E2E tests with timing assertions:

| Assertion | Threshold | Test |
|---|---|---|
| Register repo + create workspace + open terminal | < 60s end-to-end | `e2e/onboarding.spec.ts` |
| Switch between two open workspaces | < 2s | `e2e/workspace-switch.spec.ts` |
| Comment appears in Claude terminal after "Send to Claude" | < 3s | `e2e/review-comment.spec.ts` |
| Diff panel refreshes after file save | < 5s | `e2e/diff-refresh.spec.ts` |
| App with 10 open workspaces — UI remains responsive | < 500ms input latency | `e2e/scale.spec.ts` |
