# Phase 1 Data Model: Multi-Line Review Comments

## Entity: ReviewComment (extended)

An inline annotation on a workspace diff, anchored to a contiguous range of lines
within a single file and a single hunk. Generalizes the prior single-`lineNumber`
model to a side-tagged range.

### Fields

| Field | Type | Notes |
|---|---|---|
| `id` | string (UUID) | Unchanged. Primary key. |
| `workspaceId` | string | Unchanged. FK → `workspaces(id)` ON DELETE CASCADE. |
| `filePath` | string | Unchanged. The single file the range belongs to. |
| `startLine` | integer > 0 | **New.** Line number of the range's first (earlier-displayed) row. |
| `startSide` | `'old' \| 'new'` | **New.** Numbering basis of `startLine` (old-file = deleted row; new-file = added/context row). |
| `endLine` | integer > 0 | **New.** Line number of the range's last row. |
| `endSide` | `'old' \| 'new'` | **New.** Numbering basis of `endLine`. |
| `commentText` | string (non-empty) | Unchanged. |
| `status` | `'Draft' \| 'Sent'` | Unchanged. |
| `createdAt` | string (ISO) | Unchanged. |
| `sentAt` | string (ISO) \| null | Unchanged. |

> The `lineNumber` field is **removed** and replaced by the four range fields. A
> single-line comment has `startLine === endLine` and `startSide === endSide`.

### Validation rules

- `startLine > 0` and `endLine > 0` (DB CHECK + IPC guard).
- `startSide`, `endSide` ∈ `{'old','new'}` (DB CHECK).
- When `startSide === endSide`: `endLine >= startLine` (DB CHECK). When sides differ,
  ordering is established by display-row order at selection time (renderer-normalized,
  FR-004) and not constrained by the DB.
- `commentText` trimmed non-empty (existing CHECK + handler guard).
- Range is single-file (`filePath` is one value) and single-hunk — the single-hunk
  constraint is enforced in the renderer at selection time (FR-014); the DB stores the
  resolved endpoints only.

### Derived: canonical line reference

`formatLineRef(c)` → used identically in the diff label, history, and Claude context:
- `startLine === endLine && startSide === endSide` → `L<startLine>`
- otherwise → `L<startLine>-L<endLine>`

## Migration 002 — `002-multiline-comments.sql`

Rebuild `review_comments` to carry the range, preserving all existing rows.

1. `CREATE TABLE review_comments_new` with columns above:
   `start_line INTEGER NOT NULL CHECK (start_line > 0)`,
   `start_side TEXT NOT NULL CHECK (start_side IN ('old','new'))`,
   `end_line INTEGER NOT NULL CHECK (end_line > 0)`,
   `end_side TEXT NOT NULL CHECK (end_side IN ('old','new'))`,
   `CHECK (start_side != end_side OR end_line >= start_line)`,
   plus unchanged `id`, `workspace_id` (FK CASCADE), `file_path`, `comment_text`
   (non-empty CHECK), `status`, `created_at`, `sent_at`.
2. `INSERT INTO review_comments_new SELECT id, workspace_id, file_path, line_number,
   'new', line_number, 'new', comment_text, status, created_at, sent_at FROM
   review_comments;` — backfill: `start_line = end_line = line_number`, sides `'new'`.
3. `DROP TABLE review_comments;`
4. `ALTER TABLE review_comments_new RENAME TO review_comments;`
5. Recreate index `idx_review_comments_workspace_status (workspace_id, status)`.

The migration runner (`database.ts`) executes this whole script in one transaction
and records version `2` in `schema_migrations`. Bundled via `import.meta.glob`, so it
loads in both the dev run and the packaged asar (Constitution VI).

**Backward compatibility (FR-009 / SC-002)**: every legacy row is preserved as a
single-line comment (`start === end`, side `'new'`). Legacy deleted-line comments
(rare) are approximated as new-side; accepted per research Decision 5.

## State transitions

Unchanged from the existing system: `Draft` → `Sent` (on "Send to Claude", sets
`sentAt`). Draft comments are deletable; Sent comments are immutable. There is **no**
in-place range edit (FR-015) — changing a range = delete the draft + create a new one.
