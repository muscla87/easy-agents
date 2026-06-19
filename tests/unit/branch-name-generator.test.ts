import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// child_process mock — hoisted before the module under test is imported so
// the generator picks up the mock when it calls execFileSync at runtime.
// ---------------------------------------------------------------------------

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}));

import { execFileSync } from 'child_process';
import { generateBranchName, isGitSafeName } from '../../src/main/git/branch-name-generator.js';

const mockExec = vi.mocked(execFileSync);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Make execFileSync return the given string for every call. */
function mockNoBranch(): void {
  // Return type of execFileSync is Buffer | string; cast to satisfy TypeScript.
  mockExec.mockReturnValue('' as unknown as Buffer);
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// format
// ---------------------------------------------------------------------------

describe('generateBranchName – format', () => {
  it('returns a lowercase adjective-noun string with a hyphen separator', () => {
    mockNoBranch();

    const name = generateBranchName('/some/repo');

    // Must match git-safe lowercase pattern and contain at least one hyphen
    expect(name).toMatch(/^[a-z][a-z0-9-]+$/);
    expect(name).toContain('-');
  });
});

// ---------------------------------------------------------------------------
// length-limit
// ---------------------------------------------------------------------------

describe('generateBranchName – length-limit', () => {
  it('returns a name that is at most 50 characters long', () => {
    mockNoBranch();

    const name = generateBranchName('/some/repo');

    expect(name.length).toBeLessThanOrEqual(50);
  });
});

// ---------------------------------------------------------------------------
// isGitSafeName
// ---------------------------------------------------------------------------

describe('isGitSafeName', () => {
  it('returns true for a valid adjective-noun branch name', () => {
    expect(isGitSafeName('cool-wizard')).toBe(true);
  });

  it('returns false for names with spaces and special characters', () => {
    expect(isGitSafeName('My Branch!')).toBe(false);
  });

  it('returns false for names starting with double-dashes', () => {
    expect(isGitSafeName('--badstart')).toBe(false);
  });

  it('returns false for names containing double-dots', () => {
    expect(isGitSafeName('bad..double-dot')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// collision-retry
// ---------------------------------------------------------------------------

describe('generateBranchName – collision-retry', () => {
  it('retries when the first candidate already exists as a branch', () => {
    // First call simulates an existing branch (non-empty output), second call
    // returns empty (branch name is free). The generator must retry.
    mockExec
      .mockReturnValueOnce('  feat/taken-name\n' as unknown as Buffer)
      .mockReturnValue('' as unknown as Buffer);

    const name = generateBranchName('/some/repo');

    // The function must have called execFileSync at least twice (one collision,
    // one successful check).
    expect(mockExec.mock.calls.length).toBeGreaterThanOrEqual(2);

    // The returned name must still be valid.
    expect(name).toMatch(/^[a-z][a-z0-9-]+$/);
  });
});

// ---------------------------------------------------------------------------
// no-collision
// ---------------------------------------------------------------------------

describe('generateBranchName – no-collision', () => {
  it('returns a name immediately when the first candidate has no collision', () => {
    mockNoBranch();

    const name = generateBranchName('/some/repo');

    // execFileSync should be called exactly once (no retry needed).
    expect(mockExec).toHaveBeenCalledOnce();
    expect(name).toMatch(/^[a-z][a-z0-9-]+$/);
  });
});
