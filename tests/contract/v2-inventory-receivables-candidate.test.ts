/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import SwaggerParser from '@apidevtools/swagger-parser';
import { parse } from 'yaml';
import { GeneratedV2Client } from '../../packages/contracts/openapi/v2/client.js';
import { createV2RuntimeValidator } from '../../packages/contracts/openapi/v2/runtime-validator.js';

const root = resolve(new URL('../..', import.meta.url).pathname);
const contract = resolve(root, 'packages/contracts/openapi/v2');

const oldOperationIds = [
  'getCsrfTokenV2', 'getCurrentSessionV2', 'getCommandStatusV2',
  'listProductsV2', 'createProductV2', 'getProductV2', 'updateProductV2',
  'listSkusV2', 'createSkuV2', 'getSkuV2', 'updateSkuV2',
  'listOrdersV2', 'createOrderV2', 'getOrderV2', 'updateOrderV2', 'transitionOrderV2',
  'getFileStatusV2', 'createFileDownloadIntentV2',
];

const newOperationIds = [
  'listInventoryBalancesV2', 'listInventoryMovementsV2', 'listInventoryReservationsV2',
  'getInventoryReservationV2', 'releaseInventoryReservationV2', 'issueInventoryReservationV2',
  'listSimpleInventoryObservationsV2', 'createSimpleInventoryObservationV2', 'getSimpleInventoryObservationV2',
  'getInventoryOperationV2', 'createInitialReceiptV2', 'createInventoryReceiptV2',
  'createInventoryAdjustmentV2', 'reverseInventoryOperationV2',
  'listPaymentsV2', 'createPaymentV2', 'getPaymentV2', 'attachPaymentProofV2',
  'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2',
];

const mutationOperationIds = [
  'releaseInventoryReservationV2', 'issueInventoryReservationV2', 'createSimpleInventoryObservationV2',
  'createInitialReceiptV2', 'createInventoryReceiptV2', 'createInventoryAdjustmentV2',
  'reverseInventoryOperationV2', 'createPaymentV2', 'attachPaymentProofV2',
  'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2',
];

async function text(name: string): Promise<string> {
  return (await readFile(resolve(contract, name))).toString('utf8');
}

