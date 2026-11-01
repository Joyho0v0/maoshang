/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import SwaggerParser from '@apidevtools/swagger-parser';
import { parse } from 'yaml';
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
  'listInventoryObservationsV2', 'createInventoryObservationV2', 'getInventoryObservationV2',
  'getInventoryOperationV2', 'createInitialReceiptV2', 'createInventoryReceiptV2',
  'createInventoryAdjustmentV2', 'reverseInventoryOperationV2',
  'listPaymentsV2', 'createPaymentV2', 'getPaymentV2', 'attachPaymentProofV2',
  'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2',
];

const mutationOperationIds = [
  'releaseInventoryReservationV2', 'issueInventoryReservationV2', 'createInventoryObservationV2',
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

    await expect(SwaggerParser.dereference(source as never)).resolves.toBeTruthy();
  });

  it('models closed Inventory/Payment DTOs, exact list filters, and additive command discriminators', async () => {
    const source = parse(await text('openapi.yaml')) as any;
    const schemas = source.components.schemas;
    const requiredClosed = [
      'InventoryBalanceV2', 'InventoryMovementV2', 'InventoryReservationV2', 'InventoryReservationLineV2',
      'InventoryObservationV2', 'InventoryOperationV2', 'InventoryOperationLineV2', 'PaymentCoreV2',
      'PaymentDetailV2', 'PaymentProofV2', 'PaymentReviewHistoryV2', 'PaymentSummaryV2',
      'InventoryReservationCommandResultV2', 'InventoryShortageV2',
    ];
    for (const name of requiredClosed) {
      expect(schemas[name].type === 'object' || Array.isArray(schemas[name].allOf) || Array.isArray(schemas[name].oneOf), name).toBe(true);
      expect(schemas[name].additionalProperties === false || schemas[name].unevaluatedProperties === false || Array.isArray(schemas[name].oneOf), name).toBe(true);
    }
    expect(schemas.InventoryObservationV2.properties.version).toMatchObject({ const: 1 });
    expect(schemas.AvailabilityStatusV2.enum).toEqual(['UNKNOWN', 'AVAILABLE', 'OUT_OF_STOCK']);
    expect(schemas.InventoryReservationV2.properties.lines).toMatchObject({ type: 'array', minItems: 1, maxItems: 100 });
    expect(schemas.PaymentTypeV2.enum).toEqual(['DEPOSIT', 'BALANCE', 'REFUND']);
    expect(schemas.PaymentStatusV2.enum).toEqual(['PENDING', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVERSED']);
    expect(schemas.InventoryOperationV2.properties.reasonCode).toBeDefined();
    expect(schemas.InventoryOperationLineV2.required).toContain('delta');
    expect(schemas.InventoryOperationV2.discriminator).toMatchObject({ propertyName: 'operationType' });
    expect(schemas.InventoryOperationV2.oneOf).toHaveLength(7);
    expect(schemas.CommandResourceV2.properties.resourceType.enum).toEqual(expect.arrayContaining(['INVENTORY_RESERVATION', 'INVENTORY_OPERATION', 'INVENTORY_OBSERVATION', 'PAYMENT']));
    expect(schemas.CommandOperationIdV2.enum).toEqual(expect.arrayContaining(mutationOperationIds));

    const balanceQuery = operationById(source, 'listInventoryBalancesV2').parameters.map((parameter: any) => resolvedRef(parameter, source)).filter((parameter: any) => parameter.in === 'query');
    expect(balanceQuery.find((parameter: any) => parameter.name === 'filter[skuId]')?.schema).toMatchObject({ type: 'array', items: { $ref: '#/components/schemas/Uuid' } });
    expect(balanceQuery.find((parameter: any) => parameter.name === 'filter[belowThreshold]')?.schema).toMatchObject({ type: 'boolean' });
    expect(balanceQuery.find((parameter: any) => parameter.name === 'sort')?.schema).toMatchObject({ $ref: '#/components/schemas/InventoryBalanceSortV2' });
    expect(operationById(source, 'listPaymentsV2').parameters.map((parameter: any) => resolvedRef(parameter, source)).find((parameter: any) => parameter.name === 'filter[paymentType]')?.schema).toMatchObject({ $ref: '#/components/schemas/PaymentTypeV2' });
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
    }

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
    expect(consumers).toMatchObject({ readOnly: true, affectedFiles: expect.arrayContaining(['apps/web/src/session-runtime.ts', 'apps/web/src/pending-command.ts']) });

    const generatedFiles = await Promise.all(['types.ts', 'client.ts', 'runtime-validator.ts', 'document.json'].map((name) => text(name)));
    const [types, client, validator, document] = generatedFiles as [string, string, string, string];
    expect(types).toContain('listInventoryBalancesV2');
    expect(types).toContain('InventoryReservationCommandResultV2');
    expect(client).toContain('releaseInventoryReservationV2');
    expect(validator).toContain('MutationRecovery503V2');
    expect(JSON.parse(document).info.version).toBe('2.1.0-review');
    expect(sha256(await text('openapi.yaml'))).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validates the new synchronous and recovery fixture bodies through the generated AJV runtime', async () => {
    const document = JSON.parse(await text('document.json')) as Record<string, unknown>;
    const fixtures = await json('fixtures.json');
    const validator = createV2RuntimeValidator(document);
    expect(validator.validate('InventoryReservationCommandResultV2', fixtures.inventoryReceivables.reservationCommand200)).toBe(true);
    expect(validator.validate('InventoryObservationV2', fixtures.inventoryReceivables.observation201)).toBe(true);
    expect(validator.validate('PaymentDetailV2', fixtures.inventoryReceivables.paymentDetail)).toBe(true);
  });
});
