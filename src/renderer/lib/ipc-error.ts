/**
 * Helpers for reading IPC rejections in the renderer.
 *
 * The preload rejects with a plain `{ code, message, detail }` object (not an
 * Error) because Electron's contextBridge strips custom properties from Error
 * instances. These helpers read those fields safely and fall back gracefully.
 */

export function errorMessage(err: unknown): string {
  if (err !== null && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === 'string') return m;
  }
  return String(err);
}

export function errorCode(err: unknown): string | undefined {
  if (err !== null && typeof err === 'object' && 'code' in err) {
    const c = (err as { code?: unknown }).code;
    if (typeof c === 'string') return c;
  }
  return undefined;
}
