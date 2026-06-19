import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  computeUncommittedDiff,
  computeBranchDiff,
} from '../../src/main/git/diff-computer.js';

/**
 * Integration test for git diff computation against a real worktree (US4 / T056).
 * Uses only the git CLI, so it runs under the standard Node test runner.
 */

let repo: string;

function git(args: string[], cwd: string): void {
  execFileSync('git', args, { cwd, stdio: 'pipe' });
}

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-compute-'));
  git(['init'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'Test'], repo);
  fs.writeFileSync(path.join(repo, 'a.txt'), 'line1\nline2\nline3\n');
  git(['add', '-A'], repo);
  git(['commit', '-m', 'init'], repo);
});

afterEach(() => {
  fs.rmSync(repo, { recursive: true, force: true });
});

describe('computeUncommittedDiff', () => {
  it('returns an empty result when there are no changes', () => {
    const result = computeUncommittedDiff(repo);
    expect(result.files).toEqual([]);
    expect(result.totalAdditions).toBe(0);
    expect(result.totalDeletions).toBe(0);
  });

  it('reports both staged and unstaged changes relative to HEAD', () => {
    // staged change to a.txt
    fs.writeFileSync(path.join(repo, 'a.txt'), 'line1\nCHANGED\nline3\n');
    git(['add', 'a.txt'], repo);
    // unstaged new tracked-then-modified file
    fs.writeFileSync(path.join(repo, 'b.txt'), 'hello\n');
    git(['add', 'b.txt'], repo);
    fs.writeFileSync(path.join(repo, 'b.txt'), 'hello\nworld\n');

    const result = computeUncommittedDiff(repo);
    const paths = result.files.map((f) => f.path).sort();
    expect(paths).toContain('a.txt');
    expect(paths).toContain('b.txt');

    const a = result.files.find((f) => f.path === 'a.txt')!;
    expect(a.status).toBe('modified');
    expect(a.additions).toBeGreaterThan(0);
    expect(a.deletions).toBeGreaterThan(0);
    expect(a.hunks.length).toBeGreaterThan(0);
    expect(a.hunks[0]!.content).toContain('@@');
  });
});

describe('computeBranchDiff', () => {
  it('reports all commits on the branch relative to the base branch', () => {
    const base = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: repo,
      encoding: 'utf8',
    }).trim();

    git(['checkout', '-b', 'feature'], repo);
    fs.writeFileSync(path.join(repo, 'a.txt'), 'line1\nline2\nline3\nline4\n');
    git(['add', '-A'], repo);
    git(['commit', '-m', 'add line4'], repo);

    const result = computeBranchDiff(repo, base);
    expect(result.files.map((f) => f.path)).toContain('a.txt');
    expect(result.totalAdditions).toBeGreaterThan(0);
  });
});
