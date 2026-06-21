import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';

vi.mock('fs');
const mockFs = vi.mocked(fs);

import { readTrimmedTranscript } from '../../../src/main/title/transcript-reader.js';

// Real Claude Code JSONL format: { type: "user"|"assistant", message: { role, content } }
function makeJsonlLine(type: 'user' | 'assistant', text: string): string {
  return JSON.stringify({
    type,
    isMeta: false,
    message: {
      role: type,
      content: [{ type: 'text', text }],
    },
  });
}

function makeMetaLine(): string {
  return JSON.stringify({
    type: 'user',
    isMeta: true,
    message: { role: 'user', content: '<local-command-caveat>ignore me</local-command-caveat>' },
  });
}

// Assistant message with a tool_use block (no text block).
function makeToolCallLine(): string {
  return JSON.stringify({
    type: 'assistant',
    isMeta: false,
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', id: 'tool-1', name: 'bash', input: { command: 'ls' } }],
    },
  });
}

// User message carrying a tool_result (no text block).
function makeToolResultLine(): string {
  return JSON.stringify({
    type: 'user',
    isMeta: false,
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'tool-1', content: 'file.ts' }],
    },
  });
}

function makeSystemLine(): string {
  return JSON.stringify({ type: 'system', subtype: 'init' });
}

// Assistant thinking block (no text block).
function makeThinkingLine(): string {
  return JSON.stringify({
    type: 'assistant',
    isMeta: false,
    message: {
      role: 'assistant',
      content: [{ type: 'thinking', thinking: 'internal reasoning' }],
    },
  });
}

describe('readTrimmedTranscript', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns null when reading the file throws', () => {
    mockFs.readFileSync = vi.fn().mockImplementation(() => {
      throw new Error('no such file');
    }) as unknown as typeof fs.readFileSync;
    expect(readTrimmedTranscript('/fake/path.jsonl')).toBeNull();
  });

  it('returns null when there are no user or assistant text entries', () => {
    const lines = [makeToolCallLine(), makeToolResultLine(), makeSystemLine()].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    expect(readTrimmedTranscript('/path.jsonl')).toBeNull();
  });

  it('extracts firstUserText from the first user text message', () => {
    const lines = [
      makeJsonlLine('user', 'Fix the login redirect loop'),
      makeJsonlLine('assistant', 'Sure, I will fix it'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result).not.toBeNull();
    expect(result?.firstUserText).toBe('Fix the login redirect loop');
  });

  it('strips tool-call entries (assistant messages with no text block)', () => {
    const lines = [
      makeJsonlLine('user', 'Build a caching layer'),
      makeToolCallLine(),
      makeJsonlLine('assistant', 'I will implement it now'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.recentText).not.toContain('tool_use');
    expect(result?.recentText).toContain('I will implement it now');
  });

  it('strips tool-result entries (user messages with no text block)', () => {
    const lines = [
      makeJsonlLine('user', 'Fix authentication redirect loop'),
      makeToolResultLine(),
      makeJsonlLine('assistant', 'Done, fixed it'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.recentText).not.toContain('tool_result');
  });

  it('strips thinking blocks from assistant entries', () => {
    const lines = [
      makeJsonlLine('user', 'Refactor the authentication module'),
      makeThinkingLine(),
      makeJsonlLine('assistant', 'Starting refactor'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.recentText).not.toContain('internal reasoning');
    expect(result?.recentText).toContain('Starting refactor');
  });

  it('strips system-type entries (not user or assistant)', () => {
    const lines = [
      makeSystemLine(),
      makeJsonlLine('user', 'Refactor auth module'),
      makeJsonlLine('assistant', 'Starting refactor'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.firstUserText).toBe('Refactor auth module');
  });

  it('skips meta entries (isMeta: true)', () => {
    const lines = [
      makeMetaLine(),
      makeJsonlLine('user', 'Fix the login redirect loop'),
      makeJsonlLine('assistant', 'I will fix it'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.firstUserText).toBe('Fix the login redirect loop');
  });

  it('keeps plain string-form user messages (real user chat input)', () => {
    // User messages typed directly in Claude Code CLI arrive as plain strings.
    const realUserMsg = JSON.stringify({
      type: 'user',
      isMeta: false,
      message: { role: 'user', content: 'Delete a random file in the current folder' },
    });
    const lines = [realUserMsg].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.firstUserText).toBe('Delete a random file in the current folder');
  });

  it('skips XML-tag protocol strings (slash commands, local command output)', () => {
    // Protocol strings start with `<` — slash commands, stdout echoes, caveats.
    const slashCmdLine = JSON.stringify({
      type: 'user',
      isMeta: false,
      message: { role: 'user', content: '<command-name>/clear</command-name>' },
    });
    const localCmdOutput = JSON.stringify({
      type: 'user',
      isMeta: false,
      message: { role: 'user', content: '<local-command-stdout>some output</local-command-stdout>' },
    });
    const realUserMsg = JSON.stringify({
      type: 'user',
      isMeta: false,
      message: { role: 'user', content: 'Fix the login redirect loop in auth' },
    });
    const lines = [slashCmdLine, localCmdOutput, realUserMsg].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result?.firstUserText).toBe('Fix the login redirect loop in auth');
    expect(result?.firstUserText).not.toContain('command-name');
    expect(result?.firstUserText).not.toContain('local-command-stdout');
  });

  it('truncates total content to approximately 8 KB (8192 chars)', () => {
    const longText = 'A'.repeat(10000);
    const lines = [
      makeJsonlLine('user', 'Fix the authentication system and resolve login redirect loop'),
      makeJsonlLine('assistant', longText),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result).not.toBeNull();
    const totalLength = (result?.firstUserText.length ?? 0) + (result?.recentText.length ?? 0);
    expect(totalLength).toBeLessThanOrEqual(8192);
  });

  it('returns null when content is insufficient to summarize (too short)', () => {
    const lines = makeJsonlLine('user', 'hi').concat('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    const result = readTrimmedTranscript('/path.jsonl');
    expect(result).toBeNull();
  });

  it('skips malformed JSON lines without throwing', () => {
    const lines = [
      'not valid json',
      makeJsonlLine('user', 'Fix login redirect loop'),
      makeJsonlLine('assistant', 'Fixing it now'),
    ].join('\n');
    mockFs.readFileSync = vi.fn().mockReturnValue(lines) as unknown as typeof fs.readFileSync;
    expect(() => readTrimmedTranscript('/path.jsonl')).not.toThrow();
  });
});
