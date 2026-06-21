import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace, Repository } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// DAO mocks — hoisted before the module under test is imported.
// ---------------------------------------------------------------------------

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  insert: vi.fn(),
  list: vi.fn(),
  findById: vi.fn(),
  setStatus: vi.fn(),
  deleteWorkspace: vi.fn(),
}));

vi.mock('../../../src/main/storage/repository-dao.js', () => ({
  list: vi.fn(),
  findByPath: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  insert: vi.fn(),
}));

vi.mock('../../../src/main/storage/settings-dao.js', () => ({
  get: vi.fn(() => null),
  set: vi.fn(),
}));

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
  execSync: vi.fn(),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as repoDao from '../../../src/main/storage/repository-dao.js';
import * as settingsDao from '../../../src/main/storage/settings-dao.js';
import { execFileSync } from 'child_process';
import { handleWorkspaceCreate } from '../../../src/main/ipc/workspace-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockRepoDao = vi.mocked(repoDao);
const mockSettingsDao = vi.mocked(settingsDao);
const mockExec = vi.mocked(execFileSync);

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const MOCK_REPO: Repository = {
  id: 'repo-1',
  name: 'myproject',
  absolutePath: '/repos/myproject',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastAccessedAt: '2026-01-01T00:00:00.000Z',
};

const MOCK_WORKSPACE: Workspace = {
  id: 'ws-uuid-1',
  repositoryId: 'repo-1',
  branchName: 'cool-wizard',
  worktreePath: '/repos/.worktrees/cool-wizard',
  baseBranch: 'main',
  status: 'Started',
  title: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  // Default: no configured worktree root → handler uses the legacy default path.
  mockSettingsDao.get.mockReturnValue(null);
});

// ---------------------------------------------------------------------------
// success
// ---------------------------------------------------------------------------

describe('handleWorkspaceCreate – success', () => {
  it('creates a workspace and returns the inserted record', async () => {
    // Repo lookup (handler uses list().find() since there is no findById)
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);

    // git branch --list → empty (branch is free)
    // git worktree add  → success (empty stdout)
    // git rev-parse --abbrev-ref HEAD → 'main\n'
    mockExec
      .mockReturnValueOnce('' as unknown as Buffer)          // git branch --list
      .mockReturnValueOnce('' as unknown as Buffer)          // git worktree add
      .mockReturnValueOnce('main\n' as unknown as Buffer);   // git rev-parse HEAD

    mockWorkspaceDao.insert.mockReturnValue(MOCK_WORKSPACE);

    const result = await handleWorkspaceCreate({
      repositoryId: 'repo-1',
      branchName: 'cool-wizard',
    });

    expect(result).toEqual(MOCK_WORKSPACE);
    expect(mockWorkspaceDao.insert).toHaveBeenCalledOnce();
  });

  it('uses the legacy sibling .worktrees path when no worktree root is configured', async () => {
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);
    mockSettingsDao.get.mockReturnValue(null);
    mockExec
      .mockReturnValueOnce('' as unknown as Buffer)          // git branch --list
      .mockReturnValueOnce('main\n' as unknown as Buffer)    // git rev-parse HEAD
      .mockReturnValueOnce('' as unknown as Buffer);         // git worktree add
    mockWorkspaceDao.insert.mockReturnValue(MOCK_WORKSPACE);

    await handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'cool-wizard' });

    const insertedPath = mockWorkspaceDao.insert.mock.calls[0][0].worktreePath;
    // path.join collapses the '..' segment, landing in /repos/.worktrees.
    expect(insertedPath.replace(/\\/g, '/')).toContain('.worktrees/cool-wizard');
  });

  it('uses the configured worktree root as <root>/<repo>/<branch> when set', async () => {
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);
    mockSettingsDao.get.mockReturnValue('/custom/worktrees');
    mockExec
      .mockReturnValueOnce('' as unknown as Buffer)          // git branch --list
      .mockReturnValueOnce('main\n' as unknown as Buffer)    // git rev-parse HEAD
      .mockReturnValueOnce('' as unknown as Buffer);         // git worktree add
    mockWorkspaceDao.insert.mockReturnValue(MOCK_WORKSPACE);

    await handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'cool-wizard' });

    const insertedPath = mockWorkspaceDao.insert.mock.calls[0][0].worktreePath;
    expect(insertedPath.replace(/\\/g, '/')).toBe('/custom/worktrees/myproject/cool-wizard');
  });
});

// ---------------------------------------------------------------------------
// REPO_NOT_FOUND
// ---------------------------------------------------------------------------

describe('handleWorkspaceCreate – REPO_NOT_FOUND', () => {
  it('rejects with code REPO_NOT_FOUND when the repository does not exist', async () => {
    mockRepoDao.list.mockReturnValue([]);

    await expect(
      handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'cool-wizard' }),
    ).rejects.toMatchObject({ code: 'REPO_NOT_FOUND' });

    expect(mockWorkspaceDao.insert).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// BRANCH_ALREADY_EXISTS
// ---------------------------------------------------------------------------

describe('handleWorkspaceCreate – BRANCH_ALREADY_EXISTS', () => {
  it('rejects with code BRANCH_ALREADY_EXISTS when git branch --list returns a match', async () => {
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);

    // git branch --list returns a non-empty line (branch already exists)
    mockExec.mockReturnValueOnce('  feat/cool-wizard\n' as unknown as Buffer);

    await expect(
      handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'cool-wizard' }),
    ).rejects.toMatchObject({ code: 'BRANCH_ALREADY_EXISTS' });

    expect(mockWorkspaceDao.insert).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// WORKTREE_CREATE_FAILED
// ---------------------------------------------------------------------------

describe('handleWorkspaceCreate – WORKTREE_CREATE_FAILED', () => {
  it('rejects with code WORKTREE_CREATE_FAILED when git worktree add throws', async () => {
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);

    // Handler call order: git branch --list → git rev-parse HEAD → git worktree add
    mockExec
      .mockReturnValueOnce('' as unknown as Buffer)          // git branch --list (free)
      .mockReturnValueOnce('main\n' as unknown as Buffer)    // git rev-parse --abbrev-ref HEAD
      .mockImplementationOnce(() => {                        // git worktree add → throws
        throw new Error('git worktree add failed with exit code 128');
      });

    await expect(
      handleWorkspaceCreate({ repositoryId: 'repo-1', branchName: 'cool-wizard' }),
    ).rejects.toMatchObject({ code: 'WORKTREE_CREATE_FAILED' });

    expect(mockWorkspaceDao.insert).not.toHaveBeenCalled();
  });
});
