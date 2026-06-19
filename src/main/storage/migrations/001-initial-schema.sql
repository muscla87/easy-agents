-- Migration 001: Initial schema

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS repositories (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  absolute_path TEXT NOT NULL UNIQUE,
  created_at    TEXT NOT NULL,
  last_accessed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_repositories_last_accessed
  ON repositories (last_accessed_at DESC);

CREATE TABLE IF NOT EXISTS workspaces (
  id             TEXT PRIMARY KEY,
  repository_id  TEXT REFERENCES repositories(id) ON DELETE SET NULL,
  branch_name    TEXT NOT NULL,
  worktree_path  TEXT NOT NULL UNIQUE,
  base_branch    TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'Started'
                   CHECK (status IN ('Started', 'InProgress', 'WaitingForReview', 'Merged')),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspaces_repository_id
  ON workspaces (repository_id);

CREATE INDEX IF NOT EXISTS idx_workspaces_updated_at
  ON workspaces (updated_at DESC);

CREATE TABLE IF NOT EXISTS pull_requests (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  pr_number       INTEGER NOT NULL,
  title           TEXT NOT NULL,
  url             TEXT NOT NULL,
  state           TEXT NOT NULL CHECK (state IN ('Open', 'Merged', 'Closed')),
  last_fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS review_comments (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  file_path    TEXT NOT NULL,
  line_number  INTEGER NOT NULL CHECK (line_number > 0),
  comment_text TEXT NOT NULL CHECK (comment_text != ''),
  status       TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent')),
  created_at   TEXT NOT NULL,
  sent_at      TEXT
);

CREATE INDEX IF NOT EXISTS idx_review_comments_workspace_status
  ON review_comments (workspace_id, status);

CREATE TABLE IF NOT EXISTS session_logs (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  session_type TEXT NOT NULL CHECK (session_type IN ('Claude', 'Plain')),
  started_at   TEXT NOT NULL,
  ended_at     TEXT,
  log_file_path TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_logs_workspace_type
  ON session_logs (workspace_id, session_type, started_at DESC);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
