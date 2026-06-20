import type { SetupStatus } from '@shared/types/entities.js';

/**
 * Required vs. optional external tooling.
 *
 * - **Git** and **Claude Code** are required: without git, every worktree/diff
 *   operation fails; Claude Code is the whole point of the app's terminal. A
 *   missing required tool blocks app usage (see {@link isStartupBlocked}).
 * - **gh** is optional: when absent, the app works fully and only GitHub PR
 *   status silently degrades, so it is surfaced as a soft warning, never a gate.
 */
export interface MissingTool {
  /** Stable id for keys/tests. */
  id: 'git' | 'claudeCode';
  /** Human-readable tool name. */
  name: string;
  /** What the user must do to resolve it. */
  remedy: string;
  /** Where to get it. */
  url: string;
}

export function missingRequiredTools(status: SetupStatus): MissingTool[] {
  const missing: MissingTool[] = [];
  if (!status.git.installed) {
    missing.push({
      id: 'git',
      name: 'Git',
      remedy: 'Install Git and make sure it is on your PATH, then re-check.',
      url: 'https://git-scm.com/downloads',
    });
  }
  if (!status.claudeCode.installed) {
    missing.push({
      id: 'claudeCode',
      name: 'Claude Code',
      remedy: 'Install Claude Code (npm i -g @anthropic-ai/claude-code) so the `claude` command is on your PATH, then re-check.',
      url: 'https://docs.claude.com/en/docs/claude-code/overview',
    });
  }
  return missing;
}

/** True when a required tool is missing and the app must be blocked. */
export function isStartupBlocked(status: SetupStatus): boolean {
  return missingRequiredTools(status).length > 0;
}

/** Soft, non-blocking warning about gh (optional). Null when gh is fine. */
export function ghWarning(status: SetupStatus): string | null {
  if (!status.ghCli.installed) {
    return 'GitHub CLI (gh) is not installed — pull request status will be unavailable.';
  }
  if (!status.ghCli.authenticated) {
    return 'GitHub CLI is not authenticated. Run `gh auth login` to see pull request status.';
  }
  return null;
}
