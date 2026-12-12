import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { statusFixtures } from './g03-status-fixtures.mjs';

assert.equal(process.version, 'v22.22.3');
assert.deepEqual(process.execArgv, []);
assert.ok(!process.env.NODE_OPTIONS, 'Remove NODE_OPTIONS for default stack');
assert.ok(!process.env.DATABASE_URL, 'Remove DATABASE_URL; no DB use authorized');
const old = process.argv.includes('--old');
const here = new URL('./', import.meta.url);
const directory = old ? new URL('../2.2.2-review/', here) : here;
const { GeneratedV2Client } = await import(new URL('client.mjs', directory));
const { createV2RuntimeValidator } = await import(new URL('runtime-validator.mjs', directory));
const document = JSON.parse(await readFile(new URL('document.json', directory), 'utf8'));
if (!old) assert.deepEqual(JSON.parse(await readFile(new URL('fixtures.json',here),'utf8')).g03Status, statusFixtures, 'Exported fixtures must match source');
const validator = createV2RuntimeValidator(document);
for (const item of statusFixtures.positives.filter(x => x.fixture.status === 404)) assert.equal(validator.validate('Problem404',item.fixture.body),true);
const results = [];
let fetchCount = 0;
async function invoke(fixture, requestHeaders = statusFixtures.requestHeaders) {
  const stages = [];
  const tracingValidator = {
    validateSchema(schema,value) { stages.push('header-or-request-schema'); return validator.validateSchema(schema,value); },
    validate(name,value) {
      stages.push(`body-validator.enter:${name}`);
      try { const valid=validator.validate(name,value); stages.push(`body-validator.return:${valid}`); return valid; }
      catch(error) { stages.push(`body-validator.throw:${error.name}`); throw error; }
    },
  };
  const before = fetchCount;
  const client = new GeneratedV2Client({ validator: tracingValidator, fetch: async (url,init) => {
    fetchCount += 1; stages.push('fetch');
    assert.equal(url,'/api/v2/commands/status'); assert.equal(init.method,'GET'); assert.equal(init.body,undefined);
    assert.equal(init.headers.has('X-CSRF-Token'),false);
    for(const [key,value] of Object.entries(requestHeaders)) assert.equal(init.headers.get(key),value);
    return new globalThis.Response(JSON.stringify(fixture.body),{status:fixture.status,headers:{'Content-Type':fixture.status >= 400 ? 'application/problem+json':'application/json',...fixture.headers}});
  } });
  let value,error;
  try { value = await client.call('getCommandStatusV2',{headers:requestHeaders}); } catch(caught) { error = caught; }
  assert.equal(fetchCount-before,1,'Every valid status request must reach fetch exactly once; preparation failures are not target RED');
  return {value,error,stages};
}
async function positive(item, category) {
  const {fixture,requestHeaders}=item;
  const observed=await invoke(fixture,requestHeaders);
  const outcome=observed.value ?? observed.error;
  const passed=outcome?.status===fixture.status;
  if(passed) {
    assert.deepEqual(observed.value?.data ?? observed.error.problem,fixture.body,`${item.name}: entire original body`);
    assert.deepEqual(outcome.headers,fixture.headers,`${item.name}: entire headers`);
  }
  results.push({name:item.name,category,passed,expected:fixture.status,actual:outcome?.status ?? null,stages:observed.stages,
    ...(passed ? {} : {errorType:observed.error?.name,message:observed.error?.message,stack:observed.error?.stack})});
}
for (const item of statusFixtures.positives) await positive(item,'CORE_POSITIVE');
if (!results.every(x=>x.passed)) {
  console.log(JSON.stringify({phase:old?'TARGET_RED_UNMODIFIED_2_2_2':'FAILED_NEW_CANDIDATE',node:process.version,execArgv:process.execArgv,fetchCount,positive:{passed:results.filter(x=>x.passed).length,total:results.length},negative:'NOT_RUN_POSITIVE_GATE_FAILED',results,evidence:'ACTUAL_GENERATED_CLIENT_VALIDATOR_NO_PRIVATE_PATCH_NO_HTTP_NO_PG'},null,2));
  process.exitCode=1;
} else {
  assert.equal(old,false,'Old candidate unexpectedly passes; investigate target RED');
  async function negative(item,category) {
    const observed=await invoke(item.fixture);
    assert.equal(observed.value,undefined,item.name);
    assert.ok(observed.error instanceof Error,item.name);
    assert.equal(observed.error instanceof RangeError,false,`${item.name}: RangeError is not a valid rejection`);
    assert.equal(observed.error.name,'Error',`${item.name}: must be a normal protocol/schema rejection`);
    assert.equal(observed.error.status,undefined,`${item.name}: typed API Problem is not protocol rejection`);
    assert.equal(observed.error.message,item.expectedMessage,item.name);
    results.push({name:item.name,category,passed:true,message:observed.error.message,stages:observed.stages});
  }
  assert.equal(statusFixtures.positives.length,8);
  assert.equal(statusFixtures.negatives.length,31);
  for(const item of statusFixtures.negatives) await negative(item,'CORE_NEGATIVE');
  for(const item of statusFixtures.errorPositives) await positive(item,'ERROR_POSITIVE');
  assert.ok(results.every(x=>x.passed),'All declared error positives must pass before their negatives');
  for(const item of statusFixtures.errorNegatives) await negative(item,'ERROR_NEGATIVE');
  const counts=Object.fromEntries(['CORE_POSITIVE','CORE_NEGATIVE','ERROR_POSITIVE','ERROR_NEGATIVE'].map(category=>[category,results.filter(x=>x.category===category).length]));
  console.log(JSON.stringify({phase:'ACTUAL_2_2_3_STATUS_GREEN',result:'PASS',node:process.version,execArgv:process.execArgv,checks:results.length,fetchCount,counts,results,evidence:'ACTUAL_GENERATED_CLIENT_VALIDATOR_CONTROLLED_FETCH_NO_HTTP_NO_PG'},null,2));
}
