import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildProblem, ProblemError, RecoverableProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { canonicalRequestHash } from '../../../apps/api/src/common/security/canonical-request.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { PostgresIdempotencyRepository } from '../../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { PostgresTasksStore, PostgresTaskReferencePolicy } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { V2Controller } from '../../../apps/api/src/modules/v2/v2.controller.js';
import { CommandStatusController } from '../../../apps/api/src/modules/integration/command-status/command-status.controller.js';
import { CommandFailureError, IdempotencyConflictError } from '../../../apps/api/src/modules/integration/idempotency/in-memory-idempotency-store.js';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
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

function failedRow(problem: Record<string, unknown>, key: string, body: Record<string, unknown>) {
  const now = new Date('2026-11-23T00:00:00.000Z');
  return {
    id: commandId,
    organization_id: organizationId,
    actor_user_id: actorId,
    operation_id: 'createTaskV2',
    key_hash: sha256(key),
    request_hash: sha256(canonicalRequestHash({ method: 'POST', path: '/api/v2/tasks', query: {}, body })),
    state: 'FAILED',
    owner_token: Buffer.alloc(32, 3),
    lease_expires_at: now,
    attempt_count: 1,
    started_at: now,
    completed_at: new Date('2026-11-23T00:00:01.000Z'),
    expires_at: new Date('2026-11-24T00:00:00.000Z'),
    http_status: Number(problem.status),
    response_body: null,
    response_headers: null,
    resource_type: null,
    resource_id: null,
    resource_version: null,
    problem_body: problem,
    resource_href: null,
    lease_expired: false,
    lease_remaining_ms: 0,
  };
}

function replayPool(row: Record<string, unknown>, current?: Record<string, unknown>) {
  const statements: string[] = [];
  const pool = {
    statements,
    async query(statement: string, _values?: unknown[]) {
      void _values;
      statements.push(statement);
      if (statement.includes('FROM integration.idempotency_record')) return { rows: [row], rowCount: 1 };
      if (statement.startsWith('SELECT t.*,g.name')) return { rows: current === undefined ? [] : [current], rowCount: current === undefined ? 0 : 1 };
      if (statement.includes('FROM operations.task_dependency')) return { rows: [], rowCount: 0 };
      if (statement.includes("t.status IN ('IN_PROGRESS','COMPLETED')")) return { rows: [], rowCount: 0 };
      throw new Error(`Unexpected replay query: ${statement}`);
    },
    connect: async () => ({
      query: async (statement: string, values?: unknown[]) => {
        if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK' || statement.includes('set_config')) return { rows: [], rowCount: 0 };
        return pool.query(statement, values);
      },
      release() {},
    }),
  };
  return pool;
}

function taskRow(overrides: Record<string, unknown> = {}) {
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
    status: 'COMPLETED',
    priority: 'MEDIUM',
    progress: 100,
    completion_mode: 'MANUAL_ACTION',
    assignee_user_id: null,
    owner_group_id: groupId,
    due_at: null,
    time_zone: 'Asia/Shanghai',
    version: 4,
    created_by: actorId,
    updated_by: actorId,
    created_at: now,
    updated_at: now,
    owner_group_label: 'Edited group',
    assignee_label: null,
    created_by_label: 'Actor',
    updated_by_label: 'Actor',
    comments_count: 0,
    ...overrides,
  };
}

function sha256(value: string): Buffer<ArrayBuffer> {
  return createHash('sha256').update(value, 'utf8').digest() as Buffer<ArrayBuffer>;
}

function validateCreateRequest(request: Record<string, unknown>, validator: ReturnType<typeof createV2RuntimeValidator>): void {
  const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
  expect(operation).toBeDefined();
  validateV2Request(request as never, operation!, validator);
}

