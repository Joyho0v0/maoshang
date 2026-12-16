import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskReopenApi } from './task-reopen-api';

const taskId = taskDetailFixture.id;
const reopenedTask = { ...taskDetailFixture, status: 'TODO' as const, version: 5 };

function snapshot(capabilities: string[]): SessionSnapshot {
  return {
    status: 'authenticated',
    epoch: 4,
    identity: {
      userId: 'user-1', organizationId: 'org-1', capabilities,
      scopeSummary: { groupIds: ['group-1'] }, authzVersion: 3, serverSessionEpoch: 8,
    },
  };
}

describe('TaskReopenApi', () => {
  it('posts reopenTaskV2 with the current strong ETag and normalized required reason', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.reopen', 'task.read']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: reopenedTask, headers: { etag: '"v5"', 'x-request-id': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskReopenApi(runtime).reopenTask(taskId, '"v4"', { reason: '  approved correction  ' });

    expect(result).toMatchObject({
      kind: 'resource', data: { id: taskId, status: 'TODO' }, etag: '"v5"', requestId: 'request-1',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/reopen`,
      operationId: 'reopenTaskV2', requiresCsrf: true, body: { reason: 'approved correction' }, etag: '"v4"',
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('does not dispatch without task.reopen, a strong ETag, or a schema-valid reason', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const runtime = testRuntime as unknown as SessionRuntime;

    await expect(createTaskReopenApi(runtime).reopenTask(taskId, '"v4"', { reason: 'reopen' }))
      .rejects.toMatchObject({ name: 'TaskReopenForbiddenError' });
    testRuntime.snapshot = snapshot(['task.reopen']);
    await expect(createTaskReopenApi(runtime).reopenTask(taskId, 'W/"v4"', { reason: 'reopen' }))
      .rejects.toMatchObject({ name: 'TaskReopenEtagRequiredError' });
    await expect(createTaskReopenApi(runtime).reopenTask(taskId, '"v4"', { reason: '  ' }))
      .rejects.toMatchObject({ name: 'TaskReopenRequestInvalidError' });
    await expect(createTaskReopenApi(runtime).reopenTask(taskId, '"v4"', { reason: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'TaskReopenRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted reopening with the original command key and no new POST', async () => {
    const pendingCommand = {
      id: 'command-reopen-1', idempotencyKey: 'same-key', operationId: 'reopenTaskV2',
      href: `/api/v2/tasks/${taskId}/reopen`, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200, data: reopenedTask, headers: { ETag: '"v5"' },
    });
    const runtime = {
      snapshot: snapshot(['task.reopen', 'task.read']),
      executeCommand: vi.fn().mockResolvedValue({
        status: 202, data: {}, headers: {}, commandId: 'command-reopen-1',
      }),
      recoverPendingCommand,
      pendingCommands: {
        findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(pendingCommand),
      },
    } as unknown as SessionRuntime;
    const api = createTaskReopenApi(runtime);

    const pending = await api.reopenTask(taskId, '"v4"', { reason: 'approved correction' });
    expect(pending.kind).toBe('pending');
    if (pending.kind !== 'pending') throw new Error('Expected a pending task reopening.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'resource', data: { status: 'TODO' }, etag: '"v5"',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith('command-reopen-1', {
      shouldHydrateResult: expect.any(Function),
    });
  });
});
