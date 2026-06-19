import { ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import type {
  IpcError,
  FsListDirectoryArgs,
  FsListDirectoryResult,
} from '../../shared/types/index.js';
import type { FileTreeNode } from '../../shared/types/entities.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handleFsListDirectory(args: FsListDirectoryArgs): Promise<FsListDirectoryResult> {
  const absolutePath = path.join(args.worktreePath, args.relativePath);

  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isDirectory()) {
    throw ipcError('PATH_NOT_FOUND', `Path not found or not a directory: ${absolutePath}`);
  }

  const entries = fs.readdirSync(absolutePath, { withFileTypes: true });

  const nodes: FileTreeNode[] = entries
    .filter((e) => e.isFile() || e.isDirectory())
    .map((e): FileTreeNode => ({
      name: e.name,
      relativePath: path.join(args.relativePath, e.name).replace(/\\/g, '/'),
      type: e.isDirectory() ? 'directory' : 'file',
      childCount: e.isDirectory()
        ? fs.readdirSync(path.join(absolutePath, e.name)).length
        : undefined,
    }))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  return nodes;
}

export function registerFsHandlers(): void {
  ipcMain.handle('fs:listDirectory', (_event, args: FsListDirectoryArgs) =>
    handleFsListDirectory(args),
  );
}
