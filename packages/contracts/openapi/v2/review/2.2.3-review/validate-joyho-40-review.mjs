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
import { GeneratedV2Client, operations as generatedOperations } from './client.mjs';

const execFileAsync = promisify(execFile);
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const root = resolve(here, '../../../../../..');
const candidateRelative = 'packages/contracts/openapi/v2/review/2.2.3-review';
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
assert.equal(validated.info.version, '2.2.3-review');
assert.equal(validated.info['x-contract-status'], 'LOCAL_REVIEW_DRAFT');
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
assert.deepEqual([source.components.schemas.DocumentRenderedFileReferenceV2.properties.resourceType.const, source.components.schemas.DocumentRenderedFileReferenceV2.properties.purpose.const], ['DOCUMENT', 'RENDERED_OUTPUT']);
assert.deepEqual([source.components.schemas.DeliveryMilestoneFileReferenceV2.properties.resourceType.const, source.components.schemas.DeliveryMilestoneFileReferenceV2.properties.purpose.const], ['DELIVERY', 'MILESTONE_EVIDENCE']);
assert.deepEqual([source.components.schemas.DeliveryExceptionFileReferenceV2.properties.resourceType.const, source.components.schemas.DeliveryExceptionFileReferenceV2.properties.purpose.const], ['DELIVERY', 'EXCEPTION_EVIDENCE']);
assert.deepEqual([source.components.schemas.TaskCommentFileReferenceV2.properties.resourceType.const, source.components.schemas.TaskCommentFileReferenceV2.properties.purpose.const], ['TASK', 'COMMENT_ATTACHMENT']);
assert.deepEqual(source.components.schemas.DeliveryEvidenceV2.oneOf.map((branch) => branch.$ref), ['#/components/schemas/DeliveryMilestoneEvidenceV2', '#/components/schemas/DeliveryExceptionEvidenceV2']);
assert.ok(source.components.schemas.TaskV2.required.includes('completionMode'));
assert.deepEqual(source.components.schemas.TaskCompletionModeV2.enum, ['MANUAL_ACTION', 'SOURCE_EVENT']);
assert.equal(source.components.schemas.TaskCreateRequestV2.properties.completionMode.const, 'MANUAL_ACTION');
assert.equal(Object.hasOwn(source.components.schemas.TaskCreateRequestV2.properties, 'dependencyIds'), false, 'createTaskV2 must not bypass task.dependency');
assert.equal(catalog.operations.find((operation) => operation.operationId === 'createTaskV2').permission, 'task.create');
assert.deepEqual(source.components.parameters.TaskDueBucketFilter.schema.items.enum, ['OVERDUE', 'TODAY', 'UPCOMING', 'NO_DUE']);
assert.deepEqual(source.components.schemas.TaskDependencyV2.oneOf.map((branch) => branch.$ref), ['#/components/schemas/TaskDependencyVisibleV2', '#/components/schemas/TaskDependencyRedactedV2']);
assert.deepEqual(Object.keys(source.components.schemas.TaskDependencyRedactedV2.properties), ['visibility', 'blocking']);
assert.deepEqual(source.components.schemas.TaskDependencyRedactedV2.required, ['visibility', 'blocking']);
assert.equal(source.components.schemas.TaskDependencyRedactedV2.additionalProperties, false);
assert.equal(source.components.schemas.TaskV2.properties.dependencies.description, 'Complete authoritative dependency set; out-of-scope targets remain as REDACTED placeholders that expose only visibility and blocking.');
const detachTaskComment = catalog.operations.find((operation) => operation.operationId === 'detachTaskCommentAttachmentV2');
assert.deepEqual(detachTaskComment.success, { status: 200, schema: 'TaskCommentV2', kind: 'updated', resourceType: 'TASK_COMMENT', resultHrefPattern: '^/api/v2/tasks/[0-9a-f-]{36}/comments/[0-9a-f-]{36}$' });
assert.equal(catalog.operations.find((operation) => operation.operationId === 'listTaskActivityV2').success.schema, 'ActivityPageV2');
assert.equal(generatedOperations.detachTaskCommentAttachmentV2.responses['200'].schema, 'TaskCommentV2');
assert.equal(generatedOperations.listTaskActivityV2.responses['200'].schema, 'ActivityPageV2');
assert.deepEqual(catalog.contractSelections.tasks, {
  completionModes: ['MANUAL_ACTION', 'SOURCE_EVENT'], createCompletionMode: 'MANUAL_ACTION', createDependencyIds: 'FORBIDDEN_USE_addTaskDependencyV2',
  dueFilter: { name: 'filter[dueBucket]', values: ['OVERDUE', 'TODAY', 'UPCOMING', 'NO_DUE'] }, dependencyVisibility: ['VISIBLE', 'REDACTED'],
  redactedDependencyFields: ['visibility', 'blocking'], detachCommentResponse: { schema: 'TaskCommentV2', resourceType: 'TASK_COMMENT' }, activityPageSchema: 'ActivityPageV2',
});
assert.equal(source.components.schemas.WorkbenchSummaryV2.required.includes('documents'), false, 'Workbench sections must be capability-omittable');
assert.deepEqual(source.components.schemas.WorkbenchSummaryV2.required, ['generatedAt', 'asOf', 'timeZone', 'appliedScope']);
assert.deepEqual(Object.keys(source.components.schemas.WorkbenchSummaryV2.properties), ['generatedAt', 'asOf', 'timeZone', 'appliedScope', 'documents', 'deliveries', 'tasks']);
assert.deepEqual(source.components.schemas.WorkbenchDocumentsSectionV2.required, ['reviewPending', 'renderFailed', 'recentlyIssued']);
assert.deepEqual(source.components.schemas.WorkbenchDeliveriesSectionV2.required, ['blocked', 'milestonesDue', 'openExceptions']);
assert.deepEqual(source.components.schemas.WorkbenchTasksSectionV2.required, ['today', 'upcoming', 'overdue', 'unassigned']);
for (const schemaName of ['WorkbenchDocumentBucketV2', 'WorkbenchDeliveryBucketV2', 'WorkbenchTaskBucketV2']) {
  assert.deepEqual(source.components.schemas[schemaName].required, ['count', 'items']);
  assert.equal(source.components.schemas[schemaName].properties.items.maxItems, 20);
}
assert.deepEqual(catalog.contractSelections.workbench, {
  topLevelRequired: ['generatedAt', 'asOf', 'timeZone', 'appliedScope'], optionalSections: ['documents', 'deliveries', 'tasks'],
  documentBuckets: ['reviewPending', 'renderFailed', 'recentlyIssued'], deliveryBuckets: ['blocked', 'milestonesDue', 'openExceptions'],
  taskBuckets: ['today', 'upcoming', 'overdue', 'unassigned'], bucketItemLimit: 20, failureMode: 'ATOMIC_PAGE', sectionOmission: 'CAPABILITY_ONLY',
});
assert.deepEqual(catalog.contractSelections.files, { documentResponseTuple: ['DOCUMENT', 'RENDERED_OUTPUT'], deliveryResponseTuples: { MILESTONE: 'MILESTONE_EVIDENCE', EXCEPTION: 'EXCEPTION_EVIDENCE' }, taskCommentResponseTuple: ['TASK', 'COMMENT_ATTACHMENT'] });
assert.deepEqual(Object.keys(source.components.schemas.GrantableAccessCatalogV2.properties).filter((key) => key !== 'managementRoutes'), ['roles', 'groups', 'dataScopes']);
assert.deepEqual(source.components.schemas.GrantableCatalogItemV2.oneOf.map((branch) => branch.$ref), ['#/components/schemas/GrantableCatalogAllowedItemV2', '#/components/schemas/GrantableCatalogDeniedItemV2']);
assert.equal(source.components.schemas.GrantableCatalogAllowedItemV2.properties.grantable.const, true);
assert.deepEqual(source.components.schemas.GrantableCatalogAllowedItemV2.properties.denialReason, { type: 'null' });
assert.equal(source.components.schemas.GrantableCatalogDeniedItemV2.properties.grantable.const, false);
assert.ok(source.components.schemas.GrantableCatalogDeniedItemV2.required.includes('denialReason'));
assert.equal(source.components.schemas.GrantableAccessCatalogV2.properties.managementRoutes.properties.listAuditEvents.const, 'GET /api/v1/audit-events');
const finePermissionMatrix = {
  startDeliveryV2: { permission: 'delivery.progress', capability: 'delivery.start' },
  completeDeliveryMilestoneV2: { permission: 'delivery.progress', capability: 'delivery.completeMilestone' },
  skipDeliveryMilestoneV2: { permission: 'delivery.progress', capability: 'delivery.skipMilestone' },
  attachDeliveryEvidenceV2: { permission: 'delivery.evidence', capability: 'delivery.attachEvidence' },
  detachDeliveryEvidenceV2: { permission: 'delivery.evidence', capability: 'delivery.detachEvidence' },
  startTaskV2: { permission: 'task.start', capability: 'task.start' },
  addTaskDependencyV2: { permission: 'task.dependency', capability: 'task.addDependency' },
  removeTaskDependencyV2: { permission: 'task.dependency', capability: 'task.removeDependency' },
  getCurrentOrganizationTreeV2: { permission: 'organization.tree.read', capability: null },
  listOrganizationUsersV2: { permission: 'user.list', capability: null },
  getGrantableAccessCatalogV2: { permission: 'access.grantable.read', capability: null },
};
const forbiddenCoarse = new Set(['delivery.update', 'task.update', 'identity.user.read', 'identity.role.read']);
for (const [operationId, expectedAuthorization] of Object.entries(finePermissionMatrix)) {
  const definition = catalog.operations.find((operation) => operation.operationId === operationId);
  assert.equal(definition.permission, expectedAuthorization.permission, `${operationId} catalog permission drift`);
  assert.equal(definition.capability ?? null, expectedAuthorization.capability, `${operationId} catalog capability drift`);
  assert.equal(source.paths[definition.path][definition.method]['x-required-permission'], expectedAuthorization.permission, `${operationId} OpenAPI permission drift`);
  assert.equal(source.paths[definition.path][definition.method]['x-resource-capability'] ?? null, expectedAuthorization.capability, `${operationId} OpenAPI capability drift`);
  assert.equal(forbiddenCoarse.has(definition.permission), false, `${operationId} must not use a coarse permission alias`);
}
assert.deepEqual(catalog.contractSelections.authorization.finePermissions, ['delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read']);
assert.deepEqual(catalog.contractSelections.authorization.forbiddenCoarseAliases, ['delivery.update', 'task.update', 'identity.user.read', 'identity.role.read']);
assert.deepEqual(catalog.contractSelections.authorization.defaultRoleGrants, {
  SUPER_ADMIN: ['delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read'],
  GROUP_LEADER: ['organization.tree.read', 'user.list'], SALES: ['organization.tree.read', 'user.list'], CUSTOM_ROLE_DEFAULT: [],
});
assert.equal(catalog.contractSelections.grantableCatalog.roleGrantPermission, 'identity.role.grant');
assert.equal(catalog.contractSelections.grantableCatalog.scopeGrantPermission, 'identity.scope.grant');
assert.equal(catalog.contractSelections.grantableCatalog.writeReauthorizationRequired, true);
assert.deepEqual(catalog.contractSelections.grantableCatalog.collections, ['roles', 'groups', 'dataScopes']);
assert.equal(catalog.contractSelections.grantableCatalog.rolePermissionSubsetRequired, true);
assert.equal(catalog.contractSelections.grantableCatalog.scopeContainmentRequired, true);

