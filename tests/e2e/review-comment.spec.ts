import { test, expect } from './electron-fixture';
import { assertA11y } from './axe-helper';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US4 E2E — inline review comments and send-to-Claude (SC-003: comment block
 * reaches the session within 3s). The observable signal that the structured
 * block was injected and the comments archived is that the comment moves into
 * the Sent-comment history panel.
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeAll(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-review-root-'));
  gitRepoPath = path.join(rootDir, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git config user.email t@e.com && git config user.name T', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
  fs.writeFileSync(path.join(gitRepoPath, 'README.md'), '# Test Repo\nalpha\nbeta\ngamma\n');
  execSync('git add -A && git commit -m init', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

test('add an inline comment, send to Claude, and see it in history (SC-003)', async ({ page }) => {
  const branchName = `review-${Date.now()}`;

  // Register repo + create workspace.
  await page.getByRole('tab', { name: 'Repositories' }).click();
  await page.getByRole('button', { name: /add repository/i }).click();
  await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
  await page.getByRole('button', { name: /register repository/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

  await page.getByRole('tab', { name: 'Workspaces' }).click();
  await page.getByRole('button', { name: /new workspace/i }).click();
  const nameInput = page.getByRole('textbox', { name: /branch name/i });
  await nameInput.clear();
  await nameInput.fill(branchName);
  await page.getByRole('button', { name: /create/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

  // Open workspace; wait for diff panel.
  await page.getByRole('listitem').first().click();
  await expect(page.locator('.diff-panel')).toBeVisible({ timeout: 10000 });

  // Accessibility gate: the review UI (diff panel toolbar, file tree, terminal,
  // comment history) must have no critical/serious WCAG 2.1 A/AA violations.
  await assertA11y(page);

  // Create a change so there are diff lines to comment on.
  const worktreePath = path.join(rootDir, '.worktrees', branchName);
  await page.waitForTimeout(500);
  fs.writeFileSync(path.join(worktreePath, 'README.md'), '# Test Repo\nalpha\nBETA-CHANGED\ngamma\n');

  // A changed (added) line should appear.
  const changedLine = page.locator('.diff-panel').getByText('BETA-CHANGED');
  await expect(changedLine).toBeVisible({ timeout: 5000 });

  // Click the changed line to open the comment input, then add a comment.
  await changedLine.click();
  const commentInput = page.getByRole('textbox', { name: /comment text/i });
  await expect(commentInput).toBeVisible({ timeout: 3000 });
  await commentInput.fill('please revert this rename');
  await page.getByRole('button', { name: /^add$/i }).click();

  // Draft comment should appear.
  await expect(page.getByText('please revert this rename')).toBeVisible({ timeout: 3000 });

  // Send to Claude; the comment should land in the history panel within 3s.
  const start = Date.now();
  await page.getByRole('button', { name: /send to claude/i }).click();
  await expect(
    page.locator('.comment-history').getByText('please revert this rename'),
  ).toBeVisible({ timeout: 3000 });
  expect(Date.now() - start).toBeLessThan(3000);
});
