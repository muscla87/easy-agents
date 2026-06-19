import { test, expect } from './electron-fixture';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

let gitRepoPath: string;

test.beforeAll(() => {
  gitRepoPath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-ws-e2e-'));
  execSync('git init && git commit --allow-empty -m "init"', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(gitRepoPath, { recursive: true, force: true });
});

test.describe('Workspace Creation', () => {
  // Helper: register repo (assumed to work from US1)
  async function registerRepo(page: import('playwright').Page, repoPath: string) {
    await page.getByRole('tab', { name: 'Repositories' }).click();
    await page.getByRole('button', { name: /add repository/i }).click();
    await page.getByRole('textbox', { name: /path/i }).fill(repoPath);
    await page.getByRole('button', { name: /register|add|confirm/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  }

  test('happy path — auto-name pre-filled, workspace created with status Started', async ({ page }) => {
    await registerRepo(page, gitRepoPath);

    // Switch to Workspaces tab
    await page.getByRole('tab', { name: 'Workspaces' }).click();

    // Click New Workspace
    await page.getByRole('button', { name: /new workspace/i }).click();

    // Dialog opens with a pre-filled name
    await expect(page.getByRole('dialog')).toBeVisible();
    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await expect(nameInput).not.toBeEmpty();

    // Accept the auto-name and create
    await page.getByRole('button', { name: /create/i }).click();

    // Dialog closes
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // Workspace appears in list with "Started" status
    await expect(page.getByText(/started/i)).toBeVisible();
  });

  test('custom branch name override', async ({ page }) => {
    await page.getByRole('tab', { name: 'Workspaces' }).click();
    await page.getByRole('button', { name: /new workspace/i }).click();

    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await nameInput.clear();
    await nameInput.fill('my-custom-branch');

    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    await expect(page.getByText('my-custom-branch')).toBeVisible();
  });

  test('BRANCH_ALREADY_EXISTS — duplicate branch name shows inline error', async ({ page }) => {
    // Create a workspace first
    await page.getByRole('tab', { name: 'Workspaces' }).click();
    await page.getByRole('button', { name: /new workspace/i }).click();

    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await nameInput.clear();
    await nameInput.fill('duplicate-branch');
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // Try to create again with the same name
    await page.getByRole('button', { name: /new workspace/i }).click();
    await nameInput.clear();
    await nameInput.fill('duplicate-branch');
    await page.getByRole('button', { name: /create/i }).click();

    // Error shown, dialog stays open
    await expect(page.getByRole('alert')).toContainText(/already exists|already|exists/i);
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.keyboard.press('Escape');
  });
});