assert.equal(headerMatrix.sourceSha256, sha256(sourceBytes));
assert.equal(inventory.sourceSha256, sha256(sourceBytes));
assert.equal(fixtures._review.sourceSha256, sha256(sourceBytes));
assert.equal(inventory.routing.fallback, 'FORBIDDEN');
assert.deepEqual(inventory.contractSelections, catalog.contractSelections);
assert.deepEqual(inventory.correlation.operationIds, catalog.operations.map((operation) => operation.operationId));
assert.deepEqual(inventory.correlation.mutationOperationIds, mutations.map((operation) => operation.operationId));
assert.deepEqual(Object.keys(inventory.operations), catalog.operations.map((operation) => operation.operationId));
assert.equal(Object.keys(inventory.mutationEffects).length, mutations.length);
for (const operation of catalog.operations) {
  const inventoryOperation = inventory.operations[operation.operationId];
  assert.deepEqual(inventoryOperation, { method: operation.method.toUpperCase(), path: operation.path, requiredPermission: operation.permission, resourceCapability: operation.capability ?? null, responseSchema: operation.success.schema, ...(operation.locationTemplate === undefined ? {} : { locationTemplate: operation.locationTemplate }) });
}
for (const [operationId, expectedAuthorization] of Object.entries(finePermissionMatrix)) {
  assert.equal(inventory.operations[operationId].requiredPermission, expectedAuthorization.permission, `${operationId} inventory permission drift`);
  assert.equal(inventory.operations[operationId].resourceCapability, expectedAuthorization.capability, `${operationId} inventory capability drift`);
}
for (const operation of mutations) {
  const effect = inventory.mutationEffects[operation.operationId];
  assert.ok(effect, `missing mutation effect ${operation.operationId}`);
  assert.deepEqual(effect.invalidateFamilies, operation.effects);
  assert.equal(effect.refetchFailurePolicy, 'COMMAND_REMAINS_SUCCEEDED');
}
assert.deepEqual(inventory.mutationEffects.detachTaskCommentAttachmentV2, { authoritativeStatus: 200, authoritativeSchema: 'TaskCommentV2', resultResourceType: 'TASK_COMMENT', resultHrefPattern: '^/api/v2/tasks/[0-9a-f-]{36}/comments/[0-9a-f-]{36}$', invalidateFamilies: ['tasks:detail', 'tasks:comments', 'tasks:activity', 'files:links', 'audit:events'], refetchFailurePolicy: 'COMMAND_REMAINS_SUCCEEDED' });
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
assert.equal(manifest.reviewBoundary.stage8Status, 'ACCEPTED_LOCAL_BUSINESS_BASELINE');
assert.equal(manifest.reviewBoundary.runtimeRoutes, 'NOT_IMPLEMENTED');

