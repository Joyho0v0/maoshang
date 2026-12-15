// Bounded direct-schema access patterns found in existing contract tests; no browser/server claim.
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
const cases = [
  ['PositiveDecimalQuantityV2','1',false],
  ['PositiveDecimalQuantityV2','1.000000',true],
  ['PositiveDecimalQuantityV2','0.000000',false],
  ['NonZeroSignedDecimalQuantityV2','-0.000000',false],
  ['NonZeroSignedDecimalQuantityV2','1.000000',true],
  ['DecimalAmountV2','0.0000',false],
  ['PaymentApproveRequestV2',{action:'APPROVE',note:'   '},false],
  ['PaymentApproveRequestV2',{action:'APPROVE',note:'approved'},true],
  ['PaymentRejectRequestV2',{action:'REJECT',reason:'customer rejected'},true],
  ['PaymentRejectRequestV2',{action:'REJECT',reason:'   '},false],
  ['PaymentReverseRequestV2',{action:'REVERSE',reason:'\\S'},true],
  ['Uuid','11111111-1111-4111-8111-111111111111',true],
  ['Uuid','invalid',false],
];
const results=[];
for(const version of ['2.2.2-review','2.2.3-review']) {
  const directory=new URL(`../${version}/`,import.meta.url);
  const document=JSON.parse(await readFile(new URL('document.json',directory),'utf8'));
  const {createV2RuntimeValidator}=await import(new URL('runtime-validator.mjs',directory));
  const validator=createV2RuntimeValidator(document);
  for(const [name,value,expected] of cases) {
    assert.ok(document.components.schemas[name],`${version}:${name} registration`);
    const actual=validator.validateSchema(document.components.schemas[name],value);
    assert.equal(actual,expected,`${version}: direct document.components.schemas.${name}`);
    results.push({version,schema:name,value,expected,actual});
  }
}
console.log(JSON.stringify({result:'PASS',checks:results.length,checksPerRepresentation:cases.length,scope:'BOUNDED_REGISTERED_VALIDATE_SCHEMA_PATTERNS',results,browserAndOtherOperations:'NOT_VERIFIED',httpAndDatabase:'NOT_EXECUTED'},null,2));
