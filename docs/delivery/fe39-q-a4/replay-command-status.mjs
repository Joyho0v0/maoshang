import assert from 'node:assert/strict';
import { GeneratedV2Client } from '../../../packages/contracts/openapi/v2/client.mjs';

const requestId = '77777777-7777-4777-8777-777777777777';
const input = {
  headers: {
    'Idempotency-Key': 'status-auth-check',
    'X-Command-Operation': 'createOrderV2',
    'X-Request-ID': requestId,
  },
};
const validator = {
  validate: () => true,
  validateSchema: () => true,
};
const call = (status, payload, headers = { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' }) =>
  new GeneratedV2Client({
    validator,
    fetch: async () => new globalThis.Response(JSON.stringify(payload), { status, headers }),
  }).call('getCommandStatusV2', input);

for (const code of ['AUTHENTICATION_REQUIRED', 'SESSION_EXPIRED']) {
  const problem = {
    type: 'urn:autoflow:problem:auth',
    title: code === 'SESSION_EXPIRED' ? 'Session expired' : 'Authentication required',
    status: 401,
    code,
    requestId,
    retryable: false,
  };
  await assert.rejects(call(401, problem), (error) => {
    assert.equal(error.status, 401);
    assert.deepEqual(error.problem, problem);
    assert.equal(error.headers['X-Request-ID'], requestId);
    return true;
  });
  await assert.rejects(call(401, { ...problem, status: 403 }), /Problem status must match HTTP status/);
  await assert.rejects(call(401, { ...problem, requestId: '88888888-8888-4888-8888-888888888888' }), /Problem requestId must match X-Request-ID/);
}

const success = {
  state: 'IN_PROGRESS',
  operationId: 'createOrderV2',
  commandId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};
await assert.doesNotReject(call(200, success, {
  'X-Request-ID': requestId,
  'Cache-Control': 'no-store',
  'Content-Location': '/api/v2/commands/status',
  'Retry-After': '1',
}));
await assert.rejects(call(200, { ...success, operationId: 'updateOrderV2' }, {
  'X-Request-ID': requestId,
  'Cache-Control': 'no-store',
  'Content-Location': '/api/v2/commands/status',
  'Retry-After': '1',
}), /operationId must match/);
await assert.rejects(call(200, success, { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' }), /Retry-After|Content-Location/);

globalThis.console.log('FE39-Q A4 CommandStatus replay passed: 2 legal 401 variants, status/requestId negatives, and 200 positive/negative controls.');
