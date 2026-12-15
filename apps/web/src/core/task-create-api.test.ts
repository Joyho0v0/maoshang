import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { SessionRuntime } from './session-runtime';
import type { ApiRequest, CommandExecutionResponse, SessionSnapshot } from './types';
import { createTaskCreateApi, type TaskCreateApi } from './task-create-api';

const taskId = '00000000-0000-4000-8000-000000000512';
const body: components['schemas']['TaskCreateRequestV2'] = {
  taskType: 'FOLLOW_UP',
  title: '联系客户确认装运时间',
  priority: 'HIGH',
  ownerGroupId: '00000000-0000-4000-8000-000000000201',
  completionMode: 'MANUAL_ACTION',
};

function snapshot(capabilities: string[]): SessionSnapshot {
  return {
    status: 'authenticated',
    epoch: 4,
    identity: {
      userId: 'user-1', organizationId: 'org-1', capabilities,
      scopeSummary: { groupIds: ['00000000-0000-4000-8000-000000000201'] },
      authzVersion: 3, serverSessionEpoch: 8,
    },
  };
}

function task(): components['schemas']['TaskV2'] {
  return {
    id: taskId,
    organizationId: '00000000-0000-4000-8000-000000000001',
    origin: 'MANUAL', taskType: body.taskType, source: null, title: body.title, description: null,
    status: 'TODO', priority: body.priority, progress: 0, completionMode: 'MANUAL_ACTION',
    assignee: null, ownerGroup: { visibility: 'VISIBLE', id: body.ownerGroupId, label: '华东组' },
    dueAt: null, timeZone: 'Asia/Shanghai', dependencies: [], commentsCount: 0, capabilities: [],
    allowedTransitions: [], readonlyFields: [],
    audit: {
      createdBy: { visibility: 'REDACTED', id: null, label: null }, createdAt: '2026-12-13T00:00:00Z',
      updatedBy: { visibility: 'REDACTED', id: null, label: null }, updatedAt: '2026-12-13T00:00:00Z',
    },
    version: 1,
  };
}

describe('TaskCreateApi', () => {
  it('posts the frozen createTaskV2 body through the session command runtime', async () => {
    let request: ApiRequest | undefined;
    const runtime = {
      snapshot: snapshot(['task.create']),
      executeCommand: vi.fn(async (value: ApiRequest) => {
        request = value;
        return { status: 201, data: task(), headers: { 'X-Request-ID': 'request-1' }, commandId: 'command-1' };
      }),
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api: TaskCreateApi = createTaskCreateApi(runtime);

    await expect(api.createTask(body)).resolves.toMatchObject({ kind: 'resource', data: { id: taskId } });
    expect(runtime.executeCommand).toHaveBeenCalledOnce();
    expect(request).toMatchObject({
      apiVersion: 'v2', method: 'POST', href: '/api/v2/tasks', operationId: 'createTaskV2',
      requiresCsrf: true, body,
    });
    expect(request?.idempotencyKey).toEqual(expect.any(String));
  });

  it('refuses the command before dispatch when task.create is absent', async () => {
    const executeCommand = vi.fn();
    const runtime = {
      snapshot: snapshot(['task.read']), executeCommand,
      pendingCommands: { findByIdempotencyKey: vi.fn() },
    } as unknown as SessionRuntime;
    const api = createTaskCreateApi(runtime);

    await expect(api.createTask(body)).rejects.toMatchObject({ name: 'TaskCreateForbiddenError' });
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('returns a recoverable command for 202 and keeps the original idempotency key', async () => {
    const first = { status: 202, data: {}, headers: { 'Retry-After': '1' }, commandId: 'command-2' };
    const recovered = { status: 201, data: task(), headers: {}, commandId: 'command-2' };
    const recoverPendingCommand = vi.fn().mockResolvedValueOnce({ status: 202, data: {}, headers: {} })
      .mockResolvedValueOnce(recovered);
    const pendingCommands = {
      findByIdempotencyKey: vi.fn(),
      get: vi.fn().mockReturnValue({ id: 'command-2', idempotencyKey: 'idem-2', operationId: 'createTaskV2', status: 'in-flight', state: 'querying-status' }),
    };
    const runtime = {
      snapshot: snapshot(['task.create', 'task.read']),
      executeCommand: vi.fn().mockResolvedValue(first), recoverPendingCommand, pendingCommands,
    } as unknown as SessionRuntime;
    const api = createTaskCreateApi(runtime);
    const pending = await api.createTask(body);

    expect(pending.kind).toBe('pending');
    if (pending.kind !== 'pending') throw new Error('Expected a recoverable create command.');
    await expect(pending.recover()).resolves.toMatchObject({ kind: 'pending', commandId: 'command-2' });
    const completed = await pending.recover();
    expect(completed).toMatchObject({ kind: 'resource', data: { id: taskId } });
    expect(recoverPendingCommand).toHaveBeenCalledTimes(2);
  });

  it('preserves an unknown result as pending instead of allowing a second command', async () => {
    const command = {
      id: 'command-3', idempotencyKey: 'stable-key', operationId: 'createTaskV2',
      status: 'in-flight', state: 'result-unknown', sessionEpoch: 4,
    };
    const executeCommand = vi.fn(async (): Promise<CommandExecutionResponse<unknown>> => {
      throw new TypeError('connection lost');
    });
    const runtime = {
      snapshot: snapshot(['task.create']), executeCommand,
      pendingCommands: {
        findByIdempotencyKey: vi.fn().mockReturnValue(command), get: vi.fn().mockReturnValue(command),
      },
    } as unknown as SessionRuntime;
    const api = createTaskCreateApi(runtime);

    await expect(api.createTask(body)).resolves.toMatchObject({ kind: 'pending', commandId: 'command-3' });
    expect(executeCommand).toHaveBeenCalledOnce();
  });
});
