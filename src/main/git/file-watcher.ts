import chokidar, { type FSWatcher } from 'chokidar';

/**
 * Per-workspace worktree file watcher (US4 / T060). Watches a single worktree
 * directory and invokes a callback on any change so the main process can emit a
 * `diff:changed` push event. The renderer debounces before re-fetching the diff.
 */

const watchers = new Map<string, FSWatcher>();

const IGNORED = /[\\/](\.git|node_modules|\.easy-agents-logs)([\\/]|$)/;

/**
 * Ensure a watcher is running for a workspace's worktree. Idempotent — calling
 * it repeatedly for the same workspace (e.g. on every diff fetch) is a no-op
 * after the first call.
 */
export function ensureWatching(
  workspaceId: string,
  worktreePath: string,
  onChange: () => void,
): void {
  if (watchers.has(workspaceId)) return;

  const watcher = chokidar.watch(worktreePath, {
    ignored: (p: string) => IGNORED.test(p),
    ignoreInitial: true,
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
  });
  watcher.on('all', () => {
    onChange();
  });
  watchers.set(workspaceId, watcher);
}

/** Stop and remove the watcher for a workspace (e.g. on deletion). */
export function stopWatching(workspaceId: string): void {
  const watcher = watchers.get(workspaceId);
  if (watcher !== undefined) {
    void watcher.close();
    watchers.delete(workspaceId);
  }
}

/** Close every watcher (e.g. on app shutdown). */
export function stopAll(): void {
  for (const watcher of watchers.values()) {
    void watcher.close();
  }
  watchers.clear();
}
