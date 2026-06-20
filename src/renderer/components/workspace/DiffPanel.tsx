import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  WorkspaceWithPR,
  DiffResult,
  DiffFile,
  DiffHunk,
  ReviewComment,
} from '@shared/types/entities.js';

/**
 * DiffPanel (US4 / T063 + T064).
 *
 * Renders the workspace diff with an uncommitted / branch-diff mode toggle and
 * auto-refreshes (debounced 500ms) when the main process emits `diff:changed`.
 *
 * Note: rather than embed Monaco's DiffEditor — which needs full original +
 * modified file texts and web-worker wiring that is brittle in a packaged
 * Electron build — this renders the already-parsed unified hunks from
 * DiffResult directly. That keeps the build simple and makes the inline
 * per-line comment overlay (T064) straightforward.
 */

type DiffMode = 'uncommitted' | 'branch';

interface DiffPanelProps {
  workspace: WorkspaceWithPR;
  /** Bumped after comments are sent so the history panel can refresh. */
  onCommentsSent?: () => void;
}

interface DiffRow {
  kind: 'header' | 'context' | 'add' | 'del';
  text: string;
  /** Line number in the new file (null for deleted/header rows). */
  newLineNo: number | null;
  /** Line number in the old file (null for added/header rows). */
  oldLineNo: number | null;
}

function hunkToRows(hunk: DiffHunk): DiffRow[] {
  const rows: DiffRow[] = [];
  let newNo = hunk.newStart;
  let oldNo = hunk.oldStart;
  for (const raw of hunk.content.split('\n')) {
    if (raw === '') continue;
    if (raw.startsWith('@@')) {
      rows.push({ kind: 'header', text: raw, newLineNo: null, oldLineNo: null });
      continue;
    }
    const prefix = raw[0];
    const text = raw.slice(1);
    if (prefix === '+') {
      rows.push({ kind: 'add', text, newLineNo: newNo, oldLineNo: null });
      newNo += 1;
    } else if (prefix === '-') {
      rows.push({ kind: 'del', text, newLineNo: null, oldLineNo: oldNo });
      oldNo += 1;
    } else {
      rows.push({ kind: 'context', text, newLineNo: newNo, oldLineNo: oldNo });
      newNo += 1;
      oldNo += 1;
    }
  }
  return rows;
}

/**
 * The line number a comment on this row should reference: the new-file number
 * for added/context rows, or the old-file number for deleted rows. This is what
 * makes deleted lines commentable.
 */
function commentLineFor(row: DiffRow): number | null {
  return row.newLineNo ?? row.oldLineNo;
}

function rowColor(kind: DiffRow['kind']): React.CSSProperties {
  switch (kind) {
    case 'add':
      return { background: 'rgba(46, 160, 67, 0.18)' };
    case 'del':
      return { background: 'rgba(248, 81, 73, 0.18)' };
    case 'header':
      return { background: 'rgba(110, 118, 129, 0.2)', color: 'var(--text-secondary, #8b949e)' };
    default:
      return {};
  }
}

