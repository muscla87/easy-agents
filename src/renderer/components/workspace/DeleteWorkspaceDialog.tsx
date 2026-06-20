import React, { useEffect, useState } from 'react';
import { Dialog, Button } from '../common/index.js';
import { useWorkspaceStore } from '../../store/workspace-store.js';
import type { WorkspaceWithPR } from '../../../shared/types/entities.js';

/**
 * DeleteWorkspaceDialog (US5 / T075). On open it checks the worktree's pending
 * change count; if there are uncommitted changes it shows the file count as a
 * safeguard and requires explicit confirmation before deleting (force).
 */

interface DeleteWorkspaceDialogProps {
  open: boolean;
  workspace: WorkspaceWithPR | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteWorkspaceDialog({
  open,
  workspace,
  onClose,
  onDeleted,
}: DeleteWorkspaceDialogProps): React.ReactElement | null {
  const deleteWorkspace = useWorkspaceStore((s) => s.deleteWorkspace);

  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || workspace === null) return;
    setPendingCount(null);
    setError(null);
    let cancelled = false;
    window.api.workspace
      .getPendingChangesCount({ id: workspace.id })
      .then((res) => {
        if (!cancelled) setPendingCount(res.count);
      })
      .catch(() => {
        // If the worktree is inaccessible, treat as unknown (0) and still allow delete.
        if (!cancelled) setPendingCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [open, workspace]);

  if (workspace === null) return null;

  async function handleDelete(): Promise<void> {
    if (workspace === null) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteWorkspace(workspace.id, true);
      onDeleted();
      onClose();
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? 'Failed to delete workspace.');
    } finally {
      setDeleting(false);
    }
  }

  const hasChanges = pendingCount !== null && pendingCount > 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Delete Workspace"
      size="sm"
      footer={
        <div className="delete-workspace-dialog__actions">
          <Button variant="secondary" size="md" type="button" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            type="button"
            onClick={() => { void handleDelete(); }}
            loading={deleting}
            aria-busy={deleting}
            disabled={deleting}
          >
            Delete Workspace
          </Button>
        </div>
      }
    >
      <div className="delete-workspace-dialog__body">
        {error !== null && (
          <div role="alert" aria-live="assertive" className="delete-workspace-dialog__error">
            {error}
          </div>
        )}
        <p>
          Delete workspace <strong>{workspace.branchName}</strong> and remove its git worktree?
        </p>
        {pendingCount === null && <p aria-live="polite">Checking for uncommitted changes…</p>}
        {hasChanges && (
          <p role="alert" className="delete-workspace-dialog__warning" style={{ color: '#f85149' }}>
            This workspace has <strong>{pendingCount}</strong>{' '}
            {pendingCount === 1 ? 'file' : 'files'} with uncommitted changes. Deleting it will
            permanently discard those changes.
          </p>
        )}
      </div>
    </Dialog>
  );
}
