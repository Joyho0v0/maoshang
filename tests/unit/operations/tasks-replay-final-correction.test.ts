import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.update']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 7,
  sessionEpoch: 3,
};

function taskBody() {
  return {
    id: taskId,
    organizationId,
    origin: 'MANUAL',
    taskType: 'FOLLOW_UP',
    source: null,
    title: 'Edited',
    description: 'Edited description',
    status: 'TODO',
    priority: 'MEDIUM',
    progress: 0,
    completionMode: 'MANUAL_ACTION',
    assignee: null,
    ownerGroup: { visibility: 'VISIBLE', id: '00000000-0000-4000-8000-000000000004', label: 'Group' },
    dueAt: null,
    timeZone: 'Asia/Shanghai',
    dependencies: [],
    commentsCount: 0,
    capabilities: ['task.update'],
    allowedTransitions: [],
    readonlyFields: [],
    audit: {
      createdBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' },
      createdAt: '2026-11-23T00:00:00.000Z',
      updatedBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' },
      updatedAt: '2026-11-23T00:00:00.000Z',
    },
    version: 2,
  };
}

function replyState() {
  const state = { statusCode: 200, body: undefined as unknown, headers: {} as Record<string, string> };
  const reply = {
    header(name: string, value: string) { state.headers[name.toLowerCase()] = value; return reply; },
    code(value: number) { state.statusCode = value; return reply; },
    status(value: number) { state.statusCode = value; return reply; },
    send(value: unknown) { state.body = value; return reply; },
    type() { return reply; },
    getHeader(name: string) { return state.headers[name.toLowerCase()]; },
  };
  return { state, reply };
}

describe('R-B final correction', () => {
  it('sends a fixed-200 Tasks mutation without Location through the production contract validator', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = {
      method: 'PATCH',
      url: `/api/v2/tasks/${taskId}`,
      routeOptions: { url: '/api/v2/tasks/:taskId' },
      params: { taskId },
      query: {},
      body: { title: 'Edited' },
      headers: {
        'idempotency-key': 'update-key',
        'x-request-id': actorId,
        'x-csrf-token': 'csrf-token-value-0001',
        'if-match': '"v1"',
      },
      user: principal,
    };
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    expect(operation).toBeDefined();
    validateV2Request(request as never, operation!, validator);

    const repository = {
      execute: async (_input: unknown, work: (client: never, claim: { commandId: string }) => Promise<unknown>) => work({} as never, { commandId: '00000000-0000-4000-8000-000000000005' }),
    };
    const store = { updateTask: async () => taskBody() };
    const controller = new TasksV2Controller({} as never, repository as never, new TasksService(store as never));
    const output = replyState();
    output.state.body = await controller.update(request as never, taskId, request.body as never, output.reply as never);

    validateV2Response(operation!, 200, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
    expect(output.state.statusCode).toBe(200);
    expect(output.state.headers.etag).toBe('"v2"');
    expect(output.state.headers.location).toBeUndefined();
    expect(output.state.headers['x-request-id']).toBe(actorId);
    expect(output.state.headers['cache-control']).toBe('no-store');
  });
});
