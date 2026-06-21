import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './database.js';
import type { Workspace, WorkspaceStatus } from '../../shared/types/entities.js';

interface WorkspaceRow {
  id: string;
  repository_id: string | null;
  branch_name: string;
  worktree_path: string;
  base_branch: string;
  status: WorkspaceStatus;
  title: string | null;
  created_at: string;
  updated_at: string;
}

function rowToWorkspace(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    repositoryId: row.repository_id ?? '',
    branchName: row.branch_name,
    worktreePath: row.worktree_path,
    baseBranch: row.base_branch,
    status: row.status,
    title: row.title ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insert(data: {
  repositoryId: string;
  branchName: string;
  worktreePath: string;
  baseBranch: string;
}): Workspace {
  const db = getDatabase();
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO workspaces (id, repository_id, branch_name, worktree_path, base_branch, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Started', ?, ?)`,
  ).run(id, data.repositoryId, data.branchName, data.worktreePath, data.baseBranch, now, now);
  return rowToWorkspace(
    db.prepare<string, WorkspaceRow>('SELECT * FROM workspaces WHERE id = ?').get(id)!,
  );
}

export function list(): Workspace[] {
  return getDatabase()
    .prepare<[], WorkspaceRow>('SELECT * FROM workspaces ORDER BY updated_at DESC')
    .all()
    .map(rowToWorkspace);
}

export function findById(id: string): Workspace | null {
  const row = getDatabase()
    .prepare<string, WorkspaceRow>('SELECT * FROM workspaces WHERE id = ?')
    .get(id);
  return row ? rowToWorkspace(row) : null;
}

export function setStatus(id: string, status: WorkspaceStatus): Workspace | null {
  const db = getDatabase();
  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE workspaces SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, now, id);
  if (info.changes === 0) return null;
  return rowToWorkspace(
    db.prepare<string, WorkspaceRow>('SELECT * FROM workspaces WHERE id = ?').get(id)!,
  );
}

export function setTitle(id: string, title: string): Workspace | null {
  const db = getDatabase();
  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE workspaces SET title = ?, updated_at = ? WHERE id = ?')
    .run(title, now, id);
  if (info.changes === 0) return null;
  return rowToWorkspace(
    db.prepare<string, WorkspaceRow>('SELECT * FROM workspaces WHERE id = ?').get(id)!,
  );
}

export function deleteWorkspace(id: string): void {
  getDatabase().prepare('DELETE FROM workspaces WHERE id = ?').run(id);
}
