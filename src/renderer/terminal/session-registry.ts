import { Terminal } from 'xterm';
import { FitAddon } from '@xterm/addon-fit';
import 'xterm/css/xterm.css';

/**
 * Keep-alive terminal session registry (US3 / T053).
 *
 * The PTY for a workspace lives in the main process and is NOT killed when the
 * user switches to a different workspace. To preserve the *visible* terminal
 * state (scrollback) across switches too, this registry owns a long-lived
 * xterm `Terminal` instance per `workspaceId:type`, opened once into a detached
 * holder element. Mounting a `TerminalPanel` appends that holder into the panel
 * container; unmounting (switching away) removes it again — the `Terminal`, its
 * buffer, and the PTY output subscription all stay alive in memory.
 *
 * Sessions are torn down only when the PTY exits or the workspace is deleted.
 */

export type SessionType = 'claude' | 'plain';

export interface LiveSession {
  holder: HTMLDivElement;
  term: Terminal;
  fitAddon: FitAddon;
  /** The main-process PTY id; null until `terminal:start` resolves. */
  terminalId: string | null;
  type: SessionType;
  workspaceId: string;
  /** True once the PTY has exited; the next acquire recreates a fresh session. */
  ended: boolean;
  /** Resolves once the PTY has started and wiring is in place. */
  ready: Promise<void>;
}

const sessions = new Map<string, LiveSession>();

function key(workspaceId: string, type: SessionType): string {
  return `${workspaceId}:${type}`;
}

/**
 * Terminal font resolution.
 *
 * Nerd Font glyphs (powerline separators, dev icons) live in the Unicode
 * Private Use Area and only render when a font that contains them is in the
 * family chain. Rather than hardcode a single font, we build a generalized
 * chain that works for whatever the user has installed:
 *
 *   [user override] → common patched Nerd Fonts → Symbols Nerd Font → base monospace
 *
 * "Symbols Nerd Font Mono" is the symbols-only Nerd Font and acts as a
 * universal fallback: when installed (the recommended companion to any Nerd
 * Font setup) the icon glyphs resolve even if the primary monospace font is
 * not itself Nerd-patched. To pin an exact family, set
 * localStorage['easyAgents.terminalFontFamily'] to a CSS font-family string;
 * it is prepended to the chain.
 */
const NERD_FONT_CHAIN = [
  'JetBrainsMono Nerd Font',
  'FiraCode Nerd Font',
  'Hack Nerd Font',
  'MesloLGS NF',
  'CaskaydiaCove Nerd Font',
  'Symbols Nerd Font Mono',
  'Symbols Nerd Font',
  // Windows-native monospace fonts — these come before the macOS-only Menlo/
  // Monaco so a default Windows install lands on Cascadia/Consolas instead of
  // falling all the way through to Courier New.
  'Cascadia Mono',
  'Cascadia Code',
  'Consolas',
  'Menlo',
  'Monaco',
  'Courier New',
  'monospace',
];

export const DEFAULT_TERMINAL_FONT_SIZE = 13;

// Live terminal preferences. The renderer settings-store pushes user prefs here
// at boot and whenever they change (see setTerminalPrefs). xterm needs the font
// synchronously at creation, so we keep a module-level cache rather than reading
// async settings inside createTerm.
interface TerminalPrefs {
  fontFamily: string; // user override, '' = none
  fontSize: number;
}
const terminalPrefs: TerminalPrefs = {
  fontFamily: '',
  fontSize: DEFAULT_TERMINAL_FONT_SIZE,
};

function resolveTerminalFontFamily(): string {
  const override = terminalPrefs.fontFamily.trim();
  // Quote multi-word family names; leave single words and the generic
  // `monospace` keyword unquoted.
  const chain = NERD_FONT_CHAIN.map((f) =>
    f !== 'monospace' && /\s/.test(f) ? `"${f}"` : f,
  );
  return [override, ...chain].filter(Boolean).join(', ');
}

/**
 * Update the terminal font preferences and apply them live to every existing
 * session, so changing the font in Settings reflects immediately without
 * needing to restart the terminal. A `null`/empty fontFamily clears the
 * override (falls back to the default chain); a non-finite size is ignored.
 */
