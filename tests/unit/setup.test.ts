import { describe, it, expect } from 'vitest';
import type { SetupStatus } from '@shared/types/entities.js';
import { isStartupBlocked, missingRequiredTools, ghWarning } from '../../src/renderer/lib/setup.js';

function status(over: Partial<{
  claude: boolean;
  git: boolean;
  gh: boolean;
  ghAuth: boolean;
}> = {}): SetupStatus {
  const { claude = true, git = true, gh = true, ghAuth = true } = over;
  return {
    claudeCode: { installed: claude, path: claude ? '/usr/bin/claude' : null },
    ghCli: { installed: gh, authenticated: ghAuth },
    git: { installed: git, version: git ? '2.40.0' : null },
  };
}

describe('missingRequiredTools', () => {
  it('returns empty when git and claude are present', () => {
    expect(missingRequiredTools(status())).toEqual([]);
  });

  it('flags git when missing', () => {
    const missing = missingRequiredTools(status({ git: false }));
    expect(missing.map((m) => m.id)).toEqual(['git']);
  });

  it('flags claude when missing', () => {
    const missing = missingRequiredTools(status({ claude: false }));
    expect(missing.map((m) => m.id)).toEqual(['claudeCode']);
  });

  it('flags both when both missing', () => {
    const missing = missingRequiredTools(status({ git: false, claude: false }));
    expect(missing.map((m) => m.id)).toEqual(['git', 'claudeCode']);
  });

  it('does NOT flag gh (gh is optional)', () => {
    const missing = missingRequiredTools(status({ gh: false, ghAuth: false }));
    expect(missing).toEqual([]);
  });
});

describe('isStartupBlocked', () => {
  it('is false when only gh is missing', () => {
    expect(isStartupBlocked(status({ gh: false, ghAuth: false }))).toBe(false);
  });

  it('is true when a required tool is missing', () => {
    expect(isStartupBlocked(status({ git: false }))).toBe(true);
    expect(isStartupBlocked(status({ claude: false }))).toBe(true);
  });
});

describe('ghWarning', () => {
  it('is null when gh is installed and authenticated', () => {
    expect(ghWarning(status())).toBeNull();
  });

  it('warns when gh is not installed', () => {
    expect(ghWarning(status({ gh: false }))).toMatch(/not installed/i);
  });

  it('warns when gh is installed but unauthenticated', () => {
    expect(ghWarning(status({ gh: true, ghAuth: false }))).toMatch(/auth/i);
  });
});
