import { BrowserWindow, app } from 'electron';
import { execFileSync } from 'child_process';
import { handle } from './registry.js';
import type { SetupStatus, SetupStatusChangedEvent } from '@shared/types/index.js';

export function checkSetupStatus(): SetupStatus {
  const isWindows = process.platform === 'win32';

  // Claude Code
  let claudeInstalled = false;
  let claudePath: string | null = null;
  try {
    const raw = execFileSync(
      isWindows ? 'where' : 'which',
      ['claude'],
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
    claudePath = raw.trim().split('\n')[0]?.trim() ?? null;
    claudeInstalled = claudePath !== null && claudePath.length > 0;
  } catch {
    claudeInstalled = false;
    claudePath = null;
  }

  // gh CLI
  let ghInstalled = false;
  let ghAuthenticated = false;
  try {
    execFileSync(
      isWindows ? 'where' : 'which',
      ['gh'],
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
    ghInstalled = true;
    try {
      execFileSync('gh', ['auth', 'status'], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      ghAuthenticated = true;
    } catch {
      ghAuthenticated = false;
    }
  } catch {
    ghInstalled = false;
    ghAuthenticated = false;
  }

  // Git
  let gitInstalled = false;
  let gitVersion: string | null = null;
  try {
    const raw = execFileSync('git', ['--version'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const match = /git version (\S+)/.exec(raw.trim());
    gitVersion = match?.[1] ?? null;
    gitInstalled = true;
  } catch {
    gitInstalled = false;
    gitVersion = null;
  }

  return {
    claudeCode: { installed: claudeInstalled, path: claudePath },
    ghCli: { installed: ghInstalled, authenticated: ghAuthenticated },
    git: { installed: gitInstalled, version: gitVersion },
  };
}

export function registerSetupHandlers(): void {
  handle('setup:check', () => checkSetupStatus());

  let lastStatusJson = JSON.stringify(checkSetupStatus());
  const intervalId = setInterval(() => {
    const current = checkSetupStatus();
    const currentJson = JSON.stringify(current);
    if (currentJson !== lastStatusJson) {
      lastStatusJson = currentJson;
      const event: SetupStatusChangedEvent = {
        claudeCode: { installed: current.claudeCode.installed },
        ghCli: {
          installed: current.ghCli.installed,
          authenticated: current.ghCli.authenticated,
        },
      };
      BrowserWindow.getAllWindows().forEach((win) => {
        win.webContents.send('setup:statusChanged', event);
      });
    }
  }, 60_000);

  app.on('window-all-closed', () => {
    clearInterval(intervalId);
  });
}
