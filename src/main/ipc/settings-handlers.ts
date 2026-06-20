import { dialog } from 'electron';
import type { BrowserWindow } from 'electron';
import { handle } from './registry.js';
import * as settingsDao from '../storage/settings-dao.js';
import type {
  SettingsGetArgs,
  SettingsGetResult,
  SettingsSetArgs,
  DialogPickFolderResult,
} from '../../shared/types/index.js';

export async function handleSettingsGet(args: SettingsGetArgs): Promise<SettingsGetResult> {
  return settingsDao.get(args.key);
}

export async function handleSettingsSet(args: SettingsSetArgs): Promise<void> {
  settingsDao.set(args.key, args.value);
}

export async function handleDialogPickFolder(
  mainWindow: BrowserWindow,
): Promise<DialogPickFolderResult> {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
}

export function registerSettingsHandlers(mainWindow: BrowserWindow): void {
  handle('settings:get', (_event, args: SettingsGetArgs) => handleSettingsGet(args));
  handle('settings:set', (_event, args: SettingsSetArgs) => handleSettingsSet(args));
  handle('dialog:pickFolder', () => handleDialogPickFolder(mainWindow));
}
