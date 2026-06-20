import { test, expect } from './electron-fixture';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

// SC: a brand-new user can go from zero to a running Claude session in under a
// minute. This test drives the full onboarding flow through the real UI —
// register a repo, create a workspace, open the Claude terminal — and asserts
// the whole thing completes in under 60 seconds.
const ONBOARDING_BUDGET_MS = 60_000;

let testRoot: string;
let gitRepoPath: string;

// The app creates worktrees as a sibling of the repo (<repoParent>/.worktrees),
// so the repo lives inside its own unique root dir; removing the root cleans up
// both the repo and any worktrees it spawned. Combined with the per-launch
// throwaway SQLite DB (EASY_AGENTS_TEST=1), the flow starts from a clean slate.
test.beforeAll(() => {
  testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-onboarding-e2e-'));
  gitRepoPath = path.join(testRoot, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git commit --allow-empty -m "init"', {
    cwd: gitRepoPath,
    shell: true,
    stdio: 'ignore',
  });
});

test.afterAll(() => {
  fs.rmSync(testRoot, { recursive: true, force: true });
});

test.describe('Onboarding performance (SC)', () => {
  test('zero to running Claude terminal in under 60 seconds', async ({ page }) => {
    const start = Date.now();

    // 1) Register the repository.
    await page.getByRole('tab', { name: 'Repositories' }).click();
    await page.getByRole('button', { name: /add repository/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
    await page.getByRole('button', { name: 'Register Repository', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // 2) Create a workspace (accept the auto-generated branch name).
    await page.getByRole('tab', { name: 'Workspaces' }).click();
    await page.getByRole('button', { name: /new workspace/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // Wait for the auto-name to populate before submitting.
    await expect(page.getByRole('textbox', { name: /branch name/i })).not.toBeEmpty();
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // 3) Open the workspace and wait for the Claude terminal to render.
    await page.getByRole('listitem').first().click();
    await expect(page.locator('.xterm').first()).toBeVisible({ timeout: 30_000 });

    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(ONBOARDING_BUDGET_MS);
  });
});
