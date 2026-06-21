import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace, DiffResult } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// Module mocks — hoisted before the module under test is imported.
// ---------------------------------------------------------------------------

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  findById: vi.fn(),
}));

vi.mock('../../../src/main/git/diff-computer.js', () => ({
  computeUncommittedDiff: vi.fn(),
  computeBranchDiff: vi.fn(),
}));

vi.mock('../../../src/main/git/file-watcher.js', () => ({
  ensureWatching: vi.fn(),
  stopWatching: vi.fn(),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as diffComputer from '../../../src/main/git/diff-computer.js';
import * as fileWatcher from '../../../src/main/git/file-watcher.js';
import {
  handleDiffGetUncommitted,
  handleDiffGetBranchDiff,
} from '../../../src/main/ipc/diff-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockDiffComputer = vi.mocked(diffComputer);
const mockFileWatcher = vi.mocked(fileWatcher);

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

const SAMPLE_DIFF: DiffResult = {
  files: [
    {
      path: 'src/index.ts',
      status: 'modified',
      additions: 2,
      deletions: 1,
      hunks: [
        {
          oldStart: 1,
          oldLines: 3,
          newStart: 1,
          newLines: 4,
          content: '@@ -1,3 +1,4 @@\n context\n-old\n+new\n+added\n',
        },
      ],
    },
  ],
  totalAdditions: 2,
  totalDeletions: 1,
};

const EMPTY_DIFF: DiffResult = { files: [], totalAdditions: 0, totalDeletions: 0 };

const mockMainWindow = {
  webContents: { send: vi.fn() },
} as unknown as import('electron').BrowserWindow;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleDiffGetUncommitted', () => {
  it('returns the DiffResult for a workspace with changes', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeUncommittedDiff.mockReturnValue(SAMPLE_DIFF);

    const result = await handleDiffGetUncommitted({ workspaceId: 'ws-1' }, mockMainWindow);

    expect(result).toEqual(SAMPLE_DIFF);
    expect(mockDiffComputer.computeUncommittedDiff).toHaveBeenCalledWith(MOCK_WORKSPACE.worktreePath);
  });

  it('returns an empty DiffResult when there are no changes', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeUncommittedDiff.mockReturnValue(EMPTY_DIFF);

    const result = await handleDiffGetUncommitted({ workspaceId: 'ws-1' }, mockMainWindow);

    expect(result).toEqual(EMPTY_DIFF);
  });

  it('starts the file watcher for the worktree', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeUncommittedDiff.mockReturnValue(EMPTY_DIFF);

    await handleDiffGetUncommitted({ workspaceId: 'ws-1' }, mockMainWindow);

    expect(mockFileWatcher.ensureWatching).toHaveBeenCalledWith(
      'ws-1',
      MOCK_WORKSPACE.worktreePath,
      expect.any(Function),
    );
  });

  it('rejects with WORKSPACE_NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleDiffGetUncommitted({ workspaceId: 'no-such' }, mockMainWindow),
    ).rejects.toMatchObject({ code: 'WORKSPACE_NOT_FOUND' });

    expect(mockDiffComputer.computeUncommittedDiff).not.toHaveBeenCalled();
  });

  it('rejects with WORKTREE_NOT_ACCESSIBLE when diff computation throws', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeUncommittedDiff.mockImplementation(() => {
      throw new Error('ENOENT: worktree gone');
    });

    await expect(
      handleDiffGetUncommitted({ workspaceId: 'ws-1' }, mockMainWindow),
    ).rejects.toMatchObject({ code: 'WORKTREE_NOT_ACCESSIBLE' });
  });
});

describe('handleDiffGetBranchDiff', () => {
  it('returns the branch DiffResult computed against the base branch', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeBranchDiff.mockReturnValue(SAMPLE_DIFF);

    const result = await handleDiffGetBranchDiff({ workspaceId: 'ws-1' }, mockMainWindow);

    expect(result).toEqual(SAMPLE_DIFF);
    expect(mockDiffComputer.computeBranchDiff).toHaveBeenCalledWith(
      MOCK_WORKSPACE.worktreePath,
      MOCK_WORKSPACE.baseBranch,
    );
  });

  it('rejects with WORKSPACE_NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleDiffGetBranchDiff({ workspaceId: 'no-such' }, mockMainWindow),
    ).rejects.toMatchObject({ code: 'WORKSPACE_NOT_FOUND' });
  });

  it('rejects with WORKTREE_NOT_ACCESSIBLE when diff computation throws', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockDiffComputer.computeBranchDiff.mockImplementation(() => {
      throw new Error('bad object');
    });

    await expect(
      handleDiffGetBranchDiff({ workspaceId: 'ws-1' }, mockMainWindow),
    ).rejects.toMatchObject({ code: 'WORKTREE_NOT_ACCESSIBLE' });
  });
});
