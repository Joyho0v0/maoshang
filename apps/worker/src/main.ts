import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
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
import { INVENTORY_LIFECYCLE_SERVICE_CODE } from '../../api/src/common/security/command-actor.js';
import { isServicePrincipalValidationError, PostgresServicePrincipalStore, type ServicePrincipalFailureCategory } from '../../api/src/modules/identity/infrastructure/postgres-service-principal.store.js';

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
  return { worker: new OutboxWorker(source, publisher), pool, inventoryLifecycle: new InventoryLifecycleService(pool, new PostgresInventoryStore(pool), new PostgresServicePrincipalStore(pool)) };
}

export interface InventoryLifecycleRoundResult {
  expiredCount: number;
  failed: boolean;
}

export function validateInventoryExpiryEnvironment(nodeEnv: string, env: Record<string, string | undefined>): void {
  if (env.INVENTORY_EXPIRY_ACTOR_USER_ID !== undefined) throw new Error('INVENTORY_EXPIRY_ACTOR_USER_ID is not supported; configure a service principal.');
  const organizationId = env.INVENTORY_EXPIRY_ORGANIZATION_ID;
  const servicePrincipalId = env.INVENTORY_EXPIRY_SERVICE_PRINCIPAL_ID;
  if ((organizationId === undefined) !== (servicePrincipalId === undefined)) throw new Error('Inventory expiry override requires both organization and service principal IDs.');
  if (nodeEnv === 'production' && (organizationId !== undefined || servicePrincipalId !== undefined)) throw new Error('Inventory expiry overrides are disabled in production.');
}

function principalFailureEvent(category: ServicePrincipalFailureCategory): string {
  if (category === 'SERVICE_PRINCIPAL_MISSING') return 'inventory.expiry_service_principal_missing';
  if (category === 'SERVICE_PRINCIPAL_DISABLED') return 'inventory.expiry_service_principal_disabled';
  return 'inventory.expiry_service_principal_invalid';
}

export async function runInventoryLifecycleOnce(
  inventoryLifecycle: Pick<InventoryLifecycleService, 'expireReservations' | 'reconcile'>,
  tenants: readonly InventoryExpiryTenant[],
  writeError: (line: string) => void = (line) => process.stderr.write(`${line}\n`),
): Promise<InventoryLifecycleRoundResult> {
  let expiredCount = 0;
  let failed = false;
  const workerRunId = randomUUID();
  for (const tenant of tenants) {
    if ('failure' in tenant) {
      failed = true;
      writeError(JSON.stringify({ type: principalFailureEvent(tenant.failure), organizationId: tenant.organizationId, serviceCode: tenant.serviceCode, servicePrincipalId: tenant.servicePrincipalId, workerRunId, failureCategory: tenant.failure }));
      continue;
    }
    try {
      const expired = await inventoryLifecycle.expireReservations({ organizationId: tenant.organizationId, actor: tenant.actor, requestId: randomUUID() });
      expiredCount += expired.released;
      const reconciliation = await inventoryLifecycle.reconcile(tenant.organizationId);
      if (!reconciliation.healthy) {
        failed = true;
        writeError(JSON.stringify({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, checked: reconciliation.checked, mismatches: reconciliation.mismatches, workerRunId, servicePrincipalId: tenant.actor.servicePrincipalId }));
      }
    } catch (error) {
      if (!isServicePrincipalValidationError(error)) throw error;
      failed = true;
      writeError(JSON.stringify({ type: principalFailureEvent(error.category), organizationId: tenant.organizationId, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, servicePrincipalId: error.servicePrincipalId, workerRunId, failureCategory: error.category }));
    }
  }
  return { expiredCount, failed };
}

export async function runWorkerFromEnvironment(env: Record<string, string | undefined> = process.env): Promise<void> {
  const config = loadRuntimeConfig(env);
  validateInventoryExpiryEnvironment(config.nodeEnv, env);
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
      const configuredServicePrincipalId = env.INVENTORY_EXPIRY_SERVICE_PRINCIPAL_ID;
      const discovered = await inventoryLifecycle.listExpiryTenants();
      const tenants = configuredOrganizationId !== undefined && configuredServicePrincipalId !== undefined
        ? discovered.filter((tenant) => 'actor' in tenant && tenant.organizationId === configuredOrganizationId && tenant.actor.servicePrincipalId === configuredServicePrincipalId)
        : discovered;
      if (configuredOrganizationId !== undefined && configuredServicePrincipalId !== undefined && tenants.length === 0) throw new Error('Configured inventory expiry service principal is not an active tenant identity with due work.');
      const round = await runInventoryLifecycleOnce(inventoryLifecycle, tenants);
      if (once && round.failed) throw new Error('Inventory lifecycle round failed.');
      if (once || stopping) break;
      if (processed === 0 && round.expiredCount === 0) await sleep(1000);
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
