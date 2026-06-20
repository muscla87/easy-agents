# Feature Specification: Agent Workspace Manager

**Feature Branch**: `first-spec`

**Created**: 2026-06-19

**Status**: Draft

**Input**: User description: "I want to create a client-only application potentially multi-platform (Windows, Mac) with a GUI that allows a developer to easily manage multiple concurrent coding agent sessions..."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Register a Repository (Priority: P1)

A developer opens the application for the first time and registers an existing local
git repository so they can create workspaces from it. They can browse to the folder
or paste the path directly.

**Why this priority**: Without registered repositories there is nothing else the
application can do. This is the entry point for all other features.

**Independent Test**: Can be fully tested by launching the app, registering a repo
path, and verifying the repo appears in the repositories list with its name and path.

**Acceptance Scenarios**:

1. **Given** the app is open with no repositories registered, **When** the user
   adds a local folder that contains a git repository, **Then** the repository
   appears in the repository list with its name derived from the folder name.
2. **Given** a repository is already registered, **When** the user attempts to
   register the same path again, **Then** the app shows a clear message that the
   repository is already registered and does not create a duplicate.
3. **Given** the user provides a path that is not a git repository, **When** they
   confirm the registration, **Then** the app displays an error explaining the
   folder is not a valid git repository.

---

### User Story 2 - Create a Workspace (Priority: P1)

A developer selects a registered repository and creates a new workspace. The app
auto-generates a funny, memorable branch name (e.g., "cosmic-badger", "happy-walrus")
and creates a git worktree at that branch. The developer can override the name with
their own choice before confirming.

**Why this priority**: The workspace is the core unit of the application — all
productive work happens inside a workspace.

**Independent Test**: Can be fully tested by selecting a repo, clicking "New
Workspace", accepting or overriding the auto-generated name, and confirming that a
new worktree entry appears in the workspace list with status "Started".

**Acceptance Scenarios**:

1. **Given** a registered repository is selected, **When** the user initiates
   workspace creation, **Then** the app presents a pre-filled funny branch name
   the user can accept or replace with a custom name.
2. **Given** the user confirms workspace creation, **When** the worktree is set up,
   **Then** the new workspace appears in the sidebar tree nested under its source
   repository, showing the branch name and a status of "Started".
3. **Given** the generated or custom branch name already exists in the repository,
   **When** the user attempts to create the workspace, **Then** the app warns the
   user of the conflict and prompts them to choose a different name.
4. **Given** a workspace has been created, **When** the user opens it, **Then** the
   workspace view shows an embedded Claude Code terminal, a file explorer, and a
   diff panel.

---

### User Story 3 - Work in a Workspace (Priority: P1)

A developer opens a workspace and uses the embedded Claude Code terminal to work
on a coding task. They can browse files via a tree explorer and open a separate
plain terminal for manual commands at any time.

**Why this priority**: This is the primary day-to-day workflow the application
exists to support.

**Independent Test**: Can be fully tested by opening a workspace and verifying the
Claude Code terminal is active, the file tree renders the workspace directory, and
opening a plain terminal navigates to the correct directory.

**Acceptance Scenarios**:

1. **Given** a workspace is open, **When** the view loads, **Then** a terminal
   running Claude Code is visible and interactive within the workspace panel.
2. **Given** a workspace is open, **When** the user browses the file explorer,
   **Then** the file tree shows all files in the worktree directory and allows
   the user to navigate the folder structure.
3. **Given** a workspace is open, **When** the user clicks "Open Terminal",
   **Then** a new plain terminal session opens with the working directory set to
   the workspace worktree folder.
4. **Given** Claude Code is not installed on the system, **When** the user opens
   any workspace, **Then** the app displays a clear message explaining that Claude
   Code must be installed and provides guidance on where to obtain it.
5. **Given** the `gh` CLI is not authenticated on the system, **When** the user
   opens the application, **Then** the app displays a prompt explaining that `gh`
   must be set up and authenticated, with a link to the official setup instructions,
   before PR tracking features become available.

---

### User Story 4 - Review Pending Changes (Priority: P2)

A developer views the diff of all uncommitted changes in a workspace and leaves
inline review comments on specific lines. Those comments are then made available
to the Claude session as additional context so Claude can address the feedback.

**Why this priority**: The review-and-feedback loop is what differentiates this
application from simply running Claude Code in a plain terminal.

**Independent Test**: Can be fully tested by making a file change in a workspace,
viewing the diff panel, leaving a comment on a changed line, and confirming that
the comment is presented to the Claude terminal as a prompt message.

**Acceptance Scenarios**:

1. **Given** a workspace has uncommitted file changes, **When** the user opens the
   diff panel, **Then** the diff is displayed showing added, modified, and removed
   lines with syntax highlighting.
