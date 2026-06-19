import { contextBridge, ipcRenderer } from 'electron';
import type {
  RepoRegisterArgs, RepoRegisterResult,
  RepoRenameArgs, RepoRenameResult,
  RepoRemoveArgs,
  RepoListResult,
  WorkspaceCreateArgs, WorkspaceCreateResult,
  WorkspaceListResult,
  WorkspaceSetStatusArgs, WorkspaceSetStatusResult,
  WorkspaceGetPendingChangesArgs, WorkspaceGetPendingChangesResult,
  WorkspaceDeleteArgs,
  TerminalStartArgs, TerminalStartResult,
  TerminalInputArgs,
  TerminalResizeArgs,
  TerminalGetHistoryArgs, TerminalGetHistoryResult,
  TerminalKillArgs,
  DiffGetUncommittedArgs, DiffGetUncommittedResult,
  DiffGetBranchDiffArgs, DiffGetBranchDiffResult,
  CommentAddArgs, CommentAddResult,
  CommentListDraftArgs, CommentListDraftResult,
  CommentListArchivedArgs, CommentListArchivedResult,
  CommentSendAllArgs, CommentSendAllResult,
  CommentDeleteArgs,
  PrFetchArgs, PrFetchResult,
  SetupCheckResult,
  BranchNameGenerateArgs, BranchNameGenerateResult,
  FsListDirectoryArgs, FsListDirectoryResult,
  TerminalOutputEvent,
  TerminalExitEvent,
  DiffChangedEvent,
  PrUpdatedEvent,
  SetupStatusChangedEvent,
} from '../shared/types/index.js';

type EventHandler<T> = (payload: T) => void;

const api = {
  // ── Repository ────────────────────────────────────────────────────────────
  repo: {
    register: (args: RepoRegisterArgs): Promise<RepoRegisterResult> =>
      ipcRenderer.invoke('repo:register', args),
    list: (): Promise<RepoListResult> =>
      ipcRenderer.invoke('repo:list'),
    rename: (args: RepoRenameArgs): Promise<RepoRenameResult> =>
      ipcRenderer.invoke('repo:rename', args),
    remove: (args: RepoRemoveArgs): Promise<void> =>
      ipcRenderer.invoke('repo:remove', args),
  },

  // ── Workspace ─────────────────────────────────────────────────────────────
  workspace: {
    create: (args: WorkspaceCreateArgs): Promise<WorkspaceCreateResult> =>
      ipcRenderer.invoke('workspace:create', args),
    list: (): Promise<WorkspaceListResult> =>
      ipcRenderer.invoke('workspace:list'),
    setStatus: (args: WorkspaceSetStatusArgs): Promise<WorkspaceSetStatusResult> =>
      ipcRenderer.invoke('workspace:setStatus', args),
    getPendingChangesCount: (args: WorkspaceGetPendingChangesArgs): Promise<WorkspaceGetPendingChangesResult> =>
      ipcRenderer.invoke('workspace:getPendingChangesCount', args),
    delete: (args: WorkspaceDeleteArgs): Promise<void> =>
      ipcRenderer.invoke('workspace:delete', args),
  },

  // ── Terminal ──────────────────────────────────────────────────────────────
  terminal: {
    start: (args: TerminalStartArgs): Promise<TerminalStartResult> =>
      ipcRenderer.invoke('terminal:start', args),
    input: (args: TerminalInputArgs): Promise<void> =>
      ipcRenderer.invoke('terminal:input', args),
    resize: (args: TerminalResizeArgs): Promise<void> =>
      ipcRenderer.invoke('terminal:resize', args),
    getHistory: (args: TerminalGetHistoryArgs): Promise<TerminalGetHistoryResult> =>
      ipcRenderer.invoke('terminal:getHistory', args),
    kill: (args: TerminalKillArgs): Promise<void> =>
      ipcRenderer.invoke('terminal:kill', args),
    onOutput: (handler: EventHandler<TerminalOutputEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: TerminalOutputEvent) => handler(payload);
      ipcRenderer.on('terminal:output', listener);
      return () => ipcRenderer.removeListener('terminal:output', listener);
    },
    onExit: (handler: EventHandler<TerminalExitEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: TerminalExitEvent) => handler(payload);
      ipcRenderer.on('terminal:exit', listener);
      return () => ipcRenderer.removeListener('terminal:exit', listener);
    },
  },

  // ── Diff ──────────────────────────────────────────────────────────────────
  diff: {
    getUncommitted: (args: DiffGetUncommittedArgs): Promise<DiffGetUncommittedResult> =>
      ipcRenderer.invoke('diff:getUncommitted', args),
    getBranchDiff: (args: DiffGetBranchDiffArgs): Promise<DiffGetBranchDiffResult> =>
      ipcRenderer.invoke('diff:getBranchDiff', args),
    onChanged: (handler: EventHandler<DiffChangedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: DiffChangedEvent) => handler(payload);
      ipcRenderer.on('diff:changed', listener);
      return () => ipcRenderer.removeListener('diff:changed', listener);
    },
  },

  // ── Comments ──────────────────────────────────────────────────────────────
  comment: {
    add: (args: CommentAddArgs): Promise<CommentAddResult> =>
      ipcRenderer.invoke('comment:add', args),
    listDraft: (args: CommentListDraftArgs): Promise<CommentListDraftResult> =>
      ipcRenderer.invoke('comment:listDraft', args),
    listArchived: (args: CommentListArchivedArgs): Promise<CommentListArchivedResult> =>
      ipcRenderer.invoke('comment:listArchived', args),
    sendAll: (args: CommentSendAllArgs): Promise<CommentSendAllResult> =>
      ipcRenderer.invoke('comment:sendAll', args),
    delete: (args: CommentDeleteArgs): Promise<void> =>
      ipcRenderer.invoke('comment:delete', args),
  },

  // ── Pull Requests ─────────────────────────────────────────────────────────
  pr: {
    fetch: (args: PrFetchArgs): Promise<PrFetchResult> =>
      ipcRenderer.invoke('pr:fetch', args),
    onUpdated: (handler: EventHandler<PrUpdatedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: PrUpdatedEvent) => handler(payload);
      ipcRenderer.on('pr:updated', listener);
      return () => ipcRenderer.removeListener('pr:updated', listener);
    },
  },

  // ── Setup ─────────────────────────────────────────────────────────────────
  setup: {
    check: (): Promise<SetupCheckResult> =>
      ipcRenderer.invoke('setup:check'),
    onStatusChanged: (handler: EventHandler<SetupStatusChangedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: SetupStatusChangedEvent) => handler(payload);
      ipcRenderer.on('setup:statusChanged', listener);
      return () => ipcRenderer.removeListener('setup:statusChanged', listener);
    },
  },

  // ── Utilities ─────────────────────────────────────────────────────────────
  branchName: {
    generate: (args: BranchNameGenerateArgs): Promise<BranchNameGenerateResult> =>
      ipcRenderer.invoke('branchName:generate', args),
  },

  fs: {
    listDirectory: (args: FsListDirectoryArgs): Promise<FsListDirectoryResult> =>
      ipcRenderer.invoke('fs:listDirectory', args),
  },
};

contextBridge.exposeInMainWorld('api', api);

export type Api = typeof api;
