import React, { useEffect, useId, useState } from 'react';
import { Dialog, Button } from '../common/index.js';
import type { WorkspaceWithPR } from '../../../shared/types/entities.js';

interface NewWorkspaceDialogProps {
  open: boolean;
  repositoryId: string;
  onClose: () => void;
  onCreated: (workspace: WorkspaceWithPR) => void;
}

function resolveErrorMessage(err: unknown): string {
  const ipcErr = err as { code?: string; message?: string };
  if (ipcErr.code === 'BRANCH_ALREADY_EXISTS') {
    return 'A branch with this name already exists. Please choose a different name.';
  }
  if (ipcErr.code === 'REPO_NOT_FOUND') {
    return 'Repository not found.';
  }
  return ipcErr.message ?? 'Failed to create workspace.';
}

export function NewWorkspaceDialog({
  open,
  repositoryId,
  onClose,
  onCreated,
}: NewWorkspaceDialogProps): React.ReactElement {
  const titleId = useId();

  const [branchName, setBranchName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      setBranchName('');
      setSubmitting(false);
      setErrorMessage(null);
    }
  }, [open]);

  // Pre-fill branch name when dialog opens with a valid repositoryId
  useEffect(() => {
    if (!open || repositoryId === '') return;

    let cancelled = false;
    void window.api.branchName.generate({ repositoryId }).then((result) => {
      if (!cancelled) {
        setBranchName(result.name);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, repositoryId]);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const workspace = await window.api.workspace.create({
        repositoryId,
        branchName: branchName.trim(),
      });
      const workspaceWithPR: WorkspaceWithPR = {
        ...workspace,
        pullRequest: null,
        repositoryName: '',
      };
      onCreated(workspaceWithPR);
      onClose();
    } catch (err) {
      setErrorMessage(resolveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const inputId = `${titleId}-branch-input`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New Workspace"
      size="md"
      footer={
        <div className="new-workspace-dialog__actions">
          <Button
            variant="secondary"
            size="md"
            type="button"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form="new-workspace-dialog-form"
            loading={submitting}
            aria-busy={submitting}
            disabled={submitting}
          >
            Create Workspace
          </Button>
        </div>
      }
    >
      <form
        id="new-workspace-dialog-form"
        className="new-workspace-dialog__form"
        onSubmit={(e) => { void handleSubmit(e); }}
        noValidate
      >
        {errorMessage !== null && (
          <div
            className="new-workspace-dialog__error"
            role="alert"
            aria-live="assertive"
          >
            {errorMessage}
          </div>
        )}

        <div className="new-workspace-dialog__field">
          <label htmlFor={inputId} className="new-workspace-dialog__label">
            Branch name
          </label>
          <input
            id={inputId}
            type="text"
            className="new-workspace-dialog__input"
            value={branchName}
            onChange={(e) => { setBranchName(e.target.value); }}
            disabled={submitting}
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="feature/my-branch"
          />
        </div>
      </form>
    </Dialog>
  );
}
