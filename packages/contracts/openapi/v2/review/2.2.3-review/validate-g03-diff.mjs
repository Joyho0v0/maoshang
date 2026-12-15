import assert from 'node:assert/strict';
import console from 'node:console';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parse } from 'yaml';
import SwaggerParser from '@apidevtools/swagger-parser';
import { statusFixtures } from './g03-status-fixtures.mjs';
import { operations as currentOperations } from './client.mjs';
import { operations as previousOperations } from '../2.2.2-review/client.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../../../../..');
const previous = resolve(here, '../2.2.2-review');
const baseline = '6531fb70544f7119feea7f1c4110f3f9facef2b6';
const guard = "if (operation.operationId === 'getCommandStatusV2') {";
const guarded = "if (operation.operationId === 'getCommandStatusV2' && status === 200) {";
const read = (dir, name) => readFile(resolve(dir, name), 'utf8');
const json = async (dir, name) => JSON.parse(await read(dir, name));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const clone = globalThis.structuredClone;
const [oldDoc, newDoc, oldCatalog, newCatalog, oldManifest, newManifest, oldHeaders, newHeaders, oldInventory, newInventory, oldFixtures, newFixtures, oldDiff, newDiff, protectedFiles] = await Promise.all([
  read(previous, 'openapi.yaml').then(parse), read(here, 'openapi.yaml').then(parse), json(previous, 'joyho-40-operations.json'), json(here, 'joyho-40-operations.json'),
  json(previous, 'manifest.json'), json(here, 'manifest.json'), json(previous, 'header-matrix.json'), json(here, 'header-matrix.json'),
  json(previous, 'consumer-inventory.json'), json(here, 'consumer-inventory.json'), json(previous, 'fixtures.json'), json(here, 'fixtures.json'),
  json(previous, 'approved-diff.json'), json(here, 'approved-diff.json'), json(here, 'protected-identities.json'),
]);
assert.equal(oldManifest.contentBinding.bundleSha256, '44ca7105d622170845c4be3a092e5263d203ff87f665d5cea1bab5f80e06d8e7');
assert.equal(hash(await read(previous, 'openapi.yaml')), '2d989ace3c63576bff8be39bc16c47b9f84ed03917eef7127a685ad1082eed2b');
const expectedDoc = clone(oldDoc);
expectedDoc.info.version = '2.2.3-review';
assert.deepEqual(newDoc, expectedDoc, 'Only info.version may change; wire is frozen');
assert.equal(newDoc.info['x-contract-status'], 'LOCAL_REVIEW_DRAFT');
assert.deepEqual(newDoc.components, oldDoc.components, 'No DTO/permission/any recovery union mutation');
assert.deepEqual(newDoc.paths['/tasks'].post.responses, oldDoc.paths['/tasks'].post.responses, 'Existing create404 and every response must remain identical');
const expectedCatalog = clone(oldCatalog);
expectedCatalog.candidateVersion = '2.2.3-review';
assert.deepEqual(newCatalog, expectedCatalog);
assert.equal(Object.keys(currentOperations).length, 93);
assert.equal(newCatalog.operations.length, 54);
assert.deepEqual(currentOperations, previousOperations, 'All 93 operation metadata must stay identical');
const normalizeIdentity = (value) => ({ ...value, candidateVersion: '2.2.2-review', sourceSha256: oldHeaders.sourceSha256 });
const expectedHeaders = clone(oldHeaders);
assert.deepEqual(normalizeIdentity(newHeaders), expectedHeaders, 'Header sets must remain identical');
const expectedInventory = clone(oldInventory);
assert.deepEqual(normalizeIdentity(newInventory), expectedInventory, 'All inventory fields must remain unchanged');
const normalizedFixtures = clone(newFixtures);
assert.deepEqual(normalizedFixtures.g03Status,statusFixtures);
delete normalizedFixtures.g03Status;
normalizedFixtures._review = oldFixtures._review;
assert.deepEqual(normalizedFixtures, oldFixtures, 'All inherited fixtures must remain identical');
const expectedDiff = clone(oldDiff);
expectedDiff.to.version = '2.2.3-review';
expectedDiff.g03ChangeProposal = { status: 'PENDING_INDEPENDENT_ACCEPTANCE', previousCandidateVersion: '2.2.2-review', changes: [{ artifact: 'document.json', representation: 'INTERNAL_REFS', fullExpansion: 'EQUIVALENT' }, { artifacts: ['client.ts', 'client.mjs'], guard: 'getCommandStatusV2_HTTP_200_ONLY' }], wireChanged: false, responsesChanged: false, componentsChanged: false, permissionsChanged: false, commandRecoveryUnionChanged: false, operationMetadataChanged: false, allowedOpenapiInfoChanges: ['version'] };
assert.deepEqual(newDiff, expectedDiff, 'Inherited proposal may change only the Location-specific proposal and version');
for (const name of ['types.ts', 'joyho-40-components.yaml', 'runtime-validator.mjs', 'runtime-validator.ts', 'openapi.2.1.1.yaml', 'fixtures.2.1.1.json', 'g03-fixtures.mjs']) assert.equal(await read(here, name), await read(previous, name), `${name} must remain byte-for-byte inherited`);
for (const name of ['client.ts', 'client.mjs']) {
  const [oldClient, newClient] = await Promise.all([read(previous, name), read(here, name)]);
  assert.equal(oldClient.split(guard).length - 1,1);
  assert.equal(newClient,oldClient.replace(guard,guarded),`${name}: only the complete status200 guard may change`);
}
assert.equal(newManifest.status, 'LOCAL_REVIEW_DRAFT');
for (const key of ['systemApiReview', 'frontendCompatibilityReview', 'leaderAcceptance']) assert.equal(newManifest.draftGovernance[key], 'PENDING');
assert.equal(newManifest.draftGovernance.promotion, 'NOT_AUTHORIZED');
assert.equal(newManifest.draftGovernance.implementationCycle, 'PAUSED');
assert.equal(newManifest.previousCandidate.bundleSha256, oldManifest.contentBinding.bundleSha256);
assert.equal(newManifest.knownBaselineGaps.find(x => x.id === 'G03-S03_ROOT_LINT_G4').status, 'FAIL');
assert.equal(protectedFiles.baselineRevision, baseline);
// Enumerate immutable Git objects independently; never trust only the new manifest/list.
const rows = execFileSync('git', ['ls-tree', '-r', '-z', baseline, '--', 'packages/contracts/openapi'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const gitFiles = Object.fromEntries(rows.map(row => { const [identity, path] = row.split('\t'); return [path, identity.split(' ')[2]]; }));
assert.equal(rows.length, 113);
assert.deepEqual(Object.keys(protectedFiles.files).sort(), Object.keys(gitFiles).sort());
for (const [path, oid] of Object.entries(gitFiles)) {
  const identity = protectedFiles.files[path];
  const bytes = await readFile(resolve(root, path));
  assert.equal(identity.gitBlobOid, oid);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), oid, `Immutable Git bytes changed: ${path}`);
  assert.equal(hash(bytes), identity.sha256);
  assert.equal(bytes.length, identity.byteLength);
}
async function files(dir) { const entries = await readdir(dir, { withFileTypes: true }); return (await Promise.all(entries.map(async e => e.isDirectory() ? files(resolve(dir, e.name)) : [resolve(dir, e.name)]))).flat(); }
const actualProtected = (await files(resolve(root, 'packages/contracts/openapi'))).filter(x => !x.startsWith(here)).map(x => x.slice(root.length + 1)).sort();
assert.deepEqual(actualProtected, Object.keys(gitFiles).sort(), 'Extra/missing old contract files');
const [oldValidation,newValidation]=await Promise.all([json(previous,'document.json'),json(here,'document.json')]);
let refs=0;
function localRefs(value) {
  if(value===null || typeof value!=='object') return;
  for(const [key,child] of Object.entries(value)) {
    if(key==='$ref' || key==='$dynamicRef') { assert.equal(typeof child,'string'); assert.ok(child.startsWith('#/'),'External ref is forbidden'); refs += 1; }
    else localRefs(child);
  }
}
localRefs(newDoc); localRefs(newValidation);
assert.ok(refs>0,'Validation view must preserve internal refs');
assert.deepEqual(Object.keys(newValidation.components.schemas),Object.keys(newDoc.components.schemas),'Every original schema must remain registered');
const expanded=await SwaggerParser.dereference(clone(newValidation),{resolve:{external:false}});
expanded.info.version=oldValidation.info.version;
assert.deepEqual(expanded,oldValidation,'Full semantic expansion must equal the complete previous document');
assert.equal(hash(JSON.stringify(expanded)),hash(await read(previous,'document.json')));
const oldGenerator=await read(previous,'generate.mjs');
const newGenerator=await read(here,'generate.mjs');
const oldGeneration = `const source = parse(await readFile(new URL('./openapi.yaml', import.meta.url), 'utf8'));
const operations = operationDefinitions(source);
const document = await SwaggerParser.dereference(source);
// Keep the dereferenced review artifact below common Git-host limits without
// changing its JSON value. Human review should use openapi.yaml.
await writeFile(resolve(output, 'document.json'), JSON.stringify(document));
await writeFile(resolve(output, 'types.ts'), astToString(await openapiTS(source)));`;
const newGeneration = `const specification = parse(await readFile(new URL('./openapi.yaml', import.meta.url), 'utf8'));
// Keep the original dereference order on an explicit type-view clone, including
// metadata extraction, while validation retains every schema behind local refs.
const source = globalThis.structuredClone(specification);
const operations = operationDefinitions(source);
const document = await SwaggerParser.bundle(globalThis.structuredClone(specification), { resolve: { external: false } });
const typeDocument = await SwaggerParser.dereference(source, { resolve: { external: false } });
await writeFile(resolve(output, 'document.json'), JSON.stringify(document));
await writeFile(resolve(output, 'types.ts'), astToString(await openapiTS(typeDocument)));`;
assert.ok(oldGenerator.includes(oldGeneration));
assert.equal(oldGenerator.split(guard).length-1,2,'TS and JS template guard count');
assert.equal(newGenerator,oldGenerator.replace(oldGeneration,newGeneration).replaceAll(guard,guarded),'Only validation/type view wiring and two template guards may change');
console.log(JSON.stringify({result:'PASS',operations:93,additions:54,openapiChanges:['info.version'],allOperationMetadata:'EXACT_IDENTITY',componentsAndAllUnions:'EXACT_IDENTITY',allResponses:'EXACT_IDENTITY',typesAndRuntimeValidator:'BYTE_IDENTITY',clientExecutionLogic:'ONLY_COMPLETE_HTTP200_GUARD',generatorDiff:'EXACT_ALLOWLIST',validationDocument:'ALL_SCHEMAS_LOCAL_REFS',refs,fullExpansionSha256:hash(JSON.stringify(expanded)),protectedGitFileCount:rows.length,oldBundle:'PRESERVED',independentAcceptance:'PENDING',genericComparator:'NOT_VERIFIED'},null,2));
