import { execFileSync } from 'child_process';

const ADJECTIVES = [
  'agile', 'brave', 'calm', 'deft', 'eager', 'fair', 'glad', 'hardy',
  'ideal', 'jolly', 'keen', 'lively', 'merry', 'neat', 'noble', 'open',
  'prime', 'quick', 'rapid', 'sharp', 'smart', 'swift', 'tidy', 'vivid',
  'warm', 'wise', 'zesty', 'bold', 'cool', 'deep', 'epic', 'fast',
  'good', 'high', 'just', 'kind', 'lean', 'mild', 'nice', 'pure',
  'safe', 'tall', 'true', 'vast', 'wild', 'young', 'zen', 'ace',
];

const NOUNS = [
  'ant', 'bear', 'bird', 'bison', 'cat', 'crane', 'crow', 'deer',
  'dove', 'duck', 'eagle', 'elk', 'fish', 'flea', 'frog', 'goat',
  'goose', 'hawk', 'heron', 'ibis', 'jay', 'kite', 'lamb', 'lark',
  'lion', 'lynx', 'mink', 'mole', 'moth', 'mule', 'newt', 'owl',
  'oxen', 'pika', 'rail', 'rook', 'seal', 'slug', 'snipe', 'stork',
  'swan', 'teal', 'vole', 'wasp', 'weasel', 'wolf', 'wren', 'yak',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function isGitSafeName(name: string): boolean {
  if (!name || name.length === 0) return false;
  if (name.startsWith('-') || name.startsWith('.')) return false;
  if (name.includes('..')) return false;
  if (name.includes(' ')) return false;
  if (!/^[a-z0-9][a-z0-9\-]*$/.test(name)) return false;
  return true;
}

export function generateBranchName(repoPath: string): string {
  const MAX_ATTEMPTS = 20;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const name = `${pick(ADJECTIVES)}-${pick(NOUNS)}`;
    if (name.length > 50) continue;
    // Check if branch already exists in this repo
    try {
      const output = execFileSync('git', ['branch', '--list', name], {
        cwd: repoPath,
        encoding: 'utf8',
      });
      if (output.trim() === '') {
        return name;
      }
    } catch {
      // if git fails (e.g. no git), just return the name
      return name;
    }
  }
  // Fallback: uuid-like suffix
  return `branch-${Date.now()}`;
}
