import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the settings DAO so resolveCommand reads our configured shell without a DB.
vi.mock('../../../src/main/storage/settings-dao.js', () => ({
  get: vi.fn(),
}));

// pty-manager imports node-pty (native) and session-log-dao (→ better-sqlite3 /
// electron). resolveCommand uses neither, so mock them to keep this an
// ABI-independent unit test under plain Node.
vi.mock('node-pty', () => ({ spawn: vi.fn() }));
vi.mock('../../../src/main/storage/session-log-dao.js', () => ({
  insert: vi.fn(),
  markEnded: vi.fn(),
}));

import * as settingsDao from '../../../src/main/storage/settings-dao.js';
import { resolveCommand } from '../../../src/main/terminal/pty-manager.js';
import { SETTINGS_KEYS } from '../../../src/shared/settings-keys.js';

const mockGet = vi.mocked(settingsDao.get);

beforeEach(() => {
  vi.clearAllMocks();
  mockGet.mockReturnValue(null);
});

describe('resolveCommand (plain shell)', () => {
  it('uses the platform default when no shell is configured', () => {
    mockGet.mockReturnValue(null);
    const { file, args } = resolveCommand('plain');
    expect(args).toEqual([]);
    // Default differs by platform; just assert it picked *some* non-empty shell.
    expect(file.length).toBeGreaterThan(0);
  });

  it('uses the configured shell when set', () => {
    mockGet.mockImplementation((key: string) =>
      key === SETTINGS_KEYS.terminalShell ? 'pwsh.exe' : null,
    );
    const { file, args } = resolveCommand('plain');
    expect(file).toBe('pwsh.exe');
    expect(args).toEqual([]);
  });

  it('parses space-separated shell arguments', () => {
    mockGet.mockImplementation((key: string) => {
      if (key === SETTINGS_KEYS.terminalShell) return 'pwsh.exe';
      if (key === SETTINGS_KEYS.terminalShellArgs) return '-NoLogo  -NoProfile';
      return null;
    });
    const { file, args } = resolveCommand('plain');
    expect(file).toBe('pwsh.exe');
    expect(args).toEqual(['-NoLogo', '-NoProfile']);
  });

  it('ignores a blank/whitespace-only configured shell', () => {
    mockGet.mockImplementation((key: string) =>
      key === SETTINGS_KEYS.terminalShell ? '   ' : null,
    );
    const { file } = resolveCommand('plain');
    expect(file).not.toBe('   ');
    expect(file.length).toBeGreaterThan(0);
  });
});
