# IPC Handler Contracts: Main Process

**Phase 1 output** | **Date**: 2026-06-19

These are the Electron `ipcMain.handle` channels exposed by the main process.
The renderer invokes them via `ipcRenderer.invoke(channel, ...args)`.
All handlers return a typed result or throw a structured error (see Error Types below).

Shared TypeScript types live in `src/shared/types/`.

---

## Repository Handlers

### `repo:register`
Register a new local git repository.

**Arguments**: `{ path: string }`
**Returns**: `Repository`
**Errors**: `INVALID_PATH` | `NOT_A_GIT_REPO` | `ALREADY_REGISTERED`

**Behaviour**:
1. Resolve `path` to an absolute path.
2. Check directory exists and contains a `.git` directory or is a git worktree.
3. If path already registered, return `ALREADY_REGISTERED` error (not a duplicate insert).
4. Insert into `Repository` table; derive `name` from the last path segment.
5. Return the created `Repository` record.

---

### `repo:list`
Return all registered repositories.

**Arguments**: none
**Returns**: `Repository[]` (ordered by `lastAccessedAt DESC`)

---

### `repo:rename`
Update the display name of a registered repository.

**Arguments**: `{ id: string, name: string }`
**Returns**: `Repository`
**Errors**: `NOT_FOUND`

---

### `repo:remove`
Unregister a repository. Does NOT delete workspaces or worktrees; orphaned
workspaces are flagged separately.

**Arguments**: `{ id: string }`
**Returns**: `void`
**Errors**: `NOT_FOUND`

---

## Workspace Handlers

### `workspace:create`
Create a new workspace (git worktree + branch) for a registered repository.

**Arguments**: `{ repositoryId: string, branchName: string }`
**Returns**: `Workspace`
**Errors**: `REPO_NOT_FOUND` | `BRANCH_ALREADY_EXISTS` | `WORKTREE_CREATE_FAILED`

**Behaviour**:
1. Validate `repositoryId` exists.
2. Validate `branchName` is a legal git branch name.
3. Check branch does not already exist in the repo (`git branch --list <name>`).
4. Run `git worktree add <worktreePath> -b <branchName>` where `worktreePath` is
   `<repoPath>/../.worktrees/<branchName>` (sibling directory to the repo root).
5. Record current HEAD branch as `baseBranch`.
6. Insert `Workspace` record with `status = 'Started'`.
7. Return the created `Workspace`.

---

### `workspace:list`
Return all workspaces with their latest PR data (if available).

**Arguments**: none
**Returns**: `WorkspaceWithPR[]` (Workspace joined with PullRequest, ordered by `updatedAt DESC`)

---

### `workspace:setStatus`
Update the status of a workspace.

**Arguments**: `{ id: string, status: WorkspaceStatus }`
**Returns**: `Workspace`
**Errors**: `NOT_FOUND` | `INVALID_STATUS`

---

### `workspace:getPendingChangesCount`
Return the number of files with uncommitted changes in a workspace worktree.

**Arguments**: `{ id: string }`
**Returns**: `{ count: number }`
**Errors**: `NOT_FOUND` | `WORKTREE_NOT_ACCESSIBLE`

---

### `workspace:delete`
Delete a workspace. If `force` is false and pending changes exist, returns
`PENDING_CHANGES` error with the count so the renderer can prompt the user.

**Arguments**: `{ id: string, force: boolean }`
**Returns**: `void`
**Errors**: `NOT_FOUND` | `PENDING_CHANGES: { count: number }` | `WORKTREE_REMOVE_FAILED`

**Behaviour** (when `force = true` or no pending changes):
1. Run `git worktree remove --force <worktreePath>`.
2. Delete all cascade-related records (ReviewComments, SessionLogs, PullRequest).
3. Delete session log files from disk.
4. Delete the `Workspace` row.

---

## Diff Handlers

### `diff:getUncommitted`
Return the uncommitted diff for a workspace (staged + unstaged vs HEAD).

**Arguments**: `{ workspaceId: string }`
**Returns**: `DiffResult`
**Errors**: `WORKSPACE_NOT_FOUND` | `WORKTREE_NOT_ACCESSIBLE`

**DiffResult shape**:
```typescript
interface DiffResult {
  files: DiffFile[];
  totalAdditions: number;
  totalDeletions: number;
}
interface DiffFile {
  path: string;         // relative to worktree root
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}
interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;      // raw unified diff hunk text
}
```

---

### `diff:getBranchDiff`
Return the full branch diff (all commits on workspace branch vs base branch).

**Arguments**: `{ workspaceId: string }`
**Returns**: `DiffResult`
**Errors**: `WORKSPACE_NOT_FOUND` | `WORKTREE_NOT_ACCESSIBLE`

