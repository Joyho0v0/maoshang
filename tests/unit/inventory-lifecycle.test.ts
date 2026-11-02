import { describe, expect, it, vi } from 'vitest';
import { InventoryLifecycleService } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle.service.js';
import type { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';
import { serviceCommandActor } from '../../apps/api/src/common/security/command-actor.js';

const organizationId = '00000000-0000-4000-8000-000000000901';
const servicePrincipalId = '00000000-0000-4000-8000-000000000902';
const reservationId = '00000000-0000-4000-8000-000000000903';

function clientWithCandidates(candidates: readonly Record<string, unknown>[]) {
  return {
    query: vi.fn(async (sql: string) => sql.includes('FROM inventory.reservation') && sql.includes('expires_at') ? { rows: candidates } : { rows: [] }),
    release: vi.fn(),
  };
}

function principalStore() {
  return { requireActiveInventoryLifecyclePrincipal: vi.fn().mockResolvedValue(serviceCommandActor(servicePrincipalId)), discoverInventoryLifecycleTenants: vi.fn(), provisionInventoryLifecyclePrincipal: vi.fn() };
}

describe('inventory lifecycle worker commands', () => {
  it('uses the owning release command and commits one expiry transaction', async () => {
    const client = clientWithCandidates([{ id: reservationId, order_id: null, payment_id: null, version: 4 }]);
    const pool = { connect: vi.fn().mockResolvedValue(client), query: vi.fn() };
    const releaseReservationCommand = vi.fn().mockResolvedValue({ operationId: 'operation-1' });
    const service = new InventoryLifecycleService(pool as never, { releaseReservationCommand } as unknown as PostgresInventoryStore, principalStore());

    await expect(service.expireReservations({ organizationId, actor: serviceCommandActor(servicePrincipalId), requestId: 'expiry-1' })).resolves.toEqual({ examined: 1, released: 1, skipped: 0 });
    expect(releaseReservationCommand).toHaveBeenCalledWith(client, expect.objectContaining({ reservationId, expectedVersion: 4, operationType: 'EXPIRY_RELEASE', reasonCode: 'EXPIRY' }));
    const candidateQuery = client.query.mock.calls.find(([sql]) => typeof sql === 'string' && sql.includes('FROM inventory.reservation') && sql.includes('expires_at'))?.[0] as string | undefined;
    expect(candidateQuery).not.toMatch(/FOR UPDATE/i);
    expect(client.query).toHaveBeenCalledWith('BEGIN');
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });

  it('skips a linked reservation after the owning payment/order became terminal', async () => {
    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM inventory.reservation') && sql.includes('expires_at')) return { rows: [{ id: reservationId, order_id: 'order-1', payment_id: 'payment-1', version: 2 }] };
        if (sql.includes('FROM orders.order_header')) return { rows: [{ order_status: 'CANCELLED', order_stage: 'INITIAL_CONTACT', payment_status: 'APPROVED', payment_type: 'DEPOSIT' }] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn().mockResolvedValue(client), query: vi.fn() };
    const releaseReservationCommand = vi.fn();
    const service = new InventoryLifecycleService(pool as never, { releaseReservationCommand } as unknown as PostgresInventoryStore, principalStore());

    await expect(service.expireReservations({ organizationId, actor: serviceCommandActor(servicePrincipalId), requestId: 'expiry-terminal-1' })).resolves.toEqual({ examined: 1, released: 0, skipped: 1 });
    expect(releaseReservationCommand).not.toHaveBeenCalled();
  });

  it('retries serialization/deadlock failures at most twice after rollback', async () => {
    const deadlock = Object.assign(new Error('deadlock'), { code: '40P01' });
    const first = { query: vi.fn().mockImplementation(async (sql: string) => { if (sql === 'BEGIN') return { rows: [] }; if (sql === 'ROLLBACK') return { rows: [] }; throw deadlock; }), release: vi.fn() };
    const second = clientWithCandidates([]);
    const pool = { connect: vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second), query: vi.fn() };
    const service = new InventoryLifecycleService(pool as never, {} as PostgresInventoryStore, principalStore());

    await expect(service.expireReservations({ organizationId, actor: serviceCommandActor(servicePrincipalId), requestId: 'expiry-2' })).resolves.toEqual({ examined: 0, released: 0, skipped: 0 });
    expect(pool.connect).toHaveBeenCalledTimes(2);
    expect(first.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('reports reconciliation drift without mutating projections', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ balance_id: 'balance-1', sku_id: 'sku-1', location_id: 'location-1', actual_on_hand: '3.000000', actual_reserved: '1.000000', expected_on_hand: '2.000000', movement_reserved: '1.000000', active_reserved: '1.000000' }] });
    const pool = { query, connect: vi.fn() };
    const service = new InventoryLifecycleService(pool as never, {} as PostgresInventoryStore);

    await expect(service.reconcile(organizationId)).resolves.toMatchObject({ healthy: false, checked: 1, mismatches: [{ balanceId: 'balance-1' }] });
    await expect(service.assertReconciled(organizationId)).rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409 });
    expect(pool.connect).not.toHaveBeenCalled();
  });
});