const validator = createV2RuntimeValidator(document);
const fixtureIds = [...fixtures.joyho40.positive, ...fixtures.joyho40.negative].map((fixture) => fixture.id);
assert.equal(new Set(fixtureIds).size, fixtureIds.length, 'JOYHO-40 fixture IDs must be unique');
const fixtureById = Object.fromEntries([...fixtures.joyho40.positive, ...fixtures.joyho40.negative].map((fixture) => [fixture.id, fixture]));
for (const id of ['document-file-purpose-mismatch', 'delivery-target-purpose-mismatch', 'task-comment-file-tuple-mismatch', 'task-dependency-redacted-leaks-id', 'task-create-dependency-bypass', 'workbench-capability-omission', 'workbench-authorized-empty-sections', 'grantable-true-with-denial', 'grantable-false-without-denial']) assert.ok(fixtureById[id], `missing exact fixture ${id}`);
for (const fixture of fixtures.joyho40.positive) assert.equal(validator.validate(fixture.schema, fixture.value), true, `${fixture.schema} positive FIXTURE rejected: ${JSON.stringify(validator.errors)}`);
for (const fixture of fixtures.joyho40.negative) assert.equal(validator.validate(fixture.schema, fixture.value), false, `${fixture.schema} negative FIXTURE accepted`);
assert.deepEqual(fixtureById['task-dependency-redacted'].value, { visibility: 'REDACTED', blocking: true });
assert.deepEqual(Object.keys(fixtureById['workbench-capability-omission'].value), ['generatedAt', 'asOf', 'timeZone', 'appliedScope']);
assert.deepEqual(Object.keys(fixtureById['workbench-authorized-empty-sections'].value.tasks), ['today', 'upcoming', 'overdue', 'unassigned']);
let fetchCount = 0;
const client = new GeneratedV2Client({ validator, fetch: async () => { fetchCount += 1; throw new Error('fetch must not run for invalid input'); } });
await assert.rejects(client.call('reassignTaskV2', {
  pathParams: { taskId: '55555555-5555-4555-8555-555555555555' },
  headers: { 'X-CSRF-Token': 'fixture-csrf-token', 'Idempotency-Key': 'fixture-idempotency', 'If-Match': '"v1"' },
  body: { assigneeUserId: null },
}));
assert.equal(fetchCount, 0, 'generated client must reject invalid requests before fetch');

