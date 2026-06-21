import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Repository } from '@shared/types/entities.js';

// DAO mock — must be hoisted before the module under test is imported
vi.mock('../../../src/main/storage/repository-dao.js', () => ({
  insert: vi.fn(),
  list: vi.fn(),
  findByPath: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
}));

// workspace DAO mock — repo-handlers consults it to block deletion when a repo
// still owns workspaces.
vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  list: vi.fn(() => []),
}));

// fs mock — must be hoisted before the module under test is imported
vi.mock('fs', () => ({
  default: { existsSync: vi.fn() },
  existsSync: vi.fn(),
}));

import * as dao from '../../../src/main/storage/repository-dao.js';
import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import {
  handleRepoList,
  handleRepoRename,
  handleRepoRemove,
} from '../../../src/main/ipc/repo-handlers.js';

const mockDao = vi.mocked(dao);
const mockWorkspaceDao = vi.mocked(workspaceDao);

const MOCK_REPO_A: Repository = {
  id: 'repo-uuid-a',
  name: 'project-alpha',
  absolutePath: '/home/user/project-alpha',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastAccessedAt: '2026-01-01T00:00:00.000Z',
};

const MOCK_REPO_B: Repository = {
  id: 'repo-uuid-b',
  name: 'project-beta',
  absolutePath: '/home/user/project-beta',
  createdAt: '2026-02-01T00:00:00.000Z',
  lastAccessedAt: '2026-02-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  // Default: no workspaces, so deletion is allowed unless a test overrides this.
  mockWorkspaceDao.list.mockReturnValue([]);
});

// ---------------------------------------------------------------------------
// handleRepoList
// ---------------------------------------------------------------------------

describe('handleRepoList', () => {
  it('returns empty array when DAO returns no repositories', async () => {
    mockDao.list.mockReturnValue([]);

    const result = await handleRepoList();

    expect(result).toEqual([]);
    expect(mockDao.list).toHaveBeenCalledOnce();
  });

  it('returns the array of repositories returned by the DAO', async () => {
    mockDao.list.mockReturnValue([MOCK_REPO_A, MOCK_REPO_B]);

    const result = await handleRepoList();

    expect(result).toEqual([MOCK_REPO_A, MOCK_REPO_B]);
    expect(mockDao.list).toHaveBeenCalledOnce();
  });
});

// ---------------------------------------------------------------------------
// handleRepoRename
// ---------------------------------------------------------------------------

describe('handleRepoRename', () => {
  it('success: returns updated repository when DAO rename succeeds', async () => {
    const updatedRepo: Repository = { ...MOCK_REPO_A, name: 'new-name' };
    mockDao.rename.mockReturnValue(updatedRepo);

    const result = await handleRepoRename({ id: MOCK_REPO_A.id, name: 'new-name' });

    expect(result).toEqual(updatedRepo);
    expect(mockDao.rename).toHaveBeenCalledWith(MOCK_REPO_A.id, 'new-name');
  });

  it('NOT_FOUND: throws IpcError with code NOT_FOUND when DAO rename returns null', async () => {
    mockDao.rename.mockReturnValue(null);

    await expect(
      handleRepoRename({ id: 'nonexistent-id', name: 'any-name' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

// ---------------------------------------------------------------------------
// handleRepoRemove
// ---------------------------------------------------------------------------

describe('handleRepoRemove', () => {
  it('calls DAO remove with the given id when findByPath confirms the repository exists', async () => {
    // The handler is expected to resolve the path from list(), then confirm via
    // findByPath() before calling remove(). We stub both accordingly.
    mockDao.list.mockReturnValue([MOCK_REPO_A]);
    mockDao.findByPath.mockReturnValue(MOCK_REPO_A);
    mockDao.remove.mockReturnValue(undefined);

    await handleRepoRemove({ id: MOCK_REPO_A.id });

    expect(mockDao.remove).toHaveBeenCalledWith(MOCK_REPO_A.id);
  });

  it('NOT_FOUND: throws IpcError with code NOT_FOUND when the id is not present in list()', async () => {
    // The handler resolves existence from list() by id. When no row matches the
    // given id, it must surface NOT_FOUND and never call remove().
    mockDao.list.mockReturnValue([MOCK_REPO_A]);

    await expect(
      handleRepoRemove({ id: 'nonexistent-id' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(mockDao.remove).not.toHaveBeenCalled();
  });

  it('HAS_WORKSPACES: refuses to delete a repository that still owns workspaces', async () => {
    mockDao.list.mockReturnValue([MOCK_REPO_A]);
    mockWorkspaceDao.list.mockReturnValue([
      {
        id: 'ws-1',
        repositoryId: MOCK_REPO_A.id,
        branchName: 'feature/x',
        worktreePath: '/tmp/wt',
        baseBranch: 'main',
        status: 'Started',
        title: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    await expect(
      handleRepoRemove({ id: MOCK_REPO_A.id }),
    ).rejects.toMatchObject({ code: 'HAS_WORKSPACES' });

    expect(mockDao.remove).not.toHaveBeenCalled();
  });
});
