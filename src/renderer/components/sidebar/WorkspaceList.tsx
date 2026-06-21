import React, { useEffect, useState } from 'react';
import { ErrorBanner, EmptyState, Button } from '../common/index.js';
import { useWorkspaceStore } from '../../store/workspace-store.js';
import { useRepositoryStore } from '../../store/repository-store.js';
import { useSettingsStore } from '../../store/settings-store.js';
import { StatusBadge } from './StatusBadge.js';
import { NewWorkspaceDialog } from '../workspace/NewWorkspaceDialog.js';
import { DeleteWorkspaceDialog } from '../workspace/DeleteWorkspaceDialog.js';
import AddRepositoryDialog from './AddRepositoryDialog.js';
import { DeleteRepositoryDialog } from './DeleteRepositoryDialog.js';
import type { WorkspaceWithPR, WorkspaceStatus, Repository } from '../../../shared/types/entities.js';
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
  const autoWorkspaceTitles = useSettingsStore((s) => s.autoWorkspaceTitles);
  const loading = useWorkspaceStore((s) => s.loading);
  const error = useWorkspaceStore((s) => s.error);
  const fetchWorkspaces = useWorkspaceStore((s) => s.fetchWorkspaces);
  const clearError = useWorkspaceStore((s) => s.clearError);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);
  const setWorkspaceStatus = useWorkspaceStore((s) => s.setWorkspaceStatus);
  const updateWorkspacePR = useWorkspaceStore((s) => s.updateWorkspacePR);

  const repositories = useRepositoryStore((s) => s.repositories);
  const fetchRepositories = useRepositoryStore((s) => s.fetchRepositories);

  // The repo whose "add workspace" button was clicked (drives the dialog).
  const [newWsRepoId, setNewWsRepoId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceWithPR | null>(null);
  const [addRepoOpen, setAddRepoOpen] = useState(false);
  const [deleteRepoTarget, setDeleteRepoTarget] = useState<Repository | null>(null);
  const [ghUnavailable, setGhUnavailable] = useState(false);
  // Repos are expanded by default; this tracks the ones the user collapsed.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  useEffect(() => {
    void fetchWorkspaces();
    void fetchRepositories();
  }, [fetchWorkspaces, fetchRepositories]);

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

  function toggleRepo(repoId: string): void {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(repoId)) next.delete(repoId);
      else next.add(repoId);
      return next;
    });
  }

  function workspacesForRepo(repoId: string): WorkspaceWithPR[] {
    return workspaces.filter((w) => w.repositoryId === repoId);
  }

  function renderWorkspace(ws: WorkspaceWithPR): React.ReactElement {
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
        aria-current={activeWorkspaceId === ws.id ? 'true' : undefined}
        aria-label={`${ws.branchName} — ${ws.repositoryName}`}
      >
        <div className="workspace-list__item-row">
          <span className="workspace-list__item-branch">{ws.branchName}</span>
          <span className="workspace-list__status">
            <StatusBadge status={ws.status} />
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
          </span>
          <button
            type="button"
            className="workspace-list__delete-btn"
            aria-label={`Delete workspace ${ws.branchName}`}
            title="Delete workspace"
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(ws); }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M2.5 3.5h9M5.5 3.5V2.5h3v1M3.5 3.5l.5 8h6l.5-8M6 5.5v4M8 5.5v4"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {autoWorkspaceTitles && ws.title !== null && (
          <div className="workspace-list__item-title" title={ws.title}>{ws.title}</div>
        )}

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
              <span className="workspace-list__item-pr-stale" title="PR data may be out of date" aria-label="PR data may be stale" style={{ color: 'var(--color-warning)' }}>
                {' '}⚠ stale
              </span>
            )}
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="workspace-list workspace-tree">
      <div className="workspace-list__header">
        <span className="workspace-list__title">Workspaces</span>
        <Button
          size="sm"
          variant="primary"
          onClick={() => { setAddRepoOpen(true); }}
          aria-label="Add repository"
        >
          + Add repository
        </Button>
      </div>

      {error !== null && <ErrorBanner message={error} onDismiss={clearError} />}

      {ghUnavailable && (
        <div className="workspace-list__gh-hint" role="note">
          Set up gh CLI to see pull request status.
        </div>
      )}

      {loading && (
        <div className="workspace-list__loading" aria-live="polite" aria-busy="true">
          Loading...
        </div>
      )}

      {!loading && repositories.length === 0 && (
        <EmptyState
          title="No repositories yet"
          description="Use “+ Add repository” above to start creating workspaces."
        />
      )}

      {!loading && repositories.length > 0 && (
        <div className="workspace-tree__repos" role="tree" aria-label="Repositories and workspaces">
          {repositories.map((repo) => {
            const repoWorkspaces = workspacesForRepo(repo.id);
            const isExpanded = !collapsed.has(repo.id);
            return (
              <div key={repo.id} className="workspace-tree__repo" role="treeitem" aria-expanded={isExpanded}>
                <div className="workspace-tree__repo-row">
                  <button
                    type="button"
                    className="workspace-tree__repo-toggle"
                    onClick={() => { toggleRepo(repo.id); }}
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${repo.name}`}
                  >
                    <svg
                      className={`workspace-tree__chevron${isExpanded ? ' workspace-tree__chevron--open' : ''}`}
                      width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
                    >
                      <path d="M4.5 3l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="workspace-tree__repo-name" title={repo.absolutePath}>{repo.name}</span>
                    <span className="workspace-tree__repo-count" aria-hidden="true">{repoWorkspaces.length}</span>
                  </button>
                  <button
                    type="button"
                    className="workspace-tree__add-btn"
                    aria-label={`New workspace in ${repo.name}`}
                    title={`New workspace in ${repo.name}`}
                    onClick={() => { setNewWsRepoId(repo.id); }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="workspace-tree__repo-delete-btn"
                    aria-label={`Remove repository ${repo.name}`}
                    title={`Remove repository ${repo.name}`}
                    onClick={() => { setDeleteRepoTarget(repo); }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <path
                        d="M2.5 3.5h9M5.5 3.5V2.5h3v1M3.5 3.5l.5 8h6l.5-8M6 5.5v4M8 5.5v4"
                        stroke="currentColor"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>

                {isExpanded && (
                  repoWorkspaces.length > 0 ? (
                    <ul role="group" className="workspace-list__items workspace-tree__workspaces">
                      {repoWorkspaces.map((ws) => renderWorkspace(ws))}
                    </ul>
                  ) : (
                    <div className="workspace-tree__empty">No workspaces yet</div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      <NewWorkspaceDialog
        open={newWsRepoId !== null}
        repositoryId={newWsRepoId ?? ''}
        onClose={() => { setNewWsRepoId(null); }}
        onCreated={() => { void fetchWorkspaces(); }}
      />

      <DeleteWorkspaceDialog
        open={deleteTarget !== null}
        workspace={deleteTarget}
        onClose={() => { setDeleteTarget(null); }}
        onDeleted={() => { void fetchWorkspaces(); }}
      />

      <AddRepositoryDialog
        open={addRepoOpen}
        onClose={() => { setAddRepoOpen(false); }}
      />

      <DeleteRepositoryDialog
        open={deleteRepoTarget !== null}
        repository={deleteRepoTarget}
        workspaceCount={deleteRepoTarget !== null ? workspacesForRepo(deleteRepoTarget.id).length : 0}
        onClose={() => { setDeleteRepoTarget(null); }}
        onDeleted={() => { void fetchRepositories(); void fetchWorkspaces(); }}
      />
    </div>
  );
}
