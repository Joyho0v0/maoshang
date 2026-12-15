/* global process, console, URL, structuredClone, Buffer */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parse, stringify } from 'yaml';
import { g03Fixtures } from './g03-fixtures.mjs';
import { statusFixtures } from './g03-status-fixtures.mjs';

const execFileAsync = promisify(execFile);
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const root = resolve(here, '../../../../../..');
const candidateRelative = 'packages/contracts/openapi/v2/review/2.2.3-review';
const basePath = resolve(here, 'openapi.2.1.1.yaml');
const openapiPath = resolve(here, 'openapi.yaml');
const catalogPath = resolve(here, 'joyho-40-operations.json');
const overlayPath = resolve(here, 'joyho-40-components.yaml');
const legacyFixturesPath = resolve(here, 'fixtures.2.1.1.json');
const expected = {
  baseOpenapi: '98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db',
  v1Openapi: 'a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c',
  v1Types: '0cf5340ae26aecfd24d0f7a1ce433ccd2450c9c65f1183dd5b19ea9d910d4821',
  v1Client: 'b4a017cef65a11018f70321f624e3456708d55fdea638b9683a57fb610b5712c',
};

const baseBytes = await readFile(basePath);
assertDigest('2.1.1 base OpenAPI', baseBytes, expected.baseOpenapi);
const v1Files = {
  openapi: resolve(root, 'packages/contracts/openapi/openapi.yaml'),
  generatedTypes: resolve(root, 'packages/contracts/openapi/generated.ts'),
  generatedClient: resolve(root, 'packages/contracts/openapi/generated-client.ts'),
};
for (const [name, path] of Object.entries(v1Files)) assertDigest(`v1 ${name}`, await readFile(path), expected[name === 'openapi' ? 'v1Openapi' : name === 'generatedTypes' ? 'v1Types' : 'v1Client']);

const base = parse(baseBytes.toString('utf8'));
const overlay = parse(await readFile(overlayPath, 'utf8'));
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const legacyFixtures = JSON.parse(await readFile(legacyFixturesPath, 'utf8'));
const operations = catalog.operations;
assertCatalog(operations);

const document = structuredClone(base);
sanitizeParsedResponseObjects(document);
document.info = {
  ...document.info,
  title: 'Autoflow v2 candidate: Catalog, Orders, Inventory, Receivables, Documents and Operations',
  version: catalog.candidateVersion,
  description: 'JOYHO-40 additive review candidate. Stage 8 acceptance, runtime activation, implementation and deployment remain independently gated.',
  'x-contract-status': 'LOCAL_REVIEW_DRAFT',
  'x-v1-artifact-unchanged': true,
  'x-source-baseline-revision': '5b1a9ed838af5901404c762f539aa79a675b5974',
};
for (const tag of ['documents', 'deliveries', 'tasks', 'workbench', 'identity']) {
  if (!document.tags.some((entry) => entry.name === tag)) document.tags.push({ name: tag });
}
for (const section of ['parameters', 'schemas', 'examples']) {
  document.components[section] = { ...(document.components[section] ?? {}), ...(overlay[section] ?? {}) };
}

addJoyhoProblemResponses(document);
addOperations(document, operations);
addCommandRecoveryBindings(document, operations.filter((operation) => operation.method !== 'get'));

const openapiBytes = Buffer.from(stringify(document, { lineWidth: 0, aliasDuplicateObjects: false }));
await writeFile(openapiPath, openapiBytes);
const openapiSha256 = sha256(openapiBytes);

