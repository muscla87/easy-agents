# Feature Specification: Auto-Resume Last Claude Session

**Feature Branch**: `003-resume-session`

**Created**: 2026-06-21

**Status**: Draft

**Input**: User description: "Possibility to resume the last Claude session — when opening a workspace, automatically continue the most recent Claude conversation for that worktree instead of always starting a fresh session, falling back to a fresh session when no prior conversation exists."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Resume Where I Left Off (Priority: P1)

A developer reopens a workspace they were working in earlier (for example, after
restarting the application or switching away and back). Instead of a blank Claude
session that has forgotten the prior conversation, the embedded Claude terminal
continues the most recent conversation for that worktree, so Claude retains the
context, plan, and history of what it was doing.

**Why this priority**: This is the feature. Today every workspace open starts a
fresh Claude session and the developer loses Claude's in-conversation memory of the
task, even though the work and the worktree still exist. Continuity is the core
value.

**Independent Test**: Start a Claude session in a workspace and have a short
conversation, close/relaunch the app (or switch away and back), reopen the same
workspace, and confirm the Claude terminal resumes the earlier conversation with its
prior context rather than starting empty.

**Acceptance Scenarios**:

1. **Given** a workspace has at least one prior Claude conversation, **When** the
   user opens that workspace and the Claude terminal starts, **Then** Claude resumes
   the most recent conversation for that worktree with its prior context available.
2. **Given** a resumed session, **When** the user sends a new prompt, **Then**
   Claude responds with awareness of the earlier conversation (the session is a
   continuation, not a new one).
3. **Given** a workspace whose Claude session is resumed, **When** the user switches
   to another workspace and back, **Then** the live session state continues to be
   preserved as it is today (no regression to existing keep-alive behavior).

---

### User Story 2 - Graceful Fallback With No Prior Session (Priority: P1)

A developer opens a brand-new workspace, or one that has never had a Claude
conversation. The Claude terminal must start a normal fresh session rather than
erroring or hanging because there is nothing to resume.

**Why this priority**: Auto-resume must never break the first-run path. A workspace
with no history is the common case for newly created workspaces, and it must behave
exactly as it does today.

**Independent Test**: Create a new workspace, open it, and confirm a normal fresh
Claude session starts with no error and no resume-related failure.

**Acceptance Scenarios**:

1. **Given** a workspace that has no prior Claude conversation for its worktree,
   **When** the user opens it, **Then** a fresh Claude session starts normally.
2. **Given** a prior conversation cannot be resumed for any reason (e.g. history is
   missing or unreadable), **When** the Claude terminal starts, **Then** the system
   falls back to a fresh session rather than failing, and the developer can still
   work.

---

### Edge Cases

- What happens when there are multiple prior conversations for the worktree? (The
  most recent one is resumed.)
- What happens when the prior conversation's history is missing, corrupted, or was
  cleared outside the application?
- What happens if the resume attempt itself fails to start? (Must fall back to a
  fresh session so the workspace remains usable.)
- How does auto-resume interact with the existing read-only log replay shown above a
  restarted session — is history shown twice or reconciled?
- What happens when the user explicitly wants a brand-new conversation in a workspace
  that has prior history? (See Assumptions — out of scope for v1; resume is the
  default open behavior.)

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When a Claude terminal starts for a workspace that has a prior Claude
  conversation for its worktree, the system MUST resume the most recent conversation
  for that worktree rather than starting an empty session.
- **FR-002**: When a workspace has no prior Claude conversation, the system MUST
  start a fresh Claude session with no resume-related error.
- **FR-003**: If resuming the most recent conversation fails for any reason, the
  system MUST fall back to a fresh Claude session so the workspace remains usable,
  and MUST NOT leave the terminal in a broken or hung state.
- **FR-004**: Auto-resume MUST be the default behavior when a Claude terminal is
  started for a workspace; the developer is not required to take an extra action to
  get continuity.
- **FR-005**: Auto-resume MUST NOT regress the existing live keep-alive behavior:
  switching between open workspaces during a session MUST continue to preserve each
  workspace's running session and scrollback.
- **FR-006**: Resume MUST be scoped per workspace/worktree, so resuming one
  workspace's conversation never restores a different workspace's conversation.

### Key Entities

- **Workspace**: Unchanged in shape. Its worktree directory is the scope key for
  which prior Claude conversation is eligible to be resumed when its Claude terminal
  starts.
- **Claude Session**: The conversation associated with a workspace's worktree.
  Opening a workspace continues the most recent such conversation when one exists,
  otherwise begins a new one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: When reopening a workspace that had a prior conversation, the resumed
  Claude session retains the earlier conversation context in 100% of cases where
  that history still exists.
- **SC-002**: Opening a workspace with no prior conversation starts a working Claude
  session 100% of the time, with no resume-related errors.
- **SC-003**: A developer can reopen a workspace and continue the prior task without
  re-explaining context to Claude.
- **SC-004**: No regression in workspace-switch session preservation: switching
  between two open workspaces keeps both sessions alive, as before.

## Assumptions

- Each workspace maps to exactly one persistent worktree directory, and "the most
  recent conversation for that worktree" is well-defined and resolvable when one
  exists.
- Auto-resume is the default and only open behavior in v1; an explicit "start a
  brand-new conversation instead" affordance and an interactive picker of past
  conversations are out of scope for this feature.
- The existing read-only log-history replay behavior on restart remains available;
  this feature focuses on Claude's own conversation continuity, and any overlap with
  log replay is reconciled so the developer is not shown duplicate history.
- No credentials or external services are involved; resume relies entirely on the
  locally installed Claude Code and its own per-directory conversation history.
