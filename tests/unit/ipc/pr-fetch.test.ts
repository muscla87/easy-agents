import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace, PullRequest } from '@shared/types/entities.js';

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  findById: vi.fn(),
}));

vi.mock('../../../src/main/storage/pull-request-dao.js', () => ({
  upsert: vi.fn(),
  deletePullRequest: vi.fn(),
  findByWorkspaceId: vi.fn(),
}));

vi.mock('../../../src/main/gh/pr-fetcher.js', () => ({
  fetchPullRequest: vi.fn(),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as prDao from '../../../src/main/storage/pull-request-dao.js';
import * as prFetcher from '../../../src/main/gh/pr-fetcher.js';
import { handlePrFetch } from '../../../src/main/ipc/pr-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockPrDao = vi.mocked(prDao);
const mockPrFetcher = vi.mocked(prFetcher);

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

const MOCK_PR: PullRequest = {
  id: 'pr-1',
  workspaceId: 'ws-1',
  prNumber: 42,
  title: 'Add cool wizard',
  url: 'https://github.com/acme/repo/pull/42',
  state: 'Open',
  lastFetchedAt: '2026-01-02T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handlePrFetch', () => {
  it('returns and upserts the PullRequest when gh finds one', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPrFetcher.fetchPullRequest.mockReturnValue({
      prNumber: 42,
      title: 'Add cool wizard',
      url: 'https://github.com/acme/repo/pull/42',
      state: 'Open',
    });
    mockPrDao.upsert.mockReturnValue(MOCK_PR);

    const result = await handlePrFetch({ workspaceId: 'ws-1' });

    expect(result).toEqual(MOCK_PR);
    expect(mockPrFetcher.fetchPullRequest).toHaveBeenCalledWith(
      MOCK_WORKSPACE.worktreePath,
      MOCK_WORKSPACE.branchName,
    );
    expect(mockPrDao.upsert).toHaveBeenCalled();
  });

  it('returns null and clears stored PR when no PR exists for the branch', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPrFetcher.fetchPullRequest.mockReturnValue(null);

    const result = await handlePrFetch({ workspaceId: 'ws-1' });

    expect(result).toBeNull();
    expect(mockPrDao.deletePullRequest).toHaveBeenCalledWith('ws-1');
    expect(mockPrDao.upsert).not.toHaveBeenCalled();
  });

  it('rejects with GH_NOT_AVAILABLE when gh is missing or unauthenticated', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPrFetcher.fetchPullRequest.mockImplementation(() => {
      throw { code: 'GH_NOT_AVAILABLE', message: 'gh not found' };
    });

    await expect(handlePrFetch({ workspaceId: 'ws-1' })).rejects.toMatchObject({
      code: 'GH_NOT_AVAILABLE',
    });
  });

  it('rejects with GH_RATE_LIMITED when gh reports a rate limit', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPrFetcher.fetchPullRequest.mockImplementation(() => {
      throw { code: 'GH_RATE_LIMITED', message: 'API rate limit exceeded' };
    });

    await expect(handlePrFetch({ workspaceId: 'ws-1' })).rejects.toMatchObject({
      code: 'GH_RATE_LIMITED',
    });
  });

  it('rejects with WORKSPACE_NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(handlePrFetch({ workspaceId: 'no-such' })).rejects.toMatchObject({
      code: 'WORKSPACE_NOT_FOUND',
    });
    expect(mockPrFetcher.fetchPullRequest).not.toHaveBeenCalled();
  });
});
