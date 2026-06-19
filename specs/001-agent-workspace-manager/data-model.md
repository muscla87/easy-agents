# Data Model: Agent Workspace Manager

**Phase 1 output** | **Date**: 2026-06-19

All entities are persisted in a SQLite database stored at the OS app-data directory
(`app.getPath('userData')/easy-agents.db`). Session log files are stored as plain
text files at `app.getPath('userData')/session-logs/<workspaceId>/`. Foreign key
enforcement is enabled on every connection (`PRAGMA foreign_keys = ON`).

---

## Entities

### Repository

Represents a local git repository registered by the user.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT (UUID v4) | PRIMARY KEY | Generated on insert |
| `name` | TEXT | NOT NULL | Derived from folder name; user-editable display name |
| `absolutePath` | TEXT | NOT NULL, UNIQUE | Validated to contain a `.git` dir or be a git worktree |
| `createdAt` | TEXT (ISO 8601) | NOT NULL | Set on insert |
| `lastAccessedAt` | TEXT (ISO 8601) | NOT NULL | Updated whenever any workspace in this repo is opened |

**Validation rules**:
- `absolutePath` must resolve to an existing directory containing a valid git repository at registration time.
- Registering the same `absolutePath` a second time returns the existing record (no duplicate).
- If the path no longer exists on disk at app startup, the repository is marked with a `MISSING` status displayed to the user (no silent failure, no auto-deletion).

**State**: Active (path exists) | Missing (path not found on disk)

---

### Workspace

Represents a single coding session — one git worktree on one branch of one repository.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT (UUID v4) | PRIMARY KEY | Generated on insert |
| `repositoryId` | TEXT (UUID) | NOT NULL, FK → Repository.id | Cascade-marks workspace as orphaned if repo deleted |
| `branchName` | TEXT | NOT NULL | The git branch created for this workspace |
| `worktreePath` | TEXT | NOT NULL, UNIQUE | Absolute path to the git worktree directory |
| `baseBranch` | TEXT | NOT NULL | Branch the worktree was created from (used for branch diff view) |
| `status` | TEXT (enum) | NOT NULL, DEFAULT 'Started' | One of: `Started`, `InProgress`, `WaitingForReview`, `Merged` |
| `createdAt` | TEXT (ISO 8601) | NOT NULL | Set on insert |
| `updatedAt` | TEXT (ISO 8601) | NOT NULL | Updated on any field change |

**Status enum values**: `Started` | `InProgress` | `WaitingForReview` | `Merged`

**Transitions**: Freely assignable in any direction at any time; no enforced ordering.

**Validation rules**:
- `branchName` must be a valid git branch name (no spaces, no `..`, no leading `/`).
- `branchName` must not already exist in the parent repository at workspace creation time.
- `worktreePath` is set by the application after successful `git worktree add`; not user-supplied.

**Deletion rules**:
- If pending uncommitted changes exist (`git status --porcelain` returns output), deletion requires explicit user confirmation. The confirmation dialog MUST state the count of changed files.
- On confirmed deletion: `git worktree remove --force <worktreePath>` is run, then the row and all related ReviewComments, SessionLogs, and PullRequest records are deleted (cascade).

---

### ReviewComment

An inline annotation added by the developer on a specific line in the diff panel.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT (UUID v4) | PRIMARY KEY | Generated on insert |
| `workspaceId` | TEXT (UUID) | NOT NULL, FK → Workspace.id ON DELETE CASCADE | |
| `filePath` | TEXT | NOT NULL | Path relative to the worktree root |
| `lineNumber` | INTEGER | NOT NULL, > 0 | Line number in the diff context |
| `commentText` | TEXT | NOT NULL, non-empty | User-supplied comment text |
| `status` | TEXT (enum) | NOT NULL, DEFAULT 'Draft' | `Draft` or `Sent` |
| `createdAt` | TEXT (ISO 8601) | NOT NULL | Set on insert |
| `sentAt` | TEXT (ISO 8601) | NULLABLE | Set when status transitions to `Sent` |

