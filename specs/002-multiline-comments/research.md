# Phase 0 Research: Multi-Line Review Comments

All clarifications were resolved in the spec's two `/speckit-clarify` sessions
(2026-06-21); no `NEEDS CLARIFICATION` markers remain. This document records the
design decisions those answers imply for implementation.

## Decision 1 — Line-reference model: side-tagged endpoints

**Decision**: Represent a comment's location as two endpoints, each a `(line, side)`
pair: `startLine` + `startSide` and `endLine` + `endSide`, where `side ∈ {'old',
'new'}`. A single-line comment has `startLine === endLine` and `startSide ===
endSide`. `side = 'new'` for added/context rows (new-file numbering); `side = 'old'`
for deleted rows (old-file numbering) — matching the existing `commentLineFor`
convention (`newLineNo ?? oldLineNo`).

**Rationale**: A unified-diff hunk advances old-file and new-file line counters
independently, so a single integer cannot identify a row when a range spans deleted
and added lines. FR-012 mandates persisting line **and** side per endpoint. Two
`(line, side)` keys let the renderer re-anchor the exact start/end rows on reload by
walking the recomputed hunk rows.

**Alternatives considered**:
- *Single `lineNumber` + length* — cannot disambiguate old vs new numbering across a
  mixed-type range; rejected (the exact bug the spec's clarification closes).
- *Hunk-relative row indices* — compact, but brittle when the diff recomputes and
  fragile to read/debug; `(line, side)` is human-meaningful and matches today's data.

## Decision 2 — Range extent constrained to a single hunk

**Decision**: A selection's start and end MUST lie in the same hunk. Shift-clicking a
row in a different hunk (or across the `@@` header / collapsed gap) is rejected; the
covered span is every displayed row between start and end inclusive, of any type.

**Rationale**: Clarification "Single hunk only". Hunks are separated by undisplayed
lines; a cross-hunk range would silently cover lines the reviewer never saw and break
the "contiguous as presented" guarantee. Single-hunk keeps selection validation and
the Claude reference unambiguous.

**Alternatives considered**: *Allow cross-hunk spans* — rejected per clarification
(references unseen lines, complicates display and context).

## Decision 3 — Selection interaction (Shift-click + keyboard)

**Decision**: Click a start row to open the comment form anchored to a single line
(unchanged behavior). Shift-click another row **in the same hunk** to extend the
selection to a range; the form then applies to the span. Keyboard parity:
Shift+Arrow moves the active endpoint, Shift+Enter/Space extends. Normalization
(FR-004) happens at selection time by display-row order: the earlier displayed row
becomes the start regardless of click order.

**Rationale**: Matches GitHub's familiar model and the existing click-to-comment
affordance in `DiffPanel`; degenerate single click is preserved (US2). Keyboard
operability satisfies Constitution IV / WCAG 2.1 AA. Normalizing by row order (not
by raw line number) is correct even when start/end sides differ.

**Alternatives considered**: *Click-drag* — hard to make keyboard-accessible;
*click-start/click-end* — collides with the existing single-click-opens-form. Both
rejected in clarification.

## Decision 4 — In-progress selection cleared on diff auto-refresh

**Decision**: The 500ms-debounced `diff:changed` refresh in `DiffPanel` clears any
unsubmitted range selection (resets `activeLine`/selection state), equivalent to
cancel. The reviewer re-selects against the fresh diff.

**Rationale**: Clarification "Clear the selection". Underlying lines may have shifted;
preserving a stale anchor risks attaching the comment to the wrong code. Simplest and
safest; mirrors the existing cancel path.

**Alternatives considered**: *Preserve if lines still exist* (reconciliation cost,
ambiguous when lines moved) and *suppress refresh while selecting* (shows stale diff)
— both rejected.

## Decision 5 — Schema migration via table rebuild (`002`)

**Decision**: Add migration `002-multiline-comments.sql` that rebuilds
`review_comments` with `start_line`, `start_side`, `end_line`, `end_side` (NOT NULL,
CHECK `side IN ('old','new')`, CHECK `end_line >= start_line` when sides match) and
drops the old `line_number` column. Backfill existing rows:
`start_line = end_line = line_number`, `start_side = end_side = 'new'`. The migration
runner applies it in order (filename prefix `002`) inside a transaction and records
it in `schema_migrations`.

**Rationale**: SQLite cannot drop a column or alter a CHECK in place pre-3.35 in a
portable way, so a `CREATE new → INSERT…SELECT → DROP old → RENAME` rebuild (all
inside the runner's per-migration transaction) is the clean, atomic approach.
Defaulting legacy `side` to `'new'` is correct for the common case (legacy comments
used `newLineNo ?? oldLineNo`, preferring new-file numbers); documented as an
accepted approximation for the rare legacy deleted-line comment. Preserving the data
satisfies FR-009 / SC-002 (no migration loss).

**Alternatives considered**: *`ALTER TABLE ADD COLUMN` only, keep `line_number`* —
leaves a redundant NOT-NULL legacy column that every insert must keep in sync;
rejected as messier than a one-time rebuild. Asset loading via `import.meta.glob`
already proven in `database.ts` (works in dev and packaged asar) — no research needed.

## Decision 6 — Line-reference rendering (history + Claude context)

**Decision**: A single helper produces the canonical reference string used in the
diff label, `CommentHistory`, and the Claude context block:
- single line (`start === end`, same side): `` `path:L<line>` ``
- range: `` `path:L<startLine>-L<endLine>` `` using each endpoint's own number.

Used in `formatCommentBlock` (Claude prompt) and the history `__location` line so all
three surfaces are identical (SC-003).

**Rationale**: FR-006/FR-007/FR-008 require one consistent representation across diff,
history, and Claude context. Centralizing the formatter prevents drift. The `L`
prefix disambiguates from the file path's own colons.

**Alternatives considered**: Per-surface ad-hoc strings (drift risk) — rejected.
Encoding side into the label (e.g. `old:5-new:8`) — noisy for the common
same-side range; deferred unless a real mixed-side range proves confusing in testing.
