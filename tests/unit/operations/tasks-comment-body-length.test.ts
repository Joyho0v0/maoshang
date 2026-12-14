import { describe, expect, it } from 'vitest';
import { isValidTaskCommentBody } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';

describe('Task comment body code-point limit', () => {
  it.each([8192, 8193, 10_000])('accepts %i Unicode code points', (length) => {
    expect(isValidTaskCommentBody('a'.repeat(length))).toBe(true);
  });

  it('counts non-BMP characters as one code point and rejects 10,001', () => {
    expect(isValidTaskCommentBody('😀'.repeat(10_000))).toBe(true);
    expect(isValidTaskCommentBody('😀'.repeat(10_001))).toBe(false);
  });

  it('rejects empty and whitespace-only text', () => {
    expect(isValidTaskCommentBody('')).toBe(false);
    expect(isValidTaskCommentBody(' \t\n')).toBe(false);
  });
});
