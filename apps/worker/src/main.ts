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
import { PostgresInventoryLifecycleObservabilityStore } from '../../api/src/modules/inventory/infrastructure/postgres-inventory-lifecycle-observability.store.js';
import type { InventoryLifecycleObservabilityStore, LifecycleRunClaim } from '../../api/src/modules/inventory/application/inventory-lifecycle-observability.service.js';
import { INVENTORY_LIFECYCLE_SERVICE_CODE } from '../../api/src/common/security/command-actor.js';
import { isServicePrincipalValidationError, PostgresServicePrincipalStore, type ServicePrincipalFailureCategory } from '../../api/src/modules/identity/infrastructure/postgres-service-principal.store.js';
import { ControlledInventoryLifecycleAlertSink, DisabledInventoryLifecycleAlertSink, InventoryLifecycleAlertProcessor } from './inventory-lifecycle-alert-processor.js';
import { createNodemailerInventoryEmailTransport, EmailInventoryLifecycleAlertSink } from './inventory-email-alert-sink.js';

export function buildWorker(config: RuntimeConfig, pool: pg.Pool = new pg.Pool({ connectionString: config.databaseUrl, max: 4 })): { worker: OutboxWorker; pool: pg.Pool; inventoryLifecycle: InventoryLifecycleService; observability: InventoryLifecycleObservabilityStore; alertSink: ControlledInventoryLifecycleAlertSink | DisabledInventoryLifecycleAlertSink | EmailInventoryLifecycleAlertSink } {
  if (config.nodeEnv === 'production') throw new Error('Controlled file adapters are disabled in production.');
  const source = new CombinedOutboxSource(new PostgresOutboxSource(pool), new PostgresOutboxSource(pool, 'integration.identity_outbox_event'));
  const idempotency = new PostgresIdempotencyRepository(pool);
  const identityCommands = new IdentityCommandProcessor(new PostgresIdentityStore(pool), idempotency);
  const fileCommands = new FileCommandProcessor(new PostgresFilesStore(pool), idempotency, new ControlledFakeObjectStorageAdapter(), new ControlledFakeScanAdapter());
  const servicePrincipals = new PostgresServicePrincipalStore(pool);
  const observability = new PostgresInventoryLifecycleObservabilityStore(pool, servicePrincipals);
  const alertSink = config.inventoryLifecycleAlertSink === 'CONTROLLED'
    ? new ControlledInventoryLifecycleAlertSink()
    : config.inventoryLifecycleAlertSink === 'EMAIL'
      ? config.inventoryEmailAlert === undefined
        ? (() => { throw new Error('Email alert configuration is required when EMAIL sink is selected.'); })()
        : new EmailInventoryLifecycleAlertSink(config.inventoryEmailAlert, createNodemailerInventoryEmailTransport(config.inventoryEmailAlert))
      : new DisabledInventoryLifecycleAlertSink();
  const alertProcessor = new InventoryLifecycleAlertProcessor(alertSink, observability);
  const publisher: EventPublisher = {
    async publish(event) {
      await alertProcessor.process(event);
      await identityCommands.process(event);
      await fileCommands.process(event);
      process.stdout.write(JSON.stringify({ eventId: event.id, topic: event.topic }) + '\n');
    },
  };
  return { worker: new OutboxWorker(source, publisher), pool, inventoryLifecycle: new InventoryLifecycleService(pool, new PostgresInventoryStore(pool), new PostgresServicePrincipalStore(pool), observability), observability, alertSink };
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
  observability?: InventoryLifecycleObservabilityStore,
): Promise<InventoryLifecycleRoundResult> {
  let expiredCount = 0;
  let failed = false;
  const workerRunId = randomUUID();
  for (const tenant of tenants) {
    if ('failure' in tenant) {
      failed = true;
      if (observability !== undefined) {
        const discoveryFailure = {
          organizationId: tenant.organizationId,
          runKind: 'EXPIRY',
          workerRunId,
          requestId: randomUUID(),
          failureCode: tenant.failure,
          ...(tenant.servicePrincipalId === undefined ? {} : { observedServicePrincipalId: tenant.servicePrincipalId }),
        } as const;
        await observability.recordDiscoveryFailure(discoveryFailure);
      }
      writeError(JSON.stringify({ type: principalFailureEvent(tenant.failure), organizationId: tenant.organizationId, serviceCode: tenant.serviceCode, servicePrincipalId: tenant.servicePrincipalId, workerRunId, failureCategory: tenant.failure }));
      continue;
    }
    let expiryClaim: LifecycleRunClaim | undefined;
    let reconciliationClaim: LifecycleRunClaim | undefined;
    let expiryReplayed = false;
    let reconciliationReplayed = false;
    try {
      const requestId = randomUUID();
      if (observability !== undefined) {
        const begun = await observability.beginRun({ organizationId: tenant.organizationId, runKind: 'EXPIRY', workerRunId, requestId, servicePrincipalId: tenant.actor.servicePrincipalId });
        if ('replayed' in begun) {
          expiryReplayed = true;
          if (begun.status === 'SUCCEEDED') expiredCount += Number(begun.details.released ?? 0);
          else failed = true;
        } else {
          expiryClaim = begun;
        }
      }
      const expiryInput = expiryClaim === undefined
        ? { organizationId: tenant.organizationId, actor: tenant.actor, requestId }
        : { organizationId: tenant.organizationId, actor: tenant.actor, requestId, run: expiryClaim };
      const expired = expiryReplayed
        ? undefined
        : expiryClaim === undefined
          ? await inventoryLifecycle.expireReservations(expiryInput)
          : await withLifecycleHeartbeat(expiryClaim, observability!, () => inventoryLifecycle.expireReservations(expiryInput));
      if (expired !== undefined) expiredCount += expired.released;
      if (expiryClaim !== undefined && observability !== undefined) {
        if (expired === undefined) throw new Error('Expiry claim unexpectedly produced no result.');
        await observability.finishRun({ claim: expiryClaim, status: 'SUCCEEDED', details: { examined: expired.examined, released: expired.released, skipped: expired.skipped } });
        expiryClaim = undefined;
      }
      const reconciliationRequestId = randomUUID();
      if (observability !== undefined) {
        const begun = await observability.beginRun({ organizationId: tenant.organizationId, runKind: 'RECONCILIATION', workerRunId, requestId: reconciliationRequestId, servicePrincipalId: tenant.actor.servicePrincipalId });
        if ('replayed' in begun) {
          reconciliationReplayed = true;
          if (begun.status !== 'SUCCEEDED') failed = true;
        } else {
          reconciliationClaim = begun;
        }
      }
      const reconciliation = reconciliationReplayed
        ? undefined
        : reconciliationClaim === undefined
          ? await inventoryLifecycle.reconcile(tenant.organizationId)
          : await withLifecycleHeartbeat(reconciliationClaim, observability!, () => inventoryLifecycle.reconcile(tenant.organizationId, reconciliationClaim));
      if (reconciliation !== undefined && !reconciliation.healthy) {
        failed = true;
        if (reconciliationClaim !== undefined && observability !== undefined) {
          await observability.finishRun({ claim: reconciliationClaim, status: 'UNHEALTHY', failureCode: 'RECONCILIATION_MISMATCH', details: { checked: reconciliation.checked, mismatches: reconciliation.mismatches.length } });
          reconciliationClaim = undefined;
        }
        writeError(JSON.stringify({ type: 'inventory.reconciliation_failed', organizationId: tenant.organizationId, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, checked: reconciliation.checked, mismatches: reconciliation.mismatches, workerRunId, servicePrincipalId: tenant.actor.servicePrincipalId }));
      } else if (reconciliation !== undefined && reconciliationClaim !== undefined && observability !== undefined) {
        await observability.finishRun({ claim: reconciliationClaim, status: 'SUCCEEDED', details: { checked: reconciliation.checked } });
        reconciliationClaim = undefined;
      }
    } catch (error) {
      if (isServicePrincipalValidationError(error)) {
        failed = true;
        if (expiryClaim !== undefined && observability !== undefined) await observability.finishRun({ claim: expiryClaim, status: 'FAILED', failureCode: error.category, details: { servicePrincipalId: error.servicePrincipalId } });
        else if (reconciliationClaim !== undefined && observability !== undefined) await observability.finishRun({ claim: reconciliationClaim, status: 'FAILED', failureCode: error.category, details: { servicePrincipalId: error.servicePrincipalId } });
        else if (observability !== undefined) await observability.recordDiscoveryFailure({ organizationId: tenant.organizationId, runKind: 'EXPIRY', workerRunId, requestId: randomUUID(), failureCode: error.category, observedServicePrincipalId: error.servicePrincipalId });
        writeError(JSON.stringify({ type: principalFailureEvent(error.category), organizationId: tenant.organizationId, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE, servicePrincipalId: error.servicePrincipalId, workerRunId, failureCategory: error.category }));
        continue;
      }
      if (expiryClaim !== undefined && observability !== undefined) await observability.finishRun({ claim: expiryClaim, status: 'FAILED', failureCode: 'EXPIRY_EXECUTION_FAILED' });
      if (reconciliationClaim !== undefined && observability !== undefined) await observability.finishRun({ claim: reconciliationClaim, status: 'FAILED', failureCode: 'RECONCILIATION_EXECUTION_FAILED' });
      throw error;
    }
  }
  return { expiredCount, failed };
}

