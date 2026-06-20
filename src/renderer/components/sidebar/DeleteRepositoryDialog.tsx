import React, { useState } from 'react';
import { Dialog, Button } from '../common/index.js';
import { useRepositoryStore } from '../../store/repository-store.js';
import type { Repository } from '../../../shared/types/entities.js';

interface DeleteRepositoryDialogProps {
  open: boolean;
  repository: Repository | null;
  /** Number of workspaces still owned by this repository. */
  workspaceCount: number;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteRepositoryDialog({
  open,
  repository,
  workspaceCount,
  onClose,
  onDeleted,
}: DeleteRepositoryDialogProps): React.ReactElement | null {
  const removeRepository = useRepositoryStore((s) => s.removeRepository);

  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (repository === null) return null;

  const blocked = workspaceCount > 0;

  async function handleDelete(): Promise<void> {
    if (repository === null) return;
    setDeleting(true);
    setError(null);
    try {
      await removeRepository(repository.id);
      onDeleted();
      onClose();
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? 'Failed to remove repository.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Remove Repository"
      size="sm"
      footer={
        <div className="delete-repo-dialog__actions">
          <Button variant="secondary" size="md" type="button" onClick={onClose} disabled={deleting}>
            {blocked ? 'Close' : 'Cancel'}
          </Button>
          {!blocked && (
            <Button
              variant="danger"
              size="md"
              type="button"
              onClick={() => { void handleDelete(); }}
              loading={deleting}
              aria-busy={deleting}
              disabled={deleting}
            >
              Remove Repository
            </Button>
          )}
        </div>
      }
    >
      <div className="delete-repo-dialog__body">
        {error !== null && (
          <div role="alert" aria-live="assertive" className="delete-repo-dialog__error">
            {error}
          </div>
        )}
        {blocked ? (
          <p role="alert" className="delete-repo-dialog__warning" style={{ color: 'var(--color-warning)' }}>
            <strong>{repository.name}</strong> still has{' '}
            <strong>{workspaceCount}</strong>{' '}
            {workspaceCount === 1 ? 'workspace' : 'workspaces'}. Delete its
            workspaces first before removing the repository.
          </p>
        ) : (
          <p>
            Remove repository <strong>{repository.name}</strong>? This only
            unregisters it from Easy Agents — the folder on disk is left
            untouched.
          </p>
        )}
      </div>
    </Dialog>
  );
}

export default DeleteRepositoryDialog;
