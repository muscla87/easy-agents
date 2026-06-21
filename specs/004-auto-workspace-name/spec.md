# Feature Specification: Auto-Generated Workspace Title

**Feature Branch**: `004-auto-workspace-name`

**Created**: 2026-06-21

**Status**: Draft

**Input**: User description: "Generate a summary of the task worked on to add as the name of the workspace once it has started working. No use of external LLM API keys — use Claude headless. Use a fast/small model (Haiku) for the summary, and if the new summary doesn't change much in meaning, don't replace the existing one."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See What Each Workspace Is Working On (Priority: P1)

A developer running several concurrent workspaces cannot tell from the sidebar what
each one is actually doing — every workspace is labelled only by a random branch name
like `swift-owl`. Once a workspace has started working on a task, the application
derives a short human-readable title (e.g. "Fix login redirect loop") summarizing
the task and shows it in the sidebar so the developer can identify workspaces at a
glance.

**Why this priority**: This is the core value. With up to 10 concurrent workspaces,
random branch names give no signal about which workspace holds which task; a
descriptive title is what makes the list scannable.

**Independent Test**: Create a workspace, start a Claude session, give it a clear
task, and confirm that after the work has started a concise title summarizing the
task appears for that workspace in the sidebar, alongside (not replacing) the branch
name.

**Acceptance Scenarios**:

1. **Given** a workspace has started working on a task, **When** the title is
   generated, **Then** a concise human-readable title summarizing the task is shown
   for that workspace in the sidebar.
2. **Given** a generated title exists, **When** the sidebar renders, **Then** the
   title is shown alongside the existing branch name, and the branch name is
   unchanged.
3. **Given** a workspace that has not yet started working (no task activity),
   **When** the sidebar renders, **Then** the workspace is shown by its branch name
   with no fabricated title.
4. **Given** a generated title, **When** the application is restarted, **Then** the
   title persists and is shown without needing to regenerate it.

---

### User Story 2 - Title Tracks the Work Without Churn (Priority: P2)

As a workspace's task evolves, the title should be re-evaluated so it stays
representative, but it must not flicker or rewrite itself on every minor change. Only
when the task's meaning has changed materially should the displayed title update.

**Why this priority**: A title that constantly rewrites itself is distracting and
erodes trust in the label. Stability matters as much as accuracy, but this refinement
depends on US1 existing first.

**Independent Test**: After a title is set, continue a session with only minor
follow-up activity and confirm the title does not change; then steer the work to a
clearly different task and confirm the title updates to reflect the new focus.

**Acceptance Scenarios**:

1. **Given** a workspace already has a title, **When** the task is re-evaluated and
   the new summary is not materially different in meaning, **Then** the existing
   title is kept unchanged.
2. **Given** a workspace already has a title, **When** the task has shifted to a
   materially different focus, **Then** the title is updated to reflect the new
   focus.
3. **Given** repeated re-evaluations over a session, **When** the underlying task
   meaning is stable, **Then** the displayed title remains stable (no visible
   churn).

---

### Edge Cases

- What happens when the local AI assistant used to summarize is unavailable or the
  summary attempt fails? (No title is set/changed; the workspace falls back to its
  branch name; the failure is not fatal to the workspace.)
- What happens when there is not yet enough task content to summarize meaningfully?
- What happens when summarization takes a noticeable amount of time — does it block
  any user interaction? (It must not.)
- How is "materially different in meaning" judged so that paraphrases do not trigger
  a rewrite but a genuine change of task does?
- What happens to the title if the workspace's task is abandoned or the session ends?
- Does generating the title ever interfere with the developer's own active session
  or its conversation continuity? (It must not disrupt the working session.)

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST generate a concise, human-readable title summarizing
  the task a workspace is working on, once that workspace has started working.
- **FR-002**: The generated title MUST be displayed for the workspace in the sidebar
  alongside the existing branch name; the title MUST NOT replace or rename the git
  branch.
- **FR-003**: The generated title MUST persist across application restarts.
- **FR-004**: The title MUST be derived from the workspace's own task activity (the
  content of its Claude session), not from external input.
- **FR-005**: Title generation MUST use a locally available AI assistant that relies
  on the user's existing Claude Code installation and authentication, and MUST NOT
  require or use any external LLM API key.
- **FR-006**: Title generation SHOULD use a fast, lightweight model so that producing
  the summary is quick and low-cost relative to the developer's main session.
- **FR-007**: When a workspace's task is re-evaluated, the system MUST replace the
  existing title only when the new summary is materially different in meaning;
  otherwise it MUST keep the current title (no churn on near-equivalent summaries).
- **FR-008**: Title generation MUST run without blocking the developer's interaction
  with the application and MUST NOT disrupt or interfere with the workspace's active
  Claude conversation.
- **FR-009**: If title generation fails or cannot produce a meaningful summary, the
  system MUST leave the workspace's display unchanged (falling back to the branch
  name when no title exists) and MUST treat the failure as non-fatal.
- **FR-010**: A workspace that has not started working MUST NOT be given a
  fabricated title; it is shown by its branch name until a real summary is available.

### Key Entities

- **Workspace**: Gains an optional **title** attribute — a short human-readable
  summary of the task it is working on. The title is display-only metadata shown
  alongside the branch name; it is independent of the git branch name, the worktree
  path, and the workspace status. Absent until the workspace has started working and
  a summary has been produced.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a workspace actively working on a clear task, the sidebar shows a
  title that a developer agrees correctly summarizes the task in the large majority
  of cases.
- **SC-002**: Generating or refreshing a title requires zero external API keys and
  works using only the user's existing local Claude Code setup.
- **SC-003**: Across a stable session, the displayed title does not change when the
  task meaning is unchanged (no visible churn between near-equivalent summaries).
- **SC-004**: Title generation never blocks the UI and never disrupts the
  developer's active Claude session.
- **SC-005**: When summarization is unavailable, workspaces remain fully usable and
  simply continue to show their branch name.

## Assumptions

- "Once it has started working" means the workspace has begun a real task in its
  Claude session (there is task content to summarize), not merely that the workspace
  was created.
- The summary is produced by running the locally installed Claude Code in a headless
  (non-interactive) mode over the workspace's task content, using a fast lightweight
  model (Haiku-class) for speed and low cost; no separate API key is configured.
- The title is stored as new display-only metadata on the workspace (a title field)
  and never alters the git branch name or worktree path. (Decision confirmed with
  the user: keep the random branch; add a separate display title.)
- "Materially different in meaning" is evaluated by comparison between the current
  title and a freshly produced summary; near-equivalent paraphrases are treated as
  unchanged and do not trigger a rewrite.
- Re-evaluation happens as the task progresses (e.g. on continued activity or
  workspace status changes); the churn guard in FR-007 keeps the title stable.
- The headless summarization runs separately from the developer's interactive
  session so it does not consume or disturb that session's conversation.
