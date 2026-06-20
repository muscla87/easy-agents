import React, { useCallback, useEffect, useState } from 'react';
import { useUIStore } from './store/ui-store';
import { useSettingsStore } from './store/settings-store';
import MainLayout from './pages/MainLayout';
import { StartupGate } from './components/common/StartupGate';
import { isStartupBlocked } from './lib/setup';

function App(): React.ReactElement {
  const [loading, setLoading] = useState(true);
  const setSetupStatus = useUIStore((s) => s.setSetupStatus);
  const setupStatus = useUIStore((s) => s.setupStatus);
  const fetchSettings = useSettingsStore((s) => s.fetchSettings);

  // Re-run the setup check and update the store. Used by the startup gate's
  // "Re-check" button and by the background setup:statusChanged event.
  const recheck = useCallback(async () => {
    const status = await window.api.setup.check();
    setSetupStatus(status);
  }, [setSetupStatus]);

  useEffect(() => {
    // Load terminal/worktree settings early so the terminal font/shell are
    // correct from the first session.
    void fetchSettings();

    void window.api.setup
      .check()
      .then((status) => {
        setSetupStatus(status);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });

    // The main process polls tool availability every 60s; re-check on change so
    // the gate clears automatically once the user installs a missing tool.
    const unsub = window.api.setup.onStatusChanged(() => {
      void recheck();
    });
    return unsub;
  }, [setSetupStatus, fetchSettings, recheck]);

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading__spinner" aria-label="Loading Easy Agents" role="status" />
      </div>
    );
  }

  if (setupStatus !== null && isStartupBlocked(setupStatus)) {
    return <StartupGate status={setupStatus} onRecheck={recheck} />;
  }

  return (
    <div className="app" role="application" aria-label="Easy Agents">
      <MainLayout />
    </div>
  );
}

export default App;
