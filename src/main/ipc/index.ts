import type { BrowserWindow } from 'electron';
import { registerSetupHandlers } from './setup-handlers.js';
import { registerRepoHandlers } from './repo-handlers.js';
import { registerWorkspaceHandlers } from './workspace-handlers.js';
import { registerTerminalHandlers } from './terminal-handlers.js';
import { registerFsHandlers } from './fs-handlers.js';
import { registerDiffHandlers } from './diff-handlers.js';
import { registerCommentHandlers } from './comment-handlers.js';
import { registerPrHandlers } from './pr-handlers.js';
import { registerSettingsHandlers } from './settings-handlers.js';
import { registerTitleHandlers } from './title-handlers.js';

export function registerAllHandlers(mainWindow: BrowserWindow): void {
  registerSetupHandlers();
  registerRepoHandlers();
  registerWorkspaceHandlers();
  registerTerminalHandlers(mainWindow);
  registerFsHandlers();
  registerDiffHandlers(mainWindow);
  registerCommentHandlers();
  registerPrHandlers(mainWindow);
  registerSettingsHandlers(mainWindow);
  registerTitleHandlers(mainWindow);
}