async function withLifecycleHeartbeat<T>(claim: LifecycleRunClaim, observability: InventoryLifecycleObservabilityStore, work: () => Promise<T>): Promise<T> {
  let heartbeatFailure: unknown;
  const timer = setInterval(() => {
    void observability.heartbeat(claim).catch((error: unknown) => { heartbeatFailure ??= error; });
  }, 10_000);
  try {
    const result = await work();
    if (heartbeatFailure !== undefined) throw heartbeatFailure;
    return result;
  } finally {
    clearInterval(timer);
  }
}

export async function runWorkerFromEnvironment(env: Record<string, string | undefined> = process.env): Promise<void> {
  const config = loadRuntimeConfig(env);
  validateInventoryExpiryEnvironment(config.nodeEnv, env);
  const { worker, pool, inventoryLifecycle, observability, alertSink } = buildWorker(config);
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
      const round = await runInventoryLifecycleOnce(inventoryLifecycle, tenants, undefined, observability);
      await observability.retain({ mismatchDays: 90, terminalDays: 365, limit: 500 });
      if (once && round.failed) throw new Error('Inventory lifecycle round failed.');
      if (once || stopping) break;
      if (processed === 0 && round.expiredCount === 0) await sleep(1000);
    } while (!stopping);
  } finally {
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
    await closeWorkerResources(alertSink, pool);
  }
}

export async function closeWorkerResources(alertSink: unknown, pool: Pick<pg.Pool, 'end'>): Promise<void> {
  let closeFailure = false;
  let poolFailure: unknown;
  try {
    if (typeof alertSink === 'object' && alertSink !== null && 'close' in alertSink && typeof alertSink.close === 'function') await alertSink.close();
  } catch {
    closeFailure = true;
  }
  try {
    await pool.end();
  } catch (error) {
    poolFailure = error;
  }
  if (closeFailure) throw new Error('EMAIL_SMTP_CLOSE_FAILED');
  if (poolFailure !== undefined) throw poolFailure;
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
