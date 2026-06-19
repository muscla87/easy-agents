import { vi } from 'vitest';

// Mock electron in test environment
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn((name: string) => `/tmp/easy-agents-test/${name}`),
    isReady: vi.fn(() => true),
  },
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn(),
    removeHandler: vi.fn(),
  },
  BrowserWindow: vi.fn(),
  dialog: {
    showOpenDialog: vi.fn(),
  },
  shell: {
    openExternal: vi.fn(),
  },
}));
