import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SETTINGS_KEYS } from '../../../src/shared/settings-keys.js';

// Settings DAO mock — hoisted before the module under test is imported.
vi.mock('../../../src/main/storage/settings-dao.js', () => ({
  get: vi.fn(),
  set: vi.fn(),
}));

import * as settingsDao from '../../../src/main/storage/settings-dao.js';
import {
  handleSettingsGet,
  handleSettingsSet,
} from '../../../src/main/ipc/settings-handlers.js';

const mockDao = vi.mocked(settingsDao);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleSettingsGet', () => {
  it('returns the stored value for a key', async () => {
    mockDao.get.mockReturnValue('/custom/worktrees');

    const result = await handleSettingsGet({ key: 'worktreeRoot' });

    expect(result).toBe('/custom/worktrees');
    expect(mockDao.get).toHaveBeenCalledWith('worktreeRoot');
  });

  it('returns null when the key is unset', async () => {
    mockDao.get.mockReturnValue(null);

    const result = await handleSettingsGet({ key: 'worktreeRoot' });

    expect(result).toBeNull();
  });
});

describe('handleSettingsSet', () => {
  it('persists the value via the DAO', async () => {
    await handleSettingsSet({ key: 'worktreeRoot', value: '/custom/worktrees' });

    expect(mockDao.set).toHaveBeenCalledWith('worktreeRoot', '/custom/worktrees');
  });
});

describe('SETTINGS_KEYS', () => {
  it('includes autoWorkspaceTitles key for US3 toggle', () => {
    expect(SETTINGS_KEYS).toHaveProperty('autoWorkspaceTitles');
    expect(SETTINGS_KEYS.autoWorkspaceTitles).toBe('autoWorkspaceTitles');
  });
});
