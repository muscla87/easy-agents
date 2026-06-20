import React, { useState } from 'react';
import type { WorkspaceWithPR } from '@shared/types/entities.js';
import { FileExplorer } from './FileExplorer.js';
import { TerminalPanel } from './TerminalPanel.js';
import { DiffPanel } from './DiffPanel.js';
import { CommentHistory } from './CommentHistory.js';

interface WorkspaceViewProps {
  workspace: WorkspaceWithPR;
}

export function WorkspaceView({ workspace }: WorkspaceViewProps): React.ReactElement {
  const [shellOpen, setShellOpen] = useState(false);
  const [commentsVersion, setCommentsVersion] = useState(0);

  return (
    <div
      role="main"
      className="workspace-view"
      style={{ display: 'flex', flexDirection: 'row', height: '100%', overflow: 'hidden' }}
    >
      {/* Left panel — terminals */}
      <div
        className="workspace-view__center"
        style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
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

      {/* Middle panel — file explorer (between terminals and review) */}
      <aside
        className="workspace-view__file-explorer"
        style={{ width: '240px', flexShrink: 0, overflow: 'auto', borderLeft: '1px solid var(--border-color, #333)' }}
        aria-label="File explorer"
      >
        <FileExplorer workspace={workspace} />
      </aside>

      {/* Right panel — review: diff (top) + sent-comment history (bottom) */}
      <div
        className="workspace-view__review"
        style={{ flex: '0 0 42%', minWidth: 360, flexShrink: 0, borderLeft: '1px solid var(--border-color, #333)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        aria-label="Review panel"
      >
        <div className="workspace-view__diff" style={{ flex: '1 1 70%', minHeight: 0, overflow: 'hidden' }}>
          <DiffPanel
            workspace={workspace}
            onCommentsSent={() => { setCommentsVersion((v) => v + 1); }}
          />
        </div>
        <div
          className="workspace-view__comment-history"
          style={{ flex: '1 1 30%', minHeight: 0, overflow: 'hidden', borderTop: '1px solid var(--border-color, #333)' }}
        >
          <CommentHistory workspace={workspace} refreshKey={commentsVersion} />
        </div>
      </div>
    </div>
  );
}
