import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Workspace } from '@shared/types/entities.js';
import type { SessionLog } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// Module mocks — must be hoisted before the module under test is imported.
// ---------------------------------------------------------------------------

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  findById: vi.fn(),
  list: vi.fn(),
  insert: vi.fn(),
  setStatus: vi.fn(),
  deleteWorkspace: vi.fn(),
}));

vi.mock('../../../src/main/storage/session-log-dao.js', () => ({
  findLatestClaude: vi.fn(),
  insert: vi.fn(),
  findLatest: vi.fn(),
  markEnded: vi.fn(),
}));

vi.mock('../../../src/main/terminal/pty-manager.js', () => ({
  spawnSession: vi.fn(),
  sendInput: vi.fn(),
  resizeSession: vi.fn(),
  killSession: vi.fn(),
  getSession: vi.fn(),
  // onOutput/onExit register listeners and return an unsubscribe function.
  onOutput: vi.fn(() => vi.fn()),
  onExit: vi.fn(() => vi.fn()),
}));

vi.mock('fs');

// ---------------------------------------------------------------------------
// Imports — after mocks are registered.
// ---------------------------------------------------------------------------

import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as sessionLogDao from '../../../src/main/storage/session-log-dao.js';
import * as ptyManager from '../../../src/main/terminal/pty-manager.js';
import fs from 'fs';
import {
  handleTerminalStart,
  handleTerminalInput,
  handleTerminalResize,
  handleTerminalKill,
  handleTerminalGetHistory,
} from '../../../src/main/ipc/terminal-handlers.js';

