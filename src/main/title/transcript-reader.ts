import fs from 'fs';

export interface TrimmedTranscript {
  firstUserText: string;
  recentText: string;
}

const CHAR_BUDGET = 8192;
const MIN_CONTENT_LENGTH = 20;

// Claude Code JSONL line: { type: "user"|"assistant", message: { role, content }, ... }
interface JsonlEntry {
  type?: string;
  isMeta?: boolean;
  message?: {
    role?: string;
    content?: Array<{ type: string; text?: string }> | string;
  };
}

function extractText(entry: JsonlEntry): string | null {
  const content = entry.message?.content;
  if (!content) return null;

  if (typeof content === 'string') {
    // String-form content is used for both real user messages AND Claude Code internal
    // protocol messages. Internal ones always start with `<` (XML-like tags):
    //   <command-name>/clear</command-name>...   → slash commands
    //   <local-command-stdout>...</local-command-stdout> → shell output
    //   <local-command-caveat>...</local-command-caveat> → caveats
    // Real user chat messages are plain text (no leading `<`). Keep those.
    const trimmed = content.trim();
    if (trimmed.startsWith('<') || trimmed.length === 0) return null;
    return trimmed;
  }

  // Array-form: keep only text blocks, skip tool_use / tool_result / thinking / image.
  if (!Array.isArray(content)) return null;
  const texts = content
    .filter((c) => c.type === 'text' && typeof c.text === 'string' && c.text.trim().length > 0)
    .map((c) => c.text as string);
  return texts.length > 0 ? texts.join(' ') : null;
}

export function readTrimmedTranscript(transcriptPath: string): TrimmedTranscript | null {
  try {
    const raw = fs.readFileSync(transcriptPath, 'utf8');
    const lines = raw.split('\n').filter((l) => l.trim().length > 0);

    const textEntries: Array<{ role: 'user' | 'assistant'; text: string }> = [];

    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as JsonlEntry;

        // Top-level type in Claude Code JSONL is "user" or "assistant".
        if (entry.type !== 'user' && entry.type !== 'assistant') continue;
        // Skip meta entries (system command confirmations, tool scaffolding).
        if (entry.isMeta) continue;

        const role = entry.type;
        const text = extractText(entry);
        if (text) textEntries.push({ role, text });
      } catch {
        // Skip malformed lines.
      }
    }

    if (textEntries.length === 0) {
      console.log('[title] readTrimmedTranscript: no user/assistant text entries found');
      return null;
    }

    const firstUser = textEntries.find((e) => e.role === 'user');
    if (!firstUser) {
      console.log('[title] readTrimmedTranscript: no user text found (all entries are assistant)');
      return null;
    }
    if (firstUser.text.length < MIN_CONTENT_LENGTH) {
      console.log('[title] readTrimmedTranscript: first user text too short (%d chars): %s', firstUser.text.length, firstUser.text.slice(0, 80));
      return null;
    }

    const firstUserText = firstUser.text.slice(0, CHAR_BUDGET / 2);

    const recentEntries = textEntries.slice(-20);
    let recentText = recentEntries.map((e) => `${e.role}: ${e.text}`).join('\n');
    const remaining = CHAR_BUDGET - firstUserText.length;
    if (recentText.length > remaining) {
      recentText = recentText.slice(-remaining);
    }

    const totalContent = firstUserText + recentText;
    if (totalContent.trim().length < MIN_CONTENT_LENGTH) {
      console.log('[title] readTrimmedTranscript: total content too short');
      return null;
    }

    return { firstUserText, recentText };
  } catch (err) {
    console.error('[title] readTrimmedTranscript error:', err);
    return null;
  }
}
