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
});