const temporary = await mkdtemp(resolve(tmpdir(), 'joyho-40-v2-'));
try {
  const { stdout } = await execFileAsync(process.execPath, [resolve(here, 'generate.mjs'), '--out', temporary], { cwd: root, maxBuffer: 20 * 1024 * 1024 });
  const generated = JSON.parse(stdout);
  if (generated.operationCount !== 93) throw new Error(`Expected 93 operations, generated ${generated.operationCount}.`);
  for (const file of ['document.json', 'types.ts', 'client.ts', 'client.mjs', 'runtime-validator.ts', 'runtime-validator.mjs']) {
    await copyFile(resolve(temporary, file), resolve(here, file));
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}

const fixtures = buildFixtures(legacyFixtures, document.components.examples.DocumentFixtureV2.value, openapiSha256, catalog.candidateVersion);
await writeJson(resolve(here, 'fixtures.json'), fixtures);
const headerMatrix = buildHeaderMatrix(operations, openapiSha256, catalog.candidateVersion);
await writeJson(resolve(here, 'header-matrix.json'), headerMatrix);
const consumerInventory = buildConsumerInventory(operations, catalog.contractSelections, openapiSha256, catalog.candidateVersion);
await writeJson(resolve(here, 'consumer-inventory.json'), consumerInventory);
const approvedDiff = buildApprovedDiff(base, document, operations, catalog);
await writeJson(resolve(here, 'approved-diff.json'), approvedDiff);

await writeJson(resolve(here, 'protected-identities.json'), await protectedIdentities());

const artifactNames = [
  'status-baseline-red.json', 'status-candidate-green.json',
  'g03-status-fixtures.mjs', 'diagnose-status.mjs', 'diagnose-document.mjs',
  'g03-fixtures.mjs', 'diagnose-g03.mjs', 'validate-g03-diff.mjs', 'protected-identities.json',
  'README.md', 'openapi.yaml', 'openapi.2.1.1.yaml', 'fixtures.2.1.1.json', 'joyho-40-operations.json', 'joyho-40-components.yaml',
  'generate.mjs', 'build-joyho-40-review.mjs', 'validate-joyho-40-review.mjs',
  'document.json', 'types.ts', 'client.ts', 'client.mjs', 'runtime-validator.ts', 'runtime-validator.mjs',
  'fixtures.json', 'header-matrix.json', 'consumer-inventory.json', 'approved-diff.json',
];
const artifactDigests = Object.fromEntries(await Promise.all(artifactNames.map(async (name) => [name, sha256(await readFile(resolve(here, name)))])));
const designNames = [
  'docs/design/joyho-40-documents-delivery-tasks-backend-design.md',
  'docs/superpowers/plans/2026-11-21-documents-delivery-tasks.md',
];
const designDigests = Object.fromEntries(await Promise.all(designNames.map(async (name) => [name, sha256(await readFile(resolve(root, name)))])));
const bundleRows = [
  ...artifactNames.map((name) => `${artifactDigests[name]}  ${candidateRelative}/${name}`),
  ...designNames.map((name) => `${designDigests[name]}  ${name}`),
];
const bundleSha256 = sha256(Buffer.from(bundleRows.join('\n') + '\n'));
const manifest = {
  status: 'LOCAL_REVIEW_DRAFT',
  candidateVersion: catalog.candidateVersion,
  contractStatus: 'LOCAL_REVIEW_DRAFT',
  baseVersion: catalog.baseVersion,
  basePath: '/api/v2',
  sourceBaselineRevision: '5b1a9ed838af5901404c762f539aa79a675b5974',
  contentBinding: { algorithm: 'sha256', bundleSha256, manifestExcludedFromBundle: true },
  operationCount: 93,
  addedOperationCount: operations.length,
  operationIds: operationIds(document),
  v1Digests: {
    openapi: sha256(await readFile(v1Files.openapi)),
    generatedTypes: sha256(await readFile(v1Files.generatedTypes)),
    generatedClient: sha256(await readFile(v1Files.generatedClient)),
  },
  v1ExpectedDigests: { openapi: expected.v1Openapi, generatedTypes: expected.v1Types, generatedClient: expected.v1Client },
  previousV2: { version: catalog.baseVersion, openapiSha256: expected.baseOpenapi },
  candidateDigests: artifactDigests,
  designDigests,
  machineReadableSources: ['g03-status-fixtures.mjs', 'diagnose-status.mjs', 'diagnose-document.mjs', 'g03-fixtures.mjs', 'diagnose-g03.mjs', 'validate-g03-diff.mjs', 'openapi.2.1.1.yaml', 'joyho-40-operations.json', 'joyho-40-components.yaml', 'generate.mjs', 'build-joyho-40-review.mjs', 'validate-joyho-40-review.mjs'],
  generatedArtifacts: ['protected-identities.json', 'openapi.yaml', 'document.json', 'types.ts', 'client.ts', 'client.mjs', 'runtime-validator.ts', 'runtime-validator.mjs', 'fixtures.json', 'header-matrix.json', 'consumer-inventory.json', 'approved-diff.json'],
  draftGovernance: { status: 'PENDING_INDEPENDENT_ACCEPTANCE', systemApiReview: 'PENDING', frontendCompatibilityReview: 'PENDING', leaderAcceptance: 'PENDING', promotion: 'NOT_AUTHORIZED', implementationCycle: 'PAUSED', genericComparator: 'NOT_VERIFIED', changeNote: 'docs/design/joyho-40-g03-status-contract-change.md', changeNoteBinding: 'DELIVERY_COMMIT_NOT_BUNDLE' },
  localRemediation: { id: 'G03_STATUS_CONSUMPTION', status: 'AUTHOR_VALIDATED_PENDING_INDEPENDENT_ACCEPTANCE', validationDocument: 'INTERNAL_REFS_FULL_EXPANSION_EQUIVALENT', clientGuard: 'getCommandStatusV2_HTTP_200_ONLY', runtimeValidator: 'BYTE_IDENTITY', types: 'BYTE_IDENTITY' },
  knownBaselineGaps: [{ id: 'G03-S03_ROOT_LINT_G4', status: 'FAIL', disposition: 'UNCHANGED_OUT_OF_SCOPE' }],
  previousCandidate: { version: '2.2.2-review', openapiSha256: '2d989ace3c63576bff8be39bc16c47b9f84ed03917eef7127a685ad1082eed2b', bundleSha256: '44ca7105d622170845c4be3a092e5263d203ff87f665d5cea1bab5f80e06d8e7' },
  executionEvidence: { kind: 'CAPTURED_FOREGROUND_OUTPUT_INPUTS', baseline: { file: 'status-baseline-red.json', exit: 1, source: 'UNMODIFIED_2.2.2_DEFAULT_NODE' }, candidate: { file: 'status-candidate-green.json', exit: 0, source: 'ACTUAL_2.2.3_DEFAULT_NODE_REPRODUCED_BY_EXACT' }, baselineStacks: 'ORIGINAL_CAPTURE_PATHS_PRESERVED', acceptance: 'AUTHOR_EVIDENCE_NOT_INDEPENDENT_REVIEW' },
  inputRevisions: { reviewBranchBase: '6531fb70544f7119feea7f1c4110f3f9facef2b6', sourceCatalog: '6531fb70544f7119feea7f1c4110f3f9facef2b6', statusSpecification: 'bea1fc1fd3782c67cb88107f6a54da41255fd012', statusSpecificationSha256: 'dd1c4939bb72893ecbb60fd4ec95da7effbaa88fcb876e19b61e926ee30c98d4', statusProbeSha256: 'c597273eb57267fda674e0bfff338711431ed5568acd7857b61985b126da7966', locationSystemReview: 'a9b28bbe6e5964c425a7801eacbaeef39f667fe4', locationFrontendReview: '7ac8330726355141580044db2d116807f2515dab', originalSystemReview: 'e87c8329148923f620f5d593288f6188a800249c', originalFrontendReview: 'c6f7139d52c486eeb886c0ea4d05611d6a7cac2b', readOnlyBusinessSource: '6726a6ee21daea8c52d2e39848a04a70725d086e', chiefDecision: '200eeec6062345f4d4af45122d66bfee305450f7', chiefAddendum: 'e3cac0e53bd425990a6602af3c48a87465e90542', implementationPlan: '10a3ad15f99626f1247b8814aecc8be2fb51a77b' },
  reviewBoundary: {
    stage8AcceptedRevision: '00464628aa28b7a39212d6ea11b537c9916f9398',
    stage8Status: 'ACCEPTED_LOCAL_BUSINESS_BASELINE',
    frontendTargetedReview: 'PENDING',
    runtimeRoutes: 'NOT_IMPLEMENTED',
    databaseMigration: 'NOT_EXECUTED',
    deployment: 'NOT_AUTHORIZED',
  },
};
await writeJson(resolve(here, 'manifest.json'), manifest);
console.log(JSON.stringify({ candidateVersion: catalog.candidateVersion, operationCount: 93, addedOperationCount: operations.length, openapiSha256, bundleSha256, v1Digests: manifest.v1Digests }, null, 2));

function addOperations(target, definitions) {
  for (const definition of definitions) {
    const pathItem = target.paths[definition.path] ?? {};
    if (pathItem[definition.method] !== undefined) throw new Error(`Operation collision: ${definition.method.toUpperCase()} ${definition.path}.`);
    const isMutation = definition.method !== 'get';
    const parameters = [
      ...(definition.pathParameters ?? []).map((name) => ({ $ref: `#/components/parameters/${name}` })),
      ...(definition.query ?? []).map((name) => ({ $ref: `#/components/parameters/${name}` })),
      ...(isMutation ? [{ $ref: '#/components/parameters/CsrfHeader' }, { $ref: '#/components/parameters/IdempotencyHeader' }] : []),
      ...(definition.ifMatch ? [{ $ref: '#/components/parameters/IfMatchHeader' }] : []),
      { $ref: '#/components/parameters/RequestIdHeader' },
    ];
    const successResponseName = `Joyho40${upperFirst(definition.operationId)}Success`;
    target.components.responses[successResponseName] = successResponse(definition);
    if (definition.request !== undefined && target.components.requestBodies[definition.request] === undefined) {
      target.components.requestBodies[definition.request] = { required: true, content: { 'application/json': { schema: { $ref: `#/components/schemas/${definition.request}` } } } };
    }
    const responses = {
      [String(definition.success.status)]: { $ref: `#/components/responses/${successResponseName}` },
      ...(definition.async ? { '202': { $ref: '#/components/responses/CommandStatusInProgress' } } : {}),
      '400': { $ref: `#/components/responses/${isMutation ? 'Problem400Mutation' : 'Problem400'}` },
      '401': { $ref: `#/components/responses/${isMutation ? 'Problem401Mutation' : 'Problem401'}` },
      '403': { $ref: `#/components/responses/${isMutation ? 'Problem403Mutation' : 'Problem403'}` },
      ...((definition.pathParameters?.length ?? 0) > 0 || definition.notFoundResponse === 'Problem404Mutation' ? { '404': { $ref: `#/components/responses/${isMutation ? 'Problem404Mutation' : 'Problem404'}` } } : {}),
      ...(isMutation ? {
        '409': { $ref: '#/components/responses/Problem409Joyho40Mutation' },
        ...(definition.ifMatch ? { '412': { $ref: '#/components/responses/Problem412Joyho40Mutation' } } : {}),
        '422': { $ref: '#/components/responses/Problem422Joyho40Mutation' },
        '428': { $ref: '#/components/responses/Problem428Mutation' },
      } : {}),
      '429': { $ref: `#/components/responses/${isMutation ? 'Problem429Mutation' : 'Problem429'}` },
      '500': { $ref: `#/components/responses/${isMutation ? 'Problem500Mutation' : 'Problem500'}` },
      '502': { $ref: '#/components/responses/Problem502' },
      '503': { $ref: `#/components/responses/${isMutation ? 'MutationRecovery503V2' : 'Problem503'}` },
    };
    const operation = {
      tags: [definition.tag],
      operationId: definition.operationId,
      ...(definition.locationTemplate === undefined ? {} : { 'x-location-template': definition.locationTemplate }),
      description: operationDescription(definition),
      'x-required-permission': definition.permission,
      ...(definition.capability === undefined ? {} : { 'x-resource-capability': definition.capability }),
      ...(definition.query === undefined ? {} : { 'x-reject-unknown-query': true, 'x-query-array-encoding': 'REPEATED_PARAMETER' }),
      ...((definition.query ?? []).includes('PageAfter') ? { 'x-cursor-binding': cursorBinding(definition) } : {}),
      ...(isMutation ? {
        'x-safety': { csrf: 'required', idempotency: 'required', ifMatch: definition.ifMatch ? 'required' : 'exempt' },
        'x-command-recovery': { operationId: definition.operationId, header: 'X-Command-Operation', statusHref: '/api/v2/commands/status', resultResourceType: definition.success.resourceType, resultHrefPattern: definition.success.resultHrefPattern },
        'x-mutation-effects': definition.effects,
      } : {}),
      parameters,
      ...(definition.request === undefined ? {} : { requestBody: { $ref: `#/components/requestBodies/${definition.request}` } }),
      responses,
    };
    pathItem[definition.method] = operation;
    target.paths[definition.path] = pathItem;
  }
}

function addJoyhoProblemResponses(target) {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/RequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControl' },
    'Idempotent-Replay': { $ref: '#/components/headers/IdempotentReplay' },
  };
  for (const [name, status, schema] of [
    ['Problem409Joyho40Mutation', '409', 'Problem409Joyho40V2'],
    ['Problem412Joyho40Mutation', '412', 'Problem412Joyho40V2'],
    ['Problem422Joyho40Mutation', '422', 'Problem422Joyho40V2'],
  ]) {
    target.components.responses[name] = { description: `JOYHO-40 mutation ${status} problem; replay header is present only on terminal replay.`, headers, content: { 'application/problem+json': { schema: { $ref: `#/components/schemas/${schema}` } } } };
  }
}

