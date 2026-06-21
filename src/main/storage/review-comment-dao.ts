import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './database.js';
import type { ReviewComment, ReviewCommentStatus } from '../../shared/types/entities.js';

interface ReviewCommentRow {
  id: string;
  workspace_id: string;
  file_path: string;
  start_line: number;
  start_side: 'old' | 'new';
  end_line: number;
  end_side: 'old' | 'new';
  comment_text: string;
  status: ReviewCommentStatus;
  created_at: string;
  sent_at: string | null;
}

function rowToReviewComment(row: ReviewCommentRow): ReviewComment {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    filePath: row.file_path,
    startLine: row.start_line,
    startSide: row.start_side,
    endLine: row.end_line,
    endSide: row.end_side,
    commentText: row.comment_text,
    status: row.status,
    createdAt: row.created_at,
    sentAt: row.sent_at,
  };
}

export function insert(data: {
  workspaceId: string;
  filePath: string;
  startLine: number;
  startSide: 'old' | 'new';
  endLine: number;
  endSide: 'old' | 'new';
  commentText: string;
}): ReviewComment {
  const db = getDatabase();
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO review_comments (id, workspace_id, file_path, start_line, start_side, end_line, end_side, comment_text, status, created_at, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, NULL)`,
  ).run(id, data.workspaceId, data.filePath, data.startLine, data.startSide, data.endLine, data.endSide, data.commentText, now);
  return rowToReviewComment(
    db.prepare<string, ReviewCommentRow>('SELECT * FROM review_comments WHERE id = ?').get(id)!,
  );
}

export function findById(id: string): ReviewComment | null {
  const row = getDatabase()
    .prepare<string, ReviewCommentRow>('SELECT * FROM review_comments WHERE id = ?')
    .get(id);
  return row !== undefined ? rowToReviewComment(row) : null;
}

export function listDraft(workspaceId: string): ReviewComment[] {
  return getDatabase()
    .prepare<string, ReviewCommentRow>(
      `SELECT * FROM review_comments WHERE workspace_id = ? AND status = 'Draft' ORDER BY created_at ASC`,
    )
    .all(workspaceId)
    .map(rowToReviewComment);
}

export function listArchived(workspaceId: string): ReviewComment[] {
  return getDatabase()
    .prepare<string, ReviewCommentRow>(
      `SELECT * FROM review_comments WHERE workspace_id = ? AND status = 'Sent' ORDER BY sent_at DESC`,
    )
    .all(workspaceId)
    .map(rowToReviewComment);
}

export function markSent(workspaceId: string): void {
  const now = new Date().toISOString();
  getDatabase()
    .prepare(
      `UPDATE review_comments SET status = 'Sent', sent_at = ? WHERE workspace_id = ? AND status = 'Draft'`,
    )
    .run(now, workspaceId);
}

export function deleteComment(id: string): void {
  getDatabase().prepare('DELETE FROM review_comments WHERE id = ?').run(id);
}
