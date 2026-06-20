import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import os from 'os';

/**
 * Integration test for workspace status transitions and SQLite persistence
 * across a simulated app restart (US5 / T067). Uses a real file-backed SQLite
 * database so closing and reopening it exercises true on-disk persistence.
 *
 * Runs under the Electron-ABI test runner (better-sqlite3 native binding); see
 * the T083 follow-up for the local-vs-CET toolchain note.
 */

let testDb: InstanceType<typeof Database>;

vi.mock('../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => testDb),
  initDatabase: vi.fn(() => testDb),
  closeDatabase: vi.fn(),
}));

import * as workspaceDao from '../../src/main/storage/workspace-dao.js';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS repositories (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, absolute_path TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL, last_accessed_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL,
    branch_name TEXT NOT NULL, worktree_path TEXT NOT NULL UNIQUE, base_branch TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Started'
      CHECK (status IN ('Started','InProgress','WaitingForReview','Merged')),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
`;

let tempDir: string;
let dbPath: string;

function openDb(): void {
  testDb = new Database(dbPath);
  testDb.pragma('foreign_keys = ON');
  testDb.exec(SCHEMA);
}

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-life-int-'));
  dbPath = path.join(tempDir, 'test.db');
  openDb();
  const now = new Date().toISOString();
  testDb.prepare('INSERT INTO repositories VALUES (?,?,?,?,?)').run('repo-1', 'r', '/tmp/r', now, now);
});

afterAll(() => {
  testDb.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('workspace status transitions', () => {
  it('allows free transitions in any direction and persists each change', () => {
    const ws = workspaceDao.insert({
      repositoryId: 'repo-1',
      branchName: 'life-branch',
      worktreePath: path.join(tempDir, 'wt-life'),
      baseBranch: 'main',
    });
    expect(ws.status).toBe('Started');

    for (const status of ['WaitingForReview', 'Started', 'Merged', 'InProgress'] as const) {
      const updated = workspaceDao.setStatus(ws.id, status);
      expect(updated?.status).toBe(status);
      expect(workspaceDao.findById(ws.id)?.status).toBe(status);
    }
  });
});

describe('persistence across a simulated restart', () => {
  it('retains workspaces and their status after the DB is closed and reopened', () => {
    const ws = workspaceDao.insert({
      repositoryId: 'repo-1',
      branchName: 'restart-branch',
      worktreePath: path.join(tempDir, 'wt-restart'),
      baseBranch: 'main',
    });
    workspaceDao.setStatus(ws.id, 'WaitingForReview');

    // Simulate an app restart: close and reopen the on-disk database.
    testDb.close();
    openDb();

    const reloaded = workspaceDao.findById(ws.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.branchName).toBe('restart-branch');
    expect(reloaded?.status).toBe('WaitingForReview');
  });
});
