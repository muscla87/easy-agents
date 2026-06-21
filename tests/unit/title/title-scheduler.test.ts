import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ── Mock all dependencies ──────────────────────────────────────────────────

vi.mock('../../../src/main/terminal/pty-manager.js', () => ({
  onOutput: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock('../../../src/main/storage/workspace-dao.js', () => ({
  findById: vi.fn(),
  setTitle: vi.fn(),
}));

vi.mock('../../../src/main/title/transcript-locator.js', () => ({
  locateTranscript: vi.fn(),
}));

vi.mock('../../../src/main/title/transcript-reader.js', () => ({
  readTrimmedTranscript: vi.fn(),
}));

vi.mock('../../../src/main/title/title-summarizer.js', () => ({
  generateTitle: vi.fn(),
}));

vi.mock('../../../src/main/storage/settings-dao.js', () => ({
  get: vi.fn().mockReturnValue(null),
}));

import * as ptyManager from '../../../src/main/terminal/pty-manager.js';
import * as workspaceDao from '../../../src/main/storage/workspace-dao.js';
import * as locator from '../../../src/main/title/transcript-locator.js';
import * as reader from '../../../src/main/title/transcript-reader.js';
import * as summarizer from '../../../src/main/title/title-summarizer.js';
import * as settingsDao from '../../../src/main/storage/settings-dao.js';

const mockOnOutput = vi.mocked(ptyManager.onOutput);
const mockGetSession = vi.mocked(ptyManager.getSession);
const mockFindById = vi.mocked(workspaceDao.findById);
const mockSetTitle = vi.mocked(workspaceDao.setTitle);
const mockLocateTranscript = vi.mocked(locator.locateTranscript);
const mockReadTrimmed = vi.mocked(reader.readTrimmedTranscript);
const mockGenerateTitle = vi.mocked(summarizer.generateTitle);
const mockSettingsGet = vi.mocked(settingsDao.get);

const TRANSCRIPT = { firstUserText: 'Fix login', recentText: 'Fixing auth' };
const WORKSPACE = {
  id: 'ws-1',
  repositoryId: 'r1',
  branchName: 'fix-login',
  worktreePath: '/repos/fix-login',
  baseBranch: 'main',
  status: 'Started' as const,
  title: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

// ── Helpers ────────────────────────────────────────────────────────────────

type OutputCallback = (terminalId: string, data: string) => void;
let capturedOutputCallback: OutputCallback | null = null;

function setupMocks(): void {
  mockOnOutput.mockImplementation((cb: OutputCallback) => {
    capturedOutputCallback = cb;
    return () => { capturedOutputCallback = null; };
  });
  mockGetSession.mockReturnValue({ terminalId: 't1', workspaceId: 'ws-1', type: 'claude' } as ReturnType<typeof ptyManager.getSession>);
  mockFindById.mockReturnValue(WORKSPACE);
  mockLocateTranscript.mockReturnValue('/path/session.jsonl');
  mockReadTrimmed.mockReturnValue(TRANSCRIPT);
  mockGenerateTitle.mockResolvedValue('Fix login redirect loop');
  mockSetTitle.mockReturnValue({ ...WORKSPACE, title: 'Fix login redirect loop' });
  mockSettingsGet.mockReturnValue(null);
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('title-scheduler debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setupMocks();
    capturedOutputCallback = null;
    vi.clearAllMocks();
    setupMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('arms an 8-second debounce on output activity', async () => {
    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    capturedOutputCallback!('t1', 'some output');

    // No generation before debounce fires
    expect(mockGenerateTitle).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    expect(mockGenerateTitle).toHaveBeenCalledOnce();
  });

  it('re-arms the debounce when activity arrives before it fires (single fire)', async () => {
    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    capturedOutputCallback!('t1', 'chunk 1');
    await vi.advanceTimersByTimeAsync(4000);
    capturedOutputCallback!('t1', 'chunk 2');
    await vi.advanceTimersByTimeAsync(4000);
    // Only 4s have passed since re-arm; should not fire yet
    expect(mockGenerateTitle).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4000);
    await Promise.resolve();

    expect(mockGenerateTitle).toHaveBeenCalledOnce();
  });

  it('fires only once even on settle (single-fire, not repeating)', async () => {
    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    capturedOutputCallback!('t1', 'output');
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    expect(mockGenerateTitle).toHaveBeenCalledOnce();
  });
});

describe('title-scheduler in-flight guard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    capturedOutputCallback = null;
    vi.clearAllMocks();
    setupMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('skips a second generation while one is in-flight', async () => {
    let resolveFirst!: (v: string | null) => void;
    const firstCallPromise = new Promise<string | null>((res) => { resolveFirst = res; });
    mockGenerateTitle.mockReturnValueOnce(firstCallPromise);

    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    // Arm debounce and fire
    capturedOutputCallback!('t1', 'chunk');
    await vi.advanceTimersByTimeAsync(8000);

    // While in-flight, new activity re-arms the debounce
    capturedOutputCallback!('t1', 'more output');
    // Let that second debounce fire too (but in-flight guard should prevent a second spawn)
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    // Only one call so far (second debounce fired but in-flight → skip)
    expect(mockGenerateTitle).toHaveBeenCalledOnce();

    // Resolve the first call
    resolveFirst('Fix login redirect loop');
    await Promise.resolve();
  });
});

// ── US3 settings guard (Phase 5) ──────────────────────────────────────────

describe('title-scheduler settings guard (US3)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    capturedOutputCallback = null;
    vi.clearAllMocks();
    setupMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounce IS armed when autoWorkspaceTitles is false (guard fires at execution time)', async () => {
    mockSettingsGet.mockReturnValue('false');

    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    // Activity arms the debounce even when setting is false
    capturedOutputCallback!('t1', 'output');
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    // The setting guard fires at debounce-fire time → generation is skipped
    expect(mockGenerateTitle).not.toHaveBeenCalled();
    expect(mockSetTitle).not.toHaveBeenCalled();
  });

  it('does not emit workspace:titleUpdated when setting is false', async () => {
    mockSettingsGet.mockReturnValue('false');

    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    capturedOutputCallback!('t1', 'output');
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    expect(mainWindow.webContents.send).not.toHaveBeenCalled();
  });

  it('churn guard: does not call setTitle when model echoes currentTitle', async () => {
    const currentTitle = 'Fix login redirect loop';
    mockFindById.mockReturnValue({ ...WORKSPACE, title: currentTitle });
    mockGenerateTitle.mockResolvedValue(currentTitle);

    const { registerTitleGeneration } = await import('../../../src/main/title/title-scheduler.js');
    const mainWindow = { webContents: { send: vi.fn() }, isDestroyed: () => false } as unknown as import('electron').BrowserWindow;
    registerTitleGeneration(mainWindow);

    capturedOutputCallback!('t1', 'output');
    await vi.advanceTimersByTimeAsync(8000);
    await Promise.resolve();

    expect(mockSetTitle).not.toHaveBeenCalled();
    expect(mainWindow.webContents.send).not.toHaveBeenCalled();
  });
});
