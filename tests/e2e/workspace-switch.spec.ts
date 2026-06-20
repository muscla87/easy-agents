import { test, expect } from './electron-fixture';
import type { Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US5 E2E — workspace switch performance (SC-002: < 2s) with two open
 * workspaces and active Claude sessions. The keep-alive PTY registry means
 * switching back does not respawn the session.
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeAll(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-switch-'));
  gitRepoPath = path.join(rootDir, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git config user.email t@e.com && git config user.name T && git commit --allow-empty -m init', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

async function registerRepo(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Repositories' }).click();
  await page.getByRole('button', { name: 'Add repository', exact: true }).click();
  await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
  await page.getByRole('button', { name: 'Register Repository', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  await page.getByRole('tab', { name: 'Workspaces' }).click();
}

async function createWorkspace(page: Page, branch: string): Promise<void> {
  await page.getByRole('button', { name: /new workspace/i }).click();
  const nameInput = page.getByRole('textbox', { name: /branch name/i });
  await expect(nameInput).not.toBeEmpty();
  await nameInput.clear();
  await nameInput.fill(branch);
  await page.getByRole('button', { name: /create/i }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
}

test('switching between two open workspaces completes in under 2s (SC-002)', async ({ page }) => {
  await registerRepo(page);
  const a = `switch-a-${Date.now()}`;
  const b = `switch-b-${Date.now()}`;
  await createWorkspace(page, a);
  await createWorkspace(page, b);

  // Open both so each has a live Claude session.
  await page.getByRole('listitem', { name: new RegExp(a) }).click();
  await expect(page.locator('.workspace-view__branch-label')).toHaveText(a, { timeout: 10000 });
  await page.getByRole('listitem', { name: new RegExp(b) }).click();
  await expect(page.locator('.workspace-view__branch-label')).toHaveText(b, { timeout: 10000 });

  // Measure switching back to A.
  const start = Date.now();
  await page.getByRole('listitem', { name: new RegExp(a) }).click();
  await expect(page.locator('.workspace-view__branch-label')).toHaveText(a, { timeout: 2000 });
  const elapsed = Date.now() - start;
  expect(elapsed).toBeLessThan(2000);
});
