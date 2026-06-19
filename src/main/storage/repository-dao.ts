import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from './database.js';
import type { Repository } from '../../shared/types/entities.js';

interface RepositoryRow {
  id: string;
  name: string;
  absolute_path: string;
  created_at: string;
  last_accessed_at: string;
}

function rowToRepository(row: RepositoryRow): Repository {
  return {
    id: row.id,
    name: row.name,
    absolutePath: row.absolute_path,
    createdAt: row.created_at,
    lastAccessedAt: row.last_accessed_at,
  };
}

export function insert(data: { name: string; absolutePath: string }): Repository {
  const db = getDatabase();
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO repositories (id, name, absolute_path, created_at, last_accessed_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, data.name, data.absolutePath, now, now);
  return rowToRepository(
    db.prepare<string, RepositoryRow>('SELECT * FROM repositories WHERE id = ?').get(id)!,
  );
}

export function list(): Repository[] {
  return getDatabase()
    .prepare<[], RepositoryRow>('SELECT * FROM repositories ORDER BY last_accessed_at DESC')
    .all()
    .map(rowToRepository);
}

export function findByPath(absolutePath: string): Repository | null {
  const row = getDatabase()
    .prepare<string, RepositoryRow>('SELECT * FROM repositories WHERE absolute_path = ?')
    .get(absolutePath);
  return row ? rowToRepository(row) : null;
}

export function rename(id: string, name: string): Repository | null {
  const db = getDatabase();
  const info = db
    .prepare('UPDATE repositories SET name = ? WHERE id = ?')
    .run(name, id);
  if (info.changes === 0) return null;
  return rowToRepository(
    db.prepare<string, RepositoryRow>('SELECT * FROM repositories WHERE id = ?').get(id)!,
  );
}

export function remove(id: string): void {
  getDatabase().prepare('DELETE FROM repositories WHERE id = ?').run(id);
}
