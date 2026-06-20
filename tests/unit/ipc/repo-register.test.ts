import { describe, it, expect, vi, beforeEach } from 'vitest';
import path from 'path';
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

// The handler resolves the incoming path with path.resolve(), which yields a
// platform-native absolute path (e.g. C:\... on win32, /... on POSIX). Build all
// fixtures the same way so the mocks compare against what the handler actually sees.
const PROJECT_DIR = path.resolve('/home/user/my-project');
const PROJECT_GIT = path.join(PROJECT_DIR, '.git');
const PLAIN_DIR = path.resolve('/home/user/plain-dir');
const MISSING_DIR = path.resolve('/nonexistent/path');

const MOCK_REPO: Repository = {
  id: 'repo-uuid-1',
  name: 'my-project',
  absolutePath: PROJECT_DIR,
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
      return normalized === PROJECT_DIR || normalized === PROJECT_GIT;
    });
    mockDao.findByPath.mockReturnValue(null);
    mockDao.insert.mockReturnValue(MOCK_REPO);

    const result = await handleRepoRegister({ path: PROJECT_DIR });

    expect(result).toEqual(MOCK_REPO);
    expect(mockDao.findByPath).toHaveBeenCalledWith(PROJECT_DIR);
    expect(mockDao.insert).toHaveBeenCalledOnce();
  });

  it('INVALID_PATH: throws IpcError with code INVALID_PATH when directory does not exist', async () => {
    mockExistsSync.mockReturnValue(false);

    await expect(
      handleRepoRegister({ path: MISSING_DIR }),
    ).rejects.toMatchObject({ code: 'INVALID_PATH' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });

  it('NOT_A_GIT_REPO: throws IpcError with code NOT_A_GIT_REPO when directory exists but .git does not', async () => {
    mockExistsSync.mockImplementation((p) => {
      const normalized = String(p);
      // Directory exists but .git does not
      return normalized === PLAIN_DIR;
    });

    await expect(
      handleRepoRegister({ path: PLAIN_DIR }),
    ).rejects.toMatchObject({ code: 'NOT_A_GIT_REPO' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });

  it('ALREADY_REGISTERED: throws IpcError with code ALREADY_REGISTERED when path is already in the DAO', async () => {
    mockExistsSync.mockImplementation((p) => {
      const normalized = String(p);
      return normalized === PROJECT_DIR || normalized === PROJECT_GIT;
    });
    mockDao.findByPath.mockReturnValue(MOCK_REPO);

    await expect(
      handleRepoRegister({ path: PROJECT_DIR }),
    ).rejects.toMatchObject({ code: 'ALREADY_REGISTERED' });

    expect(mockDao.insert).not.toHaveBeenCalled();
  });
});
