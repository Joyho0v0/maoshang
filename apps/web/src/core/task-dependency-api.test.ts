import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskDependencyApi } from './task-dependency-api';

const taskId = taskDetailFixture.id;
const dependsOnTaskId = '00000000-0000-4000-8000-000000000902';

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

describe('TaskDependencyApi', () => {
  it('adds a dependency with the signed request body, strong ETag, and idempotency key', async () => {
    let request: ApiRequest | undefined;
    const task = { ...taskDetailFixture, dependencies: [] };
    const runtime = {
      snapshot: snapshot(['task.dependency']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: task, headers: { ETag: '"v2"', 'X-Request-ID': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskDependencyApi(runtime).addTaskDependency(taskId, '"v1"', dependsOnTaskId);

    expect(result).toMatchObject({ kind: 'resource', data: { id: taskId }, etag: '"v2"', requestId: 'request-1' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/dependencies`,
      operationId: 'addTaskDependencyV2', requiresCsrf: true,
      body: { dependsOnTaskId }, etag: '"v1"', idempotencyKey: expect.any(String),
    });
  });

  it('removes a dependency with a trimmed nonempty reason and signed path', async () => {
    let request: ApiRequest | undefined;
    const task = { ...taskDetailFixture, dependencies: [] };
    const runtime = {
      snapshot: snapshot(['task.dependency']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: task, headers: { ETag: '"v3"' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskDependencyApi(runtime).removeTaskDependency(
      taskId, dependsOnTaskId, '"v2"', { reason: '  no longer needed  ' },
    );

    expect(result).toMatchObject({ kind: 'resource', data: { id: taskId }, etag: '"v3"' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'DELETE',
      href: `/api/v2/tasks/${taskId}/dependencies/${dependsOnTaskId}`,
      operationId: 'removeTaskDependencyV2', requiresCsrf: true,
      body: { reason: 'no longer needed' }, etag: '"v2"', idempotencyKey: expect.any(String),
    });
  });

  it('requires the session feature permission and strong ETags before dispatch', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const api = createTaskDependencyApi(testRuntime as unknown as SessionRuntime);

    await expect(api.addTaskDependency(taskId, '"v1"', dependsOnTaskId))
      .rejects.toMatchObject({ name: 'TaskDependencyForbiddenError' });
    await expect(api.removeTaskDependency(taskId, dependsOnTaskId, '"v1"', { reason: 'remove' }))
      .rejects.toMatchObject({ name: 'TaskDependencyForbiddenError' });
    testRuntime.snapshot = snapshot(['task.dependency']);
    await expect(api.addTaskDependency(taskId, 'W/"v1"', dependsOnTaskId))
      .rejects.toMatchObject({ name: 'TaskDependencyEtagRequiredError' });
    await expect(api.addTaskDependency(taskId, '', dependsOnTaskId))
      .rejects.toMatchObject({ name: 'TaskDependencyEtagRequiredError' });
    await expect(api.addTaskDependency(taskId, '"v1"', taskId))
      .rejects.toMatchObject({ name: 'TaskDependencyRequestInvalidError' });
    await expect(api.addTaskDependency(taskId, '"v1"', 'bad-id'))
      .rejects.toMatchObject({ name: 'TaskDependencyRequestInvalidError' });
    await expect(api.removeTaskDependency(taskId, dependsOnTaskId, '"v1"', { reason: '  ' }))
      .rejects.toMatchObject({ name: 'TaskDependencyRequestInvalidError' });
    await expect(api.removeTaskDependency(taskId, dependsOnTaskId, '"v1"', { reason: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'TaskDependencyRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted dependency command by its original key without another write', async () => {
    const command = {
      id: 'dependency-command-1', idempotencyKey: 'same-key', operationId: 'addTaskDependencyV2',
      href: `/api/v2/tasks/${taskId}/dependencies`, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200,
      data: { kind: 'succeeded-receipt', commandId: command.id, operationId: command.operationId },
      headers: {},
    });
    const runtime = {
      snapshot: snapshot(['task.dependency', 'task.addDependency']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;
    const api = createTaskDependencyApi(runtime);

    const pending = await api.addTaskDependency(taskId, '"v1"', dependsOnTaskId);
    if (pending.kind !== 'pending') throw new Error('Expected an accepted dependency command to remain pending.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({ kind: 'succeeded-receipt', operationId: 'addTaskDependencyV2' });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith(command.id, { shouldHydrateResult: expect.any(Function) });
    const policy = recoverPendingCommand.mock.calls[0]?.[1] as { shouldHydrateResult: () => boolean };
    expect(policy.shouldHydrateResult()).toBe(false);
  });
});
