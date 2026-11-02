import { describe, expect, it, vi } from 'vitest';
import { PaymentInvariantError } from '../../apps/api/src/modules/receivables/domain/receivables.js';
import { ReceivablesService } from '../../apps/api/src/modules/receivables/application/receivables.service.js';
import { PostgresReceivablesStore } from '../../apps/api/src/modules/receivables/infrastructure/postgres-receivables.store.js';
import { InventoryService } from '../../apps/api/src/modules/inventory/application/inventory.service.js';
import { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const principal: AuthorizationPrincipal = {
  userId: '00000000-0000-4000-8000-000000000901',
  organizationId: '00000000-0000-4000-8000-000000000902',
  status: 'ACTIVE',
  permissions: new Set(['payment.create', 'payment.review', 'inventory.adjust']),
  scopes: new Map([
    ['PAYMENT', { resourceType: 'PAYMENT', scopeType: 'ALL_ORG', groupIds: [] }],
    ['INVENTORY', { resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }],
  ]),
  authzVersion: 1,
  sessionEpoch: 1,
};

describe('Inventory / Receivables follow-up invariants', () => {
  it('normalizes payment invariant failures to terminal business problems and records failed audit', async () => {
    const recordAudit = vi.fn().mockResolvedValue(undefined);
    const store = {
      submitReview: vi.fn().mockRejectedValue(new PaymentInvariantError('PAYMENT_STATE')),
      recordAudit,
    } as unknown as PostgresReceivablesStore;
    const service = new ReceivablesService(store);

    await expect(service.submitReview(principal, '00000000-0000-4000-8000-000000000903', 1, 'request-1', {} as never))
      .rejects.toMatchObject({ code: 'INVALID_TRANSITION', status: 409 });
    expect(recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'payment.submit-review',
      outcome: 'FAILED',
      reason: 'PAYMENT_STATE',
    }));
  });

  it('fails closed when a v1 payment create omits the payment type', async () => {
    const createPayment = vi.fn();
    const store = { createPayment } as unknown as PostgresReceivablesStore;
    const service = new ReceivablesService(store);

    await expect(service.createPayment(principal, {
      orderId: '00000000-0000-4000-8000-000000000913',
      amount: '10.00',
      currency: 'USD',
      method: 'BANK_TRANSFER',
    }, 'request-v1-payment-type', {} as never)).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: { resourceType: 'ORGANIZATION', resourceId: principal.organizationId, currentState: 'V1_PAYMENT_TYPE_REQUIRED' },
    });
    expect(createPayment).not.toHaveBeenCalled();
  });

  it('maps duty separation failures to permission denial without retryable 500 semantics', async () => {
    const store = {
      review: vi.fn().mockRejectedValue(new PaymentInvariantError('DUTY_SEPARATION')),
      recordAudit: vi.fn().mockResolvedValue(undefined),
    } as unknown as PostgresReceivablesStore;
    const service = new ReceivablesService(store);

    await expect(service.review(principal, '00000000-0000-4000-8000-000000000904', 2, { action: 'APPROVE' }, 'request-2', {} as never))
      .rejects.toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
  });

  it('passes the normalized adjustment reason to the inventory store', async () => {
    const createOperation = vi.fn().mockResolvedValue({});
    const store = { createOperation } as unknown as PostgresInventoryStore;
    const service = new InventoryService(store);

    await service.createOperation(principal, {
      operationType: 'ADJUSTMENT',
      reason: '  cycle count  ',
      lines: [{ skuId: '00000000-0000-4000-8000-000000000905', locationId: '00000000-0000-4000-8000-000000000906', quantity: '1', unit: 'PCS' }],
    }, 'request-3', {} as never);
    expect(createOperation).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ reason: 'cycle count' }));
  });

  it('expands the external PENDING filter to both pending payment states', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const store = new PostgresReceivablesStore({ query } as never);

    await store.listPayments({ organizationId: principal.organizationId, principal, statuses: ['PENDING'] });
    expect(query.mock.calls[0]?.[1]).toContainEqual(['PENDING', 'PENDING_REVIEW']);
  });

  it('uses the requested createdAt sort for inventory keyset queries', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const store = new PostgresInventoryStore({ query } as never);

    await store.listBalances({ organizationId: principal.organizationId, sort: '-createdAt,-id' });
    expect(query.mock.calls[0]?.[0]).toMatch(/ORDER BY b\.created_at DESC, b\.id DESC/);
  });

  it('fails closed unsafe ISSUE mutations with the v1 transition problem', async () => {
    const createOperation = vi.fn();
    const store = { createOperation } as unknown as PostgresInventoryStore;
    const service = new InventoryService(store);

    await expect(service.createOperation(principal, {
      operationType: 'ISSUE',
      lines: [{ skuId: '00000000-0000-4000-8000-000000000907', quantity: '1', unit: 'PCS' }],
    }, 'request-4', {} as never)).rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { resourceType: 'ORGANIZATION', resourceId: principal.organizationId, currentState: 'V1_ISSUE_UNSUPPORTED' } });
    expect(createOperation).not.toHaveBeenCalled();
  });

  it('keeps payment scope misses on the frozen v1 command permission path', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) } as never;
    const store = new PostgresReceivablesStore({ query: vi.fn() } as never);
    const scopedPrincipal = { ...principal, scopes: new Map([
      ['PAYMENT', { resourceType: 'PAYMENT' as const, scopeType: 'GROUP_SET' as const, groupIds: ['00000000-0000-4000-8000-000000000908'] }],
    ]) };

    await expect(store.submitReview(client, {
      organizationId: principal.organizationId,
      actorUserId: principal.userId,
      principal: scopedPrincipal,
      requestId: 'request-5',
      paymentId: '00000000-0000-4000-8000-000000000909',
      expectedVersion: 1,
    })).rejects.toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
  });

  it('rejects reservation reversal before any projection mutation', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: '00000000-0000-4000-8000-000000000914', version: 1, operation_type: 'RESERVATION', status: 'POSTED' }] });
    const store = new PostgresInventoryStore({ query: vi.fn() } as never);

    await expect(store.reverseOperation({ query } as never, {
      organizationId: principal.organizationId,
      actorUserId: principal.userId,
      requestId: 'request-reservation-reversal',
      operationId: '00000000-0000-4000-8000-000000000914',
      expectedVersion: 1,
      reasonCode: 'DATA_CORRECTION',
      note: 'reject unsupported reservation reversal',
    })).rejects.toMatchObject({ code: 'REVERSAL_NOT_ALLOWED', status: 409 });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it.each(['ISSUE', 'RELEASE', 'EXPIRY_RELEASE'] as const)('fails closed before projection writes for v2 %s with a reservation identity', async (operationType) => {
    const operationId = '00000000-0000-4000-8000-000000000915';
    const reservationId = '00000000-0000-4000-8000-000000000916';
    const query = vi.fn().mockResolvedValue({ rows: [{ id: operationId, version: 1, operation_type: operationType, status: 'POSTED', reservation_id: reservationId }] });
    const store = new PostgresInventoryStore({ query: vi.fn() } as never);

    await expect(store.reverseOperation({ query } as never, {
      organizationId: principal.organizationId,
      actorUserId: principal.userId,
      requestId: `request-v2-${operationType}`,
      operationId,
      expectedVersion: 1,
      reasonCode: 'WRONG_QUANTITY',
      note: `reject ${operationType} reversal`,
      v2: true,
    })).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'RESERVATION_LINKED_REVERSAL_UNAVAILABLE' },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it.each(['ISSUE', 'RELEASE', 'EXPIRY_RELEASE'] as const)('fails closed before reading movements for v2 %s without a reservation identity', async (operationType) => {
    const operationId = '00000000-0000-4000-8000-000000000922';
    const query = vi.fn().mockResolvedValue({ rows: [{ id: operationId, version: 1, operation_type: operationType, status: 'POSTED', reservation_id: null }] });
    const store = new PostgresInventoryStore({ query: vi.fn() } as never);

    await expect(store.reverseOperation({ query } as never, {
      organizationId: principal.organizationId,
      actorUserId: principal.userId,
      requestId: `request-v2-empty-${operationType}`,
      operationId,
      expectedVersion: 1,
      v2: true,
    })).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'RESERVATION_LINKED_REVERSAL_UNAVAILABLE' },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('fails closed before projection locks for a legacy movement reservation association', async () => {
    const operationId = '00000000-0000-4000-8000-000000000917';
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('SELECT id,version,operation_type,status')) return { rows: [{ id: operationId, version: 1, operation_type: 'RECEIPT', status: 'POSTED', reservation_id: null }] };
      if (sql.includes('FROM inventory.movement')) return { rows: [{ id: '00000000-0000-4000-8000-000000000918', sku_id: '00000000-0000-4000-8000-000000000919', location_id: '00000000-0000-4000-8000-000000000920', quantity: '1.000000', on_hand_delta: '1.000000', reserved_delta: '0.000000', unit: 'PCS', movement_type: 'RECEIPT', reservation_id: null, reservation_line_id: '00000000-0000-4000-8000-000000000921' }] };
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    const store = new PostgresInventoryStore({ query: vi.fn() } as never);

    await expect(store.reverseOperation({ query } as never, {
      organizationId: principal.organizationId,
      actorUserId: principal.userId,
      requestId: 'request-v2-legacy-reservation-link',
      operationId,
      expectedVersion: 1,
      v2: true,
    })).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
      status: 409,
      meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'RESERVATION_LINKED_REVERSAL_UNAVAILABLE' },
    });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('rejects the v1 reservation release before producing an enum-invalid response', async () => {
    const releaseReservation = vi.fn();
    const store = { releaseReservation } as unknown as PostgresInventoryStore;
    const service = new InventoryService(store);

    await expect(service.releaseReservation(principal, '00000000-0000-4000-8000-000000000910', 1, 'request-6', {} as never))
      .rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409 });
    expect(releaseReservation).not.toHaveBeenCalled();
  });

  it('locks an eligible order before its payment for payment commands', async () => {
    const orderId = '00000000-0000-4000-8000-000000000911';
    const paymentId = '00000000-0000-4000-8000-000000000912';
    const queries: string[] = [];
    const client = {
      query: vi.fn(async (text: string) => {
        queries.push(text);
        if (text.includes('SELECT p.order_id')) return { rows: [{ order_id: orderId }] };
        if (text.includes('FROM orders.order_header') && text.includes('FOR UPDATE')) return { rows: [{ id: orderId }] };
        if (text.includes('FROM receivables.payment') && text.includes('FOR UPDATE')) return { rows: [{ id: paymentId, order_id: orderId }] };
        return { rows: [] };
      }),
    } as never;
    const ordersOwner = { getOrderForPayment: vi.fn().mockResolvedValue({ id: orderId }) };
    const store = new PostgresReceivablesStore({ query: vi.fn() } as never, undefined, ordersOwner as never);

    await (store as unknown as { lockPayment: (client: unknown, organizationId: string, id: string, principal: AuthorizationPrincipal) => Promise<unknown> })
      .lockPayment(client, principal.organizationId, paymentId, principal);
    const paymentLock = queries.findIndex((query) => query.includes('FROM receivables.payment') && query.includes('FOR UPDATE'));
    expect(ordersOwner.getOrderForPayment).toHaveBeenCalledWith(client, principal.organizationId, orderId, principal);
    expect(paymentLock).toBeGreaterThanOrEqual(0);
  });
});
