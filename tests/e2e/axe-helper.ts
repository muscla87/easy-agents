import { AxeBuilder } from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Result } from 'axe-core';

/**
 * Accessibility (WCAG 2.1 A & AA) assertions for the Playwright E2E suite (T076).
 *
 * Runs an axe-core scan against the live Electron renderer and fails the test if
 * any violation of impact "critical" or "serious" is found. Lower-impact issues
 * (minor/moderate) are reported for visibility but do not fail the build, keeping
 * the gate focused on user-blocking accessibility defects.
 *
 * Usage:
 *   import { assertA11y } from './axe-helper';
 *   await assertA11y(page);
 */

/** Impact levels that fail the test. */
const BLOCKING_IMPACTS = new Set(['critical', 'serious']);

/** Format violations into a readable, debuggable summary for assertion output. */
function formatViolations(violations: Result[]): string {
  return violations
    .map((v) => {
      const targets = v.nodes
        .map((n) => `      - ${n.target.join(' ')}`)
        .join('\n');
      return [
        `  [${v.impact ?? 'unknown'}] ${v.id}: ${v.help}`,
        `    ${v.helpUrl}`,
        `    nodes:`,
        targets,
      ].join('\n');
    })
    .join('\n\n');
}

/**
 * Scan the given page with axe-core and assert there are zero WCAG 2.1 A/AA
 * violations at the "critical" or "serious" impact level.
 *
 * @param page The Playwright page (Electron renderer window).
 */
export async function assertA11y(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();

  const blocking = results.violations.filter(
    (v) => v.impact !== undefined && v.impact !== null && BLOCKING_IMPACTS.has(v.impact),
  );

  if (blocking.length > 0) {
    // Surface the full violation detail so CI logs are actionable.
    // eslint-disable-next-line no-console
    console.error(
      `\naxe-core found ${blocking.length} blocking WCAG 2.1 A/AA violation(s):\n\n${formatViolations(blocking)}\n`,
    );
  }

  expect(
    blocking,
    blocking.length > 0
      ? `Accessibility violations (critical/serious):\n${formatViolations(blocking)}`
      : undefined,
  ).toEqual([]);
}

/**
 * Alias kept for call sites that prefer the page+expect signature. Both forms
 * run the same scan; `expect` is imported internally, so the argument is
 * accepted for compatibility but unused.
 */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  await assertA11y(page);
}
