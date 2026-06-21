import type { BrowserWindow } from 'electron';
import * as ptyManager from '../terminal/pty-manager.js';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as settingsDao from '../storage/settings-dao.js';
import { SETTINGS_KEYS } from '../../shared/settings-keys.js';
import { locateTranscript } from './transcript-locator.js';
import { readTrimmedTranscript } from './transcript-reader.js';
import { generateTitle } from './title-summarizer.js';
import type { WorkspaceTitleUpdatedEvent } from '../../shared/types/ipc.js';

const DEBOUNCE_MS = 8_000;

interface WorkspaceSchedulerState {
  debounceTimer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
}

export function registerTitleGeneration(mainWindow: BrowserWindow): () => void {
  const stateMap = new Map<string, WorkspaceSchedulerState>();

  function getState(workspaceId: string): WorkspaceSchedulerState {
    let state = stateMap.get(workspaceId);
    if (!state) {
      state = { debounceTimer: null, inFlight: false };
      stateMap.set(workspaceId, state);
    }
    return state;
  }

  async function runGeneration(workspaceId: string): Promise<void> {
    const state = getState(workspaceId);

    // Check setting at debounce-fire time so toggling takes effect within one window
    const settingValue = settingsDao.get(SETTINGS_KEYS.autoWorkspaceTitles);
    if (settingValue === 'false') {
      console.log('[title] skipped (autoWorkspaceTitles = false)');
      return;
    }

    if (state.inFlight) {
      console.log('[title] skipped (generation already in-flight for', workspaceId, ')');
      return;
    }
    state.inFlight = true;

    try {
      const workspace = workspaceDao.findById(workspaceId);
      if (!workspace) {
        console.error('[title] workspace not found:', workspaceId);
        return;
      }

      console.log('[title] starting generation for', workspace.branchName, '| worktreePath:', workspace.worktreePath);

      const transcriptPath = locateTranscript(workspace.worktreePath);
      if (!transcriptPath) {
        console.log('[title] no transcript found at', workspace.worktreePath);
        return;
      }
      console.log('[title] transcript found:', transcriptPath);

      const trimmed = readTrimmedTranscript(transcriptPath);
      if (!trimmed) {
        console.log('[title] transcript has insufficient content');
        return;
      }
      console.log('[title] transcript read OK — firstUserText:', trimmed.firstUserText.slice(0, 80));

      const currentTitle = workspace.title;
      const newTitle = await generateTitle({ transcript: trimmed, currentTitle });

      if (newTitle === null) {
        console.log('[title] generateTitle returned null (non-fatal)');
        return;
      }
      if (newTitle.trim() === currentTitle) {
        console.log('[title] churn guard: title unchanged, skipping update');
        return;
      }

      console.log('[title] new title:', newTitle);
      workspaceDao.setTitle(workspaceId, newTitle);

      if (!mainWindow.isDestroyed()) {
        const event: WorkspaceTitleUpdatedEvent = { workspaceId, title: newTitle };
        mainWindow.webContents.send('workspace:titleUpdated', event);
      }
    } catch (err) {
      console.error('[title] runGeneration error:', err);
    } finally {
      state.inFlight = false;
    }
  }

  const disposeOutput = ptyManager.onOutput((terminalId, _data) => {
    const session = ptyManager.getSession(terminalId);
    if (!session || session.type !== 'claude') return;

    const { workspaceId } = session;
    const state = getState(workspaceId);

    if (state.debounceTimer !== null) {
      clearTimeout(state.debounceTimer);
    }

    state.debounceTimer = setTimeout(() => {
      state.debounceTimer = null;
      void runGeneration(workspaceId);
    }, DEBOUNCE_MS);
  });

  function dispose(): void {
    disposeOutput();
    for (const state of stateMap.values()) {
      if (state.debounceTimer !== null) {
        clearTimeout(state.debounceTimer);
        state.debounceTimer = null;
      }
    }
    stateMap.clear();
  }

  return dispose;
}
