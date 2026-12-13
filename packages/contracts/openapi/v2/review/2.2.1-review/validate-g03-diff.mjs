import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parse } from 'yaml';
import { operations as currentOperations } from './client.mjs';
import { operations as previousOperations } from '../2.2.0-review/client.mjs';
const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../../../../..');
const previous = resolve(here, '../2.2.0-review');
const read = (dir,name) => readFile(resolve(dir,name),'utf8');
const json = async(dir,name) => JSON.parse(await read(dir,name));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const [oldDoc,newDoc,oldCatalog,newCatalog,oldManifest,newManifest,oldHeaders,newHeaders,oldInventory,newInventory,oldFixtures,newFixtures,protectedFiles] = await Promise.all([
  read(previous,'openapi.yaml').then(parse),read(here,'openapi.yaml').then(parse),json(previous,'joyho-40-operations.json'),json(here,'joyho-40-operations.json'),
  json(previous,'manifest.json'),json(here,'manifest.json'),json(previous,'header-matrix.json'),json(here,'header-matrix.json'),
  json(previous,'consumer-inventory.json'),json(here,'consumer-inventory.json'),json(previous,'fixtures.json'),json(here,'fixtures.json'),json(here,'protected-identities.json'),
]);
assert.equal(oldManifest.contentBinding.bundleSha256,'a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67');
assert.equal(hash(await read(previous,'openapi.yaml')),'1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3');
const expectedDoc = globalThis.structuredClone(oldDoc);
assert.equal(Object.hasOwn(expectedDoc.paths['/tasks'].post.responses,'404'),false);
expectedDoc.paths['/tasks'].post.responses['404'] = { $ref: '#/components/responses/Problem404Mutation' };
expectedDoc.info.version = '2.2.1-review';
expectedDoc.info['x-contract-status'] = 'LOCAL_REVIEW_DRAFT';
assert.deepEqual(newDoc,expectedDoc,'Only create404 and two info metadata fields may change');
assert.deepEqual(newDoc.components,oldDoc.components,'No DTO/permission/recovery-union mutation');
const expectedCatalog = globalThis.structuredClone(oldCatalog);
expectedCatalog.candidateVersion = '2.2.1-review';
expectedCatalog.operations.find(x=>x.operationId==='createTaskV2').notFoundResponse='Problem404Mutation';
assert.deepEqual(newCatalog,expectedCatalog,'Only create catalog opt-in and candidateVersion may change');
assert.equal(Object.keys(currentOperations).length,93);
assert.equal(newCatalog.operations.length,54);
const expectedOperations = globalThis.structuredClone(previousOperations);
expectedOperations.createTaskV2.responses['404'] = globalThis.structuredClone(previousOperations.reassignTaskV2.responses['404']);
assert.deepEqual(currentOperations,expectedOperations,'Other operation/request/security/header metadata must be identical');
const normalizeIdentity = (value) => ({...value,candidateVersion:'2.2.0-review',sourceSha256:oldHeaders.sourceSha256});
const expectedHeaders = globalThis.structuredClone(oldHeaders);
expectedHeaders.operations.createTaskV2.error404 = { responseRef:'#/components/responses/Problem404Mutation',schema:'Problem404',required:['X-Request-ID','Cache-Control:no-store'],optional:['Idempotent-Replay:true'],forbidden:['ETag','Location','Content-Location','Retry-After'] };
assert.deepEqual(normalizeIdentity(newHeaders),expectedHeaders);
const expectedInventory = globalThis.structuredClone(oldInventory);
expectedInventory.operationResponseAdditions = { createTaskV2: { '404': { responseRef:'#/components/responses/Problem404Mutation',schema:'Problem404',hiddenTargetCode:'RESOURCE_NOT_FOUND',retryable:false,successLocatorHeaders:'FORBIDDEN' } } };
assert.deepEqual(normalizeIdentity(newInventory),expectedInventory);
const normalizedFixtures=globalThis.structuredClone(newFixtures); delete normalizedFixtures.g03;
normalizedFixtures._review=oldFixtures._review;
assert.deepEqual(normalizedFixtures,oldFixtures,'Existing fixtures cannot change');
const failure = (doc) => doc.components.schemas.CommandStatusFailedJoyho40V2.oneOf.find(x=>x.allOf[1].properties.operationId.const==='createTaskV2');
assert.deepEqual(failure(newDoc),failure(oldDoc));
assert.ok(JSON.stringify(failure(oldDoc)).includes('"const":404'));
assert.ok(JSON.stringify(failure(oldDoc)).includes('#/components/schemas/Problem404'));
for(const name of ['generate.mjs','joyho-40-components.yaml','runtime-validator.mjs','runtime-validator.ts','openapi.2.1.1.yaml','fixtures.2.1.1.json']) assert.equal(await read(here,name),await read(previous,name),`${name} must remain inherited byte-for-byte`);
for(const name of ['client.ts','client.mjs']) {
  const [oldClient,newClient]=await Promise.all([read(previous,name),read(here,name)]);
  assert.equal(newClient.slice(newClient.indexOf('export class GeneratedV2Client')),oldClient.slice(oldClient.indexOf('export class GeneratedV2Client')),'Client runtime must not loosen validation');
}
assert.equal(newManifest.status,'LOCAL_REVIEW_DRAFT');
assert.equal(newManifest.draftGovernance.leaderAcceptance,'PENDING');
assert.equal(newManifest.draftGovernance.promotion,'NOT_AUTHORIZED');
assert.equal(newManifest.draftGovernance.implementationCycle,'PAUSED');
assert.equal(newManifest.previousCandidate.bundleSha256,oldManifest.contentBinding.bundleSha256);
assert.equal(protectedFiles.baselineRevision,'aec1f34e46a037acc6c98c146d85a23cf6184e25');
for(const [path,identity] of Object.entries(protectedFiles.files)) {
  const bytes=await readFile(resolve(root,path));
  assert.equal(hash(bytes),identity.sha256,`Protected identity changed: ${path}`);
  assert.equal(bytes.length,identity.byteLength);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),identity.gitBlobOid);
}
async function files(dir) { const entries=await readdir(dir,{withFileTypes:true}); return (await Promise.all(entries.map(async e=>e.isDirectory()?files(resolve(dir,e.name)):[resolve(dir,e.name)]))).flat(); }
const actualProtected=(await files(resolve(root,'packages/contracts/openapi'))).filter(x=>!x.startsWith(resolve(here))).map(x=>x.slice(root.length+1)).sort();
assert.deepEqual(actualProtected,Object.keys(protectedFiles.files).sort(),'Extra or missing protected files');
console.log(JSON.stringify({result:'PASS',operations:93,additions:54,operationSemanticChanges:['createTaskV2.responses.404'],openapiInfoChanges:['version','x-contract-status'],components:'EXACT_IDENTITY',recoveryUnion:'EXACT_IDENTITY_ALREADY_HAS_CREATE_FAILED_404',clientRuntime:'BYTE_IDENTITY',protectedFileCount:actualProtected.length,oldBundle:'PRESERVED',status:'PENDING_INDEPENDENT_ACCEPTANCE',genericComparator:'NOT_VERIFIED'},null,2));
process.exitCode=0;
