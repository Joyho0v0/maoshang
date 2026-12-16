import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskCompleteApi } from './task-complete-api';

const taskId = taskDetailFixture.id;
const completedTask = { ...taskDetailFixture, status: 'COMPLETED' as const, progress: 100, version: 3 };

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

describe('TaskCompleteApi', () => {
  it('posts completeTaskV2 with the strong detail ETag and schema note', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.complete', 'task.read']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: completedTask, headers: { etag: '"v3"', 'x-request-id': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskCompleteApi(runtime).completeTask(taskId, '"v2"', { note: '  shipped  ' });

    expect(result).toMatchObject({
      kind: 'resource', data: { id: taskId, status: 'COMPLETED' }, etag: '"v3"', requestId: 'request-1',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/complete`,
      operationId: 'completeTaskV2', requiresCsrf: true, body: { note: 'shipped' }, etag: '"v2"',
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('does not dispatch without task.complete or a strong ETag', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const runtime = testRuntime as unknown as SessionRuntime;

    await expect(createTaskCompleteApi(runtime).completeTask(taskId, '"v1"'))
      .rejects.toMatchObject({ name: 'TaskCompleteForbiddenError' });
    expect(executeCommand).not.toHaveBeenCalled();

    testRuntime.snapshot = snapshot(['task.complete']);
    await expect(createTaskCompleteApi(runtime).completeTask(taskId, 'W/"v1"'))
      .rejects.toMatchObject({ name: 'TaskCompleteEtagRequiredError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('rejects a note that violates TaskCompleteRequestV2 before dispatch', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.complete']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await expect(createTaskCompleteApi(runtime).completeTask(taskId, '"v1"', { note: '   ' }))
      .rejects.toMatchObject({ name: 'TaskCompleteRequestInvalidError' });
    await expect(createTaskCompleteApi(runtime).completeTask(taskId, '"v1"', { note: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'TaskCompleteRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted completion with the original command key and no new POST', async () => {
    const pendingCommand = {
      id: 'command-2', idempotencyKey: 'same-key', operationId: 'completeTaskV2',
      status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200, data: completedTask, headers: { ETag: '"v3"' },
    });
    const runtime = {
      snapshot: snapshot(['task.complete', 'task.read']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: 'command-2' }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(pendingCommand) },
    } as unknown as SessionRuntime;
    const api = createTaskCompleteApi(runtime);

    const pending = await api.completeTask(taskId, '"v2"');
    expect(pending.kind).toBe('pending');
    if (pending.kind !== 'pending') throw new Error('Expected a pending task completion.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'resource', data: { status: 'COMPLETED' }, etag: '"v3"',
    });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith('command-2', {
      shouldHydrateResult: expect.any(Function),
    });
  });
});
