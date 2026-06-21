import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';

vi.mock('fs');
const mockFs = vi.mocked(fs);

import { encodeProjectSlug, locateTranscript } from '../../../src/main/title/transcript-locator.js';

describe('encodeProjectSlug', () => {
  it('encodes colons to dashes', () => {
    expect(encodeProjectSlug('C:\\repos\\project')).toBe('C--repos-project');
  });

  it('encodes backslashes to dashes', () => {
    expect(encodeProjectSlug('/some/path/here')).toBe('-some-path-here');
  });

  it('encodes forward slashes to dashes', () => {
    expect(encodeProjectSlug('/repos/easy-agents')).toBe('-repos-easy-agents');
  });

  it('encodes dots to dashes', () => {
    expect(encodeProjectSlug('/repos/easy.agents')).toBe('-repos-easy-agents');
  });

  it('encodes all four special characters', () => {
    // C:\repos\.worktrees\kind-oxen → C--repos--worktrees-kind-oxen
    expect(encodeProjectSlug('C:\\repos\\.worktrees\\kind-oxen')).toBe(
      'C--repos--worktrees-kind-oxen',
    );
  });

  it('does not alter characters that are not : \\ / .', () => {
    expect(encodeProjectSlug('normal-branch_name')).toBe('normal-branch_name');
  });
});

describe('locateTranscript', () => {
  let tmpDir: string;

  beforeEach(() => {
    vi.restoreAllMocks();
    tmpDir = '/mock-home/.claude/projects/C--repos-easy-agents';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns null when the project directory does not exist', () => {
    mockFs.existsSync = vi.fn().mockReturnValue(false);
    const result = locateTranscript('C:\\repos\\easy-agents');
    expect(result).toBeNull();
  });

  it('returns null when there are no top-level JSONL files', () => {
    mockFs.existsSync = vi.fn().mockReturnValue(true);
    mockFs.readdirSync = vi.fn().mockReturnValue([
      { name: 'subagents', isDirectory: () => true, isFile: () => false },
    ] as unknown as fs.Dirent[]);
    const result = locateTranscript('C:\\repos\\easy-agents');
    expect(result).toBeNull();
  });

  it('returns the path to the most recently modified top-level JSONL file', () => {
    const older = '11111111-0000-0000-0000-000000000000.jsonl';
    const newer = '22222222-0000-0000-0000-000000000000.jsonl';
    mockFs.existsSync = vi.fn().mockReturnValue(true);
    mockFs.readdirSync = vi.fn().mockReturnValue([
      { name: older, isDirectory: () => false, isFile: () => true },
      { name: newer, isDirectory: () => false, isFile: () => true },
    ] as unknown as fs.Dirent[]);
    mockFs.statSync = vi.fn().mockImplementation((p: string) => {
      if (String(p).includes(newer)) return { mtimeMs: 2000 };
      return { mtimeMs: 1000 };
    }) as unknown as typeof fs.statSync;

    const result = locateTranscript('C:\\repos\\easy-agents');
    expect(result).not.toBeNull();
    expect(result).toContain(newer);
  });

  it('excludes subdirectories (subagents folder) from the result', () => {
    mockFs.existsSync = vi.fn().mockReturnValue(true);
    mockFs.readdirSync = vi.fn().mockReturnValue([
      { name: 'subagents', isDirectory: () => true, isFile: () => false },
      { name: 'session.jsonl', isDirectory: () => false, isFile: () => true },
    ] as unknown as fs.Dirent[]);
    mockFs.statSync = vi.fn().mockReturnValue({ mtimeMs: 1000 }) as unknown as typeof fs.statSync;

    const result = locateTranscript('C:\\repos\\easy-agents');
    expect(result).toContain('session.jsonl');
  });

  it('returns null when I/O throws and never propagates the error', () => {
    mockFs.existsSync = vi.fn().mockImplementation(() => {
      throw new Error('permission denied');
    });
    expect(() => locateTranscript('C:\\repos\\easy-agents')).not.toThrow();
    expect(locateTranscript('C:\\repos\\easy-agents')).toBeNull();
  });
});
