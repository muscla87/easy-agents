export type WorkspaceStatus = 'Started' | 'InProgress' | 'WaitingForReview' | 'Merged';
export type SessionType = 'Claude' | 'Plain';
export type PullRequestState = 'Open' | 'Merged' | 'Closed';
export type ReviewCommentStatus = 'Draft' | 'Sent';
export type DiffSide = 'old' | 'new';

export interface Repository {
  id: string;
  name: string;
  absolutePath: string;
  createdAt: string;
  lastAccessedAt: string;
}

export interface Workspace {
  id: string;
  repositoryId: string;
  branchName: string;
  worktreePath: string;
  baseBranch: string;
  status: WorkspaceStatus;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PullRequest {
  id: string;
  workspaceId: string;
  prNumber: number;
  title: string;
  url: string;
  state: PullRequestState;
  lastFetchedAt: string;
}

export interface ReviewComment {
  id: string;
  workspaceId: string;
  filePath: string;
  startLine: number;
  startSide: DiffSide;
  endLine: number;
  endSide: DiffSide;
  commentText: string;
  status: ReviewCommentStatus;
  createdAt: string;
  sentAt: string | null;
}

export interface SessionLog {
  id: string;
  workspaceId: string;
  sessionType: SessionType;
  startedAt: string;
  endedAt: string | null;
  logFilePath: string;
}

export interface WorkspaceWithPR extends Workspace {
  pullRequest: PullRequest | null;
  repositoryName: string;
}

export interface FileTreeNode {
  name: string;
  relativePath: string;
  type: 'file' | 'directory';
  childCount?: number;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;
}

export interface DiffFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}

export interface DiffResult {
  files: DiffFile[];
  totalAdditions: number;
  totalDeletions: number;
}

export interface SetupStatus {
  claudeCode: { installed: boolean; path: string | null };
  ghCli: { installed: boolean; authenticated: boolean };
  git: { installed: boolean; version: string | null };
}
