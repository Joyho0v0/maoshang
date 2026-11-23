import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { buildProblem, ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { PostgresIdempotencyRepository, type PostgresClaim } from '../../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { projectV2Problem } from '../../../apps/api/src/modules/v2/v2.controller.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TaskDomainError } from '../../../apps/api/src/modules/operations/tasks/domain/task.js';
import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { V2Controller } from '../../../apps/api/src/modules/v2/v2.controller.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { validateV2Request, validateV2Response, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const taskId = '00000000-0000-4000-8000-000000000003';
const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const groupId = '00000000-0000-4000-8000-000000000004';

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.start']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 7,
  sessionEpoch: 3,
};

type ResponseState = {
  headers: Record<string, string>;
  body?: unknown;
  statusCode: number;
  contentType?: string;
};

function responseFor(state: ResponseState) {
  return {
    header(name: string, value: string) {
      state.headers[name.toLowerCase()] = value;
      return this;
    },
    type(value: string) {
      state.contentType = value;
      return this;
    },
    code(value: number) {
      state.statusCode = value;
      return this;
    },
    status(value: number) {
      state.statusCode = value;
      return this;
    },
    send(value: unknown) {
      state.body = value;
      return this;
    },
    getHeader(name: string) {
      return state.headers[name.toLowerCase()];
    },
  };
}

function requestFor() {
  return {
    method: 'POST',
    url: `/api/v2/tasks/${taskId}/start`,
    routeOptions: { url: '/api/v2/tasks/:taskId/start' },
    params: { taskId },
    query: {},
    headers: { 'x-request-id': actorId },
  };
}

function taskRowFor(status: 'TODO' | 'COMPLETED' | 'CANCELLED', progress: number) {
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
    title: 'Task',
    description: null,
    status,
    priority: 'MEDIUM',
    progress,
    completion_mode: 'MANUAL_ACTION',
    assignee_user_id: actorId,
    owner_group_id: groupId,
    due_at: null,
    time_zone: 'Asia/Shanghai',
    version: 1,
    created_by: actorId,
    updated_by: actorId,
    created_at: now,
    updated_at: now,
    owner_group_label: 'Group',
    assignee_label: 'Actor',
    created_by_label: 'Actor',
    updated_by_label: 'Actor',
    comments_count: 0,
  };
}

function transitionPool(row: Record<string, unknown>, consumed = false, blocking = false) {
  const calls: string[] = [];
  return {
    calls,
    async query(statement: string) {
      calls.push(statement);
      if (statement.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (statement.startsWith('SELECT t.*,g.name')) return { rows: [row], rowCount: 1 };
      if (statement.includes('AS blocking')) return { rows: [{ blocking }], rowCount: 1 };
      if (statement.includes("t.status IN ('IN_PROGRESS','COMPLETED')")) return { rows: consumed ? [{ exists: 1 }] : [], rowCount: consumed ? 1 : 0 };
      throw new Error(`Unexpected synthetic query: ${statement}`);
    },
  };
}

function taskMutationRequest(action: 'start' | 'reopen', permission: 'task.start' | 'task.reopen') {
  return {
    method: 'POST',
    url: `/api/v2/tasks/${taskId}/${action}`,
    routeOptions: { url: `/api/v2/tasks/:taskId/${action}` },
    params: { taskId },
    query: {},
    body: action === 'reopen' ? { reason: 'retry' } : {},
    user: { ...principal, permissions: new Set([permission]) },
    headers: { 'x-request-id': actorId, 'idempotency-key': `correction-${action}`, 'if-match': '"v1"' },
  };
}

async function runTaskMutation(options: { action: 'start' | 'reopen'; permission: 'task.start' | 'task.reopen'; row: Record<string, unknown>; consumed?: boolean; blocking?: boolean }) {
  const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  const validator = createV2RuntimeValidator(document);
  const client = transitionPool(options.row, options.consumed, options.blocking);
  const service = new TasksService(new PostgresTasksStore(client as never));
  const repository = {
    execute: async (_input: unknown, work: (executor: never, claim: unknown) => Promise<unknown>) => work(client as never, { commandId: actorId }),
  };
  const controller = new TasksV2Controller(client as never, repository as never, service);
  const request = taskMutationRequest(options.action, options.permission);
  const state: ResponseState = { headers: {}, statusCode: 200 };
  const reply = responseFor(state);
  const caught = await (options.action === 'start'
    ? controller.start(request as never, taskId, {}, reply as never)
    : controller.reopen(request as never, taskId, { reason: 'retry' }, reply as never)).catch((error: unknown) => error);
  expect(caught).toBeInstanceOf(ProblemError);
  new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(caught, {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => reply }),
  } as never);
  return { state, client, caught };
}

