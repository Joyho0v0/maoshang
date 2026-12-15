import fixtures from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/runtime-document.json';
// @ts-expect-error The accepted emitted candidate validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs';

import { createGeneratedContractAdapter } from './contract-adapter';
import { STAGE9_MUTATION_IDS, createStage9Request, getStage9Operation } from './stage9-contract';
import { createStage9ReviewAdapter } from './stage9-review-adapter';
import { SessionRuntime } from './session-runtime';
import { ApiProblemError } from './web-contract-runtime';
import type { ApiRequest } from './types';

type JsonSchema = Record<string, unknown>;
type RuntimeDocument = { readonly components: { readonly schemas: Record<string, JsonSchema> } };

const runtimeDocument = signedRuntimeDocument as unknown as RuntimeDocument;
const runtimeValidator = createV2RuntimeValidator(runtimeDocument as unknown as Record<string, unknown>);
const FIXED_UUID = '11111111-1111-4111-8111-111111111111';
const FIXED_DATE_TIME = '2026-12-12T00:00:00Z';
const FAILURE_CAUSES = ['202', 'timeout', '502', '503'] as const;
const STATUS_STATES = ['IN_PROGRESS', 'RECOVERY_REQUIRED', 'SUCCEEDED', 'FAILED'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveSchema(schema: JsonSchema): JsonSchema {
  const reference = schema.$ref;
  if (typeof reference !== 'string' || !reference.startsWith('#/components/schemas/')) return schema;
  const name = reference.slice('#/components/schemas/'.length);
  const resolved = runtimeDocument.components.schemas[name];
  if (resolved === undefined) throw new Error(`Missing signed runtime schema ${name}.`);
  return resolved;
}

function mergeSamples(left: unknown, right: unknown): unknown {
  if (isRecord(left) && isRecord(right)) return { ...left, ...right };
  return right === undefined ? left : right;
}

function containsOperationConst(schema: unknown, operationId: string): boolean {
  if (Array.isArray(schema)) return schema.some((child) => containsOperationConst(child, operationId));
  if (!isRecord(schema)) return false;
  const properties = schema.properties;
  if (isRecord(properties) && isRecord(properties.operationId) && properties.operationId.const === operationId) return true;
  return Object.values(schema).some((child) => containsOperationConst(child, operationId));
}

function stringSample(schema: JsonSchema): string {
  if (schema.format === 'uuid') return FIXED_UUID;
  if (schema.format === 'date-time') return FIXED_DATE_TIME;
  if (schema.format === 'date') return '2026-12-12';
  if (schema.format === 'time') return '00:00:00Z';
  if (schema.format === 'email') return 'qa@example.test';
  if (schema.format === 'uri' || schema.format === 'url') return 'https://example.test/resource';
  const pattern = typeof schema.pattern === 'string' ? schema.pattern : '';
  if (pattern.includes('\\S')) return 'valid';
  if (pattern.startsWith('^urn:')) return 'urn:autoflow:problem:synthetic';
  if (pattern.startsWith('^/api/v2/')) {
    return pattern.slice(1, -1).replace(/\[0-9a-f-\]\{36\}/g, FIXED_UUID).replace(/\[[^\]]+\][+*?]?/g, 'x');
  }
  if (pattern.includes('v[1-9]')) return '"v1"';
  if (pattern.includes('A-Z')) return 'A';
  if (pattern.includes('0-9')) return '1';
  const minimum = typeof schema.minLength === 'number' ? schema.minLength : 1;
  return 'x'.repeat(Math.max(1, minimum));
}

function schemaSample(schemaInput: JsonSchema, operationId?: string, depth = 0): unknown {
  if (depth > 24) throw new Error('Signed runtime schema sample exceeded recursion limit.');
  const schema = resolveSchema(schemaInput);
  if (Object.hasOwn(schema, 'const')) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  if (Array.isArray(schema.allOf)) {
    const base = { ...schema };
    delete base.allOf;
    const ownSample = schemaSample(base, operationId, depth + 1);
    return schema.allOf
      .filter((child) => !isRecord(child) || !Object.hasOwn(child, 'if'))
      .reduce((value: unknown, child: unknown) => mergeSamples(value, schemaSample(child as JsonSchema, operationId, depth + 1)), ownSample);
  }
  if (Array.isArray(schema.oneOf)) {
    const branches = schema.oneOf as JsonSchema[];
    const branch = operationId === undefined ? undefined : branches.find((candidate) => containsOperationConst(candidate, operationId));
    return schemaSample(branch ?? branches[0] ?? {}, operationId, depth + 1);
  }
  if (Array.isArray(schema.anyOf)) {
    const branches = schema.anyOf as JsonSchema[];
    return schemaSample(branches.find((candidate) => candidate.type !== 'null') ?? branches[0] ?? {}, operationId, depth + 1);
  }
  if (schema.type === 'null') return null;
  if (schema.type === 'array') {
    const count = typeof schema.minItems === 'number' ? schema.minItems : 0;
    return Array.from({ length: count }, () => schemaSample((schema.items as JsonSchema | undefined) ?? {}, operationId, depth + 1));
  }
  if (schema.type === 'object' || isRecord(schema.properties)) {
    const properties = isRecord(schema.properties) ? schema.properties : {};
    const required = Array.isArray(schema.required) ? schema.required.filter((value): value is string => typeof value === 'string') : [];
    const sample = Object.fromEntries(required.map((name) => [name, schemaSample((properties[name] as JsonSchema | undefined) ?? {}, operationId, depth + 1)]));
    const minimumProperties = typeof schema.minProperties === 'number' ? schema.minProperties : required.length;
    for (const name of Object.keys(properties)) {
      if (Object.keys(sample).length >= minimumProperties) break;
      if (!(name in sample)) sample[name] = schemaSample(properties[name] as JsonSchema, operationId, depth + 1);
    }
    return sample;
  }
  if (schema.type === 'string' || schema.format !== undefined || schema.pattern !== undefined) return stringSample(schema);
  if (schema.type === 'integer' || schema.type === 'number') {
    const minimum = typeof schema.minimum === 'number' ? schema.minimum : 1;
    const multipleOf = typeof schema.multipleOf === 'number' ? schema.multipleOf : 1;
    return Math.ceil(minimum / multipleOf) * multipleOf;
  }
  if (schema.type === 'boolean') return false;
  return {};
}

function mutationRequest(operationId: (typeof STAGE9_MUTATION_IDS)[number], key: string): ApiRequest {
  const operation = getStage9Operation(operationId);
  const pathParams = Object.fromEntries((operation.parameters ?? [])
    .filter((parameter) => parameter.in === 'path')
    .map((parameter) => [parameter.name, schemaSample(parameter.schema ?? {}, operationId)]));
  const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = pathParams[name];
    if (typeof value !== 'string') throw new Error(`Missing path sample for ${operationId}.${name}.`);
    return encodeURIComponent(value);
  });
  const body = operation.requestSchema === undefined
    ? undefined
    : schemaSample({ $ref: `#/components/schemas/${operation.requestSchema}` }, operationId);
  if (operation.requestSchema !== undefined && !runtimeValidator.validate(operation.requestSchema, body)) {
    throw new Error(`Generated request sample is invalid for ${operationId}: ${JSON.stringify(runtimeValidator.errors)}`);
  }
  const requiresEtag = operation.parameters?.some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'if-match') ?? false;
  return {
    apiVersion: 'v2',
    method: operation.method.toUpperCase(),
    href: `/api/v2${path}`,
    operationId,
    requiresCsrf: true,
    ...(body === undefined ? {} : { body }),
    idempotencyKey: key,
    ...(requiresEtag ? { etag: '"v1"' } : {}),
  };
}

