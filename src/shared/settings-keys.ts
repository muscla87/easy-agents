/**
 * Canonical keys for the `app_settings` key/value table. Shared between the
 * main process (settings-dao / pty-manager) and the renderer (settings-store)
 * so the two never drift on a string literal.
 */
export const SETTINGS_KEYS = {
  worktreeRoot: 'worktreeRoot',
  terminalFontFamily: 'terminalFontFamily',
  terminalFontSize: 'terminalFontSize',
  terminalShell: 'terminalShell',
  terminalShellArgs: 'terminalShellArgs',
  autoWorkspaceTitles: 'autoWorkspaceTitles',
} as const;

export type SettingKey = (typeof SETTINGS_KEYS)[keyof typeof SETTINGS_KEYS];
