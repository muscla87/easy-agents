import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';

// ---------------------------------------------------------------------------
// In-memory SQLite instance.
//
// The variable is declared here and populated in beforeAll. The vi.mock factory
// below captures the reference via closure; by the time any handler calls
// getDatabase() the instance is fully initialised.
// ---------------------------------------------------------------------------

let testDb: InstanceType<typeof Database>;

vi.mock('../../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => testDb),
  initDatabase: vi.fn(() => testDb),
  closeDatabase: vi.fn(),
}));

// Electron is already mocked globally via tests/setup.ts — no need to repeat.

// Import the handler *after* the mock is registered so it picks up the mock.
import { handleWorkspaceCreate } from '../../../src/main/ipc/workspace-handlers.js';
import { getDatabase } from '../../../src/main/storage/database.js';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS repositories (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    absolute_path    TEXT NOT NULL UNIQUE,
    created_at       TEXT NOT NULL,
    last_accessed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    id             TEXT PRIMARY KEY,
    repository_id  TEXT REFERENCES repositories(id) ON DELETE SET NULL,
    branch_name    TEXT NOT NULL,
    worktree_path  TEXT NOT NULL UNIQUE,
    base_branch    TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'Started'
                   CHECK (status IN ('Started','InProgress','WaitingForReview','Merged')),
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
  );
`;

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

let tempDir: string;
let repoDir: string;

beforeAll(() => {
  // Create the in-memory database and apply schema.
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  testDb.exec(SCHEMA);

  // Wire the mock so every getDatabase() call returns our instance.
  vi.mocked(getDatabase).mockReturnValue(testDb);

  // Single root temp directory for all real git repos used in these tests.
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-ws-test-'));

  // Create the test git repository with an initial commit so HEAD resolves.
  repoDir = path.join(tempDir, 'test-repo');
  fs.mkdirSync(repoDir, { recursive: true });
  execSync('git init', { cwd: repoDir, stdio: 'pipe' });
  execSync('git commit --allow-empty -m "init"', { cwd: repoDir, stdio: 'pipe' });

  // Register the repository directly in the DB (bypassing the repo IPC handler).
  const now = new Date().toISOString();
  testDb
    .prepare('INSERT INTO repositories VALUES (?,?,?,?,?)')
    .run('repo-1', 'test-repo', repoDir, now, now);
});

afterAll(() => {
  // Attempt to prune any worktrees created during tests so git doesn't complain
  // about locked refs when we delete the directory.
  try {
    execSync('git worktree prune', { cwd: repoDir, stdio: 'pipe' });
  } catch {
    // Best-effort — the directory removal below will clean everything up.
  }

  testDb.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

beforeEach(() => {
  // Keep each test hermetic: wipe workspace rows but leave the repository row.
  testDb.exec('DELETE FROM workspaces');
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('workspace-create integration', () => {
  it('create-workspace: returns a Workspace with correct branchName and status Started', async () => {
    const result = await handleWorkspaceCreate({
      repositoryId: 'repo-1',
      branchName: 'test-branch',
    });

    expect(result.branchName).toBe('test-branch');
    expect(result.status).toBe('Started');
    expect(result.repositoryId).toBe('repo-1');
    expect(result.worktreePath).toContain('test-branch');
    expect(result.id).toBeTruthy();
  });

  it('BRANCH_ALREADY_EXISTS: rejects when the branch already exists in the repo', async () => {
    // Create the branch first so the handler's `git branch --list` check finds it.
    execSync('git branch test-branch-exists', { cwd: repoDir, stdio: 'pipe' });

    await expect(
      handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'test-branch-exists' }),
    ).rejects.toMatchObject({ code: 'BRANCH_ALREADY_EXISTS' });
  });

  it('worktree-created-on-disk: the worktreePath directory exists after a successful create', async () => {
    const result = await handleWorkspaceCreate({
      repositoryId: 'repo-1',
      branchName: 'disk-check-branch',
    });

    expect(fs.existsSync(result.worktreePath)).toBe(true);
  });
});
