import React, { useState } from 'react';
import type { SetupStatus } from '@shared/types/entities.js';
import { missingRequiredTools } from '../../lib/setup.js';

interface StartupGateProps {
  status: SetupStatus;
  /** Re-run the setup check; resolves with the fresh status. */
  onRecheck: () => Promise<void>;
}

/**
 * Full-screen blocker shown when a required external tool (Git or Claude Code)
 * is missing. The app is unusable without these, so we gate the entire UI
 * behind this screen until they are present. gh is optional and is NOT gated
 * here (it degrades to a soft warning inside the app).
 */
export function StartupGate({ status, onRecheck }: StartupGateProps): React.ReactElement {
  const [rechecking, setRechecking] = useState(false);
  const missing = missingRequiredTools(status);

  async function handleRecheck(): Promise<void> {
    setRechecking(true);
    try {
      await onRecheck();
    } finally {
      setRechecking(false);
    }
  }

  return (
    <div className="startup-gate" role="alertdialog" aria-modal="true" aria-labelledby="startup-gate-title">
      <div className="startup-gate__card">
        <h1 id="startup-gate-title" className="startup-gate__title">
          Required tools are missing
        </h1>
        <p className="startup-gate__intro">
          Easy Agents needs the following to run. Install them, then re-check.
        </p>

        <ul className="startup-gate__list">
          {missing.map((tool) => (
            <li key={tool.id} className="startup-gate__item">
              <span className="startup-gate__item-name">{tool.name}</span>
              <span className="startup-gate__item-remedy">{tool.remedy}</span>
              <a
                className="startup-gate__item-link"
                href={tool.url}
                target="_blank"
                rel="noreferrer"
              >
                {tool.url}
              </a>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="startup-gate__recheck"
          onClick={() => { void handleRecheck(); }}
          disabled={rechecking}
          aria-busy={rechecking}
        >
          {rechecking ? 'Checking…' : 'Re-check'}
        </button>
      </div>
    </div>
  );
}

export default StartupGate;