function addCommandRecoveryBindings(target, mutations) {
  const operationIds = mutations.map((operation) => operation.operationId);
  const operationEnum = target.components.schemas.CommandOperationIdV2.enum;
  operationEnum.push(...operationIds);
  target.components.schemas.CommandResourceV2.properties.resourceType.enum.push('DOCUMENT', 'DOCUMENT_VERSION', 'DELIVERY', 'TASK', 'TASK_COMMENT');

  const genericSuccessExclusion = target.components.schemas.CommandStatusSucceededV2.allOf[1].properties.operationId.not.enum;
  genericSuccessExclusion.push(...operationIds);
  target.components.schemas.CommandStatusSucceededJoyho40V2 = {
    oneOf: mutations.map((operation) => commandSuccessBranch(operation)),
    discriminator: { propertyName: 'operationId' },
  };

  target.components.schemas.CommandStatusFailedV2.allOf.push({ type: 'object', properties: { operationId: { not: { enum: operationIds } } } });
  target.components.schemas.CommandStatusFailedJoyho40V2 = {
    oneOf: mutations.map((operation) => commandFailureBranch(operation)),
    discriminator: { propertyName: 'operationId' },
  };
  target.components.schemas.CommandStatus.oneOf.splice(-2, 0,
    { $ref: '#/components/schemas/CommandStatusSucceededJoyho40V2' },
    { $ref: '#/components/schemas/CommandStatusFailedJoyho40V2' },
  );
  target.components.schemas.ProblemTerminal.oneOf.push(
    { $ref: '#/components/schemas/Problem409Joyho40V2' },
    { $ref: '#/components/schemas/Problem412Joyho40V2' },
    { $ref: '#/components/schemas/Problem422Joyho40V2' },
  );
}

