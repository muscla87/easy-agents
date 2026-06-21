# Phase 1 Data Model: Auto-Generated Workspace Title

## Entity: Workspace (modified)

The only data-model change is one new **optional** attribute on the existing
`Workspace` entity. No new tables.

| Field | Type | Notes |
|---|---|---|
| id | string (uuid) | unchanged (PK) |
| repositoryId | string | unchanged |
| branchName | string | unchanged — the title NEVER replaces or renames this |
| worktreePath | string | unchanged — also the key used to locate the JSONL transcript |
| baseBranch | string | unchanged |
| status | WorkspaceStatus | unchanged (`Started` \| `InProgress` \| `WaitingForReview` \| `Merged`) |
| **title** | **string \| null** | **NEW.** Display-only summary, ≤50 chars / ~6 words. `null` until a real summary exists (FR-010). Independent of branch/path/status. |
| createdAt | string (ISO) | unchanged |
| updatedAt | string (ISO) | bumped when title is set (reuses existing `setStatus`-style touch) |

### Validation / rules
- `title` is nullable; absence is the valid "not started / no summary yet" state.
- `title` length is bounded to ~50 chars (FR-001/SC-006). The generator prompt
  enforces it; the DAO stores whatever the generator returns (trimmed). Display
  truncates defensively with ellipsis if ever exceeded.
- `title` is **never** derived from external input — only from the workspace's own
  JSONL transcript (FR-004).
- Setting `title` MUST NOT touch `branchName` or `worktreePath` (FR-002).

### State / transitions for `title`
```
null ──(first successful generation)──► "Some title"
"Some title" ──(re-eval, model echoes same title)──► "Some title"   (no change, no event)
"Some title" ──(re-eval, model returns new title)──► "New title"    (persist + emit event)
any state    ──(generation fails / claude unavailable)──► unchanged (FR-009, non-fatal)
```

## Schema migration

`src/main/storage/migrations/004-workspace-title.sql`:
```sql
ALTER TABLE workspaces ADD COLUMN title TEXT;
```
- Applied by the existing `runMigrations` loop (version `4`), bundled via
  `import.meta.glob`. Additive and nullable → safe for existing rows (they read
  back `title = null`).

## DAO surface (`workspace-dao.ts`)
- `WorkspaceRow` gains `title: string | null`.
- `rowToWorkspace` maps `title: row.title ?? null`.
- `list` / `findById` return the new field (no query change beyond `SELECT *`).
- **New** `setTitle(id: string, title: string): Workspace | null` — updates `title`
  + `updated_at`, returns the row (mirrors `setStatus`).
- `insert` is unchanged — new workspaces start with `title = null`.

## Global Settings (`app_settings` table — existing)

The `autoWorkspaceTitles` preference is stored as a key/value row in the existing
`app_settings` SQLite table (no migration needed — the table already exists).

| Key | Type stored | Default | Notes |
|---|---|---|---|
| `autoWorkspaceTitles` | `TEXT ('true' \| 'false')` | absent (treated as `true`) | Absent key = enabled; explicitly set to `'false'` = disabled. Never deleted on disable — only its effect changes. |

- Read in the **main process** via `settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles)`.
- Read/written in the **renderer** via the existing generic `settings:get` / `settings:set`
  IPC channels (`window.api.settings.get/set`) with key `SETTINGS_KEYS.autoWorkspaceTitles`.
- `SETTINGS_KEYS.autoWorkspaceTitles = 'autoWorkspaceTitles'` added to
  `src/shared/settings-keys.ts`.

**Rules**:
- `null` (absent) and `'true'` → feature enabled (FR-013 default-on).
- `'false'` → no headless `claude` spawns; sidebar suppresses title display (FR-012).
- Existing `title` values on workspaces are **never deleted** when the feature is
  disabled — they reappear if the feature is re-enabled (FR-013).

## Transient (non-persisted) structures

These live in the main-process `title/` module, not in the DB:

- **TranscriptRef** `{ filePath: string; mtimeMs: number }` — result of the locator.
- **TrimmedTranscript** `{ firstUserText: string; recentText: string }` — reader
  output fed to the summarizer.
- **Per-workspace scheduler state** `{ debounceTimer; inFlight: boolean }` — held in
  an in-memory `Map<workspaceId, …>` in the scheduler.
