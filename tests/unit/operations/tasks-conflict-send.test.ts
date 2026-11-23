import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { projectV2Problem } from '../../../apps/api/src/modules/v2/v2.controller.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TaskDomainError } from '../../../apps/api/src/modules/operations/tasks/domain/task.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const taskId = '00000000-0000-4000-8000-000000000003';
const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';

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
});
