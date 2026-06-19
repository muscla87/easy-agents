import React, { useEffect, useRef } from 'react';
import type { WorkspaceWithPR } from '@shared/types/entities.js';
import { acquireSession } from '../../terminal/session-registry.js';

interface TerminalPanelProps {
  workspace: WorkspaceWithPR;
  type: 'claude' | 'plain';
}

/**
 * Thin view over a keep-alive terminal session (see session-registry). On mount
 * it attaches the session's persistent xterm holder into this panel; on unmount
 * (e.g. switching workspaces) it detaches the holder without killing the PTY or
 * disposing the terminal, so the live session and its scrollback survive the
 * switch (US3 / T053).
 */
export function TerminalPanel({ workspace, type }: TerminalPanelProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;

    const session = acquireSession(workspace.id, type);

    // Attach the persistent holder for this session into the panel.
    container.appendChild(session.holder);

    function syncSize(): void {
      session.fitAddon.fit();
      if (session.terminalId !== null) {
        void window.api.terminal.resize({
          terminalId: session.terminalId,
          cols: session.term.cols,
          rows: session.term.rows,
        });
      }
    }

    // Fit immediately, and again once the PTY has started (terminalId known).
    syncSize();
    void session.ready.then(() => {
      syncSize();
      session.term.focus();
    });

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      // Detach but keep alive — do NOT dispose the terminal or kill the PTY.
      if (session.holder.parentNode === container) {
        container.removeChild(session.holder);
      }
    };
  }, [workspace.id, type]);

  return (
    <div
      role="region"
      aria-label={`Terminal — ${workspace.branchName}`}
      style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column' }}
      className="terminal-panel"
    >
      <div
        ref={containerRef}
        style={{ height: '100%', width: '100%' }}
        className="terminal-panel__xterm"
      />
    </div>
  );
}
