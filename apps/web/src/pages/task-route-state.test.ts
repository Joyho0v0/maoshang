import { expect, it } from 'vitest';
import { taskRouteState } from './task-route-state';

const session = { sessionEpoch: 1, authzVersion: 1, scopeFingerprint: 'one' };

it('retains results only for the same client, task and current scope across remounts', () => {
  const client = {};
  const old = taskRouteState(client, () => true);
  old.comment.save('A', session, { lateResult: 'receipt' });
  const next = taskRouteState(client, () => true);
  expect(next.comment.read('A', session).lateResult).toBe('receipt');
  expect(next.comment.read('B', session).lateResult).toBeUndefined();
  expect(taskRouteState({}, () => true).comment.read('A', session).lateResult).toBeUndefined();
  expect(next.comment.read('A', { ...session, authzVersion: 2 }).lateResult).toBeUndefined();
  expect(next.comment.read('A', session).lateResult).toBeUndefined();
});

it('keeps channels independent and rejects writes from stale sessions', () => {
  const client = {};
  const state = taskRouteState(client, () => true);
  state.update.save('A', session, { detailIsolated: true });
  taskRouteState(client, () => false).update.save('A', session, { detailIsolated: false });
  expect(state.update.read('A', session).detailIsolated).toBe(true);
  expect(state.reassign.read('A', session).detailIsolated).toBe(false);
  expect(state.update.read('A', { ...session, sessionEpoch: 2 }).detailIsolated).toBe(false);
});
