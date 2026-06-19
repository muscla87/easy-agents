import { ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
import * as workspaceDao from '../storage/workspace-dao.js';
import * as repoDao from '../storage/repository-dao.js';
import * as pullRequestDao from '../storage/pull-request-dao.js';
import { generateBranchName } from '../git/branch-name-generator.js';
import type {
  IpcError,
  WorkspaceCreateArgs,
  WorkspaceCreateResult,
  WorkspaceListResult,
  WorkspaceSetStatusArgs,
  WorkspaceSetStatusResult,
  WorkspaceGetPendingChangesArgs,
  WorkspaceGetPendingChangesResult,
  WorkspaceDeleteArgs,
  BranchNameGenerateArgs,
  BranchNameGenerateResult,
} from '../../shared/types/index.js';

function ipcError(code: string, message: string, detail?: unknown): IpcError {
  return { code, message, detail };
}

export async function handleWorkspaceCreate(args: WorkspaceCreateArgs): Promise<WorkspaceCreateResult> {
  // 1. Find repo
  const repos = repoDao.list();
  const repo = repos.find((r) => r.id === args.repositoryId);
  if (!repo) {
    throw ipcError('REPO_NOT_FOUND', `Repository not found: ${args.repositoryId}`);
  }

  // 2. Check branch doesn't already exist
  const branchListOutput = execFileSync('git', ['branch', '--list', args.branchName], {
    cwd: repo.absolutePath,
    encoding: 'utf8',
  });
  if (branchListOutput.trim() !== '') {
    throw ipcError('BRANCH_ALREADY_EXISTS', `Branch already exists: ${args.branchName}`);
  }

  // 3. Get current HEAD branch as baseBranch
  const baseBranch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: repo.absolutePath,
    encoding: 'utf8',
  }).trim();

  // 4. Create worktree
  const worktreePath = path.join(repo.absolutePath, '..', '.worktrees', args.branchName);
  try {
    execFileSync('git', ['worktree', 'add', worktreePath, '-b', args.branchName], {
      cwd: repo.absolutePath,
      encoding: 'utf8',
    });
  } catch (err) {
    throw ipcError('WORKTREE_CREATE_FAILED', `Failed to create worktree for branch: ${args.branchName}`, err);
  }

  // 5. Insert workspace in DB
  return workspaceDao.insert({
    repositoryId: args.repositoryId,
    branchName: args.branchName,
    worktreePath,
    baseBranch,
  });
}

export async function handleWorkspaceList(): Promise<WorkspaceListResult> {
  const workspaces = workspaceDao.list();
  const repos = repoDao.list();

  return workspaces.map((ws) => {
    const repo = repos.find((r) => r.id === ws.repositoryId);
    let pullRequest = null;
    try {
      pullRequest = pullRequestDao.findByWorkspaceId(ws.id);
    } catch {
      // pull_requests table may not have data yet
    }
    return {
      ...ws,
      pullRequest,
      repositoryName: repo?.name ?? '',
    };
  });
}

export async function handleWorkspaceSetStatus(args: WorkspaceSetStatusArgs): Promise<WorkspaceSetStatusResult> {
  const existing = workspaceDao.findById(args.id);
  if (!existing) {
    throw ipcError('NOT_FOUND', `Workspace not found: ${args.id}`);
  }
  const updated = workspaceDao.setStatus(args.id, args.status);
  if (!updated) {
    throw ipcError('NOT_FOUND', `Workspace not found after update: ${args.id}`);
  }
  return updated;
}

export async function handleWorkspaceGetPendingChanges(
  args: WorkspaceGetPendingChangesArgs,
): Promise<WorkspaceGetPendingChangesResult> {
  const workspace = workspaceDao.findById(args.id);
  if (!workspace) {
    throw ipcError('NOT_FOUND', `Workspace not found: ${args.id}`);
  }

  const output = execFileSync('git', ['status', '--porcelain'], {
    cwd: workspace.worktreePath,
    encoding: 'utf8',
  });

  const lines = output.split('\n').filter((l) => l.trim().length > 0);
  return { count: lines.length };
}

export async function handleWorkspaceDelete(args: WorkspaceDeleteArgs): Promise<void> {
  const workspace = workspaceDao.findById(args.id);
  if (!workspace) {
    throw ipcError('NOT_FOUND', `Workspace not found: ${args.id}`);
  }

  if (!args.force) {
    let pendingCount = 0;
    try {
      const output = execFileSync('git', ['status', '--porcelain'], {
        cwd: workspace.worktreePath,
        encoding: 'utf8',
      });
      pendingCount = output.split('\n').filter((l) => l.trim().length > 0).length;
    } catch {
      // If worktree path doesn't exist, treat as 0 pending changes
    }
    if (pendingCount > 0) {
      throw ipcError('PENDING_CHANGES', `Workspace has ${pendingCount} pending changes. Use force=true to delete anyway.`);
    }
  }

  // Remove git worktree
  try {
    const repos = repoDao.list();
    const repo = repos.find((r) => r.id === workspace.repositoryId);
    if (repo) {
      execFileSync('git', ['worktree', 'remove', '--force', workspace.worktreePath], {
        cwd: repo.absolutePath,
        encoding: 'utf8',
      });
    } else if (fs.existsSync(workspace.worktreePath)) {
      fs.rmSync(workspace.worktreePath, { recursive: true, force: true });
    }
  } catch {
    // If worktree removal fails, try rmSync as fallback
    if (fs.existsSync(workspace.worktreePath)) {
      fs.rmSync(workspace.worktreePath, { recursive: true, force: true });
    }
  }

  workspaceDao.deleteWorkspace(args.id);
}

export async function handleBranchNameGenerate(args: BranchNameGenerateArgs): Promise<BranchNameGenerateResult> {
  const repos = repoDao.list();
  const repo = repos.find((r) => r.id === args.repositoryId);
  if (!repo) {
    throw ipcError('REPO_NOT_FOUND', `Repository not found: ${args.repositoryId}`);
  }
  const name = generateBranchName(repo.absolutePath);
  return { name };
}

export function registerWorkspaceHandlers(): void {
  ipcMain.handle('workspace:create', (_event, args: WorkspaceCreateArgs) =>
    handleWorkspaceCreate(args),
  );
  ipcMain.handle('workspace:list', () => handleWorkspaceList());
  ipcMain.handle('workspace:setStatus', (_event, args: WorkspaceSetStatusArgs) =>
    handleWorkspaceSetStatus(args),
  );
  ipcMain.handle('workspace:getPendingChanges', (_event, args: WorkspaceGetPendingChangesArgs) =>
    handleWorkspaceGetPendingChanges(args),
  );
  ipcMain.handle('workspace:delete', (_event, args: WorkspaceDeleteArgs) =>
    handleWorkspaceDelete(args),
  );
  ipcMain.handle('branchName:generate', (_event, args: BranchNameGenerateArgs) =>
    handleBranchNameGenerate(args),
  );
}
