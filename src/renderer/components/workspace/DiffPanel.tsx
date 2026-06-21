import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  WorkspaceWithPR,
  DiffResult,
  DiffFile,
  DiffHunk,
  ReviewComment,
  DiffSide,
} from '@shared/types/entities.js';
import { formatLineRef } from '@shared/comments/line-ref.js';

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

interface RangeAnchor {
  rowKey: string;
  filePath: string;
  line: number;
  side: DiffSide;
  hunkIdx: number;
  displayOrder: number;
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
  const [selStart, setSelStart] = useState<RangeAnchor | null>(null);
  const [selEnd, setSelEnd] = useState<RangeAnchor | null>(null);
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

  useEffect(() => {
    setLoading(true);
    void loadDiff();
    void loadDrafts();
  }, [loadDiff, loadDrafts]);

  useEffect(() => {
    const unsub = window.api.diff.onChanged((payload) => {
      if (payload.workspaceId !== workspace.id) return;
      if (debounceRef.current !== null) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        setSelStart(null);
        setSelEnd(null);
        setCommentText('');
        void loadDiff();
      }, 500);
    });
    return () => {
      if (debounceRef.current !== null) clearTimeout(debounceRef.current);
      unsub();
    };
  }, [workspace.id, loadDiff]);

  function normalizedSel(): { start: RangeAnchor; end: RangeAnchor } | null {
    if (!selStart) return null;
    const e = selEnd ?? selStart;
    return selStart.displayOrder <= e.displayOrder
      ? { start: selStart, end: e }
      : { start: e, end: selStart };
  }

  const draftsFor = useCallback(
    (filePath: string, line: number, side: DiffSide): ReviewComment[] =>
      drafts.filter((c) => c.filePath === filePath && c.startLine === line && c.startSide === side),
    [drafts],
  );

  async function submitComment(): Promise<void> {
    if (commentText.trim() === '' || !selStart) return;
    const sel = normalizedSel()!;
    await window.api.comment.add({
      workspaceId: workspace.id,
      filePath: sel.start.filePath,
      startLine: sel.start.line,
      startSide: sel.start.side,
      endLine: sel.end.line,
      endSide: sel.end.side,
      text: commentText,
    });
    setCommentText('');
    setSelStart(null);
    setSelEnd(null);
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

  function renderLine(
    file: DiffFile,
    row: DiffRow,
    key: string,
    hunkIdx: number,
    displayOrder: number,
  ): React.ReactElement {
    const commentLine = commentLineFor(row);
    const canComment = commentLine !== null && row.kind !== 'header';
    const side: DiffSide = row.kind === 'del' ? 'old' : 'new';
    const lineDrafts = canComment ? draftsFor(file.path, commentLine, side) : [];
    const isActive = selStart !== null && selStart.rowKey === key;

    const sel = normalizedSel();
    const isInRange =
      sel !== null &&
      file.path === (selStart?.filePath ?? '') &&
      displayOrder >= sel.start.displayOrder &&
      displayOrder <= sel.end.displayOrder;

    const isRangeStart = selStart !== null && selStart.rowKey === key;

    const makeAnchor = (): RangeAnchor => ({
      rowKey: key,
      filePath: file.path,
      line: commentLine!,
      side,
      hunkIdx,
      displayOrder,
    });

    const handleClick = (shiftKey: boolean): void => {
      if (!canComment) return;
      if (shiftKey && selStart !== null) {
        if (selStart.filePath === file.path && selStart.hunkIdx === hunkIdx) {
          setSelEnd(makeAnchor());
        }
      } else {
        setSelStart(makeAnchor());
        setSelEnd(null);
        setCommentText('');
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
      if (!canComment) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelStart(null);
        setSelEnd(null);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (e.shiftKey && selStart !== null) {
          if (selStart.filePath === file.path && selStart.hunkIdx === hunkIdx) {
            setSelEnd(makeAnchor());
          }
        } else {
          setSelStart(makeAnchor());
          setSelEnd(null);
          setCommentText('');
        }
      }
    };

    const lineLabel = row.kind === 'del' ? `deleted line ${commentLine}` : `line ${commentLine}`;

    const baseStyle = rowColor(row.kind);
    const rowStyle: React.CSSProperties = isInRange
      ? {
          ...baseStyle,
          background: isRangeStart
            ? 'rgba(56,139,253,0.18)'
            : 'rgba(56,139,253,0.18)',
          borderLeft: isRangeStart ? '3px solid #388bfd' : baseStyle.borderLeft,
        }
      : baseStyle;

    return (
      <div key={key} className={`diff-panel__row diff-panel__row--${row.kind}`}>
        <div
          className="diff-panel__line"
          data-diff-side={canComment ? side : undefined}
          style={{
            display: 'flex',
            fontFamily: 'Menlo, Monaco, "Courier New", monospace',
            fontSize: 12,
            whiteSpace: 'pre-wrap',
            cursor: canComment ? 'pointer' : 'default',
            ...rowStyle,
          }}
          onClick={(e) => { handleClick(e.shiftKey); }}
          role={canComment ? 'button' : undefined}
          tabIndex={canComment ? 0 : undefined}
          aria-label={canComment ? `Add comment on ${file.path} ${lineLabel}` : undefined}
          onKeyDown={handleKeyDown}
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
          <div key={c.id} data-testid="comment-chip" className="diff-panel__comment" role="note" style={{ margin: '2px 0 2px 44px', padding: '4px 8px', background: 'rgba(56, 139, 253, 0.12)', borderLeft: '3px solid #388bfd', fontSize: 12 }}>
            <span style={{ fontWeight: 600, marginRight: 6 }}>{formatLineRef(c)}</span>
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
              placeholder={(() => {
                if (!selEnd) return 'Add a review comment…';
                const ns = normalizedSel()!;
                const startRef = formatLineRef({ startLine: ns.start.line, startSide: ns.start.side, endLine: ns.start.line, endSide: ns.start.side });
                return `Add range comment (${startRef}-L${ns.end.line})…`;
              })()}
              aria-label={`Comment text for ${file.path} ${lineLabel}`}
              autoFocus
              style={{ flex: 1 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitComment();
                } else if (e.key === 'Escape') {
                  setSelStart(null);
                  setSelEnd(null);
                }
              }}
            />
            <button type="button" onClick={() => { void submitComment(); }}>
              Add
            </button>
            <button type="button" onClick={() => { setSelStart(null); setSelEnd(null); setCommentText(''); }}>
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
                hunkToRows(hunk).map((row, ri) =>
                  renderLine(file, row, `${file.path}-${hi}-${ri}`, hi, hi * 1000 + ri),
                ),
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
