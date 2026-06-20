import React from 'react';
import type { WorkspaceStatus } from '../../../shared/types/entities.js';

interface StatusBadgeProps {
  status: WorkspaceStatus;
}

const STATUS_LABELS: Record<WorkspaceStatus, string> = {
  Started: 'Started',
  InProgress: 'In Progress',
  WaitingForReview: 'Waiting for Review',
  Merged: 'Merged',
};

const STATUS_CLASS: Record<WorkspaceStatus, string> = {
  Started: 'status-badge--started',
  InProgress: 'status-badge--in-progress',
  WaitingForReview: 'status-badge--waiting',
  Merged: 'status-badge--merged',
};

/**
 * A single color-coded status dot. The full label is exposed via `title` (and
 * announced to assistive tech through the adjacent status <select>, which owns
 * the accessible name), so this purely visual indicator is aria-hidden.
 */
export function StatusBadge({ status }: StatusBadgeProps): React.ReactElement {
  return (
    <span
      className={`status-badge ${STATUS_CLASS[status]}`}
      data-status={status}
      title={STATUS_LABELS[status]}
      aria-hidden="true"
    />
  );
}
