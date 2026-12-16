import { describe, expect, it, vi } from 'vitest';
import { DomainProblemError } from '../../apps/api/src/common/http/domain-error.js';
import { buildProblem, RecoverableProblemError } from '../../apps/api/src/common/http/problem.js';
import { V2Controller, inventoryReservationVisible, projectV2Problem } from '../../apps/api/src/modules/v2/v2.controller.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';
import { PostgresReceivablesStore } from '../../apps/api/src/modules/receivables/infrastructure/postgres-receivables.store.js';
import { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';

const request = {
  url: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000921/reverse',
  headers: { 'x-request-id': '00000000-0000-4000-8000-000000000922' },
  params: { operationId: '00000000-0000-4000-8000-000000000921' },
} as never;

const scopedPrincipal = (inventory: { scopeType: 'OWN' | 'GROUP_SET' | 'ALL_ORG'; groupIds: string[] }, order: { scopeType: 'OWN' | 'GROUP_SET' | 'ALL_ORG'; groupIds: string[] }): AuthorizationPrincipal => ({
  userId: '00000000-0000-4000-8000-000000000923',
  organizationId: '00000000-0000-4000-8000-000000000924',
  status: 'ACTIVE',
  permissions: new Set(['inventory.read']),
  scopes: new Map([
    ['INVENTORY', { resourceType: 'INVENTORY', ...inventory }],
    ['ORDER', { resourceType: 'ORDER', ...order }],
  ]),
  authzVersion: 1,
  sessionEpoch: 1,
});

describe('Gate 4 v2 inventory and receivables route surface', () => {
  it('registers every frozen inventory and payment operation on the owning controller', () => {
    const methods = [
      'listInventoryBalances', 'listInventoryMovements', 'listInventoryReservations', 'getInventoryReservation',
      'releaseInventoryReservation', 'issueInventoryReservation', 'listSimpleInventoryObservations',
      'createSimpleInventoryObservation', 'getSimpleInventoryObservation', 'getInventoryOperation',
      'createInitialReceipt', 'createInventoryReceipt', 'createInventoryAdjustment', 'reverseInventoryOperation',
      'listPayments', 'createPayment', 'getPayment', 'attachPaymentProof', 'submitPaymentReview',
      'reviewPayment', 'reversePayment',
    ] as const;
    for (const method of methods) expect(typeof V2Controller.prototype[method]).toBe('function');
  });

  it('projects v2 terminal problems into the frozen typed Problem409 union', () => {
    const version = projectV2Problem(new DomainProblemError('VERSION_CONFLICT', 409, {
      currentVersion: 2,
      currentEtag: '"v2"',
      resourceHref: '/api/v1/inventory/operations/00000000-0000-4000-8000-000000000921',
    }), request);
    expect(version.problem).toMatchObject({ code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', resourceHref: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000921' } });

    const file = projectV2Problem(new DomainProblemError('FILE_NOT_READY', 409, {
      fileId: '00000000-0000-4000-8000-000000000925', state: 'SCANNING', statusHref: '/api/v1/files/00000000-0000-4000-8000-000000000925',
    }), request);
    expect(file.problem).toMatchObject({ code: 'FILE_NOT_READY', retryable: true, meta: { kind: 'FILE_NOT_READY', statusHref: '/api/v2/files/00000000-0000-4000-8000-000000000925' } });

    const reversal = projectV2Problem(new DomainProblemError('REVERSAL_NOT_ALLOWED', 409, {
      kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: '00000000-0000-4000-8000-000000000921', currentState: 'POSTED',
      operationId: '00000000-0000-4000-8000-000000000921', operationType: 'RESERVATION', currentStatus: 'POSTED',
    }), request);
    expect(reversal.problem).toMatchObject({ code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: '00000000-0000-4000-8000-000000000921' } });

    const legacyResource = projectV2Problem(new DomainProblemError('STATE_CONFLICT', 409, {
      resourceType: 'INVENTORY_BALANCE', resourceId: '00000000-0000-4000-8000-000000000926', currentState: 'INSUFFICIENT_AVAILABLE',
    }), request);
    expect(legacyResource.problem).toMatchObject({ code: 'STATE_CONFLICT', meta: { resourceType: 'INVENTORY_BALANCE', resourceId: '00000000-0000-4000-8000-000000000926' } });
  });

  it('preserves an explicit recoverable disposition while projecting a generic v2 problem', () => {
    const recoverable = new RecoverableProblemError(buildProblem({
      status: 503,
      code: 'INTERNAL_ERROR',
      title: 'Outcome temporarily unavailable',
      requestId: '00000000-0000-4000-8000-000000000927',
      retryable: true,
    }));

    const projected = projectV2Problem(recoverable, request);

    expect(projected.problem).toMatchObject({ status: 503, code: 'INTERNAL_ERROR', retryable: true });
    expect(projected.disposition).toBe('RECOVERABLE');
  });

  it('requires payment currency conflicts to identify the existing Order', async () => {
    const orderId = '00000000-0000-4000-8000-000000000930';
    const ordersOwner = { getOrderForPayment: vi.fn().mockResolvedValue({ id: orderId, currency: 'USD', status: 'DRAFT' }) };
    const store = new PostgresReceivablesStore({} as never, undefined, ordersOwner as never);
    await expect(store.createPayment({} as never, {
      organizationId: '00000000-0000-4000-8000-000000000924',
      actorUserId: '00000000-0000-4000-8000-000000000923',
      principal: {} as AuthorizationPrincipal,
      requestId: '00000000-0000-4000-8000-000000000922',
      value: { orderId, amount: '1.0000', currency: 'EUR', method: 'BANK_TRANSFER', paymentType: 'DEPOSIT' },
    })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION', meta: { resourceType: 'ORDER', resourceId: orderId, currentState: 'CURRENCY_MISMATCH' } });
  });

  it('projects a zero-movement v2 reversal rejection onto its real operation', async () => {
    const operationId = '00000000-0000-4000-8000-000000000931';
    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('SELECT id,version,operation_type,status')) return { rows: [{ id: operationId, version: 1, operation_type: 'RECEIPT', status: 'POSTED' }] };
        if (sql.includes('FROM inventory.movement')) return { rows: [] };
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
    };
    const store = new PostgresInventoryStore({} as never);
    await expect(store.reverseOperation(client as never, {
      organizationId: '00000000-0000-4000-8000-000000000924',
      actorUserId: '00000000-0000-4000-8000-000000000923',
      requestId: '00000000-0000-4000-8000-000000000922',
      operationId,
      expectedVersion: 1,
      v2: true,
    })).rejects.toMatchObject({ code: 'REVERSAL_NOT_ALLOWED', meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'POSTED' } });
  });

  it('projects non-STRICT deposit rows onto their real SKU or Order identity', async () => {
    const organizationId = '00000000-0000-4000-8000-000000000924';
    const actorUserId = '00000000-0000-4000-8000-000000000923';
    const store = new PostgresInventoryStore({} as never);
    const client = { query: vi.fn() };
    await expect(store.reserveDeposit(client as never, {
      organizationId,
      actorUserId,
      requestId: '00000000-0000-4000-8000-000000000922',
      orderId: '00000000-0000-4000-8000-000000000925',
      paymentId: '00000000-0000-4000-8000-000000000926',
      v2: true,
      lines: [{ orderLineId: '00000000-0000-4000-8000-000000000927', skuId: '00000000-0000-4000-8000-000000000928', quantity: '1.000000', unit: 'PCS', standardizationMode: 'SIMPLE' }],
    })).rejects.toMatchObject({ code: 'STATE_CONFLICT', meta: { resourceType: 'SKU', resourceId: '00000000-0000-4000-8000-000000000928', currentState: 'SIMPLE' } });
    await expect(store.reserveDeposit(client as never, {
      organizationId,
      actorUserId,
      requestId: '00000000-0000-4000-8000-000000000922',
      orderId: '00000000-0000-4000-8000-000000000925',
      paymentId: '00000000-0000-4000-8000-000000000926',
      v2: true,
      lines: [],
    })).rejects.toMatchObject({ code: 'STATE_CONFLICT', meta: { resourceType: 'ORDER', resourceId: '00000000-0000-4000-8000-000000000925', currentState: 'NO_STRICT_DEPOSIT_LINES' } });
    expect(client.query).not.toHaveBeenCalled();
  });

  it('rejects legacy-null deposit rows only on the v2 path', async () => {
    const skuId = '00000000-0000-4000-8000-000000000929';
    const input = {
      organizationId: '00000000-0000-4000-8000-000000000924',
      actorUserId: '00000000-0000-4000-8000-000000000923',
      requestId: '00000000-0000-4000-8000-000000000922',
      orderId: '00000000-0000-4000-8000-000000000925',
      paymentId: '00000000-0000-4000-8000-000000000926',
      lines: [{ orderLineId: '00000000-0000-4000-8000-000000000927', skuId, quantity: '1.000000', unit: 'PCS', standardizationMode: null }],
    } as const;
    const store = new PostgresInventoryStore({} as never);
    const v2Client = { query: vi.fn() };
    await expect(store.reserveDeposit(v2Client as never, { ...input, v2: true })).rejects.toMatchObject({ code: 'STATE_CONFLICT', meta: { resourceType: 'SKU', resourceId: skuId, currentState: 'UNCLASSIFIED' } });
    expect(v2Client.query).not.toHaveBeenCalled();

    const legacyError = new Error('legacy-v1-query-reached');
    const v1Client = { query: vi.fn().mockRejectedValue(legacyError) };
    await expect(store.reserveDeposit(v1Client as never, input)).rejects.toBe(legacyError);
    expect(v1Client.query).toHaveBeenCalledTimes(1);
  });

  it('aggregates repeated v1 legacy-null SKU lines before checking availability', async () => {
    const skuId = '00000000-0000-4000-8000-000000000932';
    const organizationId = '00000000-0000-4000-8000-000000000924';
    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO inventory.location')) return { rows: [{ id: '00000000-0000-4000-8000-000000000933' }] };
        if (sql.includes('SELECT unit,status,standardization_mode')) return { rows: [{ unit: 'PCS', status: 'ACTIVE', standardization_mode: null }] };
        if (sql.includes('INSERT INTO inventory.balance')) return { rows: [] };
        if (sql.includes('SELECT id FROM inventory.balance')) return { rows: [] };
        if (sql.includes('SELECT on_hand::text,reserved::text')) return { rows: [{ on_hand: '1.500000', reserved: '0.000000' }] };
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
    };
    const store = new PostgresInventoryStore({} as never);
    await expect(store.reserveDeposit(client as never, {
      organizationId,
      actorUserId: '00000000-0000-4000-8000-000000000923',
      requestId: '00000000-0000-4000-8000-000000000922',
      orderId: '00000000-0000-4000-8000-000000000925',
      paymentId: '00000000-0000-4000-8000-000000000926',
      lines: [
        { orderLineId: '00000000-0000-4000-8000-000000000934', skuId, quantity: '1.000000', unit: 'PCS', standardizationMode: null },
        { orderLineId: '00000000-0000-4000-8000-000000000935', skuId, quantity: '2.000000', unit: 'PCS', standardizationMode: null },
      ],
    })).rejects.toMatchObject({ code: 'INVENTORY_INSUFFICIENT', meta: { shortages: [expect.objectContaining({ requested: '3.000000', orderLineIds: ['00000000-0000-4000-8000-000000000934', '00000000-0000-4000-8000-000000000935'] })] } });
  });

  it('keeps v1 legacy-null unit mismatch rejection before inventory SQL', async () => {
    const client = { query: vi.fn() };
    const store = new PostgresInventoryStore({} as never);
    await expect(store.reserveDeposit(client as never, {
      organizationId: '00000000-0000-4000-8000-000000000924',
      actorUserId: '00000000-0000-4000-8000-000000000923',
      requestId: '00000000-0000-4000-8000-000000000922',
      orderId: '00000000-0000-4000-8000-000000000925',
      paymentId: '00000000-0000-4000-8000-000000000926',
      lines: [
        { orderLineId: '00000000-0000-4000-8000-000000000936', skuId: '00000000-0000-4000-8000-000000000937', quantity: '1.000000', unit: 'PCS', standardizationMode: null },
        { orderLineId: '00000000-0000-4000-8000-000000000938', skuId: '00000000-0000-4000-8000-000000000937', quantity: '2.000000', unit: 'KG', standardizationMode: null },
      ],
    })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION' });
    expect(client.query).not.toHaveBeenCalled();
  });

  it('requires an explicit Inventory grant and intersects it with Order visibility', () => {
    const groupA = '00000000-0000-4000-8000-000000000926';
    const groupB = '00000000-0000-4000-8000-000000000927';
    const principal = scopedPrincipal({ scopeType: 'GROUP_SET', groupIds: [groupA] }, { scopeType: 'ALL_ORG', groupIds: [] });
    expect(inventoryReservationVisible(principal, { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupA })).toBe(true);
    expect(inventoryReservationVisible(principal, { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupB })).toBe(false);
    expect(inventoryReservationVisible(scopedPrincipal({ scopeType: 'GROUP_SET', groupIds: [] }, { scopeType: 'ALL_ORG', groupIds: [] }), { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupA })).toBe(false);
  });
});
