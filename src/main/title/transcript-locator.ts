import fs from 'fs';
import path from 'path';
import os from 'os';

export function encodeProjectSlug(worktreePath: string): string {
  return worktreePath.replace(/[:./\\]/g, '-');
}

export function locateTranscript(worktreePath: string): string | null {
  try {
    const slug = encodeProjectSlug(worktreePath);
    const homeDir = process.env.HOME ?? process.env.USERPROFILE ?? os.homedir();
    const projectDir = path.join(homeDir, '.claude', 'projects', slug);

    if (!fs.existsSync(projectDir)) return null;

    const entries = fs.readdirSync(projectDir, { withFileTypes: true });
    const jsonlFiles = entries.filter(
      (e) => e.isFile() && e.name.endsWith('.jsonl'),
    );

    if (jsonlFiles.length === 0) return null;

    let latestPath: string | null = null;
    let latestMtime = -1;

    for (const entry of jsonlFiles) {
      const filePath = path.join(projectDir, entry.name);
      const stat = fs.statSync(filePath);
      if (stat.mtimeMs > latestMtime) {
        latestMtime = stat.mtimeMs;
        latestPath = filePath;
      }
    }

    return latestPath;
  } catch (err) {
    console.error('[title] locateTranscript error:', err);
    return null;
  }
}