2. **Given** the diff panel is open, **When** the user clicks on a changed line
   and submits a comment, **Then** the comment is recorded against that file and
   line number.
3. **Given** review comments have been written, **When** the user sends them to
   Claude, **Then** all comments are injected into the Claude terminal session as
   structured context for Claude to address.
4. **Given** there are no uncommitted changes, **When** the user opens the diff
   panel, **Then** a clear message indicates there is nothing to review.

---

### User Story 5 - Manage Workspace Lifecycle (Priority: P2)

A developer tracks the progress of workspaces through statuses (Started, In
Progress, Waiting For Review, Merged), monitors any linked pull request, and
deletes workspaces that are no longer needed.

**Why this priority**: Managing many concurrent sessions requires visibility into
the state of each workspace without opening them individually.

**Independent Test**: Can be fully tested by changing a workspace status, verifying
it persists after app restart, linking a PR URL manually, seeing it displayed in
the list, and deleting a workspace (with and without pending changes).

**Acceptance Scenarios**:

1. **Given** a workspace exists, **When** the user changes its status via the
   color-coded status control on its entry, **Then** the new status is reflected
   immediately (the indicator's color updates) and persists across app restarts.
2. **Given** a branch has an associated pull request on the git hosting platform,
   **When** the workspace list loads, **Then** the PR number/title and a link to
   it are displayed alongside the workspace entry.
3. **Given** a workspace has no uncommitted changes, **When** the user clicks
   delete and confirms, **Then** the workspace is removed, the worktree is cleaned
   up, and the entry disappears from the list.
4. **Given** a workspace has uncommitted changes, **When** the user clicks delete,
   **Then** the app shows a warning with the number of changed files and requires
   an explicit confirmation before proceeding with deletion.
5. **Given** multiple workspaces exist, **When** the user clicks a different
   workspace in the list, **Then** the active workspace view switches without
   losing the terminal session state of any workspace.

---

### Edge Cases

- What happens when the underlying git repository is deleted or moved from disk
  after it has been registered?
- What if the OS terminates the Claude process running inside a workspace terminal?
- What happens when two workspaces are created from the same repository
  simultaneously?
- How does the diff panel behave when a file is deleted entirely?
- What if the git hosting platform rate-limits PR status requests?
- What happens when a Merged workspace's worktree branch is deleted from the
  remote?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST run as a standalone desktop app on Windows and
  macOS without requiring any server-side component or internet connectivity for
  core functionality.
- **FR-002**: Users MUST be able to register local git repositories by providing a
  folder path; the app MUST validate that the folder contains a git repository.
- **FR-003**: Users MUST be able to create workspaces from registered repositories;
  each workspace MUST create a git worktree on a new branch.
- **FR-004**: The application MUST auto-generate memorable, funny branch names when
  a workspace is created; users MUST be able to override the generated name with a
  custom value before confirming.
- **FR-005**: Each workspace MUST display an embedded terminal with Claude Code
  launched and ready for input.
- **FR-006**: Each workspace MUST include a file explorer panel showing the full
  directory tree of the worktree folder.
- **FR-007**: Users MUST be able to open a plain (non-Claude) terminal session
  scoped to the workspace worktree directory from within any workspace.
- **FR-008**: The application MUST display a diff panel within each workspace
  offering two user-switchable views: (1) uncommitted changes — all staged and
  unstaged changes not yet committed (equivalent to `git diff HEAD`), and (2)
  branch diff — all changes introduced on the workspace branch since it diverged
  from the base branch. The panel MUST default to the uncommitted changes view.
- **FR-009**: Users MUST be able to add inline comments to specific lines in the
  diff panel; these comments MUST be deliverable to the Claude session as
  structured context. Once sent, comments MUST be removed from the active diff
  view and archived; archived comments MUST be accessible via a dedicated comment
  history panel within the workspace.
- **FR-010**: Users MUST be able to assign one of four statuses to each workspace:
  Started, In Progress, Waiting For Review, Merged. Status transitions are freely
  assignable — any status may be set at any time regardless of current status,
  with no enforced ordering or terminal states. Each workspace entry MUST surface
  its current status as a color-coded indicator, and that indicator MUST itself be
  the control used to change the status.
- **FR-011**: The workspace list MUST display the PR title, number, and a direct
  link for any pull request detected on the supported git hosting platform for
  the workspace's branch; PR lookup MUST use the system's existing `gh` CLI
  authentication and MUST NOT prompt for or store any credentials.
- **FR-011a**: If the `gh` CLI is not installed or not authenticated, the app
  MUST display a clear setup prompt and disable PR tracking features gracefully
  until the prerequisite is satisfied; all other features MUST remain functional.
- **FR-012**: Users MUST be able to delete a workspace from the list; deletion MUST
  prompt for confirmation when uncommitted changes are present, stating the number
  of changed files.
- **FR-013**: The application MUST preserve terminal session state (scroll history,
  process state) for all open workspaces when switching between them during an
  active app session.
- **FR-013a**: On application restart, no Claude terminal sessions are auto-started.
  Workspaces are listed in their last-known state; when a user opens a workspace,
  a fresh Claude session starts. The previous session's output log MUST be shown
  as read-only history above the new session so the developer retains context.
- **FR-014**: Registered repositories and workspace metadata MUST persist across
  application restarts.
- **FR-015**: The sidebar MUST organize workspaces as a tree, grouping each
  workspace under its source repository as a collapsible parent node. Each
  repository node MUST provide a control to create a new workspace within it, and
  each workspace entry MUST expose its delete control as an icon affordance.

### Key Entities

- **Repository**: A registered local folder path containing a git repo; tracks
  name, absolute path, and last-accessed timestamp.
- **Workspace**: Represents a single coding session; linked to a repository,
  holds branch name, worktree path, status, creation date, and associated PR
  reference.
- **ReviewComment**: An inline annotation on a diff; linked to a workspace, file
  path, line number, and comment text; tracks whether it has been sent to the
  Claude session. Sent comments are archived and no longer shown in the active
  diff view but remain accessible in the workspace's comment history panel.
- **PullRequest**: Metadata fetched from the git hosting platform; holds PR number,
  title, URL, and current state (open/merged/closed); associated with a Workspace.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A developer can register a repository and create a fully functional
  workspace (worktree + running Claude session) in under 60 seconds from first
  launch.
- **SC-002**: Switching between any two open workspaces takes less than 2 seconds
  with no loss of terminal state.
- **SC-003**: Review comments submitted to the Claude session appear in the terminal
  as actionable context within 3 seconds of the user clicking "Send to Claude".
- **SC-004**: The diff panel refreshes to reflect the latest file changes within
  5 seconds of a file being saved in the worktree.
- **SC-005**: Developers can manage up to 10 concurrent workspaces across multiple
  repositories without the application becoming unresponsive.
- **SC-006**: 90% of users can complete the core workflow (register repo → create
  workspace → run Claude → review diff → send feedback) without consulting
  documentation.

## Assumptions

- GitHub is the initially supported git hosting platform for PR detection and
  linking; GitLab and Bitbucket are out of scope for v1.
- Claude Code must be installed independently by the user on their machine; the
  application does not bundle or install it.
- Each workspace maps 1:1 to exactly one registered repository; cross-repository
  workspaces are out of scope.
- Application state (repositories, workspaces, comments) is stored locally on
  the user's machine with no cloud sync in v1.
- The application MUST NOT store, request, or manage any credentials of any kind.
  PR tracking and git operations rely entirely on credentials already configured
  on the user's machine (the `gh` CLI for GitHub API calls, and the system git
  credential store for git operations). If `gh` is not set up, the app prompts
  the user to complete setup but does not perform authentication itself.
