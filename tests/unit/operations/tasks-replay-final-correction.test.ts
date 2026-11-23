import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { ContractResponseValidationInterceptor } from '../../../apps/api/src/common/http/contract-response.interceptor.js';
import { canonicalRequestHash } from '../../../apps/api/src/common/security/canonical-request.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { GeneratedV2Client } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/client.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { PostgresIdempotencyRepository } from '../../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { PostgresTaskReferencePolicy, PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { parse as parseYaml } from 'yaml';
import { firstValueFrom, of } from 'rxjs';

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
  permissions: new Set(['task.create', 'task.read', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign', 'organization.tree.read', 'user.list']),
  scopes: new Map([
    ['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }],
    ['ORGANIZATION', { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }],
    ['USER', { resourceType: 'USER', scopeType: 'ALL_ORG', groupIds: [] }],
  ]),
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
    get statusCode() { return state.statusCode; },
    getHeader(name: string) { return state.headers[name.toLowerCase()]; },
  };
  return { state, reply };
}

async function productionValidator() {
  const yaml = await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/openapi.yaml', import.meta.url), 'utf8');
  return createV2RuntimeValidator(parseYaml(yaml) as Record<string, unknown>);
}

function clientInput(request: Record<string, unknown>): Record<string, unknown> {
  const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
  if (operation === undefined) throw new Error('Missing JOYHO40_LOCAL operation for strict client input.');
  return {
    ...(Object.keys((request.params ?? {}) as Record<string, unknown>).length === 0 ? {} : { pathParams: request.params }),
    headers: request.headers,
    ...(request.body === undefined ? {} : { body: request.body }),
  };
}

async function consumeThroughProductionChain(
  request: Record<string, unknown>,
  output: ReturnType<typeof replyState>,
  operationId: string,
  body: unknown,
  validator: Awaited<ReturnType<typeof productionValidator>>,
): Promise<{ readonly response: unknown; readonly fetchCount: number }> {
  const interceptor = new ContractResponseValidationInterceptor(undefined as never, validator, 'JOYHO40_LOCAL');
  const context = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => output.reply }) };
  output.state.body = await firstValueFrom(interceptor.intercept(context as never, { handle: () => of(body) }));
  let fetchCount = 0;
  const client = new GeneratedV2Client({
    validator,
    fetch: async () => {
      fetchCount += 1;
      return new Response(JSON.stringify(output.state.body), { status: output.state.statusCode, headers: output.state.headers });
    },
  });
  const response = await client.call(operationId as never, clientInput(request) as never);
  return { response, fetchCount };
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

function replayTaskRow() {
  const now = new Date('2026-11-23T00:00:00.000Z');
  return {
    id: taskId,
    organization_id: organizationId,
    origin: 'MANUAL',
    task_type: 'FOLLOW_UP',
    source_type: null,
    source_id: null,
    rule_key: null,
    occurrence_key: null,
    title: 'Edited',
    description: 'Edited description',
    status: 'TODO',
    priority: 'MEDIUM',
    progress: 0,
    completion_mode: 'MANUAL_ACTION',
    assignee_user_id: null,
    owner_group_id: '00000000-0000-4000-8000-000000000004',
    due_at: null,
    time_zone: 'Asia/Shanghai',
    version: 2,
    created_by: actorId,
    updated_by: actorId,
    created_at: now,
    updated_at: now,
    owner_group_label: 'Group',
    assignee_label: null,
    created_by_label: 'Actor',
    updated_by_label: 'Actor',
    comments_count: 0,
  };
}

