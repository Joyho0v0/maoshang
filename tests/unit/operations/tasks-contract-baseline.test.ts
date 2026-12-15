import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { v2OperationForRequest, validateV2Request } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { buildProblem, ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import type { FastifyRequest } from 'fastify';

const requestId = '00000000-0000-4000-8000-000000000001';
const groupId = '00000000-0000-4000-8000-000000000004';

type ResponseState = { statusCode: number; headers: Record<string, string>; body?: unknown; contentType?: string };

function responseFor(state: ResponseState) {
  const response = {
    header(name: string, value: string) {
      state.headers[name.toLowerCase()] = value;
      return response;
    },
    getHeader(name: string) {
      return state.headers[name.toLowerCase()];
    },
    status(value: number) {
      state.statusCode = value;
      return response;
    },
    type(value: string) {
      state.contentType = value;
      return response;
    },
    send(value: unknown) {
      state.body = value;
      return response;
    },
  };
  return response;
}

describe('JOYHO-40 local contract baseline', () => {
  it('sends a declared create resource-not-found Problem as 404', async () => {
    const document = parse(await readFile(new URL('../../../packages/contracts/openapi/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
    const v2Document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(v2Document);
    const request = {
      method: 'POST',
      url: '/api/v2/tasks',
      routeOptions: { url: '/api/v2/tasks' },
      params: {},
      query: {},
      headers: {
        'x-request-id': requestId,
        'x-csrf-token': 'csrf-token-value-0001',
        'idempotency-key': 'create-task-key',
      },
      body: { taskType: 'FOLLOW_UP', title: 'Task', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' },
    };
    const operation = v2OperationForRequest(request as unknown as FastifyRequest, 'JOYHO40_LOCAL');
    expect(operation).toBeDefined();
    expect(() => validateV2Request(request as unknown as FastifyRequest, operation!, validator)).not.toThrow();

    const problem = buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId, retryable: false, instance: '/api/v2/tasks' });
    const output: ResponseState = { statusCode: 200, headers: {} };
    const filter = new ProblemExceptionFilter(undefined, validator, 'JOYHO40_LOCAL');
    filter.catch(new ProblemError(problem), { switchToHttp: () => ({ getRequest: () => request, getResponse: () => responseFor(output) }) } as never);

    expect(output.statusCode).toBe(404);
    expect(output.body).toEqual(problem);
    expect(output.headers['x-request-id']).toBe(requestId);
    expect(output.headers['cache-control']).toBe('no-store');
    expect(output.contentType).toBe('application/problem+json');
    expect(document).toHaveProperty('openapi');
  });
});