function commandSuccessBranch(operation) {
  return {
    allOf: [
      { $ref: '#/components/schemas/CommandStatusCommonV2' },
      {
        type: 'object',
        required: ['state', 'completedAt', 'httpStatus', 'resource', 'resultHref', 'problem'],
        properties: {
          operationId: { const: operation.operationId }, state: { const: 'SUCCEEDED' }, retryAfterMs: { const: 0 },
          completedAt: { $ref: '#/components/schemas/DateTime' }, httpStatus: { const: operation.success.status },
          resource: { type: 'object', required: ['resourceType', 'resourceId', 'href'], properties: { resourceType: { const: operation.success.resourceType }, resourceId: { $ref: '#/components/schemas/Uuid' }, href: { type: 'string', pattern: operation.success.resultHrefPattern } }, additionalProperties: false },
          resultHref: { type: 'string', pattern: operation.success.resultHrefPattern }, problem: { type: 'null' },
        },
      },
    ],
    unevaluatedProperties: false,
  };
}

function commandFailureBranch(operation) {
  const statuses = [
    [400, 'Problem400'], [401, 'Problem401'], [403, 'Problem403'], [404, 'Problem404'], [409, 'Problem409Joyho40V2'],
    ...(operation.ifMatch ? [[412, 'Problem412Joyho40V2']] : []),
    [422, 'Problem422Joyho40V2'], [428, 'Problem428'], [429, 'Problem429'], [500, 'ProblemInternalTerminal'],
  ];
  return {
    allOf: [
      { $ref: '#/components/schemas/CommandStatusCommonV2' },
      { type: 'object', required: ['operationId', 'state', 'completedAt', 'httpStatus', 'resource', 'resultHref', 'problem'], properties: { operationId: { const: operation.operationId }, state: { const: 'FAILED' }, retryAfterMs: { const: 0 }, completedAt: { $ref: '#/components/schemas/DateTime' }, resource: { type: 'null' }, resultHref: { type: 'null' } } },
      { oneOf: statuses.map(([status, schema]) => ({ type: 'object', required: ['httpStatus', 'problem'], properties: { httpStatus: { const: status }, problem: { $ref: `#/components/schemas/${schema}` } } })) },
    ],
    unevaluatedProperties: false,
  };
}