const mockWorkspaceDao = vi.mocked(workspaceDao);
const mockSessionLogDao = vi.mocked(sessionLogDao);
const mockPtyManager = vi.mocked(ptyManager);
const mockFs = vi.mocked(fs);

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const MOCK_WORKSPACE: Workspace = {
  id: 'ws-1',
  repositoryId: 'repo-1',
  branchName: 'cool-wizard',
  worktreePath: '/repos/.worktrees/cool-wizard',
  baseBranch: 'main',
  status: 'Started',
  title: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const MOCK_PTY_SESSION = {
  terminalId: 'sess-1',
  workspaceId: 'ws-1',
  type: 'claude' as const,
};

const MOCK_SESSION_LOG: SessionLog = {
  id: 'log-1',
  workspaceId: 'ws-1',
  sessionType: 'Claude',
  startedAt: '2026-01-01T00:00:00.000Z',
  endedAt: null,
  logFilePath: '/logs/session.log',
};

const mockMainWindow = {
  webContents: { send: vi.fn() },
} as unknown as import('electron').BrowserWindow;

// ---------------------------------------------------------------------------
// beforeEach
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// handleTerminalStart
// ---------------------------------------------------------------------------

describe('handleTerminalStart', () => {
  it('success-claude: returns terminalId when workspace found and session spawned in claude mode', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPtyManager.spawnSession.mockReturnValue({ ...MOCK_PTY_SESSION, type: 'claude' });

    const result = await handleTerminalStart(
      { workspaceId: 'ws-1', type: 'claude' },
      mockMainWindow,
    );

    expect(result).toMatchObject({ terminalId: expect.any(String) });
    expect(mockPtyManager.spawnSession).toHaveBeenCalledWith(
      'ws-1',
      MOCK_WORKSPACE.worktreePath,
      'claude',
    );
  });

  it('success-shell: returns terminalId when workspace found and session spawned in plain/shell mode', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockPtyManager.spawnSession.mockReturnValue({ ...MOCK_PTY_SESSION, type: 'plain' });

    const result = await handleTerminalStart(
      { workspaceId: 'ws-1', type: 'plain' },
      mockMainWindow,
    );

    expect(result).toMatchObject({ terminalId: expect.any(String) });
    expect(mockPtyManager.spawnSession).toHaveBeenCalledWith(
      'ws-1',
      MOCK_WORKSPACE.worktreePath,
      'plain',
    );
  });

  it('NOT_FOUND: rejects with code NOT_FOUND when workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleTerminalStart({ workspaceId: 'no-such-ws', type: 'claude' }, mockMainWindow),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(mockPtyManager.spawnSession).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// handleTerminalInput
// ---------------------------------------------------------------------------

describe('handleTerminalInput', () => {
  it('success: calls sendInput with correct terminalId and data when session exists', async () => {
    mockPtyManager.getSession.mockReturnValue(MOCK_PTY_SESSION);

    await handleTerminalInput({ terminalId: 'sess-1', data: 'ls -la\n' });

    expect(mockPtyManager.getSession).toHaveBeenCalledWith('sess-1');
    expect(mockPtyManager.sendInput).toHaveBeenCalledWith('sess-1', 'ls -la\n');
  });

  it('SESSION_NOT_FOUND: rejects with code SESSION_NOT_FOUND when session does not exist', async () => {
    mockPtyManager.getSession.mockReturnValue(null);

    await expect(
      handleTerminalInput({ terminalId: 'nonexistent', data: 'hello' }),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });

    expect(mockPtyManager.sendInput).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// handleTerminalResize
// ---------------------------------------------------------------------------

describe('handleTerminalResize', () => {
  it('success: calls resizeSession with correct dimensions when session exists', async () => {
    mockPtyManager.getSession.mockReturnValue(MOCK_PTY_SESSION);

    await handleTerminalResize({ terminalId: 'sess-1', cols: 120, rows: 40 });

    expect(mockPtyManager.getSession).toHaveBeenCalledWith('sess-1');
    expect(mockPtyManager.resizeSession).toHaveBeenCalledWith('sess-1', 120, 40);
  });

  it('SESSION_NOT_FOUND: rejects with code SESSION_NOT_FOUND when session does not exist', async () => {
    mockPtyManager.getSession.mockReturnValue(null);

    await expect(
      handleTerminalResize({ terminalId: 'nonexistent', cols: 120, rows: 40 }),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });

    expect(mockPtyManager.resizeSession).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// handleTerminalKill
// ---------------------------------------------------------------------------

describe('handleTerminalKill', () => {
  it('success: calls killSession when session exists', async () => {
    mockPtyManager.getSession.mockReturnValue(MOCK_PTY_SESSION);

    await handleTerminalKill({ terminalId: 'sess-1' });

    expect(mockPtyManager.getSession).toHaveBeenCalledWith('sess-1');
    expect(mockPtyManager.killSession).toHaveBeenCalledWith('sess-1');
  });

  it('SESSION_NOT_FOUND: rejects with code SESSION_NOT_FOUND when session does not exist', async () => {
    mockPtyManager.getSession.mockReturnValue(null);

    await expect(
      handleTerminalKill({ terminalId: 'nonexistent' }),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });

    expect(mockPtyManager.killSession).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// handleTerminalGetHistory
// ---------------------------------------------------------------------------

describe('handleTerminalGetHistory', () => {
  it('no-session-log: returns { content: null } when workspace found but no Claude session log exists', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockSessionLogDao.findLatestClaude.mockReturnValue(null);

    const result = await handleTerminalGetHistory({ workspaceId: 'ws-1' });

    expect(result).toEqual({ content: null });
    expect(mockSessionLogDao.findLatestClaude).toHaveBeenCalledWith('ws-1');
  });

  it('session-log-exists-file-readable: returns file content when log file can be read', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockSessionLogDao.findLatestClaude.mockReturnValue(MOCK_SESSION_LOG);
    (mockFs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue('Hello Claude\n');

    const result = await handleTerminalGetHistory({ workspaceId: 'ws-1' });

    expect(result).toEqual({ content: 'Hello Claude\n' });
    expect(mockFs.readFileSync).toHaveBeenCalledWith(MOCK_SESSION_LOG.logFilePath, 'utf8');
  });

  it('session-log-exists-file-missing: returns { content: null } when log file does not exist (ENOENT)', async () => {
    mockWorkspaceDao.findById.mockReturnValue(MOCK_WORKSPACE);
    mockSessionLogDao.findLatestClaude.mockReturnValue(MOCK_SESSION_LOG);

    const enoentError = Object.assign(new Error('ENOENT: no such file or directory'), {
      code: 'ENOENT',
    });
    (mockFs.readFileSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw enoentError;
    });

    const result = await handleTerminalGetHistory({ workspaceId: 'ws-1' });

    expect(result).toEqual({ content: null });
  });

  it('workspace-NOT_FOUND: rejects with code NOT_FOUND when workspace does not exist', async () => {
    mockWorkspaceDao.findById.mockReturnValue(null);

    await expect(
      handleTerminalGetHistory({ workspaceId: 'no-such-ws' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(mockSessionLogDao.findLatestClaude).not.toHaveBeenCalled();
  });
});
