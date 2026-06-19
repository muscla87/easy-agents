import React, { useId } from 'react';
import { useUIStore } from '../store/ui-store.js';
import { useWorkspaceStore } from '../store/workspace-store.js';
import RepositoryList from '../components/sidebar/RepositoryList.js';
import { WorkspaceList } from '../components/sidebar/WorkspaceList.js';
import { WorkspaceView } from '../components/workspace/WorkspaceView.js';
import { SetupBanner } from '../components/common/SetupBanner.js';
import { EmptyState } from '../components/common/EmptyState.js';

function MainLayout(): React.ReactElement {
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const activeTab = useUIStore((s) => s.activeTab);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setupStatus = useUIStore((s) => s.setupStatus);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  const baseId = useId();
  const sidebarNavId = `${baseId}-sidebar-nav`;
  const workspacesTabId = `${baseId}-tab-workspaces`;
  const repositoriesTabId = `${baseId}-tab-repositories`;
  const workspacesPanelId = `${baseId}-panel-workspaces`;
  const repositoriesPanelId = `${baseId}-panel-repositories`;

  return (
    <div className="main-layout">
      {/* Sidebar */}
      <nav
        className={`main-layout__sidebar${sidebarCollapsed ? ' main-layout__sidebar--collapsed' : ''}`}
        role="navigation"
        aria-label="Sidebar"
      >
        {/* Sidebar header */}
        <div className="main-layout__sidebar-header">
          <button
            type="button"
            className="main-layout__toggle-btn"
            onClick={toggleSidebar}
            aria-expanded={!sidebarCollapsed}
            aria-controls={sidebarNavId}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              /* Right-facing chevron when collapsed */
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
                <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              /* Hamburger when expanded */
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
                <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
          </button>
          {!sidebarCollapsed && (
            <span className="main-layout__app-title">Easy Agents</span>
          )}
        </div>

        {/* Tab bar + tab content */}
        <div id={sidebarNavId} className="main-layout__sidebar-body">
          <div
            role="tablist"
            aria-label="Navigation tabs"
            className="main-layout__tablist"
          >
            <button
              type="button"
              role="tab"
              id={workspacesTabId}
              aria-selected={activeTab === 'workspaces'}
              aria-controls={workspacesPanelId}
              className={`main-layout__tab${activeTab === 'workspaces' ? ' main-layout__tab--active' : ''}`}
              onClick={() => { setActiveTab('workspaces'); }}
              title="Workspaces"
            >
              {sidebarCollapsed ? (
                /* Folder icon for collapsed state */
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
                  <path d="M1.5 3.5A1 1 0 0 1 2.5 2.5H6l1 1.5h6.5a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7.5z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
              ) : (
                'Workspaces'
              )}
            </button>

            <button
              type="button"
              role="tab"
              id={repositoriesTabId}
              aria-selected={activeTab === 'repositories'}
              aria-controls={repositoriesPanelId}
              className={`main-layout__tab${activeTab === 'repositories' ? ' main-layout__tab--active' : ''}`}
              onClick={() => { setActiveTab('repositories'); }}
              title="Repositories"
            >
              {sidebarCollapsed ? (
                /* Repo/branch icon for collapsed state */
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
                  <circle cx="4" cy="3.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
                  <circle cx="4" cy="12.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
                  <circle cx="12" cy="5.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M4 5v5.5M4 5c0 2.5 8 2.5 8 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              ) : (
                'Repositories'
              )}
            </button>
          </div>

          {/* Tab panels */}
          <div
            id={workspacesPanelId}
            role="tabpanel"
            aria-labelledby={workspacesTabId}
            className="main-layout__tabpanel"
            hidden={activeTab !== 'workspaces'}
            aria-label="Workspaces list"
          >
            <WorkspaceList />
          </div>

          <div
            id={repositoriesPanelId}
            role="tabpanel"
            aria-labelledby={repositoriesTabId}
            className="main-layout__tabpanel"
            hidden={activeTab !== 'repositories'}
            aria-label="Repositories list"
          >
            <RepositoryList />
          </div>
        </div>
      </nav>

      {/* Main content area */}
      <main
        className="main-layout__content"
        aria-label="Workspace content"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        {setupStatus !== null && !setupStatus.claudeCode.installed && (
          <SetupBanner setupStatus={setupStatus} />
        )}
        {activeWorkspace !== null ? (
          <WorkspaceView workspace={activeWorkspace} />
        ) : (
          <EmptyState title="Select a workspace to get started" />
        )}
      </main>
    </div>
  );
}

export default MainLayout;