function successResponse(definition) {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/RequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControl' },
    ...(['resource', 'created', 'updated'].includes(definition.success.kind) ? { ETag: { $ref: '#/components/headers/ETag' } } : {}),
    ...(definition.success.kind === 'created' ? { Location: { $ref: '#/components/headers/Location' } } : {}),
    ...(definition.method !== 'get' ? { 'Idempotent-Replay': { $ref: '#/components/headers/IdempotentReplay' } } : {}),
  };
  return { description: `${definition.operationId} success.`, headers, content: { 'application/json': { schema: { $ref: `#/components/schemas/${definition.success.schema}` } } } };
}

function cursorBinding(definition) {
  const defaultSort = definition.tag === 'documents' ? '-updatedAt,-id'
    : definition.tag === 'deliveries' ? '-updatedAt,-id'
      : definition.tag === 'tasks' ? (definition.operationId.includes('Comment') ? '-createdAt,-id' : definition.operationId.includes('Activity') ? '-occurredAt,-id' : 'dueAt,id')
        : definition.tag === 'identity' ? 'displayName,id' : '-updatedAt,-id';
  return {
    fields: ['version', 'operation', 'resource', 'organization', 'scopeFingerprint', 'authzVersion', 'sort', 'filters', 'pageSize', 'lastTuple'],
    resource: definition.tag.toUpperCase(), defaultSort,
    filterAllowlist: (definition.query ?? []).filter((name) => name.includes('Filter')),
    arrayEncoding: 'REPEATED_PARAMETER', timeRange: 'UTC_INCLUSIVE_FROM_EXCLUSIVE_TO', tieBreaker: 'id',
  };
}

function operationDescription(definition) {
  if (definition.operationId === 'getWorkbenchSummaryV2') return 'Atomic scoped summary. Any included section failure fails the request; unauthorized sections are omitted, authorized empty sections are present.';
  if (definition.method === 'get') return 'Scoped read. Unknown filter/sort/query names return 400 VALIDATION_FAILED; cursor binds operation, organization, scope, authzVersion, normalized filters, sort and page size.';
  return `Mutation requires functional permission ${definition.permission}; resource capability is advisory only and server authorization/state are rechecked. A successful command remains successful if a later consumer refetch fails.`;
}

