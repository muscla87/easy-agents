import fs from 'fs';
import path from 'path';
import { handle } from './registry.js';
import * as repoDao from '../storage/repository-dao.js';
import * as workspaceDao from '../storage/workspace-dao.js';
import type {
  IpcError,
  RepoRegisterArgs,
  RepoRenameArgs,
  RepoRemoveArgs,
  RepoListResult,
} from '../../shared/types/index.js';
import type { Repository } from '../../shared/types/entities.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handleRepoRegister(args: RepoRegisterArgs): Promise<Repository> {
  const resolvedPath = path.resolve(args.path);

  if (!fs.existsSync(resolvedPath)) {
    throw ipcError('INVALID_PATH', `Path does not exist: ${resolvedPath}`);
  }

  if (!fs.existsSync(path.join(resolvedPath, '.git'))) {
    throw ipcError('NOT_A_GIT_REPO', `Path is not a Git repository: ${resolvedPath}`);
  }

  const existing = repoDao.findByPath(resolvedPath);
  if (existing !== null) {
    throw ipcError('ALREADY_REGISTERED', `Repository already registered: ${resolvedPath}`);
  }

  const name = path.basename(resolvedPath);
  return repoDao.insert({ name, absolutePath: resolvedPath });
}

export async function handleRepoList(): Promise<RepoListResult> {
  return repoDao.list();
}

export async function handleRepoRename(args: RepoRenameArgs): Promise<Repository> {
  const updated = repoDao.rename(args.id, args.name);
  if (updated === null) {
    throw ipcError('NOT_FOUND', `Repository not found: ${args.id}`);
  }
  return updated;
}

export async function handleRepoRemove(args: RepoRemoveArgs): Promise<void> {
  const repos = repoDao.list();
  const exists = repos.some((r) => r.id === args.id);
  if (!exists) {
    throw ipcError('NOT_FOUND', `Repository not found: ${args.id}`);
  }

  // Block deletion while the repository still owns workspaces — the user must
  // delete those workspaces first. Mirrors the UI guard so it can't be bypassed.
  const hasWorkspaces = workspaceDao.list().some((w) => w.repositoryId === args.id);
  if (hasWorkspaces) {
    throw ipcError(
      'HAS_WORKSPACES',
      'Cannot delete a repository that still has workspaces. Delete its workspaces first.',
    );
  }

  repoDao.remove(args.id);
}

export function registerRepoHandlers(): void {
  handle('repo:register', (_event, args: RepoRegisterArgs) =>
    handleRepoRegister(args),
  );
  handle('repo:list', () => handleRepoList());
  handle('repo:rename', (_event, args: RepoRenameArgs) =>
    handleRepoRename(args),
  );
  handle('repo:remove', (_event, args: RepoRemoveArgs) =>
    handleRepoRemove(args),
  );
}
