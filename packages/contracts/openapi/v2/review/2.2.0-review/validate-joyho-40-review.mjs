/* global process, URL, Buffer */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import SwaggerParser from '@apidevtools/swagger-parser';
import { parse } from 'yaml';
import { createV2RuntimeValidator } from './runtime-validator.mjs';
import { GeneratedV2Client } from './client.mjs';

const execFileAsync = promisify(execFile);
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const root = resolve(here, '../../../../../..');
const candidateRelative = 'packages/contracts/openapi/v2/review/2.2.0-review';
const expected = {
  baseOpenapi: '98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db',
  v1Openapi: 'a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c',
  v1Types: '0cf5340ae26aecfd24d0f7a1ce433ccd2450c9c65f1183dd5b19ea9d910d4821',
  v1Client: 'b4a017cef65a11018f70321f624e3456708d55fdea638b9683a57fb610b5712c',
};

const paths = {
  openapi: resolve(here, 'openapi.yaml'), base: resolve(here, 'openapi.2.1.1.yaml'), catalog: resolve(here, 'joyho-40-operations.json'),
  document: resolve(here, 'document.json'), fixtures: resolve(here, 'fixtures.json'), manifest: resolve(here, 'manifest.json'),
  headers: resolve(here, 'header-matrix.json'), inventory: resolve(here, 'consumer-inventory.json'), diff: resolve(here, 'approved-diff.json'),
};
const [sourceBytes, baseBytes, catalog, document, fixtures, manifest, headerMatrix, inventory, approvedDiff] = await Promise.all([
  readFile(paths.openapi), readFile(paths.base), readJson(paths.catalog), readJson(paths.document), readJson(paths.fixtures), readJson(paths.manifest), readJson(paths.headers), readJson(paths.inventory), readJson(paths.diff),
]);
assert.equal(sha256(baseBytes), expected.baseOpenapi, '2.1.1 base digest changed');
assert.equal(await digest('packages/contracts/openapi/openapi.yaml'), expected.v1Openapi, 'v1 OpenAPI bytes changed');
assert.equal(await digest('packages/contracts/openapi/generated.ts'), expected.v1Types, 'v1 generated types changed');
assert.equal(await digest('packages/contracts/openapi/generated-client.ts'), expected.v1Client, 'v1 generated client changed');

const source = parse(sourceBytes.toString('utf8'));
const base = parse(baseBytes.toString('utf8'));
const validated = await SwaggerParser.validate(paths.openapi);
assert.equal(validated.info.version, '2.2.0-review');
assert.equal(validated.info['x-contract-status'], 'REVIEW_CANDIDATE');
assert.equal(operationDefinitions(source).length, 93);
assert.equal(catalog.operations.length, 54);

for (const [path, pathItem] of Object.entries(base.paths)) {
  assert.ok(source.paths[path], `base path removed: ${path}`);
  for (const method of operationMethods(pathItem)) assert.deepEqual(source.paths[path][method], pathItem[method], `base operation changed: ${method.toUpperCase()} ${path}`);
}
const oldIds = operationDefinitions(base).map((entry) => entry.operationId);
const allIds = operationDefinitions(source).map((entry) => entry.operationId);
assert.equal(new Set(allIds).size, allIds.length, 'operationIds must be unique');
for (const operationId of oldIds) assert.ok(allIds.includes(operationId), `base operationId removed: ${operationId}`);

const mutations = catalog.operations.filter((operation) => operation.method !== 'get');
const commandIds = source.components.schemas.CommandOperationIdV2.enum;
for (const operation of mutations) assert.ok(commandIds.includes(operation.operationId), `${operation.operationId} is missing from CommandOperationIdV2`);
assert.equal(new Set(commandIds).size, commandIds.length, 'CommandOperationIdV2 contains duplicates');
const successBindings = source.components.schemas.CommandStatusSucceededJoyho40V2.oneOf.map(operationConst);
const failureBindings = source.components.schemas.CommandStatusFailedJoyho40V2.oneOf.map(operationConst);
assert.deepEqual(new Set(successBindings), new Set(mutations.map((operation) => operation.operationId)), 'success recovery bindings differ from mutation catalog');
assert.deepEqual(new Set(failureBindings), new Set(mutations.map((operation) => operation.operationId)), 'failure recovery bindings differ from mutation catalog');
assert.equal(new Set(successBindings).size, successBindings.length, 'success recovery branches are not disjoint by operationId');
assert.equal(new Set(failureBindings).size, failureBindings.length, 'failure recovery branches are not disjoint by operationId');

