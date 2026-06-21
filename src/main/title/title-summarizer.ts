import { spawn } from 'child_process';
import { execFileSync } from 'child_process';
import type { TrimmedTranscript } from './transcript-reader.js';

const TITLE_MAX_CHARS = 50;
const TIMEOUT_MS = 30_000;

function resolveExecutable(name: string): string | null {
  try {
    const raw = execFileSync(process.platform === 'win32' ? 'where' : 'which', [name], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return raw.trim().split('\n')[0]?.trim() || null;
  } catch {
    return null;
  }
}

function buildInstruction(currentTitle: string | null): string {
  const base = `Give a short title (at most 6 words / 50 characters) describing what the USER is trying to accomplish — based on the user's messages, not the assistant's responses. Output only the title with no punctuation, quotes, or explanation.`;
  if (currentTitle) {
    return `${base} Current title: '${currentTitle}'. If '${currentTitle}' still accurately captures the user's task, reply with exactly '${currentTitle}' unchanged; otherwise reply with a new title.`;
  }
  return base;
}

export async function generateTitle(input: {
  transcript: TrimmedTranscript;
  currentTitle: string | null;
}): Promise<string | null> {
  const { transcript, currentTitle } = input;

  const resolved = resolveExecutable('claude');
  if (!resolved) {
    console.error('[title] claude executable not found on PATH');
    return null;
  }

  const isWindows = process.platform === 'win32';
  const needsCmd = isWindows && /\.(cmd|bat)$/i.test(resolved);
  const file = needsCmd ? (process.env.ComSpec ?? 'cmd.exe') : resolved;
  const args = needsCmd
    ? ['/c', resolved, '-p', buildInstruction(currentTitle), '--model', 'haiku']
    : ['-p', buildInstruction(currentTitle), '--model', 'haiku'];

  const stdin = `ORIGINAL TASK:\n${transcript.firstUserText}\n\nRECENT CONVERSATION:\n${transcript.recentText}`;

  return new Promise<string | null>((resolve) => {
    let output = '';
    let settled = false;

    function done(result: string | null): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    }

    const timer = setTimeout(() => {
      console.error('[title] generateTitle timed out after 30s');
      proc.kill();
      done(null);
    }, TIMEOUT_MS);

    let proc: ReturnType<typeof spawn>;
    try {
      proc = spawn(file, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) {
      console.error('[title] spawn error:', err);
      clearTimeout(timer);
      resolve(null);
      return;
    }

    proc.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });

    proc.on('error', (err) => {
      console.error('[title] claude process error:', err);
      done(null);
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        console.error(`[title] claude exited with code ${code}`);
        done(null);
        return;
      }
      const trimmed = output.trim();
      if (!trimmed) {
        console.error('[title] claude returned empty output');
        done(null);
        return;
      }
      done(trimmed.slice(0, TITLE_MAX_CHARS));
    });

    proc.stdin?.write(stdin);
    proc.stdin?.end();
  });
}
