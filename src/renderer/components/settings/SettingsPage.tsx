import React, { useEffect } from 'react';
import { Button, ErrorBanner } from '../common/index.js';
import { useSettingsStore } from '../../store/settings-store.js';

export function SettingsPage(): React.ReactElement {
  const worktreeRoot = useSettingsStore((s) => s.worktreeRoot);
  const terminalFontFamily = useSettingsStore((s) => s.terminalFontFamily);
  const terminalFontSize = useSettingsStore((s) => s.terminalFontSize);
  const terminalShell = useSettingsStore((s) => s.terminalShell);
  const terminalShellArgs = useSettingsStore((s) => s.terminalShellArgs);
  const autoWorkspaceTitles = useSettingsStore((s) => s.autoWorkspaceTitles);
  const loading = useSettingsStore((s) => s.loading);
  const error = useSettingsStore((s) => s.error);
  const fetchSettings = useSettingsStore((s) => s.fetchSettings);
  const pickWorktreeRoot = useSettingsStore((s) => s.pickWorktreeRoot);
  const setWorktreeRoot = useSettingsStore((s) => s.setWorktreeRoot);
  const setTerminalFontFamily = useSettingsStore((s) => s.setTerminalFontFamily);
  const setTerminalFontSize = useSettingsStore((s) => s.setTerminalFontSize);
  const setTerminalShell = useSettingsStore((s) => s.setTerminalShell);
  const setTerminalShellArgs = useSettingsStore((s) => s.setTerminalShellArgs);
  const setAutoWorkspaceTitles = useSettingsStore((s) => s.setAutoWorkspaceTitles);
  const clearError = useSettingsStore((s) => s.clearError);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const inputId = 'settings-worktree-root';
  const fontFamilyId = 'settings-terminal-font-family';
  const fontSizeId = 'settings-terminal-font-size';
  const shellId = 'settings-terminal-shell';
  const shellArgsId = 'settings-terminal-shell-args';
  const isWindows = navigator.userAgent.includes('Windows');
  const shellPlaceholder = isWindows
    ? 'Default (powershell.exe) — e.g. pwsh.exe, cmd.exe, bash.exe'
    : 'Default ($SHELL) — e.g. /bin/zsh, /bin/bash';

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

      {!loading && (
        <section className="settings-page__section" aria-label="Terminal">
          <span className="settings-page__section-title">Terminal</span>

          <label htmlFor={fontFamilyId} className="settings-page__label">
            Font family
          </label>
          <p className="settings-page__hint">
            CSS font-family for the terminal. Leave empty to use the default
            (Nerd Fonts → Cascadia&nbsp;Mono / Consolas → monospace).
          </p>
          <input
            id={fontFamilyId}
            type="text"
            className="settings-page__input"
            aria-label="Terminal font family"
            placeholder="Default"
            value={terminalFontFamily}
            onChange={(e) => { void setTerminalFontFamily(e.target.value); }}
            autoComplete="off"
            spellCheck={false}
          />

          <label htmlFor={fontSizeId} className="settings-page__label">
            Font size
          </label>
          <input
            id={fontSizeId}
            type="number"
            min={6}
            max={40}
            className="settings-page__input settings-page__input--narrow"
            aria-label="Terminal font size"
            value={terminalFontSize}
            onChange={(e) => { void setTerminalFontSize(Number.parseInt(e.target.value, 10)); }}
          />

          <label htmlFor={shellId} className="settings-page__label">
            Shell
          </label>
          <p className="settings-page__hint">
            Executable used for the plain terminal (the “Open Terminal” shell).
            Leave empty for the platform default.
          </p>
          <input
            id={shellId}
            type="text"
            className="settings-page__input"
            aria-label="Terminal shell executable"
            placeholder={shellPlaceholder}
            value={terminalShell}
            onChange={(e) => { void setTerminalShell(e.target.value); }}
            autoComplete="off"
            spellCheck={false}
          />

          <label htmlFor={shellArgsId} className="settings-page__label">
            Shell arguments
          </label>
          <p className="settings-page__hint">
            Optional, space-separated (e.g. <code>-NoLogo</code>). Only used when
            a custom shell is set.
          </p>
          <input
            id={shellArgsId}
            type="text"
            className="settings-page__input"
            aria-label="Terminal shell arguments"
            placeholder="(none)"
            value={terminalShellArgs}
            onChange={(e) => { void setTerminalShellArgs(e.target.value); }}
            autoComplete="off"
            spellCheck={false}
          />
        </section>
      )}

      {!loading && (
        <section className="settings-page__section" aria-label="Workspace titles">
          <span className="settings-page__section-title">Workspace titles</span>

          <label className="settings-page__label settings-page__label--checkbox">
            <input
              type="checkbox"
              checked={autoWorkspaceTitles}
              onChange={(e) => { void setAutoWorkspaceTitles(e.target.checked); }}
              aria-label="Auto-generate workspace titles"
            />
            {' '}Auto-generate workspace titles
          </label>
          <p className="settings-page__hint">
            Summarizes each workspace&apos;s task and shows it in the sidebar. Uses
            the local Claude Code CLI (no external API key required).
          </p>
        </section>
      )}
    </div>
  );
}

export default SettingsPage;
