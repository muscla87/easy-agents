import React, { useEffect, useState } from 'react';
import { Button, ErrorBanner, EmptyState } from '../common/index.js';
import { useWorkspaceStore } from '../../store/workspace-store.js';
import { useRepositoryStore } from '../../store/repository-store.js';
import { StatusBadge } from './StatusBadge.js';
import { NewWorkspaceDialog } from '../workspace/NewWorkspaceDialog.js';
import type { WorkspaceWithPR } from '../../../shared/types/entities.js';

export function WorkspaceList(): React.ReactElement {
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const loading = useWorkspaceStore((s) => s.loading);
  const error = useWorkspaceStore((s) => s.error);
  const fetchWorkspaces = useWorkspaceStore((s) => s.fetchWorkspaces);
  const clearError = useWorkspaceStore((s) => s.clearError);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);

  const repositories = useRepositoryStore((s) => s.repositories);

  const [dialogOpen, setDialogOpen] = useState(false);

  // Use the first available repository as the default context for new workspaces.
  // A full repository-selection flow is handled in the Repositories tab.
  const activeRepositoryId = repositories[0]?.id ?? '';

  useEffect(() => {
    void fetchWorkspaces();
  }, [fetchWorkspaces]);

  function handleCreated(workspace: WorkspaceWithPR): void {
    // The store's createWorkspace already handles optimistic insertion when called
    // via the dialog directly; here we refresh to get the authoritative list.
    void fetchWorkspaces();
    // Suppress unused-variable lint — workspace is provided to onCreated callers
    void workspace;
  }

  return (
    <div className="workspace-list">
      <div className="workspace-list__header">
        <span className="workspace-list__title">Workspaces</span>
        <Button
          size="sm"
          variant="primary"
          onClick={() => { setDialogOpen(true); }}
          aria-label="New workspace"
          disabled={activeRepositoryId === ''}
        >
          + New Workspace
        </Button>
      </div>

      {error !== null && (
        <ErrorBanner message={error} onDismiss={clearError} />
      )}

      {loading && (
        <div className="workspace-list__loading" aria-live="polite" aria-busy="true">
          Loading...
        </div>
      )}

      {!loading && workspaces.length === 0 && (
        <EmptyState
          title="No workspaces yet"
          description="Select a repository and click 'New Workspace' to get started."
        />
      )}

      {!loading && workspaces.length > 0 && (
        <ul role="list" className="workspace-list__items">
          {workspaces.map((ws) => (
            <li
              key={ws.id}
              role="listitem"
              className={`workspace-list__item${activeWorkspaceId === ws.id ? ' workspace-list__item--active' : ''}`}
              onClick={() => { setActiveWorkspace(ws.id); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveWorkspace(ws.id); } }}
              tabIndex={0}
              aria-selected={activeWorkspaceId === ws.id}
              aria-label={`${ws.branchName} — ${ws.repositoryName}`}
            >
              <span className="workspace-list__item-branch">{ws.branchName}</span>
              <span className="workspace-list__item-repo">{ws.repositoryName}</span>
              <StatusBadge status={ws.status} />
            </li>
          ))}
        </ul>
      )}

      <NewWorkspaceDialog
        open={dialogOpen}
        repositoryId={activeRepositoryId}
        onClose={() => { setDialogOpen(false); }}
        onCreated={handleCreated}
      />
    </div>
  );
}
