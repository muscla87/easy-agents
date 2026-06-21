# Feature Specification: Multi-Line Review Comments

**Feature Branch**: `002-multiline-comments`

**Created**: 2026-06-21

**Status**: Draft

**Input**: User description: "Select multiple lines during review comments — allow selecting multiple consecutive lines in the diff review panel when adding a review comment, so one comment can apply to a line range instead of a single line. Single-line commenting must keep working. Persist the start and end line, show the range on the comment chip and in the comment history, and include the line range in the structured context sent to the Claude session."

## Clarifications

### Session 2026-06-21

- Q: How should a reviewer select a multi-line range in the diff panel? → A: Click the start line, then Shift-click the end line to extend the range; a plain single click still creates a single-line comment (GitHub-style).
- Q: How should a range's line reference be persisted/expressed when it spans mixed added/deleted/context line types? → A: Allow a range over any contiguous displayed rows; persist start line, end line, and the side (old vs new file) each endpoint refers to, so the reference is unambiguous on reload and in the Claude context.
- Q: What happens to an in-progress (unsubmitted) range selection when the diff auto-refreshes? → A: Clear the in-progress selection (same as cancel); the reviewer re-selects against the fresh diff.
- Q: May a range span across a hunk boundary (covering undisplayed lines), or must it stay within one hunk? → A: Single hunk only; start and end must be within the same hunk and a selection cannot cross the @@ header / hunk gap.
- Q: Can a reviewer adjust an existing draft comment's range, or must they delete and recreate it? → A: Delete and recreate; there is no in-place range-editing affordance (matches existing comment behavior).
- Q: What measurable responsiveness target governs range selection and comment submission? → A: UI feedback within 250ms (p95) for a typical diff.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Comment on a Range of Lines (Priority: P1)

A developer reviewing a workspace diff wants to leave a single comment that refers
to several consecutive changed lines (e.g. a whole function body or a multi-line
block) rather than being forced to attach the comment to just one line. They select
the first and last line of the range and write one comment that applies to the
entire span.

**Why this priority**: This is the entire feature. A reviewer's feedback is often
about a block of code, not a single line; forcing one-line-only comments makes the
feedback ambiguous about which lines it addresses.

**Independent Test**: Make a multi-line change in a workspace, open the diff panel,
select a start line and an end line, submit one comment, and confirm the comment is
recorded once against the line range (start–end) and displayed spanning that range.

**Acceptance Scenarios**:

1. **Given** the diff panel shows changed lines, **When** the user selects a start
   line and then a later end line within the same file and submits a comment,
   **Then** a single comment is recorded against that file with the selected start
   and end line numbers.
2. **Given** a range comment exists, **When** the diff panel renders, **Then** the
   comment is displayed once and visibly associated with the full selected range
   (e.g. anchored at the range and labelled with the start–end line numbers).
3. **Given** the user selects an end line that is earlier than the start line,
   **When** they submit, **Then** the range is normalized so the lower line number
   is treated as the start and the higher as the end.
4. **Given** a range has been selected but not yet submitted, **When** the user
   cancels, **Then** the selection is cleared and no comment is recorded.

---

### User Story 2 - Single-Line Commenting Still Works (Priority: P1)

A developer leaves a comment on exactly one line, exactly as they do today, without
having to perform any range-selection step.

**Why this priority**: Multi-line support must not regress the existing, most common
workflow. A single-line comment is the degenerate case of a range (start == end) and
must remain a first-class, low-friction action.

**Independent Test**: Click a single changed line, submit a comment, and confirm it
is recorded and displayed against that one line with no range affordance shown.

**Acceptance Scenarios**:

1. **Given** the diff panel is open, **When** the user activates a single line and
   submits a comment without selecting a second line, **Then** the comment is
   recorded against that single line (start equals end).
2. **Given** a single-line comment exists, **When** it is displayed, **Then** it
   reads as a single-line comment (one line number, no range), consistent with the
   pre-existing presentation.
3. **Given** existing comments created before this feature, **When** they are
   loaded, **Then** they continue to display and send correctly as single-line
   comments.

---

### User Story 3 - Range Shown in History and Sent to Claude (Priority: P2)

A developer sends review comments to the Claude session and later reviews the
archived comment history. Both the structured context delivered to Claude and the
history entry must convey the exact line range each comment covers.

**Why this priority**: The value of a range comment is lost if downstream consumers
(Claude and the history view) collapse it back to a single line. This makes the
feedback actionable and auditable, but depends on US1 existing first.

**Independent Test**: Create a range comment, send it to Claude, and confirm the
injected context names the file with the start–end range; then open the comment
history and confirm the archived entry shows the same range.

**Acceptance Scenarios**:

1. **Given** a draft range comment, **When** the user sends comments to Claude,
   **Then** the structured context identifies the comment's file and its start–end
   line range.
2. **Given** a sent range comment, **When** the user opens the comment history,
   **Then** the archived entry shows the file and the start–end range.
3. **Given** a mix of single-line and range comments are sent together, **When**
   the context is delivered, **Then** each comment shows its own correct line
   reference (a single line for single-line comments, a range for range comments).

---

### Edge Cases

- What happens when a selected range spans across two different files in the diff?
  (Out of scope — a comment range is constrained to a single file; a selection that
  crosses files is not permitted.)