export function setTerminalPrefs(prefs: { fontFamily?: string | null; fontSize?: number | null }): void {
  if (prefs.fontFamily !== undefined && prefs.fontFamily !== null) {
    terminalPrefs.fontFamily = prefs.fontFamily;
  }
  if (prefs.fontSize !== undefined && prefs.fontSize !== null && Number.isFinite(prefs.fontSize) && prefs.fontSize > 0) {
    terminalPrefs.fontSize = prefs.fontSize;
  }
  const family = resolveTerminalFontFamily();
  for (const session of sessions.values()) {
    session.term.options.fontFamily = family;
    session.term.options.fontSize = terminalPrefs.fontSize;
    try {
      session.fitAddon.fit();
    } catch {
      // terminal may be detached; refit happens on next mount
    }
  }
}

function createTerm(): { term: Terminal; fitAddon: FitAddon; holder: HTMLDivElement } {
  const holder = document.createElement('div');
  holder.style.width = '100%';
  holder.style.height = '100%';

  const term = new Terminal({
    cursorBlink: true,
    fontSize: terminalPrefs.fontSize,
    fontFamily: resolveTerminalFontFamily(),
    theme: {
      background: '#16161f',
      foreground: '#cdd6f4',
      cursor: '#89b4fa',
      selectionBackground: 'rgba(137, 180, 250, 0.3)',
    },
  });
  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.open(holder);

  return { term, fitAddon, holder };
}

/**
 * Return the live session for a workspace+type, creating and starting it (with
 * history replay + PTY spawn + output/input wiring) if one does not yet exist.
 * Re-acquiring an existing, still-running session is a no-op that returns the
 * same instance — that is what preserves state across workspace switches.
 */
export function acquireSession(workspaceId: string, type: SessionType): LiveSession {
  const k = key(workspaceId, type);
  const existing = sessions.get(k);
  if (existing && !existing.ended) {
    return existing;
  }
  if (existing) {
    // Previous session ended — dispose and recreate fresh below.
    try {
      existing.term.dispose();
    } catch {
      // already disposed
    }
    sessions.delete(k);
  }

  const { term, fitAddon, holder } = createTerm();

  const session: LiveSession = {
    holder,
    term,
    fitAddon,
    terminalId: null,
    type,
    workspaceId,
    ended: false,
    ready: Promise.resolve(),
  };
  sessions.set(k, session);

  session.ready = (async () => {
    // Replay prior history (e.g. last Claude session after an app restart)
    // above the new live session.
    const { content } = await window.api.terminal.getHistory({ workspaceId });
    if (content !== null) {
      term.write(content);
    }

    const { terminalId } = await window.api.terminal.start({ workspaceId, type });
    session.terminalId = terminalId;

    // These subscriptions live for the whole session, even while the panel is
    // unmounted, so output keeps streaming into the buffer during a switch.
    window.api.terminal.onOutput((payload) => {
      if (payload.terminalId === terminalId) {
        term.write(payload.data);
      }
    });
    window.api.terminal.onExit((payload) => {
      if (payload.terminalId === terminalId) {
        session.ended = true;
        term.write('\r\n[session ended]');
      }
    });

    // Forward user keystrokes to the PTY.
    term.onData((data) => {
      if (session.terminalId !== null) {
        void window.api.terminal.input({ terminalId: session.terminalId, data });
      }
    });
  })();

  return session;
}

/**
 * Kill and dispose every live session for a workspace. Used before a workspace
 * is deleted so a running shell does not hold the worktree directory open and
 * block `git worktree remove` (notably on Windows).
 */
export async function killWorkspaceSessions(workspaceId: string): Promise<void> {
  const toRemove: string[] = [];
  for (const [k, session] of sessions) {
    if (session.workspaceId !== workspaceId) continue;
    toRemove.push(k);
    if (session.terminalId !== null) {
      try {
        await window.api.terminal.kill({ terminalId: session.terminalId });
      } catch {
        // session may have already exited
      }
    }
    try {
      session.term.dispose();
    } catch {
      // already disposed
    }
    if (session.holder.parentNode !== null) {
      session.holder.parentNode.removeChild(session.holder);
    }
  }
  for (const k of toRemove) {
    sessions.delete(k);
  }
}
