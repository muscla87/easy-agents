import { handle } from './registry.js';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as commentDao from '../storage/review-comment-dao.js';
import * as ptyManager from '../terminal/pty-manager.js';
import type { DiffSide, ReviewComment } from '../../shared/types/entities.js';
import { formatLineRef } from '../../shared/comments/line-ref.js';
import type {
  IpcError,
  CommentAddArgs,
  CommentAddResult,
  CommentListDraftArgs,
  CommentListDraftResult,
  CommentListArchivedArgs,
  CommentListArchivedResult,
  CommentSendAllArgs,
  CommentSendAllResult,
  CommentDeleteArgs,
} from '../../shared/types/index.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handleCommentAdd(args: CommentAddArgs): Promise<CommentAddResult> {
  const ws = workspaceDao.findById(args.workspaceId);
  if (!ws) {
    throw ipcError('WORKSPACE_NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }
  if (!Number.isInteger(args.startLine) || args.startLine <= 0 ||
      !Number.isInteger(args.endLine)   || args.endLine <= 0) {
    throw ipcError('INVALID_LINE', 'startLine and endLine must be positive integers.');
  }
  const validSides: DiffSide[] = ['old', 'new'];
  if (!validSides.includes(args.startSide) || !validSides.includes(args.endSide)) {
    throw ipcError('INVALID_SIDE', 'startSide and endSide must be "old" or "new".');
  }
  if (args.startSide === args.endSide && args.endLine < args.startLine) {
    throw ipcError('INVALID_RANGE', 'endLine must be >= startLine when sides are equal.');
  }
  if (args.text.trim() === '') {
    throw ipcError('EMPTY_COMMENT', 'Comment text must not be empty.');
  }
  return commentDao.insert({
    workspaceId: args.workspaceId,
    filePath: args.filePath,
    startLine: args.startLine,
    startSide: args.startSide,
    endLine: args.endLine,
    endSide: args.endSide,
    commentText: args.text.trim(),
  });
}

export async function handleCommentListDraft(
  args: CommentListDraftArgs,
): Promise<CommentListDraftResult> {
  return commentDao.listDraft(args.workspaceId);
}

export async function handleCommentListArchived(
  args: CommentListArchivedArgs,
): Promise<CommentListArchivedResult> {
  return commentDao.listArchived(args.workspaceId);
}

export async function handleCommentDelete(args: CommentDeleteArgs): Promise<void> {
  const comment = commentDao.findById(args.id);
  if (!comment) {
    throw ipcError('NOT_FOUND', `Comment not found: ${args.id}`);
  }
  if (comment.status === 'Sent') {
    throw ipcError('ALREADY_SENT', 'Cannot delete a comment that has already been sent.');
  }
  commentDao.deleteComment(args.id);
}

/** Format draft comments as a structured Markdown block for the Claude prompt. */
function formatCommentBlock(comments: ReviewComment[]): string {
  const items = comments
    .map((c, i) => `${i + 1}. \`${c.filePath}:${formatLineRef(c)}\` — ${c.commentText}`)
    .join('\n');
  return [
    '',
    '--- Review comments from Easy Agents ---',
    'Please address the following inline review comments:',
    items,
    '--- end review comments ---',
    '',
  ].join('\n');
}

export async function handleCommentSendAll(
  args: CommentSendAllArgs,
): Promise<CommentSendAllResult> {
  const ws = workspaceDao.findById(args.workspaceId);
  if (!ws) {
    throw ipcError('WORKSPACE_NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }
  const drafts = commentDao.listDraft(args.workspaceId);
  if (drafts.length === 0) {
    throw ipcError('NO_DRAFT_COMMENTS', 'There are no draft comments to send.');
  }
  const claude = ptyManager
    .getAllSessions()
    .find((s) => s.workspaceId === args.workspaceId && s.type === 'claude');
  if (!claude) {
    throw ipcError('NO_ACTIVE_TERMINAL', 'No active Claude terminal for this workspace.');
  }

  ptyManager.sendInput(claude.terminalId, formatCommentBlock(drafts));
  commentDao.markSent(args.workspaceId);

  return { commentCount: drafts.length };
}

export function registerCommentHandlers(): void {
  handle('comment:add', (_event, args: CommentAddArgs) => handleCommentAdd(args));
  handle('comment:listDraft', (_event, args: CommentListDraftArgs) =>
    handleCommentListDraft(args),
  );
  handle('comment:listArchived', (_event, args: CommentListArchivedArgs) =>
    handleCommentListArchived(args),
  );
  handle('comment:sendAll', (_event, args: CommentSendAllArgs) => handleCommentSendAll(args));
  handle('comment:delete', (_event, args: CommentDeleteArgs) => handleCommentDelete(args));
}
