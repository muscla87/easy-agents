import React, { useEffect, useState } from 'react';
import { Button, ErrorBanner, EmptyState } from '../common/index.js';
import { useRepositoryStore } from '../../store/repository-store.js';
import AddRepositoryDialog from './AddRepositoryDialog.js';

function RepositoryList(): React.ReactElement {
  const repositories = useRepositoryStore((s) => s.repositories);
  const loading = useRepositoryStore((s) => s.loading);
  const error = useRepositoryStore((s) => s.error);
  const fetchRepositories = useRepositoryStore((s) => s.fetchRepositories);
  const clearError = useRepositoryStore((s) => s.clearError);

  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    void fetchRepositories();
  }, [fetchRepositories]);

  return (
    <div className="repo-list">
      <div className="repo-list__header">
        <span className="repo-list__title">Repositories</span>
        <Button
          size="sm"
          variant="primary"
          onClick={() => { setDialogOpen(true); }}
          aria-label="Add repository"
        >
          + Add
        </Button>
      </div>

      {error !== null && (
        <ErrorBanner message={error} onDismiss={clearError} />
      )}

      {loading && (
        <div className="repo-list__loading" aria-live="polite" aria-busy="true">
          Loading...
        </div>
      )}

      {!loading && repositories.length === 0 && (
        <EmptyState
          title="No repositories"
          description="Add a local git repository to get started."
        />
      )}

      {!loading && repositories.length > 0 && (
        <ul role="list" className="repo-list__items">
          {repositories.map((repo) => (
            <li key={repo.id} role="listitem" className="repo-list__item">
              <span className="repo-list__item-name">{repo.name}</span>
              <span
                className="repo-list__item-path"
                title={repo.absolutePath}
              >
                {repo.absolutePath}
              </span>
            </li>
          ))}
        </ul>
      )}

      <AddRepositoryDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); }}
      />
    </div>
  );
}

export default RepositoryList;
