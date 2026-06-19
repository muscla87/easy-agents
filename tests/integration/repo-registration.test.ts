import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';

// ---------------------------------------------------------------------------
// In-memory SQLite instance — created before vi.mock so the factory can
// reference it via closure. We declare the variable here and populate it in
// beforeAll. The mock factory captures the reference; by the time any handler
// calls getDatabase() the instance is fully initialised.
// ---------------------------------------------------------------------------

let testDb: InstanceType<typeof Database>;

vi.mock('../../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => testDb),
  initDatabase: vi.fn(() => testDb),
  closeDatabase: vi.fn(),
}));

// Import after mock is registered so the handler picks up the mocked module
import {
  handleRepoRegister,
  handleRepoList,
  handleRepoRemove,
} from '../../../src/main/ipc/repo-handlers.js';

import { getDatabase } from '../../../src/main/storage/database.js';

// ---------------------------------------------------------------------------
// Minimal schema — only the repositories table is needed for these tests
// ---------------------------------------------------------------------------

const REPOSITORIES_SCHEMA = `
  CREATE TABLE IF NOT EXISTS repositories (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    absolute_path    TEXT NOT NULL UNIQUE,
    created_at       TEXT NOT NULL,
    last_accessed_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_repositories_last_accessed
    ON repositories (last_accessed_at DESC);
`;

// ---------------------------------------------------------------------------
// Temp directory lifecycle
// ---------------------------------------------------------------------------

let tempDir: string;

beforeAll(() => {
  // Initialise the in-memory DB with the schema
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  testDb.exec(REPOSITORIES_SCHEMA);

  // Wire the mock so every getDatabase() call returns our in-memory instance
  vi.mocked(getDatabase).mockReturnValue(testDb);

  // Create a single root temp dir; individual subdirs are created per test
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-repo-test-'));
});

afterAll(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
  testDb.close();
});

beforeEach(() => {
  // Wipe all rows between tests to keep each test hermetic
  testDb.exec('DELETE FROM repositories');
});

// ---------------------------------------------------------------------------
// Helper: create a subdirectory inside tempDir with a unique suffix
// ---------------------------------------------------------------------------

function makeTempSubdir(label: string): string {
  const dir = path.join(tempDir, label);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('repo-registration integration', () => {
  it('register-valid-repo: returns a Repository with correct name, absolutePath, and a generated id', async () => {
    const repoDir = makeTempSubdir('valid-repo');
    execSync('git init', { cwd: repoDir, stdio: 'pipe' });

    const result = await handleRepoRegister({ path: repoDir });

    expect(result.id).toBeTruthy();
    expect(result.absolutePath).toBe(repoDir);
    // The handler should derive the name from the last path segment
    expect(result.name).toBe(path.basename(repoDir));
    expect(result.createdAt).toBeTruthy();
    expect(result.lastAccessedAt).toBeTruthy();
  });

  it('ALREADY_REGISTERED: second registration of the same path throws code ALREADY_REGISTERED', async () => {
    const repoDir = makeTempSubdir('already-registered');
    execSync('git init', { cwd: repoDir, stdio: 'pipe' });

    await handleRepoRegister({ path: repoDir });

    await expect(
      handleRepoRegister({ path: repoDir }),
    ).rejects.toMatchObject({ code: 'ALREADY_REGISTERED' });
  });

  it('NOT_A_GIT_REPO: registering a plain directory (no git init) throws code NOT_A_GIT_REPO', async () => {
    const plainDir = makeTempSubdir('plain-dir');
    // Deliberately do NOT run git init

    await expect(
      handleRepoRegister({ path: plainDir }),
    ).rejects.toMatchObject({ code: 'NOT_A_GIT_REPO' });
  });

  it('INVALID_PATH: registering a non-existent path throws code INVALID_PATH', async () => {
    const ghostPath = path.join(tempDir, 'does-not-exist-at-all');
    // Ensure it really does not exist
    expect(fs.existsSync(ghostPath)).toBe(false);

    await expect(
      handleRepoRegister({ path: ghostPath }),
    ).rejects.toMatchObject({ code: 'INVALID_PATH' });
  });

  it('list-after-register: handleRepoList returns the registered repository', async () => {
    const repoDir = makeTempSubdir('list-after-register');
    execSync('git init', { cwd: repoDir, stdio: 'pipe' });

    const registered = await handleRepoRegister({ path: repoDir });
    const repos = await handleRepoList();

    expect(repos).toHaveLength(1);
    expect(repos[0]).toEqual(registered);
  });

  it('remove-registered-repo: handleRepoRemove deletes the repo so list returns empty', async () => {
    const repoDir = makeTempSubdir('remove-repo');
    execSync('git init', { cwd: repoDir, stdio: 'pipe' });

    const registered = await handleRepoRegister({ path: repoDir });
    await handleRepoRemove({ id: registered.id });

    const repos = await handleRepoList();
    expect(repos).toHaveLength(0);
  });

  it('NOT_FOUND: removing a non-existent id throws code NOT_FOUND', async () => {
    await expect(
      handleRepoRemove({ id: 'totally-fake-uuid' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
