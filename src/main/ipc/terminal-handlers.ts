import { ipcMain, BrowserWindow } from 'electron';
import fs from 'fs';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as sessionLogDao from '../storage/session-log-dao.js';
import * as ptyManager from '../terminal/pty-manager.js';
import type {
  IpcError,
  TerminalStartArgs,
  TerminalStartResult,
  TerminalInputArgs,
  TerminalResizeArgs,
  TerminalGetHistoryArgs,
  TerminalGetHistoryResult,
  TerminalKillArgs,
} from '../../shared/types/index.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handleTerminalStart(
  args: TerminalStartArgs,
  mainWindow: BrowserWindow,
): Promise<TerminalStartResult> {
  const workspace = workspaceDao.findById(args.workspaceId);
  if (!workspace) {
    throw ipcError('NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }

  const session = ptyManager.spawnSession(args.workspaceId, workspace.worktreePath, args.type);

  // Register push-event listeners for this session
  const removeOutput = ptyManager.onOutput((terminalId, data) => {
    if (terminalId === session.terminalId) {
      mainWindow.webContents.send('terminal:output', { terminalId, data });
    }
  });

  const removeExit = ptyManager.onExit((terminalId, workspaceId, exitCode, sessionType) => {
    if (terminalId === session.terminalId) {
      mainWindow.webContents.send('terminal:exit', { terminalId, workspaceId, exitCode, sessionType });
      removeOutput();
      removeExit();
    }
  });

  return { terminalId: session.terminalId };
}

export async function handleTerminalInput(args: TerminalInputArgs): Promise<void> {
  const session = ptyManager.getSession(args.terminalId);
  if (!session) {
    throw ipcError('SESSION_NOT_FOUND', `No terminal session: ${args.terminalId}`);
  }
  ptyManager.sendInput(args.terminalId, args.data);
}

export async function handleTerminalResize(args: TerminalResizeArgs): Promise<void> {
  const session = ptyManager.getSession(args.terminalId);
  if (!session) {
    throw ipcError('SESSION_NOT_FOUND', `No terminal session: ${args.terminalId}`);
  }
  ptyManager.resizeSession(args.terminalId, args.cols, args.rows);
}

export async function handleTerminalKill(args: TerminalKillArgs): Promise<void> {
  const session = ptyManager.getSession(args.terminalId);
  if (!session) {
    throw ipcError('SESSION_NOT_FOUND', `No terminal session: ${args.terminalId}`);
  }
  ptyManager.killSession(args.terminalId);
}

export async function handleTerminalGetHistory(
  args: TerminalGetHistoryArgs,
): Promise<TerminalGetHistoryResult> {
  const workspace = workspaceDao.findById(args.workspaceId);
  if (!workspace) {
    throw ipcError('NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }

  const sessionLog = sessionLogDao.findLatestClaude(args.workspaceId);
  if (!sessionLog) {
    return { content: null };
  }

  try {
    const content = fs.readFileSync(sessionLog.logFilePath, 'utf8');
    return { content };
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === 'ENOENT') {
      return { content: null };
    }
    throw err;
  }
}

export function registerTerminalHandlers(mainWindow: BrowserWindow): void {
  ipcMain.handle('terminal:start', (_event, args: TerminalStartArgs) =>
    handleTerminalStart(args, mainWindow),
  );
  ipcMain.handle('terminal:input', (_event, args: TerminalInputArgs) =>
    handleTerminalInput(args),
  );
  ipcMain.handle('terminal:resize', (_event, args: TerminalResizeArgs) =>
    handleTerminalResize(args),
  );
  ipcMain.handle('terminal:kill', (_event, args: TerminalKillArgs) =>
    handleTerminalKill(args),
  );
  ipcMain.handle('terminal:getHistory', (_event, args: TerminalGetHistoryArgs) =>
    handleTerminalGetHistory(args),
  );
}
