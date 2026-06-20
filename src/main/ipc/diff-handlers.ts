import type { BrowserWindow } from 'electron';
import { handle } from './registry.js';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as diffComputer from '../git/diff-computer.js';
import * as fileWatcher from '../git/file-watcher.js';
import type {
  IpcError,
  DiffGetUncommittedArgs,
  DiffGetUncommittedResult,
  DiffGetBranchDiffArgs,
  DiffGetBranchDiffResult,
} from '../../shared/types/index.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

function startWatching(
  workspaceId: string,
  worktreePath: string,
  mainWindow: BrowserWindow,
): void {
  fileWatcher.ensureWatching(workspaceId, worktreePath, () => {
    mainWindow.webContents.send('diff:changed', { workspaceId });
  });
}

export async function handleDiffGetUncommitted(
  args: DiffGetUncommittedArgs,
  mainWindow: BrowserWindow,
): Promise<DiffGetUncommittedResult> {
  const ws = workspaceDao.findById(args.workspaceId);
  if (!ws) {
    throw ipcError('WORKSPACE_NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }
  startWatching(ws.id, ws.worktreePath, mainWindow);
  try {
    return diffComputer.computeUncommittedDiff(ws.worktreePath);
  } catch (err) {
    throw ipcError('WORKTREE_NOT_ACCESSIBLE', `Worktree not accessible: ${ws.worktreePath}`, err);
  }
}

export async function handleDiffGetBranchDiff(
  args: DiffGetBranchDiffArgs,
  mainWindow: BrowserWindow,
): Promise<DiffGetBranchDiffResult> {
  const ws = workspaceDao.findById(args.workspaceId);
  if (!ws) {
    throw ipcError('WORKSPACE_NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }
  startWatching(ws.id, ws.worktreePath, mainWindow);
  try {
    return diffComputer.computeBranchDiff(ws.worktreePath, ws.baseBranch);
  } catch (err) {
    throw ipcError('WORKTREE_NOT_ACCESSIBLE', `Worktree not accessible: ${ws.worktreePath}`, err);
  }
}

export function registerDiffHandlers(mainWindow: BrowserWindow): void {
  handle('diff:getUncommitted', (_event, args: DiffGetUncommittedArgs) =>
    handleDiffGetUncommitted(args, mainWindow),
  );
  handle('diff:getBranchDiff', (_event, args: DiffGetBranchDiffArgs) =>
    handleDiffGetBranchDiff(args, mainWindow),
  );
}
