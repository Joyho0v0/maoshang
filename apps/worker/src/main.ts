import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { loadRuntimeConfig, type RuntimeConfig } from '../../api/src/config/runtime-config.js';
import { PostgresOutboxSource } from './postgres-outbox-source.js';
import { CombinedOutboxSource } from './combined-outbox-source.js';
import { OutboxWorker, type EventPublisher } from './worker.js';
import { IdentityCommandProcessor } from './identity-command-processor.js';
import { PostgresIdentityStore } from '../../api/src/modules/identity/infrastructure/postgres-identity.store.js';
import { PostgresIdempotencyRepository } from '../../api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { PostgresFilesStore } from '../../api/src/modules/files/infrastructure/postgres-files.store.js';
import { ControlledFakeObjectStorageAdapter, ControlledFakeScanAdapter } from '../../api/src/modules/files/infrastructure/file-adapters.js';
import { FileCommandProcessor } from './file-command-processor.js';
import { InventoryLifecycleService, type InventoryExpiryTenant } from '../../api/src/modules/inventory/application/inventory-lifecycle.service.js';
import { PostgresInventoryStore } from '../../api/src/modules/inventory/infrastructure/postgres-inventory.store.js';

export function buildWorker(config: RuntimeConfig, pool: pg.Pool = new pg.Pool({ connectionString: config.databaseUrl, max: 4 })): { worker: OutboxWorker; pool: pg.Pool; inventoryLifecycle: InventoryLifecycleService } {
  if (config.nodeEnv === 'production') throw new Error('Controlled file adapters are disabled in production.');
  const source = new CombinedOutboxSource(new PostgresOutboxSource(pool), new PostgresOutboxSource(pool, 'integration.identity_outbox_event'));
  const idempotency = new PostgresIdempotencyRepository(pool);
  const identityCommands = new IdentityCommandProcessor(new PostgresIdentityStore(pool), idempotency);
  const fileCommands = new FileCommandProcessor(new PostgresFilesStore(pool), idempotency, new ControlledFakeObjectStorageAdapter(), new ControlledFakeScanAdapter());
  const publisher: EventPublisher = {
    async publish(event) {
      await identityCommands.process(event);
      await fileCommands.process(event);
      process.stdout.write(JSON.stringify({ eventId: event.id, topic: event.topic }) + '\n');
    },
  };
  return { worker: new OutboxWorker(source, publisher), pool, inventoryLifecycle: new InventoryLifecycleService(pool, new PostgresInventoryStore(pool)) };
}

export async function runInventoryLifecycleOnce(
  inventoryLifecycle: Pick<InventoryLifecycleService, 'expireReservations' | 'reconcile'>,
  tenants: readonly InventoryExpiryTenant[],
  writeError: (line: string) => void = (line) => process.stderr.write(`${line}\n`),
): Promise<number> {
  let expiredCount = 0;
  for (const tenant of tenants) {
    const expired = await inventoryLifecycle.expireReservations({ organizationId: tenant.organizationId, actorUserId: tenant.actorUserId, requestId: `inventory-expiry-worker:${tenant.organizationId}:${new Date().toISOString()}` });
    expiredCount += expired.released;
    const reconciliation = await inventoryLifecycle.reconcile(tenant.organizationId);
    if (!reconciliation.healthy) writeError(JSON.stringify({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, checked: reconciliation.checked, mismatches: reconciliation.mismatches }));
  }
  return expiredCount;
}

export async function runWorkerFromEnvironment(env: Record<string, string | undefined> = process.env): Promise<void> {
  const config = loadRuntimeConfig(env);
  const { worker, pool, inventoryLifecycle } = buildWorker(config);
  const once = env.WORKER_ONCE === 'true';
  let stopping = false;
  const stop = () => { stopping = true; };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  try {
    do {
      const processed = await worker.runOnce();
      const configuredOrganizationId = env.INVENTORY_EXPIRY_ORGANIZATION_ID;
      const configuredActorUserId = env.INVENTORY_EXPIRY_ACTOR_USER_ID;
      const tenants = configuredOrganizationId !== undefined && configuredActorUserId !== undefined
        ? [{ organizationId: configuredOrganizationId, actorUserId: configuredActorUserId }]
        : await inventoryLifecycle.listExpiryTenants();
      const expiredCount = await runInventoryLifecycleOnce(inventoryLifecycle, tenants);
      if (once || stopping) break;
      if (processed === 0 && expiredCount === 0) await sleep(1000);
    } while (!stopping);
  } finally {
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
    await pool.end();
  }
}

export async function runWorkerOnce(source: ConstructorParameters<typeof OutboxWorker>[0], publisher: ConstructorParameters<typeof OutboxWorker>[1]): Promise<number> {
  return new OutboxWorker(source, publisher).runOnce();
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await runWorkerFromEnvironment();
  } catch (error) {
    process.stderr.write(error instanceof Error ? `${error.message}\n` : 'Unable to start worker.\n');
    process.exitCode = 1;
  }
}
