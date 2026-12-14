import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { buildProblem } from '../../apps/api/src/common/http/problem.js';
import { validateV2Request, validateV2Response, v2OperationForRequest, type V2Operation } from '../../apps/api/src/modules/v2/v2-contract.js';
import { operations as candidateOperations } from '../../packages/contracts/openapi/v2/review/2.2.4-review/client.js';
import { createV2RuntimeValidator } from '../../packages/contracts/openapi/v2/review/2.2.4-review/runtime-validator.js';

const organizationId = '00000000-0000-4000-8000-000000000801';
const requestId = '00000000-0000-4000-8000-000000000802';
const operationsById = candidateOperations as unknown as Record<string, V2Operation>;

describe('identity v2 read contract binding', () => {
  it('binds exact operation ids, validates scalar and repeated query arrays, and rejects duplicate uniqueItems values', async () => {
    const { validator } = await runtimeContract();
    const expected = [
      ['listOrganizationUsersV2', 'GET', '/organizations/{organizationId}/users', 'IdentityUserPageV2'],
    ] as const;

    for (const [operationId, method, path, responseSchema] of expected) {
      const candidateOperation = requireOperation(operationId);
      const route = path.replace('{organizationId}', ':organizationId');
      const boundOperation = v2OperationForRequest({
        method,
        url: '/api/v2' + route,
        routeOptions: { url: '/api/v2' + route },
      } as FastifyRequest, 'JOYHO40_LOCAL');
      if (boundOperation === undefined) throw new Error(`Runtime binding for ${operationId} is missing.`);
      expect(candidateOperation.operationId).toBe(operationId);
      expect(boundOperation).toMatchObject({ method, path });
      expect(boundOperation.responses['200']).toMatchObject({
        schema: responseSchema,
        contentType: 'application/json',
        headers: {
          'X-Request-ID': { required: true },
          'Cache-Control': { required: true, schema: { type: 'string', const: 'no-store' } },
        },
      });
      for (const status of ['400', '401', '403', '503']) {
        expect(boundOperation.responses[status]).toMatchObject({
          schema: `Problem${status}`,
          contentType: 'application/problem+json',
          headers: {
            'X-Request-ID': { required: true },
            'Cache-Control': { required: true, schema: { type: 'string', const: 'no-store' } },
          },
        });
      }
    }

    for (const operationId of ['listOrganizationUsersV2', 'getGrantableAccessCatalogV2']) {
      expect(requireOperation(operationId).responses['404']?.schema).toBe('Problem404');
    }

    const list = requireOperation('listOrganizationUsersV2');
    for (const name of ['filter[status]', 'filter[roleId]', 'filter[groupId]']) {
      expect(list.parameters?.find((parameter) => parameter.name === name)).toMatchObject({
        in: 'query',
        style: 'form',
        explode: true,
        schema: { type: 'array', uniqueItems: true },
      });
    }
    expect(requireOperation('getCurrentOrganizationTreeV2').parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'X-Request-ID', in: 'header' }),
    ]));
    for (const [route, url] of [
      ['/api/v2/organizations/current/tree', '/api/v2/organizations/current/tree'],
      ['/api/v2/organizations/:organizationId/grantable-access', '/api/v2/organizations/00000000-0000-4000-8000-000000000801/grantable-access'],
    ]) {
      expect(v2OperationForRequest({ method: 'GET', url, routeOptions: { url: route } } as FastifyRequest, 'JOYHO40_LOCAL')).toBeUndefined();
    }

    const validRepeatedQuery = requestForList({ 'filter[status]': ['ACTIVE', 'DISABLED'] });
    validateV2Request(validRepeatedQuery, boundListOperation(), validator);
    validateV2Request(requestForList({ 'filter[status]': 'ACTIVE' }), boundListOperation(), validator);
    expect(() => validateV2Request(
      requestForList({ 'filter[status]': ['ACTIVE', 'ACTIVE'] }),
      boundListOperation(),
      validator,
    )).toThrow();
  });

  it('validates candidate success and Problem schemas with required request and cache headers', async () => {
    const { validator } = await runtimeContract();
    const successBodies: Record<string, unknown> = {
      listOrganizationUsersV2: { data: [], page: { hasNext: false, nextCursor: null } },
    };
    const successHeaders = new Map([['x-request-id', requestId], ['cache-control', 'no-store']]);
    const getHeader = (headers: Map<string, string>) => ({ get: (name: string) => headers.get(name.toLowerCase()) ?? null });

    for (const operationId of Object.keys(successBodies)) {
      const operation = requireOperation(operationId);
      validateV2Response(operation, 200, successBodies[operationId], getHeader(successHeaders), validator);
      for (const status of [400, 401, 403, ...(operation.responses['404'] === undefined ? [] : [404]), 503]) {
        const body = problemFor(status);
        validateV2Response(operation, status, body, getHeader(successHeaders), validator);
      }
    }
  });

  it('validates the versioned mixed-email consumer fixture across pages', async () => {
    const { validator } = await runtimeContract();
    const fixture = JSON.parse(await readFile(
      'packages/contracts/openapi/v2/review/2.2.4-review/consumer-fixtures.json',
      'utf8',
    )) as { pages: unknown[]; invalidPages: unknown[]; expectedVisibleIds: string[] };
    for (const page of fixture.pages) expect(validator.validate('IdentityUserPageV2', page)).toBe(true);
    for (const page of fixture.invalidPages) expect(validator.validate('IdentityUserPageV2', page)).toBe(false);
    const visibleIds = fixture.pages.flatMap((page) => (page as { data: Array<{ id: string }> }).data.map((row) => row.id));
    expect(visibleIds).toEqual(fixture.expectedVisibleIds);
  });

  it('keeps the three operation contracts stable and limits the versioned schema change to nullable email', async () => {
    const previousRoot = 'packages/contracts/openapi/v2/review/2.2.3-review';
    const candidateRoot = 'packages/contracts/openapi/v2/review/2.2.4-review';
    const previous = parse(await readFile(`${previousRoot}/openapi.yaml`, 'utf8')) as Record<string, unknown>;
    const candidate = parse(await readFile(`${candidateRoot}/openapi.yaml`, 'utf8')) as Record<string, unknown>;
    expect((candidate.info as Record<string, unknown>).version).toBe('2.2.4-review');
    const normalizedCandidate = structuredClone(candidate);
    const oldInfo = previous.info as Record<string, unknown>;
    (normalizedCandidate.info as Record<string, unknown>).version = oldInfo.version;
    const oldSchemas = (previous.components as Record<string, unknown>).schemas as Record<string, unknown>;
    const normalizedSchemas = (normalizedCandidate.components as Record<string, unknown>).schemas as Record<string, unknown>;
    const oldUserSchema = oldSchemas.IdentityUserV2 as Record<string, unknown>;
    const normalizedUserSchema = normalizedSchemas.IdentityUserV2 as Record<string, unknown>;
    (normalizedUserSchema.properties as Record<string, unknown>).email = (oldUserSchema.properties as Record<string, unknown>).email;
    expect(normalizedCandidate).toEqual(previous);
    expect(((normalizedSchemas.IdentityUserV2 as Record<string, unknown>).properties as Record<string, unknown>).email).toEqual(
      (oldUserSchema.properties as Record<string, unknown>).email,
    );
    expect(((candidate.components as Record<string, unknown>).schemas as Record<string, unknown>).IdentityUserV2 as Record<string, unknown>).toMatchObject({
      required: expect.arrayContaining(['email']),
      properties: {
        email: { type: ['string', 'null'], format: 'email', maxLength: 320 },
      },
    });
    expect(await readFile(`${candidateRoot}/client.ts`)).toEqual(await readFile(`${previousRoot}/client.ts`));
    expect(await readFile(`${candidateRoot}/runtime-validator.ts`)).toEqual(await readFile(`${previousRoot}/runtime-validator.ts`));
    const generatedTypes = await readFile(`${candidateRoot}/types.ts`, 'utf8');
    expect(generatedTypes).toContain('email: string | null;');
  });

  it('verifies the independent candidate artifact and bundle digests', async () => {
    const root = 'packages/contracts/openapi/v2/review/2.2.4-review';
    const manifest = JSON.parse(await readFile(`${root}/manifest.json`, 'utf8')) as {
      candidateVersion: string;
      files: Record<string, string>;
      contentBinding: { bundleSha256: string };
    };
    expect(manifest.candidateVersion).toBe('2.2.4-review');
    const records: string[] = [];
    for (const [name, expected] of Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b))) {
      const content = await readFile(`${root}/${name}`);
      const actual = createHash('sha256').update(content).digest('hex');
      expect(actual).toBe(expected);
      records.push(`${name}\0${actual}\n`);
    }
    expect(createHash('sha256').update(records.join('')).digest('hex')).toBe(manifest.contentBinding.bundleSha256);
  });
});

