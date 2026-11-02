import { describe, expect, it, vi } from 'vitest';
import { runInventoryLifecycleOnce } from '../../apps/worker/src/main.js';
import { OutboxWorker, type OutboxEvent } from '../../apps/worker/src/worker.js';
import { serviceCommandActor } from '../../apps/api/src/common/security/command-actor.js';

describe('transactional outbox worker entry point', () => {
  it('publishes and acknowledges each claimed event exactly once per run', async () => {
    const events: OutboxEvent[] = [{ id: 'event-1', topic: 'CustomerCreated', payload: { customerId: 'customer-1' } }];
    const published: string[] = [];
    const acknowledged: string[] = [];
    const worker = new OutboxWorker(
      { claimBatch: async () => events, markPublished: async (id) => { acknowledged.push(id); } },
      { publish: async (event) => { published.push(event.id); } },
    );

    await expect(worker.runOnce()).resolves.toBe(1);
    expect(published).toEqual(['event-1']);
    expect(acknowledged).toEqual(['event-1']);
  });

  it('does not acknowledge a failed publish and records a retryable failure', async () => {
    const failed: string[] = [];
    const worker = new OutboxWorker(
      { claimBatch: async () => [{ id: 'event-1', topic: 'CustomerCreated', payload: {} }], markPublished: async () => undefined, markFailed: async (id) => { failed.push(id); } },
      { publish: async () => { throw new Error('broker unavailable'); } },
    );

    await expect(worker.runOnce()).rejects.toThrow('broker unavailable');
    expect(failed).toEqual(['event-1']);
  });

  it('emits a structured reconciliation alert and remains repeatable for the same mismatch', async () => {
    const lifecycle = {
      expireReservations: vi.fn().mockResolvedValue({ examined: 1, released: 0, skipped: 1 }),
      reconcile: vi.fn().mockResolvedValue({
        healthy: false,
        checked: 1,
        mismatches: [{ balanceId: 'balance-1', skuId: 'sku-1', locationId: 'location-1', actualOnHand: '3.000000', expectedOnHand: '2.000000', actualReserved: '1.000000', movementReserved: '1.000000', activeReserved: '1.000000' }],
      }),
    };
    const alerts: string[] = [];
    const tenant = { organizationId: '00000000-0000-4000-8000-000000000901', actor: serviceCommandActor('00000000-0000-4000-8000-000000000902') };

    await expect(runInventoryLifecycleOnce(lifecycle as never, [tenant], (line) => alerts.push(line))).resolves.toBe(0);
    await expect(runInventoryLifecycleOnce(lifecycle as never, [tenant], (line) => alerts.push(line))).resolves.toBe(0);

    expect(lifecycle.expireReservations).toHaveBeenCalledTimes(2);
    expect(lifecycle.reconcile).toHaveBeenCalledTimes(2);
    expect(alerts).toHaveLength(2);
    expect(alerts.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, checked: 1, mismatches: expect.any(Array), servicePrincipalId: tenant.actor.servicePrincipalId, workerRunId: expect.any(String) }),
      expect.objectContaining({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, checked: 1, mismatches: expect.any(Array), servicePrincipalId: tenant.actor.servicePrincipalId, workerRunId: expect.any(String) }),
    ]);
  });

  it('does not execute a tenant whose service principal discovery failed', async () => {
    const lifecycle = {
      expireReservations: vi.fn(),
      reconcile: vi.fn(),
    };
    const alerts: string[] = [];
    await expect(runInventoryLifecycleOnce(lifecycle as never, [
      { organizationId: '00000000-0000-4000-8000-000000000906', failure: 'SERVICE_PRINCIPAL_MISSING' },
    ], (line) => alerts.push(line))).resolves.toBe(0);

    expect(lifecycle.expireReservations).not.toHaveBeenCalled();
    expect(lifecycle.reconcile).not.toHaveBeenCalled();
    expect(JSON.parse(alerts[0]!)).toEqual(expect.objectContaining({
      type: 'inventory.expiry_service_principal_missing',
      organizationId: '00000000-0000-4000-8000-000000000906',
      failureCategory: 'SERVICE_PRINCIPAL_MISSING',
      workerRunId: expect.any(String),
    }));
  });
});
