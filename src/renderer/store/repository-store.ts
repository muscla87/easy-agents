import { create } from 'zustand';
import type { Repository } from '@shared/types';
import { errorMessage } from '../lib/ipc-error.js';

interface RepositoryState {
  repositories: Repository[];
  loading: boolean;
  error: string | null;
}

interface RepositoryActions {
  fetchRepositories: () => Promise<void>;
  registerRepository: (path: string) => Promise<Repository>;
  renameRepository: (id: string, name: string) => Promise<void>;
  removeRepository: (id: string) => Promise<void>;
  clearError: () => void;
}

export const useRepositoryStore = create<RepositoryState & RepositoryActions>((set) => ({
  repositories: [],
  loading: false,
  error: null,

  fetchRepositories: async () => {
    set({ loading: true, error: null });
    try {
      const repositories = await window.api.repo.list();
      set({ repositories, loading: false });
    } catch (err) {
      set({ error: errorMessage(err), loading: false });
    }
  },

  registerRepository: async (path: string) => {
    const repo = await window.api.repo.register({ path });
    set((state) => ({ repositories: [repo, ...state.repositories] }));
    return repo;
  },

  renameRepository: async (id: string, name: string) => {
    const updated = await window.api.repo.rename({ id, name });
    set((state) => ({
      repositories: state.repositories.map((r) => (r.id === id ? updated : r)),
    }));
  },

  removeRepository: async (id: string) => {
    await window.api.repo.remove({ id });
    set((state) => ({
      repositories: state.repositories.filter((r) => r.id !== id),
    }));
  },

  clearError: () => set({ error: null }),
}));
