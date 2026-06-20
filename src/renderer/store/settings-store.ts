import { create } from 'zustand';
import { errorMessage } from '../lib/ipc-error.js';
import { SETTINGS_KEYS } from '../../shared/settings-keys.js';
import { setTerminalPrefs, DEFAULT_TERMINAL_FONT_SIZE } from '../terminal/session-registry.js';

export const WORKTREE_ROOT_KEY = SETTINGS_KEYS.worktreeRoot;

interface SettingsState {
  worktreeRoot: string;
  terminalFontFamily: string;
  terminalFontSize: number;
  terminalShell: string;
  terminalShellArgs: string;
  loading: boolean;
  error: string | null;
}

interface SettingsActions {
  fetchSettings: () => Promise<void>;
  setWorktreeRoot: (value: string) => Promise<void>;
  pickWorktreeRoot: () => Promise<void>;
  setTerminalFontFamily: (value: string) => Promise<void>;
  setTerminalFontSize: (value: number) => Promise<void>;
  setTerminalShell: (value: string) => Promise<void>;
  setTerminalShellArgs: (value: string) => Promise<void>;
  clearError: () => void;
}

export const useSettingsStore = create<SettingsState & SettingsActions>((set) => ({
  worktreeRoot: '',
  terminalFontFamily: '',
  terminalFontSize: DEFAULT_TERMINAL_FONT_SIZE,
  terminalShell: '',
  terminalShellArgs: '',
  loading: false,
  error: null,

  fetchSettings: async () => {
    set({ loading: true, error: null });
    try {
      const [worktreeRoot, fontFamily, fontSize, shell, shellArgs] = await Promise.all([
        window.api.settings.get({ key: SETTINGS_KEYS.worktreeRoot }),
        window.api.settings.get({ key: SETTINGS_KEYS.terminalFontFamily }),
        window.api.settings.get({ key: SETTINGS_KEYS.terminalFontSize }),
        window.api.settings.get({ key: SETTINGS_KEYS.terminalShell }),
        window.api.settings.get({ key: SETTINGS_KEYS.terminalShellArgs }),
      ]);
      const parsedSize = fontSize !== null ? Number.parseInt(fontSize, 10) : NaN;
      const terminalFontSize = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : DEFAULT_TERMINAL_FONT_SIZE;
      set({
        worktreeRoot: worktreeRoot ?? '',
        terminalFontFamily: fontFamily ?? '',
        terminalFontSize,
        terminalShell: shell ?? '',
        terminalShellArgs: shellArgs ?? '',
        loading: false,
      });
      // Push the loaded font prefs into the live terminal registry.
      setTerminalPrefs({ fontFamily: fontFamily ?? '', fontSize: terminalFontSize });
    } catch (err) {
      set({ error: errorMessage(err), loading: false });
    }
  },

  setWorktreeRoot: async (value: string) => {
    try {
      await window.api.settings.set({ key: SETTINGS_KEYS.worktreeRoot, value });
      set({ worktreeRoot: value });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  pickWorktreeRoot: async () => {
    try {
      const picked = await window.api.dialog.pickFolder();
      if (picked !== null) {
        await window.api.settings.set({ key: SETTINGS_KEYS.worktreeRoot, value: picked });
        set({ worktreeRoot: picked });
      }
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  setTerminalFontFamily: async (value: string) => {
    try {
      await window.api.settings.set({ key: SETTINGS_KEYS.terminalFontFamily, value });
      set({ terminalFontFamily: value });
      setTerminalPrefs({ fontFamily: value });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  setTerminalFontSize: async (value: number) => {
    const size = Number.isFinite(value) && value > 0 ? value : DEFAULT_TERMINAL_FONT_SIZE;
    try {
      await window.api.settings.set({ key: SETTINGS_KEYS.terminalFontSize, value: String(size) });
      set({ terminalFontSize: size });
      setTerminalPrefs({ fontSize: size });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  setTerminalShell: async (value: string) => {
    try {
      await window.api.settings.set({ key: SETTINGS_KEYS.terminalShell, value });
      set({ terminalShell: value });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  setTerminalShellArgs: async (value: string) => {
    try {
      await window.api.settings.set({ key: SETTINGS_KEYS.terminalShellArgs, value });
      set({ terminalShellArgs: value });
    } catch (err) {
      set({ error: errorMessage(err) });
    }
  },

  clearError: () => set({ error: null }),
}));