await execFileAsync(process.execPath, [resolve(here, 'validate-g03-diff.mjs')], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
await execFileAsync(process.execPath, [resolve(here, 'diagnose-g03.mjs')], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
const statusRun = await execFileAsync(process.execPath, [resolve(here, 'diagnose-status.mjs')], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
assert.deepEqual(JSON.parse(statusRun.stdout), await readJson(resolve(here, 'status-candidate-green.json')), 'Actual status GREEN must reproduce captured evidence');
const baselineEvidence = await readJson(resolve(here, 'status-baseline-red.json'));
assert.deepEqual(baselineEvidence.positive, { passed: 0, total: 8 });
assert.equal(baselineEvidence.fetchCount, 8);
assert.deepEqual(baselineEvidence.execArgv, []);
assert.equal(baselineEvidence.results.filter((entry) => entry.errorType === 'RangeError').length, 6);
assert.ok(baselineEvidence.results.every((entry) => typeof entry.stack === 'string'));
await execFileAsync(process.execPath, [resolve(here, 'diagnose-document.mjs')], { cwd: root, maxBuffer: 4 * 1024 * 1024 });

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
  compatibility: 'PASS_BY_EXACT_WIRE_METADATA_TYPES_REFS_EXPANSION_AND_GUARD_ALLOWLIST',
  runtimeFixtures: { positive: fixtures.joyho40.positive.length, negative: fixtures.joyho40.negative.length, result: 'PASS' },
  g03Create404: 'PASS_UNCHANGED', create201PositiveClientControl: 'PASS_ORDINARY_AND_REPLAY', statusRecovery: 'AUTHOR_CONTROLS_PASS_PENDING_INDEPENDENT_ACCEPTANCE',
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
