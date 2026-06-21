import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ChildProcess } from 'child_process';
import { EventEmitter } from 'events';

// ── Hoisted mocks ─────────────────────────────────────────────────────────

const { mockSpawn, mockExecFileSync } = vi.hoisted(() => ({
  mockSpawn: vi.fn(),
  mockExecFileSync: vi.fn(),
}));

vi.mock('child_process', () => ({
  spawn: mockSpawn,
  execFileSync: mockExecFileSync,
}));

import { generateTitle } from '../../../src/main/title/title-summarizer.js';
import type { TrimmedTranscript } from '../../../src/main/title/transcript-reader.js';

const TRANSCRIPT: TrimmedTranscript = {
  firstUserText: 'Fix the login redirect loop',
  recentText: 'Working on the auth middleware to resolve redirect issues.',
};

function makeProcess(stdout: string, exitCode: number, delay = 0): ChildProcess {
  const proc = new EventEmitter() as ChildProcess;
  const stdoutEmitter = new EventEmitter();
  (proc as unknown as Record<string, unknown>).stdout = stdoutEmitter;
  (proc as unknown as Record<string, unknown>).stdin = { write: vi.fn(), end: vi.fn() };

  setTimeout(() => {
    if (stdout) stdoutEmitter.emit('data', Buffer.from(stdout));
    proc.emit('close', exitCode);
  }, delay);

  return proc;
}

describe('generateTitle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExecFileSync.mockReturnValue('claude\n');
  });

  it('first-gen path (no currentTitle): returns trimmed title from model output', async () => {
    mockSpawn.mockReturnValue(makeProcess('Fix login redirect loop', 0));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBe('Fix login redirect loop');
  });

  it('clamps output to 50 characters', async () => {
    const longTitle = 'A'.repeat(80);
    mockSpawn.mockReturnValue(makeProcess(longTitle, 0));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).not.toBeNull();
    expect(result!.length).toBeLessThanOrEqual(50);
  });

  it('trims whitespace from model output', async () => {
    mockSpawn.mockReturnValue(makeProcess('  Fix login redirect loop  \n', 0));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBe('Fix login redirect loop');
  });

  it('returns null on non-zero exit code (non-fatal)', async () => {
    mockSpawn.mockReturnValue(makeProcess('', 1));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBeNull();
  });

  it('returns null on empty output (non-fatal)', async () => {
    mockSpawn.mockReturnValue(makeProcess('   ', 0));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBeNull();
  });

  it('returns null when claude is not resolvable (non-fatal)', async () => {
    mockExecFileSync.mockImplementation(() => {
      throw new Error('not found');
    });
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBeNull();
  });

  it('churn-echo path: model returns currentTitle unchanged', async () => {
    const currentTitle = 'Fix login redirect loop';
    mockSpawn.mockReturnValue(makeProcess(currentTitle, 0));
    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle });
    expect(result).toBe(currentTitle);
  });

  it('churn-echo path: instruction includes current title when provided', async () => {
    mockSpawn.mockReturnValue(makeProcess('Fix login redirect loop', 0));
    await generateTitle({ transcript: TRANSCRIPT, currentTitle: 'Fix login redirect loop' });
    const spawnArgs = mockSpawn.mock.calls[0];
    const spawnedArgs: string[] = spawnArgs[1] as string[];
    const instruction = spawnedArgs.join(' ');
    expect(instruction).toContain('Fix login redirect loop');
  });

  it('returns null on spawn error (non-fatal)', async () => {
    const proc = new EventEmitter() as ChildProcess;
    const stdoutEmitter = new EventEmitter();
    (proc as unknown as Record<string, unknown>).stdout = stdoutEmitter;
    (proc as unknown as Record<string, unknown>).stdin = { write: vi.fn(), end: vi.fn() };
    setTimeout(() => { proc.emit('error', new Error('spawn failed')); }, 0);
    mockSpawn.mockReturnValue(proc);

    const result = await generateTitle({ transcript: TRANSCRIPT, currentTitle: null });
    expect(result).toBeNull();
  });
});