function commandStatus(operationId: string, state: (typeof STATUS_STATES)[number]): Record<string, unknown> {
  const common = {
    commandId: FIXED_UUID,
    operationId,
    state,
    startedAt: FIXED_DATE_TIME,
    expiresAt: '2099-01-01T00:00:00Z',
    retryAfterMs: state === 'IN_PROGRESS' ? 1 : 0,
    completedAt: state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED' ? null : FIXED_DATE_TIME,
    httpStatus: null as number | null,
    resource: null as Record<string, unknown> | null,
    resultHref: null as string | null,
    problem: null as Record<string, unknown> | null,
  };
  if (state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED') return common;
  if (state === 'FAILED') {
    return {
      ...common,
      httpStatus: 500,
      problem: {
        type: 'urn:autoflow:problem:internal-error', title: 'Internal error', status: 500,
        code: 'INTERNAL_ERROR', requestId: FIXED_UUID, retryable: false,
      },
    };
  }
  const succeeded = runtimeDocument.components.schemas.CommandStatusSucceededJoyho40V2;
  if (succeeded === undefined) throw new Error('Missing signed SUCCEEDED status schema.');
  const branch = (succeeded.oneOf as JsonSchema[]).find((candidate) => containsOperationConst(candidate, operationId));
  if (branch === undefined) throw new Error(`Missing signed SUCCEEDED status branch for ${operationId}.`);
  const sample = schemaSample(branch, operationId);
  if (!isRecord(sample)) throw new Error(`Signed SUCCEEDED status sample is not an object for ${operationId}.`);
  return { ...common, ...sample, commandId: FIXED_UUID, operationId, state, retryAfterMs: 0, startedAt: FIXED_DATE_TIME, expiresAt: '2099-01-01T00:00:00Z', completedAt: FIXED_DATE_TIME };
}

function responseHeaders(requestId = FIXED_UUID): HeadersInit {
  return { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' };
}

function jsonResponse(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...responseHeaders(), 'Content-Type': 'application/json', ...headers },
  });
}

function identityUser(id: string, email: string | null): Record<string, unknown> {
  return {
    id,
    organizationId: '00000000-0000-4000-8000-000000000001',
    email,
    displayName: id === '00000000-0000-4000-8000-000000000101' ? '林晓' : '陈禾',
    status: 'ACTIVE',
    roles: [],
    groups: [],
    dataScopes: ['OWN'],
    capabilities: [],
    updatedAt: FIXED_DATE_TIME,
  };
}

