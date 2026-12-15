import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { g03Fixtures } from './g03-fixtures.mjs';

const old = process.argv.includes('--old');
const directory = new URL(old ? '../2.2.1-review/' : './', import.meta.url);
const { GeneratedV2Client, operations } = await import(new URL('client.mjs', directory));
const { createV2RuntimeValidator } = await import(new URL('runtime-validator.mjs', directory));
const document = JSON.parse(await readFile(new URL('document.json', directory), 'utf8'));
const validator = createV2RuntimeValidator(document);
assert.equal(validator.validate('TaskCreateRequestV2', g03Fixtures.request.body), true);
const created = g03Fixtures.responses.created201;
assert.equal(validator.validate('TaskV2', created.body), true);
assert.equal(created.body.version, 1);
assert.equal(created.headers.ETag, '"v1"');
assert.equal(created.headers.Location, `/api/v2/tasks/${created.body.id}`);
let fetchCount = 0;
async function invoke(fixture) {
  const before = fetchCount;
  const client = new GeneratedV2Client({ validator, fetch: async (url, init) => {
    fetchCount += 1;
    assert.equal(url, '/api/v2/tasks');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), g03Fixtures.request.body);
    for (const [name, value] of Object.entries(g03Fixtures.request.headers)) assert.equal(init.headers.get(name), value);
    return new globalThis.Response(JSON.stringify(fixture.body), { status: fixture.status, headers: { 'Content-Type': fixture.status >= 400 ? 'application/problem+json' : 'application/json', ...fixture.headers } });
  } });
  let outcome;
  try { outcome = { result: await client.call('createTaskV2', g03Fixtures.request) }; }
  catch (error) { outcome = { error }; }
  assert.equal(fetchCount - before, 1, 'valid request must reach fetch exactly once; prefetch errors are not product RED');
  return outcome;
}
const replay = (fixture) => ({ ...fixture, headers: { ...fixture.headers, 'Idempotent-Replay': 'true' } });
const controls = [created, replay(created)];
const observations = [];
for (const fixture of controls) {
  const outcome = await invoke(fixture);
  observations.push({ replay: fixture.headers['Idempotent-Replay'] === 'true', status: outcome.result?.status ?? null, message: outcome.error?.message ?? null });
  if (!old) {
    assert.equal(outcome.result?.status, 201, outcome.error?.message);
    assert.deepEqual(outcome.result.data, fixture.body, 'original Task/v1 must be retained');
    assert.deepEqual(outcome.result.headers, fixture.headers, 'original ETag/Location/requestId/no-store/replay must be retained');
  }
}
console.log(JSON.stringify({ phase: old ? 'TARGET_RED_2_2_1_LOCATION' : 'TARGET_GREEN_2_2_2_LOCATION', requestValidated: true, taskValidated: true, fetchCount, observations }, null, 2));
assert.deepEqual(observations.map(x => x.status), [201, 201], 'both ordinary and replay 201 must succeed; a shared error is not GREEN');
assert.equal(operations.createTaskV2.locationTemplate, '/api/v2/tasks/{id}');
const results = ['create201-retains-original-body-and-headers', 'replay201-retains-original-body-and-headers'];
async function check(name, work) { await work(); results.push(name); }
for (const [name, fixture] of Object.entries(g03Fixtures.responses)) {
  if (fixture.status === 201) continue;
  for (const isReplay of [false, true]) await check(`preserve-${name}${isReplay ? '-replay' : ''}`, async () => {
    const expected = isReplay ? replay(fixture) : fixture;
    const outcome = await invoke(expected);
    if (fixture.status >= 400) {
      assert.equal(outcome.error?.status, fixture.status, outcome.error?.message);
      assert.deepEqual(outcome.error.problem, fixture.body);
      assert.deepEqual(outcome.error.headers, expected.headers);
    } else {
      assert.equal(outcome.result?.status, fixture.status, outcome.error?.message);
      assert.deepEqual(outcome.result.data, fixture.body);
      assert.deepEqual(outcome.result.headers, expected.headers);
    }
  });
}
const withHeader = (name, value) => ({ ...created, headers: { ...created.headers, [name]: value } });
const withoutHeader = (name) => ({ ...created, headers: Object.fromEntries(Object.entries(created.headers).filter(([key]) => key !== name)) });
const locationError = '201 Location must identify this operation collection and body id';
const createNegatives = [
  ['wrong-collection', withHeader('Location', `/api/v2/documents/${created.body.id}`), locationError],
  ['wrong-location-id', withHeader('Location', '/api/v2/tasks/66666666-6666-4666-8666-666666666666'), locationError],
  ['missing-location', withoutHeader('Location'), 'Missing required response header Location'],
  ['external-url', withHeader('Location', `https://example.invalid/api/v2/tasks/${created.body.id}`), 'Invalid response header Location'],
  ['query', withHeader('Location', `${created.headers.Location}?view=full`), 'Invalid response header Location'],
  ['fragment', withHeader('Location', `${created.headers.Location}#details`), 'Invalid response header Location'],
  ['invalid-body-id', { ...created, headers: { ...created.headers, Location: '/api/v2/tasks/not-a-uuid' }, body: { ...created.body, id: 'not-a-uuid' } }, 'Invalid response schema TaskV2'],
  ['body-extra-field', { ...created, body: { ...created.body, clientOnly: true } }, 'Invalid response schema TaskV2'],
  ['version-zero', { ...created, body: { ...created.body, version: 0 } }, 'Invalid response schema TaskV2'],
  ['version-string', { ...created, body: { ...created.body, version: '1' } }, 'Invalid response schema TaskV2'],
  ['weak-etag', withHeader('ETag', 'W/"v1"'), 'Invalid response header ETag'],
  ['zero-etag', withHeader('ETag', '"v0"'), 'Invalid response header ETag'],
  ['missing-etag', withoutHeader('ETag'), 'Missing required response header ETag'],
  ['missing-request-id', withoutHeader('X-Request-ID'), 'Missing required response header X-Request-ID'],
  ['bad-request-id', withHeader('X-Request-ID', 'not-a-uuid'), 'Invalid response header X-Request-ID'],
  ['public-cache', withHeader('Cache-Control', 'public'), 'Invalid response header Cache-Control'],
  ['bad-replay', withHeader('Idempotent-Replay', 'false'), 'Invalid response header Idempotent-Replay'],
  ['command-locator', withHeader('Content-Location', '/api/v2/commands/status'), 'Forbidden response header Content-Location'],
];
const hidden = g03Fixtures.responses.hidden404;
const problemNegatives = [
  ['undeclared418', { ...hidden, status: 418 }, 'Undeclared HTTP status 418'],
  ['wrong-code', { ...hidden, body: { ...hidden.body, code: 'VALIDATION_FAILED' } }, 'Invalid response schema Problem404'],
  ['retryable-true', { ...hidden, body: { ...hidden.body, retryable: true } }, 'Invalid response schema Problem404'],
  ['invented-meta', { ...hidden, body: { ...hidden.body, meta: { kind: 'HIDDEN_TARGET' } } }, 'Invalid response schema Problem404'],
  ['success-etag', { ...hidden, headers: { ...hidden.headers, ETag: '"v1"' } }, 'Forbidden response header ETag'],
  ['success-location', { ...hidden, headers: { ...hidden.headers, Location: created.headers.Location } }, 'Forbidden response header Location'],
  ['command-locator', { ...hidden, headers: { ...hidden.headers, 'Content-Location': '/api/v2/commands/status' } }, 'Forbidden response header Content-Location'],
  ['retry-after', { ...hidden, headers: { ...hidden.headers, 'Retry-After': '1' } }, 'Forbidden response header Retry-After'],
  ['bad-replay-header', { ...hidden, headers: { ...hidden.headers, 'Idempotent-Replay': 'false' } }, 'Invalid response header Idempotent-Replay'],
  ['missing-request-id', { ...hidden, headers: { 'Cache-Control': 'no-store' } }, 'Missing required response header X-Request-ID'],
  ['request-id-mismatch', { ...hidden, body: { ...hidden.body, requestId: '66666666-6666-4666-8666-666666666666' } }, 'Problem requestId must match X-Request-ID'],
  ['cache-public', { ...hidden, headers: { ...hidden.headers, 'Cache-Control': 'public' } }, 'Invalid response header Cache-Control'],
];
for (const [kind, cases] of [['create201', createNegatives], ['problem404', problemNegatives]]) for (const [name, fixture, message] of cases) await check(`reject-${kind}-${name}`, async () => {
  const outcome = await invoke(fixture);
  assert.equal(outcome.error?.message, message, `${kind}:${name}`);
  assert.equal(outcome.error?.status, undefined, 'protocol/schema rejection cannot masquerade as typed API Problem');
});
console.log(JSON.stringify({ result: 'PASS_LOCATION_ONLY_STATUS_RECOVERY_STILL_BLOCKED', checks: results.length, checksPassed: results, fetchCount, create201PositiveControl: 'PASS', statusRecovery: 'BLOCKED_UNCHANGED_G03_S02', evidence: 'GENERATED_CLIENT_VALIDATOR_CONTROLLED_FETCH_NO_HTTP_NO_DATABASE' }, null, 2));
