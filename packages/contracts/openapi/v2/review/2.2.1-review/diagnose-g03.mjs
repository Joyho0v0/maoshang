import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { g03Fixtures } from './g03-fixtures.mjs';

const old = process.argv.includes('--old');
const directory = new URL(old ? '../2.2.0-review/' : './', import.meta.url);
const { GeneratedV2Client, operations } = await import(new URL('client.mjs', directory));
const { createV2RuntimeValidator } = await import(new URL('runtime-validator.mjs', directory));
const document = JSON.parse(await readFile(new URL('document.json', directory), 'utf8'));
const validator = createV2RuntimeValidator(document);
assert.equal(validator.validate('TaskCreateRequestV2', g03Fixtures.request.body), true);
assert.equal(validator.validate('Problem404', g03Fixtures.responses.hidden404.body), true);
let fetchCount = 0;
async function invoke(fixture, Client = GeneratedV2Client, activeValidator = validator) {
  const client = new Client({ validator: activeValidator, fetch: async (url, init) => {
    fetchCount += 1;
    assert.equal(url, '/api/v2/tasks');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), g03Fixtures.request.body);
    assert.equal(init.headers.get('x-csrf-token'), g03Fixtures.request.headers['X-CSRF-Token']);
    return new globalThis.Response(JSON.stringify(fixture.body), { status: fixture.status, headers: { 'Content-Type': fixture.status >= 400 ? 'application/problem+json' : 'application/json', ...fixture.headers } });
  } });
  try { return { result: await client.call('createTaskV2', g03Fixtures.request) }; }
  catch (error) { return { error }; }
}
const observed = await invoke(g03Fixtures.responses.hidden404);
console.log(JSON.stringify({ phase: old ? 'TARGET_RED_OLD_CLIENT' : 'TARGET_GREEN_DRAFT_CLIENT', requestValidated: true, problemValidated: true, fetchCount, message: observed.error?.message, status: observed.error?.status }));
assert.equal(fetchCount, 1, 'a valid request must reach fetch; request/CSRF/assembly errors are not the target RED');
assert.equal(observed.error?.status, 404, observed.error?.message);
assert.deepEqual(observed.error.problem, g03Fixtures.responses.hidden404.body);
assert.equal(operations.createTaskV2.responses['404'].schema, 'Problem404');
const { GeneratedV2Client: OldClient } = await import('../2.2.0-review/client.mjs');
const { createV2RuntimeValidator: oldValidatorFactory } = await import('../2.2.0-review/runtime-validator.mjs');
const oldValidator = oldValidatorFactory(JSON.parse(await readFile(new URL('../2.2.0-review/document.json',import.meta.url),'utf8')));
const results = ['declared404-retains-typed-Problem-and-headers'];
const knownBaselineGaps = [];
async function compareExisting201(fixture) {
  assert.equal(validator.validate('TaskV2',fixture.body),true);
  const [before,after]=await Promise.all([invoke(fixture,OldClient,oldValidator),invoke(fixture)]);
  assert.equal(before.error?.message,'201 Location must identify this operation collection and body id');
  assert.equal(after.error?.message,before.error.message);
  knownBaselineGaps.push({status:201,replay:fixture.headers['Idempotent-Replay']==='true',oldMessage:before.error.message,newMessage:after.error.message,positive201:'NOT_PASSED',resolution:'OUT_OF_SCOPE_NOT_FIXED'});
}
async function check(name, work) { await work(); results.push(name); }
const replay = (fixture) => ({ ...fixture, headers: { ...fixture.headers, 'Idempotent-Replay': 'true' } });
for (const [name,fixture] of Object.entries(g03Fixtures.responses)) {
  if (name === 'hidden404') continue;
  await check(`preserve-${name}`,async()=>{
    if(fixture.status===201) { await compareExisting201(fixture); return; }
    const outcome=await invoke(fixture);
    if(fixture.status>=400) { assert.equal(outcome.error?.status,fixture.status,outcome.error?.message); assert.deepEqual(outcome.error.problem,fixture.body); }
    else { assert.equal(outcome.result?.status,fixture.status,outcome.error?.message); assert.deepEqual(outcome.result.data,fixture.body); }
  });
}
for(const [name,fixture] of [['hidden404',g03Fixtures.responses.hidden404],['denied403',g03Fixtures.responses.denied403],['created201',g03Fixtures.responses.created201],['pending202',g03Fixtures.responses.pending202]]) {
  await check(`preserve-${name}-replay-header`,async()=>{
    if(fixture.status===201) { await compareExisting201(replay(fixture)); return; }
    const outcome=await invoke(replay(fixture));
    assert.equal((outcome.error?.headers??outcome.result?.headers)?.['Idempotent-Replay'],'true',outcome.error?.message);
  });
}
const hidden = g03Fixtures.responses.hidden404;
const negatives = [
  ['undeclared418',{...hidden,status:418},'Undeclared HTTP status 418'],
  ['wrong-code',{...hidden,body:{...hidden.body,code:'VALIDATION_FAILED'}},'Invalid response schema Problem404'],
  ['retryable-true',{...hidden,body:{...hidden.body,retryable:true}},'Invalid response schema Problem404'],
  ['invented-meta',{...hidden,body:{...hidden.body,meta:{kind:'HIDDEN_TARGET'}}},'Invalid response schema Problem404'],
  ['success-etag',{...hidden,headers:{...hidden.headers,ETag:'"v1"'}},'Forbidden response header ETag'],
  ['success-location',{...hidden,headers:{...hidden.headers,Location:'/api/v2/tasks/22222222-2222-4222-8222-222222222222'}},'Forbidden response header Location'],
  ['command-locator',{...hidden,headers:{...hidden.headers,'Content-Location':'/api/v2/commands/status'}},'Forbidden response header Content-Location'],
  ['retry-after',{...hidden,headers:{...hidden.headers,'Retry-After':'1'}},'Forbidden response header Retry-After'],
  ['bad-replay-header',{...hidden,headers:{...hidden.headers,'Idempotent-Replay':'false'}},'Invalid response header Idempotent-Replay'],
  ['missing-request-id',{...hidden,headers:{'Cache-Control':'no-store'}},'Missing required response header X-Request-ID'],
  ['request-id-mismatch',{...hidden,body:{...hidden.body,requestId:'66666666-6666-4666-8666-666666666666'}},'Problem requestId must match X-Request-ID'],
  ['cache-public',{...hidden,headers:{...hidden.headers,'Cache-Control':'public'}},'Invalid response header Cache-Control'],
];
for(const [name,fixture,message] of negatives) await check(`reject-${name}`,async()=>{ const outcome=await invoke(fixture); assert.equal(outcome.error?.message,message); assert.equal(outcome.error?.status,undefined,'Protocol/schema rejection must not masquerade as a typed API Problem'); });
console.log(JSON.stringify({checks:results.length,result:'PASS_FOR_G03_DELTA_WITH_KNOWN_201_BASELINE_GAP',knownBaselineGaps,checksPassed:results,fetchCount,evidence:'GENERATED_CLIENT_VALIDATOR_DIAGNOSTIC_NO_HTTP_SERVER_NO_DATABASE'},null,2));
