import { test, expect } from './electron-fixture';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US4 E2E — diff panel auto-refresh (SC-004: within 5s of a file save).
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeAll(() => {
  // Nest the repo inside a unique root so its sibling .worktrees dir is cleaned.
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-diff-root-'));
  gitRepoPath = path.join(rootDir, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git config user.email t@e.com && git config user.name T', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
  fs.writeFileSync(path.join(gitRepoPath, 'README.md'), '# Test Repo\n');
  execSync('git add -A && git commit -m init', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

test('diff panel refreshes within 5s after a file is saved (SC-004)', async ({ page }) => {
  const branchName = `diff-refresh-${Date.now()}`;

  // Register repo
  await page.getByRole('tab', { name: 'Repositories' }).click();
  await page.getByRole('button', { name: /add repository/i }).click();
  await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
  await page.getByRole('button', { name: /register repository/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

  // Create workspace
  await page.getByRole('tab', { name: 'Workspaces' }).click();
  await page.getByRole('button', { name: /new workspace/i }).click();
  const nameInput = page.getByRole('textbox', { name: /branch name/i });
  await nameInput.clear();
  await nameInput.fill(branchName);
  await page.getByRole('button', { name: /create/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

  // Open the workspace and wait for the diff panel to mount (starts the watcher).
  await page.getByRole('listitem').first().click();
  await expect(page.getByRole('region', { name: /diff panel/i }).or(page.locator('.diff-panel'))).toBeVisible({ timeout: 10000 });

  // Modify a tracked file in the worktree.
  const worktreePath = path.join(rootDir, '.worktrees', branchName);
  const marker = `DIFF_MARKER_${Date.now()}`;
  // Give the watcher a moment to attach after the initial diff fetch.
  await page.waitForTimeout(500);
  fs.writeFileSync(path.join(worktreePath, 'README.md'), `# Test Repo\n${marker}\n`);

  // The change should appear in the diff panel within 5s (SC-004).
  await expect(page.locator('.diff-panel').getByText(marker)).toBeVisible({ timeout: 5000 });
});
