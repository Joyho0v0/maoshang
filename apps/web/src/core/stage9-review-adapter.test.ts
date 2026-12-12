import fixtures from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/fixtures.json';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.0-review-validation-r1/runtime-document.json';
// @ts-expect-error The accepted emitted candidate validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs';

import { createGeneratedContractAdapter } from './contract-adapter';
import { STAGE9_MUTATION_IDS, createStage9Request, getStage9Operation } from './stage9-contract';
import { createStage9ReviewAdapter } from './stage9-review-adapter';
import { SessionRuntime } from './session-runtime';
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