function buildFixtures(baseFixtures, documentFixture, sourceSha256, candidateVersion) {
  const fileReference = (resourceType, purpose, fileId) => ({
    fileId,
    resourceType,
    purpose,
    status: 'AVAILABLE',
    statusHref: `/api/v2/files/${fileId}`,
    downloadIntentHref: `/api/v2/files/${fileId}/download-intents`,
    authorizationMode: 'LIVE_RESOURCE_RESOLVER',
  });
  const emptyBucket = () => ({ count: 0, items: [] });
  const workbenchBase = {
    generatedAt: '2026-11-21T08:00:01Z',
    asOf: '2026-11-21T08:00:00Z',
    timeZone: 'Asia/Shanghai',
    appliedScope: 'GROUP_SET',
  };
  const documentFile = fileReference('DOCUMENT', 'RENDERED_OUTPUT', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  const deliveryMilestoneFile = fileReference('DELIVERY', 'MILESTONE_EVIDENCE', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  const taskCommentFile = fileReference('TASK', 'COMMENT_ATTACHMENT', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  return {
    ...baseFixtures,
    g03: g03Fixtures,
    g03Status: statusFixtures,
    _review: { marker: 'FIXTURE', candidateVersion, sourceSha256, generatedFrom: 'components.examples + closed schemas', productionData: false },
    joyho40: {
      positive: [
        { id: 'document-response', marker: 'FIXTURE', schema: 'DocumentV2', value: documentFixture },
        { id: 'reassign-request', marker: 'FIXTURE', schema: 'ReassignRequestV2', value: { assigneeUserId: null, reason: 'Fixture reassignment' } },
        { id: 'task-dependency-add-request', marker: 'FIXTURE', schema: 'TaskDependencyAddRequestV2', value: { dependsOnTaskId: '55555555-5555-4555-8555-555555555555' } },
        { id: 'document-rendered-file-tuple', marker: 'FIXTURE', schema: 'DocumentRenderedFileReferenceV2', value: documentFile },
        { id: 'delivery-milestone-file-tuple', marker: 'FIXTURE', schema: 'DeliveryEvidenceV2', value: { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', targetType: 'MILESTONE', targetId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', file: deliveryMilestoneFile } },
        { id: 'task-comment-file-tuple', marker: 'FIXTURE', schema: 'TaskCommentFileReferenceV2', value: taskCommentFile },
        { id: 'task-dependency-visible', marker: 'FIXTURE', schema: 'TaskDependencyV2', value: { visibility: 'VISIBLE', taskId: '55555555-5555-4555-8555-555555555555', title: 'Visible prerequisite', status: 'TODO', blocking: true } },
        { id: 'task-dependency-redacted', marker: 'FIXTURE', schema: 'TaskDependencyV2', value: { visibility: 'REDACTED', blocking: true } },
        { id: 'task-create-manual-action', marker: 'FIXTURE', schema: 'TaskCreateRequestV2', value: { taskType: 'FOLLOW_UP', title: 'Manual fixture task', priority: 'MEDIUM', ownerGroupId: '66666666-6666-4666-8666-666666666666', completionMode: 'MANUAL_ACTION' } },
        { id: 'task-activity-empty-page', marker: 'FIXTURE', schema: 'ActivityPageV2', value: { data: [], page: { nextCursor: null, hasNext: false } } },
        { id: 'task-comment-authoritative-response', marker: 'FIXTURE', schema: 'TaskCommentV2', value: { id: '77777777-7777-4777-8777-777777777777', taskId: '55555555-5555-4555-8555-555555555555', body: 'Fixture comment', author: { visibility: 'REDACTED', id: null, label: null }, attachments: [taskCommentFile], createdAt: '2026-11-21T08:00:00Z', version: 2 } },
        { id: 'workbench-capability-omission', marker: 'FIXTURE', schema: 'WorkbenchSummaryV2', value: workbenchBase },
        { id: 'workbench-authorized-empty-sections', marker: 'FIXTURE', schema: 'WorkbenchSummaryV2', value: { ...workbenchBase, documents: { reviewPending: emptyBucket(), renderFailed: emptyBucket(), recentlyIssued: emptyBucket() }, deliveries: { blocked: emptyBucket(), milestonesDue: emptyBucket(), openExceptions: emptyBucket() }, tasks: { today: emptyBucket(), upcoming: emptyBucket(), overdue: emptyBucket(), unassigned: emptyBucket() } } },
        { id: 'grantable-catalog-item-allowed', marker: 'FIXTURE', schema: 'GrantableCatalogItemV2', value: { id: 'sales-manager', label: 'Sales manager', grantable: true, denialReason: null } },
        { id: 'grantable-catalog-item-denied', marker: 'FIXTURE', schema: 'GrantableCatalogItemV2', value: { id: 'system-admin', label: 'System administrator', grantable: false, denialReason: 'SYSTEM_MANAGED' } },
      ],
      negative: [
        { id: 'document-unknown-property', marker: 'FIXTURE', schema: 'DocumentV2', value: { ...documentFixture, clientOnly: true }, reason: 'closed DTO rejects unknown properties' },
        { id: 'reassign-missing-reason', marker: 'FIXTURE', schema: 'ReassignRequestV2', value: { assigneeUserId: null }, reason: 'reason is required' },
        { id: 'document-file-purpose-mismatch', marker: 'FIXTURE', schema: 'DocumentRenderedFileReferenceV2', value: { ...documentFile, purpose: 'COMMENT_ATTACHMENT' }, reason: 'Document response fixes DOCUMENT/RENDERED_OUTPUT' },
        { id: 'delivery-target-purpose-mismatch', marker: 'FIXTURE', schema: 'DeliveryEvidenceV2', value: { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', targetType: 'MILESTONE', targetId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', file: { ...deliveryMilestoneFile, purpose: 'EXCEPTION_EVIDENCE' } }, reason: 'MILESTONE target fixes MILESTONE_EVIDENCE purpose' },
        { id: 'task-comment-file-tuple-mismatch', marker: 'FIXTURE', schema: 'TaskCommentFileReferenceV2', value: { ...taskCommentFile, resourceType: 'DOCUMENT', purpose: 'RENDERED_OUTPUT' }, reason: 'Task comment response fixes TASK/COMMENT_ATTACHMENT' },
        { id: 'task-dependency-redacted-leaks-id', marker: 'FIXTURE', schema: 'TaskDependencyV2', value: { visibility: 'REDACTED', blocking: true, taskId: '55555555-5555-4555-8555-555555555555' }, reason: 'REDACTED dependency forbids task identity and state fields' },
        { id: 'task-create-dependency-bypass', marker: 'FIXTURE', schema: 'TaskCreateRequestV2', value: { taskType: 'FOLLOW_UP', title: 'Bypass attempt', priority: 'MEDIUM', ownerGroupId: '66666666-6666-4666-8666-666666666666', completionMode: 'MANUAL_ACTION', dependencyIds: ['55555555-5555-4555-8555-555555555555'] }, reason: 'dependency edges require task.dependency through addTaskDependencyV2' },
        { id: 'grantable-true-with-denial', marker: 'FIXTURE', schema: 'GrantableCatalogItemV2', value: { id: 'sales-manager', label: 'Sales manager', grantable: true, denialReason: 'OUTSIDE_ACTOR_SCOPE' }, reason: 'grantable=true requires denialReason=null' },
        { id: 'grantable-false-without-denial', marker: 'FIXTURE', schema: 'GrantableCatalogItemV2', value: { id: 'system-admin', label: 'System administrator', grantable: false, denialReason: null }, reason: 'grantable=false requires a closed denialReason' },
      ],
    },
  };
}

function buildHeaderMatrix(definitions, sourceSha256, candidateVersion) {
  return {
    candidateVersion, sourceSha256,
    etagPattern: '^"v[1-9][0-9]*"$',
    rules: { staleIfMatch: '412_PRECONDITION_FAILED_ONLY', conflict409: ['STATE', 'DEPENDENCY', 'UNIQUE', 'DOWNSTREAM_FACT', 'FILE_NOT_READY', 'IDEMPOTENCY_KEY_REUSED'], validation400: 'meta.kind=VALIDATION + meta.violations[]', business422: 'meta.kind=BUSINESS_RULE + meta.violations[]' },
    operations: Object.fromEntries(definitions.map((definition) => [definition.operationId, {
      method: definition.method.toUpperCase(), path: definition.path,
      request: { csrf: definition.method !== 'get', idempotencyKey: definition.method !== 'get', ifMatch: definition.ifMatch === true },
      success: { status: definition.success.status, ...(definition.locationTemplate === undefined ? {} : { locationTemplate: definition.locationTemplate }), required: ['X-Request-ID', 'Cache-Control:no-store', ...(['resource', 'created', 'updated'].includes(definition.success.kind) ? ['ETag'] : []), ...(definition.success.kind === 'created' ? ['Location'] : [])], optional: definition.method === 'get' ? [] : ['Idempotent-Replay:true'] },
      ...(definition.notFoundResponse === 'Problem404Mutation' ? { error404: { responseRef: '#/components/responses/Problem404Mutation', schema: 'Problem404', required: ['X-Request-ID', 'Cache-Control:no-store'], optional: ['Idempotent-Replay:true'], forbidden: ['ETag', 'Location', 'Content-Location', 'Retry-After'] } } : {}),
      command202: definition.async ? { required: ['X-Request-ID', 'Cache-Control:no-store', 'Content-Location:/api/v2/commands/status', 'Retry-After'], recoveryHeader: `X-Command-Operation:${definition.operationId}` } : null,
    }])),
  };
}

function buildConsumerInventory(definitions, contractSelections, sourceSha256, candidateVersion) {
  const mutations = definitions.filter((definition) => definition.method !== 'get');
  return {
    readOnly: true, candidateVersion, sourceSha256, fixtureMarker: 'FIXTURE',
    operationResponseAdditions: { createTaskV2: { '404': { responseRef: '#/components/responses/Problem404Mutation', schema: 'Problem404', hiddenTargetCode: 'RESOURCE_NOT_FOUND', retryable: false, successLocatorHeaders: 'FORBIDDEN' } } },
    routing: { identityManagementWrites: '/api/v1', auditReads: '/api/v1/audit-events', v2IdentityReads: ['/api/v2/organizations/current/tree', '/api/v2/organizations/{organizationId}/users', '/api/v2/organizations/{organizationId}/grantable-access'], fallback: 'FORBIDDEN' },
    commandRecovery: { statusHref: '/api/v2/commands/status', operationHeader: 'X-Command-Operation', successRefetchFailureDoesNotChangeCommandOutcome: true },
    contractSelections,
    correlation: { operationIds: definitions.map((definition) => definition.operationId), mutationOperationIds: mutations.map((definition) => definition.operationId) },
    operations: Object.fromEntries(definitions.map((definition) => [definition.operationId, { method: definition.method.toUpperCase(), path: definition.path, requiredPermission: definition.permission, resourceCapability: definition.capability ?? null, responseSchema: definition.success.schema, ...(definition.locationTemplate === undefined ? {} : { locationTemplate: definition.locationTemplate }) }])),
    mutationEffects: Object.fromEntries(mutations.map((definition) => [definition.operationId, { authoritativeStatus: definition.success.status, authoritativeSchema: definition.success.schema, resultResourceType: definition.success.resourceType, resultHrefPattern: definition.success.resultHrefPattern, invalidateFamilies: definition.effects, refetchFailurePolicy: 'COMMAND_REMAINS_SUCCEEDED' }])),
  };
}

function buildApprovedDiff(previous, next, definitions, metadata) {
  const previousIds = operationIds(previous);
  const nextIds = operationIds(next);
  return {
    g03ChangeProposal: { status: 'PENDING_INDEPENDENT_ACCEPTANCE', previousCandidateVersion: '2.2.2-review', changes: [{ artifact: 'document.json', representation: 'INTERNAL_REFS', fullExpansion: 'EQUIVALENT' }, { artifacts: ['client.ts', 'client.mjs'], guard: 'getCommandStatusV2_HTTP_200_ONLY' }], wireChanged: false, responsesChanged: false, componentsChanged: false, permissionsChanged: false, commandRecoveryUnionChanged: false, operationMetadataChanged: false, allowedOpenapiInfoChanges: ['version'] },
    from: { version: metadata.baseVersion, status: previous.info['x-contract-status'], openapiSha256: expected.baseOpenapi },
    to: { version: metadata.candidateVersion, status: 'LOCAL_REVIEW_DRAFT' },
    oldOperationCount: previousIds.length, newOperationCount: nextIds.length,
    preservedOperationIds: previousIds,
    addedOperationIds: definitions.map((definition) => definition.operationId), removedOperationIds: previousIds.filter((id) => !nextIds.includes(id)),
    additivePaths: [...new Set(definitions.map((definition) => definition.path))].sort(),
    additiveSchemas: Object.keys(overlay.schemas).sort(), additiveParameters: Object.keys(overlay.parameters).sort(),
    enumExpansions: { CommandOperationIdV2: definitions.filter((definition) => definition.method !== 'get').map((definition) => definition.operationId), CommandResourceV2: ['DOCUMENT', 'DOCUMENT_VERSION', 'DELIVERY', 'TASK', 'TASK_COMMENT'] },
    approvedSemanticClarifications: ['New JOYHO-40 mutations use 412 only for stale If-Match; their 409 excludes version conflict.', 'New validation Problems use typed meta.violations[].', 'Identity management writes and Audit remain explicitly v1; there is no fallback.', 'The candidate removes null-valued pseudo-keys created when the 2.1.1 flow-style Problem500Mutation description was parsed; headers, body and runtime semantics are unchanged.'],
    compatibilityAssertions: { existingOperationDeleted: false, existingOperationRenamed: false, existingRequiredParameterTightened: false, existingResponseSemanticsChanged: false, v1Modified: false, baseV2Modified: false },
    implementationImpact: 'CONTRACT_ONLY_NOT_IMPLEMENTED', migrationImpact: 'DESIGN_ONLY_NOT_EXECUTED', stage8Status: 'ACCEPTED_LOCAL_BUSINESS_BASELINE',
  };
}

function sanitizeParsedResponseObjects(target) {
  const allowed = new Set(['$ref', 'summary', 'description', 'headers', 'content', 'links']);
  for (const response of Object.values(target.components?.responses ?? {})) {
    if (typeof response !== 'object' || response === null || Array.isArray(response)) continue;
    for (const [key, value] of Object.entries(response)) {
      if (!allowed.has(key) && value === null) delete response[key];
    }
  }
}

function assertCatalog(definitions) {
  if (definitions.length !== 54) throw new Error(`Expected 54 JOYHO-40 operations, received ${definitions.length}.`);
  const ids = new Set();
  const routes = new Set();
  for (const definition of definitions) {
    if (definition.locationTemplate !== undefined && (definition.operationId !== 'createTaskV2' || definition.locationTemplate !== '/api/v2/tasks/{id}')) throw new Error('G03-L permits only createTaskV2 -> /api/v2/tasks/{id}.');
    if (definition.operationId === 'createTaskV2' && definition.locationTemplate !== '/api/v2/tasks/{id}') throw new Error('G03-L requires the exact createTaskV2 Location template.');
    if (definition.notFoundResponse !== undefined && (definition.operationId !== 'createTaskV2' || definition.notFoundResponse !== 'Problem404Mutation')) throw new Error('G03-C permits only createTaskV2 -> existing Problem404Mutation.');
    if (!definition.operationId.endsWith('V2')) throw new Error(`v2 operationId must end in V2: ${definition.operationId}.`);
    if (ids.has(definition.operationId)) throw new Error(`Duplicate operationId ${definition.operationId}.`);
    ids.add(definition.operationId);
    const route = `${definition.method} ${definition.path}`;
    if (routes.has(route)) throw new Error(`Duplicate route ${route}.`);
    routes.add(route);
    if (definition.method !== 'get' && (!definition.async || definition.success.resourceType === undefined || definition.effects?.length === 0)) throw new Error(`Mutation inventory is incomplete for ${definition.operationId}.`);
  }
}

function operationIds(value) {
  return Object.values(value.paths).flatMap((path) => Object.entries(path).filter(([method]) => ['get', 'post', 'put', 'patch', 'delete'].includes(method)).map(([, operation]) => operation.operationId));
}

async function writeJson(path, value) { await writeFile(path, JSON.stringify(value, null, 2) + '\n'); }
function sha256(value) { return createHash('sha256').update(value).digest('hex'); }
function assertDigest(name, bytes, digest) { const actual = sha256(bytes); if (actual !== digest) throw new Error(`${name} digest mismatch: expected ${digest}, received ${actual}.`); }
function upperFirst(value) { return value[0].toUpperCase() + value.slice(1); }

async function protectedIdentities() {
  const baselineRevision = '6531fb70544f7119feea7f1c4110f3f9facef2b6';
  const rows = (await execFileAsync('git', ['ls-tree', '-r', '-z', baselineRevision, '--', 'packages/contracts/openapi'], { cwd: root, maxBuffer: 1024 * 1024 })).stdout.split('\0').filter(Boolean);
  const files = {};
  for (const row of rows) {
    const [identity, path] = row.split('\t');
    const oid = identity.split(' ')[2];
    const bytes = await readFile(resolve(root, path));
    const actualOid = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if (actualOid !== oid) throw new Error(`Protected file differs from immutable baseline: ${path}`);
    files[path] = { gitBlobOid: oid, sha256: sha256(bytes), byteLength: bytes.length };
  }
  return { baselineRevision, scope: 'EVERY_PRE_EXISTING_TRACKED_OPENAPI_FILE', files };
}
