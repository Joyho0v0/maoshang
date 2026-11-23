import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { buildProblem, ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import { createContractValidator } from '../../../packages/contracts/openapi/runtime-validator.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';

const requestId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000003';
const skuId = '00000000-0000-4000-8000-000000000005';

type FilterState = {
  statusCode: number;
  headers: Record<string, string>;
  body?: unknown;
  contentType?: string;
};

function hostFor(request: Record<string, unknown>, state: FilterState) {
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
  return { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as never;
}

function state(): FilterState {
  return { statusCode: 200, headers: {} };
}

function v2Request(method: string, url: string, route: string) {
  return { method, url, routeOptions: { url: route }, params: {}, query: {}, headers: { 'x-request-id': requestId } };
}

describe('Tasks error filter compatibility controls', () => {
  it('keeps the v1 validation envelope and 400 conversion unchanged', async () => {
    const document = parse(await readFile(new URL('../../../packages/contracts/openapi/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
    const filter = new ProblemExceptionFilter(createContractValidator(document));
    const problem = buildProblem({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      requestId,
      retryable: false,
      violations: [{ field: 'request', code: 'INVALID', message: 'Request validation failed.' }],
    });
    const output = state();
    filter.catch(new ProblemError(problem), hostFor(v2Request('POST', '/api/v1/auth/sessions', '/api/v1/auth/sessions'), output));

    expect(output.statusCode).toBe(400);
    expect(output.body).toEqual(problem);
    expect(output.body).toHaveProperty('violations', [{ field: 'request', code: 'INVALID', message: 'Request validation failed.' }]);
    expect(output.body).not.toHaveProperty('meta.kind');
  });

  it('preserves a formal state conflict without local reasonCode promotion', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const problem = buildProblem({
      status: 409,
      code: 'STATE_CONFLICT',
      title: 'State conflict',
      requestId,
      retryable: false,
      meta: { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: skuId, currentState: 'INACTIVE' },
    });
    const output = state();
    filterFor(validator, 'FORMAL_V2').catch(new ProblemError(problem), hostFor(v2Request('PATCH', `/api/v2/skus/${skuId}`, '/api/v2/skus/:id'), output));

    expect(output.statusCode).toBe(409);
    expect(output.body).toEqual(problem);
  });

  it('preserves a declared local stale If-Match 412 response', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const problem = buildProblem({
      status: 412,
      code: 'PRECONDITION_FAILED',
      title: 'Precondition failed',
      requestId,
      retryable: false,
      meta: { kind: 'VERSION_CONFLICT', currentVersion: 2, currentEtag: '"v2"', resourceHref: `/api/v2/tasks/${taskId}` },
    });
    const output = state();
    filterFor(validator, 'JOYHO40_LOCAL').catch(new ProblemError(problem), hostFor(v2Request('PATCH', `/api/v2/tasks/${taskId}`, '/api/v2/tasks/:taskId'), output));

    expect(output.statusCode).toBe(412);
    expect(output.body).toEqual(problem);
  });

  it('rejects invalid typed kind and extra metadata instead of manufacturing a valid 422', async () => {
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const problem = buildProblem({
      status: 422,
      code: 'BUSINESS_RULE_VIOLATION',
      title: 'Business rule failed',
      requestId,
      retryable: false,
      meta: { kind: 'INVALID_KIND', violations: [{ field: 'task', code: 'BAD', message: 'Invalid.' }], extra: 'not-allowed' },
    });
    const output = state();
    filterFor(validator, 'JOYHO40_LOCAL').catch(new ProblemError(problem), hostFor(v2Request('POST', `/api/v2/tasks/${taskId}/start`, '/api/v2/tasks/:taskId/start'), output));

    expect(output.statusCode).toBe(500);
    expect(output.body).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
  });
});

function filterFor(validator: ReturnType<typeof createV2RuntimeValidator>, profile: 'FORMAL_V2' | 'JOYHO40_LOCAL'): ProblemExceptionFilter {
  return new ProblemExceptionFilter(undefined, validator, profile);
}
