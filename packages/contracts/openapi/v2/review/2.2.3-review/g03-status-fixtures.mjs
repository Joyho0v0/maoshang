// G03-T fixture source derived from accepted bea1fc1 specification, not an independent review.
const requestId = '11111111-1111-4111-8111-111111111111';
const id = '22222222-2222-4222-8222-222222222222';
const href = `/api/v2/tasks/${id}`;
const headers = { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' };
const queryHeaders = { 'Idempotency-Key': 'g03s-original-command', 'X-Command-Operation': 'createTaskV2', 'X-Request-ID': requestId };
const statusHeaders = { ...headers, 'Content-Location': '/api/v2/commands/status' };
const problem = (code) => ({ type: `urn:autoflow:problem:${code.toLowerCase().replaceAll('_', '-')}`, title: code === 'RESOURCE_NOT_FOUND' ? 'Resource not found' : 'Command not found', status: 404, code, requestId, retryable: false });
const command = {
  commandId: '55555555-5555-4555-8555-555555555555', operationId: 'createTaskV2', state: 'IN_PROGRESS',
  startedAt: '2026-11-23T02:00:00Z', expiresAt: '2026-11-24T02:00:00Z', retryAfterMs: 1000,
  completedAt: null, httpStatus: null, resource: null, resultHref: null, problem: null,
};
const succeeded = { ...command, state: 'SUCCEEDED', retryAfterMs: 0, completedAt: '2026-11-23T02:00:01Z', httpStatus: 201,
  resource: { resourceType: 'TASK', resourceId: id, href }, resultHref: href };
const failed = { ...command, state: 'FAILED', retryAfterMs: 0, completedAt: '2026-11-23T02:00:01Z', httpStatus: 404, problem: problem('RESOURCE_NOT_FOUND') };
const response = (body, responseHeaders = statusHeaders, status = 200) => ({ status, headers: responseHeaders, body });
const positives = [
  ['create-IN_PROGRESS', response(command, { ...statusHeaders, 'Retry-After': '1' })],
  ['create-RECOVERY_REQUIRED', response({ ...command, state: 'RECOVERY_REQUIRED', retryAfterMs: 0 }, { ...statusHeaders, 'Retry-After': '1' })],
  ['chief-SUCCEEDED-201', response(succeeded)],
  ['FE-FAILED-404', response(failed)],
  ['RESOURCE_NOT_FOUND', response(problem('RESOURCE_NOT_FOUND'), headers, 404)],
  ['COMMAND_NOT_FOUND', response(problem('COMMAND_NOT_FOUND'), headers, 404)],
  ['FAILED-original-problem-request-id', response(failed, { ...statusHeaders, 'X-Request-ID': '66666666-6666-4666-8666-666666666666' }),
    { ...queryHeaders, 'X-Request-ID': '66666666-6666-4666-8666-666666666666' }],
  // One existing-operation control: the same shared CommandStatus validator is affected by representation.
  ['existing-createProduct-SUCCEEDED', response({ ...succeeded, operationId: 'createProductV2',
    resource: { resourceType: 'PRODUCT', resourceId: id, href: `/api/v2/products/${id}` }, resultHref: `/api/v2/products/${id}` }),
    { ...queryHeaders, 'X-Command-Operation': 'createProductV2' }],
];
const hidden = response(problem('RESOURCE_NOT_FOUND'), headers, 404);
const negatives = [
        ['wrong-operation', response({ ...succeeded, operationId: 'startTaskV2' })],
        ['unknown-state', response({ ...succeeded, state: 'UNKNOWN' })],
        ['success-wrong-httpStatus', response({ ...succeeded, httpStatus: 404 })],
        ['success-null-locator', response({ ...succeeded, resource: null, resultHref: null })],
        ['success-wrong-resource-type', response({ ...succeeded, resource: { ...succeeded.resource, resourceType: 'ORDER' } })],
        ['success-wrong-resource-href', response({ ...succeeded, resource: { ...succeeded.resource, href: `/api/v2/orders/${id}` } })],
        ['success-wrong-result-href', response({ ...succeeded, resultHref: `/api/v2/orders/${id}` })],
        ['success-unexpected-problem', response({ ...succeeded, problem: problem('RESOURCE_NOT_FOUND') })],
        ['failed-success-resource', response({ ...failed, resource: succeeded.resource })],
        ['failed-problem-httpStatus', response({ ...failed, problem: { ...failed.problem, status: 403 } })],
        ['failed-problem-code', response({ ...failed, problem: { ...failed.problem, code: 'VALIDATION_FAILED' } })],
        ['failed-invalid-original-request-id', response({ ...failed, problem: { ...failed.problem, requestId: 'invalid' } })],
        ['terminal-retry-after', response(succeeded, { ...statusHeaders, 'Retry-After': '1' })],
        ['nonterminal-missing-retry-after', response(command)],
        ['nonterminal-completed-at', response({ ...command, completedAt: succeeded.completedAt }, { ...statusHeaders, 'Retry-After': '1' })],
        ['missing-content-location', response(succeeded, headers)],
        ['wrong-content-location', response(succeeded, { ...statusHeaders, 'Content-Location': '/api/v2/tasks' })],
        ['200-success-location', response(succeeded, { ...statusHeaders, Location: href })],
        ['undeclared403', { ...hidden, status: 403, body: { ...hidden.body, status: 403, code: 'PERMISSION_DENIED' } }],
        ['404-invalid-code', { ...hidden, body: { ...hidden.body, code: 'VALIDATION_FAILED' } }],
        ['404-invalid-meta', { ...hidden, body: { ...hidden.body, meta: { kind: 'HIDDEN_TARGET' } } }],
        ['404-retryable', { ...hidden, body: { ...hidden.body, retryable: true } }],
        ['404-body-status', { ...hidden, body: { ...hidden.body, status: 403 } }],
        ['404-request-id-mismatch', { ...hidden, body: { ...hidden.body, requestId: '66666666-6666-4666-8666-666666666666' } }],
        ['404-missing-request-id', { ...hidden, headers: { 'Cache-Control': 'no-store' } }],
        ['404-cache-public', { ...hidden, headers: { ...headers, 'Cache-Control': 'public' } }],
        ...['Location', 'ETag', 'Content-Location', 'Retry-After', 'Idempotent-Replay'].map((key) => [
          `404-forbidden-${key}`, { ...hidden, headers: { ...headers, [key]: key === 'ETag' ? '"v1"' : key === 'Retry-After' ? '1' : key === 'Idempotent-Replay' ? 'true' : href } },
        ]),
      ];

const expected = {
  'wrong-operation': 'CommandStatus operationId must match X-Command-Operation',
  'terminal-retry-after': 'terminal command status forbids Retry-After',
  'nonterminal-missing-retry-after': 'IN_PROGRESS command status requires Retry-After',
  'missing-content-location': 'Missing required response header Content-Location',
  'wrong-content-location': 'Invalid response header Content-Location',
  '200-success-location': 'Forbidden response header Location',
  'undeclared403': 'Undeclared HTTP status 403',
  '404-body-status': 'Problem status must match HTTP status',
  '404-request-id-mismatch': 'Problem requestId must match X-Request-ID',
  '404-missing-request-id': 'Missing required response header X-Request-ID',
  '404-cache-public': 'Invalid response header Cache-Control',
};
for (const key of ['Location','ETag','Content-Location','Retry-After','Idempotent-Replay']) expected[`404-forbidden-${key}`] = `Forbidden response header ${key}`;
const errorCodes = [[400,'VALIDATION_FAILED',false],[401,'AUTHENTICATION_REQUIRED',false],[429,'RATE_LIMITED',true],[500,'INTERNAL_ERROR',false],[502,'DEPENDENCY_FAILURE',true],[503,'DEPENDENCY_UNAVAILABLE',true]];
const errorPositives = errorCodes.map(([status,code,retryable]) => ({ name: `status-${status}`, requestHeaders: queryHeaders,
  fixture: response({ type: `urn:autoflow:problem:${code.toLowerCase().replaceAll('_','-')}`, title: code, status, code, requestId, retryable,
    ...(status === 400 ? { meta: { kind: 'VALIDATION', violations: [{ field: 'Idempotency-Key', code: 'INVALID_VALUE', message: 'Fixture validation failure' }] } } : {}) },
    { ...headers, ...(status === 429 ? { 'Retry-After': '1' } : {}) }, status) }));
const errorNegatives = [];
for (const {name,fixture} of errorPositives) {
  const {status,body,headers: responseHeaders} = fixture;
  errorNegatives.push(
    { name: `${name}-wrong-code`, fixture: { ...fixture, body: { ...body, code: 'INVALID_CODE' } }, expectedMessage: `Invalid response schema Problem${status}` },
    { name: `${name}-wrong-retryable`, fixture: { ...fixture, body: { ...body, retryable: status === 500 ? 'false' : !body.retryable } }, expectedMessage: `Invalid response schema Problem${status}` },
    { name: `${name}-request-id-mismatch`, fixture: { ...fixture, body: { ...body, requestId: '66666666-6666-4666-8666-666666666666' } }, expectedMessage: 'Problem requestId must match X-Request-ID' },
    { name: `${name}-missing-request-id`, fixture: { ...fixture, headers: Object.fromEntries(Object.entries(responseHeaders).filter(([key]) => key !== 'X-Request-ID')) }, expectedMessage: 'Missing required response header X-Request-ID' },
    { name: `${name}-public-cache`, fixture: { ...fixture, headers: { ...responseHeaders, 'Cache-Control': 'public' } }, expectedMessage: 'Invalid response header Cache-Control' },
    { name: `${name}-success-locator`, fixture: { ...fixture, headers: { ...responseHeaders, 'Content-Location': '/api/v2/commands/status' } }, expectedMessage: 'Forbidden response header Content-Location' },
    { name: `${name}-retry-header`, fixture: { ...fixture, headers: status === 429 ? headers : { ...responseHeaders, 'Retry-After': '1' } }, expectedMessage: status === 429 ? 'Missing required response header Retry-After' : 'Forbidden response header Retry-After' },
  );
}
errorNegatives.push(
  { name: 'status-429-invalid-retry-after', fixture: { ...errorPositives[2].fixture, headers: { ...errorPositives[2].fixture.headers, 'Retry-After': '0' } }, expectedMessage: 'Invalid response header Retry-After' },
  { name: 'status-400-missing-meta', fixture: { ...errorPositives[0].fixture, body: Object.fromEntries(Object.entries(errorPositives[0].fixture.body).filter(([key]) => key !== 'meta')) }, expectedMessage: 'Invalid response schema Problem400' },
);
errorPositives.push(
  { name: 'status-401-session-expired', requestHeaders: queryHeaders, fixture: response({ ...errorPositives[1].fixture.body, code: 'SESSION_EXPIRED' }, headers, 401) },
  { name: 'status-500-retryable', requestHeaders: queryHeaders, fixture: response({ ...errorPositives[3].fixture.body, retryable: true }, headers, 500) },
);
export const statusFixtures = {
  marker: 'CONTROLLED_FETCH_NO_HTTP_NO_PG', specificationRevision: 'bea1fc1fd3782c67cb88107f6a54da41255fd012', operationId: 'getCommandStatusV2', requestHeaders: queryHeaders,
  positives: positives.map(([name,fixture,requestHeaders = queryHeaders]) => ({ name,fixture,requestHeaders })),
  negatives: negatives.map(([name,fixture]) => ({ name,fixture,expectedMessage: expected[name] ?? `Invalid response schema ${fixture.status === 200 ? 'CommandStatus' : 'Problem404'}` })),
  errorPositives, errorNegatives,
};
