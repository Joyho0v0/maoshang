import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskUpdateApi, type TaskUpdateRequest } from './task-update-api';

const taskId = taskDetailFixture.id;

function snapshot(capabilities: string[]): SessionSnapshot {
  return {
    status: 'authenticated',
    epoch: 4,
    identity: {
      userId: '00000000-0000-4000-8000-000000000901', organizationId: 'org-1', capabilities,
      scopeSummary: { groupIds: ['group-1'] }, authzVersion: 3, serverSessionEpoch: 8,
    },
  };
}

describe('TaskUpdateApi', () => {
  it('patches only the supplied normalized fields with the current strong ETag and an idempotency key', async () => {
    let request: ApiRequest | undefined;
    const updatedTask = { ...taskDetailFixture, title: '更新后的标题', description: null };
    const runtime = {
      snapshot: snapshot(['task.update']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: updatedTask, headers: { ETag: '"v5"', 'X-Request-ID': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskUpdateApi(runtime).updateTask(taskId, '"v4"', {
      title: '  更新后的标题  ',
      description: null,
      dueAt: '2026-12-10T10:00:00.000Z',
    });

    expect(result).toMatchObject({ kind: 'resource', data: { id: taskId, title: '更新后的标题', description: null }, etag: '"v5"', requestId: 'request-1' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'PATCH', href: `/api/v2/tasks/${taskId}`,
      operationId: 'updateTaskV2', requiresCsrf: true,
      body: { title: '更新后的标题', description: null, dueAt: '2026-12-10T10:00:00.000Z' },
      etag: '"v4"', idempotencyKey: expect.any(String),
    });
  });

  it('does not dispatch without task.update, a strong ETag, a nonempty patch, or schema-valid values', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const api = createTaskUpdateApi(testRuntime as unknown as SessionRuntime);

    await expect(api.updateTask(taskId, '"v1"', { title: 'change' }))
      .rejects.toMatchObject({ name: 'TaskUpdateForbiddenError' });
    testRuntime.snapshot = snapshot(['task.update']);
    await expect(api.updateTask(taskId, 'W/"v1"', { title: 'change' }))
      .rejects.toMatchObject({ name: 'TaskUpdateEtagRequiredError' });
    await expect(api.updateTask(taskId, '"v1"', {}))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { title: '  ' }))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { description: '' }))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { progress: 100 }))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { dueAt: '2026-02-30T12:00:00Z' }))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { dueAt: '2026-02-20' }))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    await expect(api.updateTask(taskId, '"v1"', { assigneeUserId: taskId } as unknown as TaskUpdateRequest))
      .rejects.toMatchObject({ name: 'TaskUpdateRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers a 202 update with the original idempotency key and does not issue another PATCH', async () => {
    const command = {
      id: 'command-update-1', idempotencyKey: 'same-key', operationId: 'updateTaskV2',
      href: `/api/v2/tasks/${taskId}`, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200,
      data: { kind: 'succeeded-receipt', commandId: command.id, operationId: 'updateTaskV2' },
      headers: {},
    });
    const runtime = {
      snapshot: snapshot(['task.update']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;
    const api = createTaskUpdateApi(runtime);

    const pending = await api.updateTask(taskId, '"v4"', { priority: 'HIGH' });
    if (pending.kind !== 'pending') throw new Error('Expected the accepted update command to remain pending.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({ kind: 'succeeded-receipt', operationId: 'updateTaskV2' });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith(command.id, { shouldHydrateResult: expect.any(Function) });
    const recoveryPolicy = recoverPendingCommand.mock.calls[0]?.[1] as { shouldHydrateResult: () => boolean };
    expect(recoveryPolicy.shouldHydrateResult()).toBe(false);
  });
});
