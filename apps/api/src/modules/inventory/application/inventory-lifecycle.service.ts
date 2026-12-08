import type { Pool, PoolClient } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { assertInventoryCommandActor, type ServiceCommandActor } from '../../../common/security/command-actor.js';
import { PostgresServicePrincipalStore, type InventoryExpiryTenant, type ServicePrincipalStore } from '../../identity/infrastructure/postgres-service-principal.store.js';
import type { PostgresInventoryStore } from '../infrastructure/postgres-inventory.store.js';
import type { InventoryLifecycleObservabilityStore, LifecycleRunClaim } from './inventory-lifecycle-observability.service.js';

export interface ReservationExpiryRun {
  examined: number;
  released: number;
  skipped: number;
}

export interface InventoryReconciliationMismatch {
  balanceId: string;
  skuId: string;
  locationId: string;
  actualOnHand: string;
  expectedOnHand: string;
  actualReserved: string;
  movementReserved: string;
  activeReserved: string;
}

export interface InventoryReconciliationResult {
  healthy: boolean;
  checked: number;
  mismatches: readonly InventoryReconciliationMismatch[];
}

export type { InventoryExpiryTenant } from '../../identity/infrastructure/postgres-service-principal.store.js';

/**
 * Inventory-owned background commands. The worker calls this service; it never
 * mutates a projection directly and therefore shares the same release command
 * and ledger/audit/outbox transaction as HTTP mutations.
 */
export class InventoryLifecycleService {
  constructor(
    private readonly pool: Pool,
    private readonly inventory: PostgresInventoryStore,
    private readonly servicePrincipals: ServicePrincipalStore = new PostgresServicePrincipalStore(pool),
    private readonly observability?: InventoryLifecycleObservabilityStore,
  ) {}

  async listExpiryTenants(): Promise<readonly InventoryExpiryTenant[]> {
    return this.servicePrincipals.discoverInventoryLifecycleTenants();
  }

  async expireReservations(input: { organizationId: string; actor: ServiceCommandActor; requestId: string; limit?: number; run?: LifecycleRunClaim }): Promise<ReservationExpiryRun> {
    const limit = Math.max(1, Math.min(100, input.limit ?? 50));
    return this.withTransaction(async (client) => {
      assertInventoryCommandActor(input.actor, 'EXPIRY_RELEASE');
      // The service identity is locked before any business aggregate. This
      // makes disabling a principal an explicit, observable failure and keeps
      // the expiry transaction in the global service → order → payment →
      // balance → reservation order.
      const actor = await this.servicePrincipals.requireActiveInventoryLifecyclePrincipal(client, input.organizationId, input.actor.servicePrincipalId);
      const candidates = (await client.query<{
        id: string;
        order_id: string | null;
        payment_id: string | null;
        version: number;
      }>(
        `SELECT id,order_id,payment_id,version
           FROM inventory.reservation
          WHERE organization_id=$1
            AND status IN ('ACTIVE','PARTIALLY_CONSUMED')
            AND expires_at IS NOT NULL
            AND expires_at <= clock_timestamp()
          ORDER BY order_id NULLS FIRST,payment_id NULLS FIRST,id
          LIMIT $2`,
        [input.organizationId, limit],
      )).rows;
      if (candidates.length === 0) {
        const empty = { examined: 0, released: 0, skipped: 0 };
        if (input.run !== undefined && this.observability !== undefined) await this.observability.recordExpiryBatch(client, input.run, empty);
        return empty;
      }

      // Lock the owning aggregates in stable order before Inventory balances or
      // reservations. Commands that race expiry either wait here or observe a
      // new version and safely skip without creating a second ledger entry.
      const orderIds = [...new Set(candidates.flatMap((candidate) => candidate.order_id === null ? [] : [candidate.order_id]))].sort();
      const paymentIds = [...new Set(candidates.flatMap((candidate) => candidate.payment_id === null ? [] : [candidate.payment_id]))].sort();
      if (orderIds.length > 0) await client.query('SELECT id FROM orders.order_header WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE', [input.organizationId, orderIds]);
      if (paymentIds.length > 0) await client.query('SELECT id FROM receivables.payment WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE', [input.organizationId, paymentIds]);

      let released = 0;
      let skipped = 0;
      for (const candidate of candidates) {
        try {
          if (candidate.order_id !== null || candidate.payment_id !== null) {
            const ownership = (await client.query<{ order_status: string; order_stage: string; payment_status: string; payment_type: string }>(
              `SELECT o.status AS order_status,o.stage AS order_stage,p.status AS payment_status,p.payment_type
                 FROM orders.order_header o
                 LEFT JOIN receivables.payment p ON p.organization_id=o.organization_id AND p.id=$3
                WHERE o.organization_id=$1 AND o.id=$2`,
              [input.organizationId, candidate.order_id, candidate.payment_id],
            )).rows[0];
            // Expiry is an owning command only while the linked deposit is
            // still approved and the order is not terminal. A concurrent
            // cancel/reverse therefore wins without creating a second ledger.
            if (ownership === undefined || ownership.payment_status !== 'APPROVED' || ownership.payment_type !== 'DEPOSIT' || ['CANCELLED', 'FULFILLED'].includes(ownership.order_status) || ownership.order_stage === 'CLOSED') {
              skipped += 1;
              continue;
            }
          }
          await this.inventory.releaseReservationCommand(client, {
            organizationId: input.organizationId,
            actor,
            requestId: input.requestId,
            reservationId: candidate.id,
            expectedVersion: Number(candidate.version),
            operationType: 'EXPIRY_RELEASE',
            reasonCode: 'EXPIRY',
            note: 'Reservation expired and released by the inventory worker.',
          });
          released += 1;
        } catch (error) {
          if (error instanceof DomainProblemError && ['VERSION_CONFLICT', 'STATE_CONFLICT', 'RESOURCE_NOT_FOUND'].includes(error.code)) {
            skipped += 1;
            continue;
          }
          throw error;
        }
      }
      const result = { examined: candidates.length, released, skipped };
      if (input.run !== undefined && this.observability !== undefined) await this.observability.recordExpiryBatch(client, input.run, result);
      return result;
    }, input.requestId);
  }

