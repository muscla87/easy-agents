import { test, expect } from './electron-fixture';
import { assertA11y } from './axe-helper';
import type { Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

let testRoot: string;
let gitRepoPath: string;

// A fresh git repo per test keeps branches/worktrees from leaking across tests.
// The app creates worktrees as a sibling of the repo (<repoParent>/.worktrees),
// so the repo lives inside its own unique root dir — removing the root cleans
// both the repo and its worktrees. Combined with the per-launch throwaway
// SQLite DB (EASY_AGENTS_TEST=1), every test starts from a clean slate.
test.beforeEach(() => {
  testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-ws-e2e-'));
  gitRepoPath = path.join(testRoot, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git commit --allow-empty -m "init"', {
    cwd: gitRepoPath,
    shell: true,
    stdio: 'ignore',
  });
});

test.afterEach(() => {
  fs.rmSync(testRoot, { recursive: true, force: true });
});

async function registerRepo(page: Page, repoPath: string): Promise<void> {
  await page.getByRole('tab', { name: 'Repositories' }).click();
  await page.getByRole('button', { name: 'Add repository', exact: true }).click();
  await page.getByRole('textbox', { name: /path/i }).fill(repoPath);
  await page.getByRole('button', { name: 'Register Repository', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
}

async function openNewWorkspaceDialog(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Workspaces' }).click();
  await page.getByRole('button', { name: /new workspace/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // Wait for the auto-generated name to populate before interacting, so a late
  // branchName:generate response can't clobber a typed override.
  await expect(page.getByRole('textbox', { name: /branch name/i })).not.toBeEmpty();
}

test.describe('Workspace Creation', () => {
  test('happy path — auto-name pre-filled, workspace created with status Started', async ({ page }) => {
    await registerRepo(page, gitRepoPath);

    // Scan the new-workspace dialog while open (focus, labelling, form input).
    await openNewWorkspaceDialog(page);
    await assertA11y(page);

    // Accept the auto-name and create.
    await page.getByRole('button', { name: /create/i }).click();

    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
    // Target the status badge specifically (the status picker added in US5 also
    // renders a "Started" <option>, so scope to the badge element).
    await expect(page.locator('.status-badge')).toHaveText('Started');

    // Accessibility gate: the workspaces tree with a created workspace.
    await assertA11y(page);
  });

  test('custom branch name override', async ({ page }) => {
    await registerRepo(page, gitRepoPath);
    await openNewWorkspaceDialog(page);

    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await nameInput.clear();
    await nameInput.fill('my-custom-branch');

    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    await expect(page.getByText('my-custom-branch')).toBeVisible();
  });

  test('BRANCH_ALREADY_EXISTS — duplicate branch name shows inline error', async ({ page }) => {
    await registerRepo(page, gitRepoPath);

    // Create a workspace first.
    await openNewWorkspaceDialog(page);
    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    await nameInput.clear();
    await nameInput.fill('duplicate-branch');
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // Try to create again with the same name.
    await openNewWorkspaceDialog(page);
    await nameInput.clear();
    await nameInput.fill('duplicate-branch');
    await page.getByRole('button', { name: /create/i }).click();

    // Friendly inline error shown, dialog stays open.
    await expect(page.getByRole('alert')).toContainText(/already exists/i);
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.keyboard.press('Escape');
  });
});
