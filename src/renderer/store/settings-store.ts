import { create } from 'zustand';
import { errorMessage } from '../lib/ipc-error.js';

export const WORKTREE_ROOT_KEY = 'worktreeRoot';

interface SettingsState {
  worktreeRoot: string;
  loading: boolean;
  error: string | null;
}

interface SettingsActions {
  fetchSettings: () => Promise<void>;
  setWorktreeRoot: (value: string) => Promise<void>;
  pickWorktreeRoot: () => Promise<void>;
  clearError: () => void;
}

export const useSettingsStore = create<SettingsState & SettingsActions>((set) => ({
  worktreeRoot: '',
  loading: false,
  error: null,

  fetchSettings: async () => {
    set({ loading: true, error: null });
    try {
      const value = await window.api.settings.get({ key: WORKTREE_ROOT_KEY });
      set({ worktreeRoot: value ?? '', loading: false });
    } catch (err) {
      set({ error: errorMessage(err), loading: false });
    }
  },

  setWorktreeRoot: async (value: string) => {
    try {
      await window.api.settings.set({ key: WORKTREE_ROOT_KEY, value });
      set({ worktreeRoot: value });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  pickWorktreeRoot: async () => {
    try {
      const picked = await window.api.dialog.pickFolder();
      if (picked !== null) {
        await window.api.settings.set({ key: WORKTREE_ROOT_KEY, value: picked });
        set({ worktreeRoot: picked });
      }
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  clearError: () => set({ error: null }),
}));
