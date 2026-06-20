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

/**
 * Run a git diff that is expected to report differences via a non-zero exit
 * code (`git diff --no-index` exits 1 when the two inputs differ). The diff
 * text is still on stdout in that case, so we return it instead of throwing.
 */
function runGitDiffAllowDiff(worktreePath: string, args: string[]): string {
  try {
    return runGitDiff(worktreePath, args);
  } catch (err) {
    const e = err as { status?: number; stdout?: string | Buffer };
    if (e.status === 1 && e.stdout != null) {
      return typeof e.stdout === 'string' ? e.stdout : e.stdout.toString('utf8');
    }
    throw err;
  }
}

/** Worktree-relative paths of files git is not yet tracking (respecting .gitignore). */
function listUntrackedFiles(worktreePath: string): string[] {
  const out = runGitDiff(worktreePath, ['ls-files', '--others', '--exclude-standard']);
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/**
 * Synthesize unified-diff text for untracked files. `git diff HEAD` ignores
 * files git does not track, so new files would otherwise never appear in the
 * uncommitted view. Diffing each against /dev/null yields a normal "new file"
 * diff the parser already understands.
 */
function computeUntrackedDiff(worktreePath: string): string {
  let raw = '';
  for (const file of listUntrackedFiles(worktreePath)) {
    const d = runGitDiffAllowDiff(worktreePath, ['diff', '--no-index', '--', '/dev/null', file]);
    if (d.length === 0) continue;
    raw += d.endsWith('\n') ? d : `${d}\n`;
  }
  return raw;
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
      const path = m !== null ? m[2] : line.slice('diff --git '.length);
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
    if (line.startsWith('--- ')) {
      // `--- /dev/null` marks an added file (covers `git diff --no-index`).
      if (line === '--- /dev/null') current.status = 'added';
      continue;
    }
    if (line.startsWith('+++ ')) {
      if (line === '+++ /dev/null') {
        // `+++ /dev/null` marks a deleted file.
        current.status = 'deleted';
      } else {
        const m = /^\+\+\+ b\/(.+)$/.exec(line);
        if (m !== null) current.path = m[1]!;
      }
      continue;
    }
    if (line.startsWith('@@')) {
      flushHunk();
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      currentHunk = {
        oldStart: m !== null ? parseInt(m[1], 10) : 0,
        oldLines: m !== null && m[2] !== undefined ? parseInt(m[2], 10) : 1,
        newStart: m !== null ? parseInt(m[3], 10) : 0,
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

/**
 * Uncommitted changes (staged + unstaged) relative to HEAD, including new
 * untracked files (which `git diff HEAD` omits) so they show in the diff panel.
 */
export function computeUncommittedDiff(worktreePath: string): DiffResult {
  const tracked = runGitDiff(worktreePath, ['diff', 'HEAD']);
  const untracked = computeUntrackedDiff(worktreePath);
  return parseUnifiedDiff(tracked.length > 0 && !tracked.endsWith('\n') ? `${tracked}\n${untracked}` : `${tracked}${untracked}`);
}

/** All changes on the workspace branch relative to its base branch. */
export function computeBranchDiff(worktreePath: string, baseBranch: string): DiffResult {
  return parseUnifiedDiff(runGitDiff(worktreePath, ['diff', `${baseBranch}...HEAD`]));
}
