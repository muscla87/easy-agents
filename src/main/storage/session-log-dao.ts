import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './database.js';
import type { SessionLog, SessionType } from '../../shared/types/entities.js';

interface SessionLogRow {
  id: string;
  workspace_id: string;
  session_type: SessionType;
  started_at: string;
  ended_at: string | null;
  log_file_path: string;
}

function rowToSessionLog(row: SessionLogRow): SessionLog {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    sessionType: row.session_type,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    logFilePath: row.log_file_path,
  };
}

export function insert(data: {
  workspaceId: string;
  sessionType: SessionType;
  logFilePath: string;
}): SessionLog {
  const db = getDatabase();
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO session_logs (id, workspace_id, session_type, started_at, ended_at, log_file_path)
     VALUES (?, ?, ?, ?, NULL, ?)`,
  ).run(id, data.workspaceId, data.sessionType, now, data.logFilePath);
  return rowToSessionLog(
    db.prepare<string, SessionLogRow>('SELECT * FROM session_logs WHERE id = ?').get(id)!,
  );
}

export function findLatestClaude(workspaceId: string): SessionLog | null {
  const row = getDatabase()
    .prepare<string, SessionLogRow>(
      `SELECT * FROM session_logs WHERE workspace_id = ? AND session_type = 'Claude'
       ORDER BY started_at DESC LIMIT 1`,
    )
    .get(workspaceId);
  return row ? rowToSessionLog(row) : null;
}

export function markEnded(id: string): void {
  const now = new Date().toISOString();
  getDatabase()
    .prepare('UPDATE session_logs SET ended_at = ? WHERE id = ?')
    .run(now, id);
}
