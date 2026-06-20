import React, { useEffect, useState } from 'react';
import { Button, ErrorBanner, EmptyState } from '../common/index.js';
import { useWorkspaceStore } from '../../store/workspace-store.js';
import { useRepositoryStore } from '../../store/repository-store.js';
import { StatusBadge } from './StatusBadge.js';
import { NewWorkspaceDialog } from '../workspace/NewWorkspaceDialog.js';
import { DeleteWorkspaceDialog } from '../workspace/DeleteWorkspaceDialog.js';
import type { WorkspaceWithPR, WorkspaceStatus } from '../../../shared/types/entities.js';
import { errorCode } from '../../lib/ipc-error.js';

const STATUS_OPTIONS: { value: WorkspaceStatus; label: string }[] = [
  { value: 'Started', label: 'Started' },
  { value: 'InProgress', label: 'In Progress' },
  { value: 'WaitingForReview', label: 'Waiting for Review' },
  { value: 'Merged', label: 'Merged' },
];

const PR_STALE_MS = 10 * 60 * 1000;

export function WorkspaceList(): React.ReactElement {
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const loading = useWorkspaceStore((s) => s.loading);
  const error = useWorkspaceStore((s) => s.error);
  const fetchWorkspaces = useWorkspaceStore((s) => s.fetchWorkspaces);
  const clearError = useWorkspaceStore((s) => s.clearError);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);
  const setWorkspaceStatus = useWorkspaceStore((s) => s.setWorkspaceStatus);
  const updateWorkspacePR = useWorkspaceStore((s) => s.updateWorkspacePR);

  const repositories = useRepositoryStore((s) => s.repositories);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceWithPR | null>(null);
  const [ghUnavailable, setGhUnavailable] = useState(false);

  const activeRepositoryId = repositories[0]?.id ?? '';

  useEffect(() => {
    void fetchWorkspaces();
  }, [fetchWorkspaces]);

  // Fetch PR data for each workspace, and listen for background poll updates.
  useEffect(() => {
    let cancelled = false;
    for (const ws of workspaces) {
      window.api.pr
        .fetch({ workspaceId: ws.id })
        .then((pr) => {
          if (!cancelled) updateWorkspacePR(ws.id, pr);
        })
        .catch((err: unknown) => {
          if (!cancelled && errorCode(err) === 'GH_NOT_AVAILABLE') setGhUnavailable(true);
        });
    }
    const unsub = window.api.pr.onUpdated((payload) => {
      updateWorkspacePR(payload.workspaceId, payload.pullRequest);
    });
    return () => {
      cancelled = true;
      unsub();
    };
    // Re-run when the set of workspace ids changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaces.map((w) => w.id).join(','), updateWorkspacePR]);

  function handleCreated(workspace: WorkspaceWithPR): void {
    void fetchWorkspaces();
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

      {error !== null && <ErrorBanner message={error} onDismiss={clearError} />}

      {ghUnavailable && (
        <div className="workspace-list__gh-hint" role="note" style={{ padding: '4px 8px', fontSize: 12, color: 'var(--text-secondary, #8b949e)' }}>
          Set up gh CLI to see pull request status.
        </div>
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
          {workspaces.map((ws) => {
            const stale =
              ws.pullRequest !== null &&
              Date.now() - new Date(ws.pullRequest.lastFetchedAt).getTime() > PR_STALE_MS;
            return (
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
                <div className="workspace-list__item-row" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="workspace-list__item-branch" style={{ fontWeight: 600 }}>{ws.branchName}</span>
                  <StatusBadge status={ws.status} />
                </div>
                <span className="workspace-list__item-repo" style={{ fontSize: 12, color: 'var(--text-secondary, #8b949e)' }}>{ws.repositoryName}</span>

                {ws.pullRequest !== null && (
                  <div className="workspace-list__item-pr" style={{ fontSize: 12 }}>
                    <a
                      href={ws.pullRequest.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => { e.stopPropagation(); }}
                      title={ws.pullRequest.url}
                    >
                      #{ws.pullRequest.prNumber} {ws.pullRequest.title}
                    </a>{' '}
                    <span className="workspace-list__item-pr-state">({ws.pullRequest.state})</span>
                    {stale && (
                      <span className="workspace-list__item-pr-stale" title="PR data may be out of date" aria-label="PR data may be stale" style={{ color: '#d29922' }}>
                        {' '}⚠ stale
                      </span>
                    )}
                  </div>
                )}

                <div className="workspace-list__item-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <label className="workspace-list__status-label" style={{ fontSize: 12 }}>
                    <select
                      className="workspace-list__status-select"
                      value={ws.status}
                      aria-label={`Change status for ${ws.branchName}`}
                      onClick={(e) => { e.stopPropagation(); }}
                      onChange={(e) => {
                        e.stopPropagation();
                        void setWorkspaceStatus(ws.id, e.target.value as WorkspaceStatus);
                      }}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="workspace-list__delete-btn"
                    aria-label={`Delete workspace ${ws.branchName}`}
                    onClick={(e) => { e.stopPropagation(); setDeleteTarget(ws); }}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <NewWorkspaceDialog
        open={dialogOpen}
        repositoryId={activeRepositoryId}
        onClose={() => { setDialogOpen(false); }}
        onCreated={handleCreated}
      />

      <DeleteWorkspaceDialog
        open={deleteTarget !== null}
        workspace={deleteTarget}
        onClose={() => { setDeleteTarget(null); }}
        onDeleted={() => { void fetchWorkspaces(); }}
      />
    </div>
  );
}
