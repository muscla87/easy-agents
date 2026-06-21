import type {
  Repository,
  Workspace,
  WorkspaceWithPR,
  WorkspaceStatus,
  PullRequest,
  ReviewComment,
  DiffResult,
  FileTreeNode,
  SetupStatus,
  DiffSide,
} from './entities';

// IPC Error shape — all handlers reject with this
export interface IpcError {
  code: string;
  message: string;
  detail?: unknown;
}

// ── Repository IPC ──────────────────────────────────────────────────────────

export interface RepoRegisterArgs { path: string }
export type RepoRegisterResult = Repository;

export interface RepoRenameArgs { id: string; name: string }
export type RepoRenameResult = Repository;

export interface RepoRemoveArgs { id: string }
export type RepoRemoveResult = void;

export type RepoListResult = Repository[];

// ── Workspace IPC ───────────────────────────────────────────────────────────

export interface WorkspaceCreateArgs { repositoryId: string; branchName: string }
export type WorkspaceCreateResult = Workspace;

export type WorkspaceListResult = WorkspaceWithPR[];

export interface WorkspaceSetStatusArgs { id: string; status: WorkspaceStatus }
export type WorkspaceSetStatusResult = Workspace;

export interface WorkspaceGetPendingChangesArgs { id: string }
export type WorkspaceGetPendingChangesResult = { count: number };

export interface WorkspaceDeleteArgs { id: string; force: boolean }
export type WorkspaceDeleteResult = void;

// ── Terminal IPC ────────────────────────────────────────────────────────────

export interface TerminalStartArgs { workspaceId: string; type: 'claude' | 'plain' }
export type TerminalStartResult = { terminalId: string };

export interface TerminalInputArgs { terminalId: string; data: string }
export type TerminalInputResult = void;

export interface TerminalResizeArgs { terminalId: string; cols: number; rows: number }
export type TerminalResizeResult = void;

export interface TerminalGetHistoryArgs { workspaceId: string }
export type TerminalGetHistoryResult = { content: string | null };

export interface TerminalKillArgs { terminalId: string }
export type TerminalKillResult = void;

// ── Diff IPC ────────────────────────────────────────────────────────────────

export interface DiffGetUncommittedArgs { workspaceId: string }
export type DiffGetUncommittedResult = DiffResult;

export interface DiffGetBranchDiffArgs { workspaceId: string }
export type DiffGetBranchDiffResult = DiffResult;

// ── Comment IPC ─────────────────────────────────────────────────────────────

export interface CommentAddArgs {
  workspaceId: string;
  filePath: string;
  startLine: number;
  startSide: DiffSide;
  endLine: number;
  endSide: DiffSide;
  text: string;
}
export type CommentAddResult = ReviewComment;

export interface CommentListDraftArgs { workspaceId: string }
export type CommentListDraftResult = ReviewComment[];

export interface CommentListArchivedArgs { workspaceId: string }
export type CommentListArchivedResult = ReviewComment[];

export interface CommentSendAllArgs { workspaceId: string }
export type CommentSendAllResult = { commentCount: number };

export interface CommentDeleteArgs { id: string }
export type CommentDeleteResult = void;

// ── Pull Request IPC ────────────────────────────────────────────────────────

export interface PrFetchArgs { workspaceId: string }
export type PrFetchResult = PullRequest | null;

// ── Settings IPC ────────────────────────────────────────────────────────────

export interface SettingsGetArgs { key: string }
export type SettingsGetResult = string | null;

export interface SettingsSetArgs { key: string; value: string }
export type SettingsSetResult = void;

// ── Dialog IPC ──────────────────────────────────────────────────────────────

export type DialogPickFolderResult = string | null;

// ── Setup IPC ───────────────────────────────────────────────────────────────

export type SetupCheckResult = SetupStatus;

// ── Utility IPC ─────────────────────────────────────────────────────────────

export interface BranchNameGenerateArgs { repositoryId: string }
export type BranchNameGenerateResult = { name: string };

export interface FsListDirectoryArgs { worktreePath: string; relativePath: string }
export type FsListDirectoryResult = FileTreeNode[];

// ── Push Event Payloads ─────────────────────────────────────────────────────

export interface WorkspaceTitleUpdatedEvent { workspaceId: string; title: string }
export interface TerminalOutputEvent { terminalId: string; data: string }
export interface TerminalExitEvent {
  terminalId: string;
  workspaceId: string;
  exitCode: number | null;
  sessionType: 'claude' | 'plain';
}
export interface DiffChangedEvent { workspaceId: string }
export interface PrUpdatedEvent { workspaceId: string; pullRequest: PullRequest | null }
export interface SetupStatusChangedEvent {
  claudeCode: { installed: boolean };
  ghCli: { installed: boolean; authenticated: boolean };
}
