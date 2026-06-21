import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Pure-JS SQLite substitute for unit tests.
//
// better-sqlite3 is compiled against the Electron ABI and cannot load under
// the system Node that Vitest uses. This fake stores rows in plain JS objects
// and parses the exact SQL shapes the DAO emits.
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;

function parseValues(valuesSql: string, params: unknown[]): unknown[] {
  // Tokenise the VALUES (...) clause, resolving ? to bound params,
  // string literals ('...') and NULL to their JS equivalents.
  const result: unknown[] = [];
  let paramIdx = 0;
  const inside = valuesSql.replace(/^\s*\(/, '').replace(/\)\s*$/, '');
  // Split by comma but respect single-quoted strings
  const tokens: string[] = [];
  let cur = '';
  let inStr = false;
  for (const ch of inside) {
    if (ch === "'" && !inStr) { inStr = true; cur += ch; }
    else if (ch === "'" && inStr) { inStr = false; cur += ch; }
    else if (ch === ',' && !inStr) { tokens.push(cur.trim()); cur = ''; }
    else { cur += ch; }
  }
  if (cur.trim()) tokens.push(cur.trim());

  for (const tok of tokens) {
    if (tok === '?') { result.push(params[paramIdx++]); }
    else if (tok.toUpperCase() === 'NULL') { result.push(null); }
    else if (tok.startsWith("'") && tok.endsWith("'")) { result.push(tok.slice(1, -1)); }
    else { result.push(tok); }
  }
  return result;
}

function makeFakeDatabase() {
  const tables: Record<string, Row[]> = { review_comments: [] };

  function prepare(sql: string) {
    const trimmed = sql.trim();
    return {
      run(...params: unknown[]) {
        // Named INSERT: INSERT INTO <table> (<cols>) VALUES (...)
        const namedM = trimmed.match(/^INSERT\s+INTO\s+(\w+)\s*\(([^)]+)\)\s+VALUES\s*(\([\s\S]+?\))\s*$/i);
        if (namedM) {
          const table = namedM[1]!;
          const cols = namedM[2]!.split(',').map((c) => c.trim());
          const vals = parseValues(namedM[3]!, params);
          const row: Row = {};
          cols.forEach((col, i) => { row[col] = vals[i] ?? null; });
          if (!tables[table]) tables[table] = [];
          tables[table]!.push(row);
          return { changes: 1, lastInsertRowid: 0 };
        }
        // Direct INSERT: INSERT INTO <table> VALUES (...)
        const directM = trimmed.match(/^INSERT\s+INTO\s+(\w+)\s+VALUES\s*(\([\s\S]+?\))\s*$/i);
        if (directM) {
          const table = directM[1]!;
          const vals = parseValues(directM[2]!, params);
          if (!tables[table]) tables[table] = [];
          // We'll need column names for this table — direct inserts use schema order
          const REVIEW_COLS = [
            'id', 'workspace_id', 'file_path',
            'start_line', 'start_side', 'end_line', 'end_side',
            'comment_text', 'status', 'created_at', 'sent_at',
          ];
          const row: Row = {};
          REVIEW_COLS.forEach((col, i) => { row[col] = vals[i] ?? null; });
          tables[table]!.push(row);
          return { changes: 1, lastInsertRowid: 0 };
        }
        // UPDATE review_comments SET status = 'Sent', sent_at = ? WHERE workspace_id = ? AND status = 'Draft'
        if (/^UPDATE\s+review_comments\s+SET\s+status/i.test(trimmed)) {
          // params: [sentAt, workspaceId]
          const sentAt = params[0];
          const wsId = params[1];
          tables['review_comments'] = (tables['review_comments'] ?? []).map((r) => {
            if (r['workspace_id'] !== wsId || r['status'] !== 'Draft') return r;
            return { ...r, status: 'Sent', sent_at: sentAt };
          });
          return { changes: 1, lastInsertRowid: 0 };
        }
        // DELETE
        const delM = trimmed.match(/^DELETE\s+FROM\s+(\w+)\s+WHERE\s+id\s*=\s*\?/i);
        if (delM) {
          if (tables[delM[1]!]) {
            tables[delM[1]!] = tables[delM[1]!]!.filter((r) => r['id'] !== params[0]);
          }
          return { changes: 1, lastInsertRowid: 0 };
        }
        return { changes: 0, lastInsertRowid: 0 };
      },
      get(...params: unknown[]): Row | undefined {
        const rows = tables['review_comments'] ?? [];
        if (/WHERE\s+id\s*=\s*\?/i.test(trimmed)) {
          return rows.find((r) => r['id'] === params[0]);
        }
        return undefined;
      },
      all(...params: unknown[]): Row[] {
        const rows = tables['review_comments'] ?? [];
        const wsMatch = /WHERE\s+workspace_id\s*=\s*\?/i.test(trimmed);
        const statusM = trimmed.match(/AND\s+status\s*=\s*'(\w+)'/i);
        let filtered = rows;
        if (wsMatch) filtered = filtered.filter((r) => r['workspace_id'] === params[0]);
        if (statusM) filtered = filtered.filter((r) => r['status'] === statusM[1]);
        return filtered;
      },
    };
  }

  return {
    pragma: vi.fn(),
    exec: vi.fn(),
    prepare,
    _tables: tables,
  };
}

type FakeDb = ReturnType<typeof makeFakeDatabase>;
let fakeDb: FakeDb;

vi.mock('../../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => fakeDb),
}));

import { getDatabase } from '../../../src/main/storage/database.js';
import * as commentDao from '../../../src/main/storage/review-comment-dao.js';

