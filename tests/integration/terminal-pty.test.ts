import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---------------------------------------------------------------------------
// node-pty mock — must be hoisted before pty-manager is imported.
// node-pty may not be installed; this mock prevents any native binary load.
// ---------------------------------------------------------------------------

vi.mock('node-pty', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const EventEmitter = require('events');
  const mockPty = new EventEmitter();
  mockPty.write = vi.fn();
  mockPty.resize = vi.fn();
  mockPty.kill = vi.fn();
  mockPty.pid = 12345;
  return {
    spawn: vi.fn(() => mockPty),
    __mockPty: mockPty,
  };
});

vi.mock('../../../src/main/storage/session-log-dao.js', () => ({
  insert: vi.fn(() => ({
    id: 'log-1',
    workspaceId: 'ws-1',
    sessionType: 'Claude',
    startedAt: '2026-01-01T00:00:00.000Z',
    endedAt: null,
    logFilePath: '/tmp/test-session.log',
  })),
  findLatestClaude: vi.fn(),
  markEnded: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Imports — after mocks are registered.
// ---------------------------------------------------------------------------

import * as nodePty from 'node-pty';
import {
  spawnSession,
  sendInput,
  resizeSession,
  killSession,
  getSession,
} from '../../../src/main/terminal/pty-manager.js';

// ---------------------------------------------------------------------------
// Type helpers
// ---------------------------------------------------------------------------

// The mock module exposes __mockPty for test-level access to the pty instance
const nodePtyModule = nodePty as typeof nodePty & {
  __mockPty: {
    write: ReturnType<typeof vi.fn>;
    resize: ReturnType<typeof vi.fn>;
    kill: ReturnType<typeof vi.fn>;
    pid: number;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
    emit: (event: string, ...args: unknown[]) => void;
  };
};

// ---------------------------------------------------------------------------
// afterEach
// ---------------------------------------------------------------------------

afterEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// spawn tests (no shared session — each test manages its own)
// ---------------------------------------------------------------------------

describe('spawnSession', () => {
  it('spawn-shell: returns PtySession with correct workspaceId and mode=shell', () => {
    const session = spawnSession('ws-1', '/repos/.worktrees/cool-wizard', 'shell');

    expect(session.sessionId).toBeTruthy();
    expect(typeof session.sessionId).toBe('string');
    expect(session.workspaceId).toBe('ws-1');
    expect(session.mode).toBe('shell');
  });

  it('spawn-claude: returns PtySession with mode=claude and spawns with claude command', () => {
    const session = spawnSession('ws-1', '/repos/.worktrees/cool-wizard', 'claude');

    expect(session.sessionId).toBeTruthy();
    expect(session.workspaceId).toBe('ws-1');
    expect(session.mode).toBe('claude');

    // The underlying spawn must reference 'claude' as binary or argument
    expect(vi.mocked(nodePty.spawn)).toHaveBeenCalled();
    const spawnCall = vi.mocked(nodePty.spawn).mock.calls[0];
    // First arg is the binary or shell, should relate to 'claude'
    expect(spawnCall[0]).toMatch(/claude/i);
  });

  it('get-session: getSession returns the session after spawn', () => {
    const session = spawnSession('ws-1', '/repos/.worktrees/cool-wizard', 'shell');

    const retrieved = getSession(session.sessionId);

    expect(retrieved).not.toBeNull();
    expect(retrieved?.sessionId).toBe(session.sessionId);
    expect(retrieved?.workspaceId).toBe('ws-1');
  });
});

// ---------------------------------------------------------------------------
// session interaction tests — each uses a fresh spawn in beforeEach
// ---------------------------------------------------------------------------

describe('session interactions', () => {
  let sessionId: string;

  beforeEach(() => {
    const session = spawnSession('ws-1', '/repos/.worktrees/cool-wizard', 'shell');
    sessionId = session.sessionId;
  });

  it('send-input: sendInput calls mockPty.write with the provided data', () => {
    sendInput(sessionId, 'ls -la\n');

    expect(nodePtyModule.__mockPty.write).toHaveBeenCalledWith('ls -la\n');
  });

  it('resize-session: resizeSession calls mockPty.resize with cols and rows', () => {
    resizeSession(sessionId, 120, 40);

    expect(nodePtyModule.__mockPty.resize).toHaveBeenCalledWith(120, 40);
  });

  it('kill-session: killSession calls mockPty.kill', () => {
    killSession(sessionId);

    expect(nodePtyModule.__mockPty.kill).toHaveBeenCalled();
  });

  it('get-session-after-kill: getSession returns null after killSession', () => {
    killSession(sessionId);

    const retrieved = getSession(sessionId);

    expect(retrieved).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// error path tests
// ---------------------------------------------------------------------------

describe('unknown session errors', () => {
  it('unknown-session-send-input: sendInput throws SESSION_NOT_FOUND for unknown sessionId', () => {
    expect(() => sendInput('nonexistent-id', 'data')).toThrow(
      expect.objectContaining({ code: 'SESSION_NOT_FOUND' }),
    );
  });
});
