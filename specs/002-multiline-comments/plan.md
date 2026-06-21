# Implementation Plan: Multi-Line Review Comments

**Branch**: `002-multiline-comments` | **Date**: 2026-06-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-multiline-comments/spec.md`

## Summary

Extend the existing inline review-comment system so a single comment can apply to a
contiguous **range of lines** within one diff hunk instead of a single line. A
reviewer clicks a start line and Shift-clicks an end line; single-line commenting
(the degenerate `start == end` case) keeps working unchanged. Each endpoint is
persisted as a `(line, side)` pair — `side` distinguishing old-file (deleted) from
new-file (added/context) line numbers — so a range that spans mixed line types is
unambiguous on reload, in the diff display, in the archived history, and in the
structured context delivered to the Claude terminal. Delivery is a schema migration
(`002`) that rebuilds `review_comments` with range columns, a DAO/IPC contract
change, and DiffPanel + CommentHistory + send-to-Claude formatting updates.

## Technical Context

**Language/Version**: TypeScript 5.4 (strict mode)

**Primary Dependencies** (all already in the project — no new dependencies):
- Electron 30 (desktop shell; main + renderer processes)
- React 18 (renderer UI — `DiffPanel`, `CommentHistory`)
- better-sqlite3 9.x (local SQLite storage; migrations via `import.meta.glob`)
- node-pty 1.x (Claude terminal the structured context is written to)
- Zustand 4.x (renderer state — not central to this feature)
- Vitest (unit/integration), Playwright + `@axe-core/playwright` (E2E + a11y)

**Storage**: SQLite `review_comments` table; new migration
`src/main/storage/migrations/002-multiline-comments.sql` bundled via the existing
`import.meta.glob('./migrations/*.sql', { query: '?raw', eager: true })` mechanism.

**Testing**: Vitest (`npm test`) for DAO + IPC handler units and a migration/boot
integration test; Playwright (`npm run test:e2e`) for the range-selection journey;
axe for the WCAG check on the new keyboard interaction.

**Target Platform**: Windows 10+ and macOS 12+ desktop; packaged with Electron Forge
(Vite plugin, asar). Migration assets MUST load in both `npm start` and
`npm run package` output.

**Project Type**: Desktop application (Electron) — single project, main/renderer split.

**Performance Goals**: Range selection (incl. Shift-click extension) and comment
submission reflect in the UI within **250ms p95** for a typical workspace diff
(SC-005). No server round-trips; SQLite writes are synchronous and sub-millisecond.

**Constraints**:
- No new runtime dependency; reuse existing diff-row model in `DiffPanel`.
- WCAG 2.1 AA: range selection MUST be keyboard-operable (Shift+Arrow / Shift+Enter).
- Backward compatibility: pre-existing single-line comments MUST load, display, send,
  and archive correctly after migration (FR-009).
- A range is constrained to a single hunk (FR-014); cross-file and cross-hunk ranges
  are rejected.

**Scale/Scope**: Single-user desktop; tens of draft comments per workspace; ranges
bounded by one hunk. Trivial data volume.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Code Quality | ✅ PASS | Extends existing modules (DAO, comment-handlers, DiffPanel); no speculative abstraction; ESLint/Prettier/tsc strict enforced in CI. |
| II. Test-First (NON-NEGOTIABLE) | ✅ PASS | Tasks order tests first: DAO range round-trip, IPC validation, migration backfill, E2E Shift-click — all written failing before implementation. |
| III. Comprehensive Coverage | ✅ PASS | Unit (DAO + formatting helpers ≥ 80%), integration (real migration on a seeded legacy DB), E2E happy path + ≥1 failure path (cross-hunk rejected). |
| IV. UX Consistency | ✅ PASS | Reuses the existing inline-comment overlay and history list patterns; keyboard a11y preserved; range label is an additive, consistent affordance. |
| V. Performance by Design | ✅ PASS | SC-005 (250ms p95) defined and asserted in the E2E run; selection is pure client-side state. |
| VI. Working Software Every Iteration (NON-NEGOTIABLE) | ✅ PASS | Migration loaded via `import.meta.glob` (verified in dev + packaged); a boot/migration integration test exercises the real `initDatabase()` path against a legacy DB; story verified by launching the app and exercising range selection end-to-end. |

No constitution violations. Complexity Tracking section not required.

## Project Structure

### Documentation (this feature)

```text
specs/002-multiline-comments/
├── plan.md              # This file (/speckit-plan output)
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── comment-ipc.md   # Comment IPC handler contract (range-aware)
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root) — files this feature touches

```text
src/
├── main/
│   ├── storage/
│   │   ├── migrations/
│   │   │   └── 002-multiline-comments.sql   # NEW — rebuild review_comments with range cols
│   │   └── review-comment-dao.ts            # MODIFY — insert/read range + side fields
│   └── ipc/
│       └── comment-handlers.ts              # MODIFY — validate range; range-aware Claude context
├── renderer/
│   └── components/workspace/
│       ├── DiffPanel.tsx                     # MODIFY — Shift-click range selection + range overlay
│       └── CommentHistory.tsx                # MODIFY — render line reference (range/single)
└── shared/
    └── types/
        ├── entities.ts                       # MODIFY — ReviewComment: start/end line + side
        └── ipc.ts                            # MODIFY — CommentAddArgs range fields

tests/
├── unit/ipc/comment-handlers.test.ts         # MODIFY — range validation + formatting
├── unit/storage/review-comment-dao.test.ts   # NEW/MODIFY — range round-trip + legacy read
├── integration/                              # NEW — migration 002 backfill on seeded legacy DB
└── e2e/                                       # NEW — Shift-click range journey + cross-hunk reject
```

**Structure Decision**: No structural change to the existing single Electron project.
The feature is a vertical slice through the established layers — SQLite migration →
DAO → IPC handler → shared types → React renderer — reusing the diff-row model and
inline-overlay/history patterns already in place. A line reference is generalized
from a single `lineNumber` to a side-tagged `(startLine, startSide)`–`(endLine,
endSide)` span (single-line = equal endpoints).