**Status enum values**: `Draft` | `Sent`

**Lifecycle**:
- Created with `status = 'Draft'` when the user submits a comment on the diff panel.
- `Draft` comments are visible in the active diff panel overlaid on their line.
- When the user clicks "Send to Claude", all `Draft` comments for the workspace are:
  1. Formatted as a structured block and written to the Claude PTY stdin.
  2. Updated to `status = 'Sent'`, `sentAt = now()`.
  3. Removed from the active diff overlay.
  4. Accessible via the comment history panel (filtered by `status = 'Sent'`).
- `Sent` comments are never deleted automatically; they remain as a permanent archive.

---

### PullRequest

GitHub PR metadata associated with a workspace's branch, fetched via `gh` CLI.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT (UUID v4) | PRIMARY KEY | Generated on insert |
| `workspaceId` | TEXT (UUID) | NOT NULL, UNIQUE, FK → Workspace.id ON DELETE CASCADE | One PR record per workspace |
| `prNumber` | INTEGER | NOT NULL | GitHub PR number |
| `title` | TEXT | NOT NULL | PR title at time of last fetch |
| `url` | TEXT | NOT NULL | Full HTTPS URL to the PR on GitHub |
| `state` | TEXT (enum) | NOT NULL | `Open`, `Merged`, or `Closed` |
| `lastFetchedAt` | TEXT (ISO 8601) | NOT NULL | Timestamp of last successful `gh` CLI call |

**State enum values**: `Open` | `Merged` | `Closed`

**Fetch strategy**:
- PR data is fetched via `gh pr list --head <branchName> --json number,title,url,state` executed in the repository's directory.
- Fetch is triggered: on app startup (once per workspace), when the workspace list is viewed, and on a passive background poll (every 5 minutes while app is open).
- If `gh` CLI is not installed or not authenticated, PR fetching is skipped silently and the workspace list shows a "Set up gh CLI" banner instead of PR data.
- If the `gh` CLI returns a rate-limit error, the last fetched data is shown with a staleness indicator; no crash occurs.
- If no PR exists for the branch, no record is created (NULL in workspace display).

---

### SessionLog

A record of a single Claude Code (or plain terminal) session within a workspace.
The terminal output content is stored as a file, not in the database.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT (UUID v4) | PRIMARY KEY | Generated on insert |
| `workspaceId` | TEXT (UUID) | NOT NULL, FK → Workspace.id ON DELETE CASCADE | |
| `sessionType` | TEXT (enum) | NOT NULL | `Claude` or `Plain` |
| `startedAt` | TEXT (ISO 8601) | NOT NULL | When the PTY was spawned |
| `endedAt` | TEXT (ISO 8601) | NULLABLE | When the PTY process exited; null if still running |
| `logFilePath` | TEXT | NOT NULL | Absolute path to the plain-text output log file |

**Log file location**: `<userData>/session-logs/<workspaceId>/<sessionId>.log`

**History replay**: When a workspace is opened after an app restart, the most recent
`Claude` session log for that workspace is read and displayed as read-only history
(rendered in xterm.js in non-interactive mode) above the new live session.

---

## Entity Relationship Summary

```
Repository ──< Workspace ──< ReviewComment
                    │
                    ├──< SessionLog
                    │
                    └──1 PullRequest (optional)
```

- One Repository has many Workspaces.
- One Workspace has many ReviewComments (zero or more per status).
- One Workspace has many SessionLogs (one per PTY session).
- One Workspace has at most one PullRequest record.
- Deleting a Workspace cascades to all its ReviewComments, SessionLogs, and PullRequest.
- Deleting a Repository does NOT cascade-delete its Workspaces automatically;
  instead, Workspaces are marked as `orphaned` and the user is prompted to resolve them.
