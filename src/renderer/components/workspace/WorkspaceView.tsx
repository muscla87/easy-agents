import React, { useState } from 'react';
import type { WorkspaceWithPR } from '@shared/types/entities.js';
import { FileExplorer } from './FileExplorer.js';
import { TerminalPanel } from './TerminalPanel.js';

interface WorkspaceViewProps {
  workspace: WorkspaceWithPR;
}

export function WorkspaceView({ workspace }: WorkspaceViewProps): React.ReactElement {
  const [shellOpen, setShellOpen] = useState(false);

  return (
    <div
      role="main"
      className="workspace-view"
      style={{ display: 'flex', flexDirection: 'row', height: '100%', overflow: 'hidden' }}
    >
      {/* Left panel — file explorer */}
      <aside
        className="workspace-view__file-explorer"
        style={{ width: '280px', flexShrink: 0, overflow: 'auto', borderRight: '1px solid var(--border-color, #333)' }}
        aria-label="File explorer"
      >
        <FileExplorer workspace={workspace} />
      </aside>

      {/* Center panel — terminals */}
      <div
        className="workspace-view__center"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        {/* Toolbar */}
        <div
          role="toolbar"
          aria-label="Workspace toolbar"
          className="workspace-view__toolbar"
          style={{ display: 'flex', alignItems: 'center', padding: '4px 8px', borderBottom: '1px solid var(--border-color, #333)', flexShrink: 0 }}
        >
          <span className="workspace-view__branch-label" style={{ fontWeight: 600, marginRight: 'auto' }}>
            {workspace.branchName}
          </span>
          {!shellOpen && (
            <button
              type="button"
              className="workspace-view__open-terminal-btn"
              onClick={() => { setShellOpen(true); }}
              aria-label="Open plain shell terminal"
            >
              Open Terminal
            </button>
          )}
        </div>

        {/* Claude terminal */}
        <div
          className="workspace-view__claude-terminal"
          style={{ flex: shellOpen ? '1 1 50%' : '1 1 100%', overflow: 'hidden', minHeight: 0 }}
        >
          <TerminalPanel workspace={workspace} type="claude" />
        </div>

        {/* Plain shell terminal — shown when shellOpen */}
        {shellOpen && (
          <div
            className="workspace-view__shell-terminal"
            style={{ flex: '1 1 50%', overflow: 'hidden', borderTop: '1px solid var(--border-color, #333)', minHeight: 0 }}
          >
            <TerminalPanel workspace={workspace} type="plain" />
          </div>
        )}
      </div>

      {/* Right panel — diff panel placeholder */}
      <div
        className="diff-panel-placeholder"
        style={{ width: '280px', flexShrink: 0, borderLeft: '1px solid var(--border-color, #333)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary, #888)' }}
        aria-label="Diff panel (coming soon)"
      >
        Diff Panel (coming soon)
      </div>
    </div>
  );
}
