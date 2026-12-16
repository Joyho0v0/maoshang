import { describe, expect, it, vi } from 'vitest';
import { buildWorker, closeWorkerResources, runInventoryLifecycleOnce, validateInventoryExpiryEnvironment } from '../../apps/worker/src/main.js';
import { OutboxRetryAtError, OutboxWorker, type OutboxEvent } from '../../apps/worker/src/worker.js';
import { INVENTORY_LIFECYCLE_SERVICE_CODE, serviceCommandActor } from '../../apps/api/src/common/security/command-actor.js';
import { loadRuntimeConfig, type RuntimeConfig } from '../../apps/api/src/config/runtime-config.js';
import { EmailInventoryLifecycleAlertSink } from '../../apps/worker/src/inventory-email-alert-sink.js';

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

  it('defers alert backoff without consuming the ordinary outbox failure budget', async () => {
    const deferred: Array<{ id: string; retryAt: Date }> = [];
    const failed: string[] = [];
    const worker = new OutboxWorker(
      { claimBatch: async () => [{ id: 'event-backoff', topic: 'inventory.lifecycle.alert.opened', payload: {}, claimToken: Buffer.alloc(32, 1) }], markPublished: async () => undefined, markFailed: async (id) => { failed.push(id); }, defer: async (id, retryAt) => { deferred.push({ id, retryAt }); } },
      { publish: async () => { throw new OutboxRetryAtError(new Date('2026-11-02T00:01:00.000Z')); } },
    );

    await expect(worker.runOnce()).resolves.toBe(1);
    expect(deferred).toEqual([{ id: 'event-backoff', retryAt: new Date('2026-11-02T00:01:00.000Z') }]);
    expect(failed).toEqual([]);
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

    await expect(runInventoryLifecycleOnce(lifecycle as never, [tenant], (line) => alerts.push(line))).resolves.toMatchObject({ expiredCount: 0, failed: true });
    await expect(runInventoryLifecycleOnce(lifecycle as never, [tenant], (line) => alerts.push(line))).resolves.toMatchObject({ expiredCount: 0, failed: true });

    expect(lifecycle.expireReservations).toHaveBeenCalledTimes(2);
    expect(lifecycle.reconcile).toHaveBeenCalledTimes(2);
    expect(alerts).toHaveLength(2);
    expect(alerts.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, checked: 1, mismatches: expect.any(Array), servicePrincipalId: tenant.actor.servicePrincipalId, workerRunId: expect.any(String) }),
      expect.objectContaining({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, checked: 1, mismatches: expect.any(Array), servicePrincipalId: tenant.actor.servicePrincipalId, workerRunId: expect.any(String) }),
    ]);
  });

  it('isolates a principal revalidation failure and continues the same round', async () => {
    const first = { organizationId: '00000000-0000-4000-8000-000000000906', actor: serviceCommandActor('00000000-0000-4000-8000-000000000907') };
    const second = { organizationId: '00000000-0000-4000-8000-000000000908', actor: serviceCommandActor('00000000-0000-4000-8000-000000000909') };
    const lifecycle = {
      expireReservations: vi.fn()
        .mockRejectedValueOnce(Object.assign(new Error('principal disabled'), {
          kind: 'SERVICE_PRINCIPAL_VALIDATION',
          category: 'SERVICE_PRINCIPAL_DISABLED',
          organizationId: first.organizationId,
          servicePrincipalId: first.actor.servicePrincipalId,
        }))
        .mockResolvedValueOnce({ examined: 1, released: 1, skipped: 0 }),
      reconcile: vi.fn().mockResolvedValue({ healthy: true, checked: 1, mismatches: [] }),
    };
    const alerts: string[] = [];

    await expect(runInventoryLifecycleOnce(lifecycle as never, [first, second], (line) => alerts.push(line))).resolves.toEqual({ expiredCount: 1, failed: true });
    expect(lifecycle.expireReservations).toHaveBeenCalledTimes(2);
    expect(lifecycle.reconcile).toHaveBeenCalledWith(second.organizationId);
    expect(JSON.parse(alerts[0]!)).toEqual(expect.objectContaining({
      type: 'inventory.expiry_service_principal_disabled',
      organizationId: first.organizationId,
      servicePrincipalId: first.actor.servicePrincipalId,
      serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE,
      failureCategory: 'SERVICE_PRINCIPAL_DISABLED',
      workerRunId: expect.any(String),
    }));
  });

  it('does not execute a tenant whose service principal discovery failed', async () => {
    const lifecycle = {
      expireReservations: vi.fn(),
      reconcile: vi.fn(),
    };
    const alerts: string[] = [];
    await expect(runInventoryLifecycleOnce(lifecycle as never, [
      { organizationId: '00000000-0000-4000-8000-000000000906', failure: 'SERVICE_PRINCIPAL_MISSING', serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE },
    ], (line) => alerts.push(line))).resolves.toEqual({ expiredCount: 0, failed: true });

    expect(lifecycle.expireReservations).not.toHaveBeenCalled();
    expect(lifecycle.reconcile).not.toHaveBeenCalled();
    expect(JSON.parse(alerts[0]!)).toEqual(expect.objectContaining({
      type: 'inventory.expiry_service_principal_missing',
      organizationId: '00000000-0000-4000-8000-000000000906',
      serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE,
      failureCategory: 'SERVICE_PRINCIPAL_MISSING',
      workerRunId: expect.any(String),
    }));
  });

  it('records separately fenced expiry and reconciliation runs', async () => {
    const tenant = { organizationId: '00000000-0000-4000-8000-000000000910', actor: serviceCommandActor('00000000-0000-4000-8000-000000000911') };
    const lifecycle = {
      expireReservations: vi.fn().mockResolvedValue({ examined: 2, released: 2, skipped: 0 }),
      reconcile: vi.fn().mockResolvedValue({ healthy: true, checked: 3, mismatches: [] }),
    };
    const observability = {
      beginRun: vi.fn(async (input: { runKind: 'EXPIRY' | 'RECONCILIATION'; workerRunId: string; requestId: string; organizationId: string; servicePrincipalId: string }) => ({ ...input, runId: `${input.runKind}-run`, ownerToken: Buffer.alloc(32, 1) })),
      finishRun: vi.fn().mockResolvedValue(undefined),
    };

    await expect(runInventoryLifecycleOnce(lifecycle as never, [tenant], undefined, observability as never)).resolves.toEqual({ expiredCount: 2, failed: false });
    expect(observability.beginRun).toHaveBeenCalledTimes(2);
    expect(observability.beginRun.mock.calls.map(([input]) => input.runKind)).toEqual(['EXPIRY', 'RECONCILIATION']);
    expect(observability.finishRun).toHaveBeenCalledTimes(2);
    expect(observability.finishRun.mock.calls.map(([input]) => [input.claim.runKind, input.status])).toEqual([
      ['EXPIRY', 'SUCCEEDED'],
      ['RECONCILIATION', 'SUCCEEDED'],
    ]);
    expect(lifecycle.expireReservations).toHaveBeenCalledWith(expect.objectContaining({ run: expect.objectContaining({ runKind: 'EXPIRY' }) }));
    expect(lifecycle.reconcile).toHaveBeenCalledWith(tenant.organizationId, expect.objectContaining({ runKind: 'RECONCILIATION' }));
  });

  it('rejects legacy, partial, and production service-principal overrides', () => {
    expect(() => validateInventoryExpiryEnvironment('test', { INVENTORY_EXPIRY_ACTOR_USER_ID: 'user-1' })).toThrow(/ACTOR_USER_ID/);
    expect(() => validateInventoryExpiryEnvironment('test', { INVENTORY_EXPIRY_ORGANIZATION_ID: 'org-1' })).toThrow(/both organization and service principal/);
    expect(() => validateInventoryExpiryEnvironment('production', { INVENTORY_EXPIRY_ORGANIZATION_ID: 'org-1', INVENTORY_EXPIRY_SERVICE_PRINCIPAL_ID: 'service-1' })).toThrow(/production/);
    expect(() => validateInventoryExpiryEnvironment('test', { INVENTORY_EXPIRY_ORGANIZATION_ID: 'org-1', INVENTORY_EXPIRY_SERVICE_PRINCIPAL_ID: 'service-1' })).not.toThrow();
  });

  it('wires EMAIL as the selected sink without opening a network connection', async () => {
    const config: RuntimeConfig = {
      nodeEnv: 'test', databaseUrl: 'postgres://localhost/db', sessionSecret: 's'.repeat(32), inventoryLifecycleAlertSink: 'EMAIL',
      inventoryEmailAlert: {
        routeName: '我的测试邮箱', fromName: 'Autoflow Inventory Alerts', messageIdDomain: 'alerts.example.test', smtpHost: 'smtp.example.test', smtpPort: 587,
        tlsMode: 'STARTTLS_REQUIRED', authMethod: 'AUTO', secretFile: '/tmp/fake-secret.json', smtpUsername: 'fake-user@example.test', smtpSecret: 'fake-secret',
        fromAddress: 'alerts@example.test', toAddress: 'test-recipient@example.test',
      },
    };
    const built = buildWorker(config, {} as never);
    expect(built.alertSink).toBeInstanceOf(EmailInventoryLifecycleAlertSink);
    if ('close' in built.alertSink) await built.alertSink.close();
  });

  it('constructs with the existing shared short cursor key', () => {
    const config = loadRuntimeConfig({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://localhost/db',
      SESSION_SECRET: 's'.repeat(32),
      V2_CURSOR_SECRET: 'legacy-short-key',
    });
    const pool = {} as never;

    const built = buildWorker(config, pool);

    expect(built.worker).toBeInstanceOf(OutboxWorker);
    expect(built.pool).toBe(pool);
  });

  it('always ends the database pool when the alert sink close fails', async () => {
    const close = vi.fn().mockRejectedValue(new Error('provider response must not leak'));
    const end = vi.fn().mockResolvedValue(undefined);
    await expect(closeWorkerResources({ close }, { end })).rejects.toThrow('EMAIL_SMTP_CLOSE_FAILED');
    expect(close).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });
});
