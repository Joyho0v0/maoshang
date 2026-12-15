import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskCancelApi } from './task-cancel-api';

const taskId = taskDetailFixture.id;
const cancelledTask = { ...taskDetailFixture, status: 'CANCELLED' as const, version: 3 };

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

describe('TaskCancelApi', () => {
  it('posts cancelTaskV2 with the strong detail ETag and normalized required reason', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.cancel', 'task.read']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: cancelledTask, headers: { etag: '"v3"', 'x-request-id': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskCancelApi(runtime).cancelTask(taskId, '"v2"', { reason: '  duplicate task  ' });

    expect(result).toMatchObject({
      kind: 'resource', data: { id: taskId, status: 'CANCELLED' }, etag: '"v3"', requestId: 'request-1',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/cancel`,
      operationId: 'cancelTaskV2', requiresCsrf: true, body: { reason: 'duplicate task' }, etag: '"v2"',
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('does not dispatch without task.cancel, a strong ETag, or a schema-valid reason', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const runtime = testRuntime as unknown as SessionRuntime;

    await expect(createTaskCancelApi(runtime).cancelTask(taskId, '"v1"', { reason: 'cancel' }))
      .rejects.toMatchObject({ name: 'TaskCancelForbiddenError' });
    testRuntime.snapshot = snapshot(['task.cancel']);
    await expect(createTaskCancelApi(runtime).cancelTask(taskId, 'W/"v1"', { reason: 'cancel' }))
      .rejects.toMatchObject({ name: 'TaskCancelEtagRequiredError' });
    await expect(createTaskCancelApi(runtime).cancelTask(taskId, '"v1"', { reason: '   ' }))
      .rejects.toMatchObject({ name: 'TaskCancelRequestInvalidError' });
    await expect(createTaskCancelApi(runtime).cancelTask(taskId, '"v1"', { reason: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'TaskCancelRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted cancellation with the original command key and no new POST', async () => {
    const pendingCommand = {
      id: 'command-2', idempotencyKey: 'same-key', operationId: 'cancelTaskV2',
      status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200, data: cancelledTask, headers: { ETag: '"v3"' },
    });
    const runtime = {
      snapshot: snapshot(['task.cancel', 'task.read']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: 'command-2' }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(pendingCommand) },
    } as unknown as SessionRuntime;
    const api = createTaskCancelApi(runtime);

    const pending = await api.cancelTask(taskId, '"v2"', { reason: 'duplicate task' });
    expect(pending.kind).toBe('pending');
    if (pending.kind !== 'pending') throw new Error('Expected a pending task cancellation.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'resource', data: { status: 'CANCELLED' }, etag: '"v3"',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith('command-2', {
      shouldHydrateResult: expect.any(Function),
    });
  });
});
