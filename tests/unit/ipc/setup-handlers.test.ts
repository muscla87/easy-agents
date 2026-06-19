import { describe, it, expect, vi, beforeEach } from 'vitest';

// child_process must be mocked before importing the module under test
vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}));

import { execFileSync } from 'child_process';
import { checkSetupStatus } from '../../../src/main/ipc/setup-handlers.js';

const mockExecFileSync = vi.mocked(execFileSync);

// Normalise platform-dependent command ('which' vs 'where')
const whichCmd = process.platform === 'win32' ? 'where' : 'which';

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Claude Code
// ---------------------------------------------------------------------------

describe('checkSetupStatus — claudeCode', () => {
  it('claude-installed: returns installed=true and path when which/where succeeds', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') return '/usr/local/bin/claude\n';
      if (cmd === whichCmd && args[0] === 'gh') throw new Error('not found');
      if (cmd === 'git') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.claudeCode.installed).toBe(true);
    expect(result.claudeCode.path).toBe('/usr/local/bin/claude');
  });

  it('claude-not-installed: returns installed=false and path=null when command throws', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') throw new Error('not found');
      if (cmd === 'git') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.claudeCode.installed).toBe(false);
    expect(result.claudeCode.path).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// gh CLI
// ---------------------------------------------------------------------------

describe('checkSetupStatus — ghCli', () => {
  it('gh-installed-authenticated: returns installed=true and authenticated=true when both commands succeed', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') return '/usr/local/bin/gh\n';
      if (cmd === 'gh' && args[0] === 'auth') return 'Logged in to github.com\n';
      if (cmd === 'git') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.ghCli.installed).toBe(true);
    expect(result.ghCli.authenticated).toBe(true);
  });

  it('gh-installed-not-authenticated: returns installed=true and authenticated=false when auth status throws', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') return '/usr/local/bin/gh\n';
      if (cmd === 'gh' && args[0] === 'auth') throw new Error('exit code 1');
      if (cmd === 'git') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.ghCli.installed).toBe(true);
    expect(result.ghCli.authenticated).toBe(false);
  });

  it('gh-not-installed: returns installed=false and authenticated=false when which/where throws', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') throw new Error('not found');
      if (cmd === 'git') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.ghCli.installed).toBe(false);
    expect(result.ghCli.authenticated).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Git
// ---------------------------------------------------------------------------

describe('checkSetupStatus — git', () => {
  it('git-installed: returns installed=true and parsed version string', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') throw new Error('not found');
      if (cmd === 'git' && args[0] === '--version') return 'git version 2.44.0\n';
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.git.installed).toBe(true);
    expect(result.git.version).toBe('2.44.0');
  });

  it('git-not-found: returns installed=false and version=null when command throws', () => {
    mockExecFileSync.mockImplementation((cmd: string, args: readonly string[]) => {
      if (cmd === whichCmd && args[0] === 'claude') throw new Error('not found');
      if (cmd === whichCmd && args[0] === 'gh') throw new Error('not found');
      if (cmd === 'git' && args[0] === '--version') throw new Error('not found');
      throw new Error('unexpected call');
    });

    const result = checkSetupStatus();

    expect(result.git.installed).toBe(false);
    expect(result.git.version).toBeNull();
  });
});
