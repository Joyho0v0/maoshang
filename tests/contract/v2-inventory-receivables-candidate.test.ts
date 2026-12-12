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

describe('v2 Inventory / Receivables 2.1.1 Payment 404 erratum frozen artifact', () => {
  it('is the additive 39-operation frozen artifact with exact metadata and a byte-identical old baseline', async () => {
    const sourceText = await text('openapi.yaml');
    const baselineText = await text('openapi.baseline.yaml');
    const source = parse(sourceText) as any;
    const baseline = parse(baselineText) as any;
    const operationIds = Object.values(source.paths).flatMap((item: any) => Object.values(item).filter((entry: any) => entry?.operationId).map((entry: any) => entry.operationId));

    expect(source.info).toMatchObject({ version: '2.1.1-review', 'x-contract-status': 'FROZEN' });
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
    expect(diff.from).toMatchObject({ version: '2.1.0-review', status: 'FROZEN', openapiSha256: '47d8bda9c8e364a61672a01b3db36c6b7a38c110d0a543edb73f591d65256eb7' });
    expect(diff.to).toEqual({ version: '2.1.1-review', status: 'FROZEN' });
    expect(diff.additivePaths).toEqual([]);
    expect(diff.additiveSchemas).toEqual([]);
    expect(diff.additiveComponents).toEqual({ headers: [], parameters: [], responses: [] });
    expect(diff.responseErrata).toEqual([{ operationId: 'createPaymentV2', path: '/payments', status: '404', response: 'Problem404Mutation' }]);
    expect(response(source, 'createPaymentV2', '404')).toEqual({ $ref: '#/components/responses/Problem404Mutation' });
    expect(Object.keys(operationById(source, 'createPaymentV2').responses).sort()).toEqual(['201', '202', '400', '401', '403', '404', '409', '429', '500', '502', '503'].sort());
    const nonTargetCandidate = JSON.parse(JSON.stringify(source));
    for (const key of ['title', 'version', 'description', 'x-contract-status']) delete nonTargetCandidate.info[key];
    delete nonTargetCandidate.paths['/payments'].post.responses['404'];
    expect(sha256(JSON.stringify(nonTargetCandidate))).toBe('fc9168f8d9d28d1fde96d869e674946b6b012a4f2cbafba6f702b9e12840840e');
    expect(diff.compatibilityAssertions).toEqual({ existingOperationDeleted: false, existingOperationRenamed: false, existingRequiredParameterTightened: false, existingResponseSemanticsChanged: false, v1Modified: false, oldV2BaselineModified: false });

    await expect(SwaggerParser.dereference(source as never)).resolves.toBeTruthy();
  });

  it('models closed Inventory/Payment DTOs, exact list filters, and additive command discriminators', async () => {
    const source = parse(await text('openapi.yaml')) as any;
    const schemas = source.components.schemas;
    const diff = await json('approved-diff.json');
    const requiredClosed = [
      'InventoryBalanceV2', 'InventoryMovementV2', 'InventoryReservationV2', 'InventoryReservationLineV2',
      'SimpleInventoryObservationV2', 'InventoryOperationV2', 'InventoryOperationLineV2',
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
    expect(schemas.PaymentCoreV2.properties.proofs).toBeUndefined();
    expect(schemas.PaymentCoreV2.properties.reviewHistory).toBeUndefined();
    expect(schemas.PaymentCoreV2.properties.summary).toBeUndefined();
    expect(schemas.PaymentSummaryV2.unevaluatedProperties).toBe(false);
    expect(schemas.PaymentDetailV2.allOf[1].required).toEqual(['proofs', 'reviewHistory', 'summary']);
    expect(schemas.PaymentDetailV2.allOf[1].properties.reviewHistory.maxItems).toBe(3);
    expect(schemas.OrderPaymentSummaryV2.properties.proofCount.maximum).toBe(2147483647);
    expect(schemas.OrderPaymentSummaryV2.properties.reviewCount.maximum).toBe(2147483647);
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
    expect(diff.enumBranches).toEqual({});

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
    expect(source.paths['/inventory/reservations/{reservationId}/issue']?.post?.operationId).toBe('issueInventoryReservationV2');
    expect((source.paths['/inventory/reservations/{reservationId}/issue'].parameters ?? []).some((parameter: any) => resolvedRef(parameter, source).in === 'path' && resolvedRef(parameter, source).name === 'reservationId')).toBe(true);
    expect(resolvedRef(operationById(source, 'issueInventoryReservationV2').requestBody, source).content['application/json'].schema.$ref).toBe('#/components/schemas/InventoryReservationIssueRequestV2');
    expect(schemas.InventoryReservationIssueRequestV2.required).toEqual(['action', 'lines']);
    expect(schemas.InventoryReservationIssueRequestV2.properties.reservationId).toBeUndefined();
    expect(schemas.InventoryReservationIssueRequestV2.properties.deliveryId).toBeDefined();
    expect(schemas.InventoryReservationIssueLineRequestV2.properties.quantity).toEqual({ $ref: '#/components/schemas/PositiveDecimalQuantityV2' });
    expect(schemas.InventoryReservationReleaseRequestV2.required).toEqual(['action', 'reasonCode', 'note', 'lines']);
    expect(schemas.InventoryAdjustmentLineRequestV2.properties.quantityDelta).toBeDefined();
    expect(schemas.InventoryAdjustmentLineRequestV2.properties.unit).toBeUndefined();
    const succeededBranches = schemas.CommandStatus.oneOf.map((entry: any) => entry.$ref).filter((ref: string) => ref.includes('Succeeded') && !ref.endsWith('SucceededV2')).map((ref: string) => ref.split('/').pop());
    expect(succeededBranches).toEqual(expect.arrayContaining([
      'CommandStatusSucceededReleaseInventoryReservationV2', 'CommandStatusSucceededIssueInventoryReservationV2', 'CommandStatusSucceededSimpleObservationV2',
      'CommandStatusSucceededInitialReceiptV2', 'CommandStatusSucceededReceiptV2', 'CommandStatusSucceededAdjustmentV2', 'CommandStatusSucceededReverseInventoryOperationV2',
      'CommandStatusSucceededCreatePaymentV2', 'CommandStatusSucceededPaymentProofV2', 'CommandStatusSucceededPaymentSubmitReviewV2', 'CommandStatusSucceededPaymentReviewV2', 'CommandStatusSucceededPaymentReverseV2',
    ]));
  });

  it('locks the final R2 request, projection, payment-boundary, and review-state semantics independently of approved-diff', async () => {
    const source = parse(await text('openapi.yaml')) as any;
    const schemas = source.components.schemas;
    expect(source.paths['/inventory/issues']).toBeUndefined();
    expect(schemas.InventoryOperationReasonCodeV2.oneOf).toBeUndefined();
    expect(schemas.InventoryOperationReasonCodeV2.enum).toEqual(expect.arrayContaining(['DATA_CORRECTION', 'USER_RELEASE', 'DUPLICATE_ENTRY', 'ORDER_CANCEL', 'EXPIRY']));
    expect(schemas.PaymentApproveRequestV2.properties.note).toMatchObject({ minLength: 1, maxLength: 2048 });
    expect(schemas.PaymentRejectRequestV2.properties.reason).toMatchObject({ minLength: 1, maxLength: 2048 });
    expect(schemas.PaymentReverseRequestV2.properties.reason).toMatchObject({ minLength: 1, maxLength: 2048 });
    const historyBranches = ['PaymentReviewApproveHistoryV2', 'PaymentReviewRejectHistoryV2', 'PaymentReviewReverseHistoryV2'].map((name) => schemas[name].allOf[1].properties);
    expect(historyBranches[0]).toMatchObject({ fromStatus: { const: 'PENDING_REVIEW' }, toStatus: { const: 'APPROVED' } });
    expect(historyBranches[1]).toMatchObject({ fromStatus: { const: 'PENDING_REVIEW' }, toStatus: { const: 'REJECTED' } });
    expect(historyBranches[2]).toMatchObject({ fromStatus: { const: 'APPROVED' }, toStatus: { const: 'REVERSED' } });
    expect(schemas.PaymentReviewHistoryBaseV2.properties.reason.anyOf[0].pattern).toBe('.*\\S.*');
    expect(schemas.PaymentReviewHistoryBaseV2.properties.note.anyOf[0].pattern).toBe('.*\\S.*');
  });

  it('enforces R2 cross-field invariants and nonblank review inputs in the generated runtime validator', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, any>;
    const validator = createV2RuntimeValidator(document);
    const id = '77777777-7777-4777-8777-777777777777';
    const core = { id, organizationId: id, orderId: id, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'CARD', status: 'PENDING_REVIEW', version: 1, proofCount: 0, reviewCount: 0, createdBy: id, submittedBy: null, submittedAt: null, createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' };
    expect(validator.validate('PaymentSummaryV2', { ...core, proofs: [] })).toBe(false);
    expect(validator.validate('OrderPaymentSummaryV2', { currency: 'USD', approvedDepositAmount: '1.0000', approvedBalanceAmount: '0.0000', approvedRefundAmount: '0.0000', netApprovedAmount: '1.0000', proofCount: 21, reviewCount: 4 })).toBe(true);
    expect(validator.validateSchema((document.components.schemas.PositiveDecimalQuantityV2), '1')).toBe(false);
    expect(validator.validateSchema((document.components.schemas.PositiveDecimalQuantityV2), '1.000000')).toBe(true);
    expect(validator.validateSchema((document.components.schemas.PaymentApproveRequestV2), { action: 'APPROVE', note: '   ' })).toBe(false);
    expect(validator.validateSchema((document.components.schemas.PaymentApproveRequestV2), { action: 'APPROVE', note: 'approved' })).toBe(true);
    expect(validator.validateSchema((document.components.schemas.PaymentRejectRequestV2), { action: 'REJECT', reason: 'customer rejected' })).toBe(true);
    expect(validator.validateSchema((document.components.schemas.PaymentRejectRequestV2), { action: 'REJECT', reason: '   ' })).toBe(false);
    expect(validator.validateSchema((document.components.schemas.PaymentReverseRequestV2), { action: 'REVERSE', reason: '\\S' })).toBe(true);
    const history = { id, action: 'APPROVE', fromStatus: 'PENDING_REVIEW', toStatus: 'APPROVED', reason: null, note: 'approved', actorUserId: id, occurredAt: '2026-11-02T00:00:00Z' };
    expect(validator.validate('PaymentReviewHistoryV2', history)).toBe(true);
    expect(validator.validate('PaymentReviewHistoryV2', { ...history, fromStatus: 'APPROVED' })).toBe(false);
    const operationLine = { id, skuId: id, locationId: id, unit: 'unit', movementType: 'ISSUE', quantity: '2.000000', reservationLineId: id, onHandDelta: '-1.000000', reservedDelta: '-1.000000' };
    expect(validator.validate('InventoryOperationIssueLineV2', operationLine)).toBe(false);
    expect(validator.validate('InventoryOperationIssueLineV2', { ...operationLine, onHandDelta: '-2.000000', reservedDelta: '-2.000000' })).toBe(true);
    const movement = { id, organizationId: id, operationId: id, reservationId: null, reservationLineId: null, skuId: id, locationId: id, movementType: 'ADJUSTMENT', quantity: '1.000000', onHandDelta: '0.000000', reservedDelta: '0.000000', unit: 'unit', occurredAt: '2026-11-02T00:00:00Z', createdAt: '2026-11-02T00:00:00Z' };
    expect(validator.validate('InventoryMovementV2', movement)).toBe(false);
    expect(validator.validate('InventoryMovementV2', { ...movement, onHandDelta: '1.000000' })).toBe(true);
    const balance = { id, organizationId: id, version: 1, skuId: id, locationId: id, unit: 'unit', lowStockThreshold: '1.000000', onHand: '3.000000', reserved: '1.000000', available: '1.000000', belowThreshold: false, createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' };
    expect(validator.validate('InventoryBalanceV2', balance)).toBe(false);
    expect(validator.validate('InventoryBalanceV2', { ...balance, available: '2.000000' })).toBe(true);
    const line = { id, skuId: id, locationId: id, quantity: '3.000000', activeQuantity: '1.000000', consumedQuantity: '1.000000', releasedQuantity: '0.000000', unit: 'unit' };
    expect(validator.validate('InventoryReservationLineV2', line)).toBe(false);
    expect(validator.validate('InventoryReservationLineV2', { ...line, releasedQuantity: '1.000000' })).toBe(true);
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

  it('rejects invariant violations when they are embedded in real top-level responses and generated-client operations', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, any>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const id = '77777777-7777-4777-8777-777777777777';
    const reservation = fixtures.inventoryReceivables.reservationCommand200.reservation;
    const badReservationLine = { ...reservation.lines[0], activeQuantity: '1.000000', consumedQuantity: '0.000000', releasedQuantity: '0.000000' };
    const badReservation = { ...reservation, lines: [badReservationLine] };
    const badIssueLine = { ...fixtures.inventoryReceivables.reservationCommand200.operation.lines[0], movementType: 'ISSUE', quantity: '2.000000', onHandDelta: '-1.000000', reservedDelta: '-1.000000' };
    const badIssueOperation = { ...fixtures.inventoryReceivables.reservationCommand200.operation, operationType: 'ISSUE', reasonCode: null, note: null, lines: [badIssueLine] };
    const validBalance = { id, organizationId: id, version: 1, skuId: id, locationId: id, unit: 'piece', lowStockThreshold: '1.000000', onHand: '3.000000', reserved: '1.000000', available: '2.000000', belowThreshold: false, createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' };
    const badBalance = { ...validBalance, available: '1.000000' };
    const validMovement = { id, organizationId: id, operationId: id, reservationId: null, reservationLineId: null, skuId: id, locationId: id, movementType: 'ADJUSTMENT', quantity: '1.000000', onHandDelta: '1.000000', reservedDelta: '0.000000', unit: 'piece', occurredAt: '2026-11-02T00:00:00Z', createdAt: '2026-11-02T00:00:00Z' };
    const badMovement = { ...validMovement, onHandDelta: '0.000000', reservedDelta: '0.000000' };
    const page = { nextCursor: null, hasNext: false };
    expect(validator.validate('InventoryReservationV2', badReservation)).toBe(false);
    expect(validator.validate('InventoryReservationPageV2', { data: [badReservation], page })).toBe(false);
    expect(validator.validate('InventoryReservationCommandResultV2', { reservation: badReservation, operation: fixtures.inventoryReceivables.reservationCommand200.operation })).toBe(false);
    expect(validator.validate('InventoryOperationV2', badIssueOperation)).toBe(false);
    expect(validator.validate('InventoryReservationCommandResultV2', { reservation, operation: badIssueOperation })).toBe(false);
    expect(validator.validate('InventoryMovementPageV2', { data: [badMovement], page })).toBe(false);
    expect(validator.validate('InventoryBalancePageV2', { data: [badBalance], page })).toBe(false);
    const client = (operationId: string, payload: unknown, responseHeaders: Record<string, string>) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(payload), { status: 200, headers: responseHeaders }) }).call(operationId as any, operationId === 'listInventoryBalancesV2' || operationId === 'listInventoryMovementsV2' || operationId === 'listInventoryReservationsV2' ? {} : operationId === 'getInventoryReservationV2' ? { pathParams: { reservationId: reservation.id } } : operationId === 'getInventoryOperationV2' ? { pathParams: { operationId: fixtures.inventoryReceivables.operationGet.href.split('/').pop() } } : { pathParams: { reservationId: reservation.id }, headers: { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'top-level-invariant', 'If-Match': '"v1"', 'X-Request-ID': id }, body: operationId === 'issueInventoryReservationV2' ? { action: 'ISSUE', lines: [{ reservationLineId: reservation.lines[0].id, quantity: '1.000000' }] } : { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'release requested', lines: [{ reservationLineId: reservation.lines[0].id, quantity: '1.000000' }] } } as any);
    const readHeaders = { 'X-Request-ID': id, 'Cache-Control': 'no-store' };
    await expect(client('listInventoryBalancesV2', { data: [badBalance], page }, readHeaders)).rejects.toThrow(/Invalid response schema/);
    await expect(client('listInventoryMovementsV2', { data: [badMovement], page }, readHeaders)).rejects.toThrow(/Invalid response schema/);
    await expect(client('listInventoryReservationsV2', { data: [badReservation], page }, readHeaders)).rejects.toThrow(/Invalid response schema/);
    await expect(client('getInventoryReservationV2', badReservation, { ...readHeaders, ETag: '"v2"' })).rejects.toThrow(/Invalid response schema/);
    await expect(client('getInventoryOperationV2', badIssueOperation, { ...readHeaders, ETag: '"v1"' })).rejects.toThrow(/Invalid response schema/);
    await expect(client('releaseInventoryReservationV2', { reservation: badReservation, operation: fixtures.inventoryReceivables.reservationCommand200.operation }, { ...readHeaders, ETag: '"v2"' })).rejects.toThrow(/Invalid response schema|operation lines/);
    await expect(client('issueInventoryReservationV2', { reservation, operation: badIssueOperation }, { ...readHeaders, ETag: '"v2"' })).rejects.toThrow(/Invalid response schema|operation lines/);
  });

  it('binds reservation command results, ledger deltas, and aggregate reservation status', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, any>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const result = fixtures.inventoryReceivables.reservationCommand200;
    const reservation = result.reservation;
    const operation = result.operation;
    const id = '77777777-7777-4777-8777-777777777777';

    expect(validator.validate('InventoryReservationCommandResultV2', result)).toBe(true);
    expect(validator.validate('InventoryReservationCommandResultV2', {
      reservation,
      operation: { ...operation, organizationId: id },
    })).toBe(false);
    expect(validator.validate('InventoryReservationV2', { ...reservation, status: 'CONSUMED' })).toBe(false);

    const receiptLine = { ...operation.lines[0], movementType: 'RECEIPT', reservationLineId: null, quantity: '2.000000', onHandDelta: '1.000000', reservedDelta: '0.000000' };
    const receipt = { ...operation, operationType: 'RECEIPT', reasonCode: null, note: null, reservationId: null, lines: [receiptLine] };
    expect(validator.validate('InventoryOperationV2', receipt)).toBe(false);
    expect(validator.validate('InventoryMovementV2', { id, organizationId: id, operationId: id, reservationId: null, reservationLineId: null, skuId: id, locationId: id, movementType: 'RECEIPT', quantity: '2.000000', onHandDelta: '1.000000', reservedDelta: '0.000000', unit: 'piece', occurredAt: '2026-11-02T00:00:00Z', createdAt: '2026-11-02T00:00:00Z' })).toBe(false);

    const deltaCases = [
      ['INITIAL_RECEIPT', 'RECEIPT', '2.000000', '0.000000', null, null, null],
      ['RECEIPT', 'RECEIPT', '2.000000', '0.000000', null, null, null],
      ['RESERVATION', 'RESERVATION', '0.000000', '2.000000', reservation.id, null, reservation.lines[0].id],
      ['RELEASE', 'RELEASE', '0.000000', '-2.000000', reservation.id, 'USER_RELEASE', reservation.lines[0].id],
      ['EXPIRY_RELEASE', 'EXPIRY_RELEASE', '0.000000', '-2.000000', reservation.id, 'EXPIRY', reservation.lines[0].id],
      ['ADJUSTMENT', 'ADJUSTMENT', '-2.000000', '0.000000', null, 'DATA_CORRECTION', null],
      ['ISSUE', 'ISSUE', '-2.000000', '-2.000000', reservation.id, null, reservation.lines[0].id],
    ] as const;
    for (const [operationType, movementType, onHandDelta, reservedDelta, reservationId, reasonCode, reservationLineId] of deltaCases) {
      const line = { ...operation.lines[0], movementType, quantity: '2.000000', onHandDelta, reservedDelta, reservationLineId };
      const candidate = { ...operation, operationType, reasonCode, note: operationType === 'ADJUSTMENT' || operationType === 'RELEASE' ? 'reviewed' : null, reservationId, reversalOfOperationId: null, lines: [line] };
      expect(validator.validate('InventoryOperationV2', candidate), operationType).toBe(true);
      expect(validator.validate('InventoryOperationV2', { ...candidate, lines: [{ ...line, quantity: '1.000000' }] }), operationType).toBe(false);
      expect(validator.validate('InventoryMovementV2', { id, organizationId: id, operationId: id, reservationId, reservationLineId, skuId: line.skuId, locationId: line.locationId, movementType, quantity: '2.000000', onHandDelta, reservedDelta, unit: line.unit, occurredAt: '2026-11-02T00:00:00Z', createdAt: '2026-11-02T00:00:00Z' }), movementType).toBe(true);
      expect(validator.validate('InventoryMovementV2', { id, organizationId: id, operationId: id, reservationId, reservationLineId, skuId: line.skuId, locationId: line.locationId, movementType, quantity: '1.000000', onHandDelta, reservedDelta, unit: line.unit, occurredAt: '2026-11-02T00:00:00Z', createdAt: '2026-11-02T00:00:00Z' }), movementType).toBe(false);
    }

    const statusCases = [
      ['ACTIVE', '2.000000', '0.000000', '0.000000'],
      ['PARTIALLY_CONSUMED', '1.000000', '1.000000', '0.000000'],
      ['CONSUMED', '0.000000', '2.000000', '0.000000'],
      ['CONSUMED', '0.000000', '1.000000', '1.000000'],
      ['RELEASED', '0.000000', '0.000000', '2.000000'],
      ['RELEASED', '0.000000', '1.000000', '1.000000'],
      ['EXPIRED', '0.000000', '1.000000', '1.000000'],
    ] as const;
    for (const [status, activeQuantity, consumedQuantity, releasedQuantity] of statusCases) expect(validator.validate('InventoryReservationV2', { ...reservation, status, lines: [{ ...reservation.lines[0], activeQuantity, consumedQuantity, releasedQuantity }] }), status).toBe(true);
    expect(validator.validate('InventoryReservationV2', { ...reservation, status: 'CONSUMED', lines: [{ ...reservation.lines[0], activeQuantity: '1.000000', consumedQuantity: '1.000000', releasedQuantity: '0.000000' }] })).toBe(false);
    expect(validator.validate('InventoryReservationV2', { ...reservation, status: 'CONSUMED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '0.000000', releasedQuantity: '2.000000' }] })).toBe(false);
    expect(validator.validate('InventoryReservationV2', { ...reservation, status: 'RELEASED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '2.000000', releasedQuantity: '0.000000' }] })).toBe(false);
    expect(validator.validate('InventoryReservationV2', { ...reservation, status: 'EXPIRED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '2.000000', releasedQuantity: '0.000000' }] })).toBe(false);
    expect(validator.validate('InventoryReservationV2', { ...reservation, expiresAt: null, status: 'EXPIRED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '1.000000', releasedQuantity: '1.000000' }] })).toBe(false);

    const issuedReservation = {
      ...reservation,
      status: 'CONSUMED',
      lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '2.000000', releasedQuantity: '0.000000' }],
    };
    const issueOperation = {
      ...operation,
      operationType: 'ISSUE',
      reasonCode: null,
      note: null,
      lines: [{ ...operation.lines[0], movementType: 'ISSUE', quantity: '2.000000', onHandDelta: '-2.000000', reservedDelta: '-2.000000' }],
    };
    const issueResult = { reservation: issuedReservation, operation: issueOperation };
    const headers = { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'r3-command-result', 'If-Match': '"v1"', 'X-Request-ID': id };
    const call = (operationId: string, payload: unknown, reservationId = reservation.id, quantity = '2.000000') => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'X-Request-ID': id, 'Cache-Control': 'no-store', ETag: '"v2"' } }) }).call(operationId as any, {
      pathParams: { reservationId }, headers, body: operationId === 'issueInventoryReservationV2' ? { action: 'ISSUE', lines: [{ reservationLineId: reservation.lines[0].id, quantity }] } : { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'release requested', lines: [{ reservationLineId: reservation.lines[0].id, quantity }] },
    } as any);

    const mixedConsumedResult = {
      reservation: { ...reservation, status: 'CONSUMED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '1.000000', releasedQuantity: '1.000000' }] },
      operation: { ...issueOperation, lines: [{ ...issueOperation.lines[0], quantity: '1.000000', onHandDelta: '-1.000000', reservedDelta: '-1.000000' }] },
    };
    const mixedReleasedResult = {
      reservation: { ...reservation, status: 'RELEASED', lines: [{ ...reservation.lines[0], activeQuantity: '0.000000', consumedQuantity: '1.000000', releasedQuantity: '1.000000' }] },
      operation: { ...operation, lines: [{ ...operation.lines[0], quantity: '1.000000', reservedDelta: '-1.000000' }] },
    };

    await expect(call('releaseInventoryReservationV2', result)).resolves.toMatchObject({ status: 200 });
    await expect(call('issueInventoryReservationV2', issueResult)).resolves.toMatchObject({ status: 200 });
    await expect(call('issueInventoryReservationV2', mixedConsumedResult, reservation.id, '1.000000')).resolves.toMatchObject({ status: 200 });
    await expect(call('releaseInventoryReservationV2', mixedReleasedResult, reservation.id, '1.000000')).resolves.toMatchObject({ status: 200 });
    await expect(call('releaseInventoryReservationV2', { reservation, operation: { ...operation, organizationId: id } })).rejects.toThrow(/Invalid response schema/);
    await expect(call('releaseInventoryReservationV2', { reservation, operation: { ...operation, reservationId: id } })).rejects.toThrow(/Invalid response schema/);
    await expect(call('releaseInventoryReservationV2', issueResult)).rejects.toThrow(/operation type|reservation command/);
    await expect(call('issueInventoryReservationV2', result)).rejects.toThrow(/operation type|reservation command/);
    await expect(call('releaseInventoryReservationV2', result, id)).rejects.toThrow(/reservation id|reservation command/);
    await expect(call('releaseInventoryReservationV2', { reservation, operation: { ...operation, lines: [{ ...operation.lines[0], quantity: '1.000000' }] } })).rejects.toThrow(/operation lines/);
  });

  it('ships machine evidence, fixture branches, generated exhaustiveness, and all digest provenance', async () => {
    const manifest = await json('manifest.json');
    const fixtures = await json('fixtures.json');
    const diff = await json('approved-diff.json');
    const headers = await json('header-matrix.json');
    const consumers = await json('consumer-inventory.json');
    expect(manifest).toMatchObject({ status: 'FROZEN', contractStatus: 'FROZEN', candidateVersion: '2.1.1-review', operationCount: 39, openapiSha256: manifest.newV2.openapiSha256, documentSha256: manifest.newV2.documentSha256, generatedTypesSha256: manifest.newV2.generatedTypesSha256, generatedClientSha256: manifest.newV2.generatedClientSha256 });
    expect(manifest.previousV2).toMatchObject({ version: '2.1.0-review', status: 'FROZEN', openapiSha256: '47d8bda9c8e364a61672a01b3db36c6b7a38c110d0a543edb73f591d65256eb7' });
    expect(manifest.oldV2).toMatchObject({ openapiSha256: '48028d048352d97266b8974c9f21279ea02b79ea1c9a1f3877d823ca23a445b6', generatedTypesSha256: 'f1e4b47b471607a41f5823a5d4004c337a7e2e6dacd819b2f3a7edaa25699888', generatedClientSha256: '22222f9dda47e73fc380df0bd94bd79c867c915a289fa2c047c5f3dfcc04064c' });
    expect(manifest.newV2.openapiSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.newV2.generatedTypesSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.newV2.generatedClientSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(fixtures).toMatchObject({ inventoryReceivables: expect.any(Object), headers: expect.any(Object), recovery: expect.any(Object) });
    expect(diff).toMatchObject({ oldOperationCount: 39, newOperationCount: 39, preservedOperationIds: [...oldOperationIds, ...newOperationIds], addedOperationIds: [], removedOperationIds: [], responseErrata: [{ operationId: 'createPaymentV2', status: '404', response: 'Problem404Mutation' }] });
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
    expect(document).toContain('2.1.1-review');
    expect(manifest.openapiSha256).toBe(sha256(await text('openapi.yaml')));
    expect(manifest.documentSha256).toBe(sha256(await text('document.json')));
    expect(manifest.generatedTypesSha256).toBe(sha256(types));
    expect(manifest.generatedClientSha256).toBe(sha256(client));
    const clientMjs = await text('client.mjs');
    expect(manifest.generatedClientMjsSha256).toBe(sha256(clientMjs));
    expect(manifest.candidateDigests).toMatchObject({ generatedClient: manifest.generatedClientSha256, generatedClientMjs: manifest.generatedClientMjsSha256 });
    expect(manifest.newV2).toMatchObject({ openapiSha256: manifest.openapiSha256, documentSha256: manifest.documentSha256, generatedTypesSha256: manifest.generatedTypesSha256, generatedClientSha256: manifest.generatedClientSha256 });
    expect(manifest.newV2.generatedClientMjsSha256).toBe(manifest.generatedClientMjsSha256);
    expect(manifest.originalFrozenClientDigests).toEqual({
      sourceCommit: '1fd1349743f7e277e4b9654b80aa05884aa48d42',
      generatedClientSha256: '81f6c07a75f16bbf88ce9ef3d45806ded82ad5ce6f9a2796f39420455f6757e0',
      generatedClientMjsSha256: '63670ec2653bc2e1e37d9eed81e83c1e82744f1f8ac661aaede4793826d6cb06',
      supersededBy: 'FE39-Q A4 CommandStatus HTTP 200 validation correction',
    });
    expect(client).toContain('"createPaymentV2"');
    expect(client).toContain('Problem404');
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
    expect(fixtures.inventoryReceivables.recoveryEffects).toMatchObject({ evidence: expect.stringContaining('Gate 4'), reservationEtag: '"v2"', operationEtag: '"v1"', operationCount: 1, movementCount: 1 });
    expect(validator.validate('MutationRecovery503ProblemV2', fixtures.recovery.problem)).toBe(true);
    expect(validator.validate('Problem404', fixtures.valid.paymentCreateNotFound)).toBe(true);
    expect(validator.validate('Problem404', { ...fixtures.valid.paymentCreateNotFound, meta: { resourceId: '55555555-5555-4555-8555-555555555555' } })).toBe(false);
    expect(validator.validate('Problem403', fixtures.valid.paymentCreatePermissionDenied)).toBe(true);
    expect(validator.validate('Problem409', fixtures.valid.paymentCreateKeyReuse)).toBe(true);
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
    const releaseBody = { action: 'RELEASE' as const, reasonCode: 'USER_RELEASE' as const, note: 'release requested', lines: [{ reservationLineId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', quantity: '2.000000' }] };
    const issueBody = { action: 'ISSUE' as const, lines: [{ reservationLineId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', quantity: '1.000000' }] };
    const client = (status: number, payload: unknown, headers: Record<string, string>) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(payload), { status, headers }) });
    const callFixture = (fixture: any, payload: unknown) => client(fixture.status, payload, fixture.headers).call(fixture.operationId, {
      pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', paymentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
      headers: commandHeaders,
      body: fixture.operationId === 'issueInventoryReservationV2' ? issueBody : fixture.operationId === 'reviewPaymentV2' ? { action: 'APPROVE' as const } : releaseBody,
    } as any);

    await expect(client(200, fixtures.inventoryReceivables.reservationCommand200, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', ETag: '"v2"' }).call('releaseInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: releaseBody })).resolves.toMatchObject({ status: 200 });
    for (const [name, fixture] of Object.entries(fixtures.headers.negative) as [string, any][]) {
      if (fixture.operationId === 'createPaymentV2') continue;
      const payload = fixture.status === 502 ? fixtures.valid.problemDependencyFailure : fixture.status === 503 ? fixtures.recovery.problem : fixtures.inventoryReceivables.reservationCommand200;
      await expect(callFixture(fixture, payload), name).rejects.toThrow(/Forbidden response header/);
    }
    const paymentHeaders = { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'payment-create-erratum', 'X-Request-ID': uuid };
    const paymentBody = { orderId: '55555555-5555-4555-8555-555555555555', paymentType: 'DEPOSIT' as const, amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' as const };
    const paymentCall = (payload: unknown, responseHeaders: Record<string, string>) => client(404, payload, responseHeaders).call('createPaymentV2', { headers: paymentHeaders, body: paymentBody });
    await expect(paymentCall(fixtures.valid.paymentCreateNotFound, fixtures.headers.positive.paymentCreate404First.headers)).rejects.toMatchObject({ status: 404, headers: { 'X-Request-ID': uuid } });
    await expect(paymentCall(fixtures.valid.paymentCreateNotFound, fixtures.headers.positive.paymentCreate404Replay.headers)).rejects.toMatchObject({ status: 404, headers: { 'Idempotent-Replay': 'true' } });
    for (const name of ['paymentCreate404WithETag', 'paymentCreate404WithLocation', 'paymentCreate404WithContentLocation', 'paymentCreate404WithRetryAfter']) {
      const fixture = fixtures.headers.negative[name];
      await expect(paymentCall(fixtures.valid.paymentCreateNotFound, fixture.headers), name).rejects.toThrow(/Forbidden response header/);
    }
    const releaseInProgress = { ...fixtures.valid.commandInProgress, operationId: 'releaseInventoryReservationV2' };
    await expect(client(202, releaseInProgress, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' }).call('releaseInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: releaseBody })).resolves.toMatchObject({ status: 202 });
    const wrongOperation = { ...releaseInProgress, operationId: 'createOrderV2' };
    await expect(client(202, wrongOperation, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' }).call('releaseInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: releaseBody })).rejects.toThrow(/operationId must match/);
    await expect(client(502, fixtures.valid.problemDependencyFailure, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store' }).call('issueInventoryReservationV2', { pathParams: { reservationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, headers: commandHeaders, body: issueBody })).rejects.toMatchObject({ status: 502 });
    await expect(client(200, fixtures.inventoryReceivables.paymentDetail, { 'X-Request-ID': uuid, 'Cache-Control': 'no-store', ETag: '"v2"', 'Content-Location': '/api/v2/payments/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }).call('reviewPaymentV2', { pathParams: { paymentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }, headers: commandHeaders, body: { action: 'APPROVE' } })).resolves.toMatchObject({ status: 200 });
  });

  it('passes both declared CommandStatus 401 Problems through without applying the 200 success gate', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const requestId = '77777777-7777-4777-8777-777777777777';
    const input = { headers: { 'Idempotency-Key': 'status-auth-check', 'X-Command-Operation': 'createOrderV2' as const, 'X-Request-ID': requestId } };
    let sentRequestId: string | null = null;
    const makeClient = (status: number, payload: unknown, responseHeaders: Record<string, string> = { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' }) => new GeneratedV2Client({
      validator,
      fetch: async (_url, init) => {
        sentRequestId = new Headers(init?.headers).get('X-Request-ID');
        return new Response(JSON.stringify(payload), { status, headers: responseHeaders });
      },
    });

    for (const code of ['AUTHENTICATION_REQUIRED', 'SESSION_EXPIRED']) {
      const payload = {
        type: 'urn:autoflow:problem:auth',
        title: code === 'SESSION_EXPIRED' ? 'Session expired' : 'Authentication required',
        status: 401,
        code,
        requestId,
        retryable: false,
      };
      expect(validator.validate('Problem401', payload)).toBe(true);
      const error = await makeClient(401, payload).call('getCommandStatusV2', input).then(() => { throw new Error('expected 401 problem'); }, (value: unknown) => value as { status: number; problem: unknown; headers: Record<string, string> });
      expect(sentRequestId).toBe(requestId);
      expect(error).toMatchObject({ status: 401, problem: payload, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' } });
      expect(error.problem).toEqual(payload);
      await expect(makeClient(401, { ...payload, status: 403 }).call('getCommandStatusV2', input)).rejects.toThrow(/Problem status must match HTTP status/);
      await expect(makeClient(401, { ...payload, requestId: '88888888-8888-4888-8888-888888888888' }).call('getCommandStatusV2', input)).rejects.toThrow(/Problem requestId must match X-Request-ID/);
      await expect(makeClient(401, { ...payload, retryable: true }).call('getCommandStatusV2', input)).rejects.toThrow(/Invalid response schema Problem401/);
    }

    const success = { ...fixtures.valid.commandInProgress, operationId: 'createOrderV2' };
    const successHeaders = { 'X-Request-ID': requestId, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' };
    await expect(makeClient(200, success, successHeaders).call('getCommandStatusV2', input)).resolves.toMatchObject({ status: 200 });
    await expect(makeClient(200, { ...success, operationId: 'updateOrderV2' }, successHeaders).call('getCommandStatusV2', input)).rejects.toThrow(/operationId must match/);
    const withoutRetryAfter = Object.fromEntries(Object.entries(successHeaders).filter(([name]) => name !== 'Retry-After'));
    await expect(makeClient(200, success, withoutRetryAfter).call('getCommandStatusV2', input)).rejects.toThrow(/Retry-After/);
    const withoutContentLocation = Object.fromEntries(Object.entries(successHeaders).filter(([name]) => name !== 'Content-Location'));
    await expect(makeClient(200, success, withoutContentLocation).call('getCommandStatusV2', input)).rejects.toThrow(/Content-Location/);

    const problemCases = [
      [404, { type: 'urn:autoflow:problem:not-found', title: 'Command not found', status: 404, code: 'COMMAND_NOT_FOUND', requestId, retryable: false }],
      [502, { type: 'urn:autoflow:problem:dependency-failure', title: 'Dependency failure', status: 502, code: 'DEPENDENCY_FAILURE', requestId, retryable: true }],
      [503, { type: 'urn:autoflow:problem:dependency-unavailable', title: 'Dependency unavailable', status: 503, code: 'DEPENDENCY_UNAVAILABLE', requestId, retryable: true }],
    ] as const;
    for (const [status, payload] of problemCases) {
      expect(validator.validate(`Problem${status}`, payload)).toBe(true);
      await expect(makeClient(status, payload).call('getCommandStatusV2', input)).rejects.toMatchObject({ status, problem: payload, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' } });
    }
  });

  it('executes the payment-create 403/409 response union and rejects false replay headers', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const id = '77777777-7777-4777-8777-777777777777';
    const input = {
      headers: { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'payment-create-erratum', 'X-Request-ID': id },
      body: { orderId: '55555555-5555-4555-8555-555555555555', paymentType: 'DEPOSIT' as const, amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' as const },
    };
    const call = (status: number, payload: unknown, headers: Record<string, string>) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(payload), { status, headers }) }).call('createPaymentV2', input);
    const mutationHeaders = { 'X-Request-ID': id, 'Cache-Control': 'no-store' };
    await expect(call(403, fixtures.valid.paymentCreatePermissionDenied, mutationHeaders)).rejects.toMatchObject({ status: 403, problem: { code: 'PERMISSION_DENIED' } });
    await expect(call(409, fixtures.valid.paymentCreateKeyReuse, mutationHeaders)).rejects.toMatchObject({ status: 409, problem: { code: 'IDEMPOTENCY_KEY_REUSED', meta: { operationId: 'createPaymentV2', commandStatusHref: '/api/v2/commands/status' } } });
    await expect(call(404, fixtures.valid.paymentCreateNotFound, { ...mutationHeaders, 'Idempotent-Replay': 'false' })).rejects.toThrow(/Invalid response header Idempotent-Replay/);
  });

  it('correlates every new mutation 202/503 body with the invoked operation', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    const id = '77777777-7777-4777-8777-777777777777';
    const reservationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const paymentId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const lineId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const headers = { 'X-CSRF-Token': 'csrf-token-value-with-at-least-16', 'Idempotency-Key': 'r2-correlation', 'X-Request-ID': id };
    const withIfMatch = new Set(['releaseInventoryReservationV2', 'issueInventoryReservationV2', 'reverseInventoryOperationV2', 'attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2']);
    const inputs: Record<string, any> = {
      releaseInventoryReservationV2: { pathParams: { reservationId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'RELEASE', reasonCode: 'USER_RELEASE', note: 'release requested', lines: [{ reservationLineId: lineId, quantity: '1.000000' }] } },
      issueInventoryReservationV2: { pathParams: { reservationId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'ISSUE', lines: [{ reservationLineId: lineId, quantity: '1.000000' }] } },
      createSimpleInventoryObservationV2: { headers, body: { skuId: id, availabilityStatus: 'AVAILABLE', note: 'observed', observedAt: '2026-11-02T00:00:00Z' } },
      createInitialReceiptV2: { headers, body: { action: 'INITIAL_RECEIPT', lines: [{ skuId: id, locationId: id, quantity: '1.000000' }] } },
      createInventoryReceiptV2: { headers, body: { action: 'RECEIPT', lines: [{ skuId: id, locationId: id, quantity: '1.000000' }] } },
      createInventoryAdjustmentV2: { headers, body: { action: 'ADJUSTMENT', reasonCode: 'DATA_CORRECTION', note: 'cycle count', lines: [{ skuId: id, locationId: id, quantityDelta: '1.000000' }] } },
      reverseInventoryOperationV2: { pathParams: { operationId: id }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'REVERSE', reasonCode: 'WRONG_QUANTITY', note: 'correction' } },
      createPaymentV2: { headers, body: { orderId: id, paymentType: 'DEPOSIT', amount: '1.0000', currency: 'USD', method: 'BANK_TRANSFER' } },
      attachPaymentProofV2: { pathParams: { paymentId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'ATTACH_PROOF', fileId: id } },
      submitPaymentReviewV2: { pathParams: { paymentId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'SUBMIT_REVIEW' } },
      reviewPaymentV2: { pathParams: { paymentId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'APPROVE', note: 'approved' } },
      reversePaymentV2: { pathParams: { paymentId }, headers: { ...headers, 'If-Match': '"v1"' }, body: { action: 'REVERSE', reason: 'customer requested reversal' } },
    };
    for (const operationId of mutationOperationIds) {
      expect(withIfMatch.has(operationId) ? inputs[operationId].headers['If-Match'] : inputs[operationId].headers['If-Match']).toBe(withIfMatch.has(operationId) ? '"v1"' : undefined);
      const payload = { ...fixtures.valid.commandInProgress, operationId };
      const makeClient = (status: number, body: unknown) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(body), { status, headers: { 'X-Request-ID': id, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' } }) });
      await expect(makeClient(202, payload).call(operationId as any, inputs[operationId])).resolves.toMatchObject({ status: 202 });
      await expect(makeClient(202, { ...payload, operationId: operationId === 'releaseInventoryReservationV2' ? 'createOrderV2' : 'releaseInventoryReservationV2' }).call(operationId as any, inputs[operationId])).rejects.toThrow(/operationId must match/);
      const recovery = { ...fixtures.recovery.problem, requestId: id, meta: { ...fixtures.recovery.problem.meta, operationId } };
      const makeRecoveryClient = (body: unknown) => new GeneratedV2Client({ validator, fetch: async () => new Response(JSON.stringify(body), { status: 503, headers: { 'X-Request-ID': id, 'Cache-Control': 'no-store', 'Content-Location': '/api/v2/commands/status', 'Retry-After': '1' } }) });
      await expect(makeRecoveryClient(recovery).call(operationId as any, inputs[operationId])).rejects.toMatchObject({ status: 503 });
      await expect(makeRecoveryClient({ ...recovery, meta: { ...recovery.meta, operationId: operationId === 'releaseInventoryReservationV2' ? 'createOrderV2' : 'releaseInventoryReservationV2' } }).call(operationId as any, inputs[operationId])).rejects.toThrow(/operationId must match/);
    }
  });
});
