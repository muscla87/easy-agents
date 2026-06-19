import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Repository } from '@shared/types/entities.js';

// DAO mock — must be hoisted before the module under test is imported
vi.mock('../../../src/main/storage/repository-dao.js', () => ({
  insert: vi.fn(),
  list: vi.fn(),
  findByPath: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
}));

// fs mock — must be hoisted before the module under test is imported
vi.mock('fs', () => ({
  default: { existsSync: vi.fn() },
  existsSync: vi.fn(),
}));

import * as dao from '../../../src/main/storage/repository-dao.js';
import fs from 'fs';
import { handleRepoRegister } from '../../../src/main/ipc/repo-handlers.js';

const mockDao = vi.mocked(dao);
const mockExistsSync = vi.mocked(fs.existsSync);

const MOCK_REPO: Repository = {
  id: 'repo-uuid-1',
  name: 'my-project',
  absolutePath: '/home/user/my-project',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastAccessedAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleRepoRegister', () => {
  it('valid-path: returns inserted repository when path is a valid git repo not yet registered', async () => {
    mockExistsSync.mockImplementation((p) => {
      const normalized = String(p);
      // Both the directory and its .git subdirectory exist
      return normalized === '/home/user/my-project' || normalized === '/home/user/my-project/.git';
    });
    mockDao.findByPath.mockReturnValue(null);
    mockDao.insert.mockReturnValue(MOCK_REPO);

    const result = await handleRepoRegister({ path: '/home/user/my-project' });

    expect(result).toEqual(MOCK_REPO);
    expect(mockDao.findByPath).toHaveBeenCalledWith('/home/user/my-project');
    expect(mockDao.insert).toHaveBeenCalledOnce();
  });

  it('INVALID_PATH: throws IpcError with code INVALID_PATH when directory does not exist', async () => {
    mockExistsSync.mockReturnValue(false);

    await expect(
      handleRepoRegister({ path: '/nonexistent/path' }),
    ).rejects.toMatchObject({ code: 'INVALID_PATH' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });

  it('NOT_A_GIT_REPO: throws IpcError with code NOT_A_GIT_REPO when directory exists but .git does not', async () => {
    mockExistsSync.mockImplementation((p) => {
      const normalized = String(p);
      // Directory exists but .git does not
      return normalized === '/home/user/plain-dir';
    });

    await expect(
      handleRepoRegister({ path: '/home/user/plain-dir' }),
    ).rejects.toMatchObject({ code: 'NOT_A_GIT_REPO' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });

  it('ALREADY_REGISTERED: throws IpcError with code ALREADY_REGISTERED when path is already in the DAO', async () => {
    mockExistsSync.mockImplementation((p) => {
      const normalized = String(p);
      return (
        normalized === '/home/user/my-project' ||
        normalized === '/home/user/my-project/.git'
      );
    });
    mockDao.findByPath.mockReturnValue(MOCK_REPO);

    await expect(
      handleRepoRegister({ path: '/home/user/my-project' }),
    ).rejects.toMatchObject({ code: 'ALREADY_REGISTERED' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });
});
