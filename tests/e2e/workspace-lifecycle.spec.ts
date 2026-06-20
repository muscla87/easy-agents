import { test, expect } from './electron-fixture';
import { assertA11y } from './axe-helper';
import type { Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US5 E2E — workspace lifecycle (T068): status change, PR placeholder, and the
 * delete safeguard for uncommitted changes.
 *
 * Restart persistence (SC for status surviving relaunch) is covered by the
 * integration test, since the E2E app uses a throwaway DB per launch.
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeEach(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-life-'));
  gitRepoPath = path.join(rootDir, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git config user.email t@e.com && git config user.name T && git commit --allow-empty -m init', {
    cwd: gitRepoPath,
    shell: true,
    stdio: 'ignore',
  });
});

test.afterEach(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

async function createWorkspace(page: Page, branchName: string): Promise<void> {
  await page.getByRole('tab', { name: 'Repositories' }).click();
  await page.getByRole('button', { name: 'Add repository', exact: true }).click();
  await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
  await page.getByRole('button', { name: 'Register Repository', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

  await page.getByRole('tab', { name: 'Workspaces' }).click();
  await page.getByRole('button', { name: /new workspace/i }).click();
  const nameInput = page.getByRole('textbox', { name: /branch name/i });
  await expect(nameInput).not.toBeEmpty();
  await nameInput.clear();
  await nameInput.fill(branchName);
  await page.getByRole('button', { name: /create/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
}

test('status change is reflected in the badge', async ({ page }) => {
  await createWorkspace(page, `life-status-${Date.now()}`);

  // The status is shown as a color-coded icon; the full label lives in `title`.
  await expect(page.locator('.status-badge')).toHaveAttribute('title', 'Started');

  // Accessibility gate: workspaces tree with the status badge and status
  // picker (combobox) rendered.
  await assertA11y(page);

  await page.getByRole('combobox', { name: /change status/i }).selectOption('WaitingForReview');

  await expect(page.locator('.status-badge')).toHaveAttribute('title', 'Waiting for Review');
});

test('PR area shows a "set up gh CLI" hint when no PR data is available', async ({ page }) => {
  await createWorkspace(page, `life-pr-${Date.now()}`);
  // The test repo has no GitHub remote, so gh cannot return PR data.
  await expect(page.getByText(/set up gh cli/i)).toBeVisible({ timeout: 10000 });
});

test('deleting a workspace with no changes removes it', async ({ page }) => {
  const branch = `life-del-clean-${Date.now()}`;
  await createWorkspace(page, branch);

  await page.getByRole('button', { name: `Delete workspace ${branch}` }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Workspace', exact: true }).click();

  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('deleting a workspace with uncommitted changes warns, and cancel keeps it', async ({ page }) => {
  const branch = `life-del-dirty-${Date.now()}`;
  await createWorkspace(page, branch);

  // Create an uncommitted change in the worktree.
  const worktreePath = path.join(rootDir, '.worktrees', branch);
  fs.writeFileSync(path.join(worktreePath, 'scratch.txt'), 'work in progress\n');

  await page.getByRole('button', { name: `Delete workspace ${branch}` }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  // Warning must state the count of changed files.
  await expect(page.getByText(/1 file with uncommitted changes/i)).toBeVisible({ timeout: 5000 });

  // Cancel keeps the workspace.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(1);

  // Confirm deletion this time.
  await page.getByRole('button', { name: `Delete workspace ${branch}` }).click();
  await expect(page.getByText(/1 file with uncommitted changes/i)).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: 'Delete Workspace', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('listitem')).toHaveCount(0);
});
