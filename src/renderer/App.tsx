import React, { useEffect, useState } from 'react';
import { useUIStore } from './store/ui-store';
import MainLayout from './pages/MainLayout';

function App(): React.ReactElement {
  const [loading, setLoading] = useState(true);
  const setSetupStatus = useUIStore((s) => s.setSetupStatus);
  const setupStatus = useUIStore((s) => s.setupStatus);

  useEffect(() => {
    void window.api.setup.check().then((status) => {
      setSetupStatus(status);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, [setSetupStatus]);

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading__spinner" aria-label="Loading Easy Agents" role="status" />
      </div>
    );
  }

  return (
    <div className="app" role="application" aria-label="Easy Agents">
      {setupStatus !== null && !setupStatus.claudeCode.installed && (
        <div className="app-setup-banner" role="alert">
          <strong>Claude Code not found.</strong> Install it and restart Easy Agents.
        </div>
      )}
      <MainLayout />
    </div>
  );
}

export default App;
