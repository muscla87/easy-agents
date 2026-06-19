import React from 'react';
import type { SetupStatus } from '@shared/types/entities.js';

interface SetupBannerProps {
  setupStatus: SetupStatus;
}

export function SetupBanner({ setupStatus }: SetupBannerProps): React.ReactElement {
  const issues: string[] = [];

  if (!setupStatus.claudeCode.installed) {
    issues.push('Claude Code is not installed or not on PATH.');
  }
  if (!setupStatus.ghCli.installed) {
    issues.push('GitHub CLI (gh) is not installed.');
  } else if (!setupStatus.ghCli.authenticated) {
    issues.push('GitHub CLI is not authenticated. Run `gh auth login`.');
  }

  return (
    <div role="alert" aria-live="assertive" className="setup-banner">
      <h2 className="setup-banner__title">Setup Required</h2>
      <ul className="setup-banner__issues">
        {issues.map((issue) => (
          <li key={issue} className="setup-banner__issue">
            {issue}
          </li>
        ))}
      </ul>
    </div>
  );
}