beforeAll(() => {
  fakeDb = makeFakeDatabase();
  vi.mocked(getDatabase).mockReturnValue(fakeDb as unknown as ReturnType<typeof getDatabase>);
});

beforeEach(() => {
  fakeDb._tables['review_comments'] = [];
});

describe('review-comment-dao range round-trip', () => {
  it('inserts a range comment and reads back all range fields', () => {
    const comment = commentDao.insert({
      workspaceId: 'ws1',
      filePath: 'src/foo.ts',
      startLine: 5,
      startSide: 'new',
      endLine: 12,
      endSide: 'new',
      commentText: 'refactor this',
    });

    expect(comment.startLine).toBe(5);
    expect(comment.startSide).toBe('new');
    expect(comment.endLine).toBe(12);
    expect(comment.endSide).toBe('new');
    expect(comment.commentText).toBe('refactor this');
    expect(comment.status).toBe('Draft');
    expect(comment.filePath).toBe('src/foo.ts');
  });

  it('inserts a single-line comment (start === end, same side)', () => {
    const comment = commentDao.insert({
      workspaceId: 'ws1',
      filePath: 'src/bar.ts',
      startLine: 42,
      startSide: 'new',
      endLine: 42,
      endSide: 'new',
      commentText: 'typo',
    });

    expect(comment.startLine).toBe(42);
    expect(comment.endLine).toBe(42);
    expect(comment.startSide).toBe(comment.endSide);
  });

  it('reads a legacy-backfilled row (start_line = end_line, sides = new)', () => {
    fakeDb._tables['review_comments']!.push({
      id: 'legacy-1',
      workspace_id: 'ws1',
      file_path: 'old.ts',
      start_line: 7,
      start_side: 'new',
      end_line: 7,
      end_side: 'new',
      comment_text: 'old comment',
      status: 'Draft',
      created_at: '2025-01-01T00:00:00Z',
      sent_at: null,
    });

    const found = commentDao.findById('legacy-1');
    expect(found).not.toBeNull();
    expect(found!.startLine).toBe(7);
    expect(found!.endLine).toBe(7);
    expect(found!.startSide).toBe('new');
    expect(found!.endSide).toBe('new');
  });

  it('listDraft returns range comments for the workspace', () => {
    commentDao.insert({ workspaceId: 'ws1', filePath: 'a.ts', startLine: 1, startSide: 'new', endLine: 3, endSide: 'new', commentText: 'one' });
    commentDao.insert({ workspaceId: 'ws1', filePath: 'b.ts', startLine: 10, startSide: 'old', endLine: 10, endSide: 'old', commentText: 'two' });

    const drafts = commentDao.listDraft('ws1');
    expect(drafts).toHaveLength(2);
    expect(drafts[0]!.startLine).toBe(1);
    expect(drafts[1]!.startLine).toBe(10);
  });

  it('listArchived returns only Sent comments for the workspace', () => {
    // Insert a draft that should NOT appear in archived list
    commentDao.insert({ workspaceId: 'ws1', filePath: 'x.ts', startLine: 1, startSide: 'new', endLine: 1, endSide: 'new', commentText: 'draft' });
    // Seed a sent comment directly
    fakeDb._tables['review_comments']!.push({
      id: 'sent-1',
      workspace_id: 'ws1',
      file_path: 'y.ts',
      start_line: 5,
      start_side: 'new',
      end_line: 10,
      end_side: 'new',
      comment_text: 'already sent',
      status: 'Sent',
      created_at: '2026-01-01T00:00:00Z',
      sent_at: '2026-01-02T00:00:00Z',
    });

    const archived = commentDao.listArchived('ws1');
    expect(archived).toHaveLength(1);
    expect(archived[0]!.id).toBe('sent-1');
    expect(archived[0]!.status).toBe('Sent');
    expect(archived[0]!.startLine).toBe(5);
    expect(archived[0]!.endLine).toBe(10);
  });

  it('markSent transitions all Draft comments for the workspace to Sent', () => {
    const c1 = commentDao.insert({ workspaceId: 'ws1', filePath: 'a.ts', startLine: 1, startSide: 'new', endLine: 1, endSide: 'new', commentText: 'first' });
    const c2 = commentDao.insert({ workspaceId: 'ws1', filePath: 'b.ts', startLine: 2, startSide: 'new', endLine: 5, endSide: 'new', commentText: 'second' });

    commentDao.markSent('ws1');

    const drafts = commentDao.listDraft('ws1');
    expect(drafts).toHaveLength(0);

    const row1 = fakeDb._tables['review_comments']!.find((r) => r['id'] === c1.id);
    const row2 = fakeDb._tables['review_comments']!.find((r) => r['id'] === c2.id);
    expect(row1!['status']).toBe('Sent');
    expect(row2!['status']).toBe('Sent');
    expect(row1!['sent_at']).not.toBeNull();
  });

  it('deleteComment removes only the specified comment by id', () => {
    const c1 = commentDao.insert({ workspaceId: 'ws1', filePath: 'a.ts', startLine: 1, startSide: 'new', endLine: 1, endSide: 'new', commentText: 'keep me' });
    const c2 = commentDao.insert({ workspaceId: 'ws1', filePath: 'b.ts', startLine: 2, startSide: 'new', endLine: 2, endSide: 'new', commentText: 'delete me' });

    commentDao.deleteComment(c2.id);

    expect(commentDao.findById(c2.id)).toBeNull();
    expect(commentDao.findById(c1.id)).not.toBeNull();
  });
});
