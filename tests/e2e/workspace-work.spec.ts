import { test, expect } from './electron-fixture';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

let gitRepoPath: string;

test.beforeAll(() => {
  // Create a real git repo with some files for the file explorer tests
  gitRepoPath = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-work-e2e-'));
  execSync('git init && git commit --allow-empty -m "init"', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
  // Create some test files
  fs.mkdirSync(path.join(gitRepoPath, 'src'));
  fs.writeFileSync(path.join(gitRepoPath, 'src', 'index.ts'), 'export {};\n');
  fs.writeFileSync(path.join(gitRepoPath, 'README.md'), '# Test Repo\n');
  execSync('git add -A && git commit -m "add files"', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(gitRepoPath, { recursive: true, force: true });
});

test.describe('Workspace Work (US3)', () => {
  // Helper: register repo and create workspace (assumed to work from US1+US2)
  async function setupWorkspace(page: import('playwright').Page): Promise<string> {
    // Register repo
    await page.getByRole('tab', { name: 'Repositories' }).click();
    await page.getByRole('button', { name: /add repository/i }).click();
    await page.getByRole('textbox', { name: /path/i }).fill(gitRepoPath);
    await page.getByRole('button', { name: /register|add|confirm/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    // Create workspace
    await page.getByRole('tab', { name: 'Workspaces' }).click();
    await page.getByRole('button', { name: /new workspace/i }).click();
    const nameInput = page.getByRole('textbox', { name: /branch name/i });
    const branchName = `test-work-branch-${Date.now()}`;
    await nameInput.clear();
    await nameInput.fill(branchName);
    await page.getByRole('button', { name: /create/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });

    return branchName;
  }

  test('opening a workspace shows the terminal and file explorer', async ({ page }) => {
    await setupWorkspace(page);

    // Click on the workspace to open it
    await page.getByRole('listitem').first().click();

    // File explorer should be visible
    await expect(page.getByRole('tree')).toBeVisible({ timeout: 5000 });

    // Terminal panel should be visible
    await expect(page.locator('.xterm')).toBeVisible({ timeout: 10000 });
  });

  test('file explorer shows repository files and expands directories', async ({ page }) => {
    await setupWorkspace(page);
    await page.getByRole('listitem').first().click();

    // Wait for file explorer
    await expect(page.getByRole('tree')).toBeVisible({ timeout: 5000 });

    // README.md should appear at root
    await expect(page.getByText('README.md')).toBeVisible();

    // src directory should appear
    await expect(page.getByText('src')).toBeVisible();

    // Expand src directory
    await page.getByText('src').click();

    // index.ts should now be visible
    await expect(page.getByText('index.ts')).toBeVisible({ timeout: 3000 });
  });

  test('Open Terminal button opens a plain shell in the workspace', async ({ page }) => {
    await setupWorkspace(page);
    await page.getByRole('listitem').first().click();

    // Click "Open Terminal" button
    await page.getByRole('button', { name: /open terminal|plain shell|shell/i }).click();

    // A terminal (xterm instance) should be visible
    await expect(page.locator('.xterm')).toBeVisible({ timeout: 10000 });
  });

  test('setup banner shown when Claude Code is not available', async ({ electronApp, page }) => {
    // This test works by checking setup:check IPC result
    // The app already calls setup:check on load; if Claude is not found, SetupBanner appears
    // We check for the banner — in CI environments Claude may not be installed
    // If Claude IS installed, this test is skipped
    const isClaudeInstalled = await electronApp.evaluate(async ({ app }) => {
      try {
        const { execFileSync } = await import('child_process');
        execFileSync('claude', ['--version'], { timeout: 3000 });
        return true;
      } catch {
        return false;
      }
    });

    test.skip(isClaudeInstalled, 'Claude Code is installed — banner test skipped');

    // Banner should appear when Claude is not installed
    await expect(page.getByRole('alert')).toContainText(/claude|setup|install/i);
  });
});
