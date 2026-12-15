import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createV2RuntimeValidator as createSignedValidator } from '../../packages/contracts/openapi/v2/review/2.2.4-review/runtime-validator.js';
import { createV2RuntimeValidator, type RuntimeValidator } from '../../packages/contracts/openapi/v2/review/2.2.5-review/runtime-validator.js';
import { GeneratedV2Client } from '../../packages/contracts/openapi/v2/review/2.2.5-review/client.js';
import { validateV2Response, v2OperationForRequest } from '../../apps/api/src/modules/v2/v2-contract.js';
import { createApp } from '../../apps/api/src/main.js';
import { parse } from 'yaml';

const dir = resolve(fileURLToPath(new URL('../../packages/contracts/openapi/v2/review/2.2.5-review/', import.meta.url)));
const signedDir = resolve(fileURLToPath(new URL('../../packages/contracts/openapi/v2/review/2.2.4-review/', import.meta.url)));
const requestId = '77777777-7777-4777-8777-777777777777';
const fileId = '33333333-3333-4333-8333-333333333333';

async function json(path: string): Promise<Record<string, unknown>> { return JSON.parse(await readFile(resolve(dir, path), 'utf8')) as Record<string, unknown>; }
async function yaml(path: string): Promise<Record<string, unknown>> { return parse(await readFile(resolve(dir, path), 'utf8')) as Record<string, unknown>; }

function fileNotReady() {
  return { type: 'urn:autoflow:problem:file-not-ready', title: 'File is not ready', status: 409, code: 'FILE_NOT_READY', requestId, retryable: true,
    meta: { kind: 'FILE_NOT_READY', fileId, state: 'SCANNING', statusHref: `/api/v2/files/${fileId}` } };
}

function idempotencyReused() {
  return { type: 'urn:autoflow:problem:idempotency-key-reused', title: 'Idempotency key reused', status: 409, code: 'IDEMPOTENCY_KEY_REUSED', requestId, retryable: false,
    meta: { kind: 'IDEMPOTENCY', operationId: 'createOrderDocumentV2', commandStatusHref: '/api/v2/commands/status' } };
}

function genericSkuConflict() {
  return { ...fileNotReady(), code: 'STATE_CONFLICT', type: 'urn:autoflow:problem:state-conflict', title: 'SKU is unclassified', retryable: false,
    meta: { kind: 'STATE_CONFLICT', resourceType: 'SKU', resourceId: '16161616-1616-4161-8161-161616161616', currentState: 'UNCLASSIFIED' } };
}

function localTaskDependencyConflict() {
  return { ...fileNotReady(), code: 'DEPENDENCY_CONFLICT', type: 'urn:autoflow:problem:dependency-conflict', title: 'Task dependency conflict', retryable: false,
    meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: '17171717-1717-4171-8171-171717171717', reasonCode: 'DEPENDENT_CONSUMED', currentState: 'COMPLETED' } };
}

function failedStatus(problem: Record<string, unknown>, operationId = 'createOrderDocumentV2') {
  return { commandId: requestId, operationId, state: 'FAILED', startedAt: '2026-12-15T00:00:00Z', expiresAt: '2026-12-15T00:01:00Z',
    retryAfterMs: 0, completedAt: '2026-12-15T00:00:01Z', httpStatus: 409, resource: null, resultHref: null, problem };
}

async function validators(): Promise<{ old: RuntimeValidator; current: RuntimeValidator; doc: Record<string, unknown> }> {
  const source = await yaml('openapi.yaml');
  const signedSource = parse(await readFile(resolve(signedDir, 'openapi.yaml'), 'utf8')) as Record<string, unknown>;
  return { old: createSignedValidator(signedSource), current: createV2RuntimeValidator(source), doc: source };
}