export function DiffPanel({ workspace, onCommentsSent }: DiffPanelProps): React.ReactElement {
  const [mode, setMode] = useState<DiffMode>('uncommitted');
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [drafts, setDrafts] = useState<ReviewComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Keyed by the unique row key so a deleted line and a new line that happen to
  // share a number don't both open the comment form.
  const [activeLine, setActiveLine] = useState<{ rowKey: string; filePath: string; lineNumber: number } | null>(null);
  const [commentText, setCommentText] = useState('');

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadDrafts = useCallback(async () => {
    const list = await window.api.comment.listDraft({ workspaceId: workspace.id });
    setDrafts(list);
  }, [workspace.id]);

  const loadDiff = useCallback(async () => {
    setError(null);
    try {
      const result =
        mode === 'uncommitted'
          ? await window.api.diff.getUncommitted({ workspaceId: workspace.id })
          : await window.api.diff.getBranchDiff({ workspaceId: workspace.id });
      setDiff(result);
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? 'Failed to load diff.');
    } finally {
      setLoading(false);
    }
  }, [workspace.id, mode]);

  // Initial + mode-change load.
  useEffect(() => {
    setLoading(true);
    void loadDiff();
    void loadDrafts();
  }, [loadDiff, loadDrafts]);

  // Auto-refresh on file changes (debounced 500ms).
  useEffect(() => {
    const unsub = window.api.diff.onChanged((payload) => {
      if (payload.workspaceId !== workspace.id) return;
      if (debounceRef.current !== null) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void loadDiff();
      }, 500);
    });
    return () => {
      if (debounceRef.current !== null) clearTimeout(debounceRef.current);
      unsub();
    };
  }, [workspace.id, loadDiff]);

  const draftsFor = useCallback(
    (filePath: string, lineNumber: number): ReviewComment[] =>
      drafts.filter((c) => c.filePath === filePath && c.lineNumber === lineNumber),
    [drafts],
  );

  async function submitComment(filePath: string, lineNumber: number): Promise<void> {
    if (commentText.trim() === '') return;
    await window.api.comment.add({ workspaceId: workspace.id, filePath, lineNumber, text: commentText });
    setCommentText('');
    setActiveLine(null);
    await loadDrafts();
  }

  async function deleteDraft(id: string): Promise<void> {
    await window.api.comment.delete({ id });
    await loadDrafts();
  }

  async function sendAll(): Promise<void> {
    setSending(true);
    setError(null);
    try {
      await window.api.comment.sendAll({ workspaceId: workspace.id });
      await loadDrafts();
      onCommentsSent?.();
    } catch (err) {
      const e = err as { message?: string };
      setError(e.message ?? 'Failed to send comments.');
    } finally {
      setSending(false);
    }
  }

  function renderLine(file: DiffFile, row: DiffRow, key: string): React.ReactElement {
    const commentLine = commentLineFor(row);
    const canComment = commentLine !== null && row.kind !== 'header';
    const lineDrafts = canComment ? draftsFor(file.path, commentLine) : [];
    const isActive = activeLine !== null && activeLine.rowKey === key;

    const openForm = (): void => {
      if (canComment) {
        setActiveLine({ rowKey: key, filePath: file.path, lineNumber: commentLine });
        setCommentText('');
      }
    };

    const lineLabel = row.kind === 'del' ? `deleted line ${commentLine}` : `line ${commentLine}`;

    return (
      <div key={key} className={`diff-panel__row diff-panel__row--${row.kind}`}>
        <div
          className="diff-panel__line"
          style={{
            display: 'flex',
            fontFamily: 'Menlo, Monaco, "Courier New", monospace',
            fontSize: 12,
            whiteSpace: 'pre-wrap',
            cursor: canComment ? 'pointer' : 'default',
            ...rowColor(row.kind),
          }}
          onClick={openForm}
          role={canComment ? 'button' : undefined}
          tabIndex={canComment ? 0 : undefined}
          aria-label={canComment ? `Add comment on ${file.path} ${lineLabel}` : undefined}
          onKeyDown={(e) => {
            if (canComment && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              openForm();
            }
          }}
        >
          <span
            className="diff-panel__lineno"
            aria-hidden="true"
            style={{ width: 44, flexShrink: 0, textAlign: 'right', paddingRight: 8, color: 'var(--text-secondary, #8b949e)', userSelect: 'none' }}
          >
            {row.newLineNo ?? row.oldLineNo ?? ''}
          </span>
          <span className="diff-panel__linetext" style={{ flex: 1 }}>
            {row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : ' '}
            {row.text}
          </span>
        </div>

        {lineDrafts.map((c) => (
          <div key={c.id} className="diff-panel__comment" role="note" style={{ margin: '2px 0 2px 44px', padding: '4px 8px', background: 'rgba(56, 139, 253, 0.12)', borderLeft: '3px solid #388bfd', fontSize: 12 }}>
            <span>{c.commentText}</span>
            <button
              type="button"
              className="diff-panel__comment-delete"
              onClick={() => { void deleteDraft(c.id); }}
              aria-label={`Delete comment: ${c.commentText}`}
              style={{ marginLeft: 8 }}
            >
              Delete
            </button>
          </div>
        ))}

        {isActive && (
          <div className="diff-panel__comment-form" style={{ margin: '2px 0 6px 44px', display: 'flex', gap: 4 }}>
            <input
              type="text"
              className="diff-panel__comment-input"
              value={commentText}
              onChange={(e) => { setCommentText(e.target.value); }}
              placeholder="Add a review comment…"
              aria-label={`Comment text for ${file.path} ${lineLabel}`}
              autoFocus
              style={{ flex: 1 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitComment(file.path, commentLine!);
                } else if (e.key === 'Escape') {
                  setActiveLine(null);
                }
              }}
            />
            <button type="button" onClick={() => { void submitComment(file.path, commentLine!); }}>
              Add
            </button>
            <button type="button" onClick={() => { setActiveLine(null); }}>
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  }

  const draftCount = drafts.length;

  return (
    <div className="diff-panel" aria-label="Diff panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div
        className="diff-panel__toolbar"
        role="toolbar"
        aria-label="Diff controls"
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderBottom: '1px solid var(--border-color, #333)', flexShrink: 0 }}
      >
        <div role="group" aria-label="Diff mode">
          <button
            type="button"
            aria-pressed={mode === 'uncommitted'}
            className={`diff-panel__mode${mode === 'uncommitted' ? ' diff-panel__mode--active' : ''}`}
            onClick={() => { setMode('uncommitted'); }}
          >
            Uncommitted
          </button>
          <button
            type="button"
            aria-pressed={mode === 'branch'}
            className={`diff-panel__mode${mode === 'branch' ? ' diff-panel__mode--active' : ''}`}
            onClick={() => { setMode('branch'); }}
          >
            Branch diff
          </button>
        </div>
        <button
          type="button"
          className="diff-panel__send"
          disabled={draftCount === 0 || sending}
          onClick={() => { void sendAll(); }}
          style={{ marginLeft: 'auto' }}
        >
          {sending ? 'Sending…' : `Send to Claude${draftCount > 0 ? ` (${draftCount})` : ''}`}
        </button>
      </div>

      <div className="diff-panel__body" style={{ flex: 1, overflow: 'auto' }} aria-live="polite">
        {error !== null && (
          <div role="alert" className="diff-panel__error" style={{ padding: 8, color: '#f85149' }}>
            {error}
          </div>
        )}
        {loading && diff === null && <div className="diff-panel__loading" style={{ padding: 8 }}>Loading diff…</div>}
        {diff !== null && diff.files.length === 0 && !loading && (
          <div className="diff-panel__empty" style={{ padding: 8, color: 'var(--text-secondary, #8b949e)' }}>
            No changes to show.
          </div>
        )}
        {diff !== null &&
          diff.files.map((file) => (
            <div key={file.path} className="diff-panel__file">
              <div
                className="diff-panel__file-header"
                style={{ position: 'sticky', top: 0, padding: '4px 8px', background: 'var(--bg-secondary, #161b22)', borderBottom: '1px solid var(--border-color, #333)', fontWeight: 600, fontSize: 12 }}
              >
                {file.path}{' '}
                <span style={{ color: '#3fb950' }}>+{file.additions}</span>{' '}
                <span style={{ color: '#f85149' }}>-{file.deletions}</span>{' '}
                <span style={{ color: 'var(--text-secondary, #8b949e)' }}>({file.status})</span>
              </div>
              {file.hunks.map((hunk, hi) =>
                hunkToRows(hunk).map((row, ri) => renderLine(file, row, `${file.path}-${hi}-${ri}`)),
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
