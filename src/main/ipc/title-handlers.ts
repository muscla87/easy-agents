import type { BrowserWindow } from 'electron';
import { app } from 'electron';
import { registerTitleGeneration } from '../title/title-scheduler.js';

export function registerTitleHandlers(mainWindow: BrowserWindow): void {
  const dispose = registerTitleGeneration(mainWindow);

  app.on('window-all-closed', () => {
    dispose();
  });
}
