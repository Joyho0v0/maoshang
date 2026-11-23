import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import { buildProblem, ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { CommandFailureError } from '../../../apps/api/src/modules/integration/idempotency/in-memory-idempotency-store.js';
import { projectV2Problem } from '../../../apps/api/src/modules/v2/v2.controller.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TaskDomainError } from '../../../apps/api/src/modules/operations/tasks/domain/task.js';
import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.js';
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

describe('LB3-01 local state-conflict sending', () => {
  it('sends a legal state conflict as a validated 409 with closed task metadata', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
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
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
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
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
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
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = { ...requestFor(), user: principal, headers: { 'x-request-id': actorId, 'idempotency-key': 'stable-failed-key', 'if-match': '"v1"' }, body: {}, params: { taskId } };
    const problem = buildProblem({ status: 409, code: 'STATE_CONFLICT', title: 'State conflict', requestId: actorId, retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'INVALID_STATE', currentState: 'COMPLETED' } });
    const repository = { execute: async () => { throw new CommandFailureError(problem, true); } };
    const controller = new TasksV2Controller({} as never, repository as never, {} as never);
    const state: ResponseState = { headers: {}, statusCode: 200 };
    const reply = responseFor(state);

    const caught = await controller.start(request as never, taskId, {}, reply as never).catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(ProblemError);
    new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL').catch(new ProblemError(problem), {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => reply }),
    } as never);

    expect(state.statusCode).toBe(409);
    expect(state.headers['idempotent-replay']).toBe('true');
    expect(state.headers['cache-control']).toBe('no-store');
    expect(state.headers['x-request-id']).toBe(actorId);
    expect(state.body).toMatchObject({ status: 409, code: 'STATE_CONFLICT', retryable: false, meta: { reasonCode: 'INVALID_STATE' } });
  });

  it('rejects malformed local state-conflict metadata instead of manufacturing a green 409', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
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
});
