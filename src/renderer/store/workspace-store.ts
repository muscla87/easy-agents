import { create } from 'zustand';
import type { WorkspaceWithPR, WorkspaceStatus } from '@shared/types';
import { killWorkspaceSessions } from '../terminal/session-registry.js';
import { errorMessage } from '../lib/ipc-error.js';

interface WorkspaceState {
  workspaces: WorkspaceWithPR[];
  activeWorkspaceId: string | null;
  loading: boolean;
  error: string | null;
}

interface WorkspaceActions {
  fetchWorkspaces: () => Promise<void>;
  createWorkspace: (repositoryId: string, branchName: string) => Promise<WorkspaceWithPR>;
  setActiveWorkspace: (id: string | null) => void;
  setWorkspaceStatus: (id: string, status: WorkspaceStatus) => Promise<void>;
  deleteWorkspace: (id: string, force: boolean) => Promise<void>;
  updateWorkspacePR: (workspaceId: string, pullRequest: WorkspaceWithPR['pullRequest']) => void;
  updateWorkspaceTitle: (workspaceId: string, title: string) => void;
  clearError: () => void;
}

let titleUpdatedUnsub: (() => void) | null = null;

export const useWorkspaceStore = create<WorkspaceState & WorkspaceActions>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  loading: false,
  error: null,

  fetchWorkspaces: async () => {
    set({ loading: true, error: null });
    try {
      const workspaces = await window.api.workspace.list();
      set({ workspaces, loading: false });

      // Subscribe to live title updates (idempotent: unsub previous listener first)
      if (titleUpdatedUnsub) titleUpdatedUnsub();
      titleUpdatedUnsub = window.api.workspace.onTitleUpdated((payload) => {
        get().updateWorkspaceTitle(payload.workspaceId, payload.title);
      });
    } catch (err) {
      set({ error: errorMessage(err), loading: false });
    }
  },

  createWorkspace: async (repositoryId: string, branchName: string) => {
    const workspace = await window.api.workspace.create({ repositoryId, branchName });
    const workspaceWithPR: WorkspaceWithPR = {
      ...workspace,
      pullRequest: null,
      repositoryName: '',
    };
    set((state) => ({ workspaces: [workspaceWithPR, ...state.workspaces] }));
    return workspaceWithPR;
  },

  setActiveWorkspace: (id: string | null) => set({ activeWorkspaceId: id }),

  setWorkspaceStatus: async (id: string, status: WorkspaceStatus) => {
    const updated = await window.api.workspace.setStatus({ id, status });
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === id ? { ...w, ...updated } : w,
      ),
    }));
  },

  deleteWorkspace: async (id: string, force: boolean) => {
    // Kill any live terminals first so a running shell does not hold the
    // worktree directory open and block its removal.
    await killWorkspaceSessions(id);
    await window.api.workspace.delete({ id, force });
    set((state) => ({
      workspaces: state.workspaces.filter((w) => w.id !== id),
      activeWorkspaceId: state.activeWorkspaceId === id ? null : state.activeWorkspaceId,
    }));
  },

  updateWorkspacePR: (workspaceId: string, pullRequest: WorkspaceWithPR['pullRequest']) => {
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === workspaceId ? { ...w, pullRequest } : w,
      ),
    }));
  },

  updateWorkspaceTitle: (workspaceId: string, title: string) => {
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === workspaceId ? { ...w, title } : w,
      ),
    }));
  },

  clearError: () => set({ error: null }),
}));
