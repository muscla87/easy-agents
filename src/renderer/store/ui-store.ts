import { create } from 'zustand';
import type { SetupStatus } from '@shared/types';

interface UIState {
  sidebarCollapsed: boolean;
  setupStatus: SetupStatus | null;
  activeTab: 'workspaces' | 'repositories';
}

interface UIActions {
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSetupStatus: (status: SetupStatus) => void;
  setActiveTab: (tab: UIState['activeTab']) => void;
}

export const useUIStore = create<UIState & UIActions>((set) => ({
  sidebarCollapsed: false,
  setupStatus: null,
  activeTab: 'workspaces',

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed: boolean) => set({ sidebarCollapsed: collapsed }),
  setSetupStatus: (status: SetupStatus) => set({ setupStatus: status }),
  setActiveTab: (tab) => set({ activeTab: tab }),
}));
