import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('child_process', () => ({ execFileSync: vi.fn() }));

import { execFileSync } from 'child_process';
import { parseUnifiedDiff, computeUncommittedDiff } from '../../src/main/git/diff-computer.js';

const mockExec = vi.mocked(execFileSync);

beforeEach(() => {
  vi.clearAllMocks();
});

const NEW_FILE_DIFF = [
  'diff --git a/newfile.txt b/newfile.txt',
  'new file mode 100644',
  'index 0000000..e5c5c55',
  '--- /dev/null',
  '+++ b/newfile.txt',
  '@@ -0,0 +1,2 @@',
  '+line one',
  '+line two',
  '',
].join('\n');

const DELETED_FILE_DIFF = [
  'diff --git a/gone.txt b/gone.txt',
  'deleted file mode 100644',
  'index e5c5c55..0000000',
  '--- a/gone.txt',
  '+++ /dev/null',
  '@@ -1,2 +0,0 @@',
  '-bye one',
  '-bye two',
  '',
].join('\n');

describe('parseUnifiedDiff', () => {
  it('parses a new file (--- /dev/null) as added with additions', () => {
    const result = parseUnifiedDiff(NEW_FILE_DIFF);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]).toMatchObject({ path: 'newfile.txt', status: 'added', additions: 2 });
    expect(result.totalAdditions).toBe(2);
  });

  it('parses a deleted file (+++ /dev/null) as deleted with deletions', () => {
    const result = parseUnifiedDiff(DELETED_FILE_DIFF);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]).toMatchObject({ path: 'gone.txt', status: 'deleted', deletions: 2 });
    expect(result.totalDeletions).toBe(2);
  });
});

describe('computeUncommittedDiff', () => {
  function wireGit(tracked: string, untrackedList: string, noIndexDiff: string): void {
    mockExec.mockImplementation((_cmd: unknown, rawArgs: unknown) => {
      const args = rawArgs as string[];
      if (args[0] === 'diff' && args[1] === 'HEAD') return tracked;
      if (args[0] === 'ls-files') return untrackedList;
      if (args[0] === 'diff' && args[1] === '--no-index') {
        // git diff --no-index exits 1 when the files differ; stdout holds the diff.
        const err = new Error('files differ') as Error & { status?: number; stdout?: string };
        err.status = 1;
        err.stdout = noIndexDiff;
        throw err;
      }
      return '';
    });
  }

  it('includes untracked (new) files that `git diff HEAD` omits', () => {
    wireGit('', 'newfile.txt\n', NEW_FILE_DIFF);

    const result = computeUncommittedDiff('/wt');

    expect(result.files.map((f) => f.path)).toContain('newfile.txt');
    expect(result.files.find((f) => f.path === 'newfile.txt')).toMatchObject({ status: 'added' });
  });

  it('merges tracked changes with untracked new files', () => {
    const trackedModified = [
      'diff --git a/src/index.ts b/src/index.ts',
      'index 111..222 100644',
      '--- a/src/index.ts',
      '+++ b/src/index.ts',
      '@@ -1,2 +1,2 @@',
      ' ctx',
      '-old',
      '+new',
      '',
    ].join('\n');
    wireGit(trackedModified, 'newfile.txt\n', NEW_FILE_DIFF);

    const result = computeUncommittedDiff('/wt');

    const paths = result.files.map((f) => f.path);
    expect(paths).toContain('src/index.ts');
    expect(paths).toContain('newfile.txt');
    expect(result.files).toHaveLength(2);
  });

  it('returns no files when there are no tracked or untracked changes', () => {
    wireGit('', '', '');

    const result = computeUncommittedDiff('/wt');

    expect(result.files).toHaveLength(0);
  });
});
