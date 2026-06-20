import { test, expect } from './electron-fixture';
import type { Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US5 E2E — scale (SC-005): with 10 workspaces, selecting one keeps UI input
 * latency under 500ms. Selection highlight is pure renderer state, so it is a
 * good proxy for input responsiveness independent of background session/diff
 * loading.
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeAll(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-scale-'));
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

test('UI stays responsive (< 500ms select latency) with 10 workspaces', async ({ page }) => {
  test.setTimeout(120000);
  await registerRepo(page);

  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: /new workspace/i }).click();
    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await expect(nameInput).not.toBeEmpty();
    await nameInput.clear();
    await nameInput.fill(`scale-${i}-${Date.now()}`);
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  }

  await expect(page.getByRole('listitem')).toHaveCount(10);

  // Selecting a workspace must reflect in the UI (aria-selected) within 500ms.
  const target = page.getByRole('listitem').nth(7);
  const start = Date.now();
  await target.click();
  await expect(target).toHaveAttribute('aria-selected', 'true', { timeout: 500 });
  const elapsed = Date.now() - start;
  expect(elapsed).toBeLessThan(500);
});
