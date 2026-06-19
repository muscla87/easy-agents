import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './database.js';
import type { PullRequest, PullRequestState } from '../../shared/types/entities.js';

interface PullRequestRow {
  id: string;
  workspace_id: string;
  pr_number: number;
  title: string;
  url: string;
  state: PullRequestState;
  last_fetched_at: string;
}

function rowToPullRequest(row: PullRequestRow): PullRequest {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    prNumber: row.pr_number,
    title: row.title,
    url: row.url,
    state: row.state,
    lastFetchedAt: row.last_fetched_at,
  };
}

export function upsert(data: {
  workspaceId: string;
  prNumber: number;
  title: string;
  url: string;
  state: PullRequestState;
}): PullRequest {
  const db = getDatabase();
  const now = new Date().toISOString();
  const newId = uuidv4();
  // Preserve the existing id if a row already exists for this workspace_id
  db.prepare(
    `INSERT INTO pull_requests (id, workspace_id, pr_number, title, url, state, last_fetched_at)
     VALUES (COALESCE((SELECT id FROM pull_requests WHERE workspace_id = ?), ?), ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspace_id) DO UPDATE SET
       pr_number = excluded.pr_number,
       title = excluded.title,
       url = excluded.url,
       state = excluded.state,
       last_fetched_at = excluded.last_fetched_at`,
  ).run(data.workspaceId, newId, data.workspaceId, data.prNumber, data.title, data.url, data.state, now);
  return rowToPullRequest(
    db
      .prepare<string, PullRequestRow>('SELECT * FROM pull_requests WHERE workspace_id = ?')
      .get(data.workspaceId)!,
  );
}

export function findByWorkspaceId(workspaceId: string): PullRequest | null {
  const row = getDatabase()
    .prepare<string, PullRequestRow>('SELECT * FROM pull_requests WHERE workspace_id = ?')
    .get(workspaceId);
  return row ? rowToPullRequest(row) : null;
}

export function deletePullRequest(workspaceId: string): void {
  getDatabase().prepare('DELETE FROM pull_requests WHERE workspace_id = ?').run(workspaceId);
}
