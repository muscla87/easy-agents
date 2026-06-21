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
  SettingsGetArgs, SettingsGetResult,
  SettingsSetArgs,
  DialogPickFolderResult,
  SetupCheckResult,
  BranchNameGenerateArgs, BranchNameGenerateResult,
  FsListDirectoryArgs, FsListDirectoryResult,
  TerminalOutputEvent,
  TerminalExitEvent,
  DiffChangedEvent,
  PrUpdatedEvent,
  SetupStatusChangedEvent,
  WorkspaceTitleUpdatedEvent,
} from '../shared/types/index.js';

type EventHandler<T> = (payload: T) => void;

type IpcEnvelope<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string; detail?: unknown } };

/**
 * Invokes an IPC channel and unwraps the {@link IpcEnvelope} returned by the
 * main-process `handle` wrapper. A failed result is re-thrown as an Error that
 * carries the original `code` and `detail`, so renderer code can branch on
 * `err.code` (Electron would otherwise collapse a thrown error object to the
 * string "[object Object]").
 */
async function invoke<T>(channel: string, args?: unknown): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, args)) as IpcEnvelope<T> | T;
  if (res !== null && typeof res === 'object' && 'ok' in res) {
    if (res.ok) return res.value;
    // Electron's contextBridge reconstructs a thrown Error in the renderer world
    // and strips non-standard own properties (`.code`, `.detail`), leaving only
    // `message`/`stack`. Rejecting with a plain object instead preserves all
    // fields across the bridge. The shape matches the `IpcError` interface so
    // renderer code can branch on `err.code` and still read `err.message`.
    throw { code: res.error.code, message: res.error.message, detail: res.error.detail };
  }
  return res;
}

const api = {
  // ── Repository ────────────────────────────────────────────────────────────
  repo: {
    register: (args: RepoRegisterArgs): Promise<RepoRegisterResult> =>
      invoke('repo:register', args),
    list: (): Promise<RepoListResult> =>
      invoke('repo:list'),
    rename: (args: RepoRenameArgs): Promise<RepoRenameResult> =>
      invoke('repo:rename', args),
    remove: (args: RepoRemoveArgs): Promise<void> =>
      invoke('repo:remove', args),
  },

  // ── Workspace ─────────────────────────────────────────────────────────────
  workspace: {
    create: (args: WorkspaceCreateArgs): Promise<WorkspaceCreateResult> =>
      invoke('workspace:create', args),
    list: (): Promise<WorkspaceListResult> =>
      invoke('workspace:list'),
    setStatus: (args: WorkspaceSetStatusArgs): Promise<WorkspaceSetStatusResult> =>
      invoke('workspace:setStatus', args),
    getPendingChangesCount: (args: WorkspaceGetPendingChangesArgs): Promise<WorkspaceGetPendingChangesResult> =>
      invoke('workspace:getPendingChangesCount', args),
    delete: (args: WorkspaceDeleteArgs): Promise<void> =>
      invoke('workspace:delete', args),
    onTitleUpdated: (handler: EventHandler<WorkspaceTitleUpdatedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: WorkspaceTitleUpdatedEvent) => handler(payload);
      ipcRenderer.on('workspace:titleUpdated', listener);
      return () => ipcRenderer.removeListener('workspace:titleUpdated', listener);
    },
  },

  // ── Terminal ──────────────────────────────────────────────────────────────
  terminal: {
    start: (args: TerminalStartArgs): Promise<TerminalStartResult> =>
      invoke('terminal:start', args),
    input: (args: TerminalInputArgs): Promise<void> =>
      invoke('terminal:input', args),
    resize: (args: TerminalResizeArgs): Promise<void> =>
      invoke('terminal:resize', args),
    getHistory: (args: TerminalGetHistoryArgs): Promise<TerminalGetHistoryResult> =>
      invoke('terminal:getHistory', args),
    kill: (args: TerminalKillArgs): Promise<void> =>
      invoke('terminal:kill', args),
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
      invoke('diff:getUncommitted', args),
    getBranchDiff: (args: DiffGetBranchDiffArgs): Promise<DiffGetBranchDiffResult> =>
      invoke('diff:getBranchDiff', args),
    onChanged: (handler: EventHandler<DiffChangedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: DiffChangedEvent) => handler(payload);
      ipcRenderer.on('diff:changed', listener);
      return () => ipcRenderer.removeListener('diff:changed', listener);
    },
  },

  // ── Comments ──────────────────────────────────────────────────────────────
  comment: {
    add: (args: CommentAddArgs): Promise<CommentAddResult> =>
      invoke('comment:add', args),
    listDraft: (args: CommentListDraftArgs): Promise<CommentListDraftResult> =>
      invoke('comment:listDraft', args),
    listArchived: (args: CommentListArchivedArgs): Promise<CommentListArchivedResult> =>
      invoke('comment:listArchived', args),
    sendAll: (args: CommentSendAllArgs): Promise<CommentSendAllResult> =>
      invoke('comment:sendAll', args),
    delete: (args: CommentDeleteArgs): Promise<void> =>
      invoke('comment:delete', args),
  },

  // ── Pull Requests ─────────────────────────────────────────────────────────
  pr: {
    fetch: (args: PrFetchArgs): Promise<PrFetchResult> =>
      invoke('pr:fetch', args),
    onUpdated: (handler: EventHandler<PrUpdatedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: PrUpdatedEvent) => handler(payload);
      ipcRenderer.on('pr:updated', listener);
      return () => ipcRenderer.removeListener('pr:updated', listener);
    },
  },

  // ── Setup ─────────────────────────────────────────────────────────────────
  setup: {
    check: (): Promise<SetupCheckResult> =>
      invoke('setup:check'),
    onStatusChanged: (handler: EventHandler<SetupStatusChangedEvent>): (() => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: SetupStatusChangedEvent) => handler(payload);
      ipcRenderer.on('setup:statusChanged', listener);
      return () => ipcRenderer.removeListener('setup:statusChanged', listener);
    },
  },

  // ── Utilities ─────────────────────────────────────────────────────────────
  branchName: {
    generate: (args: BranchNameGenerateArgs): Promise<BranchNameGenerateResult> =>
      invoke('branchName:generate', args),
  },

  fs: {
    listDirectory: (args: FsListDirectoryArgs): Promise<FsListDirectoryResult> =>
      invoke('fs:listDirectory', args),
  },

  // ── Settings ──────────────────────────────────────────────────────────────
  settings: {
    get: (args: SettingsGetArgs): Promise<SettingsGetResult> =>
      invoke('settings:get', args),
    set: (args: SettingsSetArgs): Promise<void> =>
      invoke('settings:set', args),
  },

  // ── Dialog ────────────────────────────────────────────────────────────────
  dialog: {
    pickFolder: (): Promise<DialogPickFolderResult> =>
      invoke('dialog:pickFolder'),
  },
};

contextBridge.exposeInMainWorld('api', api);

export type Api = typeof api;
