# Phase 0 Research: Auto-Generated Workspace Title

All Technical Context unknowns are resolved below. No open NEEDS CLARIFICATION
remain (the four spec clarifications + the performance budget are settled).

## R1. Where the workspace's task content lives (transcript source)

**Decision**: Read Claude Code's **structured JSONL session transcript**, located at
`~/.claude/projects/<encoded-cwd>/<session-uuid>.jsonl`, where `<encoded-cwd>` is the
workspace's `worktreePath` with each of `:` `\` `/` `.` replaced by `-`.

Verified on this machine:
- `C:\repos\easy-agents` → project dir `C--repos-easy-agents`.
- `C:\repos\.worktrees\kind-oxen` → `C--repos--worktrees-kind-oxen`.
- Main transcripts are **top-level** `*.jsonl` files in that dir, named by session
  UUID (e.g. `ffb14d88-…-….jsonl`).
- **Subagent** transcripts live under `<session-uuid>/subagents/*.jsonl` and MUST be
  excluded — we summarize the developer's main session only.

**Rationale**: The raw PTY `.log` (`.easy-agents-logs/<terminalId>.log`) is full of
ANSI escape codes and TUI redraw noise — poor summarizer input. The JSONL transcript
is clean, structured user/assistant turns. This matches the clarify decision.

**Locator algorithm**:
1. Encode `worktreePath` → slug.
2. In `~/.claude/projects/<slug>/`, list **top-level** `*.jsonl` only (skip
   subdirectories, so `subagents/` is ignored).
3. Choose the **most recently modified** file → the active session transcript.
4. None found → workspace has not started a real Claude task → no title (FR-010).

**Alternatives considered**:
- Parse the PTY `.log` — rejected (ANSI noise, lossy).
- First user prompt only — rejected at clarify (breaks US2 task tracking).
- Let headless `claude` inspect the worktree itself — rejected (non-deterministic,
  may start unrelated work, harder to bound cost).

**Risk**: the `~/.claude/projects` slug scheme is a Claude Code internal convention
that can change across CLI versions. **Mitigation**: the locator is best-effort; any
miss/throw falls back to the branch name (FR-009) and is logged, never fatal. One
integration test pins the current encoding so a CLI change is caught loudly.

## R2. Producing the title without an external API key (headless invocation)

**Decision**: Spawn the user's local Claude Code CLI headless:
`claude -p "<instruction>" --model haiku`, feeding the trimmed transcript text on
**stdin** (keeps large content off `argv`). Resolve the `claude` executable via the
same PATH lookup used for interactive sessions (`resolveExecutable('claude')` in
`pty-manager.ts`) so it works for `.exe`, `.cmd`, and packaged builds.

**Rationale**: `claude -p` (print/headless mode) uses the user's existing Claude Code
login — **no API key** (SC-002, FR-005). `--model haiku` satisfies the fast/cheap
requirement (FR-006). stdin avoids OS arg-length limits on long transcripts.

**Invocation details**:
- Use `child_process.spawn` (async, non-blocking) with a **30 s timeout**; on
  timeout/non-zero exit, abandon and keep the current title (FR-008, FR-009).
- This is a **separate, short-lived process** with its own session — it never
  attaches to or mutates the developer's interactive PTY session, and reads the
  transcript file read-only (FR-008).
- `.cmd`/`.bat` launchers on Windows are invoked through `cmd /c` exactly as
  `resolveCommand('claude')` already does.

**Alternatives considered**:
- Anthropic SDK with an API key — rejected (FR-005 forbids external keys).
- Reusing the interactive PTY session to ask for a title — rejected (pollutes the
  developer's conversation; violates FR-008).

## R3. Transcript trimming (bounding cost & latency)

**Decision**: From the JSONL, keep only `user` and `assistant` text content; drop
tool-call/tool-result payloads and system entries. Build the model input as: the
**first user message** (the original task) + the **most recent N turns** (tail),
truncated to a fixed character budget (≈8 KB) before sending on stdin.

**Rationale**: The first user turn anchors the task; the tail captures task drift for
US2 re-evaluation. A fixed budget keeps Haiku latency within the p95 ≤ 10 s goal and
avoids feeding huge transcripts.

**Alternatives considered**: whole transcript (slow, costly); first message only
(misses drift). Both rejected.

## R4. "Materially different in meaning" — churn guard

**Decision**: A **single churn-aware call**. The instruction includes the current
title (when one exists): *"Current title: '<X>'. Summarize the task below in ≤6 words
/ ≤50 chars. If '<X>' still accurately captures the task, reply with exactly '<X>'
unchanged; otherwise reply with a new title. Output only the title."* If the model
returns a string equal (after trim) to the current title → **no update**; otherwise
persist the new title and emit the update event.

**Rationale**: Implements the clarify decision ("ask the model to compare") in one
cheap Haiku call — no embeddings, no second round-trip, no string-similarity
heuristic blind to paraphrase. Stable meaning → identical echo → no churn (SC-003).

**Alternatives considered**: string/token similarity threshold (blind to paraphrase
vs. real change); embedding cosine distance (adds an embedding model/dep). Both
rejected at clarify.

## R5. Trigger & scheduling (debounce on activity)

**Decision**: A main-process **scheduler** subscribes to `ptyManager.onOutput`. For
each chunk it resolves the session via `getSession(terminalId)`; if the session
`type === 'claude'`, it (re)arms a per-workspace **8 s debounce timer**. When the
timer fires (output has settled), it runs one generation for that workspace. A
per-workspace "in-flight" guard prevents concurrent generations; activity during a
run re-arms the debounce instead of starting a second process.

**Rationale**: Mirrors the existing background **PR poller** (`pr-handlers.ts`) —
registered with `mainWindow`, runs off the UI path, emits a push event on change.
Debounce-on-activity (vs. timer or status-change) is the clarify decision and keeps
the title current as the task evolves without a call per message (FR-011).

**Lifecycle**: clear timers on `window-all-closed` (as the PR poller clears its
interval). Generation results persist to SQLite and survive restart (FR-003).

## R6. Persistence & display

**Decision**: Add a nullable `title` column to `workspaces` via a new numbered
migration `004-workspace-title.sql`, bundled by the existing
`import.meta.glob('./migrations/*.sql', { query: '?raw', eager: true })`. Surface it
through `Workspace.title` → `WorkspaceWithPR` → preload → store → `WorkspaceList.tsx`
beside the branch name. A new push event `workspace:titleUpdated` updates the store
live (mirrors `pr:updated`).

**Rationale**: Reuses the project's established migration → DAO → IPC → preload →
store → view chain and the proven asar-safe migration bundling (Constitution VI).

**Alternatives considered**: a separate `workspace_titles` table — rejected
(one-to-one with workspace; a column is simpler, no new abstraction per Principle I).