describe('2.2.5 local review command status 409 union', () => {
  it('binds the same OpenAPI source, generated client, validator, and runtime document in the manifest', async () => {
    const manifest = await json('manifest.json') as unknown as { files: Record<string, string>; contentBinding: { bundleSha256: string }; runtimeConsumer: Record<string, unknown> };
    const source = await yaml('openapi.yaml');
    expect((source.info as Record<string, unknown>).version).toBe('2.2.5-review');
    const names = Object.keys(manifest.files).sort();
    const hashes = Object.fromEntries(await Promise.all(names.map(async (name) => [name, createHash('sha256').update(await readFile(resolve(dir, name))).digest('hex')])));
    expect(hashes).toEqual(manifest.files);
    const bundle = names.map((name) => `${name}\0${hashes[name]}\n`).join('');
    expect(createHash('sha256').update(bundle).digest('hex')).toBe(manifest.contentBinding.bundleSha256);
    expect(await json('runtime-document.json')).toEqual(await json('document.json'));
    expect(manifest.runtimeConsumer).toEqual({ operationId: 'getCommandStatusV2', responseSchema: 'CommandStatus', localProfileOnly: true });
  });

  it('reproduces the signed oneOf overlap and accepts both codes through a single anyOf branch', async () => {
    const { old, current, doc } = await validators();
    const schemas = (doc.components as { schemas: Record<string, { oneOf?: Array<Record<string, unknown>> }> }).schemas;
    const problemTerminal = schemas.ProblemTerminal!;
    const branches = problemTerminal.oneOf ?? [];
    expect(branches.filter((branch) => String(branch.$ref).endsWith('/Problem409') || String(branch.$ref).endsWith('/Problem409Joyho40V2'))).toHaveLength(0);
    expect(branches.find((branch) => branch.anyOf)).toEqual({ anyOf: [
      { $ref: '#/components/schemas/Problem409' }, { $ref: '#/components/schemas/Problem409Joyho40V2' },
    ] });
    for (const problem of [fileNotReady(), idempotencyReused()]) {
      expect(old.validate('ProblemTerminal', problem)).toBe(false);
      expect(current.validate('ProblemTerminal', problem)).toBe(true);
      expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus(problem))).toBe(true);
    }
  });

  it('keeps each existing 409 schema valid on its own and rejects malformed union members', async () => {
    const { current } = await validators();
    const generic = genericSkuConflict();
    const local = localTaskDependencyConflict();
    expect(current.validate('Problem409', generic)).toBe(true);
    expect(current.validate('Problem409Joyho40V2', generic)).toBe(false);
    expect(current.validate('Problem409Joyho40V2', local)).toBe(true);
    expect(current.validate('Problem409', local)).toBe(false);
    expect(current.validate('ProblemTerminal', generic)).toBe(true);
    expect(current.validate('ProblemTerminal', local)).toBe(true);
    expect(current.validate('CommandStatusFailedV2', failedStatus(generic))).toBe(false);
    for (const malformed of [
      { ...fileNotReady(), meta: undefined },
      { ...fileNotReady(), meta: { kind: 'FILE_NOT_READY', fileId, state: 'SCANNING' } },
      { ...fileNotReady(), status: 400 },
    ]) expect(current.validate('ProblemTerminal', malformed)).toBe(false);

    const mismatched = { ...failedStatus(fileNotReady()), httpStatus: 400 };
    expect(current.validate('CommandStatusFailedJoyho40V2', mismatched)).toBe(false);
    expect(current.validate('CommandStatusFailedV2', failedStatus(fileNotReady()))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus({ ...idempotencyReused(), meta: undefined }))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus({ ...idempotencyReused(), meta: { kind: 'IDEMPOTENCY', operationId: 'createOrderDocumentV2' } }))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus({ ...fileNotReady(), status: 400 }))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus({ ...idempotencyReused(), status: 400 }))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus(fileNotReady(), 'createPaymentV2'))).toBe(false);
    expect(current.validate('CommandStatusFailedJoyho40V2', failedStatus(idempotencyReused(), 'createPaymentV2'))).toBe(false);
  });

  it('validates the same responses through the generated getCommandStatusV2 client', async () => {
    const doc = await json('document.json');
    const validator = createV2RuntimeValidator(doc);
    for (const problem of [fileNotReady(), idempotencyReused()]) {
      let requests = 0;
      const client = new GeneratedV2Client({ validator, fetch: async () => {
        requests += 1;
        return new Response(JSON.stringify(failedStatus(problem)), { status: 200, headers: {
          'content-type': 'application/json', 'x-request-id': requestId, 'content-location': '/api/v2/commands/status', 'cache-control': 'no-store',
        } });
      } });
      const response = await client.call('getCommandStatusV2', { headers: {
        'Idempotency-Key': 'review-key', 'X-Command-Operation': 'createOrderDocumentV2', 'X-Request-ID': requestId,
      } });
      expect(response.status).toBe(200);
      const data = response.data as Record<string, unknown>;
      const problemBody = data.problem as Record<string, unknown>;
      const meta = problemBody.meta as Record<string, unknown>;
      expect(data.state).toBe('FAILED');
      expect(meta.statusHref ?? meta.commandStatusHref).toBeTruthy();
      expect(requests).toBe(1);
    }
  });

  it('validates the selected local server response contract for getCommandStatusV2', async () => {
    const { current } = await validators();
    const headers = { get: (name: string) => ({
      'x-request-id': requestId, 'content-location': '/api/v2/commands/status', 'cache-control': 'no-store',
    }[name.toLowerCase()] ?? null) };
    const request = { method: 'GET', url: '/api/v2/commands/status', routeOptions: { url: '/api/v2/commands/status' } };
    const operation = v2OperationForRequest(request as never, 'JOYHO40_LOCAL');
    expect(operation?.operationId).toBe('getCommandStatusV2');
    for (const problem of [fileNotReady(), idempotencyReused()]) {
      expect(() => validateV2Response(operation!, 200, failedStatus(problem), headers, current)).not.toThrow();
    }
    expect(() => validateV2Response(operation!, 200, failedStatus({ ...fileNotReady(), meta: undefined }), headers, current)).toThrow(/Invalid v2 response schema/);
    expect(() => validateV2Response(operation!, 200, failedStatus({ ...fileNotReady(), meta: { kind: 'FILE_NOT_READY', fileId, state: 'SCANNING' } }), headers, current)).toThrow(/Invalid v2 response schema/);
    expect(() => validateV2Response(operation!, 200, { ...failedStatus(fileNotReady()), httpStatus: 400 }, headers, current)).toThrow(/Invalid v2 response schema/);
    expect(() => validateV2Response(operation!, 200, failedStatus({ ...fileNotReady(), status: 400 }), headers, current)).toThrow(/Invalid v2 response schema/);
    expect(() => validateV2Response(operation!, 200, failedStatus(genericSkuConflict()), headers, current)).toThrow(/Invalid v2 response schema/);
    expect(() => validateV2Response(operation!, 200, failedStatus(localTaskDependencyConflict()), headers, current)).not.toThrow();
  });

  it('selects the local review profile through createApp and validates its real response chain', async () => {
    const config = { nodeEnv: 'test', databaseUrl: 'postgres://127.0.0.1:59999/unused', sessionSecret: 's'.repeat(32), v2CursorSecret: 'c'.repeat(32) } as const;
    const local = await createApp({ config, localBusinessContract: 'JOYHO40_LOCAL' });
    const formal = await createApp({ config });
    try {
      await Promise.all([local.init(), formal.init()]);
      const headers = { 'x-request-id': requestId };
      const localResponse = await local.getHttpAdapter().getInstance().inject({ method: 'GET', url: '/api/v2/tasks', headers });
      const formalResponse = await formal.getHttpAdapter().getInstance().inject({ method: 'GET', url: '/api/v2/tasks', headers });
      expect(localResponse.statusCode).toBe(401);
      expect(localResponse.json()).toMatchObject({ code: 'AUTHENTICATION_REQUIRED', status: 401 });
      expect(formalResponse.statusCode).toBe(404);
    } finally {
      await Promise.all([local.close(), formal.close()]);
    }
  });
});