**Behaviour**: Runs `git diff <baseBranch>...HEAD` in the worktree directory.

---

## Review Comment Handlers

### `comment:add`
Add a draft review comment on a diff line.

**Arguments**: `{ workspaceId: string, filePath: string, lineNumber: number, text: string }`
**Returns**: `ReviewComment`
**Errors**: `WORKSPACE_NOT_FOUND` | `INVALID_LINE` | `EMPTY_COMMENT`

---

### `comment:listDraft`
Return all draft (unsent) comments for a workspace.

**Arguments**: `{ workspaceId: string }`
**Returns**: `ReviewComment[]`

---

### `comment:listArchived`
Return all sent (archived) comments for a workspace.

**Arguments**: `{ workspaceId: string }`
**Returns**: `ReviewComment[]` (ordered by `sentAt DESC`)

---

### `comment:sendAll`
Format all draft comments for a workspace as a structured prompt block and write
it to the active Claude PTY session's stdin. Transitions all sent comments to
`status = 'Sent'`.

**Arguments**: `{ workspaceId: string }`
**Returns**: `{ commentCount: number }`
**Errors**: `WORKSPACE_NOT_FOUND` | `NO_DRAFT_COMMENTS` | `NO_ACTIVE_TERMINAL`

---

### `comment:delete`
Delete a single draft comment (before it has been sent).

**Arguments**: `{ id: string }`
**Returns**: `void`
**Errors**: `NOT_FOUND` | `ALREADY_SENT`

---

## Terminal Handlers

### `terminal:start`
Spawn a new PTY session for a workspace.

**Arguments**: `{ workspaceId: string, type: 'claude' | 'plain' }`
**Returns**: `{ terminalId: string }`
**Errors**: `WORKSPACE_NOT_FOUND` | `CLAUDE_NOT_FOUND` (if type='claude' and `claude` binary not on PATH)

**Behaviour**:
- For `type = 'claude'`: spawns `claude` in the worktree directory via node-pty.
- For `type = 'plain'`: spawns the user's default shell (`$SHELL` on macOS, `cmd.exe` or PowerShell on Windows) in the worktree directory.
- Creates a `SessionLog` record; starts streaming output to the log file.
- Emits `terminal:output` events to the renderer as data arrives.

---

### `terminal:input`
Send keyboard input to a running PTY session.

**Arguments**: `{ terminalId: string, data: string }`
**Returns**: `void`
**Errors**: `TERMINAL_NOT_FOUND`

---

### `terminal:resize`
Notify the PTY of a terminal size change (cols × rows).

**Arguments**: `{ terminalId: string, cols: number, rows: number }`
**Returns**: `void`
**Errors**: `TERMINAL_NOT_FOUND`

---

### `terminal:getHistory`
Return the content of the most recent Claude session log for a workspace
(used to show read-only history when re-opening a workspace after restart).

**Arguments**: `{ workspaceId: string }`
**Returns**: `{ content: string | null }` — null if no prior session exists

---

### `terminal:kill`
Terminate a running PTY session.

**Arguments**: `{ terminalId: string }`
**Returns**: `void`

---

## Pull Request Handlers

### `pr:fetch`
Fetch (or refresh) PR metadata for a workspace branch using `gh` CLI.

**Arguments**: `{ workspaceId: string }`
**Returns**: `PullRequest | null`
**Errors**: `WORKSPACE_NOT_FOUND` | `GH_NOT_AVAILABLE` | `GH_RATE_LIMITED`

---

## Setup Check Handlers

### `setup:check`
Check whether required system tools are available and configured.

**Arguments**: none
**Returns**:
```typescript
interface SetupStatus {
  claudeCode: { installed: boolean; path: string | null };
  ghCli:      { installed: boolean; authenticated: boolean };
  git:         { installed: boolean; version: string | null };
}
```

---

## Utility Handlers

### `branchName:generate`
Generate a random funny branch name not already present in a given repository.

**Arguments**: `{ repositoryId: string }`
**Returns**: `{ name: string }`
**Errors**: `REPO_NOT_FOUND`

---

### `fs:listDirectory`
List the immediate contents of a directory in the worktree (for file explorer).

**Arguments**: `{ worktreePath: string, relativePath: string }`
**Returns**: `FileTreeNode[]`

```typescript
interface FileTreeNode {
  name: string;
  relativePath: string;
  type: 'file' | 'directory';
  childCount?: number;   // set for directories
}
```

---

## Error Type Reference

All IPC errors are returned as rejected promises with this shape:

```typescript
interface IpcError {
  code: string;     // e.g. 'NOT_A_GIT_REPO', 'PENDING_CHANGES'
  message: string;  // human-readable, shown in UI error banners
  detail?: unknown; // optional extra data (e.g. { count: 3 } for PENDING_CHANGES)
}
```
