import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace, ReviewComment } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// Module mocks — hoisted before the module under test is imported.
// ---------------------------------------------------------------------------

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  findById: vi.fn(),
}));

vi.mock('../../../src/main/storage/review-comment-dao.js', () => ({
  insert: vi.fn(),
  listDraft: vi.fn(),
  listArchived: vi.fn(),
  markSent: vi.fn(),
  deleteComment: vi.fn(),
  findById: vi.fn(),
}));

vi.mock('../../../src/main/terminal/pty-manager.js', () => ({
  getAllSessions: vi.fn(),
  sendInput: vi.fn(),
}));

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as commentDao from '../../../src/main/storage/review-comment-dao.js';
import * as ptyManager from '../../../src/main/terminal/pty-manager.js';
import {
  handleCommentAdd,
  handleCommentListDraft,
  handleCommentListArchived,
  handleCommentDelete,
  handleCommentSendAll,
} from '../../../src/main/ipc/comment-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockCommentDao = vi.mocked(commentDao);
const mockPtyManager = vi.mocked(ptyManager);

const MOCK_WORKSPACE: Workspace = {
  id: 'ws-1',
  repositoryId: 'repo-1',
  branchName: 'cool-wizard',
  worktreePath: '/repos/.worktrees/cool-wizard',
  baseBranch: 'main',
  status: 'Started',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const DRAFT_COMMENT: ReviewComment = {
  id: 'c-1',
  workspaceId: 'ws-1',
  filePath: 'src/index.ts',
  lineNumber: 42,
  commentText: 'please rename this',
  status: 'Draft',
  createdAt: '2026-01-01T00:00:00.000Z',
  sentAt: null,
};

const CLAUDE_SESSION = {
  terminalId: 'term-claude',
  workspaceId: 'ws-1',
  type: 'claude' as const,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleCommentAdd', () => {
  it('inserts and returns a draft comment for a valid request', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockCommentDao.insert.mockReturnValue(DRAFT_COMMENT);

    const result = await handleCommentAdd({
      workspaceId: 'ws-1',
      filePath: 'src/index.ts',
      lineNumber: 42,
      text: 'please rename this',
    });

    expect(result).toEqual(DRAFT_COMMENT);
    expect(mockCommentDao.insert).toHaveBeenCalledWith({
      workspaceId: 'ws-1',
      filePath: 'src/index.ts',
      lineNumber: 42,
      commentText: 'please rename this',
    });
  });

  it('rejects with WORKSPACE_NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleCommentAdd({ workspaceId: 'no', filePath: 'a', lineNumber: 1, text: 'x' }),
    ).rejects.toMatchObject({ code: 'WORKSPACE_NOT_FOUND' });
    expect(mockCommentDao.insert).not.toHaveBeenCalled();
  });

  it('rejects with INVALID_LINE when lineNumber is not positive', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);

    await expect(
      handleCommentAdd({ workspaceId: 'ws-1', filePath: 'a', lineNumber: 0, text: 'x' }),
    ).rejects.toMatchObject({ code: 'INVALID_LINE' });
    expect(mockCommentDao.insert).not.toHaveBeenCalled();
  });

  it('rejects with EMPTY_COMMENT when the text is blank', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);

    await expect(
      handleCommentAdd({ workspaceId: 'ws-1', filePath: 'a', lineNumber: 5, text: '   ' }),
    ).rejects.toMatchObject({ code: 'EMPTY_COMMENT' });
    expect(mockCommentDao.insert).not.toHaveBeenCalled();
  });
});

describe('handleCommentListDraft / handleCommentListArchived', () => {
  it('returns draft comments from the DAO', async () => {
    mockCommentDao.listDraft.mockReturnValue([DRAFT_COMMENT]);

    const result = await handleCommentListDraft({ workspaceId: 'ws-1' });

    expect(result).toEqual([DRAFT_COMMENT]);
    expect(mockCommentDao.listDraft).toHaveBeenCalledWith('ws-1');
  });

  it('returns archived comments from the DAO', async () => {
    const sent: ReviewComment = { ...DRAFT_COMMENT, status: 'Sent', sentAt: '2026-01-02T00:00:00.000Z' };
    mockCommentDao.listArchived.mockReturnValue([sent]);

    const result = await handleCommentListArchived({ workspaceId: 'ws-1' });

    expect(result).toEqual([sent]);
    expect(mockCommentDao.listArchived).toHaveBeenCalledWith('ws-1');
  });
});

describe('handleCommentDelete', () => {
  it('deletes a draft comment', async () => {
    mockCommentDao.findById.mockReturnValue(DRAFT_COMMENT);

    await handleCommentDelete({ id: 'c-1' });

    expect(mockCommentDao.deleteComment).toHaveBeenCalledWith('c-1');
  });

  it('rejects with NOT_FOUND when the comment does not exist', async () => {
    mockCommentDao.findById.mockReturnValue(null);

    await expect(handleCommentDelete({ id: 'no' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(mockCommentDao.deleteComment).not.toHaveBeenCalled();
  });

  it('rejects with ALREADY_SENT when the comment has been sent', async () => {
    mockCommentDao.findById.mockReturnValue({ ...DRAFT_COMMENT, status: 'Sent', sentAt: 'x' });

    await expect(handleCommentDelete({ id: 'c-1' })).rejects.toMatchObject({ code: 'ALREADY_SENT' });
    expect(mockCommentDao.deleteComment).not.toHaveBeenCalled();
  });
});

describe('handleCommentSendAll', () => {
  it('writes a structured block to the Claude PTY and marks comments sent', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockCommentDao.listDraft.mockReturnValue([DRAFT_COMMENT]);
    mockPtyManager.getAllSessions.mockReturnValue([CLAUDE_SESSION]);

    const result = await handleCommentSendAll({ workspaceId: 'ws-1' });

    expect(result).toEqual({ commentCount: 1 });
    expect(mockPtyManager.sendInput).toHaveBeenCalledTimes(1);
    const [termId, payload] = mockPtyManager.sendInput.mock.calls[0]!;
    expect(termId).toBe('term-claude');
    expect(payload).toContain('src/index.ts');
    expect(payload).toContain('42');
    expect(payload).toContain('please rename this');
    expect(mockCommentDao.markSent).toHaveBeenCalledWith('ws-1');
  });

  it('rejects with WORKSPACE_NOT_FOUND when the workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(handleCommentSendAll({ workspaceId: 'no' })).rejects.toMatchObject({
      code: 'WORKSPACE_NOT_FOUND',
    });
  });

  it('rejects with NO_DRAFT_COMMENTS when there are no draft comments', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockCommentDao.listDraft.mockReturnValue([]);

    await expect(handleCommentSendAll({ workspaceId: 'ws-1' })).rejects.toMatchObject({
      code: 'NO_DRAFT_COMMENTS',
    });
    expect(mockPtyManager.sendInput).not.toHaveBeenCalled();
  });

  it('rejects with NO_ACTIVE_TERMINAL when no Claude session is running', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockCommentDao.listDraft.mockReturnValue([DRAFT_COMMENT]);
    mockPtyManager.getAllSessions.mockReturnValue([]);

    await expect(handleCommentSendAll({ workspaceId: 'ws-1' })).rejects.toMatchObject({
      code: 'NO_ACTIVE_TERMINAL',
    });
    expect(mockCommentDao.markSent).not.toHaveBeenCalled();
  });
});
