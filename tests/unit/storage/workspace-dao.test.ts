import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the database module so no native binary is needed.
const mockRun = vi.fn().mockReturnValue({ changes: 1 });
const mockGet = vi.fn();
const mockAll = vi.fn().mockReturnValue([]);
const mockPrepare = vi.fn().mockReturnValue({ run: mockRun, get: mockGet, all: mockAll });

vi.mock('../../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => ({
    prepare: mockPrepare,
  })),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';

const WORKSPACE_ROW = {
  id: 'ws-1',
  repository_id: 'repo-1',
  branch_name: 'fix-login',
  worktree_path: '/tmp/fix-login',
  base_branch: 'main',
  status: 'Started',
  title: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRun.mockReturnValue({ changes: 1 });
  mockGet.mockReturnValue(WORKSPACE_ROW);
  mockAll.mockReturnValue([WORKSPACE_ROW]);
  mockPrepare.mockReturnValue({ run: mockRun, get: mockGet, all: mockAll });
});

describe('Workspace.title field mapping', () => {
  it('maps title: null row correctly', () => {
    mockGet.mockReturnValue({ ...WORKSPACE_ROW, title: null });
    const ws = workspaceDao.findById('ws-1');
    expect(ws?.title).toBeNull();
  });

  it('maps title: string row correctly', () => {
    mockGet.mockReturnValue({ ...WORKSPACE_ROW, title: 'Fix login redirect loop' });
    const ws = workspaceDao.findById('ws-1');
    expect(ws?.title).toBe('Fix login redirect loop');
  });

  it('maps missing title (undefined) to null', () => {
    const { title: _omit, ...rowWithoutTitle } = WORKSPACE_ROW;
    mockGet.mockReturnValue(rowWithoutTitle);
    const ws = workspaceDao.findById('ws-1');
    expect(ws?.title).toBeNull();
  });

  it('list() returns workspaces with title field', () => {
    mockAll.mockReturnValue([{ ...WORKSPACE_ROW, title: 'Some title' }]);
    const workspaces = workspaceDao.list();
    expect(workspaces[0]?.title).toBe('Some title');
  });
});

describe('workspaceDao.setTitle()', () => {
  it('calls UPDATE with correct title and id', () => {
    workspaceDao.setTitle('ws-1', 'Fix login redirect loop');
    expect(mockPrepare).toHaveBeenCalledWith(
      expect.stringContaining('title'),
    );
    expect(mockRun).toHaveBeenCalled();
    const runArgs: unknown[] = mockRun.mock.calls[0] as unknown[];
    expect(runArgs).toContain('Fix login redirect loop');
    expect(runArgs).toContain('ws-1');
  });

  it('returns null when no workspace was found (changes = 0)', () => {
    mockRun.mockReturnValue({ changes: 0 });
    const result = workspaceDao.setTitle('nonexistent', 'Title');
    expect(result).toBeNull();
  });

  it('returns the updated workspace on success', () => {
    mockGet.mockReturnValue({ ...WORKSPACE_ROW, title: 'Fix login redirect loop' });
    const result = workspaceDao.setTitle('ws-1', 'Fix login redirect loop');
    expect(result).not.toBeNull();
    expect(result?.title).toBe('Fix login redirect loop');
  });

  it('does not change branchName when setting title', () => {
    mockGet.mockReturnValue({ ...WORKSPACE_ROW, title: 'Some title' });
    const result = workspaceDao.setTitle('ws-1', 'Some title');
    expect(result?.branchName).toBe('fix-login');
  });

  it('bumps updated_at (passes a fresh timestamp to UPDATE)', () => {
    workspaceDao.setTitle('ws-1', 'Some title');
    const runArgs: unknown[] = mockRun.mock.calls[0] as unknown[];
    const timestamp = runArgs.find((a) => typeof a === 'string' && a.includes('T'));
    expect(timestamp).toBeDefined();
  });
});