for (const operation of catalog.operations) {
  const contract = source.paths[operation.path][operation.method];
  assert.equal(contract.operationId, operation.operationId);
  assert.ok(operation.operationId.endsWith('V2'));
  if (operation.method === 'get') continue;
  assert.equal(contract['x-command-recovery'].operationId, operation.operationId);
  assert.equal(contract['x-command-recovery'].statusHref, '/api/v2/commands/status');
  assert.deepEqual(contract['x-mutation-effects'], operation.effects);
  assert.equal(contract.responses['409'].$ref, '#/components/responses/Problem409Joyho40Mutation');
  assert.equal(contract.responses['422'].$ref, '#/components/responses/Problem422Joyho40Mutation');
  assert.equal(Object.hasOwn(contract.responses, '412'), operation.ifMatch === true, `412 matrix mismatch for ${operation.operationId}`);
  if (operation.ifMatch) assert.equal(contract.responses['412'].$ref, '#/components/responses/Problem412Joyho40Mutation');
}
assert.equal(source.components.parameters.IfMatchHeader.schema.pattern, '^"v[1-9][0-9]*"$');
assert.deepEqual(source.components.schemas.ValidationMeta.required, ['kind', 'violations']);
assert.equal(source.components.schemas.ValidationMeta.properties.kind.const, 'VALIDATION');
assert.ok(!JSON.stringify(source.components.schemas.Problem409Joyho40V2).includes('VERSION_CONFLICT'));
assert.equal(source.components.schemas.Problem412Joyho40V2.allOf[1].properties.status.const, 412);
assert.equal(source.components.schemas.Problem422Joyho40V2.allOf[1].properties.meta.$ref, '#/components/schemas/BusinessValidationMetaV2');

for (const operation of catalog.operations.filter((entry) => (entry.query ?? []).includes('PageAfter'))) {
  const contract = source.paths[operation.path][operation.method];
  const parameterRefs = contract.parameters.map((parameter) => parameter.$ref).filter(Boolean);
  assert.ok(parameterRefs.includes('#/components/parameters/PageAfter'));
  assert.ok(parameterRefs.includes('#/components/parameters/PageSize'));
  assert.deepEqual(contract['x-cursor-binding'].fields, ['version', 'operation', 'resource', 'organization', 'scopeFingerprint', 'authzVersion', 'sort', 'filters', 'pageSize', 'lastTuple']);
  assert.equal(contract['x-query-array-encoding'], 'REPEATED_PARAMETER');
  assert.equal(contract['x-reject-unknown-query'], true);
}
assert.deepEqual(source.components.schemas.FileLinkResourceTypeV2.enum, ['DOCUMENT', 'DELIVERY', 'TASK']);
assert.deepEqual(source.components.schemas.FileLinkPurposeV2.enum, ['RENDERED_OUTPUT', 'MILESTONE_EVIDENCE', 'EXCEPTION_EVIDENCE', 'COMMENT_ATTACHMENT']);
assert.ok(!sourceBytes.toString('utf8').includes('resource_link'));
assert.ok(source.components.schemas.TaskV2.required.includes('completionMode'));
assert.equal(source.components.schemas.TaskV2.properties.dependencies.description, 'Complete authoritative dependency set for this task.');
assert.equal(source.components.schemas.WorkbenchSummaryV2.required.includes('documents'), false, 'Workbench sections must be capability-omittable');
assert.equal(source.components.schemas.WorkbenchSummaryV2.properties.documents.properties.items.maxItems, 20);
assert.equal(source.components.schemas.GrantableAccessCatalogV2.properties.managementRoutes.properties.listAuditEvents.const, 'GET /api/v1/audit-events');

assert.equal(headerMatrix.sourceSha256, sha256(sourceBytes));
assert.equal(inventory.sourceSha256, sha256(sourceBytes));
assert.equal(fixtures._review.sourceSha256, sha256(sourceBytes));
assert.equal(inventory.routing.fallback, 'FORBIDDEN');
assert.equal(Object.keys(inventory.mutationEffects).length, mutations.length);
for (const operation of mutations) {
  const effect = inventory.mutationEffects[operation.operationId];
  assert.ok(effect, `missing mutation effect ${operation.operationId}`);
  assert.deepEqual(effect.invalidateFamilies, operation.effects);
  assert.equal(effect.refetchFailurePolicy, 'COMMAND_REMAINS_SUCCEEDED');
}
assert.equal(approvedDiff.compatibilityAssertions.existingOperationDeleted, false);
assert.equal(approvedDiff.compatibilityAssertions.existingOperationRenamed, false);
assert.equal(approvedDiff.compatibilityAssertions.existingResponseSemanticsChanged, false);
assert.equal(approvedDiff.removedOperationIds.length, 0);

