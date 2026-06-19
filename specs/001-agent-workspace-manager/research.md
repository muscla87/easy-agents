# Research: Agent Workspace Manager

**Phase 0 output** | **Date**: 2026-06-19

## Decision Log

---

### 1. Desktop Framework

**Decision**: Electron 30+ with TypeScript and React

**Rationale**: Electron is the only mature cross-platform desktop framework with
proven, production-grade support for all three hard requirements simultaneously:
embedded PTY terminals (via node-pty), a VS Code-style file explorer, and a
Monaco diff viewer. VS Code and GitHub Desktop are both Electron apps, validating
it for exactly this class of tool. Tauri offers smaller bundle size but its
terminal embedding story is significantly less mature and would require custom
native bridges for node-pty equivalents.

**Alternatives considered**:
- Tauri (Rust + WebView): Lighter bundles but immature PTY support; higher dev complexity for no feature gain
- Flutter: No production-grade terminal embedding; limited developer tooling ecosystem
- Qt (C++): Excellent native performance but steep development cost; no TypeScript; slow UI iteration

---

### 2. Embedded Terminal

**Decision**: xterm.js (renderer) + node-pty (main process)

**Rationale**: This is the exact stack VS Code uses for its integrated terminal.
xterm.js handles all terminal rendering (VT100/ANSI, scrollback, selection) in the
renderer. node-pty creates a real pseudo-terminal in the main process, which means
Claude Code and plain shell sessions run in a genuine PTY — essential for correct
readline behaviour, colour output, and interactive prompts. IPC bridges input/output
between the two.

**Session persistence approach**: When a user switches workspaces, the node-pty
process is kept alive in the main process (not killed). Only the xterm.js instance
in the renderer is unmounted/remounted. Terminal output is streamed to a per-session
log file so that on app restart, the previous session's output can be replayed as
read-only history before a fresh PTY is created.

**Alternatives considered**:
- Custom terminal via `<canvas>` / raw ANSI parsing: High implementation cost, reinvents xterm.js
- Spawn a system terminal window (e.g., Windows Terminal, iTerm2): Loses ability to inject
  review comments into the session and breaks the integrated UI contract

---

### 3. Local Storage

**Decision**: SQLite via better-sqlite3

**Rationale**: The data model (repositories, workspaces, comments, PR metadata,
session logs) is relational, structured, and queryable. SQLite requires no server,
no network, and embeds directly in the Electron main process. better-sqlite3 uses
synchronous I/O (safe in the main process) and is the fastest SQLite binding for
Node.js. All four entities fit naturally in SQLite tables with foreign keys.
Session log files (terminal output) are stored as plain files on disk and referenced
by path in the SessionLog table — avoids bloating the database with binary content.

**Alternatives considered**:
- JSON flat files: No relational queries; corruption risk; poor for concurrent reads
- LevelDB / RocksDB: Key-value; awkward for relational data; no query language
- IndexedDB (renderer): Must cross IPC for every read; wrong layer for system data

---

### 4. Git Operations

**Decision**: simple-git (Node.js) for programmatic ops; child_process shell-out for worktree commands

**Rationale**: simple-git covers branch listing, diff computation, status checks,
and most worktree operations with a typed API. For `git worktree add/remove`, which
have more complex interactions with the working tree, direct shell invocation via
Node.js `child_process.execFile` with `git` ensures parity with CLI behaviour.
The `gh pr list --head <branch> --json number,title,url,state` command is used for
PR lookup — shell-out is correct here since the spec mandates using the system `gh`
CLI with its own auth context.

**Alternatives considered**:
- nodegit / libgit2 bindings: Binary dependency; platform-specific builds; overkill for the
  worktree + diff subset needed
- Entirely shell-based (all git via exec): Harder to test; no typed return values; parsing fragile

---

### 5. Diff Viewer

**Decision**: Monaco Editor diff widget

