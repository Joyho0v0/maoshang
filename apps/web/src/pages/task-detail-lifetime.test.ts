import { describe, expect, it } from 'vitest';
import { createTaskLifetime } from './task-detail-lifetime';

const original = { sessionEpoch: 3, authzVersion: 7, scopeFingerprint: 'team' };
const actions = ['start', 'complete', 'cancel', 'reopen', 'reassign', 'update', 'dependency', 'comment'] as const;

describe.each(actions)('task %s response ownership', (name) => {
  it('invalidates old work without invalidating another operation, then rejects after disposal', () => {
    let task = 'A';
    const lifetime = createTaskLifetime(() => task, () => original);
    const channel = lifetime[name];
    const other = name === 'start' ? lifetime.complete : lifetime.start;
    const old = channel.generation;
    expect(channel.accepts(original, 'A', old)).toBe(true);
    task = 'B';
    expect(channel.accepts(original, 'A', old)).toBe(false);
    channel.invalidate();
    task = 'A';
    expect(channel.accepts(original, 'A', old)).toBe(false);
    expect(other.accepts(original, 'A', 0)).toBe(true);
    expect(channel.accepts(original, 'A', channel.generation)).toBe(true);
    lifetime.dispose();
    expect(channel.accepts(original, 'A', channel.generation)).toBe(false);
  });

  it('checks the live session, including scope and permissions, for every result', () => {
    for (const next of [undefined, { sessionEpoch: 4 }, { authzVersion: 8 }, { scopeFingerprint: 'other' }]) {
      let current: typeof original | undefined = original;
      const channel = createTaskLifetime(() => 'A', () => current)[name];
      const generation = channel.generation;
      current = next && { ...original, ...next };
      expect(channel.accepts(original, 'A', generation)).toBe(false);
    }
  });
});
