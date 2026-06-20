import { getDatabase } from './database.js';

interface SettingRow {
  value: string;
}

export function get(key: string): string | null {
  const row = getDatabase()
    .prepare<string, SettingRow>('SELECT value FROM app_settings WHERE key = ?')
    .get(key);
  return row ? row.value : null;
}

export function set(key: string, value: string): void {
  getDatabase()
    .prepare(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}
