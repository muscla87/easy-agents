import { ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';

/**
 * Discriminated envelope returned across every `ipcMain.handle` channel.
 *
 * Electron does not preserve a thrown plain-object error shape across the IPC
 * boundary: throwing `{ code, message }` arrives in the renderer as the string
 * "[object Object]", losing `code` entirely. Wrapping every result in this
 * envelope keeps the error structured. The preload layer unwraps it — `ok:true`
 * resolves with the value, `ok:false` rejects with a reconstructed Error that
 * carries the original `code` and `message`.
 */
export type IpcResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string; detail?: unknown } };

/**
 * Registers an `ipcMain.handle` handler whose result is always wrapped in an
 * {@link IpcResult} envelope so structured errors survive serialization.
 */
export function handle<A, T>(
  channel: string,
  fn: (event: IpcMainInvokeEvent, args: A) => T | Promise<T>,
): void {
  ipcMain.handle(channel, async (event, args: A): Promise<IpcResult<T>> => {
    try {
      return { ok: true, value: await fn(event, args) };
    } catch (err) {
      const e = err as { code?: unknown; message?: unknown; detail?: unknown };
      const code = typeof e.code === 'string' ? e.code : 'INTERNAL_ERROR';
      const message = typeof e.message === 'string' ? e.message : String(err);
      return { ok: false, error: { code, message, detail: e.detail } };
    }
  });
}
