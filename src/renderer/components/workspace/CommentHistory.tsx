import React, { useEffect, useState } from 'react';
import type { WorkspaceWithPR, ReviewComment } from '@shared/types/entities.js';
import { errorMessage } from '../../lib/ipc-error.js';
import { formatLineRef } from '@shared/comments/line-ref.js';

/**
 * CommentHistory (US4 / T065). Lists the archived (Sent) review comments for a
 * workspace, newest first. Reloads when `refreshKey` changes (bumped by the
 * DiffPanel after a successful "Send to Claude").
 */

interface CommentHistoryProps {
  workspace: WorkspaceWithPR;
  refreshKey: number;
}

export function CommentHistory({ workspace, refreshKey }: CommentHistoryProps): React.ReactElement {
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    window.api.comment
      .listArchived({ workspaceId: workspace.id })
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.id, refreshKey]);

  return (
    <div className="comment-history" aria-label="Sent comment history" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div
        className="comment-history__header"
        style={{ padding: '4px 8px', borderBottom: '1px solid var(--border-color, #333)', fontWeight: 600, fontSize: 12, flexShrink: 0 }}
      >
        Sent comments ({comments.length})
      </div>
      <div className="comment-history__body" style={{ flex: 1, overflow: 'auto' }}>
        {error !== null && (
          <div role="alert" style={{ padding: 8, color: '#f85149' }}>{error}</div>
        )}
        {comments.length === 0 && error === null && (
          <div className="comment-history__empty" style={{ padding: 8, color: 'var(--text-secondary, #8b949e)', fontSize: 12 }}>
            No comments sent yet.
          </div>
        )}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {comments.map((c) => (
            <li key={c.id} className="comment-history__item" style={{ padding: '6px 8px', borderBottom: '1px solid var(--border-color, #222)', fontSize: 12 }}>
              <div className="comment-history__location" style={{ color: 'var(--text-secondary, #8b949e)', fontFamily: 'Menlo, Monaco, monospace' }}>
                {c.filePath}:{formatLineRef(c)}
              </div>
              <div className="comment-history__text">{c.commentText}</div>
              {c.sentAt !== null && (
                <div className="comment-history__time" style={{ color: 'var(--text-secondary, #6e7681)', fontSize: 11 }}>
                  {new Date(c.sentAt).toLocaleString()}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
