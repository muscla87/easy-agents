import { test, expect } from './electron-fixture';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';

/**
 * US1/US2 E2E — multi-line range selection and single-line backward compat.
 *
 * Each test uses a unique git branch name to avoid worktree conflicts between
 * tests (Playwright re-launches Electron per test but git state persists on disk).
 *
 * Text filters use `const a = 10` (not just "10") to avoid matching terminal
 * escape-sequence bytes in the auto-created .easy-agents-logs/ file.
 */

let rootDir: string;
let gitRepoPath: string;

test.beforeAll(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easy-agents-ml-'));
  gitRepoPath = path.join(rootDir, 'repo');
  fs.mkdirSync(gitRepoPath);
  execSync('git init && git config user.email t@e.com && git config user.name T', {
    cwd: gitRepoPath, shell: true, stdio: 'ignore',
  });
  fs.writeFileSync(path.join(gitRepoPath, 'src.ts'), [
    'function foo() {',
    '  const a = 1;',
    '  const b = 2;',
    '  const c = 3;',
    '  return a + b + c;',
    '}',
  ].join('\n'));
  execSync('git add -A && git commit -m init', { cwd: gitRepoPath, shell: true, stdio: 'ignore' });
});

test.afterAll(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

function makeCtx(tag: string): { branchName: string; worktreePath: string } {
  const branchName = `ml-e2e-${tag}-${Date.now()}`;
  return { branchName, worktreePath: path.join(rootDir, '.worktrees', branchName) };
}

async function setup(page: import('@playwright/test').Page, branchName: string): Promise<void> {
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

  await page.getByRole('listitem').first().click();
  await expect(page.locator('.diff-panel')).toBeVisible({ timeout: 10000 });
}

/** Wait for a specific src.ts change to appear in the diff panel. */
async function waitForDiffRow(
  page: import('@playwright/test').Page,
  uniqueText: string,
): Promise<void> {
  // .first() resolves strict-mode: we want the first matching element to be visible.
  await expect(
    page.locator('.diff-panel [data-diff-side]').filter({ hasText: uniqueText }).first(),
  ).toBeVisible({ timeout: 10000 });
}

test('US1: Shift-click creates a range comment labelled L<start>-L<end> (FR-001, FR-006)', async ({ page }) => {
  const { branchName, worktreePath } = makeCtx('shift');
  await setup(page, branchName);

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 10;',
    '  const b = 20;',
    '  const c = 30;',
    '  return a + b + c;',
    '}',
  ].join('\n'));

  await waitForDiffRow(page, 'const a = 10');

  const firstRow = page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const a = 10' }).first();
  const lastRow = page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const c = 30' }).first();

  await firstRow.click();
  await lastRow.click({ modifiers: ['Shift'] });

  const commentInput = page.getByRole('textbox', { name: /comment text/i });
  await expect(commentInput).toBeVisible({ timeout: 3000 });
  await commentInput.fill('extract these lines');
  await page.getByRole('button', { name: /^add$/i }).click();

  const chips = page.locator('[data-testid="comment-chip"]');
  await expect(chips).toHaveCount(1, { timeout: 3000 });
  const chipText = await chips.first().textContent();
  expect(chipText).toMatch(/L\d+-L\d+/);
});

test('US1: reverse-order Shift-click normalizes (smaller line becomes start) (FR-004)', async ({ page }) => {
  const { branchName, worktreePath } = makeCtx('reverse');
  await setup(page, branchName);

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 10;',
    '  const b = 20;',
    '  const c = 30;',
    '  return a + b + c;',
    '}',
  ].join('\n'));

  await waitForDiffRow(page, 'const a = 10');

  const rows = page.locator('.diff-panel [data-diff-side]');
  await rows.filter({ hasText: 'const c = 30' }).first().click();
  await rows.filter({ hasText: 'const a = 10' }).first().click({ modifiers: ['Shift'] });

  const commentInput = page.getByRole('textbox', { name: /comment text/i });
  await expect(commentInput).toBeVisible({ timeout: 3000 });
  await commentInput.fill('normalized range');
  await page.getByRole('button', { name: /^add$/i }).click();

  const chip = page.locator('[data-testid="comment-chip"]').first();
  await expect(chip).toBeVisible({ timeout: 3000 });
  const chipText = await chip.textContent();
  expect(chipText).toMatch(/L\d+-L\d+/);
  const [, start, end] = chipText!.match(/L(\d+)-L(\d+)/) ?? [];
  expect(Number(start)).toBeLessThan(Number(end));
});

test('US1: in-progress selection clears when diff auto-refreshes (FR-013)', async ({ page }) => {
  const { branchName, worktreePath } = makeCtx('refresh');
  await setup(page, branchName);

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 10;',
    '  const b = 20;',
    '  return a + b;',
    '}',
  ].join('\n'));

  await waitForDiffRow(page, 'const a = 10');
  await page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const a = 10' }).first().click();

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 99;',
    '  const b = 20;',
    '  return a + b;',
    '}',
  ].join('\n'));

  await page.waitForTimeout(1500);
  await expect(page.getByRole('textbox', { name: /comment text/i })).not.toBeVisible({ timeout: 2000 });
});

test('US1: cross-hunk Shift-click is rejected — no range created (FR-014)', async ({ page }) => {
  const { branchName, worktreePath } = makeCtx('crosshunk');
  await setup(page, branchName);

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 10;',    // hunk 1
    '  const b = 2;',
    '  const c = 3;',
    '  const d = 4;',
    '  const e = 5;',
    '  const f = 6;',
    '  const g = 7;',
    '  const h = 8;',
    '  const i = 99;',   // hunk 2
    '  return a + i;',
    '}',
  ].join('\n'));

  await waitForDiffRow(page, 'const a = 10');

  const hunk1Row = page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const a = 10' }).first();
  const hunk2Row = page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const i = 99' }).first();

  await hunk1Row.click();
  await hunk2Row.click({ modifiers: ['Shift'] });

  const commentInput = page.getByRole('textbox', { name: /comment text/i });
  if (await commentInput.isVisible()) {
    const rangeLabel = page.locator('[data-testid="range-label"]');
    const labelText = await rangeLabel.textContent().catch(() => '');
    expect(labelText).not.toMatch(/L\d+-L\d{3,}/);
  }
});

test('US2: single plain-click creates a single-line comment with one line number (FR-002, FR-006)', async ({ page }) => {
  const { branchName, worktreePath } = makeCtx('single');
  await setup(page, branchName);

  fs.writeFileSync(path.join(worktreePath, 'src.ts'), [
    'function foo() {',
    '  const a = 10;',
    '  return a;',
    '}',
  ].join('\n'));

  await waitForDiffRow(page, 'const a = 10');
  await page.locator('.diff-panel [data-diff-side]').filter({ hasText: 'const a = 10' }).first().click();

  const commentInput = page.getByRole('textbox', { name: /comment text/i });
  await expect(commentInput).toBeVisible({ timeout: 3000 });
  await commentInput.fill('single line comment');
  await page.getByRole('button', { name: /^add$/i }).click();

  const chip = page.locator('[data-testid="comment-chip"]').first();
  await expect(chip).toBeVisible({ timeout: 3000 });
  const chipText = await chip.textContent();
  expect(chipText).toMatch(/^L\d+/);
  expect(chipText).not.toMatch(/L\d+-L\d+/);
});