describe('LB3-02 replay receipt and status safety', () => {
  it('keeps the original task receipt after the current task has been edited', async () => {
    const original = taskBody();
    const request = {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
      user: principal, headers: { 'idempotency-key': 'same-command', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    validateCreateRequest(request, validator);
    const row = succeededRow(original);
    row.key_hash = sha256('same-command');
    row.request_hash = sha256(canonicalRequestHash({ method: 'POST', path: '/api/v2/tasks', query: {}, body: request.body }));
    expect(row.key_hash.equals(sha256('same-command'))).toBe(true);
    expect(row.request_hash.equals(sha256(canonicalRequestHash({ method: 'POST', path: '/api/v2/tasks', query: {}, body: request.body })))).toBe(true);
    const pool = {
      async query(statement: string, values?: unknown[]) {
        if (statement.includes('FROM integration.idempotency_record')) {
          if (statement.includes('WHERE organization_id')) {
            expect(values?.[0]).toBe(organizationId);
            expect(values?.[1]).toBe(actorId);
            expect(values?.[2]).toBe('createTaskV2');
            expect((values?.[3] as Buffer).equals(row.key_hash)).toBe(true);
          }
          return { rows: [row], rowCount: 1 };
        }
        if (statement.startsWith('SELECT t.*,g.name')) return { rows: [taskRow()], rowCount: 1 };
        if (statement.includes('FROM operations.task_dependency')) return { rows: [], rowCount: 0 };
        if (statement.includes("t.status IN ('IN_PROGRESS','COMPLETED')")) return { rows: [], rowCount: 0 };
        throw new Error(`Unexpected replay query: ${statement}`);
      },
      connect: async () => ({ query: async (statement: string, values?: unknown[]) => {
        if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK' || statement.includes('set_config')) return { rows: [], rowCount: 0 };
        return pool.query(statement, values);
      }, release() {} }),
    };
    const repository = new PostgresIdempotencyRepository(pool as never);
    const referencePool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const store = new PostgresTasksStore(pool as never, undefined, undefined, new PostgresTaskReferencePolicy(referencePool as never));
    const controller = new TasksV2Controller(pool as never, repository, new TasksService(store));
    const { state, reply } = replyState();
    const body = await controller.create(request as never, request.body as never, reply as never);
    state.body = body;

    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    validateV2Response(operation!, 201, state.body, { get: (name: string) => state.headers[name.toLowerCase()] ?? null }, validator);

    expect(state.statusCode).toBe(201);
    const replayed = state.body as Record<string, unknown>;
    expect(replayed).toMatchObject({
      id: original.id, organizationId: original.organizationId, origin: original.origin, taskType: original.taskType,
      source: original.source, title: original.title, description: original.description, status: original.status,
      priority: original.priority, progress: original.progress, completionMode: original.completionMode,
      assignee: original.assignee, ownerGroup: { visibility: 'REDACTED', id: null, label: null }, dueAt: original.dueAt,
      timeZone: original.timeZone, dependencies: original.dependencies, commentsCount: original.commentsCount,
      version: original.version, audit: original.audit,
    });
    expect((replayed.capabilities as string[]).every((capability) => (original.capabilities as string[]).includes(capability))).toBe(true);
    expect((replayed.allowedTransitions as Array<{ action: string; operationId: string; targetStatus: string }>).every((transition) => (original.allowedTransitions as Array<{ action: string; operationId: string; targetStatus: string }>).some((candidate) => candidate.action === transition.action && candidate.operationId === transition.operationId && candidate.targetStatus === transition.targetStatus))).toBe(true);
    expect(replayed.readonlyFields).toEqual(expect.arrayContaining(original.readonlyFields as unknown[]));
    expect(state.headers.etag).toBe('"v1"');
    expect(state.headers.location).toBe(href);
    expect(state.headers['idempotent-replay']).toBe('true');
  });

  it('authorizes a real FAILED replay before sending the stored Problem', async () => {
    const body = { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' };
    const originalProblem = buildProblem({
      status: 409,
      code: 'STATE_CONFLICT',
      title: 'State conflict',
      requestId: actorId,
      retryable: false,
      meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'INVALID_STATE', currentState: 'COMPLETED' },
    });
    const row = failedRow(originalProblem as unknown as Record<string, unknown>, 'failed-replay-key', body);
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const makeRequest = (requestId: string) => ({
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {}, body,
      user: principal, headers: { 'idempotency-key': 'failed-replay-key', 'x-request-id': requestId, 'x-csrf-token': 'csrf-token-value-0001' },
    });
    const filter = new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL');
    const send = async (controller: TasksV2Controller, request: Record<string, unknown>) => {
      validateCreateRequest(request, validator);
      const output = replyState();
      const caught = await controller.create(request as never, body as never, output.reply as never).catch((error: unknown) => error);
      expect(caught).toBeInstanceOf(ProblemError);
      filter.catch(caught, { switchToHttp: () => ({ getRequest: () => request, getResponse: () => output.reply }) } as never);
      return output;
    };

    const hiddenPool = replayPool(row);
    const hiddenController = new TasksV2Controller(hiddenPool as never, new PostgresIdempotencyRepository(hiddenPool as never), new TasksService(new PostgresTasksStore(hiddenPool as never)));
    const hidden = await send(hiddenController, makeRequest('00000000-0000-4000-8000-000000000006'));
    expect(hidden.state.statusCode).toBe(404);
    expect(hidden.state.body).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND', requestId: '00000000-0000-4000-8000-000000000006' });
    expect(hidden.state.body).not.toHaveProperty('meta.resourceId');

    const visiblePool = replayPool(row, taskRow());
    const visibleController = new TasksV2Controller(visiblePool as never, new PostgresIdempotencyRepository(visiblePool as never), new TasksService(new PostgresTasksStore(visiblePool as never)));
    const first = await send(visibleController, makeRequest(actorId));
    const second = await send(visibleController, makeRequest('00000000-0000-4000-8000-000000000007'));
    for (const output of [first, second]) {
      expect(output.state.statusCode).toBe(409);
      expect(output.state.body).toMatchObject({ status: 409, code: 'STATE_CONFLICT', meta: originalProblem.meta });
      expect(output.state.body).not.toHaveProperty('meta.currentTask');
      expect(output.state.headers['cache-control']).toBe('no-store');
      expect(output.state.headers['idempotent-replay']).toBe('true');
    }
    expect(first.state.body).toMatchObject({ requestId: actorId });
    expect(second.state.body).toMatchObject({ requestId: '00000000-0000-4000-8000-000000000007' });
    expect(visiblePool.statements.some((statement: string) => /\b(INSERT|UPDATE|DELETE)\b/u.test(statement))).toBe(false);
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
    const taskPool = { query: async (statement: string) => {
      if (statement.startsWith('SELECT t.*,g.name')) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    } };
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: TasksService;
      pool: typeof taskPool;
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    controller.idempotency = repository;
    controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
    controller.pool = taskPool;
    controller.localBusinessContract = 'JOYHO40_LOCAL';

    await expect(controller.commandStatus(request as never, reply as never)).rejects.toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
  });

  it('preserves unlocated FAILED and recovery status states without inventing a Task', async () => {
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'status-key', 'x-command-operation': 'createTaskV2', 'x-request-id': actorId }, user: principal,
    };
    const taskPool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const problem = buildProblem({ status: 400, code: 'VALIDATION_FAILED', title: 'Validation failed', requestId: actorId, retryable: false, violations: [{ field: 'body', code: 'INVALID_BODY', message: 'Invalid body.' }] });
    const cases = [
      { state: 'IN_PROGRESS', completedAt: null, retryAfterMs: 1000, httpStatus: null, problem: null },
      { state: 'RECOVERY_REQUIRED', completedAt: null, retryAfterMs: 0, httpStatus: null, problem: null },
      { state: 'FAILED', completedAt: '2026-11-23T00:00:01.000Z', retryAfterMs: 0, httpStatus: 400, problem },
    ] as const;
    for (const expected of cases) {
      const status = { commandId, operationId: 'createTaskV2', startedAt: '2026-11-23T00:00:00.000Z', expiresAt: '2026-11-24T00:00:00.000Z', resource: null, resultHref: null, ...expected };
      const repository = { withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never), statusByKeyV2: async () => status };
      const controller = Object.create(V2Controller.prototype) as { commandStatus: V2Controller['commandStatus']; idempotency: typeof repository; tasks: TasksService; pool: typeof taskPool; localBusinessContract: 'JOYHO40_LOCAL' };
      controller.idempotency = repository;
      controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
      controller.pool = taskPool;
      controller.localBusinessContract = 'JOYHO40_LOCAL';
      const output = replyState();
      const result = await controller.commandStatus(request as never, output.reply as never);
      expect(result).toMatchObject({ state: expected.state, resource: null });
      if (expected.state === 'IN_PROGRESS') expect(output.state.headers['retry-after']).toBe('1');
      if (expected.state === 'RECOVERY_REQUIRED') expect(output.state.headers['retry-after']).toBe('1');
      if (expected.state === 'FAILED') {
        const { violations, ...withoutLegacyViolations } = problem;
        expect(result.problem).toMatchObject({ ...withoutLegacyViolations, meta: { ...(problem.meta ?? {}), violations } });
        expect(result.problem).not.toHaveProperty('violations');
      } else {
        expect(result.problem).toEqual(expected.problem);
      }
    }
  });

  it('hides a known FAILED task when the only reliable target is the original resourceHref', async () => {
    const originalProblem = buildProblem({
      status: 412,
      code: 'PRECONDITION_FAILED',
      title: 'Precondition failed',
      requestId: actorId,
      retryable: false,
      meta: { kind: 'VERSION_CONFLICT', currentVersion: 4, currentEtag: '"v4"', resourceHref: href },
    });
    const status = {
      commandId,
      operationId: 'updateTaskV2',
      state: 'FAILED' as const,
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: '2026-11-23T00:00:01.000Z',
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 0,
      httpStatus: 412,
      resource: null,
      resultHref: null,
      problem: originalProblem,
    };
    const repository = {
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2: async () => status,
    };
    const taskPool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: TasksService;
      pool: typeof taskPool;
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    controller.idempotency = repository;
    controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
    controller.pool = taskPool;
    controller.localBusinessContract = 'JOYHO40_LOCAL';
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'href-status-key', 'x-command-operation': 'updateTaskV2', 'x-request-id': actorId }, user: principal,
    };

    await expect(controller.commandStatus(request as never, replyState().reply as never)).rejects.toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
  });

  it('authorizes a resourceHref FAILED outcome after a real 55P03 bounded wait', async () => {
    const problem = buildProblem({
      status: 412,
      code: 'PRECONDITION_FAILED',
      title: 'Precondition failed',
      requestId: actorId,
      retryable: false,
      meta: { kind: 'VERSION_CONFLICT', currentVersion: 4, currentEtag: '"v4"', resourceHref: href },
    });
    const row = failedRow(problem as unknown as Record<string, unknown>, 'waited-key', { title: 'Original' });
    (row as { operation_id: string }).operation_id = 'updateTaskV2';
    row.request_hash = sha256(canonicalRequestHash({ method: 'PATCH', path: `/api/v2/tasks/${taskId}`, query: {}, body: { title: 'Original' }, ifMatch: '"v4"' }));
    const pool = replayPool(row);
    const repository = new PostgresIdempotencyRepository(pool as never);
    repository.claim = async () => { throw Object.assign(new Error('lock timeout'), { code: '55P03' }); };
    const controller = new TasksV2Controller(pool as never, repository, new TasksService(new PostgresTasksStore(pool as never)));
    const request = {
      method: 'PATCH', url: `/api/v2/tasks/${taskId}`, routeOptions: { url: '/api/v2/tasks/:taskId' }, params: { taskId }, query: {},
      body: { title: 'Original' }, user: { ...principal, permissions: new Set(['task.update']) },
      headers: { 'idempotency-key': 'waited-key', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001', 'if-match': '"v4"' },
    };
    const output = replyState();
    const caught = await controller.update(request as never, taskId, request.body as never, output.reply as never).catch((error: unknown) => error);
    expect(caught).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
    expect(pool.statements.filter((statement: string) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/u.test(statement))).toHaveLength(0);
  });

  it('hides a known unlocated Tasks failure when the current mutation permission is gone', async () => {
    const originalProblem = buildProblem({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      requestId: actorId,
      retryable: false,
      violations: [{ field: 'body', code: 'INVALID_BODY', message: 'Invalid body.' }],
    });
    const status = {
      commandId,
      operationId: 'createTaskV2',
      state: 'FAILED' as const,
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: '2026-11-23T00:00:01.000Z',
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 0,
      httpStatus: 400,
      resource: null,
      resultHref: null,
      problem: originalProblem,
    };
    const repository = {
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2: async () => status,
    };
    const taskPool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: TasksService;
      pool: typeof taskPool;
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    controller.idempotency = repository;
    controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
    controller.pool = taskPool;
    controller.localBusinessContract = 'JOYHO40_LOCAL';
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'unlocated-status-key', 'x-command-operation': 'createTaskV2', 'x-request-id': actorId },
      user: { ...principal, permissions: new Set(), scopes: new Map() },
    };

    await expect(controller.commandStatus(request as never, replyState().reply as never)).rejects.toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
  });

  it('fails closed when the local Tasks security provider is absent', async () => {
    const status = {
      commandId,
      operationId: 'createTaskV2',
      state: 'SUCCEEDED' as const,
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
    const taskPool = { query: async () => ({ rows: [taskRow()], rowCount: 1 }) };
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: TasksService | undefined;
      pool: typeof taskPool;
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    controller.idempotency = repository;
    controller.tasks = undefined;
    controller.pool = taskPool;
    controller.localBusinessContract = 'JOYHO40_LOCAL';
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'missing-provider-key', 'x-command-operation': 'createTaskV2', 'x-request-id': actorId }, user: principal,
    };
    await expect(controller.commandStatus(request as never, replyState().reply as never)).rejects.toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
  });

  it('keeps a missing command distinct from a known hidden Task command', async () => {
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'missing-key', 'x-command-operation': 'createTaskV2', 'x-request-id': actorId }, user: principal,
    };
    const repository = { withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never), statusByKeyV2: async () => undefined };
    const taskPool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const controller = Object.create(V2Controller.prototype) as { commandStatus: V2Controller['commandStatus']; idempotency: typeof repository; tasks: TasksService; pool: typeof taskPool; localBusinessContract: 'JOYHO40_LOCAL' };
    controller.idempotency = repository;
    controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
    controller.pool = taskPool;
    controller.localBusinessContract = 'JOYHO40_LOCAL';
    await expect(controller.commandStatus(request as never, replyState().reply as never)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
  });

  it.each(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2'].flatMap((operationId) => ['IN_PROGRESS', 'RECOVERY_REQUIRED', 'FAILED', 'SUCCEEDED'].map((state) => ({ operationId, state }))))(
    'hides unauthorized $operationId $state command status with the same not-found response', async ({ operationId, state }) => {
      const status = {
        commandId,
        operationId,
        state,
        startedAt: '2026-11-23T00:00:00.000Z',
        completedAt: state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED' ? null : '2026-11-23T00:00:01.000Z',
        expiresAt: '2026-11-24T00:00:00.000Z',
        retryAfterMs: state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED' ? 1000 : 0,
        httpStatus: state === 'SUCCEEDED' ? 201 : state === 'FAILED' ? 400 : null,
        resource: null,
        resultHref: null,
        problem: null,
      };
      const repository = {
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({ status, authorizationResource: { type: 'TASK', id: taskId, href } }),
      };
      const taskPool = { query: async () => ({ rows: [], rowCount: 0 }) };
      const controller = Object.create(V2Controller.prototype) as {
        commandStatus: V2Controller['commandStatus'];
        idempotency: typeof repository;
        tasks: TasksService;
        pool: typeof taskPool;
        localBusinessContract: 'JOYHO40_LOCAL';
      };
      controller.idempotency = repository;
      controller.tasks = new TasksService(new PostgresTasksStore(taskPool as never));
      controller.pool = taskPool;
      controller.localBusinessContract = 'JOYHO40_LOCAL';
      const request = {
        method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
        headers: { 'idempotency-key': 'known-hidden-key', 'x-command-operation': operationId, 'x-request-id': actorId }, user: { ...principal, permissions: new Set(), scopes: new Map() },
      };
      const output = replyState();

      await expect(controller.commandStatus(request as never, output.reply as never)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
      expect(output.state.headers).toEqual({});
    },
  );

  it.each(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2'].flatMap((operationId) => ['IN_PROGRESS', 'RECOVERY_REQUIRED', 'FAILED', 'SUCCEEDED'].map((state) => ({ operationId, state }))))(
    'returns authorized $operationId $state command status without its internal locator', async ({ operationId, state }) => {
      const pending = state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED';
      const status = {
        commandId,
        operationId,
        state,
        startedAt: '2026-11-23T00:00:00.000Z',
        completedAt: pending ? null : '2026-11-23T00:00:01.000Z',
        expiresAt: '2026-11-24T00:00:00.000Z',
        retryAfterMs: pending ? 1000 : 0,
        httpStatus: state === 'SUCCEEDED' ? 201 : state === 'FAILED' ? 400 : null,
        resource: null,
        resultHref: null,
        problem: null,
      };
      const locator = { type: 'TASK', id: taskId, href };
      const repository = {
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({ status, authorizationResource: locator }),
      };
      let authorizedLocator: unknown;
      const tasks = { authorizeCommandStatus: async (_principal: unknown, _operationId: string, command: { authorizationResource?: unknown }) => { authorizedLocator = command.authorizationResource; } };
      const controller = Object.create(V2Controller.prototype) as {
        commandStatus: V2Controller['commandStatus'];
        idempotency: typeof repository;
        tasks: typeof tasks;
        pool: { query: () => Promise<{ rows: never[]; rowCount: number }> };
        localBusinessContract: 'JOYHO40_LOCAL';
      };
      controller.idempotency = repository;
      controller.tasks = tasks;
      controller.pool = { query: async () => ({ rows: [], rowCount: 0 }) };
      controller.localBusinessContract = 'JOYHO40_LOCAL';
      const permission = operationId === 'createTaskCommentV2' ? 'task.comment' : 'task.dependency';
      const request = {
        method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
        headers: { 'idempotency-key': `authorized-${operationId}-${state}`, 'x-command-operation': operationId, 'x-request-id': actorId },
        user: { ...principal, permissions: new Set([permission]) },
      };
      const output = replyState();
      const result = await controller.commandStatus(request as never, output.reply as never);

      expect(result).toMatchObject({ state, resource: null });
      expect(result).not.toHaveProperty('authorizationResource');
      expect(authorizedLocator).toEqual(locator);
      expect(output.state.headers['retry-after']).toBe(pending ? '1' : undefined);
    },
  );

  it('does not read Task command status when the local Tasks routes are disabled', async () => {
    let lookups = 0;
    const repository = {
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2ForAuthorization: async () => { lookups += 1; return undefined; },
      statusByKeyV2: async () => { lookups += 1; return undefined; },
    };
    const controller = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof repository;
      tasks: undefined;
      pool: { query: () => Promise<{ rows: never[]; rowCount: number }> };
      localBusinessContract: 'DISABLED';
    };
    controller.idempotency = repository;
    controller.tasks = undefined;
    controller.pool = { query: async () => ({ rows: [], rowCount: 0 }) };
    controller.localBusinessContract = 'DISABLED';
    const request = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'local-disabled-key', 'x-command-operation': 'createTaskCommentV2', 'x-request-id': actorId }, user: principal,
    };

    await expect(controller.commandStatus(request as never, replyState().reply as never)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
    expect(lookups).toBe(0);
  });

  it.each(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2'])(
    'does not expose v1 %s status through the shared ledger', async (operationId) => {
      let lookups = 0;
      const controller = new CommandStatusController({ getByKey: async () => { lookups += 1; return undefined; } } as never);
      const request = {
        headers: { 'idempotency-key': 'legacy-task-key', 'x-command-operation': operationId, 'x-request-id': actorId },
        user: principal,
      };
      await expect(controller.getStatus(request as never, replyState().reply as never, 'legacy-task-key', operationId)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
      expect(lookups).toBe(0);
    },
  );

  it('authorizes Task command replay exceptions with the ledger parent before exposing headers or conflict details', async () => {
    const taskPermissionPrincipal = { ...principal, permissions: new Set(['task.dependency']) };
    const ledgerParent = '00000000-0000-1000-8000-000000000099';
    let authorizationLocator: unknown;
    const repository = {
      execute: async () => { throw new IdempotencyConflictError(); },
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2ForAuthorization: async () => ({
        status: { commandId, operationId: 'addTaskDependencyV2', state: 'FAILED', startedAt: '', completedAt: '', expiresAt: '', retryAfterMs: 0, httpStatus: 409, resource: null, resultHref: null, problem: null },
        authorizationResource: { type: 'TASK', id: ledgerParent, href: `/api/v2/tasks/${ledgerParent}` },
      }),
    };
    const tasks = {
      authorizeCommandStatus: async (_principal: unknown, _operationId: string, status: { authorizationResource?: unknown }) => {
        authorizationLocator = status.authorizationResource;
        throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      },
    };
    const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
    const request = {
      method: 'POST', url: `/api/v2/tasks/${taskId}/dependencies`, routeOptions: { url: '/api/v2/tasks/:taskId/dependencies' }, params: { taskId }, query: {},
      body: { dependsOnTaskId: groupId }, user: taskPermissionPrincipal,
      headers: { 'idempotency-key': 'conflicting-key', 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const output = replyState();

    await expect(controller.addDependency(request as never, taskId, request.body as never, output.reply as never)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
    expect(authorizationLocator).toEqual({ type: 'TASK', id: ledgerParent, href: `/api/v2/tasks/${ledgerParent}` });
    expect(output.state.headers).toEqual({});
  });

  it('keeps an authorized Task idempotency conflict and failure replay visible', async () => {
    const taskPermissionPrincipal = { ...principal, permissions: new Set(['task.dependency']) };
    const authorizationResource = { type: 'TASK', id: taskId, href };
    const tasks = { authorizeCommandStatus: async () => undefined };
    const makeController = (execute: () => Promise<never>) => new TasksV2Controller({} as never, {
      execute,
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2ForAuthorization: async () => ({ status: { commandId, operationId: 'addTaskDependencyV2', state: 'FAILED', startedAt: '', completedAt: '', expiresAt: '', retryAfterMs: 0, httpStatus: 409, resource: null, resultHref: null, problem: null }, authorizationResource }),
    } as never, tasks as never);
    const request = {
      method: 'POST', url: `/api/v2/tasks/${taskId}/dependencies`, routeOptions: { url: '/api/v2/tasks/:taskId/dependencies' }, params: { taskId }, query: {},
      body: { dependsOnTaskId: groupId }, user: taskPermissionPrincipal,
      headers: { 'idempotency-key': 'known-key', 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const conflictOutput = replyState();
    const conflictController = makeController(async () => { throw new IdempotencyConflictError(); });
    await expect(conflictController.addDependency(request as never, taskId, request.body as never, conflictOutput.reply as never)).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(conflictOutput.state.headers).toEqual({});

    const failureOutput = replyState();
    const problem = buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored failure', requestId: actorId, retryable: false });
    const failureController = makeController(async () => { throw new CommandFailureError(problem, true); });
    await expect(failureController.addDependency(request as never, taskId, request.body as never, failureOutput.reply as never)).rejects.toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(failureOutput.state.headers['idempotent-replay']).toBe('true');
  });

  it.each([
    ['failed replay', (problem: ReturnType<typeof buildProblem>) => new CommandFailureError(problem, true)],
    ['recovery response', (problem: ReturnType<typeof buildProblem>) => new RecoverableProblemError(problem)],
  ])('hides %s details and headers after current parent authorization is revoked', async (_name, makeFailure) => {
    const taskPermissionPrincipal = { ...principal, permissions: new Set(['task.dependency']) };
    const authorizationResource = { type: 'TASK', id: taskId, href };
    const repository = {
      execute: async () => { throw makeFailure(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Stored dependency failure', requestId: actorId, retryable: true, meta: { kind: 'IDEMPOTENCY', operationId: 'addTaskDependencyV2', commandStatusHref: '/api/v2/commands/status' } })); },
      withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2ForAuthorization: async () => ({ status: { commandId, operationId: 'addTaskDependencyV2', state: 'FAILED', startedAt: '', completedAt: '', expiresAt: '', retryAfterMs: 0, httpStatus: 503, resource: null, resultHref: null, problem: null }, authorizationResource }),
    };
    const tasks = { authorizeCommandStatus: async () => { throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); } };
    const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
    const request = {
      method: 'POST', url: `/api/v2/tasks/${taskId}/dependencies`, routeOptions: { url: '/api/v2/tasks/:taskId/dependencies' }, params: { taskId }, query: {},
      body: { dependsOnTaskId: groupId }, user: taskPermissionPrincipal,
      headers: { 'idempotency-key': 'hidden-failure-key', 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const output = replyState();

    await expect(controller.addDependency(request as never, taskId, request.body as never, output.reply as never)).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
    expect(output.state.headers).toEqual({});
  });

  it.each([
    ['addTaskDependencyV2', 'task.dependency', 'add'],
    ['removeTaskDependencyV2', 'task.dependency', 'remove'],
    ['createTaskCommentV2', 'task.comment', 'comment'],
  ] as const)(
    'hides a first terminal authorization failure for %s with the same command-not-found response as a replay',
    async (operationId, permission, action) => {
      const deniedProblem = buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: actorId, retryable: false });
      const status = {
        commandId,
        operationId,
        state: 'FAILED',
        startedAt: '2026-12-14T00:00:00.000Z',
        completedAt: '2026-12-14T00:00:01.000Z',
        expiresAt: '2026-12-15T00:00:00.000Z',
        retryAfterMs: 0,
        httpStatus: 404,
        resource: null,
        resultHref: null,
        problem: deniedProblem,
      };
      const repository = {
        execute: async () => { throw new ProblemError(deniedProblem); },
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({ status, authorizationResource: { type: 'TASK', id: taskId, href } }),
      };
      const tasks = { authorizeCommandStatus: async () => { throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); } };
      const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
      const url = action === 'comment' ? `/api/v2/tasks/${taskId}/comments` : action === 'remove' ? `/api/v2/tasks/${taskId}/dependencies/${groupId}` : `/api/v2/tasks/${taskId}/dependencies`;
      const body = action === 'comment' ? { body: 'comment text', fileIds: [] } : action === 'remove' ? { reason: 'remove dependency' } : { dependsOnTaskId: groupId };
      const request = {
        method: action === 'remove' ? 'DELETE' : 'POST', url,
        routeOptions: { url: action === 'comment' ? '/api/v2/tasks/:taskId/comments' : action === 'remove' ? '/api/v2/tasks/:taskId/dependencies/:dependsOnTaskId' : '/api/v2/tasks/:taskId/dependencies' },
        params: { taskId, ...(action === 'remove' ? { dependsOnTaskId: groupId } : {}) }, query: {}, body,
        user: { ...principal, permissions: new Set([permission]) },
        headers: { 'idempotency-key': `denied-${operationId}`, 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
      };
      const output = replyState();
      const invoke = action === 'comment'
        ? controller.createComment(request as never, taskId, body as never, output.reply as never)
        : action === 'remove'
          ? controller.removeDependency(request as never, taskId, groupId, body as never, output.reply as never)
          : controller.addDependency(request as never, taskId, body as never, output.reply as never);

      await expect(invoke).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
      expect(output.state.headers).toEqual({});
    },
  );

  it.each([
    ['addTaskDependencyV2', 'task.dependency', 'add'],
    ['removeTaskDependencyV2', 'task.dependency', 'remove'],
    ['createTaskCommentV2', 'task.comment', 'comment'],
  ] as const)(
    'hides a scope-lost success replay for %s before returning replay headers',
    async (operationId, permission, action) => {
      const repository = {
        execute: async () => { throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); },
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({
          status: { commandId, operationId, state: 'SUCCEEDED', startedAt: '', completedAt: '', expiresAt: '', retryAfterMs: 0, httpStatus: 200, resource: null, resultHref: null, problem: null },
          authorizationResource: { type: 'TASK', id: taskId, href },
        }),
      };
      const tasks = { authorizeCommandStatus: async () => { throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); } };
      const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
      const url = action === 'comment' ? `/api/v2/tasks/${taskId}/comments` : action === 'remove' ? `/api/v2/tasks/${taskId}/dependencies/${groupId}` : `/api/v2/tasks/${taskId}/dependencies`;
      const body = action === 'comment' ? { body: 'comment text', fileIds: [] } : action === 'remove' ? { reason: 'remove dependency' } : { dependsOnTaskId: groupId };
      const request = {
        method: action === 'remove' ? 'DELETE' : 'POST', url,
        routeOptions: { url: action === 'comment' ? '/api/v2/tasks/:taskId/comments' : action === 'remove' ? '/api/v2/tasks/:taskId/dependencies/:dependsOnTaskId' : '/api/v2/tasks/:taskId/dependencies' },
        params: { taskId, ...(action === 'remove' ? { dependsOnTaskId: groupId } : {}) }, query: {}, body,
        user: { ...principal, permissions: new Set([permission]) },
        headers: { 'idempotency-key': `replay-${operationId}`, 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
      };
      const output = replyState();
      const invoke = action === 'comment'
        ? controller.createComment(request as never, taskId, body as never, output.reply as never)
        : action === 'remove'
          ? controller.removeDependency(request as never, taskId, groupId, body as never, output.reply as never)
          : controller.addDependency(request as never, taskId, body as never, output.reply as never);

      await expect(invoke).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
      expect(output.state.headers).toEqual({});
    },
  );

  it.each([
    ['addTaskDependencyV2', 'task.dependency', 'add'],
    ['removeTaskDependencyV2', 'task.dependency', 'remove'],
    ['createTaskCommentV2', 'task.comment', 'comment'],
  ] as const)(
    'hides an unauthorized %s pending command and writes recovery headers only after authorized disclosure',
    async (operationId, permission, action) => {
      const repository = {
        execute: async () => ({
          commandId, operationId, state: 'RECOVERY_REQUIRED', startedAt: '2026-12-14T00:00:00.000Z', completedAt: null,
          expiresAt: '2026-12-15T00:00:00.000Z', retryAfterMs: 1000, httpStatus: null, resource: null, resultHref: null, problem: null,
        }),
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({
          status: { commandId, operationId, state: 'RECOVERY_REQUIRED', startedAt: '', completedAt: null, expiresAt: '', retryAfterMs: 1000, httpStatus: null, resource: null, resultHref: null, problem: null },
          authorizationResource: { type: 'TASK', id: taskId, href },
        }),
      };
      let authorizations = 0;
      const tasks = { authorizeCommandStatus: async () => { authorizations += 1; throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); } };
      const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
      const url = action === 'comment' ? `/api/v2/tasks/${taskId}/comments` : action === 'remove' ? `/api/v2/tasks/${taskId}/dependencies/${groupId}` : `/api/v2/tasks/${taskId}/dependencies`;
      const body = action === 'comment' ? { body: 'comment text', fileIds: [] } : action === 'remove' ? { reason: 'remove dependency' } : { dependsOnTaskId: groupId };
      const request = {
        method: action === 'remove' ? 'DELETE' : 'POST', url,
        routeOptions: { url: action === 'comment' ? '/api/v2/tasks/:taskId/comments' : action === 'remove' ? '/api/v2/tasks/:taskId/dependencies/:dependsOnTaskId' : '/api/v2/tasks/:taskId/dependencies' },
        params: { taskId, ...(action === 'remove' ? { dependsOnTaskId: groupId } : {}) }, query: {}, body,
        user: { ...principal, permissions: new Set([permission]) },
        headers: { 'idempotency-key': `pending-${operationId}`, 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
      };
      const output = replyState();
      const invoke = action === 'comment'
        ? controller.createComment(request as never, taskId, body as never, output.reply as never)
        : action === 'remove'
          ? controller.removeDependency(request as never, taskId, groupId, body as never, output.reply as never)
          : controller.addDependency(request as never, taskId, body as never, output.reply as never);

      await expect(invoke).rejects.toMatchObject({ status: 404, code: 'COMMAND_NOT_FOUND' });
      expect(authorizations).toBe(1);
      expect(output.state.headers).toEqual({});
    },
  );

  it.each([
    ['addTaskDependencyV2', 'task.dependency', 'add'],
    ['removeTaskDependencyV2', 'task.dependency', 'remove'],
    ['createTaskCommentV2', 'task.comment', 'comment'],
  ] as const)(
    'preserves the authorized RECOVERY_REQUIRED 503 for %s without a second authorization pass',
    async (operationId, permission, action) => {
      const repository = {
        execute: async () => ({
          commandId, operationId, state: 'RECOVERY_REQUIRED', startedAt: '2026-12-14T00:00:00.000Z', completedAt: null,
          expiresAt: '2026-12-15T00:00:00.000Z', retryAfterMs: 1000, httpStatus: null, resource: null, resultHref: null, problem: null,
        }),
        withTransaction: async (work: (client: never) => Promise<unknown>) => work({} as never),
        statusByKeyV2ForAuthorization: async () => ({
          status: { commandId, operationId, state: 'RECOVERY_REQUIRED', startedAt: '', completedAt: null, expiresAt: '', retryAfterMs: 1000, httpStatus: null, resource: null, resultHref: null, problem: null },
          authorizationResource: { type: 'TASK', id: taskId, href },
        }),
      };
      let authorizations = 0;
      const tasks = { authorizeCommandStatus: async () => { authorizations += 1; if (authorizations > 1) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); } };
      const controller = new TasksV2Controller({} as never, repository as never, tasks as never);
      const url = action === 'comment' ? `/api/v2/tasks/${taskId}/comments` : action === 'remove' ? `/api/v2/tasks/${taskId}/dependencies/${groupId}` : `/api/v2/tasks/${taskId}/dependencies`;
      const body = action === 'comment' ? { body: 'comment text', fileIds: [] } : action === 'remove' ? { reason: 'remove dependency' } : { dependsOnTaskId: groupId };
      const request = {
        method: action === 'remove' ? 'DELETE' : 'POST', url,
        routeOptions: { url: action === 'comment' ? '/api/v2/tasks/:taskId/comments' : action === 'remove' ? '/api/v2/tasks/:taskId/dependencies/:dependsOnTaskId' : '/api/v2/tasks/:taskId/dependencies' },
        params: { taskId, ...(action === 'remove' ? { dependsOnTaskId: groupId } : {}) }, query: {}, body,
        user: { ...principal, permissions: new Set([permission]) },
        headers: { 'idempotency-key': `authorized-recovery-${operationId}`, 'if-match': '"v1"', 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
      };
      const output = replyState();
      const invoke = action === 'comment'
        ? controller.createComment(request as never, taskId, body as never, output.reply as never)
        : action === 'remove'
          ? controller.removeDependency(request as never, taskId, groupId, body as never, output.reply as never)
          : controller.addDependency(request as never, taskId, body as never, output.reply as never);

      await expect(invoke).rejects.toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });
      expect(authorizations).toBe(1);
      expect(output.state.headers).toMatchObject({ 'content-location': '/api/v2/commands/status', 'retry-after': '1', 'x-request-id': actorId, 'cache-control': 'no-store' });
    },
  );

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

  it.each([
    ['organization mismatch', { organizationId: '00000000-0000-4000-8000-000000000099' }],
    ['resource id mismatch', { id: '00000000-0000-4000-8000-000000000098' }],
    ['version mismatch', { version: 2 }],
  ])('fails closed for a stored Task receipt with %s', async (_name, override) => {
    const row = succeededRow(taskBody(override));
    const key = `corrupt-${_name}`;
    row.key_hash = sha256(key);
    row.request_hash = sha256(canonicalRequestHash({ method: 'POST', path: '/api/v2/tasks', query: {}, body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' } }));
    const pool = replayPool(row, taskRow());
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(new PostgresTasksStore(pool as never)));
    const request = {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
      user: principal, headers: { 'idempotency-key': key, 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const output = replyState();
    const caught = await controller.create(request as never, request.body as never, output.reply as never).catch((error: unknown) => error);
    expect(caught).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(pool.statements.filter((statement: string) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/u.test(statement))).toHaveLength(0);
  });

  it.each([
    ['wrong resource type', { resource_type: 'ORDER' }],
    ['missing resource version', { resource_version: null }],
  ])('fails closed for a known Tasks receipt with %s', async (_name, override) => {
    const row = succeededRow(taskBody());
    Object.assign(row, override);
    const key = `corrupt-resource-${_name}`;
    row.key_hash = sha256(key);
    row.request_hash = sha256(canonicalRequestHash({ method: 'POST', path: '/api/v2/tasks', query: {}, body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' } }));
    const pool = replayPool(row, taskRow());
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(new PostgresTasksStore(pool as never)));
    const request = {
      method: 'POST', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: {},
      body: { taskType: 'FOLLOW_UP', title: 'Original', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
      user: principal, headers: { 'idempotency-key': key, 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001' },
    };
    const output = replyState();
    const caught = await controller.create(request as never, request.body as never, output.reply as never).catch((error: unknown) => error);
    expect(caught).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(pool.statements.filter((statement: string) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/u.test(statement))).toHaveLength(0);
  });

  it('fails closed when a fixed-200 stored Task receipt contains Location', async () => {
    const row = succeededRow(taskBody());
    const key = 'corrupt-fixed-200-location';
    row.operation_id = 'updateTaskV2';
    row.http_status = 200;
    row.key_hash = sha256(key);
    row.request_hash = sha256(canonicalRequestHash({ method: 'PATCH', path: `/api/v2/tasks/${taskId}`, query: {}, body: { title: 'Original' }, ifMatch: '"v1"' }));
    const pool = replayPool(row, taskRow());
    const controller = new TasksV2Controller(pool as never, new PostgresIdempotencyRepository(pool as never), new TasksService(new PostgresTasksStore(pool as never)));
    const request = {
      method: 'PATCH', url: `/api/v2/tasks/${taskId}`, routeOptions: { url: '/api/v2/tasks/:taskId' }, params: { taskId }, query: {},
      body: { title: 'Original' }, user: { ...principal, permissions: new Set(['task.update']) },
      headers: { 'idempotency-key': key, 'x-request-id': actorId, 'x-csrf-token': 'csrf-token-value-0001', 'if-match': '"v1"' },
    };
    const output = replyState();
    const caught = await controller.update(request as never, taskId, request.body as never, output.reply as never).catch((error: unknown) => error);
    expect(caught).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(pool.statements.filter((statement: string) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/u.test(statement))).toHaveLength(0);
  });
});