**Rationale**: Monaco (the editor powering VS Code) ships a first-class side-by-side
and inline diff viewer that handles syntax highlighting for all common languages,
large file performance, and accessible keyboard navigation. It is already a transitive
dependency of many Electron apps and can be loaded from the bundled assets without
a network request. The diff data (original vs. modified content) is computed in the
main process via simple-git and passed to the renderer as text.

**Two-view implementation**: The diff panel holds a mode toggle ("Uncommitted" /
"Branch Diff"). In uncommitted mode, main runs `git diff HEAD` and returns changed
hunks. In branch diff mode, main runs `git diff <base-branch>...HEAD` and returns
the full branch delta. Switching modes triggers an IPC request; the Monaco widget
re-renders with the new diff data.

**Alternatives considered**:
- diff2html: HTML-only, no inline commenting hooks; accessibility gaps
- CodeMirror merge view: Solid alternative but less mature than Monaco for large diffs

---

### 6. Inline Comment → Terminal Injection

**Decision**: Format comments as a structured Markdown block and write it directly
to the node-pty stdin of the active Claude session

**Rationale**: Claude Code reads from its terminal stdin. Injecting a formatted
prompt block (listing each comment with file, line, and text) is equivalent to the
user typing a review prompt. The block uses a consistent template:

```
[REVIEW FEEDBACK - please address the following comments]

File: src/foo.ts, Line 42
Comment: The error here is swallowed silently — add logging.

File: src/bar.ts, Line 17
Comment: This loop runs O(n²) — consider a map lookup instead.

[END REVIEW FEEDBACK]
```

After writing to stdin, each comment's status is set to `Sent` and it is moved to
the comment history panel (archived, not deleted).

**Alternatives considered**:
- Writing to a temp file and passing as `--resume` context: Claude Code does not expose
  a stable file-injection API at the session level
- Clipboard injection + simulated paste: Fragile on both platforms; breaks in CI

---

### 7. Funny Branch Name Generator

**Decision**: Bundled word lists (300 adjectives × 300 nouns) with a random picker

**Rationale**: Fully offline, deterministic given a seed, zero dependencies. Word
lists are curated to be work-safe, memorable, and git-branch-name-safe (no spaces,
no special characters). Collision with existing branches is checked before presenting
the name; a new name is generated automatically on collision.

**Format**: `<adjective>-<noun>` (e.g., `cosmic-badger`, `sleepy-narwhal`,
`turbo-penguin`). Always lowercase, hyphen-separated, max ~25 chars.

---

### 8. State Management (Renderer)

**Decision**: Zustand

**Rationale**: Lightweight (< 1 KB), no boilerplate, works naturally with React hooks.
The renderer state is relatively simple: a list of workspaces, a list of repositories,
the active workspace ID, and per-workspace diff/comment state. Zustand's flat store
model handles this cleanly. Redux would add unnecessary complexity; React Context alone
would cause excessive re-renders across the deeply nested terminal/diff/file tree.

---

### 9. Accessibility

**Decision**: WCAG 2.1 AA, enforced via axe-core in Playwright tests

**Rationale**: The constitution (Principle IV) mandates WCAG 2.1 AA. All custom
components must use semantic HTML, aria attributes, and keyboard navigation. The
Monaco Editor and xterm.js both have documented accessibility modes. Playwright's
`@axe-core/playwright` plugin will assert zero critical violations in E2E tests.

---

### 10. Build & Distribution

**Decision**: Electron Forge with `@electron-forge/maker-squirrel` (Windows) and
`@electron-forge/maker-dmg` (macOS)

**Rationale**: Electron Forge is the officially recommended build toolchain for
Electron apps. It handles code signing hooks, auto-update scaffolding, and produces
`.exe` installers (Squirrel) and `.dmg` packages out of the box. Vite is used as
the bundler for both main and renderer (via `@electron-forge/plugin-vite`).
