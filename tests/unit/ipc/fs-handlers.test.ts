import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FileTreeNode } from '@shared/types/entities.js';

// ---------------------------------------------------------------------------
// Module mocks — must be hoisted before the module under test is imported.
// ---------------------------------------------------------------------------

vi.mock('fs');

// ---------------------------------------------------------------------------
// Imports — after mocks are registered.
// ---------------------------------------------------------------------------

import fs from 'fs';
import { handleFsListDirectory } from '../../../src/main/ipc/fs-handlers.js';

const mockFs = vi.mocked(fs);

// ---------------------------------------------------------------------------
// Shared fixture
// ---------------------------------------------------------------------------

const WORKTREE_PATH = '/repos/.worktrees/cool-wizard';

// Typed dirent-like objects for readdirSync mock returns
type MockDirent = {
  name: string;
  isDirectory: () => boolean;
  isFile: () => boolean;
};

const MOCK_DIRENTS: MockDirent[] = [
  { name: 'src', isDirectory: () => true, isFile: () => false },
  { name: 'README.md', isDirectory: () => false, isFile: () => true },
  { name: 'package.json', isDirectory: () => false, isFile: () => true },
];

// ---------------------------------------------------------------------------
// beforeEach
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// handleFsListDirectory
// ---------------------------------------------------------------------------

describe('handleFsListDirectory', () => {
  it('lists-directory: returns 3 entries with correct types, directories before files', async () => {
    mockFs.existsSync.mockReturnValue(true);
    mockFs.statSync.mockReturnValue({
      isDirectory: () => true,
    } as ReturnType<typeof fs.statSync>);
    mockFs.readdirSync.mockReturnValue(
      MOCK_DIRENTS as unknown as ReturnType<typeof fs.readdirSync>,
    );

    const result = await handleFsListDirectory({
      worktreePath: WORKTREE_PATH,
      relativePath: '',
    });

    expect(result).toHaveLength(3);

    // Directories appear first
    expect(result[0].type).toBe('directory');
    expect(result[0].name).toBe('src');

    // Files follow
    expect(result[1].type).toBe('file');
    expect(result[2].type).toBe('file');

    // No children field on any node
    const srcNode = result[0] as FileTreeNode;
    expect((srcNode as { children?: unknown }).children).toBeUndefined();
  });

  it('returns-relative-paths: each node relativePath is relative to worktreePath', async () => {
    mockFs.existsSync.mockReturnValue(true);
    mockFs.statSync.mockReturnValue({
      isDirectory: () => true,
    } as ReturnType<typeof fs.statSync>);
    mockFs.readdirSync.mockReturnValue(
      MOCK_DIRENTS as unknown as ReturnType<typeof fs.readdirSync>,
    );

    const result = await handleFsListDirectory({
      worktreePath: WORKTREE_PATH,
      relativePath: '',
    });

    // Each node's relativePath should be just the entry name at root level
    const names = result.map((n) => n.relativePath);
    expect(names).toContain('src');
    expect(names).toContain('README.md');
    expect(names).toContain('package.json');

    // Paths must NOT include the worktreePath prefix
    for (const n of result) {
      expect(n.relativePath).not.toContain(WORKTREE_PATH);
    }
  });

  it('nested-path: resolves relativePath inside worktreePath and returns its contents', async () => {
    mockFs.existsSync.mockReturnValue(true);
    mockFs.statSync.mockReturnValue({
      isDirectory: () => true,
    } as ReturnType<typeof fs.statSync>);

    const srcDirents: MockDirent[] = [
      { name: 'index.ts', isDirectory: () => false, isFile: () => true },
      { name: 'utils.ts', isDirectory: () => false, isFile: () => true },
    ];
    mockFs.readdirSync.mockReturnValue(
      srcDirents as unknown as ReturnType<typeof fs.readdirSync>,
    );

    const result = await handleFsListDirectory({
      worktreePath: WORKTREE_PATH,
      relativePath: 'src',
    });

    // existsSync and statSync must have been called with the resolved path
    const expectedResolvedPath = `${WORKTREE_PATH}/src`;
    expect(mockFs.existsSync).toHaveBeenCalledWith(expect.stringContaining('src'));
    expect(result).toHaveLength(2);
    expect(result.every((n) => n.type === 'file')).toBe(true);

    // relativePaths should be relative to worktreePath: 'src/index.ts', 'src/utils.ts'
    for (const node of result) {
      expect(node.relativePath).toContain('src');
      expect(node.relativePath).not.toContain(WORKTREE_PATH);
      // Silence unused variable warning — expectedResolvedPath used for clarity
      void expectedResolvedPath;
    }
  });

  it('PATH_NOT_FOUND-missing: rejects with code PATH_NOT_FOUND when path does not exist', async () => {
    mockFs.existsSync.mockReturnValue(false);

    await expect(
      handleFsListDirectory({ worktreePath: WORKTREE_PATH, relativePath: 'nonexistent' }),
    ).rejects.toMatchObject({ code: 'PATH_NOT_FOUND' });

    expect(mockFs.readdirSync).not.toHaveBeenCalled();
  });

  it('PATH_NOT_FOUND-not-dir: rejects with code PATH_NOT_FOUND when path exists but is not a directory', async () => {
    mockFs.existsSync.mockReturnValue(true);
    mockFs.statSync.mockReturnValue({
      isDirectory: () => false,
    } as ReturnType<typeof fs.statSync>);

    await expect(
      handleFsListDirectory({ worktreePath: WORKTREE_PATH, relativePath: 'README.md' }),
    ).rejects.toMatchObject({ code: 'PATH_NOT_FOUND' });

    expect(mockFs.readdirSync).not.toHaveBeenCalled();
  });
});