  async reconcile(organizationId: string, run?: LifecycleRunClaim): Promise<InventoryReconciliationResult> {
    const query = `SELECT b.id AS balance_id,b.sku_id,b.location_id,b.on_hand::text AS actual_on_hand,b.reserved::text AS actual_reserved,
              COALESCE(SUM(m.on_hand_delta),0)::numeric::text AS expected_on_hand,
              COALESCE(SUM(m.reserved_delta),0)::numeric::text AS movement_reserved,
              COALESCE((SELECT SUM(rl.active_quantity) FROM inventory.reservation_line rl
                         WHERE rl.organization_id=b.organization_id AND rl.sku_id=b.sku_id AND rl.location_id=b.location_id),0)::numeric::text AS active_reserved
         FROM inventory.balance b
         LEFT JOIN inventory.movement m ON m.organization_id=b.organization_id AND m.sku_id=b.sku_id AND m.location_id=b.location_id
        WHERE b.organization_id=$1
        GROUP BY b.id,b.organization_id,b.sku_id,b.location_id,b.on_hand,b.reserved
        ORDER BY b.location_id,b.sku_id,b.id`;
    if (run === undefined || this.observability === undefined) {
      const rows = (await this.pool.query<{
        balance_id: string;
        sku_id: string;
        location_id: string;
        actual_on_hand: string;
        actual_reserved: string;
        expected_on_hand: string;
        movement_reserved: string;
        active_reserved: string;
      }>(query, [organizationId])).rows;
      return buildReconciliationResult(rows);
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      const rows = (await client.query<{
        balance_id: string;
        sku_id: string;
        location_id: string;
        actual_on_hand: string;
        actual_reserved: string;
        expected_on_hand: string;
        movement_reserved: string;
        active_reserved: string;
      }>(query, [organizationId])).rows;
      const result = buildReconciliationResult(rows);
      if (run !== undefined && this.observability !== undefined) await this.observability.recordReconciliationBatch(client, run, { checked: result.checked, fullMismatchCount: result.mismatches.length, mismatches: result.mismatches.map((mismatch) => ({ runId: run.runId, ...mismatch })) });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async assertReconciled(organizationId: string): Promise<void> {
    const result = await this.reconcile(organizationId);
    if (!result.healthy) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY', currentState: 'RECONCILIATION_FAILED', mismatches: result.mismatches });
  }

  private async withTransaction<T>(work: (client: PoolClient) => Promise<T>, requestId: string): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        lastError = error;
        await client.query('ROLLBACK').catch(() => undefined);
        if (!isRetryableTransactionError(error) || attempt === 3) throw error;
        await new Promise<void>((resolve) => setTimeout(resolve, attempt * 25));
      } finally {
        client.release();
      }
    }
    throw new Error(`Inventory expiry failed after bounded retry (${requestId}).`, { cause: lastError });
  }
}

interface ReconciliationRow {
  balance_id: string;
  sku_id: string;
  location_id: string;
  actual_on_hand: string;
  actual_reserved: string;
  expected_on_hand: string;
  movement_reserved: string;
  active_reserved: string;
}

function buildReconciliationResult(rows: readonly ReconciliationRow[]): InventoryReconciliationResult {
  const mismatches = rows.filter((row) => row.actual_on_hand !== row.expected_on_hand || row.actual_reserved !== row.movement_reserved || row.actual_reserved !== row.active_reserved).map((row) => ({
    balanceId: row.balance_id,
    skuId: row.sku_id,
    locationId: row.location_id,
    actualOnHand: row.actual_on_hand,
    expectedOnHand: row.expected_on_hand,
    actualReserved: row.actual_reserved,
    movementReserved: row.movement_reserved,
    activeReserved: row.active_reserved,
  }));
  return { healthy: mismatches.length === 0, checked: rows.length, mismatches };
}

function isRetryableTransactionError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && ((error as { code?: unknown }).code === '40P01' || (error as { code?: unknown }).code === '40001');
}
