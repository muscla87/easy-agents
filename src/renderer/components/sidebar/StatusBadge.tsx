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

export function StatusBadge({ status }: StatusBadgeProps): React.ReactElement {
  return (
    <span
      className={`status-badge ${STATUS_CLASS[status]}`}
      aria-label={STATUS_LABELS[status]}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
