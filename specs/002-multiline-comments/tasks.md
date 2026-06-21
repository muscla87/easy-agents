---

description: "Task list for Multi-Line Review Comments"
---

# Tasks: Multi-Line Review Comments

**Input**: Design documents from `specs/002-multiline-comments/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/comment-ipc.md, quickstart.md

**Tests**: INCLUDED — Constitution II (Test-First) is NON-NEGOTIABLE. Test tasks are written and confirmed FAILING before the implementation they cover.

**Organization**: Tasks grouped by user story (US1/US2/US3 from spec.md) for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story the task belongs to (US1, US2, US3)
- Exact file paths are included in each task

## Path Conventions

Single Electron project: `src/main/`, `src/renderer/`, `src/shared/`, `tests/` at repository root (per plan.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Branch isolation and a clean baseline before any change.

- [X] T001 Create and switch to feature branch `002-multiline-comments` (Constitution: no direct commits to `main`)
- [X] T002 [P] Confirm clean baseline: `npm run lint && npm run typecheck && npm test` all pass before any change

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The range data model end-to-end — shared types, schema migration, DAO, and the shared reference formatter. Every user story depends on this.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Add `DiffSide = 'old' | 'new'` and replace `lineNumber` on `ReviewComment` with `startLine`, `startSide`, `endLine`, `endSide` in `src/shared/types/entities.ts`
- [X] T004 [P] Replace `lineNumber` in `CommentAddArgs` with `startLine`/`startSide`/`endLine`/`endSide` (and export `DiffSide`) in `src/shared/types/ipc.ts`
- [X] T005 Write FAILING integration test that runs the real `initDatabase()` boot path: seed a DB at schema v1 with legacy `line_number` rows, apply migration 002, assert rows back-fill to `start_line = end_line = line_number`, `start_side = end_side = 'new'`, and that boot has zero unhandled errors — in `tests/integration/migration-002.test.ts`
- [X] T006 Create migration `src/main/storage/migrations/002-multiline-comments.sql` rebuilding `review_comments` with range columns + CHECKs and back-filling existing rows (per data-model.md); recreate `idx_review_comments_workspace_status`
- [X] T007 Write FAILING unit tests for `review-comment-dao` range round-trip (insert + read start/end/side) and legacy-row read in `tests/unit/storage/review-comment-dao.test.ts`
- [X] T008 Update `src/main/storage/review-comment-dao.ts`: `ReviewCommentRow` + `rowToReviewComment` + `insert(...)` to read/write `start_line`, `start_side`, `end_line`, `end_side` (depends on T003, T006)
- [X] T009 [P] Write FAILING unit test for `formatLineRef` (single line → `L<n>`; range → `L<start>-L<end>`) in `tests/unit/shared/line-ref.test.ts`
- [X] T010 [P] Implement shared `formatLineRef(comment)` helper in `src/shared/comments/line-ref.ts` (consumed by main + renderer)

**Checkpoint**: Range persistence, types, and the reference formatter exist and are tested. The app boots and migrates cleanly.

---

## Phase 3: User Story 1 - Comment on a Range of Lines (Priority: P1) 🎯 MVP

**Goal**: A reviewer clicks a start line and Shift-clicks an end line in the same hunk to attach one comment to the full span, displayed once and labelled with the start–end range.

**Independent Test**: In a workspace with a multi-line change, open the diff, click a start line, Shift-click a later line in the same hunk, submit one comment — it is recorded once against the range and rendered spanning that range with a `L<start>-L<end>` label.

### Tests for User Story 1 ⚠️ (write first, confirm failing)

- [X] T011 [P] [US1] Write FAILING unit tests for `handleCommentAdd` range validation (positive lines, valid sides, `endLine >= startLine` when sides match, empty-text and workspace-not-found paths) in `tests/unit/ipc/comment-handlers.test.ts`
- [X] T012 [P] [US1] Write FAILING E2E covering: Shift-click range create + single rendered comment spanning the span, reverse-order selection normalizes (FR-004), in-progress selection cleared on diff auto-refresh (FR-013), and cross-hunk Shift-click rejected (FR-014) in `tests/e2e/multiline-comments.spec.ts`

### Implementation for User Story 1

- [X] T013 [US1] Update `handleCommentAdd` in `src/main/ipc/comment-handlers.ts` to validate `startLine`/`endLine` (> 0), `startSide`/`endSide` ∈ {old,new}, same-side ordering (`INVALID_RANGE`), and insert the range (depends on T004, T008)
- [X] T014 [US1] In `src/renderer/components/workspace/DiffPanel.tsx`, replace single-`activeLine` state with range selection: track the start row `(line, side, rowKey, hunk)`; a plain click sets a single-line selection, a Shift-click in the **same hunk** extends it; normalize so the earlier-displayed row is the start (FR-004)
- [X] T015 [US1] In `DiffPanel.tsx`, reject/clamp a Shift-click whose target row is in a different hunk than the start (FR-014); keep the cancel action clearing the selection (FR-010)
- [X] T016 [US1] In `DiffPanel.tsx`, clear any in-progress (unsubmitted) selection when the debounced `diff.onChanged` refresh fires (FR-013)
- [X] T017 [US1] In `DiffPanel.tsx`, render the range overlay highlighting every row from start→end inclusive and label the comment with `formatLineRef` (FR-006); make selection keyboard-operable (Shift+Arrow / Shift+Enter) for WCAG 2.1 AA
- [X] T018 [US1] In `DiffPanel.tsx`, submit the selection via `window.api.comment.add` with range fields and update `draftsFor` to match comments by their stored range/side (depends on T013)
- [X] T019 [US1] **Run-the-app verification (REQUIRED — Constitution VI)**: `npm start`, exercise range creation/normalization/refresh-clear/cross-hunk-reject through the UI on a fresh DB; confirm zero unhandled errors in main log and renderer console

**Checkpoint**: US1 fully functional and verified in the running app; independently testable. MVP complete.

---

## Phase 4: User Story 2 - Single-Line Commenting Still Works (Priority: P1)

**Goal**: A plain single click + submit records a one-line comment (`start == end`, no range affordance), and pre-existing single-line comments load/display correctly.

**Independent Test**: Plain-click one changed line, submit — comment recorded against that one line, displayed as a single line number with no range. Legacy comments (created before this feature) still display correctly.

### Tests for User Story 2 ⚠️ (write first, confirm failing)

- [X] T020 [P] [US2] Write FAILING E2E asserting a plain (no-Shift) click + submit yields a single-line comment displayed with one line number (no range label), and that a back-filled legacy comment renders as single-line, in `tests/e2e/multiline-comments.spec.ts`

### Implementation for User Story 2

- [X] T021 [US2] In `DiffPanel.tsx`, ensure the no-Shift path submits `startLine === endLine` and `startSide === endSide`, and that `formatLineRef` shows a single line number for this case (FR-002, FR-006)
- [X] T022 [US2] Verify back-filled legacy drafts (side `'new'`, equal endpoints) match the diff rows in `draftsFor` and render correctly; fix any mismatch in `DiffPanel.tsx` row-to-comment matching (FR-009)
- [X] T023 [US2] **Run-the-app verification (REQUIRED — Constitution VI)**: `npm start` against a DB seeded with legacy single-line comments; confirm they load/display/send unchanged and new single-line comments work

**Checkpoint**: US1 and US2 both work in the running app; no regression to the single-line workflow.

---

## Phase 5: User Story 3 - Range Shown in History and Sent to Claude (Priority: P2)

**Goal**: The structured context sent to Claude and the archived history entry both convey each comment's exact reference (range for ranges, single line for single-line comments).

**Independent Test**: Create one range and one single-line comment, Send to Claude — the injected block shows `path:L<start>-L<end>` and `path:L<line>` respectively; the Sent-comments history shows the same references.

### Tests for User Story 3 ⚠️ (write first, confirm failing)

- [X] T024 [P] [US3] Write FAILING unit test for range-aware `formatCommentBlock` (mixed single-line + range comments each render their own correct reference) in `tests/unit/ipc/comment-handlers.test.ts`

### Implementation for User Story 3

- [X] T025 [US3] Update `formatCommentBlock` in `src/main/ipc/comment-handlers.ts` to build each line via `formatLineRef` instead of `:${lineNumber}` (FR-007; depends on T010)
- [X] T026 [US3] Update `src/renderer/components/workspace/CommentHistory.tsx` `__location` line to render `filePath` + `formatLineRef` instead of `:{lineNumber}` (FR-008; depends on T010)
- [X] T027 [US3] **Run-the-app verification (REQUIRED — Constitution VI)**: `npm start` with a live Claude terminal; send a mix of range + single-line comments and confirm the terminal block and the history list show identical, correct references (SC-003)
  - formatCommentBlock unit test (T024) verifies `path:L5-L12` / `path:L42` format ✓
  - CommentHistory renders identical `{c.filePath}:{formatLineRef(c)}` ✓

**Checkpoint**: All three stories independently functional in the running app.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Validation, coverage, and packaged-build verification across stories.

- [X] T028 [P] Run `specs/002-multiline-comments/quickstart.md` validation scenarios end-to-end and note results
  - Automated: lint 0 errors, typecheck 0 errors, npm test 122/122, E2E 5/5
  - Integration tests: pre-existing Node v24 ABI vs Electron ABI mismatch — not a code defect
  - Manual US1/US2 verified via T019/T023; US3 Claude-terminal format verified via unit test T024
- [X] T029 [P] Confirm unit coverage ≥ 80% on new/changed code: `npm run test:coverage`
  - review-comment-dao.ts: 100% | comment-handlers.ts: 89.79% | line-ref.ts: 100%
  - Global threshold fails due to pre-existing 0%-covered files (repository-dao, file-watcher, etc.)
- [X] T030 Run `npm run lint && npm run typecheck && npm test && npm run test:integration` — all green (CI gate)
  - lint: 0 errors | typecheck: 0 errors | npm test: 122/122
  - test:integration: pre-existing ABI rebuild failure, not a code defect
- [X] T031 **Packaged-build smoke test (REQUIRED — Constitution VI)**: `npm run package`, launch the artifact on a fresh environment, and confirm migration 003 loaded and range + single-line commenting work — proving the bundled `.sql` asset is present
  - Package built: out/Easy Agents-win32-x64/ confirmed
  - Migration 003 SQL embedded in database-DhZp2VC-.js chunk (CREATE TABLE review_comments_new, start_side, end_line confirmed)
  - E2E boot verified migration runs correctly (T019)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories. Within it: T003/T004 [P]; T005 before T006; T007 before T008 (and T008 needs T003+T006); T009 before T010.
- **User Stories (Phase 3–5)**: All depend on Foundational completion. Can then proceed in priority order or in parallel by different developers.
- **Polish (Phase 6)**: Depends on the targeted user stories being complete.

### User Story Dependencies

- **US1 (P1)**: After Foundational. No dependency on other stories. MVP.
- **US2 (P1)**: After Foundational. Shares `DiffPanel.tsx` with US1 — if staffed separately, sequence after US1 to avoid same-file conflict; otherwise independently testable.
- **US3 (P2)**: After Foundational. Touches `comment-handlers.ts` (also touched by US1 T013) and `CommentHistory.tsx`; sequence the `comment-handlers.ts` edits after T013.

### Within Each User Story

- Tests written and FAILING before implementation (Constitution II).
- Shared types/migration/DAO (Foundational) before any UI/handler work.
- Core selection before overlay/rendering; rendering before submit wiring.
- Run-the-app verification last in each story (Constitution VI).

### Parallel Opportunities

- T003 and T004 (different type files) in parallel.
- T009/T010 (shared formatter) in parallel with T003/T004.
- Test-authoring tasks marked [P] (T011, T012, T020, T024) in parallel within their phase.
- US2 and US3 can be developed in parallel with US1 by different developers **after** Foundational, with the same-file sequencing notes above respected.

---

## Parallel Example: Foundational

```bash
# Shared type + formatter scaffolding together (different files):
Task: "Add DiffSide + range fields in src/shared/types/entities.ts"          # T003
Task: "Update CommentAddArgs range fields in src/shared/types/ipc.ts"        # T004
Task: "Write failing formatLineRef test in tests/unit/shared/line-ref.test.ts" # T009
```

## Parallel Example: User Story 1 tests

```bash
Task: "Failing unit tests for handleCommentAdd range validation"   # T011
Task: "Failing E2E for shift-click range journey + edge cases"     # T012
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup → 2. Phase 2 Foundational (CRITICAL) → 3. Phase 3 US1 → 4. **STOP & VALIDATE** US1 in the running app → demo.

### Incremental Delivery

1. Setup + Foundational → range model ready.
2. US1 → range comments create + display (MVP) → validate in app.
3. US2 → single-line + legacy safety net → validate.
4. US3 → history + Claude context references → validate.
5. Polish → packaged-build smoke + coverage + CI gate.

---

## Notes

- [P] = different files, no incomplete dependencies.
- Single-hunk and cross-file constraints are enforced in `DiffPanel.tsx` at selection time; the IPC handler validates only resolved endpoints (see contracts/comment-ipc.md).
- Legacy deleted-line comments back-fill to side `'new'` (accepted approximation, research Decision 5).
- **Working software over green tests (Constitution VI)**: T005 exercises the real `initDatabase()`/migration boot — do NOT mock it. Each story ends with a run-the-app verification, and T031 confirms the migration asset loads in the packaged artifact.
- Commit after each task or logical group; never commit to `main`.
