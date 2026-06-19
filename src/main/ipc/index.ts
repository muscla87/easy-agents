import { BrowserWindow } from 'electron';
import { registerSetupHandlers } from './setup-handlers.js';
import { registerRepoHandlers } from './repo-handlers.js';
import { registerWorkspaceHandlers } from './workspace-handlers.js';
import { registerTerminalHandlers } from './terminal-handlers.js';
import { registerFsHandlers } from './fs-handlers.js';

export function registerAllHandlers(mainWindow: BrowserWindow): void {
  registerSetupHandlers();
  registerRepoHandlers();
  registerWorkspaceHandlers();
  registerTerminalHandlers(mainWindow);
  registerFsHandlers();
  // diff handlers — registered in later task
  // comment handlers — registered in later task
  // pr handlers — registered in later task
  // utility handlers — registered in later task
}