- What happens when the range includes a mix of added, removed, and context lines?
  → Permitted: a range covers every displayed row between the start and end
  (inclusive), whatever their type, as long as they fall within one hunk.
- How is the range presented when one or more lines in the middle of the range are
  unchanged context lines? → The full inclusive span (including any middle context
  lines) is shown as covered by the one comment; no lines within the span are
  excluded.
- What happens when a range selection would cross a hunk boundary (the @@ header or
  the collapsed gap between hunks)? → Not permitted; the range is constrained to a
  single hunk.
- What happens when the underlying file changes (diff auto-refreshes) while a range
  is mid-selection but not yet submitted? → The in-progress selection is cleared
  (same as cancel) and the reviewer re-selects against the refreshed diff.
- What happens when a range's start or end refers to a deleted line (old-file line
  number) versus an added/context line (new-file line number)? → Each endpoint is
  persisted with the side (old vs new file) it refers to, so the reference is
  unambiguous; a range may freely span deleted, added, and context rows.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to attach a single review comment to a contiguous
  range of lines within one file in the diff panel, identified by a start line and
  an end line.
- **FR-002**: Users MUST be able to attach a review comment to a single line with no
  additional selection step; a single-line comment is represented as a range whose
  start and end line are equal.
- **FR-003**: The system MUST persist each comment's start line and end line so the
  range survives application restarts and is available to the comment history.
- **FR-004**: The system MUST normalize a range so the smaller line number is the
  start and the larger is the end, regardless of selection order.
- **FR-005**: A comment range MUST be constrained to a single file; the system MUST
  NOT allow a single comment to span lines from more than one file.
- **FR-006**: The diff panel MUST visually associate a range comment with the full
  span of lines it covers and MUST label it with its start–end line numbers (a
  single-line comment displays one line number).
- **FR-007**: The structured context sent to the Claude session MUST identify each
  comment's file and line reference, using a range (start–end) for range comments
  and a single line number for single-line comments.
- **FR-008**: The comment history (archived comments) MUST display each comment's
  file and line reference using the same range/single-line representation.
- **FR-009**: Review comments created before this feature (single line only) MUST
  continue to load, display, send, and archive correctly.
- **FR-010**: Users MUST be able to cancel an in-progress range selection before
  submitting, clearing the selection without recording a comment.
- **FR-011**: Range selection MUST use the interaction: click the start line, then
  Shift-click the end line to extend the range. A plain single click (no Shift)
  MUST continue to create a single-line comment with no range-selection step. The
  selection MUST also be operable via keyboard (e.g. Shift+Arrow) to satisfy
  accessibility requirements.
- **FR-012**: A range MAY span any contiguous displayed diff rows (added, deleted,
  and context lines). The system MUST persist, for each endpoint, both the line
  number and the side it refers to (old file for deleted lines, new file for
  added/context lines) so the reference is unambiguous on reload, in the diff
  display, and in the structured context sent to Claude.
- **FR-013**: If the diff auto-refreshes while a range selection is in progress and
  not yet submitted, the system MUST clear the in-progress selection (equivalent to
  cancel) and record no comment.
- **FR-014**: A range MUST be constrained to a single hunk; the system MUST NOT
  allow a range whose start and end fall in different hunks or that crosses a hunk
  header / collapsed gap. The covered span is every displayed row between start and
  end inclusive, regardless of line type (added, deleted, or context).
- **FR-015**: The system is NOT required to support editing an existing comment's
  range in place; a reviewer changes a range by deleting the comment and creating a
  new one, consistent with the existing delete-only comment behavior.

### Key Entities

- **ReviewComment**: An inline annotation on a diff; linked to a workspace and a
  single file. Extended from a single line number to a line **range** with a start
  line and an end line (equal for single-line comments). Each endpoint also carries
  the **side** it refers to — old file (deleted lines) or new file (added/context
  lines) — so a range that spans mixed line types is unambiguous. Retains comment
  text and sent/archived status. The range (with sides) is the reference used both
  for in-diff display and for the structured context delivered to the Claude
  session.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A reviewer can attach one comment to a multi-line block in no more
  steps than: select start line, select end line, type comment, submit.
- **SC-002**: 100% of existing single-line comments continue to display and send
  correctly after the feature ships (no data migration loss).
- **SC-003**: For every range comment, the line reference shown in the diff, in the
  comment history, and in the context sent to Claude is identical and matches the
  user's selection.
- **SC-004**: A reviewer can distinguish at a glance whether a comment applies to
  one line or a range, without opening or editing the comment.
- **SC-005**: Range selection (including Shift-click extension) and comment
  submission reflect in the UI within 250ms (p95) for a typical workspace diff.

## Assumptions

- A comment range covers contiguous lines as presented within a single hunk of the
  diff view; the user selects a start and an end line and the comment applies to that
  inclusive span. A range cannot cross a hunk boundary.
- Range selection is constrained to a single file in the diff; cross-file ranges are
  out of scope.
- The existing "send to Claude" and comment-archival behavior (sent comments leave
  the active diff and move to history) is unchanged except for carrying the range.
- Line references follow the existing diff convention where added/context lines use
  the new-file line number and deleted lines use the old-file line number; a range
  is expressed in the same terms as today's single-line comments, and each endpoint
  additionally records which side (old vs new file) it refers to.
- No change to where or how comments are stored beyond extending the line reference
  from a single number to a start/end pair, each tagged with its side.
