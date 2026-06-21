# Phase 1 Contracts: Auto-Generated Workspace Title

This feature exposes **no new request/response IPC channel** (titles are generated in
the background, not on demand). It adds **one push event** to the renderer and a set
of **internal main-process module contracts**. The contract additions mirror existing
ones in `src/shared/types/ipc.ts`, `src/main/preload.ts`, and `pr-handlers.ts`.

## 1. Renderer push event — `workspace:titleUpdated`

Emitted by the main process when a workspace's title is first set or changes.

**Payload** (add to `src/shared/types/ipc.ts`):
```ts
export interface WorkspaceTitleUpdatedEvent {
  workspaceId: string;
  title: string; // the new, non-null title
}
```

**Preload bridge** (add to `src/main/preload.ts`, in the `workspace` group):
```ts
onTitleUpdated: (handler: EventHandler<WorkspaceTitleUpdatedEvent>): (() => void) => {
  const listener = (_: Electron.IpcRendererEvent, payload: WorkspaceTitleUpdatedEvent) => handler(payload);
  ipcRenderer.on('workspace:titleUpdated', listener);
  return () => ipcRenderer.removeListener('workspace:titleUpdated', listener);
},
```

**Emission contract**:
- Fired **only when the stored title actually changes** (first set, or model returns
  a different title). No event on an unchanged re-evaluation (SC-003).
- Carries the post-update title; the renderer store updates the matching workspace in
  place (mirrors `pr:updated` → `updateWorkspacePR`).
- Existing `WorkspaceListResult` already returns full `Workspace` rows, so `title`
  flows through `workspace:list` on load with no channel change.

## 2. Internal module contracts (`src/main/title/`)

### `transcript-locator.ts`
```ts
// Encode a worktree path to the ~/.claude/projects slug (`: \ / .` → `-`).
export function encodeProjectSlug(worktreePath: string): string;

// Most-recently-modified top-level *.jsonl for this worktree, or null.
// Excludes subagent transcripts (nested under <session-uuid>/subagents/).
export function locateTranscript(worktreePath: string): string | null;
```
- Returns `null` (never throws) when the project dir or any transcript is missing →
  caller skips generation (FR-010). I/O errors are caught and logged, not thrown.

### `transcript-reader.ts`
```ts
export interface TrimmedTranscript { firstUserText: string; recentText: string; }

// Parse JSONL, keep user/assistant text, drop tool noise, trim to a char budget.
// Returns null if there is not enough task content to summarize.
export function readTrimmedTranscript(transcriptPath: string): TrimmedTranscript | null;
```

### `title-summarizer.ts`
```ts
// Run headless `claude -p <instruction> --model haiku` with the trimmed transcript
// on stdin. `currentTitle` (when present) drives the churn-aware instruction.
// Resolves to the model's title, or null on failure/timeout (non-fatal, FR-009).
export function generateTitle(input: {
  transcript: TrimmedTranscript;
  currentTitle: string | null;
}): Promise<string | null>;
```
- Uses `resolveExecutable('claude')` for a PATH-/packaging-safe binary.
- 30 s timeout; non-zero exit / timeout / empty output → `null`.
- Output is trimmed and length-clamped to ~50 chars.
- **Churn rule**: if `currentTitle` is non-null and the returned title equals it
  (after trim), the caller treats it as "no change".

### `title-scheduler.ts` (wired in `title-handlers.ts`)
```ts
// Subscribe to ptyManager.onOutput; debounce per workspace; on fire run the
// locate→read→generate pipeline, persist via workspaceDao.setTitle on change,
// and emit `workspace:titleUpdated`. Returns a disposer.
export function registerTitleGeneration(mainWindow: BrowserWindow): () => void;
```
- 8 s debounce per workspace; one in-flight generation per workspace.
- Only reacts to `type === 'claude'` sessions (looked up via `getSession`).
- Clears timers on `window-all-closed` (mirrors the PR poller).

## 3. Wiring contract
- `src/main/ipc/index.ts` → `registerAllHandlers` calls
  `registerTitleGeneration(mainWindow)` alongside the other registrations.

## 4. Behavioral contract summary (traceability)
| Rule | Source |
|---|---|
| Title shown beside branch, branch unchanged | FR-002 |
| Persists across restart (SQLite column) | FR-003 |
| Derived only from this workspace's JSONL transcript | FR-004 |
| Local headless Claude, no external API key | FR-005 / SC-002 |
| Fast model (`--model haiku`) | FR-006 |
| Replace only on material change (model-judged echo test) | FR-007 / SC-003 |
| Non-blocking; never disturbs interactive session | FR-008 / SC-004 |
| Failure is non-fatal; fall back to branch name | FR-009 / SC-005 |
| No fabricated title before work starts | FR-010 |
| Debounced on activity | FR-011 |
| Title ≤ ~50 chars / ~6 words | FR-001 / SC-006 |
