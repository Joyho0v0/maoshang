import { expect, it, vi } from 'vitest';
import { SessionRuntime } from '../core/session-runtime';
import type { PendingCommand } from '../core/types';
import { createPendingTaskLookup } from './task-pending-commands';

function setup() {
  const runtime = new SessionRuntime({
    bootstrap: vi.fn(), login: vi.fn(), logout: vi.fn(), rotateCsrf: vi.fn(), request: vi.fn(),
  });
  const identity = {
    userId: 'actor', organizationId: 'org', capabilities: ['task.read'], authzVersion: 1,
    serverSessionEpoch: 1, scopeSummary: { organizationId: 'org', groupIds: [] },
  };
  runtime.observeIdentity(identity, { id: 'actor', organizationId: 'org', displayName: 'Actor' });
  const lookup = createPendingTaskLookup(runtime);
  let time = 0;
  function add(id: string, fields: Partial<PendingCommand> = {}) {
    runtime.pendingCommands.add({
      id, idempotencyKey: id, createdAt: ++time, sessionEpoch: runtime.snapshot.epoch, status: 'in-flight',
      operationId: 'startTaskV2', href: '/api/v2/tasks/a%2Fb/start', ...fields,
    });
  }
  return { lookup, add };
}

it('restores only the newest matching in-flight command, using the original key', () => {
  const { lookup, add } = setup();
  add('first');
  add('second');
  add('finished', { status: 'succeeded' });
  add('another epoch', { sessionEpoch: -1 });
  add('another operation', { operationId: 'completeTaskV2' });
  add('another task', { href: '/api/v2/tasks/a/start' });
  expect(lookup.start('a/b')).toMatchObject({ commandId: 'second', idempotencyKey: 'second' });
  expect(lookup.start('')).toBeUndefined();
});

it('does not recover an ambiguous dependency or malformed attachment from a different target', () => {
  const { lookup, add } = setup();
  add('bad dependency', { operationId: 'addTaskDependencyV2', href: '/api/v2/tasks/a/dependencies', canonicalBody: '{' });
  add('bad attachment', { operationId: 'detachTaskCommentAttachmentV2', method: 'DELETE',
    href: '/api/v2/tasks/a/comments/%ZZ/attachments/file' });
  expect(lookup.dependency('a')).toBeUndefined();
  expect(lookup.commentDetach('a')).toBeUndefined();
});
