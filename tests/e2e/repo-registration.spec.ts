import { test, expect } from './electron-fixture';
import { assertA11y } from './axe-helper';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

// Test helper: create a real temp git repo
function createTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-e2e-'));
  execSync('git init', { cwd: dir, stdio: 'ignore' });
  return dir;
}

// Test helper: create a temp dir that is NOT a git repo
function createTempNonGitDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-e2e-nongit-'));
}

test.describe('Repository Registration', () => {
  let gitRepoPath: string;
  let nonGitPath: string;

  test.beforeAll(() => {
    gitRepoPath = createTempGitRepo();
    nonGitPath = createTempNonGitDir();
  });

  test.afterAll(() => {
    fs.rmSync(gitRepoPath, { recursive: true, force: true });
    fs.rmSync(nonGitPath, { recursive: true, force: true });
  });

  test('happy path — register a valid git repo and it appears in the list', async ({ page }) => {
    // Navigate to Repositories tab
    await page.getByRole('tab', { name: 'Repositories' }).click();

    // Click Add Repository button
    await page.getByRole('button', { name: /add repository/i }).click();

    // Dialog should be visible
    await expect(page.getByRole('dialog')).toBeVisible();

    // Fill in the path
    await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);

    // Submit
    await page.getByRole('button', { name: 'Register Repository', exact: true }).click();

    // Dialog should close
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // The folder name should appear in the repository list. Scope to the repo
    // list — the repo also appears (grouped) in the Workspaces tab tree.
    const repoName = path.basename(gitRepoPath);
    await expect(page.locator('.repo-list__item-name', { hasText: repoName })).toBeVisible();

    // Accessibility gate: the primary UI with a registered repo must have no
    // critical/serious WCAG 2.1 A/AA violations.
    await assertA11y(page);
  });

  test('a11y — repository tab and add-repository dialog have no WCAG violations', async ({ page }) => {
    await page.getByRole('tab', { name: 'Repositories' }).click();
    // Scan the base repositories view.
    await assertA11y(page);

    // Scan again with the modal dialog open (focus trap, labelling, form fields).
    await page.getByRole('button', { name: /add repository/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await assertA11y(page);
  });

  test('ALREADY_REGISTERED — duplicate path shows inline error', async ({ page }) => {
    await page.getByRole('tab', { name: 'Repositories' }).click();

    // Each test launches a fresh app with a throwaway DB, so register the path
    // once first to establish the duplicate.
    await page.getByRole('button', { name: /add repository/i }).click();
    await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
    await page.getByRole('button', { name: 'Register Repository', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // Try to register the same path again.
    await page.getByRole('button', { name: /add repository/i }).click();
    await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
    await page.getByRole('button', { name: 'Register Repository', exact: true }).click();

    // Should show an error about already registered
    await expect(page.getByRole('alert')).toContainText(/already/i);

    // Dialog stays open (don't close on error)
    await expect(page.getByRole('dialog')).toBeVisible();

    // Close the dialog
    await page.keyboard.press('Escape');
  });

  test('NOT_A_GIT_REPO — non-git path shows inline error', async ({ page }) => {
    await page.getByRole('tab', { name: 'Repositories' }).click();
    await page.getByRole('button', { name: /add repository/i }).click();

    await page.getByRole('textbox', { name: /path/i }).fill(nonGitPath);
    await page.getByRole('button', { name: 'Register Repository', exact: true }).click();

    // Should show error about git repository
    await expect(page.getByRole('alert')).toContainText(/git/i);

    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
  });
});
