import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../../src/main/storage/database.js';

// Legacy v1+v2 schema (what the DB looks like before migration 003)
const LEGACY_SCHEMA = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE schema_migrations (
    version    INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  );
  INSERT INTO schema_migrations VALUES (1, '2025-01-01T00:00:00.000Z');
  INSERT INTO schema_migrations VALUES (2, '2025-01-01T00:00:00.000Z');
  CREATE TABLE repositories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    absolute_path TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_accessed_at TEXT NOT NULL
  );
  CREATE TABLE workspaces (
    id TEXT PRIMARY KEY,
    repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL,
    branch_name TEXT NOT NULL,
    worktree_path TEXT NOT NULL UNIQUE,
    base_branch TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Started',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE review_comments (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    line_number INTEGER NOT NULL CHECK (line_number > 0),
    comment_text TEXT NOT NULL CHECK (comment_text != ''),
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent')),
    created_at TEXT NOT NULL,
    sent_at TEXT
  );
  CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

describe('migration-003: review_comments range backfill', () => {
  it('backfills legacy rows: start_line = end_line = line_number, sides = new', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(LEGACY_SCHEMA);

    // Seed a workspace and a legacy single-line comment
    db.prepare('INSERT INTO repositories VALUES (?,?,?,?,?)').run('r1', 'repo', '/r1', 't', 't');
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?,?)').run('ws1', 'r1', 'b', '/wt1', 'main', 'Started', 't', 't');
    db.prepare(`INSERT INTO review_comments VALUES ('c1','ws1','src/foo.ts',42,'fix this','Draft','t',NULL)`).run();

    // Run migrations (will apply version 3 from 003-multiline-comments.sql)
    runMigrations(db);

    // Assert migration 003 is recorded
    const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
    expect(versions.map(r => r.version)).toContain(3);

    // Assert the legacy row was backfilled correctly
    const row = db.prepare('SELECT * FROM review_comments WHERE id = ?').get('c1') as Record<string, unknown>;
    expect(row.start_line).toBe(42);
    expect(row.end_line).toBe(42);
    expect(row.start_side).toBe('new');
    expect(row.end_side).toBe('new');
    expect(row.comment_text).toBe('fix this');

    db.close();
  });

  it('fresh boot applies all three migrations cleanly', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    // Fresh DB — runMigrations should apply 001, 002, 003 in order
    runMigrations(db);
    const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
    expect(versions.map(r => r.version)).toEqual([1, 2, 3]);
    db.close();
  });
});
