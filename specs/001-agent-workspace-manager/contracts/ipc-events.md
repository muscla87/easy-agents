# IPC Push Event Contracts: Main → Renderer

**Phase 1 output** | **Date**: 2026-06-19

These are unidirectional events emitted by the main process and received by the
renderer via `ipcRenderer.on(channel, handler)`. Unlike handlers (request/response),
events are fire-and-forget pushes from main to renderer triggered by async system
events (file changes, terminal output, PR polling).

---

## Terminal Events

### `terminal:output`
Fired whenever the PTY for a terminal session produces output.

**Payload**:
```typescript
{
  terminalId: string;
  data: string;          // raw terminal data (may include ANSI escape codes)
}
```

**Rate**: High frequency during active sessions; renderer must buffer efficiently
using xterm.js's `write()` batching.

---

### `terminal:exit`
Fired when a PTY process exits (Claude exited, user typed `exit`, or OS killed it).

**Payload**:
```typescript
{
  terminalId: string;
  workspaceId: string;
  exitCode: number | null;
  sessionType: 'claude' | 'plain';
}
```

**Renderer response**: Show a "Session ended" overlay in the terminal panel with
the exit code and a "Start new session" button.

---

## Diff Events

### `diff:changed`
Fired when a file watcher detects a change in a workspace's worktree directory,
indicating the diff may have updated.

**Payload**:
```typescript
{
  workspaceId: string;
}
```

**Renderer response**: If the affected workspace's diff panel is currently visible,
re-invoke `diff:getUncommitted` (or `diff:getBranchDiff`, whichever mode is active)
to refresh the view. Debounced: renderer should wait 500ms after the last event
before re-fetching to avoid thrashing during bulk file writes.

**Implementation note**: Main process uses `chokidar` to watch worktree directories.
Only the worktree directory (not the parent repo) is watched per workspace.

---

## Pull Request Events

### `pr:updated`
Fired after a background PR poll completes and the PR data for a workspace has
changed since the last fetch.

**Payload**:
```typescript
{
  workspaceId: string;
  pullRequest: PullRequest | null;   // null means PR was closed/not found
}
```

**Renderer response**: Update the workspace list entry to reflect the new PR state
without requiring a full list reload.

**Poll interval**: Every 5 minutes while the app is active. Polling pauses when
the app window is hidden/minimised and resumes on focus.

---

## Setup Events

### `setup:statusChanged`
Fired if the availability of `gh` CLI or Claude Code changes while the app is
running (e.g., user installs `gh` in another terminal during the session).

**Payload**:
```typescript
{
  claudeCode: { installed: boolean };
  ghCli:      { installed: boolean; authenticated: boolean };
}
```

**Renderer response**: Dismiss setup banners that are no longer relevant; show
new ones if a previously available tool becomes unavailable.
