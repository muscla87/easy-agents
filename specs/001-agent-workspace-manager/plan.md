# Implementation Plan: Agent Workspace Manager

**Branch**: `first-spec` | **Date**: 2026-06-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-agent-workspace-manager/spec.md`

## Summary

Build a cross-platform desktop application (Windows + macOS) that lets developers
manage multiple concurrent Claude Code sessions, each running in an isolated git
worktree. The application provides a unified UI with an embedded terminal, file
explorer, dual-mode diff viewer, inline review comments, workspace lifecycle
tracking, and GitHub PR visibility — with no credential storage, delegating all
auth to the system's existing `gh` CLI and git credential store.

## Technical Context

**Language/Version**: TypeScript 5.x (strict mode)

**Primary Dependencies**:
- Electron 30+ (cross-platform desktop shell)
- React 18 (renderer UI)
- xterm.js 5+ (embedded terminal rendering)
- node-pty 1.x (PTY process management in main process)
- simple-git 3.x (git operations: worktrees, diff, branch)
- better-sqlite3 9.x (local SQLite storage)
- Monaco Editor (diff viewer — same engine as VS Code)
- Zustand 4.x (renderer state management)
- chokidar 3.x (file system watcher for diff panel auto-refresh)
- Vitest (unit tests), Playwright (E2E tests with Electron driver)

**Storage**: SQLite (embedded, file-based, local to user's machine via app data dir)

**Testing**: Vitest for unit/integration tests; Playwright for end-to-end Electron tests

**Target Platform**: Windows 10+ and macOS 12+ desktop; packaged with Electron Forge

**Project Type**: Desktop application (Electron)

**Performance Goals**:
- Workspace switch: < 2s (SC-002)
- Diff panel refresh: < 5s after file save (SC-004)
- Comment injection to terminal: < 3s (SC-003)
- App startup to usable state: < 5s

**Constraints**:
- No server-side component; all operations local or via system CLIs
- No credential storage of any kind; `gh` CLI and system git credential store only
- Up to 10 concurrent live workspaces (SC-005)
- WCAG 2.1 AA accessibility required (constitution principle IV)

**Scale/Scope**: Single-user desktop app; 10 concurrent workspaces; local state only

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Code Quality | ✅ PASS | ESLint + Prettier + TypeScript strict enforced in CI; SRP via main/renderer separation |
| II. Test-First (NON-NEGOTIABLE) | ✅ PASS | All task phases include test tasks written and confirmed failing before implementation |
| III. Comprehensive Coverage | ✅ PASS | Unit ≥ 80% (Vitest), integration (git ops + gh CLI), E2E user journeys (Playwright) |
| IV. UX Consistency | ✅ PASS | Unified component library; WCAG 2.1 AA required; error states follow spec |
| V. Performance by Design | ✅ PASS | SC-001–SC-005 defined; Playwright perf assertions for switch time and diff refresh |

No constitution violations. Complexity Tracking section not required.

## Project Structure

### Documentation (this feature)

```text
specs/001-agent-workspace-manager/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── ipc-main.md      # Main process IPC handler contracts
│   └── ipc-events.md    # Main-to-renderer push event contracts
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root)

```text
src/
├── main/                      # Electron main process (Node.js)
│   ├── git/                   # Worktree creation, diff, branch ops (simple-git)
│   ├── gh/                    # gh CLI invocation and PR data parsing
│   ├── terminal/              # node-pty PTY management, session log writing
│   ├── storage/               # SQLite schema, migrations, repository/DAO layer
│   └── ipc/                   # IPC handler registration (bridges renderer ↔ main)
├── renderer/                  # React renderer process
│   ├── components/
│   │   ├── workspace/         # WorkspaceView, TerminalPanel, DiffPanel, FileExplorer,
│   │   │                      #   CommentPanel, CommentHistory
│   │   ├── sidebar/           # WorkspaceList, RepositoryList, StatusBadge
│   │   └── common/            # Button, Dialog, ErrorBanner, EmptyState, Tooltip
│   ├── store/                 # Zustand stores (workspaces, repositories, ui)
│   └── pages/                 # Top-level page components (Main layout)
└── shared/
    └── types/                 # Shared TypeScript types used by both main and renderer
                               #   (IPC payloads, entity shapes, enums)

tests/
├── unit/                      # Vitest unit tests (git/, storage/, gh/ logic)
├── integration/               # Vitest integration tests (real git repos, real gh CLI)
└── e2e/                       # Playwright tests (full Electron app, user journeys)
```

**Structure Decision**: Single Electron project. Main process owns all system
interactions (git, gh, pty, SQLite). Renderer owns all UI. Shared types package
prevents type drift across the IPC boundary.
