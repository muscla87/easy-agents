# Contract: Comment IPC (range-aware)

Main-process IPC handlers in `src/main/ipc/comment-handlers.ts`, invoked from the
renderer via `window.api.comment.*`. Shapes live in `src/shared/types/ipc.ts`.
Only the changes for multi-line ranges are shown; all other handlers
(`listDraft`, `listArchived`, `sendAll`, `delete`) keep their signatures — their
returned `ReviewComment` objects simply carry the new range fields.

## Side type

```ts
export type DiffSide = 'old' | 'new';
```

`'new'` = added/context row (new-file line number); `'old'` = deleted row (old-file
line number).

## `comment:add` — create a (possibly single-line) range comment

**Args** (`CommentAddArgs`, replaces the prior `lineNumber: number`):

```ts
export interface CommentAddArgs {
  workspaceId: string;
  filePath: string;
  startLine: number;   // > 0, earlier-displayed endpoint (renderer-normalized)
  startSide: DiffSide;
  endLine: number;     // > 0
  endSide: DiffSide;
  text: string;        // trimmed non-empty
}
export type CommentAddResult = ReviewComment; // includes start/end line + side
```

**Behavior / validation** (errors thrown as `IpcError { code, message, detail? }`):

| Condition | Error code |
|---|---|
| Workspace not found | `WORKSPACE_NOT_FOUND` |
| `startLine` or `endLine` not a positive integer | `INVALID_LINE` |
| `startSide`/`endSide` not in `{'old','new'}` | `INVALID_SIDE` |
| Same side and `endLine < startLine` | `INVALID_RANGE` |
| `text.trim() === ''` | `EMPTY_COMMENT` |

On success: inserts a row with the four range fields, `status = 'Draft'`. A
single-line comment is the case `startLine === endLine && startSide === endSide`
(the renderer sends this when no Shift-click extension occurred).

> Single-hunk and cross-file constraints (FR-005, FR-014) are enforced in the
> renderer at selection time; the handler validates only the resolved endpoints.

## `ReviewComment` (returned by all comment handlers)

```ts
export interface ReviewComment {
  id: string;
  workspaceId: string;
  filePath: string;
  startLine: number;
  startSide: DiffSide;
  endLine: number;
  endSide: DiffSide;
  commentText: string;
  status: 'Draft' | 'Sent';
  createdAt: string;
  sentAt: string | null;
}
```

## `comment:sendAll` — structured context to the Claude terminal

Signature unchanged (`{ workspaceId } → { commentCount }`). The formatted block uses
the canonical reference (research Decision 6) per comment:

```
--- Review comments from Easy Agents ---
Please address the following inline review comments:
1. `src/foo.ts:L10-L14` — extract this block into a helper
2. `src/bar.ts:L42` — typo in the message
--- end review comments ---
```

- single line → `path:L<line>`; range → `path:L<startLine>-L<endLine>`.
- Mixed single-line and range comments each render their own correct reference (US3
  scenario 3).

## Renderer responsibilities (not IPC, but part of the contract)

- Normalize selection so `startLine` is the earlier-displayed row (FR-004) before
  calling `comment:add`.
- Reject/clamp a Shift-click that lands in a different hunk (FR-014).
- Clear an in-progress selection when `diff.onChanged` fires (FR-013).
- Render the range overlay spanning all rows from start to end inclusive, labelled
  with `formatLineRef` (FR-006); keyboard-operable (Shift+Arrow / Shift+Enter).
