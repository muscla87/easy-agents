import React, { useEffect, useState } from 'react';
import type { SetupStatus } from '@shared/types';

function App(): React.ReactElement {
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void window.api.setup.check().then((status) => {
      setSetupStatus(status);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading__spinner" aria-label="Loading Easy Agents" role="status" />
      </div>
    );
  }

  return (
    <div className="app" role="application" aria-label="Easy Agents">
      {setupStatus && !setupStatus.claudeCode.installed && (
        <div className="app-setup-banner" role="alert">
          <strong>Claude Code not found.</strong> Install it and restart Easy Agents.
        </div>
      )}
      <div className="app-placeholder">
        <h1>Easy Agents</h1>
        <p>Workspace manager loading…</p>
        {setupStatus && (
          <ul>
            <li>Git: {setupStatus.git.installed ? `✓ ${setupStatus.git.version ?? ''}` : '✗ not found'}</li>
            <li>Claude Code: {setupStatus.claudeCode.installed ? '✓' : '✗ not found'}</li>
            <li>gh CLI: {setupStatus.ghCli.installed ? (setupStatus.ghCli.authenticated ? '✓ authenticated' : '⚠ not authenticated') : '✗ not found'}</li>
          </ul>
        )}
      </div>
    </div>
  );
}

export default App;
