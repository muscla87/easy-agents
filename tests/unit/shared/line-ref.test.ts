import { describe, it, expect } from 'vitest';
import { formatLineRef } from '../../../src/shared/comments/line-ref.js';

describe('formatLineRef', () => {
  it('returns L<n> for a single-line comment (equal line + equal side)', () => {
    expect(formatLineRef({ startLine: 42, startSide: 'new', endLine: 42, endSide: 'new' })).toBe('L42');
  });

  it('returns L<start>-L<end> for a range with the same side', () => {
    expect(formatLineRef({ startLine: 5, startSide: 'new', endLine: 12, endSide: 'new' })).toBe('L5-L12');
  });

  it('returns L<start>-L<end> when sides differ (even if line numbers are equal)', () => {
    expect(formatLineRef({ startLine: 10, startSide: 'old', endLine: 10, endSide: 'new' })).toBe('L10-L10');
  });

  it('returns L<start>-L<end> for a large range', () => {
    expect(formatLineRef({ startLine: 1, startSide: 'new', endLine: 100, endSide: 'new' })).toBe('L1-L100');
  });
});