- The funny branch name generator produces two-word adjective-noun combinations
  (e.g., "cosmic-badger", "happy-walrus") that are valid git branch names.
- Workspace terminal sessions run as child processes of the application and are
  terminated when the workspace is deleted.
- The file explorer is read-only in v1; file editing happens inside the Claude
  terminal or a separate editor.
- Mobile platforms (iOS, Android, Linux) are explicitly out of scope for v1.

## Clarifications

### Session 2026-06-19

- Q: How should the application store and manage credentials for GitHub access? → A: The app must never store or request credentials. It delegates entirely to the system's `gh` CLI (for GitHub API/PR features) and the system git credential store (for git operations). If `gh` is not installed or authenticated, the app displays a setup prompt and disables PR-related features gracefully; all non-PR features remain available.
- Q: How do workspace status transitions work? → A: Freely assignable — any of the four statuses (Started, In Progress, Waiting For Review, Merged) can be set at any time with no enforced ordering or terminal states.
- Q: When the app restarts, what happens to workspace terminals? → A: No terminals auto-start on relaunch; workspaces are listed in their last-known state. When the user manually opens a workspace, a fresh Claude session starts with the previous session's output shown as read-only history above it.
- Q: What happens to review comments after they are sent to Claude? → A: Archived — removed from the active diff view and stored in a dedicated comment history panel within the workspace; not visible in the live diff but always retrievable.
- Q: What does the diff panel show — uncommitted changes, full branch diff, or both? → A: Both, user-switchable. Defaults to uncommitted changes view; user can toggle to the full branch diff (all changes since the workspace branch diverged from its base).