function recordedRequest(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  return {
    method: (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(),
    pathname: url.pathname,
    search: url.search,
    idempotencyKey: headers.get('Idempotency-Key'),
    operationId: headers.get('X-Command-Operation'),
    requestId: headers.get('X-Request-ID'),
    etag: headers.get('If-Match'),
    body: init?.body ?? (input instanceof Request ? input.body : undefined),
  };
}

function problem(status: 502 | 503, operationId: string, requestId: string): Record<string, unknown> {
  if (status === 502) {
    return {
      type: 'urn:autoflow:problem:dependency-failure', title: 'Dependency failure', status,
      code: 'DEPENDENCY_FAILURE', requestId, retryable: true,
    };
  }
  return {
    type: 'urn:autoflow:problem:dependency-unavailable', title: 'Dependency unavailable', status,
    code: 'DEPENDENCY_UNAVAILABLE', requestId, retryable: true,
    meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' },
  };
}

describe('Stage 9 review adapter', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the candidate generated client and preserves repeated query keys', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-activity-empty-page')?.value), {
      status: 200,
      headers: {
        'X-Request-ID': '77777777-7777-4777-8777-777777777777',
        'Cache-Control': 'no-store',
      },
    }));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });

    const response = await adapter.request(createStage9Request('listTaskActivityV2', {
      pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
      query: { 'page[size]': 20, sort: '-occurredAt,-id' },
    }));

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ data: [], page: { nextCursor: null, hasNext: false } });
    expect(fetchImpl).toHaveBeenCalledWith('/api/v2/tasks/55555555-5555-4555-8555-555555555555/activity?page%5Bsize%5D=20&sort=-occurredAt%2C-id', expect.objectContaining({ method: 'GET', credentials: 'include' }));
  });

  it('accepts the signed Admin 2.2.4 user response with required nullable and valid emails through the default API adapter', async () => {
    const data = {
      data: [
        identityUser('00000000-0000-4000-8000-000000000101', null),
        identityUser('00000000-0000-4000-8000-000000000102', 'chen@example.test'),
      ],
      page: { nextCursor: null, hasNext: false },
    };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(data));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });

    const response = await adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20 },
    }));

    expect(response.status).toBe(200);
    expect(response.data).toEqual(data);
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/v2/organizations/00000000-0000-4000-8000-000000000001/users?page%5Bsize%5D=20',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it.each([
    ['missing required email key', undefined],
    ['invalid email format', 'not-an-email'],
  ])('rejects a list response with %s using the default API validator', async (_label, email) => {
    const user = identityUser('00000000-0000-4000-8000-000000000101', email as string | null);
    if (email === undefined) delete user.email;
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      data: [user],
      page: { nextCursor: null, hasNext: false },
    }));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });

    await expect(adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20 },
    }))).rejects.toThrow('Invalid response schema IdentityUserPageV2');
  });

  it('validates the generated response with the injected signed runtime document', async () => {
    const document = structuredClone(signedRuntimeDocument) as unknown as Record<string, unknown>;
    const components = document.components as { schemas: Record<string, unknown> };
    components.schemas.ActivityPageV2 = { type: 'string' };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-activity-empty-page')?.value), {
      status: 200,
      headers: {
        'X-Request-ID': '77777777-7777-4777-8777-777777777777',
        'Cache-Control': 'no-store',
      },
    }));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl, document });

    await expect(adapter.request(createStage9Request('listTaskActivityV2', {
      pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
      query: { 'page[size]': 20, sort: '-occurredAt,-id' },
    }))).rejects.toThrow('Invalid response schema ActivityPageV2');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each(STAGE9_MUTATION_IDS.flatMap((operationId) => FAILURE_CAUSES.map((cause) => [operationId, cause] as const)))(
    'keeps %s identity through %s and same-key status recovery',
    async (operationId, cause) => {
      vi.stubEnv('VITE_STAGE9_MODE', 'api');
      const idempotencyKey = `fib:${operationId}:${cause}`;
      const request = mutationRequest(operationId, idempotencyKey);
      let mutationCount = 0;
      let postCount = 0;
      let statusReads = 0;
      let recordedMutation: { readonly init: RequestInit | undefined; readonly url: string } | undefined;
      const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
        const method = (init?.method ?? 'GET').toUpperCase();
        if (url.pathname === '/api/v2/auth/csrf') {
          return new Response(JSON.stringify({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' }), {
            status: 200,
            headers: { ...responseHeaders(), 'Content-Type': 'application/json' },
          });
        }
        if (url.pathname === '/api/v2/commands/status') {
          statusReads += 1;
          const headers = new Headers({ ...responseHeaders(), 'Content-Type': 'application/json', 'Content-Location': '/api/v2/commands/status' });
          return new Response(JSON.stringify(commandStatus(operationId, 'FAILED')), { status: 200, headers });
        }
        if (method !== request.method.toUpperCase()) throw new Error(`Unexpected ${method} ${url.pathname} in the controlled API test.`);
        mutationCount += 1;
        if (method === 'POST') postCount += 1;
        recordedMutation = { init, url: url.pathname };
        if (cause === 'timeout') {
          return new Promise<Response>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal === undefined || signal === null) {
              reject(new Error('Controlled mutation did not receive an AbortSignal.'));
              return;
            }
            const rejectOnAbort = () => reject(new DOMException('Controlled mutation timeout.', 'AbortError'));
            signal.addEventListener('abort', rejectOnAbort, { once: true });
            if (signal.aborted) rejectOnAbort();
          });
        }
        const requestId = FIXED_UUID;
        if (cause === '202') {
          return new Response(JSON.stringify({
            commandId: FIXED_UUID,
            operationId,
            state: 'IN_PROGRESS',
            startedAt: FIXED_DATE_TIME,
            expiresAt: '2099-01-01T00:00:00Z',
            retryAfterMs: 1,
            completedAt: null,
            httpStatus: null,
            resource: null,
            resultHref: null,
            problem: null,
          }), {
            status: 202,
            headers: {
              ...responseHeaders(requestId),
              'Content-Type': 'application/json',
              'Content-Location': '/api/v2/commands/status',
              'Retry-After': '1',
            },
          });
        }
        const status = cause === '502' ? 502 : 503;
        const headers = new Headers({ ...responseHeaders(requestId), 'Content-Type': 'application/problem+json' });
        if (status === 503) {
          headers.set('Retry-After', '1');
          headers.set('Content-Location', '/api/v2/commands/status');
        }
        return new Response(JSON.stringify(problem(status, operationId, requestId)), { status, headers });
      });
      const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
      runtime.observeIdentity({
        userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
        scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
      });
      await runtime.rotateCsrfV2();

      let commandId: string | undefined;
      try {
        const response = await runtime.executeCommand(request);
        expect(cause).toBe('202');
        expect(response.status).toBe(202);
        commandId = response.commandId;
      } catch (error) {
        expect(cause).not.toBe('202');
        expect(error).toBeDefined();
      }
      commandId ??= runtime.pendingCommands.list()[0]?.id;
      expect(commandId).toBeDefined();
      const pending = runtime.pendingCommands.get(commandId ?? '');
      expect(pending).toMatchObject({
        idempotencyKey,
        operationId,
        apiVersion: 'v2',
        method: request.method,
        href: request.href,
        ...(request.etag === undefined ? {} : { etag: request.etag }),
        status: 'in-flight',
        state: cause === '202' ? 'querying-status' : 'result-unknown',
      });
      expect(JSON.parse(pending?.canonicalBody ?? 'null')).toEqual(request.body);

      await expect(runtime.recoverPendingCommand(commandId ?? '')).rejects.toMatchObject({ name: 'PendingCommandFailedError' });
      const mutationHeaders = new Headers(recordedMutation?.init?.headers);
      expect(recordedMutation?.url).toBe(new URL(request.href, 'http://localhost').pathname);
      expect(recordedMutation?.init?.method).toBe(request.method);
      expect(mutationHeaders.get('Idempotency-Key')).toBe(idempotencyKey);
      expect(mutationHeaders.get('If-Match')).toBe(request.etag ?? null);
      expect(JSON.parse(String(recordedMutation?.init?.body))).toEqual(request.body);
      expect(mutationCount).toBe(1);
      expect(postCount).toBe(request.method.toUpperCase() === 'POST' ? 1 : 0);
      if (cause === 'timeout') expect(recordedMutation?.init?.signal?.aborted).toBe(true);
      expect(statusReads).toBe(1);
      expect(runtime.pendingCommands.get(commandId ?? '')).toMatchObject({ status: 'failed', state: 'failed-stable' });
    },
  );

  it.each(STAGE9_MUTATION_IDS.flatMap((operationId) => FAILURE_CAUSES.map((cause) => [operationId, cause] as const)))(
    'recovers %s from %s to a signed success through the runtime and generated client',
    async (operationId, cause) => {
      vi.stubEnv('VITE_STAGE9_MODE', 'api');
      const idempotencyKey = `fib-success:${operationId}:${cause}`;
      const request = mutationRequest(operationId, idempotencyKey);
      const clockAtStart = 1_800_000_000_000;
      const statusCalls: ReturnType<typeof recordedRequest>[] = [];
      const mutationCalls: ReturnType<typeof recordedRequest>[] = [];
      const hydrationCalls: ReturnType<typeof recordedRequest>[] = [];
      const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = recordedRequest(input, init);
        if (call.pathname === '/api/v2/auth/csrf') {
          return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
        }
        if (call.pathname === '/api/v2/commands/status') {
          statusCalls.push(call);
          return jsonResponse(commandStatus(operationId, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
        }
        if (call.method === request.method.toUpperCase() && call.pathname === new URL(request.href, 'http://localhost').pathname) {
          mutationCalls.push(call);
          if (cause === 'timeout') {
            return new Promise<Response>((_resolve, reject) => {
              const signal = init?.signal;
              if (signal === undefined || signal === null) {
                reject(new Error('Controlled mutation did not receive an AbortSignal.'));
                return;
              }
              const rejectOnAbort = () => reject(new DOMException('Controlled mutation timeout.', 'AbortError'));
              signal.addEventListener('abort', rejectOnAbort, { once: true });
              if (signal.aborted) rejectOnAbort();
            });
          }
          if (cause === '202') {
            return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
              'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
            });
          }
          const status = cause === '502' ? 502 : 503;
          const requestId = FIXED_UUID;
          return new Response(JSON.stringify(problem(status, operationId, requestId)), {
            status,
            headers: {
              ...responseHeaders(requestId),
              'Content-Type': 'application/problem+json',
              ...(status === 503 ? { 'Retry-After': '1', 'Content-Location': '/api/v2/commands/status' } : {}),
            },
          });
        }
        if (call.method === 'GET') {
          hydrationCalls.push(call);
          return new Response(JSON.stringify({
            type: 'urn:autoflow:problem:forbidden', title: 'Hydration forbidden', status: 403,
            code: 'FORBIDDEN', requestId: FIXED_UUID, retryable: false,
          }), { status: 403, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
        }
        throw new Error(`Unexpected ${call.method} ${call.pathname} in the success-recovery matrix.`);
      });
      const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), {
        now: () => clockAtStart,
        recoveryWindowMs: 60_000,
        requestTimeoutMs: 25,
      });
      runtime.observeIdentity({
        userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
        scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
      });
      await runtime.rotateCsrfV2();

      let commandId: string | undefined;
      if (cause === '202') {
        const accepted = await runtime.executeCommand(request);
        expect(accepted.status).toBe(202);
        commandId = accepted.commandId;
      } else {
        await expect(runtime.executeCommand(request)).rejects.toBeDefined();
        commandId = runtime.pendingCommands.list()[0]?.id;
      }
      expect(commandId).toBeDefined();
      const original = structuredClone(runtime.pendingCommands.get(commandId ?? '')!);
      expect(original).toMatchObject({
        idempotencyKey,
        operationId,
        apiVersion: 'v2',
        method: request.method,
        href: request.href,
        sessionEpoch: 1,
        createdAt: clockAtStart,
        recoveryDeadline: clockAtStart + 60_000,
        ...(request.etag === undefined ? {} : { etag: request.etag }),
        status: 'in-flight',
        state: cause === '202' ? 'querying-status' : 'result-unknown',
      });
      expect(original.requestId).toBe(cause === '202' ? FIXED_UUID : undefined);
      if (cause === '502' || cause === '503') {
        expect(original.problem).toMatchObject({ requestId: FIXED_UUID, status: cause === '502' ? 502 : 503 });
      }
      expect(original.recoveryAttempts ?? 0).toBe(0);

      const recovered = await runtime.recoverPendingCommand(commandId ?? '');
      expect(recovered.data).toMatchObject({ kind: 'succeeded-receipt', operationId, hydration: 'refresh-required' });
      expect(runtime.pendingCommands.get(commandId ?? '')).toMatchObject({ status: 'succeeded', state: 'succeeded' });
      expect(statusCalls).toHaveLength(1);
      expect(statusCalls[0]).toMatchObject({
        method: 'GET', pathname: '/api/v2/commands/status', search: '',
        idempotencyKey, operationId, requestId: expect.any(String),
      });
      expect(statusCalls[0]?.requestId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(mutationCalls).toHaveLength(1);
      expect(mutationCalls[0]).toMatchObject({
        method: request.method.toUpperCase(),
        pathname: new URL(request.href, 'http://localhost').pathname,
        idempotencyKey,
        etag: request.etag ?? null,
        requestId: expect.any(String),
      });
      expect(mutationCalls.filter((call) => call.method === 'POST')).toHaveLength(request.method.toUpperCase() === 'POST' ? 1 : 0);
      if (request.body === undefined) expect(mutationCalls[0]?.body).toBeUndefined();
      else expect(JSON.parse(String(mutationCalls[0]?.body))).toEqual(request.body);
      const recoveredSnapshot = runtime.pendingCommands.get(commandId ?? '');
      expect(recoveredSnapshot).toMatchObject({
        idempotencyKey,
        operationId,
        sessionEpoch: original.sessionEpoch,
        createdAt: original.createdAt,
        recoveryDeadline: original.recoveryDeadline,
      });
      expect(recoveredSnapshot?.requestId).toBe(original.requestId);
      expect(recoveredSnapshot?.recoveryAttempts ?? 0).toBe(original.recoveryAttempts ?? 0);
      const taskCommentMutation = operationId === 'createTaskCommentV2' || operationId === 'detachTaskCommentAttachmentV2';
      expect(hydrationCalls).toHaveLength(taskCommentMutation ? 0 : 1);
      if (!taskCommentMutation) {
        expect(hydrationCalls[0]).toMatchObject({ method: 'GET', requestId: expect.any(String) });
        expect(hydrationCalls[0]?.pathname).toMatch(/^\/api\/v2\//);
      }
      if (cause === 'timeout') expect(mutationCalls[0]?.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    },
  );

  it.each(STAGE9_MUTATION_IDS.flatMap((operationId) => STATUS_STATES.map((state) => [operationId, state] as const)))(
    'advances %s through runtime recovery state %s',
    async (operationId, initialState) => {
      vi.stubEnv('VITE_STAGE9_MODE', 'api');
      const idempotencyKey = `fib-state:${operationId}:${initialState}`;
      const request = mutationRequest(operationId, idempotencyKey);
      const statusCalls: ReturnType<typeof recordedRequest>[] = [];
      const mutationCalls: ReturnType<typeof recordedRequest>[] = [];
      const hydrationCalls: ReturnType<typeof recordedRequest>[] = [];
      let statusRead = 0;
      const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = recordedRequest(input, init);
        if (call.pathname === '/api/v2/auth/csrf') {
          return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
        }
        if (call.pathname === '/api/v2/commands/status') {
          statusCalls.push(call);
          statusRead += 1;
          const state = statusRead === 1 ? initialState : 'SUCCEEDED';
          const headers = {
            'Content-Location': '/api/v2/commands/status',
            ...(state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED' ? { 'Retry-After': '1' } : {}),
          };
          return jsonResponse(commandStatus(operationId, state), 200, headers);
        }
        if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === request.method.toUpperCase()) {
          mutationCalls.push(call);
          return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
            'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
          });
        }
        if (call.method === 'GET') {
          hydrationCalls.push(call);
          return new Response(JSON.stringify({
            type: 'urn:autoflow:problem:forbidden', title: 'Hydration forbidden', status: 403,
            code: 'FORBIDDEN', requestId: FIXED_UUID, retryable: false,
          }), { status: 403, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
        }
        throw new Error(`Unexpected ${call.method} ${call.pathname} in the status-state matrix.`);
      });
      const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), {
        now: () => 1_800_000_000_000,
        recoveryWindowMs: 60_000,
        requestTimeoutMs: 500,
        sleep: async () => {},
      });
      runtime.observeIdentity({
        userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
        scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
      });
      await runtime.rotateCsrfV2();
      const accepted = await runtime.executeCommand(request);
      expect(accepted.status).toBe(202);
      const commandId = accepted.commandId ?? '';
      const original = structuredClone(runtime.pendingCommands.get(commandId)!);
      expect(original).toMatchObject({
        idempotencyKey,
        operationId,
        sessionEpoch: 1,
        createdAt: 1_800_000_000_000,
        recoveryDeadline: 1_800_000_060_000,
        requestId: FIXED_UUID,
      });
      expect(original.recoveryAttempts ?? 0).toBe(0);

      if (initialState === 'FAILED') {
        await expect(runtime.recoverPendingCommand(commandId)).rejects.toMatchObject({ name: 'PendingCommandFailedError' });
        expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'failed', state: 'failed-stable' });
      } else if (initialState === 'RECOVERY_REQUIRED') {
        const replayed = await runtime.recoverPendingCommand(commandId);
        expect(replayed.status).toBe(202);
        const completed = await runtime.recoverPendingCommand(commandId);
        expect(completed.data).toMatchObject({ kind: 'succeeded-receipt', operationId });
        expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
      } else {
        const completed = await runtime.recoverPendingCommand(commandId);
        expect(completed.data).toMatchObject({ kind: 'succeeded-receipt', operationId });
        expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
      }

      const taskCommentMutation = operationId === 'createTaskCommentV2' || operationId === 'detachTaskCommentAttachmentV2';
      expect(statusCalls).toHaveLength(initialState === 'IN_PROGRESS' || initialState === 'RECOVERY_REQUIRED' ? 2 : 1);
      expect(statusCalls.every((call) => call.method === 'GET'
        && call.pathname === '/api/v2/commands/status'
        && call.idempotencyKey === idempotencyKey
        && call.operationId === operationId
        && /^[0-9a-f-]{36}$/i.test(call.requestId ?? ''))).toBe(true);
      const replayCount = initialState === 'RECOVERY_REQUIRED' ? 2 : 1;
      expect(mutationCalls).toHaveLength(replayCount);
      expect(mutationCalls.filter((call) => call.method === 'POST')).toHaveLength(request.method.toUpperCase() === 'POST' ? replayCount : 0);
      for (const call of mutationCalls) {
        expect(call.method).toBe(request.method.toUpperCase());
        expect(call.pathname).toBe(new URL(request.href, 'http://localhost').pathname);
        expect(call.idempotencyKey).toBe(idempotencyKey);
        expect(call.etag).toBe(request.etag ?? null);
        expect(call.requestId).toMatch(/^[0-9a-f-]{36}$/i);
        if (request.body === undefined) expect(call.body).toBeUndefined();
        else expect(JSON.parse(String(call.body))).toEqual(request.body);
      }
      if (initialState === 'RECOVERY_REQUIRED') {
        expect(mutationCalls[1]).toMatchObject({ method: mutationCalls[0]?.method, pathname: mutationCalls[0]?.pathname, idempotencyKey, etag: request.etag ?? null });
        expect(mutationCalls[1]?.body).toBe(mutationCalls[0]?.body);
      }
      const recoveredSnapshot = runtime.pendingCommands.get(commandId)!;
      expect(recoveredSnapshot).toMatchObject({
        idempotencyKey: original.idempotencyKey,
        operationId: original.operationId,
        sessionEpoch: original.sessionEpoch,
        createdAt: original.createdAt,
        recoveryDeadline: original.recoveryDeadline,
      });
      expect(recoveredSnapshot.requestId).toBe(original.requestId);
      expect(recoveredSnapshot.recoveryAttempts ?? 0).toBe(original.recoveryAttempts ?? 0);
      const shouldHydrate = initialState !== 'FAILED' && !taskCommentMutation;
      expect(hydrationCalls).toHaveLength(shouldHydrate ? 1 : 0);
      if (shouldHydrate) {
        expect(hydrationCalls[0]).toMatchObject({ method: 'GET', requestId: expect.any(String) });
        expect(hydrationCalls[0]?.pathname).toMatch(/^\/api\/v2\//);
      }
    },
  );

  it.each(STAGE9_MUTATION_IDS)('preserves the %s snapshot after cross-operation status rejection, then recovers same-key', async (operationId) => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const otherOperationId = STAGE9_MUTATION_IDS[(STAGE9_MUTATION_IDS.indexOf(operationId) + 1) % STAGE9_MUTATION_IDS.length];
    if (otherOperationId === undefined) throw new Error('Stage 9 mutation list must not be empty.');
    const idempotencyKey = `fib-cross-recover:${operationId}`;
    const request = mutationRequest(operationId, idempotencyKey);
    const statusCalls: ReturnType<typeof recordedRequest>[] = [];
    const mutationCalls: ReturnType<typeof recordedRequest>[] = [];
    let statusRead = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.pathname === '/api/v2/commands/status') {
        statusCalls.push(call);
        statusRead += 1;
        const responseOperation = statusRead === 1 ? otherOperationId : operationId;
        return jsonResponse(commandStatus(responseOperation, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
      }
      if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === request.method.toUpperCase()) {
        mutationCalls.push(call);
        return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
          'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
        });
      }
      if (call.method === 'GET') {
        return new Response(JSON.stringify({
          type: 'urn:autoflow:problem:forbidden', title: 'Hydration forbidden', status: 403,
          code: 'FORBIDDEN', requestId: FIXED_UUID, retryable: false,
        }), { status: 403, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in the cross-operation recovery matrix.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), {
      now: () => 1_800_000_000_000,
      recoveryWindowMs: 60_000,
      requestTimeoutMs: 500,
    });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();
    const accepted = await runtime.executeCommand(request);
    const commandId = accepted.commandId ?? '';
    const original = structuredClone(runtime.pendingCommands.get(commandId)!);

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toThrow('CommandStatus operationId must match X-Command-Operation');
    const afterRejectedStatus = runtime.pendingCommands.get(commandId)!;
    expect({ ...afterRejectedStatus, state: original.state, status: original.status }).toEqual(original);
    expect(afterRejectedStatus).toMatchObject({ state: 'result-unknown', status: 'in-flight' });
    expect(original).toMatchObject({ sessionEpoch: 1, createdAt: 1_800_000_000_000, recoveryDeadline: 1_800_000_060_000, idempotencyKey, operationId });
    expect(original.requestId).toBe(FIXED_UUID);
    expect(original.recoveryAttempts ?? 0).toBe(0);

    const repaired = await runtime.recoverPendingCommand(commandId);
    expect(repaired.data).toMatchObject({ kind: 'succeeded-receipt', operationId });
    expect(statusCalls).toHaveLength(2);
    expect(statusCalls.every((call) => call.method === 'GET'
      && call.pathname === '/api/v2/commands/status'
      && call.idempotencyKey === idempotencyKey
      && call.operationId === operationId
      && /^[0-9a-f-]{36}$/i.test(call.requestId ?? ''))).toBe(true);
    expect(mutationCalls).toHaveLength(1);
    expect(mutationCalls.filter((call) => call.method === 'POST')).toHaveLength(request.method.toUpperCase() === 'POST' ? 1 : 0);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  const STATUS_REJECTION_SCENARIOS = ['bad-json', 'missing-header', 'cross-operation', 'status-403', 'status-500', 'network'] as const;

  it.each(STATUS_REJECTION_SCENARIOS)('keeps the original snapshot after %s status-read failure and recovers same key', async (scenario) => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'createDocumentVersionV2';
    const idempotencyKey = `fib-u-recovery:${scenario}`;
    const request = mutationRequest(operationId, idempotencyKey);
    const statusCalls: ReturnType<typeof recordedRequest>[] = [];
    const mutationCalls: ReturnType<typeof recordedRequest>[] = [];
    let statusRead = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.pathname === '/api/v2/commands/status') {
        statusCalls.push(call);
        statusRead += 1;
        if (statusRead > 1) {
          return jsonResponse(commandStatus(operationId, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
        }
        if (scenario === 'bad-json') {
          return new Response('{', { status: 200, headers: { ...responseHeaders(), 'Content-Type': 'application/json', 'Content-Location': '/api/v2/commands/status' } });
        }
        if (scenario === 'missing-header') return jsonResponse(commandStatus(operationId, 'SUCCEEDED'));
        if (scenario === 'cross-operation') {
          return jsonResponse(commandStatus('createTaskV2', 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
        }
        if (scenario === 'network') throw new TypeError('Controlled status GET disconnected.');
        const status = scenario === 'status-403' ? 403 : 500;
        return new Response(JSON.stringify({
          type: 'urn:autoflow:problem:status-read-rejected', title: 'Status read rejected', status,
          code: 'INTERNAL_ERROR', requestId: FIXED_UUID, retryable: false,
        }), { status, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
      }
      if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === request.method.toUpperCase()) {
        mutationCalls.push(call);
        return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
          'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
        });
      }
      if (call.method === 'GET') {
        return new Response(JSON.stringify({
          type: 'urn:autoflow:problem:forbidden', title: 'Hydration forbidden', status: 403,
          code: 'FORBIDDEN', requestId: FIXED_UUID, retryable: false,
        }), { status: 403, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in status rejection recovery.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), {
      now: () => 1_800_000_000_000,
      recoveryWindowMs: 60_000,
      requestTimeoutMs: 500,
    });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();
    const accepted = await runtime.executeCommand(request);
    const commandId = accepted.commandId ?? '';
    const original = structuredClone(runtime.pendingCommands.get(commandId)!);

    await expect(runtime.recoverPendingCommand(commandId)).rejects.toBeDefined();
    const afterRejectedStatus = runtime.pendingCommands.get(commandId)!;
    expect({ ...afterRejectedStatus, state: original.state, status: original.status }).toEqual(original);
    expect(afterRejectedStatus).toMatchObject({ status: 'in-flight', state: 'result-unknown' });
    expect(original).toMatchObject({
      idempotencyKey, operationId, apiVersion: 'v2', method: request.method, href: request.href,
      sessionEpoch: 1, createdAt: 1_800_000_000_000, recoveryDeadline: 1_800_000_060_000,
      requestId: FIXED_UUID,
    });
    expect(original.recoveryAttempts ?? 0).toBe(0);
    expect(mutationCalls).toHaveLength(1);
    expect(statusCalls).toHaveLength(1);
    expect(statusCalls[0]).toMatchObject({ method: 'GET', pathname: '/api/v2/commands/status', idempotencyKey, operationId });
    expect(statusCalls[0]?.requestId).toMatch(/^[0-9a-f-]{36}$/i);

    const recovered = await runtime.recoverPendingCommand(commandId);
    expect(recovered.data).toMatchObject({ kind: 'succeeded-receipt', operationId, resourceType: 'DOCUMENT_VERSION', hydration: 'refresh-required' });
    expect(statusCalls).toHaveLength(2);
    expect(statusCalls.every((call) => call.method === 'GET'
      && call.pathname === '/api/v2/commands/status'
      && call.idempotencyKey === idempotencyKey
      && call.operationId === operationId
      && /^[0-9a-f-]{36}$/i.test(call.requestId ?? ''))).toBe(true);
    expect(mutationCalls).toHaveLength(1);
    expect(mutationCalls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(runtime.pendingCommands.get(commandId)).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  it('hydrates a successful DocumentVersion command through its own GET operation', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'createDocumentVersionV2';
    const idempotencyKey = 'fib-t7-document-version';
    const request = mutationRequest(operationId, idempotencyKey);
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const sourceVersion = fixtures.joyho40.positive.find((fixture) => fixture.id === 'document-response')?.value.currentVersion;
    if (!isRecord(sourceVersion)) throw new Error('The signed DocumentVersion fixture is unavailable.');
    const version = { ...sourceVersion, id: FIXED_UUID, documentId: FIXED_UUID };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === 'POST') {
        return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
          'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
        });
      }
      if (call.pathname === '/api/v2/commands/status') {
        return jsonResponse(commandStatus(operationId, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
      }
      if (call.method === 'GET') return jsonResponse(version, 200, { ETag: '"v1"' });
      throw new Error(`Unexpected ${call.method} ${call.pathname} in DocumentVersion hydration.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();
    const accepted = await runtime.executeCommand(request);
    const recovered = await runtime.recoverPendingCommand(accepted.commandId ?? '');
    expect(recovered.data).toMatchObject({ id: FIXED_UUID, documentId: FIXED_UUID });
    const versionGet = calls.find((call) => call.method === 'GET' && call.pathname.includes('/versions/'));
    expect(versionGet).toMatchObject({
      method: 'GET', pathname: `/api/v2/documents/${FIXED_UUID}/versions/${FIXED_UUID}`,
    });
    const mutationIndex = calls.findIndex((call) => call.method === 'POST');
    const statusIndex = calls.findIndex((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status');
    const versionIndex = calls.findIndex((call) => call.method === 'GET' && call.pathname === `/api/v2/documents/${FIXED_UUID}/versions/${FIXED_UUID}`);
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(calls[mutationIndex]).toMatchObject({ idempotencyKey, etag: '"v1"' });
    expect(JSON.parse(String(calls[mutationIndex]?.body))).toEqual(request.body);
    expect(statusIndex).toBeGreaterThan(mutationIndex);
    expect(versionIndex).toBeGreaterThan(statusIndex);
    expect(calls[statusIndex]).toMatchObject({ idempotencyKey, operationId });
    expect(calls.filter((call) => call.pathname === '/api/v2/commands/status')).toHaveLength(1);
    expect(calls.some((call) => call.method === 'GET' && call.pathname === `/api/v2/documents/${FIXED_UUID}`)).toBe(false);
    expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({
      idempotencyKey, operationId, sessionEpoch: 1, status: 'succeeded', state: 'succeeded',
    });
  });

  it.each(['forbidden', 'offline'] as const)('returns a DocumentVersion receipt after %s hydration', async (failure) => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'createDocumentVersionV2';
    const idempotencyKey = `fib-version-hydration:${failure}`;
    const request = mutationRequest(operationId, idempotencyKey);
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === 'POST') {
        return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
          'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
        });
      }
      if (call.pathname === '/api/v2/commands/status') {
        return jsonResponse(commandStatus(operationId, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
      }
      if (call.method === 'GET' && failure === 'offline') throw new TypeError('Controlled DocumentVersion hydration disconnected.');
      if (call.method === 'GET') {
        return new Response(JSON.stringify({
          type: 'urn:autoflow:problem:forbidden', title: 'Hydration forbidden', status: 403,
          code: 'FORBIDDEN', requestId: FIXED_UUID, retryable: false,
        }), { status: 403, headers: { ...responseHeaders(), 'Content-Type': 'application/problem+json' } });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in DocumentVersion receipt test.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();
    const accepted = await runtime.executeCommand(request);
    const recovered = await runtime.recoverPendingCommand(accepted.commandId ?? '');
    expect(recovered.data).toMatchObject({
      kind: 'succeeded-receipt', operationId, resourceType: 'DOCUMENT_VERSION',
      resourceId: FIXED_UUID, resultHref: `/api/v2/documents/${FIXED_UUID}/versions/${FIXED_UUID}`,
      hydration: 'refresh-required',
    });
    const versionGets = calls.filter((call) => call.method === 'GET' && call.pathname.includes('/versions/'));
    expect(versionGets).toHaveLength(1);
    expect(versionGets[0]?.pathname).toBe(`/api/v2/documents/${FIXED_UUID}/versions/${FIXED_UUID}`);
    expect(calls.some((call) => call.method === 'GET' && /^\/api\/v2\/documents\/[^/]+$/.test(call.pathname))).toBe(false);
    expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({ status: 'succeeded', state: 'succeeded' });
  });

  it.each(['createTaskCommentV2', 'detachTaskCommentAttachmentV2'] as const)(
    'keeps %s as a TaskComment receipt without hydrating the comment or parent Task',
    async (operationId) => {
      vi.stubEnv('VITE_STAGE9_MODE', 'api');
      const request = mutationRequest(operationId, `fib-task-comment:${operationId}`);
      const calls: ReturnType<typeof recordedRequest>[] = [];
      const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = recordedRequest(input, init);
        calls.push(call);
        if (call.pathname === '/api/v2/auth/csrf') {
          return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
        }
        if (call.pathname === new URL(request.href, 'http://localhost').pathname && call.method === request.method.toUpperCase()) {
          return jsonResponse(commandStatus(operationId, 'IN_PROGRESS'), 202, {
            'Content-Location': '/api/v2/commands/status', 'Retry-After': '1',
          });
        }
        if (call.pathname === '/api/v2/commands/status') {
          return jsonResponse(commandStatus(operationId, 'SUCCEEDED'), 200, { 'Content-Location': '/api/v2/commands/status' });
        }
        if (call.method === 'GET') throw new Error(`Unexpected TaskComment hydration GET ${call.pathname}.`);
        throw new Error(`Unexpected ${call.method} ${call.pathname} in TaskComment receipt test.`);
      });
      const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
      runtime.observeIdentity({
        userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
        scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
      });
      await runtime.rotateCsrfV2();
      const accepted = await runtime.executeCommand(request);
      const recovered = await runtime.recoverPendingCommand(accepted.commandId ?? '');
      expect(recovered.data).toMatchObject({
        kind: 'succeeded-receipt', operationId, resourceType: 'TASK_COMMENT',
        resourceId: FIXED_UUID, hydration: 'refresh-required',
      });
      const getCalls = calls.filter((call) => call.method === 'GET');
      expect(getCalls.map((call) => call.pathname).sort()).toEqual(['/api/v2/auth/csrf', '/api/v2/commands/status']);
      expect(getCalls.filter((call) => call.pathname === '/api/v2/commands/status')).toHaveLength(1);
      const mutationIndex = calls.findIndex((call) => call.method === request.method.toUpperCase());
      const statusIndex = calls.findIndex((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status');
      expect(mutationIndex).toBeGreaterThan(-1);
      expect(statusIndex).toBeGreaterThan(mutationIndex);
      expect(calls[mutationIndex]).toMatchObject({
        pathname: new URL(request.href, 'http://localhost').pathname,
        idempotencyKey: request.idempotencyKey,
        etag: request.etag ?? null,
      });
      if (request.body !== undefined) expect(JSON.parse(String(calls[mutationIndex]?.body))).toEqual(request.body);
      expect(calls[statusIndex]).toMatchObject({ idempotencyKey: request.idempotencyKey, operationId });
      expect(calls.some((call) => call.method === 'GET' && /^\/api\/v2\/tasks\/[^/]+$/.test(call.pathname))).toBe(false);
      expect(calls.some((call) => call.method === 'GET' && call.pathname.includes('/comments/'))).toBe(false);
      expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({
        idempotencyKey: request.idempotencyKey, operationId, sessionEpoch: 1, status: 'succeeded', state: 'succeeded',
      });
    },
  );

  it('accepts a synchronous generated DocumentVersion 201 without a status read', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'createDocumentVersionV2';
    const idempotencyKey = 'qa11401-sync-document-version';
    const request = mutationRequest(operationId, idempotencyKey);
    const sourceVersion = fixtures.joyho40.positive.find((fixture) => fixture.id === 'document-response')?.value.currentVersion;
    if (!isRecord(sourceVersion)) throw new Error('The signed DocumentVersion fixture is unavailable.');
    const documentVersion = { ...sourceVersion, id: FIXED_UUID, documentId: FIXED_UUID };
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.method === 'POST' && call.pathname === new URL(request.href, 'http://localhost').pathname) {
        return jsonResponse(documentVersion, 201, {
          Location: `/api/v2/documents/${FIXED_UUID}/versions/${FIXED_UUID}`,
          ETag: '"v2"',
        });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in synchronous DocumentVersion 201.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();

    const accepted = await runtime.executeCommand(request);
    expect(accepted.status).toBe(201);
    expect(accepted.data).toMatchObject({ id: FIXED_UUID, documentId: FIXED_UUID });
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(calls.filter((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status')).toHaveLength(0);
    expect(calls.filter((call) => call.method === 'GET').map((call) => call.pathname)).toEqual(['/api/v2/auth/csrf']);
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({
      method: 'POST', pathname: new URL(request.href, 'http://localhost').pathname,
      idempotencyKey, etag: '"v1"',
    });
    expect(JSON.parse(String(calls.find((call) => call.method === 'POST')?.body))).toEqual(request.body);
    expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({
      idempotencyKey, operationId, sessionEpoch: 1, status: 'succeeded', state: 'succeeded',
    });
  });

  it('accepts a synchronous generated TaskComment 201 as the returned resource without a status read', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'createTaskCommentV2';
    const idempotencyKey = 'qa11401-sync-task-comment';
    const request = mutationRequest(operationId, idempotencyKey);
    const taskComment = {
      ...(schemaSample({ $ref: '#/components/schemas/TaskCommentV2' }) as Record<string, unknown>),
      id: FIXED_UUID,
      taskId: FIXED_UUID,
    };
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.method === 'POST' && call.pathname === new URL(request.href, 'http://localhost').pathname) {
        return jsonResponse(taskComment, 201, {
          Location: `/api/v2/tasks/${FIXED_UUID}/comments/${FIXED_UUID}`,
          ETag: '"v2"',
        });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in synchronous TaskComment 201.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();

    const accepted = await runtime.executeCommand(request);
    expect(accepted.status).toBe(201);
    expect(accepted.data).toMatchObject({ id: FIXED_UUID, taskId: FIXED_UUID });
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(calls.filter((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status')).toHaveLength(0);
    expect(calls.filter((call) => call.method === 'GET').map((call) => call.pathname)).toEqual(['/api/v2/auth/csrf']);
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({
      method: 'POST', pathname: new URL(request.href, 'http://localhost').pathname,
      idempotencyKey, etag: '"v1"',
    });
    expect(JSON.parse(String(calls.find((call) => call.method === 'POST')?.body))).toEqual(request.body);
    expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({
      idempotencyKey, operationId, sessionEpoch: 1, status: 'succeeded', state: 'succeeded',
    });
  });

  it('accepts a synchronous generated Delivery 200 without a status or resource read', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const operationId = 'updateDeliveryV2';
    const idempotencyKey = 'qa11401-sync-delivery-update';
    const request = mutationRequest(operationId, idempotencyKey);
    const delivery = {
      ...(schemaSample({ $ref: '#/components/schemas/DeliveryV2' }) as Record<string, unknown>),
      order: {
        visibility: 'VISIBLE',
        type: 'ORDER',
        id: FIXED_UUID,
        label: 'Synchronous test order',
        href: `/api/v2/orders/${FIXED_UUID}`,
      },
    };
    expect(runtimeValidator.validate('DeliveryV2', delivery), JSON.stringify(runtimeValidator.errors)).toBe(true);
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.method === request.method.toUpperCase() && call.pathname === new URL(request.href, 'http://localhost').pathname) {
        return jsonResponse(delivery, 200, { ETag: '"v2"' });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} in synchronous Delivery 200.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();

    const accepted = await runtime.executeCommand(request);
    expect(accepted.status).toBe(200);
    expect(isRecord(accepted.data)).toBe(true);
    expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(1);
    expect(calls.filter((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status')).toHaveLength(0);
    expect(calls.filter((call) => call.method === 'GET').map((call) => call.pathname)).toEqual(['/api/v2/auth/csrf']);
    expect(calls.find((call) => call.method === 'PATCH')).toMatchObject({
      method: 'PATCH', pathname: new URL(request.href, 'http://localhost').pathname,
      idempotencyKey, etag: '"v1"',
    });
    expect(JSON.parse(String(calls.find((call) => call.method === 'PATCH')?.body))).toEqual(request.body);
    expect(runtime.pendingCommands.get(accepted.commandId ?? '')).toMatchObject({
      idempotencyKey, operationId, sessionEpoch: 1, status: 'succeeded', state: 'succeeded',
    });
  });

  it.each([
    {
      operationId: 'createDocumentVersionV2',
      responseSchema: 'DocumentVersionV2',
      bodyParent: 'documentId',
      locator: `/api/v2/documents/${FIXED_UUID}/versions/22222222-2222-4222-8222-222222222222`,
    },
    {
      operationId: 'createTaskCommentV2',
      responseSchema: 'TaskCommentV2',
      bodyParent: 'taskId',
      locator: `/api/v2/tasks/22222222-2222-4222-8222-222222222222/comments/${FIXED_UUID}`,
    },
  ] as const)('rejects a mismatched synchronous 201 Location for $operationId', async ({ operationId, responseSchema, bodyParent, locator }) => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const idempotencyKey = `qa11401-invalid-location:${operationId}`;
    const request = mutationRequest(operationId, idempotencyKey);
    const sourceResponse = responseSchema === 'DocumentVersionV2'
      ? fixtures.joyho40.positive.find((fixture) => fixture.id === 'document-response')?.value.currentVersion
      : schemaSample({ $ref: `#/components/schemas/${responseSchema}` });
    if (!isRecord(sourceResponse)) throw new Error(`The signed ${responseSchema} fixture is unavailable.`);
    const responseBody = {
      ...sourceResponse,
      id: FIXED_UUID,
      [bodyParent]: FIXED_UUID,
    };
    const calls: ReturnType<typeof recordedRequest>[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = recordedRequest(input, init);
      calls.push(call);
      if (call.pathname === '/api/v2/auth/csrf') {
        return jsonResponse({ csrfToken: 'valid-csrf-token-123456', expiresAt: '2099-01-01T00:00:00Z' });
      }
      if (call.method === 'POST' && call.pathname === new URL(request.href, 'http://localhost').pathname) {
        return jsonResponse(responseBody, 201, { Location: locator, ETag: '"v2"' });
      }
      throw new Error(`Unexpected ${call.method} ${call.pathname} while rejecting a mismatched Location.`);
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), { requestTimeoutMs: 500 });
    runtime.observeIdentity({
      userId: 'c-l1-user', organizationId: 'c-l1-org', capabilities: [],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await runtime.rotateCsrfV2();

    await expect(runtime.executeCommand(request)).rejects.toThrow(/201 Location/);
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(calls.filter((call) => call.method === 'GET' && call.pathname === '/api/v2/commands/status')).toHaveLength(0);
    expect(calls.filter((call) => call.method === 'GET').map((call) => call.pathname)).toEqual(['/api/v2/auth/csrf']);
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({ idempotencyKey });
    expect(JSON.parse(String(calls.find((call) => call.method === 'POST')?.body))).toEqual(request.body);
    expect(runtime.pendingCommands.list()[0]).toMatchObject({
      idempotencyKey, operationId, sessionEpoch: 1, status: 'failed', state: 'failed-stable',
    });
  });

  it.each(STAGE9_MUTATION_IDS.flatMap((operationId) => STATUS_STATES.map((state) => [operationId, state] as const)))(
    'validates %s status state %s through the signed generated client',
    async (operationId, state) => {
      const payload = commandStatus(operationId, state);
      expect(runtimeValidator.validate('CommandStatus', payload), JSON.stringify(runtimeValidator.errors)).toBe(true);
      const headers = new Headers({
        ...responseHeaders(),
        'Content-Type': 'application/json',
        'Content-Location': '/api/v2/commands/status',
      });
      if (state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED') headers.set('Retry-After', '1');
      const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200, headers }));
      const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });
      const response = await adapter.request({
        apiVersion: 'v2',
        method: 'GET',
        href: '/api/v2/commands/status',
        operationId: 'getCommandStatusV2',
        requiresCsrf: false,
        idempotencyKey: `status:${operationId}:${state}`,
        headers: { 'X-Command-Operation': operationId },
      });

      expect(response.data).toMatchObject({ operationId, state });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it('delivers a contract-valid hidden 404 from command-status recovery to the runtime as a Problem', async () => {
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const idempotencyKey = 'reassign-hidden-404-original-key';
    const requestId = '22222222-2222-4222-8222-222222222222';
    let captured: ReturnType<typeof recordedRequest> | undefined;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      captured = recordedRequest(input, init);
      return new Response(JSON.stringify({
        type: 'urn:autoflow:problem:resource-not-found',
        title: 'Resource not found',
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        requestId,
        retryable: false,
      }), {
        status: 404,
        headers: {
          'X-Request-ID': requestId,
          'Cache-Control': 'no-store',
          'Content-Type': 'application/problem+json',
        },
      });
    });
    const runtime = new SessionRuntime(createGeneratedContractAdapter({ fetch: fetchImpl }), {
      now: () => 1_800_000_000_000,
      requestTimeoutMs: 500,
    });
    runtime.observeIdentity({
      userId: 'reassign-owner', organizationId: 'reassign-org', capabilities: ['task.reassign'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    runtime.pendingCommands.add({
      id: FIXED_UUID,
      idempotencyKey,
      sessionEpoch: runtime.snapshot.epoch,
      status: 'in-flight',
      state: 'result-unknown',
      operationId: 'reassignTaskV2',
      apiVersion: 'v2',
      method: 'POST',
      href: '/api/v2/tasks/33333333-3333-4333-8333-333333333333/reassign',
      createdAt: 1_800_000_000_000,
      recoveryDeadline: 1_800_000_060_000,
    });

    const recovery = runtime.recoverPendingCommand(FIXED_UUID);
    await expect(recovery).rejects.toBeInstanceOf(ApiProblemError);
    await expect(recovery).rejects.toMatchObject({
      name: 'ApiProblemError',
      status: 404,
      problem: { status: 404, code: 'RESOURCE_NOT_FOUND', requestId },
      headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' },
    });
    expect(captured).toMatchObject({
      method: 'GET',
      pathname: '/api/v2/commands/status',
      idempotencyKey,
      operationId: 'reassignTaskV2',
    });
    expect(runtime.pendingCommands.get(FIXED_UUID)).toMatchObject({
      idempotencyKey,
      status: 'in-flight',
      state: 'result-unknown',
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it.each(STAGE9_MUTATION_IDS)('rejects a cross-operation status for %s', async (requestedOperationId) => {
    const requestedIndex = STAGE9_MUTATION_IDS.indexOf(requestedOperationId);
    const otherOperationId = STAGE9_MUTATION_IDS[(requestedIndex + 1) % STAGE9_MUTATION_IDS.length];
    if (otherOperationId === undefined) throw new Error('Stage 9 mutation list must not be empty.');
    const payload = commandStatus(otherOperationId, 'FAILED');
    const headers = new Headers({
      ...responseHeaders(),
      'Content-Type': 'application/json',
      'Content-Location': '/api/v2/commands/status',
    });
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200, headers }));
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });

    await expect(adapter.request({
      apiVersion: 'v2',
      method: 'GET',
      href: '/api/v2/commands/status',
      operationId: 'getCommandStatusV2',
      requiresCsrf: false,
      idempotencyKey: `cross-op:${requestedOperationId}`,
      headers: { 'X-Command-Operation': requestedOperationId, 'Idempotency-Key': `cross-op:${requestedOperationId}` },
    })).rejects.toThrow('CommandStatus operationId must match X-Command-Operation');
    expect(otherOperationId).not.toBe(requestedOperationId);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not accept candidate input that smuggles dependencyIds into createTask', async () => {
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: vi.fn() });

    await expect(adapter.request({
      ...createStage9Request('createTaskV2', {
        body: { ...fixtures.joyho40.positive.find((fixture) => fixture.id === 'task-create-manual-action')?.value, dependencyIds: ['55555555-5555-4555-8555-555555555556'] } as never,
        idempotencyKey: 'idem-task',
      }),
      headers: {
        'X-CSRF-Token': 'csrf-token-value-with-at-least-16',
        'Idempotency-Key': 'idem-task',
      },
    })).rejects.toThrow(/dependency|invalid|schema/i);
  });
});
