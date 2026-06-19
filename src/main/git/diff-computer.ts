import { execFileSync } from 'child_process';
import type { DiffResult, DiffFile, DiffHunk } from '../../shared/types/entities.js';

/**
 * Compute git diffs for a worktree and parse them into the {@link DiffResult}
 * shape consumed by the renderer's diff panel (US4 / T058).
 */

function runGitDiff(worktreePath: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: worktreePath,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Parse raw unified-diff text (`git diff` output) into a {@link DiffResult}. */
export function parseUnifiedDiff(raw: string): DiffResult {
  const files: DiffFile[] = [];
  let totalAdditions = 0;
  let totalDeletions = 0;

  let current: DiffFile | null = null;
  let currentHunk: DiffHunk | null = null;

  const flushHunk = (): void => {
    if (current !== null && currentHunk !== null) {
      current.hunks.push(currentHunk);
      currentHunk = null;
    }
  };
  const flushFile = (): void => {
    flushHunk();
    if (current !== null) {
      files.push(current);
      current = null;
    }
  };

  for (const line of raw.split('\n')) {
    if (line.startsWith('diff --git ')) {
      flushFile();
      const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
      const path = m !== null ? m[2]! : line.slice('diff --git '.length);
      current = { path, status: 'modified', additions: 0, deletions: 0, hunks: [] };
      continue;
    }
    if (current === null) continue;

    if (line.startsWith('new file mode')) {
      current.status = 'added';
      continue;
    }
    if (line.startsWith('deleted file mode')) {
      current.status = 'deleted';
      continue;
    }
    if (line.startsWith('rename from') || line.startsWith('rename to')) {
      current.status = 'renamed';
      continue;
    }
    if (line.startsWith('--- ')) continue;
    if (line.startsWith('+++ ')) {
      const m = /^\+\+\+ b\/(.+)$/.exec(line);
      if (m !== null) current.path = m[1]!;
      continue;
    }
    if (line.startsWith('@@')) {
      flushHunk();
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      currentHunk = {
        oldStart: m !== null ? parseInt(m[1]!, 10) : 0,
        oldLines: m !== null && m[2] !== undefined ? parseInt(m[2], 10) : 1,
        newStart: m !== null ? parseInt(m[3]!, 10) : 0,
        newLines: m !== null && m[4] !== undefined ? parseInt(m[4], 10) : 1,
        content: `${line}\n`,
      };
      continue;
    }
    if (currentHunk !== null) {
      currentHunk.content += `${line}\n`;
      if (line.startsWith('+')) {
        current.additions += 1;
        totalAdditions += 1;
      } else if (line.startsWith('-')) {
        current.deletions += 1;
        totalDeletions += 1;
      }
    }
  }
  flushFile();

  return { files, totalAdditions, totalDeletions };
}

/** Uncommitted changes (staged + unstaged) relative to HEAD. */
export function computeUncommittedDiff(worktreePath: string): DiffResult {
  return parseUnifiedDiff(runGitDiff(worktreePath, ['diff', 'HEAD']));
}

/** All changes on the workspace branch relative to its base branch. */
export function computeBranchDiff(worktreePath: string, baseBranch: string): DiffResult {
  return parseUnifiedDiff(runGitDiff(worktreePath, ['diff', `${baseBranch}...HEAD`]));
}
