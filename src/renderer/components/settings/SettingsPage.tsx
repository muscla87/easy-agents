import React, { useEffect } from 'react';
import { Button, ErrorBanner } from '../common/index.js';
import { useSettingsStore } from '../../store/settings-store.js';

export function SettingsPage(): React.ReactElement {
  const worktreeRoot = useSettingsStore((s) => s.worktreeRoot);
  const loading = useSettingsStore((s) => s.loading);
  const error = useSettingsStore((s) => s.error);
  const fetchSettings = useSettingsStore((s) => s.fetchSettings);
  const pickWorktreeRoot = useSettingsStore((s) => s.pickWorktreeRoot);
  const setWorktreeRoot = useSettingsStore((s) => s.setWorktreeRoot);
  const clearError = useSettingsStore((s) => s.clearError);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const inputId = 'settings-worktree-root';

  return (
    <div className="settings-page">
      <div className="settings-page__header">
        <span className="settings-page__title">Settings</span>
      </div>

      {error !== null && <ErrorBanner message={error} onDismiss={clearError} />}

      {loading ? (
        <div className="settings-page__loading" aria-live="polite" aria-busy="true">
          Loading...
        </div>
      ) : (
        <section className="settings-page__section" aria-label="Worktree folder">
          <label htmlFor={inputId} className="settings-page__label">
            Worktree folder
          </label>
          <p className="settings-page__hint">
            New workspaces create their git worktrees under this folder
            (as <code>&lt;folder&gt;/&lt;repo&gt;/&lt;branch&gt;</code>). Leave
            empty to use the default location next to each repository.
          </p>
          <div className="settings-page__input-row">
            <input
              id={inputId}
              type="text"
              className="settings-page__input"
              aria-label="Worktree folder path"
              placeholder="Default (next to each repository)"
              value={worktreeRoot}
              onChange={(e) => { void setWorktreeRoot(e.target.value); }}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              variant="secondary"
              size="md"
              type="button"
              onClick={() => { void pickWorktreeRoot(); }}
              aria-label="Browse for worktree folder"
            >
              Browse...
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

export default SettingsPage;
