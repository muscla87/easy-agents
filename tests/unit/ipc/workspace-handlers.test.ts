import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace, WorkspaceWithPR, Repository } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// DAO mocks — hoisted before the modules under test are imported.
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

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
  execSync: vi.fn(),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as repoDao from '../../../src/main/storage/repository-dao.js';
import { execFileSync } from 'child_process';
import {
  handleWorkspaceList,
  handleWorkspaceSetStatus,
  handleWorkspaceGetPendingChanges,
  handleWorkspaceDelete,
} from '../../../src/main/ipc/workspace-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockRepoDao = vi.mocked(repoDao);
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
  id: 'ws-1',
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
});

// ---------------------------------------------------------------------------
// handleWorkspaceList
// ---------------------------------------------------------------------------

describe('handleWorkspaceList', () => {
  it('returns an empty array when the DAO has no workspaces', async () => {
    mockWorkspaceDao.list.mockReturnValue([]);
    mockRepoDao.list.mockReturnValue([]);

    const result = await handleWorkspaceList();

    expect(result).toEqual([]);
  });

  it('returns WorkspaceWithPR[] with pullRequest=null and repositoryName from matching repo', async () => {
    mockWorkspaceDao.list.mockReturnValue([MOCK_WORKSPACE]);
    mockRepoDao.list.mockReturnValue([MOCK_REPO]);

    const result = await handleWorkspaceList();

    expect(result).toHaveLength(1);

    const item = result[0] as WorkspaceWithPR;
    expect(item.id).toBe(MOCK_WORKSPACE.id);
    expect(item.pullRequest).toBeNull();
    expect(item.repositoryName).toBe(MOCK_REPO.name);
  });
});

// ---------------------------------------------------------------------------
// handleWorkspaceSetStatus
// ---------------------------------------------------------------------------

describe('handleWorkspaceSetStatus', () => {
  it('success: returns the updated workspace when found', async () => {
    const updated: Workspace = { ...MOCK_WORKSPACE, status: 'InProgress' };

    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockWorkspaceDao.setStatus.mockReturnValue(updated);

    const result = await handleWorkspaceSetStatus({ id: 'ws-1', status: 'InProgress' });

    expect(result).toEqual(updated);
    expect(mockWorkspaceDao.setStatus).toHaveBeenCalledWith('ws-1', 'InProgress');
  });

  it('NOT_FOUND: rejects with code NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleWorkspaceSetStatus({ id: 'no-such-id', status: 'InProgress' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(mockWorkspaceDao.setStatus).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// handleWorkspaceGetPendingChanges
// ---------------------------------------------------------------------------

describe('handleWorkspaceGetPendingChanges', () => {
  it('no-changes: returns { count: 0 } when git status --porcelain returns empty string', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockExec.mockReturnValue('' as unknown as Buffer);

    const result = await handleWorkspaceGetPendingChanges({ id: 'ws-1' });

    expect(result).toEqual({ count: 0 });
  });

  it('two-changes: returns { count: 2 } when git status reports two modified files', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockExec.mockReturnValue('M file1.ts\nA file2.ts\n' as unknown as Buffer);

    const result = await handleWorkspaceGetPendingChanges({ id: 'ws-1' });

    expect(result).toEqual({ count: 2 });
  });

  it('NOT_FOUND: rejects with code NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleWorkspaceGetPendingChanges({ id: 'no-such-id' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

// ---------------------------------------------------------------------------
// handleWorkspaceDelete
// ---------------------------------------------------------------------------

describe('handleWorkspaceDelete', () => {
  it('force-true: removes the worktree and deletes from DAO even when pending changes exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);

    // git status --porcelain returns one changed file
    mockExec.mockReturnValueOnce('M file1.ts\n' as unknown as Buffer);
    // git worktree remove (or rm -rf equivalent) returns success
    mockExec.mockReturnValue('' as unknown as Buffer);

    await handleWorkspaceDelete({ id: 'ws-1', force: true });

    expect(mockWorkspaceDao.deleteWorkspace).toHaveBeenCalledWith('ws-1');
  });

  it('pending-changes-no-force: rejects with code PENDING_CHANGES when changes exist and force=false', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);

    // git status --porcelain returns one changed file
    mockExec.mockReturnValue('M file1.ts\n' as unknown as Buffer);

    await expect(
      handleWorkspaceDelete({ id: 'ws-1', force: false }),
    ).rejects.toMatchObject({ code: 'PENDING_CHANGES' });

    expect(mockWorkspaceDao.deleteWorkspace).not.toHaveBeenCalled();
  });

  it('NOT_FOUND: rejects with code NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleWorkspaceDelete({ id: 'no-such-id', force: false }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(mockWorkspaceDao.deleteWorkspace).not.toHaveBeenCalled();
  });
});