function replayPool(row: Record<string, unknown>) {
  const statements: string[] = [];
  const executorStatements: string[] = [];
  const referenceStatements: string[] = [];
  const taskRow = replayTaskRow();
  const referencePool = {
    statements: referenceStatements,
    async query(statement: string) {
      referenceStatements.push(statement);
      return { rows: [{}], rowCount: 1 };
    },
  };
  const pool = {
    statements,
    executorStatements,
    referencePool,
    taskQueries: 0,
    async query(statement: string) {
      statements.push(statement);
      if (statement.includes('FROM integration.idempotency_record')) return { rows: [row], rowCount: 1 };
      if (statement.includes('FROM operations.task t')) { pool.taskQueries += 1; return { rows: [taskRow], rowCount: 1 }; }
      if (statement.includes('FROM operations.task_dependency')) return { rows: [], rowCount: 0 };
      throw new Error(`Unexpected replay query: ${statement}`);
    },
    connect: async () => ({
      query: async (statement: string, values?: unknown[]) => {
        void values;
        executorStatements.push(statement);
        if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK' || statement.includes('set_config')) return { rows: [], rowCount: 0 };
        return pool.query(statement);
      },
      release() {},
    }),
  };
  return pool;
}

function actualReplayStore(pool: ReturnType<typeof replayPool>) {
  return new PostgresTasksStore(pool as never, undefined, undefined, new PostgresTaskReferencePolicy(pool.referencePool as never));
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
    const validator = await productionValidator();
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
    const validator = await productionValidator();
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
      const body = await invokeReplay(controller, fixture.operationId, request, output.reply);

      const consumed = await consumeThroughProductionChain(request, output, fixture.operationId, body, validator);
      validateV2Response(operation!, fixture.status, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
      expect(callbackCount).toBe(1);
      expect(consumed.fetchCount).toBe(1);
      expect(consumed.response).toMatchObject({ status: fixture.status, data: taskBody() });
      expect(output.state.statusCode).toBe(fixture.status);
      expect(output.state.headers.etag).toBe('"v2"');
      expect(output.state.headers.location).toBe(fixture.status === 201 ? href : undefined);
      expect(output.state.headers['content-location']).toBeUndefined();
      expect(output.state.headers['retry-after']).toBeUndefined();
    }
  });

  it('replays create and every fixed-200 Tasks operation only through its declared TaskV2 response', async () => {
    const validator = await productionValidator();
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
      const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(actualReplayStore(pool)));
      const output = replyState();
      const body = await invokeReplay(controller, fixture.operationId, request, output.reply);

      const consumed = await consumeThroughProductionChain(request, output, fixture.operationId, body, validator);
      validateV2Response(operation!, fixture.status, output.state.body, { get: (name: string) => output.state.headers[name.toLowerCase()] ?? null }, validator);
      expect(consumed.fetchCount).toBe(1);
      expect(consumed.response).toMatchObject({ status: fixture.status, data: expect.objectContaining({ id: taskId, version: 2 }) });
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
    const validator = await productionValidator();
    const request = replayRequest('createTaskV2', `bad-${headerName}`);
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    validateV2Request(request as never, operation!, validator);
    const row = succeededRow(request, 'createTaskV2', 201, {
      ETag: '"v2"', Location: href, 'Cache-Control': 'no-store', [headerName]: headerValue,
    });
    const pool = replayPool(row);
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(actualReplayStore(pool)));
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
    expect(pool.taskQueries).toBe(0);
    expect(pool.executorStatements.some((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toBe(false);
    expect(pool.statements.some((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toBe(false);

    const strictClient = new GeneratedV2Client({
      validator,
      fetch: async () => new Response(JSON.stringify(output.state.body), { status: output.state.statusCode, headers: output.state.headers }),
    });
    await expect(strictClient.call('createTaskV2', { headers: request.headers as never, body: request.body as never })).rejects.toMatchObject({ status: 500 });
  });

  it.each([
    ['Retry-After', '1'],
    ['Content-Location', '/api/v2/commands/status'],
    ['rEtRy-AfTeR', '1'],
  ])('rejects a fixed-200 receipt with undeclared %s through the real filter and strict client', async (headerName, headerValue) => {
    const validator = await productionValidator();
    const request = replayRequest('updateTaskV2', `bad-200-${headerName}`);
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    validateV2Request(request as never, operation!, validator);
    const row = succeededRow(request, 'updateTaskV2', 200, {
      ETag: '"v2"', 'Cache-Control': 'no-store', [headerName]: headerValue,
    });
    const pool = replayPool(row);
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(actualReplayStore(pool)));
    const output = replyState();
    const caught = await invokeReplay(controller, 'updateTaskV2', request, output.reply).catch((error: unknown) => error);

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
    expect(pool.taskQueries).toBe(0);

    let fetchCount = 0;
    const strictClient = new GeneratedV2Client({
      validator,
      fetch: async () => {
        fetchCount += 1;
        return new Response(JSON.stringify(output.state.body), { status: output.state.statusCode, headers: output.state.headers });
      },
    });
    await expect(strictClient.call('updateTaskV2', clientInput(request) as never)).rejects.toMatchObject({ status: 500 });
    expect(fetchCount).toBe(1);
  });

  it('keeps replay side effects and complete receipt facts byte-stable for create/update/transition/reassign', async () => {
    const validator = await productionValidator();
    const cases: Array<{ operationId: string; status: 200 | 201 }> = [
      { operationId: 'createTaskV2', status: 201 },
      { operationId: 'updateTaskV2', status: 200 },
      { operationId: 'startTaskV2', status: 200 },
      { operationId: 'reassignTaskV2', status: 200 },
    ];

    for (const fixture of cases) {
      const request = replayRequest(fixture.operationId, `facts-${fixture.operationId}`);
      const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
      validateV2Request(request as never, operation!, validator);
      const responseHeaders = fixture.status === 201
        ? { ETag: '"v2"', Location: href, 'Cache-Control': 'no-store' }
        : { ETag: '"v2"', 'Cache-Control': 'no-store' };
      const row = succeededRow(request, fixture.operationId, fixture.status, responseHeaders);
      const pool = replayPool(row);
      const store = actualReplayStore(pool);
      const callbacks = Object.fromEntries(['createTask', 'updateTask', 'transitionTask', 'reassignTask'].map((name) => {
        const original = (store as unknown as Record<string, (...args: never[]) => Promise<unknown>>)[name];
        const spy = vi.fn(original?.bind(store));
        Object.defineProperty(store, name, { value: spy, writable: true });
        return [name, spy];
      })) as Record<string, ReturnType<typeof vi.fn>>;
      const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(store));
      const beforeFacts = JSON.stringify({ row, responseHeaders, body: row.response_body, resource: { type: row.resource_type, id: row.resource_id, version: row.resource_version, href: row.resource_href }, problem: row.problem_body, terminal: row.state });

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const output = replyState();
        const body = await invokeReplay(controller, fixture.operationId, request, output.reply);
        const consumed = await consumeThroughProductionChain(request, output, fixture.operationId, body, validator);
        expect(consumed.fetchCount).toBe(1);
        expect(consumed.response).toMatchObject({ status: fixture.status, data: expect.objectContaining({ id: taskId, version: 2 }) });
        expect(output.state.headers.etag).toBe('"v2"');
        expect(output.state.headers.location).toBe(fixture.status === 201 ? href : undefined);
      }

      expect(Object.values(callbacks).every((spy) => spy.mock.calls.length === 0)).toBe(true);
      expect(pool.executorStatements.filter((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toEqual([]);
      expect(pool.referencePool.statements.filter((statement) => /^\s*(?:INSERT|UPDATE|DELETE|SAVEPOINT)\b/mu.test(statement))).toEqual([]);
      const afterFacts = JSON.stringify({ row, responseHeaders, body: row.response_body, resource: { type: row.resource_type, id: row.resource_id, version: row.resource_version, href: row.resource_href }, problem: row.problem_body, terminal: row.state });
      expect(afterFacts).toBe(beforeFacts);
    }
  });
});
