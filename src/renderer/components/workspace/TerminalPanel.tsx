import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { WorkspaceWithPR } from '@shared/types/entities.js';
import 'xterm/css/xterm.css';

interface TerminalPanelProps {
  workspace: WorkspaceWithPR;
  type: 'claude' | 'plain';
}

export function TerminalPanel({ workspace, type }: TerminalPanelProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const terminalIdRef = useRef<string | null>(null);
  const unsubOutputRef = useRef<(() => void) | null>(null);
  const unsubExitRef = useRef<(() => void) | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    if (containerRef.current === null) return;

    const container = containerRef.current;

    // Initialize xterm
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    let disposed = false;

    async function initSession(): Promise<void> {
      // Load history first
      const { content } = await window.api.terminal.getHistory({ workspaceId: workspace.id });
      if (content !== null && termRef.current !== null) {
        termRef.current.write(content);
      }

      // Start terminal session
      const { terminalId } = await window.api.terminal.start({
        workspaceId: workspace.id,
        type,
      });

      if (disposed) {
        // Component unmounted before the async calls resolved — clean up on main
        void window.api.terminal.kill({ terminalId });
        return;
      }

      terminalIdRef.current = terminalId;

      // Subscribe to output events
      unsubOutputRef.current = window.api.terminal.onOutput((payload) => {
        if (payload.terminalId === terminalId && termRef.current !== null) {
          termRef.current.write(payload.data);
        }
      });

      // Subscribe to exit events
      unsubExitRef.current = window.api.terminal.onExit((payload) => {
        if (payload.terminalId === terminalId && termRef.current !== null) {
          termRef.current.write('\r\n[session ended]');
        }
      });

      // Forward user input to the PTY
      term.onData((data) => {
        if (terminalIdRef.current !== null) {
          void window.api.terminal.input({ terminalId, data });
        }
      });
    }

    void initSession();

    // Resize observer: fit + notify main process
    const observer = new ResizeObserver(() => {
      if (fitAddonRef.current !== null && termRef.current !== null) {
        fitAddonRef.current.fit();
        if (terminalIdRef.current !== null) {
          void window.api.terminal.resize({
            terminalId: terminalIdRef.current,
            cols: termRef.current.cols,
            rows: termRef.current.rows,
          });
        }
      }
    });
    observer.observe(container);
    resizeObserverRef.current = observer;

    return () => {
      disposed = true;

      // Unsubscribe push events
      unsubOutputRef.current?.();
      unsubExitRef.current?.();

      // Stop observing resize
      resizeObserverRef.current?.disconnect();

      // Kill the PTY session
      if (terminalIdRef.current !== null) {
        void window.api.terminal.kill({ terminalId: terminalIdRef.current });
      }

      // Dispose xterm
      termRef.current?.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
      terminalIdRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