for (const [name, hash] of Object.entries(manifest.candidateDigests)) assert.equal(await digest(`${candidateRelative}/${name}`), hash, `manifest digest mismatch for ${name}`);
for (const [name, hash] of Object.entries(manifest.designDigests)) assert.equal(await digest(name), hash, `manifest design digest mismatch for ${name}`);
const bundleInput = [
  ...Object.keys(manifest.candidateDigests).map((name) => `${manifest.candidateDigests[name]}  ${candidateRelative}/${name}`),
  ...Object.keys(manifest.designDigests).map((name) => `${manifest.designDigests[name]}  ${name}`),
].join('\n') + '\n';
assert.equal(sha256(Buffer.from(bundleInput)), manifest.contentBinding.bundleSha256, 'bundle digest mismatch');
assert.equal(manifest.reviewBoundary.stage8Status, 'NOT_ACCEPTED');
assert.equal(manifest.reviewBoundary.runtimeRoutes, 'NOT_IMPLEMENTED');

const validator = createV2RuntimeValidator(document);
for (const fixture of fixtures.joyho40.positive) assert.equal(validator.validate(fixture.schema, fixture.value), true, `${fixture.schema} positive FIXTURE rejected: ${JSON.stringify(validator.errors)}`);
for (const fixture of fixtures.joyho40.negative) assert.equal(validator.validate(fixture.schema, fixture.value), false, `${fixture.schema} negative FIXTURE accepted`);
let fetchCount = 0;
const client = new GeneratedV2Client({ validator, fetch: async () => { fetchCount += 1; throw new Error('fetch must not run for invalid input'); } });
await assert.rejects(client.call('reassignTaskV2', {
  pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
  headers: { 'X-CSRF-Token': 'fixture-csrf-token', 'Idempotency-Key': 'fixture-idempotency', 'If-Match': '"v1"' },
  body: { assigneeUserId: null },
}));
assert.equal(fetchCount, 0, 'generated client must reject invalid requests before fetch');

const temporary = await mkdtemp(resolve(here, '.joyho-40-verify-'));
try {
  const generated = JSON.parse((await execFileAsync(process.execPath, [resolve(here, 'generate.mjs'), '--out', temporary], { cwd: root, maxBuffer: 20 * 1024 * 1024 })).stdout);
  assert.equal(generated.operationCount, 93);
  for (const name of ['document.json', 'types.ts', 'client.ts', 'client.mjs', 'runtime-validator.ts', 'runtime-validator.mjs']) {
    assert.equal(sha256(await readFile(resolve(temporary, name))), await digest(`${candidateRelative}/${name}`), `generated artifact is stale: ${name}`);
  }
  await execFileAsync(resolve(root, 'node_modules/.bin/tsc'), ['-p', resolve(temporary, 'tsconfig.json'), '--pretty', 'false'], { cwd: root, maxBuffer: 20 * 1024 * 1024 });
} finally {
  await rm(temporary, { recursive: true, force: true });
}

process.stdout.write(JSON.stringify({
  openapi: 'PASS', operationCount: 93, additiveOperationCount: 54,
  compatibility: 'PASS_BY_EXACT_OLD_OPERATION_IDENTITY_AND_APPROVED_COMMAND_UNION_EXPANSION',
  runtimeFixtures: { positive: fixtures.joyho40.positive.length, negative: fixtures.joyho40.negative.length, result: 'PASS' },
  generatedClientPrefetchGate: 'PASS', generatedTypescript: 'PASS', generatedArtifactsFresh: 'PASS',
  v1ByteIdentity: 'PASS', baseV2ByteIdentity: 'PASS', bundleSha256: manifest.contentBinding.bundleSha256,
}, null, 2) + '\n');

function operationDefinitions(value) {
  return Object.entries(value.paths).flatMap(([path, item]) => operationMethods(item).map((method) => ({ method, path, operationId: item[method].operationId })));
}
function operationMethods(item) { return Object.keys(item).filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method)); }
function operationConst(branch) { return branch.allOf[1].properties.operationId.const; }
async function readJson(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function digest(relative) { return sha256(await readFile(resolve(root, relative))); }
function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
