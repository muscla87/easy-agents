import React, { useEffect, useState } from 'react';
import { Dialog, Button } from '../common/index.js';
import { useRepositoryStore } from '../../store/repository-store.js';

interface AddRepositoryDialogProps {
  open: boolean;
  onClose: () => void;
}

function AddRepositoryDialog({ open, onClose }: AddRepositoryDialogProps): React.ReactElement {
  const registerRepository = useRepositoryStore((s) => s.registerRepository);

  const [pathValue, setPathValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleBrowse(): Promise<void> {
    const picked = await window.api.dialog.pickFolder();
    if (picked !== null) setPathValue(picked);
  }

  // Reset form whenever dialog opens
  useEffect(() => {
    if (open) {
      setPathValue('');
      setSubmitting(false);
      setErrorMessage(null);
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await registerRepository(pathValue.trim());
      setPathValue('');
      onClose();
    } catch (err) {
      const ipcErr = err as { message?: string; code?: string };
      setErrorMessage(ipcErr.message ?? 'Failed to register repository');
    } finally {
      setSubmitting(false);
    }
  }

  const inputId = 'add-repo-path-input';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add Repository"
      size="md"
      footer={
        <div className="add-repo-dialog__actions">
          <Button
            variant="secondary"
            size="md"
            onClick={onClose}
            type="button"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form="add-repo-dialog-form"
            loading={submitting}
            aria-busy={submitting}
            disabled={submitting}
          >
            Register Repository
          </Button>
        </div>
      }
    >
      <form
        id="add-repo-dialog-form"
        className="add-repo-dialog__form"
        onSubmit={(e) => { void handleSubmit(e); }}
        noValidate
      >
        {errorMessage !== null && (
          <div
            className="add-repo-dialog__error"
            role="alert"
            aria-live="assertive"
          >
            {errorMessage}
          </div>
        )}

        <div className="add-repo-dialog__field">
          <label htmlFor={inputId} className="add-repo-dialog__label">
            Repository path
          </label>
          <div className="add-repo-dialog__input-row">
            <input
              id={inputId}
              type="text"
              className="add-repo-dialog__input"
              aria-label="Repository path"
              placeholder="/path/to/your/repo"
              value={pathValue}
              onChange={(e) => { setPathValue(e.target.value); }}
              disabled={submitting}
              required
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              variant="secondary"
              size="md"
              type="button"
              disabled={submitting}
              onClick={() => { void handleBrowse(); }}
              title="Browse for repository folder"
              aria-label="Browse for repository folder"
            >
              Browse...
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export default AddRepositoryDialog;
