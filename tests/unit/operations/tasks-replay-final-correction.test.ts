import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { canonicalRequestHash } from '../../../apps/api/src/common/security/canonical-request.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { GeneratedV2Client } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/client.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { PostgresIdempotencyRepository } from '../../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';
const href = `/api/v2/tasks/${taskId}`;

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.update']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 7,
  sessionEpoch: 3,
};

const replayPrincipal: AuthorizationPrincipal = {
  ...principal,
  permissions: new Set(['task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign']),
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

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function succeededRow(request: Record<string, unknown>, operationId: string, status: 200 | 201, responseHeaders: Record<string, string>) {
  const now = new Date('2026-11-23T00:00:00.000Z');
  const ifMatch = typeof request.headers === 'object' && request.headers !== null && typeof (request.headers as Record<string, unknown>)['if-match'] === 'string'
    ? (request.headers as Record<string, string>)['if-match']
    : undefined;
  return {
    id: '00000000-0000-4000-8000-000000000005',
    organization_id: organizationId,
    actor_user_id: actorId,
    operation_id: operationId,
    key_hash: sha256(String((request.headers as Record<string, string>)['idempotency-key'])),
    request_hash: sha256(canonicalRequestHash({ method: String(request.method), path: String(request.url).split('?')[0] ?? String(request.url), query: {}, body: request.body, ...(ifMatch === undefined ? {} : { ifMatch }) })),
    state: 'SUCCEEDED',
    owner_token: Buffer.alloc(32, 3),
    lease_expires_at: now,
    attempt_count: 1,
    started_at: now,
    completed_at: new Date('2026-11-23T00:00:01.000Z'),
    expires_at: new Date('2026-11-24T00:00:00.000Z'),
    http_status: status,
    response_body: taskBody(),
    response_headers: responseHeaders,
    resource_type: 'TASK',
    resource_id: taskId,
    resource_version: 2,
    problem_body: null,
    resource_href: href,
    lease_expired: false,
    lease_remaining_ms: 0,
  };
}

function replayPool(row: Record<string, unknown>) {
  const statements: string[] = [];
  const pool = {
    statements,
    async query(statement: string) {
      statements.push(statement);
      if (statement.includes('FROM integration.idempotency_record')) return { rows: [row], rowCount: 1 };
      throw new Error(`Unexpected replay query: ${statement}`);
    },
    connect: async () => ({
      query: async (statement: string, values?: unknown[]) => {
        void values;
        if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK' || statement.includes('set_config')) return { rows: [], rowCount: 0 };
        return pool.query(statement);
      },
      release() {},
    }),
  };
  return pool;
}

function replayRequest(operationId: string, key: string): Record<string, unknown> {
  const fixed: Record<string, { method: string; route: string; body: Record<string, unknown> }> = {
    updateTaskV2: { method: 'PATCH', route: '/api/v2/tasks/:taskId', body: { title: 'Edited' } },
    startTaskV2: { method: 'POST', route: '/api/v2/tasks/:taskId/start', body: {} },
    completeTaskV2: { method: 'POST', route: '/api/v2/tasks/:taskId/complete', body: { note: 'complete' } },
    cancelTaskV2: { method: 'POST', route: '/api/v2/tasks/:taskId/cancel', body: { reason: 'cancel' } },
    reopenTaskV2: { method: 'POST', route: '/api/v2/tasks/:taskId/reopen', body: { reason: 'reopen' } },
    reassignTaskV2: { method: 'POST', route: '/api/v2/tasks/:taskId/reassign', body: { assigneeUserId: null, reason: 'reassign' } },
  };
  if (operationId === 'createTaskV2') {
    return {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: '00000000-0000-4000-8000-000000000004', completionMode: 'MANUAL_ACTION' },
      user: replayPrincipal, headers: { 'idempotency-key': key, 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
  }
  const input = fixed[operationId];
  if (input === undefined) throw new Error(`Unknown replay operation ${operationId}`);
  return {
    method: input.method, url: `/api/v2/tasks/${taskId}${input.route.slice('/api/v2/tasks/:taskId'.length)}`, routeOptions: { url: input.route },
    params: { taskId }, query: {}, body: input.body, user: replayPrincipal,
    headers: { 'idempotency-key': key, 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001', 'if-match': '"v1"' },
  };
}

async function invokeReplay(controller: TasksV2Controller, operationId: string, request: Record<string, unknown>, reply: ReturnType<typeof replyState>['reply']): Promise<unknown> {
  const body = request.body as never;
  switch (operationId) {
    case 'createTaskV2': return controller.create(request as never, body, reply as never);
    case 'updateTaskV2': return controller.update(request as never, taskId, body, reply as never);
    case 'startTaskV2': return controller.start(request as never, taskId, body, reply as never);
    case 'completeTaskV2': return controller.complete(request as never, taskId, body, reply as never);
    case 'cancelTaskV2': return controller.cancel(request as never, taskId, body, reply as never);
    case 'reopenTaskV2': return controller.reopen(request as never, taskId, body, reply as never);
    case 'reassignTaskV2': return controller.reassign(request as never, taskId, body, reply as never);
  }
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

  it('sends the ordinary 201/200 response for each Tasks mutation before replay is considered', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const cases: Array<{ operationId: string; status: 200 | 201 }> = [
      { operationId: 'createTaskV2', status: 201 },
      { operationId: 'updateTaskV2', status: 200 },
      { operationId: 'startTaskV2', status: 200 },
      { operationId: 'completeTaskV2', status: 200 },
      { operationId: 'cancelTaskV2', status: 200 },
      { operationId: 'reopenTaskV2', status: 200 },
      { operationId: 'reassignTaskV2', status: 200 },
    ];

    for (const fixture of cases) {
      const request = replayRequest(fixture.operationId, `ordinary-${fixture.operationId}`);
      const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
      validateV2Request(request as never, operation!, validator);
      let callbackCount = 0;
      const repository = {
        execute: async (_input: unknown, work: (client: never, claim: { commandId: string }) => Promise<unknown>) => {
          callbackCount += 1;
          return work({} as never, { commandId: '00000000-0000-4000-8000-000000000005' });
        },
      };
      const mutationStore = {
        createTask: async () => taskBody(),
        updateTask: async () => taskBody(),
        transitionTask: async () => taskBody(),
        reassignTask: async () => taskBody(),
      };
      const controller = new TasksV2Controller({} as never, repository as never, new TasksService(mutationStore as never));
      const output = replyState();
      output.state.body = await invokeReplay(controller, fixture.operationId, request, output.reply);

      validateV2Response(operation!, fixture.status, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
      expect(callbackCount).toBe(1);
      expect(output.state.statusCode).toBe(fixture.status);
      expect(output.state.headers.etag).toBe('"v2"');
      expect(output.state.headers.location).toBe(fixture.status === 201 ? href : undefined);
      expect(output.state.headers['content-location']).toBeUndefined();
      expect(output.state.headers['retry-after']).toBeUndefined();
    }
  });

  it('replays create and every fixed-200 Tasks operation only through its declared TaskV2 response', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const cases: Array<{ operationId: string; status: 200 | 201 }> = [
      { operationId: 'createTaskV2', status: 201 },
      { operationId: 'updateTaskV2', status: 200 },
      { operationId: 'startTaskV2', status: 200 },
      { operationId: 'completeTaskV2', status: 200 },
      { operationId: 'cancelTaskV2', status: 200 },
      { operationId: 'reopenTaskV2', status: 200 },
      { operationId: 'reassignTaskV2', status: 200 },
    ];

    for (const fixture of cases) {
      const request = replayRequest(fixture.operationId, `replay-${fixture.operationId}`);
      const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
      expect(operation?.operationId).toBe(fixture.operationId);
      validateV2Request(request as never, operation!, validator);
      const responseHeaders = fixture.status === 201
        ? { ETag: '"v2"', Location: href, 'Cache-Control': 'no-store' }
        : { ETag: '"v2"', 'Cache-Control': 'no-store' };
      const row = succeededRow(request, fixture.operationId, fixture.status, responseHeaders);
      const pool = replayPool(row);
      const replayStore = {
        getTaskForReplay: async () => taskBody(),
        projectReplayTask: async (_executor: unknown, _currentPrincipal: unknown, stored: unknown) => stored,
      };
      const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(replayStore as never));
      const output = replyState();
      output.state.body = await invokeReplay(controller, fixture.operationId, request, output.reply);

      validateV2Response(operation!, fixture.status, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
      expect(output.state.statusCode).toBe(fixture.status);
      expect(output.state.headers.etag).toBe('"v2"');
      expect(output.state.headers.location).toBe(fixture.status === 201 ? href : undefined);
      expect(output.state.headers['content-location']).toBeUndefined();
      expect(output.state.headers['retry-after']).toBeUndefined();
      expect(pool.statements.some((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toBe(false);
    }
  });

  it.each([
    ['Retry-After', '1'],
    ['Content-Location', '/api/v2/commands/status'],
  ])('rejects a stored create receipt with undeclared %s before replay projection', async (headerName, headerValue) => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = replayRequest('createTaskV2', `bad-${headerName}`);
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    validateV2Request(request as never, operation!, validator);
    const row = succeededRow(request, 'createTaskV2', 201, {
      ETag: '"v2"', Location: href, 'Cache-Control': 'no-store', [headerName]: headerValue,
    });
    const pool = replayPool(row);
    let projectionCalls = 0;
    const replayStore = {
      getTaskForReplay: async () => taskBody(),
      projectReplayTask: async (_executor: unknown, _currentPrincipal: unknown, stored: unknown) => { projectionCalls += 1; return stored; },
    };
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(replayStore as never));
    const output = replyState();
    const caught = await invokeReplay(controller, 'createTaskV2', request, output.reply).catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(ProblemError);
    const filter = new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL');
    filter.catch(caught, { switchToHttp: () => ({ getRequest: () => request, getResponse: () => output.reply }) } as never);

    validateV2Response(operation!, 500, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
    expect(output.state.statusCode).toBe(500);
    expect(output.state.body).toMatchObject({ status: 500, code: 'INTERNAL_ERROR', requestId: actorId, retryable: false });
    expect(output.state.headers['cache-control']).toBe('no-store');
    expect(output.state.headers.etag).toBeUndefined();
    expect(output.state.headers.location).toBeUndefined();
    expect(output.state.headers['retry-after']).toBeUndefined();
    expect(output.state.headers['content-location']).toBeUndefined();
    expect(projectionCalls).toBe(0);
    expect(pool.statements.some((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toBe(false);

    const strictClient = new GeneratedV2Client({
      validator,
      fetch: async () => new Response(JSON.stringify(output.state.body), { status: output.state.statusCode, headers: output.state.headers }),
    });
    await expect(strictClient.call('createTaskV2', { headers: request.headers as never, body: request.body as never })).rejects.toMatchObject({ status: 500 });
  });
});