describe('LB3-01 local state-conflict sending', () => {
  it('sends a legal state conflict as a validated 409 with closed task metadata', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = requestFor();
    const state: ResponseState = { headers: {}, statusCode: 200 };
    const service = new TasksService({
      transitionTask: async () => { throw new TaskDomainError('INVALID_STATE', { currentState: 'COMPLETED' }); },
    } as never);

    let projected: unknown;
    try {
      await service.transitionTask(principal, taskId, 1, 'START', {}, actorId, {} as never, actorId);
    } catch (error) {
      projected = projectV2Problem(error, request as never);
    }

    new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(projected, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => responseFor(state) }),
    } as never);

    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({
      status: 409,
      code: 'STATE_CONFLICT',
      retryable: false,
      requestId: actorId,
      meta: {
        kind: 'STATE_CONFLICT',
        resourceType: 'TASK',
        resourceId: taskId,
        reasonCode: 'INVALID_STATE',
        currentState: 'COMPLETED',
      },
    });
  });

  it('sends a consumed-dependent reopen with its domain reason and current task state', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = { ...requestFor(), url: `/api/v2/tasks/${taskId}/reopen`, routeOptions: { url: '/api/v2/tasks/:taskId/reopen' } };
    const state: ResponseState = { headers: {}, statusCode: 200 };
    const service = new TasksService({
      transitionTask: async () => { throw new TaskDomainError('DEPENDENT_CONSUMED', { currentState: 'COMPLETED' }); },
    } as never);

    let projected: unknown;
    try {
      await service.transitionTask({ ...principal, permissions: new Set(['task.reopen']) }, taskId, 1, 'REOPEN', {}, actorId, {} as never, actorId);
    } catch (error) {
      projected = projectV2Problem(error, request as never);
    }
    new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(projected, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => responseFor(state) }),
    } as never);

    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'DEPENDENT_CONSUMED', currentState: 'COMPLETED' } });
  });

  it('constructs terminal reassign conflicts with the same closed metadata at the real store boundary', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = { ...requestFor(), url: `/api/v2/tasks/${taskId}/reassign`, routeOptions: { url: '/api/v2/tasks/:taskId/reassign' } };
    const state: ResponseState = { headers: {}, statusCode: 200 };
    const pool = { query: async () => ({ rows: [{ id: taskId, organization_id: organizationId, status: 'CANCELLED', version: 3, assignee_user_id: actorId, owner_group_id: groupId }], rowCount: 1 }) };
    const store = new PostgresTasksStore(pool as never, { timeZoneForOrganization: async () => 'Asia/Shanghai', nowForOrganization: async () => '2026-11-23T00:00:00.000Z' });
    const service = new TasksService(store);

    let projected: unknown;
    try {
      await service.reassignTask({ ...principal, permissions: new Set(['task.reassign']) }, taskId, 3, { assigneeUserId: null, reason: 'terminal task' }, actorId, pool as never, actorId);
    } catch (error) {
      projected = projectV2Problem(error, request as never);
    }
    new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(projected, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => responseFor(state) }),
    } as never);

    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'INVALID_STATE', currentState: 'CANCELLED' } });
  });

  it('keeps a failed same-key replay as a validated 409 and preserves replay/no-store headers', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = { ...requestFor(), user: principal, headers: { 'x-request-id': actorId, 'idempotency-key': 'stable-failed-key', 'if-match': '"v1"', 'x-csrf-token': 'csrf-token-value-0001' }, body: {}, params: { taskId } };
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    expect(operation).toBeDefined();
    validateV2Request(request as never, operation!, validator);
    const problem = buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'State conflict', requestId: actorId, retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'INVALID_STATE', currentState: 'COMPLETED' } });
    const terminal: PostgresClaim = {
      commandId: actorId,
      operationId: 'startTaskV2',
      state: 'FAILED',
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: '2026-11-23T00:00:01.000Z',
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 0,
      httpStatus: 409,
      resource: null,
      resultHref: null,
      problem,
      attemptCount: 1,
      claimRole: 'TERMINAL',
    };
    const terminalBefore = JSON.stringify(terminal);
    const queries: string[] = [];
    const client = {
      async query(statement: string) {
        queries.push(statement);
        return { rows: [], rowCount: 0 };
      },
      release() {},
    };
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as never);
    repository.claim = async (_client, input) => {
      expect(input.operationId).toBe('startTaskV2');
      expect(input.idempotencyKey).toBe('stable-failed-key');
      return terminal;
    };
    const authQueries: string[] = [];
    const authPool = {
      async query(statement: string) {
        authQueries.push(statement);
        if (statement.startsWith('SELECT t.*,g.name')) return { rows: [taskRowFor('COMPLETED', 100)], rowCount: 1 };
        if (statement.includes('FROM operations.task_dependency')) return { rows: [], rowCount: 0 };
        if (statement.includes("t.status IN ('IN_PROGRESS','COMPLETED')")) return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      },
    };
    const service = new TasksService(new PostgresTasksStore(authPool as never));
    const createTask = vi.spyOn(service, 'createTask');
    const updateTask = vi.spyOn(service, 'updateTask');
    const transitionTask = vi.spyOn(service, 'transitionTask');
    const reassignTask = vi.spyOn(service, 'reassignTask');
    const controller = new TasksV2Controller(authPool as never, repository, service);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const state: ResponseState = { headers: {}, statusCode: 200 };
      const reply = responseFor(state);
      const caught = await controller.start(request as never, taskId, {}, reply as never).catch((error: unknown) => error);
      expect(caught).toBeInstanceOf(ProblemError);
      expect((caught as ProblemError).problem).toEqual(problem);
      new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(caught, {
        switchToHttp: () => ({ getRequest: () => request, getResponse: () => reply }),
      } as never);

      expect(state.statusCode).toBe(409);
      expect(state.headers['idempotent-replay']).toBe('true');
      expect(state.headers['cache-control']).toBe('no-store');
      expect(state.headers['x-request-id']).toBe(actorId);
      expect(state.body).toEqual(problem);
    }

    expect(queries.filter((statement) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/.test(statement))).toHaveLength(0);
    expect(authQueries.filter((statement) => /^(INSERT|UPDATE|DELETE|SAVEPOINT)/.test(statement))).toHaveLength(0);
    expect(createTask).not.toHaveBeenCalled();
    expect(updateTask).not.toHaveBeenCalled();
    expect(transitionTask).not.toHaveBeenCalled();
    expect(reassignTask).not.toHaveBeenCalled();
    expect(queries.filter((statement) => statement === 'COMMIT')).toHaveLength(2);
    expect(JSON.stringify(terminal)).toBe(terminalBefore);
  });

  it('rejects malformed local state-conflict metadata instead of manufacturing a green 409', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = requestFor();
    const state: ResponseState = { headers: {}, statusCode: 200 };
    const malformed = new ProblemError(buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'State conflict', requestId: actorId, retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, currentState: 'COMPLETED' } }));
    new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(malformed, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => responseFor(state) }),
    } as never);
    expect(state.statusCode).toBe(500);
    expect(state.body).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
  });

  it('sends consumed COMPLETED reopen with the snapshot currentState', async () => {
    const { state, client } = await runTaskMutation({ action: 'reopen', permission: 'task.reopen', row: taskRowFor('COMPLETED', 100), consumed: true });
    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'DEPENDENT_CONSUMED', currentState: 'COMPLETED' } });
    expect(client.calls.filter((statement) => /^(INSERT|UPDATE|DELETE)/.test(statement))).toHaveLength(0);
  });

  it('sends consumed CANCELLED reopen with the snapshot currentState', async () => {
    const { state, client } = await runTaskMutation({ action: 'reopen', permission: 'task.reopen', row: taskRowFor('CANCELLED', 0), consumed: true });
    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'DEPENDENT_CONSUMED', currentState: 'CANCELLED' } });
    expect(client.calls.filter((statement) => /^(INSERT|UPDATE|DELETE)/.test(statement))).toHaveLength(0);
  });

  it('sends SOURCE_EVENT start as a typed 422 business rule', async () => {
    const { state, client } = await runTaskMutation({ action: 'start', permission: 'task.start', row: { ...taskRowFor('TODO', 0), origin: 'SYSTEM', source_type: 'ORDER', source_id: taskId, completion_mode: 'SOURCE_EVENT' } });
    expect(state.statusCode).toBe(422);
    expect(state.body).toMatchObject({ code: 'BUSINESS_RULE_VIOLATION', meta: { kind: 'BUSINESS_RULE', violations: [{ field: 'task', code: 'SOURCE_EVENT_COMPLETION_REQUIRED' }] } });
    expect(state.headers['cache-control']).toBe('no-store');
    expect(state.headers['x-request-id']).toBe(actorId);
    expect(client.calls.filter((statement) => /^(INSERT|UPDATE|DELETE)/.test(statement))).toHaveLength(0);
  });

  it('sends a dependency-blocked start as a typed 422 business rule', async () => {
    const { state, client } = await runTaskMutation({ action: 'start', permission: 'task.start', row: taskRowFor('TODO', 0), blocking: true });
    expect(state.statusCode).toBe(422);
    expect(state.body).toMatchObject({ code: 'BUSINESS_RULE_VIOLATION', meta: { kind: 'BUSINESS_RULE', violations: [{ field: 'task', code: 'DEPENDENCY_BLOCKED' }] } });
    expect(state.headers['cache-control']).toBe('no-store');
    expect(state.headers['x-request-id']).toBe(actorId);
    expect(client.calls.filter((statement) => /^(INSERT|UPDATE|DELETE)/.test(statement))).toHaveLength(0);
  });

  it('projects a real persisted SOURCE_EVENT failure before exposing local FAILED status', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = {
      ...taskMutationRequest('start', 'task.start'),
      headers: { ...taskMutationRequest('start', 'task.start').headers, 'x-csrf-token': 'csrf-token-value-0001' },
      user: { ...principal, permissions: new Set(['task.start']) },
    };
    const taskPool = transitionPool({ ...taskRowFor('TODO', 0), origin: 'SYSTEM', source_type: 'ORDER', source_id: taskId, completion_mode: 'SOURCE_EVENT' });
    const claim: PostgresClaim = {
      commandId: actorId,
      operationId: 'startTaskV2',
      state: 'IN_PROGRESS',
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: null,
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 1000,
      httpStatus: null,
      resource: null,
      resultHref: null,
      problem: null,
      attemptCount: 1,
      claimRole: 'OWNER',
      ownerToken: Buffer.alloc(32, 7),
    };
    let persistedProblem: Record<string, unknown> | undefined;
    const client = {
      async query(statement: string, values?: unknown[]) {
        if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK' || statement.includes('set_config') || statement.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
        if (statement.startsWith('SAVEPOINT') || statement.startsWith('ROLLBACK TO SAVEPOINT') || statement.startsWith('RELEASE SAVEPOINT')) return { rows: [], rowCount: 1 };
        if (statement.includes("state = 'FAILED'")) {
          persistedProblem = JSON.parse(String(values?.[3])) as Record<string, unknown>;
          return { rows: [{ id: actorId }], rowCount: 1 };
        }
        void values;
        return taskPool.query(statement);
      },
      release() {},
    };
    const pool = { connect: async () => client };
    const repository = new PostgresIdempotencyRepository(pool as never);
    repository.claim = async () => claim;
    (repository as unknown as { fenceOwner: (executor: never, input: PostgresClaim) => Promise<PostgresClaim> }).fenceOwner = async (_executor, input) => input;
    const service = new TasksService(new PostgresTasksStore(pool as never));
    const controller = new TasksV2Controller(pool as never, repository, service);
    const direct = await controller.start(request as never, taskId, {}, responseFor({ headers: {}, statusCode: 200 }) as never).catch((error: unknown) => error);
    expect(direct).toBeInstanceOf(ProblemError);
    expect((direct as ProblemError).problem.status).toBe(422);
    expect(persistedProblem).toMatchObject({ status: 422, code: 'BUSINESS_RULE_VIOLATION' });
    expect(persistedProblem).toHaveProperty('violations');

    const status = {
      commandId: actorId,
      operationId: 'startTaskV2',
      state: 'FAILED' as const,
      startedAt: '2026-11-23T00:00:00.000Z',
      completedAt: '2026-11-23T00:00:01.000Z',
      expiresAt: '2026-11-24T00:00:00.000Z',
      retryAfterMs: 0,
      httpStatus: 422,
      resource: null,
      resultHref: null,
      problem: persistedProblem as never,
    };
    const statusRepository = {
      withTransaction: async (work: (executor: never) => Promise<unknown>) => work({} as never),
      statusByKeyV2: async () => status,
    };
    const statusController = Object.create(V2Controller.prototype) as {
      commandStatus: V2Controller['commandStatus'];
      idempotency: typeof statusRepository;
      tasks: TasksService;
      pool: typeof pool;
      localBusinessContract: 'JOYHO40_LOCAL';
    };
    statusController.idempotency = statusRepository;
    statusController.tasks = service;
    statusController.pool = pool;
    statusController.localBusinessContract = 'JOYHO40_LOCAL';
    const statusRequest = {
      method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' }, params: {}, query: {},
      headers: { 'idempotency-key': 'source-event-key', 'x-command-operation': 'startTaskV2', 'x-request-id': actorId },
      user: { ...principal, permissions: new Set(['task.start']) },
    };
    const statusOutput: { headers: Record<string, string>; statusCode: number } = { headers: {}, statusCode: 200 };
    const result = await statusController.commandStatus(statusRequest as never, responseFor(statusOutput) as never);
    expect(result.problem).not.toHaveProperty('violations');
    expect(result.problem).toHaveProperty('meta.violations');
    expect(statusOutput.headers['x-request-id']).toBeUndefined();
    // The Fastify request-id hook owns this shared header; this direct harness supplies it
    // before exercising the contract validator, just as the production pipeline does.
    statusOutput.headers['x-request-id'] = actorId;
    validateV2Response(v2OperationForRequest(statusRequest as never, 'JOYHO40_LOCAL')!, 200, result, { get: (name: string) => statusOutput.headers[name.toLowerCase()] ?? null }, validator);
  });
});
