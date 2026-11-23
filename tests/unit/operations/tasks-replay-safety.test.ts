import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { buildProblem, ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { PostgresIdempotencyRepository } from '../../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { V2Controller } from '../../../apps/api/src/modules/v2/v2.controller.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';
const groupId = '00000000-0000-4000-8000-000000000004';
const commandId = '00000000-0000-4000-8000-000000000005';
const href = `/api/v2/tasks/${taskId}`;

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.create']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 7,
  sessionEpoch: 3,
};

function taskBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const audit = {
    createdBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' },
    createdAt: '2026-11-23T00:00:00.000Z',
    updatedBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' },
    updatedAt: '2026-11-23T00:00:00.000Z',
  };
  return {
    id: taskId,
    organizationId,
    origin: 'MANUAL',
    taskType: 'FOLLOW_UP',
    source: null,
    title: 'Original',
    description: 'Original description',
    status: 'TODO',
    priority: 'MEDIUM',
    progress: 0,
    completionMode: 'MANUAL_ACTION',
    assignee: null,
    ownerGroup: { visibility: 'VISIBLE', id: groupId, label: 'Original group' },
    dueAt: null,
    timeZone: 'Asia/Shanghai',
    dependencies: [],
    commentsCount: 0,
    capabilities: ['task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reassign'],
    allowedTransitions: [{ action: 'START', operationId: 'startTaskV2', targetStatus: 'IN_PROGRESS', requirements: { reason: false, note: false, evidence: false } }],
    readonlyFields: [],
    audit,
    version: 1,
    ...overrides,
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

function succeededRow(body: Record<string, unknown>) {
  const now = new Date('2026-11-23T00:00:00.000Z');
  return {
    id: commandId,
    organization_id: organizationId,
    actor_user_id: actorId,
    operation_id: 'createTaskV2',
    key_hash: Buffer.alloc(32, 1),
    request_hash: Buffer.alloc(32, 2),
    state: 'SUCCEEDED',
    owner_token: Buffer.alloc(32, 3),
    lease_expires_at: now,
    attempt_count: 1,
    started_at: now,
    completed_at: new Date('2026-11-23T00:00:01.000Z'),
    expires_at: new Date('2026-11-24T00:00:00.000Z'),
    http_status: 201,
    response_body: body,
    response_headers: { etag: '"v1"', location: href, 'cache-control': 'no-store' },
    resource_type: 'TASK',
    resource_id: taskId,
    resource_version: 1,
    problem_body: null,
    resource_href: href,
    lease_expired: false,
    lease_remaining_ms: 0,
  };
}

describe('LB3-02 replay receipt and status safety', () => {
  it('keeps the original task receipt after the current task has been edited', async () => {
    const original = taskBody();
    const current = taskBody({ title: 'Edited', description: 'Edited description', status: 'COMPLETED', progress: 100, capabilities: [], allowedTransitions: [], version: 4 });
    const row = succeededRow(original);
    const client = {
      async query(statement: string) {
        if (statement.includes('FROM integration.idempotency_record') && statement.includes('FOR UPDATE')) return { rows: [row], rowCount: 1 };
        return { rows: [], rowCount: 1 };
      },
      release() {},
    };
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as never);
    repository.claim = async () => ({ commandId, operationId: 'createTaskV2', state: 'SUCCEEDED', startedAt: row.started_at.toISOString(), completedAt: row.completed_at.toISOString(), expiresAt: row.expires_at.toISOString(), retryAfterMs: 0, httpStatus: 201, resource: { type: 'TASK', id: taskId, version: 1, href }, resultHref: href, problem: null, attemptCount: 1, claimRole: 'TERMINAL' });
    let createCalls = 0;
    const store = {
      getTask: async () => current,
      getTaskForReplay: async () => current,
      projectReplayTask: async (_executor: unknown, _principal: unknown, stored: Record<string, unknown>) => ({ ...stored, capabilities: [], allowedTransitions: [] }),
      createTask: async () => { createCalls += 1; return current; },
    };
    const controller = new TasksV2Controller({} as never, repository, new TasksService(store as never));
    const request = {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
      user: principal, headers: { 'idempotency-key': 'same-command', 'x-request-id': actorId },
    };
    const { state, reply } = replyState();
    const body = await controller.create(request as never, request.body as never, reply as never);
    state.body = body;

    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    validateV2Response(operation!, 201, state.body, { get: (name: string) => state.headers[name.toLowerCase()] ?? null }, validator);

    expect(createCalls).toBe(0);
    expect(state.statusCode).toBe(201);
    expect(state.body).toMatchObject({ ...original, capabilities: [], allowedTransitions: [] });
    expect((state.body as Record<string, unknown>).title).toBe(original.title);
    expect((state.body as Record<string, unknown>).status).toBe(original.status);
    expect((state.body as Record<string, unknown>).version).toBe(original.version);
    expect(state.headers.etag).toBe('"v1"');
    expect(state.headers.location).toBe(href);
    expect(state.headers['idempotent-replay']).toBe('true');
  });

  it('hides a known task command status when current task authorization is lost', async () => {
    const status = {
      commandId,
      operationId: 'createTaskV2',
      state: 'SUCCEEDED',
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: '2026-11-23T00:00:01.000Z',
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 0,
      httpStatus: 201,
      resource: { resourceType: 'TASK', resourceId: taskId, href },
      resultHref: href,
      problem: null,
    };
    const repository = {
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2: async () => status,
    };
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'same-command', 'x-command-operation': 'createTaskV2', 'x-request-id': actorId },
      user: { ...principal, permissions: new Set(), scopes: new Map() },
    };
    const { reply } = replyState();
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: { authorizeCommandStatus: () => Promise<void> };
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    controller.idempotency = repository;
    controller.tasks = { authorizeCommandStatus: async () => { throw new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: actorId, retryable: false })); } };
    controller.localBusinessContract = 'JOYHO40_LOCAL';

    await expect(controller.commandStatus(request as never, reply as never)).rejects.toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
  });

  it('fails closed with 500 for a malformed stored task receipt', async () => {
    const row = succeededRow(taskBody());
    (row as { response_body: unknown }).response_body = null;
    const client = {
      async query(statement: string) {
        if (statement.includes('FROM integration.idempotency_record') && statement.includes('FOR UPDATE')) return { rows: [row], rowCount: 1 };
        return { rows: [], rowCount: 1 };
      },
      release() {},
    };
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as never);
    repository.claim = async () => ({ commandId, operationId: 'createTaskV2', state: 'SUCCEEDED', startedAt: row.started_at.toISOString(), completedAt: row.completed_at!.toISOString(), expiresAt: row.expires_at.toISOString(), retryAfterMs: 0, httpStatus: 201, resource: { type: 'TASK', id: taskId, version: 1, href }, resultHref: href, problem: null, attemptCount: 1, claimRole: 'TERMINAL' });
    const controller = new TasksV2Controller({} as never, repository, new TasksService({ getTaskForReplay: async () => { throw new Error('malformed receipt must stop before authorization'); }, projectReplayTask: async () => { throw new Error('malformed receipt must stop before projection'); } } as never));
    const request = {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
      user: principal, headers: { 'idempotency-key': 'malformed', 'x-request-id': actorId },
    };
    await expect(controller.create(request as never, request.body as never, replyState().reply as never)).rejects.toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
  });
});
