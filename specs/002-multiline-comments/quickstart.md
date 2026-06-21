# Quickstart: Validating Multi-Line Review Comments

Run guide proving the feature works end-to-end. See [data-model.md](data-model.md)
and [contracts/comment-ipc.md](contracts/comment-ipc.md) for field/contract details.

## Prerequisites

- Repo deps installed (`npm install`) and native modules built for the target
  (`npm run rebuild:electron` for the app; `npm run rebuild:node` before
  `test:integration`). See the team's native-module verification note.
- A registered repository with a workspace that has a multi-line uncommitted change
  (so the diff shows a hunk with several consecutive changed lines).

## Automated checks

| Layer | Command | Must show |
|---|---|---|
| Lint / types | `npm run lint && npm run typecheck` | 0 errors |
| Unit | `npm test` | DAO range round-trip, IPC validation, `formatLineRef`, range-aware `formatCommentBlock` all green |
| Integration | `npm run test:integration` | Migration 002 applies on a **seeded legacy** DB (rows with old `line_number`) and back-fills `start=end`, side `'new'`; real `initDatabase()` boot path exercised |
| E2E | `npm run test:e2e` | Range journey + cross-hunk rejection + a11y (axe) pass |

## Manual validation (Constitution VI — run the real app)

Run **both** the dev build and the packaged build; the migration must load in each.

### Dev run

1. `npm start`.
2. Confirm clean boot: no unhandled errors in the main-process log or renderer
   console, and the workspace's existing (legacy) single-line comments still display
   correctly with a single line number (FR-009 / SC-002).

### Story 1 — Range comment (P1)

1. Open the diff panel on the multi-line change.
2. Click the first changed line, then **Shift-click** a later line in the **same
   hunk**. Expect the rows from start→end inclusive to be visibly selected.
3. Type a comment, submit. Expect: one comment recorded, displayed once, anchored to
   the full span and labelled `L<start>-L<end>` (FR-001, FR-006).
4. Shift-click an end line **earlier** than the start → range normalizes (smaller
   line is start) (FR-004).
5. Begin a selection, then trigger a file change so the diff auto-refreshes → the
   in-progress selection clears; no comment recorded (FR-013).
6. Shift-click into a **different hunk** → rejected/clamped; no cross-hunk range
   (FR-014).

### Story 2 — Single-line still works (P1)

1. Plain-click one changed line (no Shift), submit. Expect a single-line comment with
   one line number and no range affordance (FR-002, FR-006).

### Story 3 — History + Claude context (P2)

1. With a live Claude terminal for the workspace, create one range comment and one
   single-line comment, then **Send to Claude**.
2. In the terminal, confirm the injected block lists each comment with the correct
   reference — `path:L<start>-L<end>` for the range, `path:L<line>` for the single
   line (FR-007, US3 scenario 3).
3. Open **Sent comments** history → archived entries show the same references
   (FR-008, SC-003).

### Performance (SC-005)

During steps above, selection extension and comment submission should feel
instantaneous — visible UI update within ~250ms (the E2E run asserts p95).

### Packaged run

1. `npm run package`.
2. Launch the packaged artifact, repeat Story 1 step 1–3, and confirm the migration
   loaded (no "table … has no column start_line" error) — proving the bundled `.sql`
   asset is present in the asar (Constitution VI).
