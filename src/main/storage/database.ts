/// <reference types="vite/client" />
import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'path';
import os from 'os';

let db: Database.Database | null = null;

// Bundle the migration SQL files directly into the build as strings. Reading
// them from disk at runtime (fs.readdirSync) fails once the app is packaged
// into an asar archive, where the .sql files are not copied next to the JS.
const migrationSources = import.meta.glob('./migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export function initDatabase(): Database.Database {
  if (db) return db;

  // Under E2E (EASY_AGENTS_TEST=1) use a unique throwaway database per launch
  // so each test starts from a clean schema and state never leaks between runs.
  const dbPath =
    process.env.EASY_AGENTS_TEST === '1'
      ? path.join(os.tmpdir(), `easy-agents-e2e-${process.pid}-${Date.now()}.db`)
      : path.join(app.getPath('userData'), 'easy-agents.db');

  db = new Database(dbPath);

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = -32000'); // 32MB cache

  runMigrations(db);

  return db;
}

function runMigrations(database: Database.Database): void {
  // Ensure migrations tracking table exists
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const applied = new Set(
    database
      .prepare('SELECT version FROM schema_migrations ORDER BY version')
      .all()
      .map((row) => (row as { version: number }).version),
  );

  // Sort by file path so migrations apply in ascending version order.
  const migrations = Object.entries(migrationSources).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  for (const [filePath, sql] of migrations) {
    const fileName = filePath.split('/').pop() ?? filePath;
    const version = parseInt(fileName.split('-')[0], 10);
    if (applied.has(version)) continue;

    database.transaction(() => {
      database.exec(sql);
      database
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(version, new Date().toISOString());
    })();
  }
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}
