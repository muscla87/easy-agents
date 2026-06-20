import type { BrowserWindow} from 'electron';
import { app } from 'electron';
import { handle } from './registry.js';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as prDao from '../storage/pull-request-dao.js';
import * as prFetcher from '../gh/pr-fetcher.js';
import type { IpcError, PrFetchArgs, PrFetchResult, PrUpdatedEvent } from '../../shared/types/index.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handlePrFetch(args: PrFetchArgs): Promise<PrFetchResult> {
  const ws = workspaceDao.findById(args.workspaceId);
  if (!ws) {
    throw ipcError('WORKSPACE_NOT_FOUND', `Workspace not found: ${args.workspaceId}`);
  }

  let fetched;
  try {
    fetched = prFetcher.fetchPullRequest(ws.worktreePath, ws.branchName);
  } catch (err) {
    const e = err as IpcError;
    throw ipcError(e.code ?? 'GH_NOT_AVAILABLE', e.message ?? 'Failed to fetch PR.', e.detail);
  }

  if (fetched === null) {
    prDao.deletePullRequest(ws.id);
    return null;
  }

  return prDao.upsert({
    workspaceId: ws.id,
    prNumber: fetched.prNumber,
    title: fetched.title,
    url: fetched.url,
    state: fetched.state,
  });
}

let pollTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Background poll: every 5 minutes, refresh each workspace's PR and emit
 * `pr:updated` when the data changed. Pauses while the window is hidden or
 * minimised; gh failures (unavailable / rate-limited) are skipped silently.
 */
function pollOnce(mainWindow: BrowserWindow): void {
  if (mainWindow.isDestroyed() || mainWindow.isMinimized() || !mainWindow.isVisible()) {
    return;
  }
  for (const ws of workspaceDao.list()) {
    let fetched;
    try {
      fetched = prFetcher.fetchPullRequest(ws.worktreePath, ws.branchName);
    } catch {
      continue;
    }
    const prev = prDao.findByWorkspaceId(ws.id);
    if (fetched === null) {
      if (prev !== null) {
        prDao.deletePullRequest(ws.id);
        const event: PrUpdatedEvent = { workspaceId: ws.id, pullRequest: null };
        mainWindow.webContents.send('pr:updated', event);
      }
      continue;
    }
    const updated = prDao.upsert({
      workspaceId: ws.id,
      prNumber: fetched.prNumber,
      title: fetched.title,
      url: fetched.url,
      state: fetched.state,
    });
    if (
      prev === null ||
      prev.prNumber !== updated.prNumber ||
      prev.state !== updated.state ||
      prev.title !== updated.title
    ) {
      const event: PrUpdatedEvent = { workspaceId: ws.id, pullRequest: updated };
      mainWindow.webContents.send('pr:updated', event);
    }
  }
}

export function registerPrHandlers(mainWindow: BrowserWindow): void {
  handle('pr:fetch', (_event, args: PrFetchArgs) => handlePrFetch(args));

  pollTimer = setInterval(() => {
    pollOnce(mainWindow);
  }, 5 * 60 * 1000);

  app.on('window-all-closed', () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  });
}
