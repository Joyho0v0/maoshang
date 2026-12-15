import assert from 'node:assert/strict';
import console from 'node:console';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parse } from 'yaml';
import { operations as currentOperations } from './client.mjs';
import { operations as previousOperations } from '../2.2.1-review/client.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../../../../..');
const previous = resolve(here, '../2.2.1-review');
const baseline = '57584742f158b02f8189d13db0d5e14a7cda071c';
const template = '/api/v2/tasks/{id}';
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
assert.equal(oldManifest.contentBinding.bundleSha256, '6382a6804da928ead680c266eeb9f1ae8a0fe872c430f65e657411546301beab');
assert.equal(hash(await read(previous, 'openapi.yaml')), '7d58af94f7b1b83089356f57d74dcbf4bac9b64058343addd03cd062680ab6ab');
const expectedDoc = clone(oldDoc);
assert.equal(Object.hasOwn(expectedDoc.paths['/tasks'].post, 'x-location-template'), false);
expectedDoc.paths['/tasks'].post['x-location-template'] = template;
expectedDoc.info.version = '2.2.2-review';
assert.deepEqual(newDoc, expectedDoc, 'Only create Location metadata and info.version may change');
assert.equal(newDoc.info['x-contract-status'], 'LOCAL_REVIEW_DRAFT');
assert.deepEqual(newDoc.components, oldDoc.components, 'No DTO/permission/any recovery union mutation');
assert.deepEqual(newDoc.paths['/tasks'].post.responses, oldDoc.paths['/tasks'].post.responses, 'Existing create404 and every response must remain identical');
const expectedCatalog = clone(oldCatalog);
expectedCatalog.candidateVersion = '2.2.2-review';
expectedCatalog.operations.find(x => x.operationId === 'createTaskV2').locationTemplate = template;
assert.deepEqual(newCatalog, expectedCatalog);
assert.equal(Object.keys(currentOperations).length, 93);
assert.equal(newCatalog.operations.length, 54);
const expectedOperations = clone(previousOperations);
expectedOperations.createTaskV2.locationTemplate = template;
assert.deepEqual(currentOperations, expectedOperations, 'Only create client metadata may change');
const normalizeIdentity = (value) => ({ ...value, candidateVersion: '2.2.1-review', sourceSha256: oldHeaders.sourceSha256 });
const expectedHeaders = clone(oldHeaders);
expectedHeaders.operations.createTaskV2.success.locationTemplate = template;
assert.deepEqual(normalizeIdentity(newHeaders), expectedHeaders, 'Header sets must remain identical');
const expectedInventory = clone(oldInventory);
expectedInventory.operations.createTaskV2.locationTemplate = template;
assert.deepEqual(normalizeIdentity(newInventory), expectedInventory, 'Only approved create template may change in inventory');
const normalizedFixtures = clone(newFixtures);
normalizedFixtures._review = oldFixtures._review;
assert.deepEqual(normalizedFixtures, oldFixtures, 'All inherited fixtures must remain identical');
const expectedDiff = clone(oldDiff);
expectedDiff.to.version = '2.2.2-review';
expectedDiff.g03ChangeProposal = { status: 'PENDING_INDEPENDENT_ACCEPTANCE', previousCandidateVersion: '2.2.1-review', changes: [{ operationId: 'createTaskV2', method: 'POST', path: '/tasks', metadata: 'x-location-template', value: template }], responsesChanged: false, componentsChanged: false, permissionsChanged: false, commandRecoveryUnionChanged: false, otherOperationChanged: false, allowedOpenapiInfoChanges: ['version'] };
assert.deepEqual(newDiff, expectedDiff, 'Inherited proposal may change only the Location-specific proposal and version');
for (const name of ['generate.mjs', 'joyho-40-components.yaml', 'runtime-validator.mjs', 'runtime-validator.ts', 'openapi.2.1.1.yaml', 'fixtures.2.1.1.json', 'g03-fixtures.mjs']) assert.equal(await read(here, name), await read(previous, name), `${name} must remain byte-for-byte inherited`);
for (const name of ['client.ts', 'client.mjs']) {
  const [oldClient, newClient] = await Promise.all([read(previous, name), read(here, name)]);
  assert.equal(newClient.slice(newClient.indexOf('export class GeneratedV2Client')), oldClient.slice(oldClient.indexOf('export class GeneratedV2Client')), 'Client execution logic cannot change');
}
assert.equal(newManifest.status, 'LOCAL_REVIEW_DRAFT');
for (const key of ['systemApiReview', 'frontendCompatibilityReview', 'leaderAcceptance']) assert.equal(newManifest.draftGovernance[key], 'PENDING');
assert.equal(newManifest.draftGovernance.promotion, 'NOT_AUTHORIZED');
assert.equal(newManifest.draftGovernance.implementationCycle, 'PAUSED');
assert.equal(newManifest.previousCandidate.bundleSha256, oldManifest.contentBinding.bundleSha256);
assert.equal(newManifest.knownBaselineGaps.find(x => x.id === 'G03-S02_STATUS_CONSUMPTION').status, 'BLOCKED');
assert.equal(protectedFiles.baselineRevision, baseline);
// Enumerate immutable Git objects independently; never trust only the new manifest/list.
const rows = execFileSync('git', ['ls-tree', '-r', '-z', baseline, '--', 'packages/contracts/openapi'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const gitFiles = Object.fromEntries(rows.map(row => { const [identity, path] = row.split('\t'); return [path, identity.split(' ')[2]]; }));
assert.equal(rows.length, 89);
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
console.log(JSON.stringify({ result: 'PASS', operations: 93, additions: 54, operationMetadataChanges: ['createTaskV2.locationTemplate'], openapiChanges: ['info.version', 'paths[/tasks].post.x-location-template'], componentsAndAllUnions: 'EXACT_IDENTITY', allResponses: 'EXACT_IDENTITY', clientExecutionLogic: 'BYTE_IDENTITY', generatorAndRuntimeValidator: 'BYTE_IDENTITY', protectedGitFileCount: rows.length, oldBundle: 'PRESERVED', independentAcceptance: 'PENDING', statusRecovery: 'BLOCKED_UNCHANGED', genericComparator: 'NOT_VERIFIED' }, null, 2));