async function runtimeContract(): Promise<{ validator: ReturnType<typeof createV2RuntimeValidator> }> {
  const candidate = parse(await readFile('packages/contracts/openapi/v2/review/2.2.4-review/openapi.yaml', 'utf8')) as Record<string, unknown>;
  return { validator: createV2RuntimeValidator(candidate) };
}

function requestForList(query: Record<string, unknown>): FastifyRequest {
  return {
    method: 'GET',
    url: `/api/v2/organizations/${organizationId}/users`,
    routeOptions: { url: '/api/v2/organizations/:organizationId/users' },
    params: { organizationId },
    query,
    headers: {},
  } as FastifyRequest;
}

function boundListOperation(): V2Operation {
  const operation = v2OperationForRequest(requestForList({}), 'JOYHO40_LOCAL');
  if (operation === undefined) throw new Error('Runtime binding for listOrganizationUsersV2 is missing.');
  return operation;
}

function requireOperation(operationId: string): V2Operation {
  const operation = operationsById[operationId];
  if (operation === undefined) throw new Error(`Candidate operation ${operationId} is missing.`);
  return operation;
}

function problemFor(status: number): unknown {
  const inputs = {
    400: { code: 'VALIDATION_FAILED', title: 'Validation failed', violations: [{ field: 'filter[status]', code: 'INVALID_VALUE', message: 'The filter value is invalid.' }] },
    401: { code: 'AUTHENTICATION_REQUIRED', title: 'Authentication required' },
    403: { code: 'PERMISSION_DENIED', title: 'Permission denied' },
    404: { code: 'RESOURCE_NOT_FOUND', title: 'Resource not found' },
    503: { code: 'DEPENDENCY_UNAVAILABLE', title: 'Dependency unavailable', retryable: true },
  } as const;
  const input = inputs[status as keyof typeof inputs];
  if (input === undefined) throw new Error(`No signed problem fixture for HTTP ${status}.`);
  const base = buildProblem({ status, requestId, retryable: false, ...input } as Parameters<typeof buildProblem>[0]);
  const { violations, ...withoutViolations } = base;
  return violations === undefined
    ? withoutViolations
    : { ...withoutViolations, meta: { ...(withoutViolations.meta ?? {}), kind: 'VALIDATION', violations } };
}
