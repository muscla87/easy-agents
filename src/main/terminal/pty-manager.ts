import * as nodePty from 'node-pty';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import * as sessionLogDao from '../storage/session-log-dao.js';
import type { SessionType } from '../../shared/types/entities.js';

export interface PtySession {
  terminalId: string;
  workspaceId: string;
  type: 'claude' | 'plain';
  pty: nodePty.IPty;
  logFilePath: string;
  logStream: fs.WriteStream;
}

// In-memory session map
const sessions = new Map<string, PtySession>();

// Event listeners that IPC handlers register to receive output/exit
type OutputListener = (terminalId: string, data: string) => void;
type ExitListener = (
  terminalId: string,
  workspaceId: string,
  exitCode: number | null,
  type: 'claude' | 'plain',
) => void;

const outputListeners: OutputListener[] = [];
const exitListeners: ExitListener[] = [];

export function onOutput(listener: OutputListener): () => void {
  outputListeners.push(listener);
  return () => {
    const idx = outputListeners.indexOf(listener);
    if (idx >= 0) outputListeners.splice(idx, 1);
  };
}

export function onExit(listener: ExitListener): () => void {
  exitListeners.push(listener);
  return () => {
    const idx = exitListeners.indexOf(listener);
    if (idx >= 0) exitListeners.splice(idx, 1);
  };
}

export function spawnSession(
  workspaceId: string,
  worktreePath: string,
  type: 'claude' | 'plain',
): PtySession {
  const terminalId = uuidv4();

  // Determine shell/command
  const isWindows = process.platform === 'win32';
  const shell =
    type === 'claude'
      ? isWindows
        ? 'claude.cmd'
        : 'claude'
      : isWindows
        ? 'powershell.exe'
        : (process.env.SHELL ?? '/bin/bash');

  // Create log directory and file
  const logDir = path.join(worktreePath, '.easy-agents-logs');
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
  const logFilePath = path.join(logDir, `${terminalId}.log`);
  const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

  // Record SessionLog in DB
  const sessionType: SessionType = type === 'claude' ? 'Claude' : 'Plain';
  const sessionLog = sessionLogDao.insert({ workspaceId, sessionType, logFilePath });

  const pty = nodePty.spawn(shell, [], {
    name: 'xterm-256color',
    cols: 80,
    rows: 24,
    cwd: worktreePath,
    env: process.env as Record<string, string>,
  });

  const session: PtySession = { terminalId, workspaceId, type, pty, logFilePath, logStream };
  sessions.set(terminalId, session);

  // Wire up data → log + listeners
  pty.onData((data) => {
    logStream.write(data);
    outputListeners.forEach((fn) => fn(terminalId, data));
  });

  // Wire up exit → cleanup + listeners
  pty.onExit(({ exitCode }) => {
    logStream.end();
    sessionLogDao.markEnded(sessionLog.id);
    sessions.delete(terminalId);
    exitListeners.forEach((fn) => fn(terminalId, workspaceId, exitCode ?? null, type));
  });

  return session;
}

export function getSession(terminalId: string): PtySession | null {
  return sessions.get(terminalId) ?? null;
}

export function sendInput(terminalId: string, data: string): void {
  const session = sessions.get(terminalId);
  if (!session) throw { code: 'SESSION_NOT_FOUND', message: `No session: ${terminalId}` };
  session.pty.write(data);
}

export function resizeSession(terminalId: string, cols: number, rows: number): void {
  const session = sessions.get(terminalId);
  if (!session) throw { code: 'SESSION_NOT_FOUND', message: `No session: ${terminalId}` };
  session.pty.resize(cols, rows);
}

export function killSession(terminalId: string): void {
  const session = sessions.get(terminalId);
  if (!session) throw { code: 'SESSION_NOT_FOUND', message: `No session: ${terminalId}` };
  session.pty.kill();
}

export function getAllSessions(): PtySession[] {
  return Array.from(sessions.values());
}
