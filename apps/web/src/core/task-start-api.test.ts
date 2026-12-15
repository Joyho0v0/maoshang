import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import type { SessionRuntime } from './session-runtime';
import { taskDetailFixture } from './task-read-fixtures';
import type { ApiRequest, CommandExecutionResponse, SessionSnapshot } from './types';
import { createTaskStartApi } from './task-start-api';

const taskId = taskDetailFixture.id;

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

function startedTask(): components['schemas']['TaskV2'] {
  return { ...taskDetailFixture, status: 'IN_PROGRESS', progress: 1, version: 2 };
}

describe('TaskStartApi', () => {
  it('posts startTaskV2 with the detail ETag and returns the server task', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.start', 'task.read']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return {
          status: 200,
          data: startedTask(),
          headers: { ETag: '"v2"', 'X-Request-ID': 'request-1' },
          commandId: 'command-1',
        };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    const result = await createTaskStartApi(runtime).startTask(taskId, '"v1"');

    expect(result).toMatchObject({ kind: 'resource', data: { id: taskId, status: 'IN_PROGRESS' }, etag: '"v2"' });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: `/api/v2/tasks/${taskId}/start`,
      operationId: 'startTaskV2', requiresCsrf: true, body: {}, etag: '"v1"',
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('does not dispatch without the task.start functional permission', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;

    await expect(createTaskStartApi(runtime).startTask(taskId, '"v1"'))
      .rejects.toMatchObject({ name: 'TaskStartForbiddenError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('recovers an accepted start with the original command key', async () => {
    const pendingCommand = {
      id: 'command-2', idempotencyKey: 'same-key', operationId: 'startTaskV2',
      status: 'in-flight', state: 'querying-status', sessionEpoch: 4,
    };
    const recoverPendingCommand = vi.fn().mockResolvedValue({
      status: 200, data: startedTask(), headers: { ETag: '"v2"' },
    });
    const runtime = {
      snapshot: snapshot(['task.start', 'task.read']),
      executeCommand: vi.fn().mockResolvedValue({ status: 202, data: {}, headers: {}, commandId: 'command-2' }),
      recoverPendingCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn(), get: vi.fn().mockReturnValue(pendingCommand) },
    } as unknown as SessionRuntime;
    const api = createTaskStartApi(runtime);

    const pending = await api.startTask(taskId, '"v1"');
    expect(pending.kind).toBe('pending');
    if (pending.kind !== 'pending') throw new Error('Expected a pending task start.');
    expect(pending.idempotencyKey).toBe('same-key');
    await expect(pending.recover()).resolves.toMatchObject({
      kind: 'resource', data: { status: 'IN_PROGRESS' }, etag: '"v2"',
    });
    expect(recoverPendingCommand).toHaveBeenCalledWith('command-2', {
      shouldHydrateResult: expect.any(Function),
    });
  });

  it('returns a pending result after an unknown transport outcome instead of issuing another start', async () => {
    const command = {
      id: 'command-3', idempotencyKey: 'stable-key', operationId: 'startTaskV2',
      status: 'in-flight', state: 'result-unknown', sessionEpoch: 4,
    };
    const executeCommand = vi.fn(async (): Promise<CommandExecutionResponse<unknown>> => {
      throw new TypeError('connection lost');
    });
    const runtime = {
      snapshot: snapshot(['task.start']), executeCommand,
      pendingCommands: {
        findByIdempotencyKey: vi.fn().mockReturnValue(command),
        get: vi.fn().mockReturnValue(command),
      },
    } as unknown as SessionRuntime;

    await expect(createTaskStartApi(runtime).startTask(taskId, '"v1"'))
      .resolves.toMatchObject({ kind: 'pending', idempotencyKey: 'stable-key' });
    expect(executeCommand).toHaveBeenCalledOnce();
  });
});
