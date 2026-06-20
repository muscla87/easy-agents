import { execFileSync } from 'child_process';
import type { PullRequestState } from '../../shared/types/entities.js';

/**
 * Fetch GitHub PR metadata for a branch via the `gh` CLI (US5 / T071).
 *
 * Runs in the workspace's worktree directory, which shares the repository's
 * remote. Throws a structured `{ code }` error for the two recoverable failure
 * modes the UI must distinguish (gh missing/unauthenticated vs. rate-limited);
 * returns null when the branch simply has no PR.
 */

export interface FetchedPullRequest {
  prNumber: number;
  title: string;
  url: string;
  state: PullRequestState;
}

function normalizeState(raw: string): PullRequestState {
  switch (raw.toUpperCase()) {
    case 'MERGED':
      return 'Merged';
    case 'CLOSED':
      return 'Closed';
    default:
      return 'Open';
  }
}

export function fetchPullRequest(cwd: string, branchName: string): FetchedPullRequest | null {
  let raw: string;
  try {
    raw = execFileSync(
      'gh',
      ['pr', 'list', '--head', branchName, '--state', 'all', '--json', 'number,title,url,state'],
      { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
  } catch (err) {
    const e = err as { stderr?: Buffer | string; message?: string };
    const stderr = typeof e.stderr === 'string' ? e.stderr : e.stderr?.toString();
    const message = stderr ?? e.message ?? '';
    if (/rate limit/i.test(message)) {
      throw { code: 'GH_RATE_LIMITED', message: 'GitHub API rate limit exceeded.', detail: message };
    }
    throw {
      code: 'GH_NOT_AVAILABLE',
      message: 'GitHub CLI is not installed or not authenticated.',
      detail: message,
    };
  }

  let parsed: Array<{ number: number; title: string; url: string; state: string }>;
  try {
    parsed = JSON.parse(raw) as Array<{ number: number; title: string; url: string; state: string }>;
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return null;
  }

  const pr = parsed[0]!;
  return {
    prNumber: pr.number,
    title: pr.title,
    url: pr.url,
    state: normalizeState(pr.state),
  };
}
