import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, SessionSnapshot } from './types';
import { createTaskReassignApi } from './task-reassign-api';

const taskId = taskDetailFixture.id;
const reassignableTask = {
  ...taskDetailFixture,
  assignee: { visibility: 'VISIBLE' as const, id: '00000000-0000-4000-8000-000000000902', label: '林晓' },
};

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

describe('TaskReassignApi', () => {
  it('posts the selected user and normalized reason with strong ETag and an idempotency key', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.reassign']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: reassignableTask, headers: { ETag: '"v5"', 'X-Request-ID': 'request-1' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskReassignApi(runtime).reassignTask(taskId, '"v4"', {
      assigneeUserId: '00000000-0000-4000-8000-000000000902',
      reason: '  workload transfer  ',
    });

    expect(result).toMatchObject({ kind: 'resource', data: { id: taskId }, etag: '"v5"', requestId: 'request-1' });
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/reassign`,
      operationId: 'reassignTaskV2', requiresCsrf: true,
      body: { assigneeUserId: '00000000-0000-4000-8000-000000000902', reason: 'workload transfer' },
      etag: '"v4"', idempotencyKey: expect.any(String),
    });
  });

  it('sends explicit null when the task is unassigned', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.reassign']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 200, data: reassignableTask, headers: { ETag: '"v5"' } };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await createTaskReassignApi(runtime).reassignTask(taskId, '"v4"', { assigneeUserId: null, reason: 'remove assignment' });

    expect(request?.body).toEqual({ assigneeUserId: null, reason: 'remove assignment' });
  });

  it('does not dispatch without task.reassign, a strong ETag, a valid target UUID, or a valid reason', async () => {
    const executeCommand = vi.fn();
    const testRuntime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    };
    const runtime = testRuntime as unknown as SessionRuntime;
    const api = createTaskReassignApi(runtime);
    const input = { assigneeUserId: '00000000-0000-4000-8000-000000000902', reason: 'assign' };

    await expect(api.reassignTask(taskId, '"v1"', input)).rejects.toMatchObject({ name: 'TaskReassignForbiddenError' });
    testRuntime.snapshot = snapshot(['task.reassign']);
    await expect(api.reassignTask(taskId, 'W/"v4"', input)).rejects.toMatchObject({ name: 'TaskReassignEtagRequiredError' });
    await expect(api.reassignTask(taskId, '"v4"', { ...input, assigneeUserId: 'not-a-uuid' }))
      .rejects.toMatchObject({ name: 'TaskReassignRequestInvalidError' });
    await expect(api.reassignTask(taskId, '"v4"', { ...input, reason: '  ' }))
      .rejects.toMatchObject({ name: 'TaskReassignRequestInvalidError' });
    await expect(api.reassignTask(taskId, '"v4"', { ...input, reason: 'x'.repeat(2049) }))
      .rejects.toMatchObject({ name: 'TaskReassignRequestInvalidError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers a 202 command with its original idempotency key and without another POST', async () => {
    const command = {
      id: 'command-reassign-1', idempotencyKey: 'same-key', operationId: 'reassignTaskV2',
      href: `/api/v2/tasks/${taskId}/reassign`, status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({ status: 200, data: reassignableTask, headers: { ETag: '"v5"' } });
    const runtime = {
      snapshot: snapshot(['task.reassign']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: command.id }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(command) },
    } as unknown as SessionRuntime;
    const api = createTaskReassignApi(runtime);

    const pending = await api.reassignTask(taskId, '"v4"', {
      assigneeUserId: '00000000-0000-4000-8000-000000000902', reason: 'workload transfer',
    });
    if (pending.kind !== 'pending') throw new Error('Expected the accepted reassign command to remain pending.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({ kind: 'resource', data: { id: taskId } });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(recoverPendingCommand).toHaveBeenCalledWith(command.id, { shouldHydrateResult: expect.any(Function) });
    const recoveryPolicy = recoverPendingCommand.mock.calls[0]?.[1] as { shouldHydrateResult: () => boolean };
    expect(recoveryPolicy.shouldHydrateResult()).toBe(false);
  });
});