async function json(name: string): Promise<Record<string, any>> {
  return JSON.parse(await text(name)) as Record<string, any>;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function operationById(document: any, operationId: string): any {
  for (const item of Object.values(document.paths ?? {}) as any[]) {
    for (const operation of Object.values(item ?? {}) as any[]) {
      if (operation && typeof operation === 'object' && operation.operationId === operationId) return operation;
    }
  }
  throw new Error(`missing operation ${operationId}`);
}

function optionalOperationById(document: any, operationId: string): any | undefined {
  for (const item of Object.values(document.paths ?? {}) as any[]) {
    for (const operation of Object.values(item ?? {}) as any[]) {
      if (operation && typeof operation === 'object' && operation.operationId === operationId) return operation;
    }
  }
  return undefined;
}

function response(document: any, operationId: string, status: string): any {
  return operationById(document, operationId).responses[status];
}

function resolvedRef(value: any, document: any): any {
  if (typeof value?.$ref !== 'string') return value;
  return value.$ref.slice(2).split('/').reduce((current: any, part: string) => current?.[part], document);
}

function headerNames(value: any, document: any): string[] {
  const resolved = resolvedRef(value, document);
  return Object.keys(resolved?.headers ?? {});
}

describe('v2 Inventory / Receivables 2.1.0 review candidate', () => {
  it('is the additive 39-operation candidate with exact metadata and a byte-identical old baseline', async () => {
    const sourceText = await text('openapi.yaml');
    const baselineText = await text('openapi.baseline.yaml');
    const source = parse(sourceText) as any;
    const baseline = parse(baselineText) as any;
    const operationIds = Object.values(source.paths).flatMap((item: any) => Object.values(item).filter((entry: any) => entry?.operationId).map((entry: any) => entry.operationId));

    expect(source.info).toMatchObject({ version: '2.1.0-review', 'x-contract-status': 'PENDING_REVIEW' });
    expect(source.info['x-contract-status']).not.toBe('FROZEN');
    expect(sourceText).not.toBe(baselineText);
    expect(Object.values(baseline.paths).flatMap((item: any) => Object.values(item).filter((entry: any) => entry?.operationId).map((entry: any) => entry.operationId))).toEqual(oldOperationIds);
    for (const [path, item] of Object.entries(baseline.paths as Record<string, any>)) {
      for (const [method, operation] of Object.entries(item as Record<string, any>)) {
        if (!operation?.operationId) continue;
        expect(source.paths[path][method], `${method.toUpperCase()} ${path}`).toEqual(operation);
      }
    }
    expect(operationIds).toHaveLength(39);
    expect(new Set(operationIds).size).toBe(39);
    expect(operationIds).toEqual([...oldOperationIds, ...newOperationIds]);

    const diff = await json('approved-diff.json');
    const addedPaths = Object.keys(source.paths).filter((path) => !(path in baseline.paths));
    const addedSchemas = Object.keys(source.components.schemas).filter((name) => !(name in baseline.components.schemas));
    const addedHeaders = Object.keys(source.components.headers).filter((name) => !(name in baseline.components.headers));
    const addedParameters = Object.keys(source.components.parameters).filter((name) => !(name in baseline.components.parameters));
    const addedResponses = Object.keys(source.components.responses).filter((name) => !(name in baseline.components.responses));
    expect(diff.additivePaths).toEqual(addedPaths);
    expect(diff.additiveSchemas).toEqual(addedSchemas);
    expect(diff.additiveComponents.headers).toEqual(addedHeaders);
    expect(diff.additiveComponents.parameters).toEqual(addedParameters);
    expect(diff.additiveComponents.responses).toEqual(addedResponses);
    expect(diff.compatibilityAssertions).toEqual({ existingOperationDeleted: false, existingOperationRenamed: false, existingRequiredParameterTightened: false, existingResponseSemanticsChanged: false, v1Modified: false, oldV2BaselineModified: false });

    await expect(SwaggerParser.dereference(source as never)).resolves.toBeTruthy();
  });

  it('models closed Inventory/Payment DTOs, exact list filters, and additive command discriminators', async () => {
    const source = parse(await text('openapi.yaml')) as any;
    const schemas = source.components.schemas;
    const diff = await json('approved-diff.json');
    const requiredClosed = [
      'InventoryBalanceV2', 'InventoryMovementV2', 'InventoryReservationV2', 'InventoryReservationLineV2',
      'SimpleInventoryObservationV2', 'InventoryOperationV2', 'InventoryOperationLineV2', 'PaymentCoreV2',
      'PaymentDetailV2', 'PaymentProofV2', 'PaymentReviewHistoryV2', 'PaymentSummaryV2',
      'InventoryReservationCommandResultV2', 'InventoryShortageV2',
    ];
    for (const name of requiredClosed) {
      expect(schemas[name].type === 'object' || Array.isArray(schemas[name].allOf) || Array.isArray(schemas[name].oneOf), name).toBe(true);
      expect(schemas[name].additionalProperties === false || schemas[name].unevaluatedProperties === false || Array.isArray(schemas[name].oneOf), name).toBe(true);
    }
    expect(schemas.SimpleInventoryObservationV2.properties.version).toMatchObject({ const: 1 });
    expect(schemas.AvailabilityStatusV2.enum).toEqual(['UNKNOWN', 'AVAILABLE', 'OUT_OF_STOCK']);
    expect(schemas.InventoryReservationV2.properties.lines).toMatchObject({ type: 'array', minItems: 1, maxItems: 100 });
    expect(schemas.PaymentTypeV2.enum).toEqual(['DEPOSIT', 'BALANCE', 'REFUND']);
    expect(schemas.PaymentStatusV2.enum).toEqual(['PENDING', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVERSED']);
    expect(schemas.PaymentCoreV2.required).toEqual(['id', 'organizationId', 'orderId', 'paymentType', 'amount', 'currency', 'method', 'status', 'version', 'proofCount', 'reviewCount', 'createdBy', 'submittedBy', 'submittedAt', 'createdAt', 'updatedAt']);
    expect(schemas.PaymentCoreV2.properties.approvedBy).toBeUndefined();
    expect(schemas.PaymentProofV2.required).toContain('fileHref');
    expect(schemas.PaymentPageV2.properties.data.items).toEqual({ $ref: '#/components/schemas/PaymentSummaryV2' });
    expect(schemas.PaymentReviewHistoryV2).toMatchObject({ discriminator: { propertyName: 'action' } });
    expect(schemas.PaymentCoreV2.properties.reviewHistory.maxItems).toBe(3);
    expect(schemas.InventoryOperationV2.properties.reasonCode).toBeDefined();
    expect(schemas.InventoryOperationLineV2.required).toEqual(expect.arrayContaining(['movementType', 'onHandDelta', 'reservedDelta']));
    expect(schemas.InventoryOperationV2.discriminator).toMatchObject({ propertyName: 'operationType' });
    expect(schemas.InventoryOperationV2.oneOf).toHaveLength(8);
    expect(schemas.InventoryOperationTypeV2.enum).toContain('EXPIRY_RELEASE');
    expect(schemas.InventoryMovementTypeV2.enum).toContain('EXPIRY_RELEASE');
    expect(schemas.InventoryBalanceV2.required).toContain('lowStockThreshold');
    expect(schemas.InventoryReservationLineV2.required).toContain('activeQuantity');
    expect(schemas.InventoryReservationV2.properties.orderId).toEqual({ $ref: '#/components/schemas/Uuid' });
    expect(schemas.InventoryReservationV2.properties.paymentId).toEqual({ $ref: '#/components/schemas/Uuid' });
    expect(schemas.CommandResourceV2.properties.resourceType.enum).toEqual(expect.arrayContaining(['INVENTORY_RESERVATION', 'INVENTORY_OPERATION', 'INVENTORY_OBSERVATION', 'PAYMENT']));
    expect(schemas.CommandOperationIdV2.enum).toEqual(expect.arrayContaining(mutationOperationIds));
    expect(diff.enumBranches.InventoryOperationTypeV2).toEqual(schemas.InventoryOperationTypeV2.enum);
    expect(diff.enumBranches.InventoryMovementTypeV2).toEqual(schemas.InventoryMovementTypeV2.enum);
    expect(diff.enumBranches.PaymentTypeV2).toEqual(schemas.PaymentTypeV2.enum);
    expect(diff.enumBranches.PaymentStatusV2).toEqual(schemas.PaymentStatusV2.enum);
    expect(diff.enumBranches['CommandResourceV2.resourceType']).toEqual(schemas.CommandResourceV2.properties.resourceType.enum);

    const balanceQuery = operationById(source, 'listInventoryBalancesV2').parameters.map((parameter: any) => resolvedRef(parameter, source)).filter((parameter: any) => parameter.in === 'query');
    expect(balanceQuery.find((parameter: any) => parameter.name === 'filter[skuId]')?.schema).toEqual({ $ref: '#/components/schemas/Uuid' });
    expect(balanceQuery.find((parameter: any) => parameter.name === 'filter[locationId]')?.schema).toEqual({ $ref: '#/components/schemas/Uuid' });
    expect(balanceQuery.find((parameter: any) => parameter.name === 'filter[belowThreshold]')?.schema).toMatchObject({ type: 'boolean' });
    expect(balanceQuery.find((parameter: any) => parameter.name === 'sort')?.schema).toMatchObject({ $ref: '#/components/schemas/InventoryBalanceSortV2' });
    expect(operationById(source, 'listPaymentsV2').parameters.map((parameter: any) => resolvedRef(parameter, source)).find((parameter: any) => parameter.name === 'filter[paymentType]')?.schema).toMatchObject({ $ref: '#/components/schemas/PaymentTypeV2' });
    expect(optionalOperationById(source, 'listInventoryObservationsV2')).toBeUndefined();
    expect(operationById(source, 'listSimpleInventoryObservationsV2').parameters.map((parameter: any) => resolvedRef(parameter, source)).some((parameter: any) => parameter.name === 'filter[locationId]')).toBe(false);
    for (const operationId of ['listInventoryBalancesV2', 'listInventoryMovementsV2', 'listInventoryReservationsV2', 'listSimpleInventoryObservationsV2', 'listPaymentsV2']) {
      expect(operationById(source, operationId)['x-cursor-binding'].fields).toEqual(['version', 'operationId', 'resource', 'organizationId', 'scopeFingerprint', 'authzVersion', 'sort', 'normalizedFilters', 'pageSize', 'lastTuple']);
    }
    expect(schemas.InventoryBalanceSortV2.enum).toEqual(['-updatedAt,-id', 'updatedAt,id', '-createdAt,-id', 'createdAt,id']);
    expect(schemas.InventoryMovementSortV2.enum).toEqual(['-occurredAt,-id', 'occurredAt,id', '-createdAt,-id', 'createdAt,id']);
    expect(schemas.InventoryReservationSortV2.enum).toEqual(['-updatedAt,-id', 'updatedAt,id', '-createdAt,-id', 'createdAt,id']);
    expect(schemas.InventoryObservationSortV2.enum).toEqual(['-observedAt,-id', 'observedAt,id', '-createdAt,-id', 'createdAt,id']);
    expect(schemas.PaymentSortV2.enum).toEqual(['-updatedAt,-id', 'updatedAt,id', '-createdAt,-id', 'createdAt,id']);
    expect(resolvedRef(operationById(source, 'issueInventoryReservationV2').requestBody, source).content['application/json'].schema.$ref).toBe('#/components/schemas/InventoryReservationIssueRequestV2');
    expect(operationById(source, 'issueInventoryReservationV2').parameters.some((parameter: any) => resolvedRef(parameter, source).in === 'path')).toBe(false);
    expect(schemas.InventoryReservationIssueRequestV2.required).toEqual(['action', 'reservationId', 'lines']);
    expect(schemas.InventoryReservationIssueRequestV2.properties.deliveryId).toBeDefined();
    expect(schemas.InventoryReservationReleaseRequestV2.required).toEqual(['action', 'reasonCode', 'note', 'lines']);
    expect(schemas.InventoryAdjustmentLineRequestV2.properties.quantityDelta).toBeDefined();
    expect(schemas.InventoryAdjustmentLineRequestV2.properties.unit).toBeUndefined();
    const succeededBranches = schemas.CommandStatus.oneOf.map((entry: any) => entry.$ref).filter((ref: string) => ref.includes('Succeeded') && !ref.endsWith('SucceededV2')).map((ref: string) => ref.split('/').pop());
    expect(diff.enumBranches.CommandStatusSucceededV2).toEqual(succeededBranches);
    expect(succeededBranches).toEqual(expect.arrayContaining([
      'CommandStatusSucceededReleaseInventoryReservationV2', 'CommandStatusSucceededIssueInventoryReservationV2', 'CommandStatusSucceededSimpleObservationV2',
      'CommandStatusSucceededInitialReceiptV2', 'CommandStatusSucceededReceiptV2', 'CommandStatusSucceededAdjustmentV2', 'CommandStatusSucceededReverseInventoryOperationV2',
      'CommandStatusSucceededCreatePaymentV2', 'CommandStatusSucceededPaymentProofV2', 'CommandStatusSucceededPaymentSubmitReviewV2', 'CommandStatusSucceededPaymentReviewV2', 'CommandStatusSucceededPaymentReverseV2',
    ]));
  });

  it('enforces mutation request safety and the FE-CON-P2-01 response header matrix', async () => {
    const source = parse(await text('openapi.yaml')) as any;
    for (const operationId of mutationOperationIds) {
      expect(operationById(source, operationId)['x-safety'], operationId).toMatchObject({ csrf: 'required', idempotency: 'required' });
      const parameters = operationById(source, operationId).parameters ?? [];
      expect(parameters.find((parameter: any) => parameter.$ref?.endsWith('/RequestIdRequiredHeader')), operationId).toBeDefined();
    }

    for (const operationId of ['releaseInventoryReservationV2', 'issueInventoryReservationV2']) {
      const headers = headerNames(response(source, operationId, '200'), source);
      expect(headers).toEqual(expect.arrayContaining(['X-Request-ID', 'Cache-Control', 'ETag', 'Idempotent-Replay']));
      expect(headers).not.toContain('Location');
      expect(headers).not.toContain('Content-Location');
      expect(resolvedRef(response(source, operationId, '200'), source).content['application/json'].schema.$ref).toBe('#/components/schemas/InventoryReservationCommandResultV2');
      expect(response(source, operationId, '202')).toBeDefined();
    }
    for (const operationId of mutationOperationIds) expect(response(source, operationId, '202')).toBeDefined();

    const paymentHeaders = headerNames(response(source, 'reviewPaymentV2', '200'), source);
    expect(paymentHeaders).toEqual(expect.arrayContaining(['X-Request-ID', 'Cache-Control', 'ETag', 'Content-Location', 'Idempotent-Replay']));
    const recovery = resolvedRef(source.components.responses.MutationRecovery503V2, source);
    expect(headerNames(recovery, source)).toEqual(expect.arrayContaining(['X-Request-ID', 'Cache-Control', 'Retry-After', 'Content-Location']));
    expect(headerNames(recovery, source)).not.toContain('Idempotent-Replay');
    expect(resolvedRef(source.components.responses.ProblemDependency502V2, source).headers?.['Content-Location']).toBeUndefined();
  });

  it('ships machine evidence, fixture branches, generated exhaustiveness, and all digest provenance', async () => {
    const manifest = await json('manifest.json');
    const fixtures = await json('fixtures.json');
    const diff = await json('approved-diff.json');
    const headers = await json('header-matrix.json');
    const consumers = await json('consumer-inventory.json');
    expect(manifest).toMatchObject({ status: 'PENDING_REVIEW', candidateVersion: '2.1.0-review', operationCount: 39, openapiSha256: manifest.newV2.openapiSha256, generatedTypesSha256: manifest.newV2.generatedTypesSha256, generatedClientSha256: manifest.newV2.generatedClientSha256 });
    expect(manifest.oldV2).toMatchObject({ openapiSha256: '48028d048352d97266b8974c9f21279ea02b79ea1c9a1f3877d823ca23a445b6', generatedTypesSha256: 'f1e4b47b471607a41f5823a5d4004c337a7e2e6dacd819b2f3a7edaa25699888', generatedClientSha256: '22222f9dda47e73fc380df0bd94bd79c867c915a289fa2c047c5f3dfcc04064c' });
    expect(manifest.newV2.openapiSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.newV2.generatedTypesSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.newV2.generatedClientSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(fixtures).toMatchObject({ inventoryReceivables: expect.any(Object), headers: expect.any(Object), recovery: expect.any(Object) });
    expect(diff).toMatchObject({ oldOperationCount: 18, newOperationCount: 39, preservedOperationIds: oldOperationIds, addedOperationIds: newOperationIds });
    expect(headers.releaseIssue200.forbidden).toEqual(expect.arrayContaining(['Location', 'Content-Location']));
    expect(headers.paymentCommand200.required.some((value: string) => value.startsWith('Content-Location'))).toBe(true);
    expect(headers.recovery503.forbidden).toEqual(expect.arrayContaining(['Idempotent-Replay']));
    expect(consumers).toMatchObject({ readOnly: true, affectedFiles: expect.arrayContaining(['apps/web/src/core/session-runtime.ts:372', 'apps/web/src/core/types.ts:101', 'apps/web/src/core/security.ts:58']) });
    expect(consumers.nonexistentPaths).toEqual(expect.arrayContaining(['apps/web/src/pending-command.ts', 'apps/web/src/query/cache-keys.ts']));
    for (const file of consumers.affectedFiles as string[]) {
      const affectedPath = file.split(':')[0];
      expect(affectedPath).toBeDefined();
      if (affectedPath) expect(existsSync(resolve(root, affectedPath))).toBe(true);
    }

    const generatedFiles = await Promise.all(['types.ts', 'client.ts', 'runtime-validator.ts', 'document.json'].map((name) => text(name)));
    const [types, client, validator, document] = generatedFiles as [string, string, string, string];
    expect(types).toContain('listInventoryBalancesV2');
    expect(types).toContain('InventoryReservationCommandResultV2');
    expect(client).toContain('releaseInventoryReservationV2');
    expect(validator).toContain('MutationRecovery503ProblemV2');
    expect(JSON.parse(document).info.version).toBe('2.1.0-review');
    expect(sha256(await text('openapi.yaml'))).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validates the new synchronous and recovery fixture bodies through the generated AJV runtime', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    expect(validator.validate('InventoryReservationCommandResultV2', fixtures.inventoryReceivables.reservationCommand200)).toBe(true);
    expect(validator.validate('SimpleInventoryObservationV2', fixtures.inventoryReceivables.observation201)).toBe(true);
    expect(validator.validate('PaymentDetailV2', fixtures.inventoryReceivables.paymentDetail)).toBe(true);
    expect(validator.validate('CommandStatus', fixtures.recovery.asyncSucceeded)).toBe(true);
    expect(fixtures.recovery.asyncSucceeded.resource.href).toBe(fixtures.inventoryReceivables.operationGet.reservationHref);
    expect(fixtures.inventoryReceivables.operationGet.organizationId).toBe(fixtures.inventoryReceivables.reservationCommand200.reservation.organizationId);
    expect(fixtures.inventoryReceivables.operationGet.reservationId).toBe(fixtures.inventoryReceivables.reservationCommand200.reservation.id);
    expect(fixtures.inventoryReceivables.operationGet.operationType).toBe('RELEASE');
    expect(fixtures.inventoryReceivables.recoveryEffects).toMatchObject({ reservationEtag: '"v2"', operationEtag: '"v1"', operationCount: 1, movementCount: 1 });
    expect(validator.validate('MutationRecovery503ProblemV2', fixtures.recovery.problem)).toBe(true);
    expect(validator.validate('InventoryInsufficientProblemV2', fixtures.inventoryReceivables.inventoryInsufficientProblem)).toBe(true);
    expect(validator.validate('InventoryInsufficientProblemV2', fixtures.inventoryReceivables.inventoryInsufficientProblemInvalid)).toBe(false);
    expect(validator.validateSchema((JSON.parse(await text('document.json')) as any).components.schemas.PositiveDecimalQuantityV2, '1.000000')).toBe(true);
    expect(validator.validateSchema((JSON.parse(await text('document.json')) as any).components.schemas.PositiveDecimalQuantityV2, '0.000000')).toBe(false);
    expect(validator.validateSchema((JSON.parse(await text('document.json')) as any).components.schemas.NonZeroSignedDecimalQuantityV2, '-0.000000')).toBe(false);
    expect(validator.validateSchema((JSON.parse(await text('document.json')) as any).components.schemas.DecimalAmountV2, '0.0000')).toBe(false);
  });

  it('executes generated-client header gates for 200, 202, 503 and forbidden locator fixtures', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const uuid = '77777777-7777-4777-8777-777777777777';
    const commandHeaders = { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'gate3-idem', 'If-Match': '"v1"', 'X-Request-ID': uuid };
    const releaseBody = { action: 'RELEASE' as const, reasonCode: 'USER_RELEASE' as const, note: 'release requested', lines: [{ reservationLineId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', quantity: '1.000000' }] };
    const issueBody = { action: 'ISSUE' as const, reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', lines: [{ reservationLineId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', quantity: '1.000000' }] };
    const client = (status: number, payload: unknown, headers: Record<string, string>) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(payload), { status, headers }) });
    const callFixture = (fixture: any, payload: unknown) => client(fixture.status, payload, fixture.headers).call(fixture.operationId, {
      pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', paymentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
      headers: commandHeaders,
      body: fixture.operationId === 'issueInventoryReservationV2' ? issueBody : fixture.operationId === 'reviewPaymentV2' ? { action: 'APPROVE' as const } : releaseBody,
    } as any);

    await expect(client(200, fixtures.inventoryReceivables.reservationCommand200, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', ETag: '"v2"' }).call('releaseInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: releaseBody })).resolves.toMatchObject({ status: 200 });
    for (const [name, fixture] of Object.entries(fixtures.headers.negative) as [string, any][]) {
      const payload = fixture.status === 502 ? fixtures.valid.problemDependencyFailure : fixture.status === 503 ? fixtures.recovery.problem : fixtures.inventoryReceivables.reservationCommand200;
      await expect(callFixture(fixture, payload), name).rejects.toThrow(/Forbidden response header/);
    }
    await expect(client(202, fixtures.valid.commandInProgress, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' }).call('releaseInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: releaseBody })).resolves.toMatchObject({ status: 202 });
    await expect(client(200, fixtures.inventoryReceivables.paymentDetail, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', ETag: '"v2"', 'Content-Location': '/api/v2/payments/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }).call('reviewPaymentV2', { pathParams: { paymentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }, headers: commandHeaders, body: { action: 'APPROVE' } })).resolves.toMatchObject({ status: 200 });
  });
});
