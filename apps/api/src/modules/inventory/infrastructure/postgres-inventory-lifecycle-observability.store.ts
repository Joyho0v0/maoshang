import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  LifecycleRunAlreadyRunningError,
  LifecycleAlertDeliveryOwnershipLostError,
  LifecycleRunFinalizationConflictError,
  LifecycleRunReplayConflictError,
  LifecycleRunOwnershipLostError,
  type ExpiryBatchInput,
  type LifecycleAlertDeliveryBeginResult,
  type InventoryLifecycleObservabilityStore,
  type LifecycleBeginInput,
  type LifecycleDiscoveryFailureInput,
  type LifecycleFailureCode,
  type LifecycleFinishInput,
  type LifecycleIncidentView,
  type LifecycleMismatchView,
  type LifecycleReconciliationBatchInput,
  type LifecycleRunBatchView,
  type LifecycleRunClaim,
  type LifecycleRunBeginResult,
  type LifecycleRunReplay,
  type LifecycleRunStatus,
  type LifecycleRunDetails,
  type LifecycleRunKind,
  type LifecycleRunStateView,
  type LifecycleRunView,
} from '../application/inventory-lifecycle-observability.service.js';
import { PostgresServicePrincipalStore, type ServicePrincipalStore } from '../../identity/infrastructure/postgres-service-principal.store.js';

type DateLike = Date | string;

interface StateRow {
  organization_id: string;
  run_kind: LifecycleRunKind;
  version: number;
  active_run_id: string | null;
  claim_expires_at: DateLike | null;
  consecutive_failure_count: number;
  total_failure_count: number;
  last_started_at: DateLike | null;
  last_success_at: DateLike | null;
  last_failure_at: DateLike | null;
  last_failure_code: LifecycleFailureCode | null;
}

interface RunRow {
  id: string;
  organization_id: string;
  run_kind: LifecycleRunKind;
  worker_run_id: string;
  request_id: string;
  actor_service_principal_id: string | null;
  observed_service_principal_id: string | null;
  status: 'RUNNING' | 'SUCCEEDED' | 'UNHEALTHY' | 'FAILED';
  failure_code: LifecycleFailureCode | null;
  details: Record<string, unknown>;
  started_at: DateLike;
  completed_at: DateLike | null;
}

interface BatchRow {
  id: string;
  run_id: string;
  run_kind: LifecycleRunKind;
  sequence: number;
  status: 'SUCCEEDED' | 'UNHEALTHY' | 'FAILED';
  examined: number | null;
  released: number | null;
  skipped: number | null;
  checked: number | null;
  mismatch_count: number | null;
  full_mismatch_count: number | null;
  details_truncated: boolean;
  failure_code: LifecycleFailureCode | null;
  started_at: DateLike;
  completed_at: DateLike;
}

interface MismatchRow {
  run_id: string;
  balance_id: string;
  sku_id: string;
  location_id: string;
  actual_on_hand: string;
  expected_on_hand: string;
  actual_reserved: string;
  movement_reserved: string;
  active_reserved: string;
  observed_at: DateLike;
}

interface IncidentRow {
  id: string;
  organization_id: string;
  alert_type: string;
  subject_key: string;
  status: 'OPEN' | 'RESOLVED';
  severity: 'WARNING' | 'ERROR' | 'CRITICAL';
  episode: number;
  occurrence_count: number;
  first_seen_at: DateLike;
  last_seen_at: DateLike;
  resolved_at: DateLike | null;
  next_notification_at: DateLike | null;
  last_delivery_status: 'PENDING' | 'CLAIMED' | 'PUBLISHED' | 'FAILED' | null;
  last_delivery_attempts: number | null;
  last_delivery_error: string | null;
  last_published_at: DateLike | null;
}

export class PostgresInventoryLifecycleObservabilityStore implements InventoryLifecycleObservabilityStore {
  constructor(private readonly pool: Pool, private readonly servicePrincipals: ServicePrincipalStore = new PostgresServicePrincipalStore(pool)) {}

  async beginRun(input: LifecycleBeginInput): Promise<LifecycleRunBeginResult> {
    const ownerToken = randomBytes(32);
    const runId = randomUUID();
    return this.transaction(async (client) => {
      const prior = (await client.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE organization_id=$1 AND run_kind=$2 AND worker_run_id=$3 FOR UPDATE`, [input.organizationId, input.runKind, input.workerRunId])).rows[0];
      if (prior !== undefined) {
        if (prior.request_id !== input.requestId) throw new LifecycleRunReplayConflictError();
        if (prior.status !== 'RUNNING') return replayOf(prior);
      }
      await this.servicePrincipals.requireActiveInventoryLifecyclePrincipal(client, input.organizationId, input.servicePrincipalId);
      await this.ensureState(client, input.organizationId, input.runKind);
      const state = (await client.query<StateRow & { claim_owner_token: Buffer | null }>(`SELECT organization_id,run_kind,version,active_run_id,claim_owner_token,claim_expires_at,consecutive_failure_count,total_failure_count,last_started_at,last_success_at,last_failure_at,last_failure_code FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2 FOR UPDATE`, [input.organizationId, input.runKind])).rows[0]!;
      if (prior?.status === 'RUNNING' && state.active_run_id === prior.id && state.claim_owner_token !== null && state.claim_expires_at !== null && new Date(state.claim_expires_at).getTime() > Date.now()) {
        return { ...input, runId: prior.id, ownerToken: state.claim_owner_token };
      }
      if (state.active_run_id !== null && state.claim_expires_at !== null && new Date(state.claim_expires_at).getTime() > Date.now()) throw new LifecycleRunAlreadyRunningError();
      if (state.active_run_id !== null) {
        const stale = (await client.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE organization_id=$1 AND id=$2 FOR UPDATE`, [input.organizationId, state.active_run_id])).rows[0];
        const expired = await client.query(`UPDATE inventory.lifecycle_run SET status='FAILED',failure_code='LEASE_EXPIRED',details=details || $3::jsonb,completed_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND status='RUNNING'`, [input.organizationId, state.active_run_id, JSON.stringify({ reason: 'expired-lease' })]);
        if (expired.rowCount === 1) {
          await this.insertFailureBatch(client, { organizationId: input.organizationId, runId: state.active_run_id, runKind: input.runKind }, 'LEASE_EXPIRED');
          await this.updateFailureState(client, input.organizationId, input.runKind, 'LEASE_EXPIRED');
          if (stale !== undefined) await this.openIncident(client, { organizationId: input.organizationId, runId: stale.id, runKind: stale.run_kind, requestId: stale.request_id, workerRunId: stale.worker_run_id, failureCode: 'LEASE_EXPIRED' });
        }
        if (prior !== undefined && prior.id === state.active_run_id) {
          return { replayed: true, runId: prior.id, organizationId: prior.organization_id, runKind: prior.run_kind, workerRunId: prior.worker_run_id, requestId: prior.request_id, servicePrincipalId: prior.actor_service_principal_id, status: 'FAILED', failureCode: 'LEASE_EXPIRED', details: { ...prior.details, reason: 'expired-lease' } };
        }
      }
      await client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,started_at) VALUES ($1,$2,$3,$4,$5,$6,'RUNNING',clock_timestamp())`, [runId, input.organizationId, input.runKind, input.workerRunId, input.requestId, input.servicePrincipalId]);
      await client.query(`UPDATE inventory.lifecycle_run_state SET version=version+1,active_run_id=$3,claim_owner_token=$4,claim_expires_at=clock_timestamp()+interval '30 seconds',last_started_at=clock_timestamp(),updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2`, [input.organizationId, input.runKind, runId, ownerToken]);
      return { ...input, runId, ownerToken };
    });
  }

  async recordDiscoveryFailure(input: LifecycleDiscoveryFailureInput): Promise<void> {
    await this.transaction(async (client) => {
      await this.ensureState(client, input.organizationId, input.runKind);
      const runId = randomUUID();
      await client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,$6,'FAILED',$7,$8::jsonb,clock_timestamp(),clock_timestamp())`, [runId, input.organizationId, input.runKind, input.workerRunId, input.requestId, input.observedServicePrincipalId ?? null, input.failureCode, JSON.stringify(input.details ?? {})]);
      await this.insertFailureBatch(client, { organizationId: input.organizationId, runId, runKind: input.runKind }, input.failureCode);
      await this.updateFailureState(client, input.organizationId, input.runKind, input.failureCode, false);
      await this.openIncident(client, { organizationId: input.organizationId, runId, runKind: input.runKind, requestId: input.requestId, workerRunId: input.workerRunId, failureCode: input.failureCode });
    });
  }

  async recordExpiryBatch(client: PoolClient, claim: LifecycleRunClaim, input: ExpiryBatchInput): Promise<void> {
    await this.assertClaim(client, claim);
    const sequence = await this.nextBatchSequence(client, claim);
    await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,examined,released,skipped,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,'SUCCEEDED',$6,$7,$8,clock_timestamp(),clock_timestamp())`, [randomUUID(), claim.organizationId, claim.runId, claim.runKind, sequence, input.examined, input.released, input.skipped]);
  }

  async recordReconciliationBatch(client: PoolClient, claim: LifecycleRunClaim, input: LifecycleReconciliationBatchInput): Promise<void> {
    await this.assertClaim(client, claim);
    const sequence = await this.nextBatchSequence(client, claim);
    const detailLimit = 1000;
    const detailCount = Math.min(input.mismatches.length, detailLimit);
    const detailsTruncated = input.detailsTruncated ?? input.fullMismatchCount > detailCount;
    await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,checked,mismatch_count,full_mismatch_count,details_truncated,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,clock_timestamp(),clock_timestamp())`, [randomUUID(), claim.organizationId, claim.runId, claim.runKind, sequence, input.fullMismatchCount === 0 ? 'SUCCEEDED' : 'UNHEALTHY', input.checked, detailCount, input.fullMismatchCount, detailsTruncated]);
    for (const mismatch of input.mismatches.slice(0, detailLimit)) {
      await client.query(`INSERT INTO inventory.lifecycle_reconciliation_mismatch (organization_id,run_id,run_kind,balance_id,sku_id,location_id,actual_on_hand,expected_on_hand,actual_reserved,movement_reserved,active_reserved,observed_at) VALUES ($1,$2,'RECONCILIATION',$3,$4,$5,$6::numeric,$7::numeric,$8::numeric,$9::numeric,$10::numeric,clock_timestamp()) ON CONFLICT (organization_id,run_id,balance_id) DO NOTHING`, [claim.organizationId, claim.runId, mismatch.balanceId, mismatch.skuId, mismatch.locationId, mismatch.actualOnHand, mismatch.expectedOnHand, mismatch.actualReserved, mismatch.movementReserved, mismatch.activeReserved]);
    }
  }

  async heartbeat(claim: LifecycleRunClaim): Promise<void> {
    const result = await this.pool.query(`UPDATE inventory.lifecycle_run_state SET claim_expires_at=clock_timestamp()+interval '30 seconds',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2 AND active_run_id=$3 AND claim_owner_token=$4 AND claim_expires_at > clock_timestamp()`, [claim.organizationId, claim.runKind, claim.runId, claim.ownerToken]);
    if (result.rowCount !== 1) throw new LifecycleRunOwnershipLostError();
  }

  async finishRun(input: LifecycleFinishInput): Promise<void> {
    await this.transaction(async (client) => {
      const run = (await client.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE organization_id=$1 AND id=$2 FOR UPDATE`, [input.claim.organizationId, input.claim.runId])).rows[0];
      if (run === undefined) throw new LifecycleRunOwnershipLostError();
      if (run.status !== 'RUNNING') {
        const expectedFailure = input.status === 'SUCCEEDED' ? null : (input.failureCode ?? defaultFailureCode(input.claim.runKind, input.status));
        if (run.status === input.status && run.failure_code === expectedFailure) return;
        throw new LifecycleRunFinalizationConflictError();
      }
      const state = (await client.query<{ active_run_id: string | null; claim_owner_token: Buffer | null; claim_expires_at: DateLike | null }>(`SELECT active_run_id,claim_owner_token,claim_expires_at FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2 FOR UPDATE`, [input.claim.organizationId, input.claim.runKind])).rows[0];
      if (state?.active_run_id !== input.claim.runId || !buffersEqual(state.claim_owner_token, input.claim.ownerToken) || state.claim_expires_at === null || new Date(state.claim_expires_at).getTime() <= Date.now()) throw new LifecycleRunOwnershipLostError();
      if (input.status === 'SUCCEEDED' && input.failureCode !== undefined) throw new LifecycleRunFinalizationConflictError();
      let batches = (await client.query<{ status: 'SUCCEEDED' | 'UNHEALTHY' | 'FAILED'; failure_code: LifecycleFailureCode | null }>(`SELECT status,failure_code FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2 ORDER BY sequence FOR UPDATE`, [input.claim.organizationId, input.claim.runId])).rows;
      if (batches.length === 0) {
        if (input.status !== 'FAILED') throw new LifecycleRunFinalizationConflictError();
        const failureCode = input.failureCode ?? defaultFailureCode(input.claim.runKind, 'FAILED');
        await this.insertFailureBatch(client, { organizationId: input.claim.organizationId, runId: input.claim.runId, runKind: input.claim.runKind }, failureCode);
        batches = (await client.query<{ status: 'SUCCEEDED' | 'UNHEALTHY' | 'FAILED'; failure_code: LifecycleFailureCode | null }>(`SELECT status,failure_code FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2 ORDER BY sequence FOR UPDATE`, [input.claim.organizationId, input.claim.runId])).rows;
      }
      const failedBatches = batches.filter((batch) => batch.status === 'FAILED');
      const unhealthyBatches = batches.filter((batch) => batch.status === 'UNHEALTHY');
      const status: Exclude<LifecycleRunStatus, 'RUNNING'> = failedBatches.length > 0 ? 'FAILED' : unhealthyBatches.length > 0 ? 'UNHEALTHY' : 'SUCCEEDED';
      const failureCode = status === 'SUCCEEDED' ? null : status === 'UNHEALTHY' ? 'RECONCILIATION_MISMATCH' : failedBatches[0]?.failure_code ?? null;
      if (status !== input.status || (input.failureCode !== undefined && input.failureCode !== failureCode) || (status !== 'SUCCEEDED' && failureCode === null)) throw new LifecycleRunFinalizationConflictError();
      await client.query(`UPDATE inventory.lifecycle_run SET status=$3,failure_code=$4,details=details || $5::jsonb,completed_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND status='RUNNING'`, [input.claim.organizationId, input.claim.runId, status, failureCode, JSON.stringify(input.details ?? {})]);
      if (status === 'SUCCEEDED') {
        await client.query(`UPDATE inventory.lifecycle_run_state SET active_run_id=NULL,claim_owner_token=NULL,claim_expires_at=NULL,consecutive_failure_count=0,last_success_at=clock_timestamp(),version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2`, [input.claim.organizationId, input.claim.runKind]);
        await this.resolveIncident(client, input.claim.organizationId, input.claim.runKind, input.claim.requestId, input.claim.workerRunId);
      } else {
        const terminalFailureCode = failureCode;
        if (terminalFailureCode === null) throw new LifecycleRunFinalizationConflictError();
        await this.updateFailureState(client, input.claim.organizationId, input.claim.runKind, terminalFailureCode);
        await this.openIncident(client, { organizationId: input.claim.organizationId, runId: input.claim.runId, runKind: input.claim.runKind, requestId: input.claim.requestId, workerRunId: input.claim.workerRunId, failureCode: terminalFailureCode });
      }
    });
  }

  async beginAlertDelivery(eventId: string): Promise<LifecycleAlertDeliveryBeginResult> {
    const ownerToken = randomBytes(32);
    const result = await this.pool.query(`UPDATE inventory.lifecycle_alert_event SET delivery_status='CLAIMED',delivery_attempts=delivery_attempts+1,delivery_claimed_at=clock_timestamp(),delivery_claim_owner_token=$2,delivery_claim_expires_at=clock_timestamp()+interval '30 seconds',last_delivery_error=NULL,next_attempt_at=NULL WHERE id=$1 AND ((delivery_status IN ('PENDING','FAILED') AND (next_attempt_at IS NULL OR next_attempt_at <= clock_timestamp())) OR (delivery_status='CLAIMED' AND delivery_claim_expires_at <= clock_timestamp()))`, [eventId, ownerToken]);
    if (result.rowCount === 1) return { status: 'CLAIMED', claim: { eventId, ownerToken } };
    const current = (await this.pool.query<{ delivery_status: 'PENDING' | 'CLAIMED' | 'PUBLISHED' | 'FAILED'; next_attempt_at: DateLike | null; delivery_claim_expires_at: DateLike | null }>('SELECT delivery_status,next_attempt_at,delivery_claim_expires_at FROM inventory.lifecycle_alert_event WHERE id=$1', [eventId])).rows[0];
    if (current?.delivery_status === 'PUBLISHED') return { status: 'ALREADY_PUBLISHED' };
    const retryAt = current?.delivery_status === 'CLAIMED' ? current.delivery_claim_expires_at : current?.next_attempt_at;
    return { status: 'RETRY_AT', retryAt: iso(retryAt ?? null) ?? new Date(Date.now() + 5_000).toISOString() };
  }

  async markAlertDeliveryPublished(eventId: string, ownerToken: Buffer): Promise<void> {
    const result = await this.pool.query(`UPDATE inventory.lifecycle_alert_event SET delivery_status='PUBLISHED',delivery_claimed_at=NULL,delivery_claim_owner_token=NULL,delivery_claim_expires_at=NULL,published_at=clock_timestamp(),next_attempt_at=NULL WHERE id=$1 AND delivery_status='CLAIMED' AND delivery_claim_owner_token=$2`, [eventId, ownerToken]);
    if (result.rowCount !== 1) throw new LifecycleAlertDeliveryOwnershipLostError();
  }

  async markAlertDeliveryFailed(eventId: string, error: unknown, ownerToken: Buffer): Promise<void> {
    const safeCode = safeAlertDeliveryErrorCode(error);
    const result = await this.pool.query(`UPDATE inventory.lifecycle_alert_event SET delivery_status='FAILED',delivery_claimed_at=NULL,delivery_claim_owner_token=NULL,delivery_claim_expires_at=NULL,last_delivery_error=$2,next_attempt_at=clock_timestamp()+interval '60 seconds',published_at=NULL WHERE id=$1 AND delivery_status='CLAIMED' AND delivery_claim_owner_token=$3`, [eventId, safeCode, ownerToken]);
    if (result.rowCount !== 1) throw new LifecycleAlertDeliveryOwnershipLostError();
  }

  async retain(input: { organizationId?: string; mismatchDays: number; terminalDays: number; limit: number }): Promise<{ mismatches: number; runs: number }> {
    return this.transaction(async (client) => {
      await client.query("SET LOCAL lock_timeout = '2s'");
      await client.query("SET LOCAL statement_timeout = '30s'");
      const orgClause = input.organizationId === undefined ? '' : ' AND organization_id=$3';
      const mismatchParams: unknown[] = [input.mismatchDays, input.limit];
      if (input.organizationId !== undefined) mismatchParams.push(input.organizationId);
      const mismatch = await client.query(`WITH doomed AS (SELECT m.organization_id,m.run_id,m.balance_id FROM inventory.lifecycle_reconciliation_mismatch m JOIN inventory.lifecycle_run r ON r.organization_id=m.organization_id AND r.id=m.run_id WHERE r.status <> 'RUNNING' AND r.completed_at IS NOT NULL AND m.observed_at < clock_timestamp() - ($1::int * interval '1 day')${orgClause.replaceAll('organization_id', 'm.organization_id')} ORDER BY m.observed_at,m.balance_id FOR UPDATE OF m SKIP LOCKED LIMIT $2) DELETE FROM inventory.lifecycle_reconciliation_mismatch m USING doomed d WHERE m.organization_id=d.organization_id AND m.run_id=d.run_id AND m.balance_id=d.balance_id`, mismatchParams);
      const alertParams: unknown[] = [input.terminalDays, input.limit];
      if (input.organizationId !== undefined) alertParams.push(input.organizationId);
      const incidents = await client.query<{ id: string }>(
        `WITH candidates AS (
           SELECT i.id
             FROM inventory.lifecycle_alert_incident i
            WHERE i.status='RESOLVED'
              AND i.resolved_at < clock_timestamp() - ($1::int * interval '1 day')
              AND NOT EXISTS (
                SELECT 1 FROM inventory.lifecycle_alert_event e
                 WHERE e.organization_id=i.organization_id AND e.incident_id=i.id
                   AND (e.delivery_status <> 'PUBLISHED' OR e.created_at >= clock_timestamp() - ($1::int * interval '1 day'))
              )${orgClause.replaceAll('organization_id', 'i.organization_id')}
            ORDER BY i.resolved_at,i.id
            FOR UPDATE SKIP LOCKED
            LIMIT $2
         )
         SELECT id FROM candidates`, alertParams);
      for (const incident of incidents.rows) {
        const events = await client.query<{ id: string; outbox_event_id: string | null }>('SELECT id,outbox_event_id FROM inventory.lifecycle_alert_event WHERE incident_id=$1 FOR UPDATE', [incident.id]);
        const outboxIds = events.rows.flatMap((event) => event.outbox_event_id === null ? [] : [event.outbox_event_id]);
        await client.query('DELETE FROM inventory.lifecycle_alert_event WHERE incident_id=$1', [incident.id]);
        if (outboxIds.length > 0) await client.query('DELETE FROM integration.outbox_event WHERE id=ANY($1::uuid[])', [outboxIds]);
        await client.query('DELETE FROM inventory.lifecycle_alert_incident WHERE id=$1 AND status=\'RESOLVED\'', [incident.id]);
      }
      const terminalParams: unknown[] = [input.terminalDays, input.limit];
      if (input.organizationId !== undefined) terminalParams.push(input.organizationId);
      const runs = await client.query(`WITH doomed AS (SELECT organization_id,id FROM inventory.lifecycle_run WHERE status <> 'RUNNING' AND completed_at < clock_timestamp() - ($1::int * interval '1 day') AND NOT EXISTS (SELECT 1 FROM inventory.lifecycle_alert_event e WHERE e.organization_id=inventory.lifecycle_run.organization_id AND e.run_id=inventory.lifecycle_run.id)${orgClause} ORDER BY completed_at,id FOR UPDATE SKIP LOCKED LIMIT $2), deleted_batches AS (DELETE FROM inventory.lifecycle_run_batch b USING doomed d WHERE b.organization_id=d.organization_id AND b.run_id=d.id RETURNING b.id) DELETE FROM inventory.lifecycle_run r USING doomed d WHERE r.organization_id=d.organization_id AND r.id=d.id`, terminalParams);
      return { mismatches: mismatch.rowCount ?? 0, runs: runs.rowCount ?? 0 };
    });
  }

  async getState(organizationId: string, runKind: LifecycleRunKind): Promise<LifecycleRunStateView | undefined> {
    const row = (await this.pool.query<StateRow>(`SELECT organization_id,run_kind,version,active_run_id,claim_expires_at,consecutive_failure_count,total_failure_count,last_started_at,last_success_at,last_failure_at,last_failure_code FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2`, [organizationId, runKind])).rows[0];
    return row === undefined ? undefined : mapState(row);
  }

  async listRuns(input: { organizationId: string; runKind?: LifecycleRunKind; limit: number; after?: { startedAt: string; id: string } }): Promise<readonly LifecycleRunView[]> {
    const values: unknown[] = [input.organizationId];
    const conditions = ['organization_id=$1'];
    if (input.runKind !== undefined) { values.push(input.runKind); conditions.push(`run_kind=$${values.length}`); }
    if (input.after !== undefined) { values.push(input.after.startedAt, input.after.id); conditions.push(`(started_at,id) < ($${values.length - 1}::timestamptz,$${values.length}::uuid)`); }
    values.push(input.limit);
    const result = await this.pool.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE ${conditions.join(' AND ')} ORDER BY started_at DESC,id DESC LIMIT $${values.length}`, values);
    return result.rows.map(mapRun);
  }

  async getRun(input: { organizationId: string; runId: string; mismatchLimit: number; mismatchAfter?: { observedAt: string; balanceId: string } }): Promise<LifecycleRunDetails | undefined> {
    const run = (await this.pool.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE organization_id=$1 AND id=$2`, [input.organizationId, input.runId])).rows[0];
    if (run === undefined) return undefined;
    const mismatchValues: unknown[] = [input.organizationId, input.runId];
    const mismatchAfter = input.mismatchAfter === undefined ? '' : ` AND (observed_at,balance_id) > ($3::timestamptz,$4::uuid)`;
    if (input.mismatchAfter !== undefined) mismatchValues.push(input.mismatchAfter.observedAt, input.mismatchAfter.balanceId);
    mismatchValues.push(input.mismatchLimit + 1);
    const mismatchLimitPosition = mismatchValues.length;
    const [batches, mismatches, incidents] = await Promise.all([
      this.pool.query<BatchRow>(`SELECT id,run_id,run_kind,sequence,status,examined,released,skipped,checked,mismatch_count,full_mismatch_count,details_truncated,failure_code,started_at,completed_at FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2 ORDER BY sequence`, [input.organizationId, input.runId]),
      this.pool.query<MismatchRow>(`SELECT run_id,balance_id,sku_id,location_id,actual_on_hand::text,expected_on_hand::text,actual_reserved::text,movement_reserved::text,active_reserved::text,observed_at FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2${mismatchAfter} ORDER BY observed_at,balance_id LIMIT $${mismatchLimitPosition}`, mismatchValues),
      this.pool.query<IncidentRow>(`SELECT i.id,i.organization_id,i.alert_type,i.subject_key,i.status,i.severity,i.episode,i.occurrence_count,i.first_seen_at,i.last_seen_at,i.resolved_at,i.next_notification_at,d.delivery_status AS last_delivery_status,d.delivery_attempts AS last_delivery_attempts,d.last_delivery_error AS last_delivery_error,d.published_at AS last_published_at FROM inventory.lifecycle_alert_incident i JOIN inventory.lifecycle_alert_event e ON e.organization_id=i.organization_id AND e.incident_id=i.id LEFT JOIN LATERAL (SELECT delivery_status,delivery_attempts,last_delivery_error,published_at FROM inventory.lifecycle_alert_event de WHERE de.organization_id=i.organization_id AND de.incident_id=i.id ORDER BY de.sequence DESC LIMIT 1) d ON true WHERE e.organization_id=$1 AND e.run_id=$2 GROUP BY i.id,d.delivery_status,d.delivery_attempts,d.last_delivery_error,d.published_at ORDER BY i.last_seen_at DESC`, [input.organizationId, input.runId]),
    ]);
    const hasMore = mismatches.rows.length > input.mismatchLimit;
    const visibleMismatches = hasMore ? mismatches.rows.slice(0, input.mismatchLimit) : mismatches.rows;
    const lastMismatch = visibleMismatches.at(-1);
    return { ...mapRun(run), batches: batches.rows.map(mapBatch), mismatches: visibleMismatches.map(mapMismatch), incidents: incidents.rows.map(mapIncident), mismatchNextCursor: hasMore && lastMismatch !== undefined ? { observedAt: iso(lastMismatch.observed_at)!, balanceId: lastMismatch.balance_id } : null };
  }

  async listIncidents(input: { organizationId: string; status?: 'OPEN' | 'RESOLVED'; limit: number; after?: { lastSeenAt: string; id: string } }): Promise<readonly LifecycleIncidentView[]> {
    const values: unknown[] = [input.organizationId];
    const conditions = ['i.organization_id=$1'];
    if (input.status !== undefined) { values.push(input.status); conditions.push(`i.status=$${values.length}`); }
    if (input.after !== undefined) { values.push(input.after.lastSeenAt, input.after.id); conditions.push(`(i.last_seen_at,i.id) < ($${values.length - 1}::timestamptz,$${values.length}::uuid)`); }
    values.push(input.limit);
    const result = await this.pool.query<IncidentRow>(`SELECT i.id,i.organization_id,i.alert_type,i.subject_key,i.status,i.severity,i.episode,i.occurrence_count,i.first_seen_at,i.last_seen_at,i.resolved_at,i.next_notification_at,d.delivery_status AS last_delivery_status,d.delivery_attempts AS last_delivery_attempts,d.last_delivery_error AS last_delivery_error,d.published_at AS last_published_at FROM inventory.lifecycle_alert_incident i LEFT JOIN LATERAL (SELECT delivery_status,delivery_attempts,last_delivery_error,published_at FROM inventory.lifecycle_alert_event e WHERE e.organization_id=i.organization_id AND e.incident_id=i.id ORDER BY e.sequence DESC LIMIT 1) d ON true WHERE ${conditions.join(' AND ')} ORDER BY i.last_seen_at DESC,i.id DESC LIMIT $${values.length}`, values);
    return result.rows.map(mapIncident);
  }

  private async ensureState(client: PoolClient, organizationId: string, runKind: LifecycleRunKind): Promise<void> {
    await client.query(`INSERT INTO inventory.lifecycle_run_state (organization_id,run_kind) VALUES ($1,$2) ON CONFLICT (organization_id,run_kind) DO NOTHING`, [organizationId, runKind]);
  }

  private async insertFailureBatch(client: PoolClient, input: { organizationId: string; runId: string; runKind: LifecycleRunKind }, failureCode: LifecycleFailureCode): Promise<void> {
    const sequence = await this.nextBatchSequenceForRun(client, input.organizationId, input.runId);
    if (input.runKind === 'EXPIRY') {
      await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,examined,released,skipped,failure_code,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,'FAILED',0,0,0,$6,clock_timestamp(),clock_timestamp())`, [randomUUID(), input.organizationId, input.runId, input.runKind, sequence, failureCode]);
      return;
    }
    await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,checked,mismatch_count,full_mismatch_count,details_truncated,failure_code,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,'FAILED',0,0,0,false,$6,clock_timestamp(),clock_timestamp())`, [randomUUID(), input.organizationId, input.runId, input.runKind, sequence, failureCode]);
  }

  private async nextBatchSequence(client: PoolClient, claim: LifecycleRunClaim): Promise<number> {
    return this.nextBatchSequenceForRun(client, claim.organizationId, claim.runId);
  }

  private async nextBatchSequenceForRun(client: PoolClient, organizationId: string, runId: string): Promise<number> {
    const row = (await client.query<{ next_sequence: number }>(`SELECT COALESCE(MAX(sequence),0)+1 AS next_sequence FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2`, [organizationId, runId])).rows[0]!;
    return Number(row.next_sequence);
  }

  private async assertClaim(client: PoolClient, claim: LifecycleRunClaim): Promise<void> {
    const result = await client.query(`UPDATE inventory.lifecycle_run_state SET version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2 AND active_run_id=$3 AND claim_owner_token=$4 AND claim_expires_at > clock_timestamp()`, [claim.organizationId, claim.runKind, claim.runId, claim.ownerToken]);
    if (result.rowCount !== 1) throw new LifecycleRunOwnershipLostError();
  }

  private async updateFailureState(client: PoolClient, organizationId: string, runKind: LifecycleRunKind, failureCode: LifecycleFailureCode, clearClaim = true): Promise<void> {
    const claimColumns = clearClaim ? 'active_run_id=NULL,claim_owner_token=NULL,claim_expires_at=NULL,' : '';
    await client.query(`UPDATE inventory.lifecycle_run_state SET ${claimColumns} consecutive_failure_count=consecutive_failure_count+1,total_failure_count=total_failure_count+1,last_failure_at=clock_timestamp(),last_failure_code=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2`, [organizationId, runKind, failureCode]);
  }

  private async openIncident(client: PoolClient, input: { organizationId: string; runId: string; runKind: LifecycleRunKind; requestId: string; workerRunId: string; failureCode: LifecycleFailureCode }): Promise<void> {
    const alertType = alertTypeFor(input.failureCode);
    const subjectKey = `${input.runKind.toLowerCase()}:${alertType}`;
    const candidateIncidentId = randomUUID();
    const inserted = (await client.query<{ id: string }>(`INSERT INTO inventory.lifecycle_alert_incident (id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,next_notification_at) VALUES ($1,$2,$3,$4,'OPEN',$5,1,1,clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '900 seconds') ON CONFLICT (organization_id,alert_type,subject_key) DO NOTHING RETURNING id`, [candidateIncidentId, input.organizationId, alertType, subjectKey, severityFor(input.failureCode)])).rows[0];
    let incidentId: string;
    let transition: 'OPENED' | 'REMINDER';
    let shouldEmit = inserted !== undefined;
    if (inserted !== undefined) {
      incidentId = inserted.id;
      transition = 'OPENED';
    } else {
      const existing = (await client.query<IncidentRow>(`SELECT id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,resolved_at,next_notification_at,NULL::text AS last_delivery_status,NULL::int AS last_delivery_attempts,NULL::text AS last_delivery_error,NULL::timestamptz AS last_published_at FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND alert_type=$2 AND subject_key=$3 FOR UPDATE`, [input.organizationId, alertType, subjectKey])).rows[0]!;
      incidentId = existing.id;
      const nextAt = existing.next_notification_at === null ? 0 : new Date(existing.next_notification_at).getTime();
      shouldEmit = existing.status === 'RESOLVED' || nextAt <= Date.now();
      transition = existing.status === 'RESOLVED' ? 'OPENED' : 'REMINDER';
      await client.query(`UPDATE inventory.lifecycle_alert_incident SET status='OPEN',severity=$4,episode=CASE WHEN status='RESOLVED' THEN episode+1 ELSE episode END,occurrence_count=CASE WHEN status='RESOLVED' THEN 1 ELSE occurrence_count+1 END,last_seen_at=clock_timestamp(),resolved_at=NULL,next_notification_at=CASE WHEN $5::boolean THEN clock_timestamp()+interval '900 seconds' ELSE next_notification_at END,version=version+1 WHERE id=$1 AND organization_id=$2 AND alert_type=$3`, [incidentId, input.organizationId, alertType, severityFor(input.failureCode), shouldEmit]);
    }
    if (shouldEmit) await this.emitAlert(client, { organizationId: input.organizationId, incidentId, runId: input.runId, runKind: input.runKind, requestId: input.requestId, workerRunId: input.workerRunId, transition, alertType, severity: severityFor(input.failureCode) });
  }

  private async resolveIncident(client: PoolClient, organizationId: string, runKind: LifecycleRunKind, requestId: string, workerRunId: string): Promise<void> {
    const open = (await client.query<IncidentRow>(`SELECT id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,resolved_at,next_notification_at FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND status='OPEN' AND subject_key LIKE $2 FOR UPDATE`, [organizationId, `${runKind.toLowerCase()}:%`])).rows;
    for (const incident of open) {
      await client.query(`UPDATE inventory.lifecycle_alert_incident SET status='RESOLVED',resolved_at=clock_timestamp(),last_seen_at=clock_timestamp(),version=version+1 WHERE id=$1`, [incident.id]);
      await this.emitAlert(client, { organizationId, incidentId: incident.id, runId: null, runKind, requestId, workerRunId, transition: 'RESOLVED', alertType: incident.alert_type, severity: incident.severity });
    }
  }

  private async emitAlert(client: PoolClient, input: { organizationId: string; incidentId: string; runId: string | null; runKind: LifecycleRunKind; requestId: string; workerRunId: string; transition: 'OPENED' | 'REMINDER' | 'RESOLVED'; alertType: string; severity: 'WARNING' | 'ERROR' | 'CRITICAL' }): Promise<void> {
    const eventId = randomUUID();
    const sequence = Number((await client.query<{ next_sequence: number }>(`SELECT COALESCE(MAX(sequence),0)+1 AS next_sequence FROM inventory.lifecycle_alert_event WHERE organization_id=$1 AND incident_id=$2`, [input.organizationId, input.incidentId])).rows[0]!.next_sequence);
    const payload = { alertEventId: eventId, incidentId: input.incidentId, runId: input.runId, organizationId: input.organizationId, alertType: input.alertType, severity: input.severity, transition: input.transition, workerRunId: input.workerRunId, requestId: input.requestId, occurredAt: new Date().toISOString() };
    const outboxId = randomUUID();
    await client.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,'INVENTORY_LIFECYCLE_ALERT',$3,$4,$5::jsonb)`, [outboxId, input.organizationId, input.incidentId, `inventory.lifecycle.alert.${input.transition.toLowerCase()}`, JSON.stringify(payload)]);
    await client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,run_id,run_kind,outbox_event_id,sequence,transition,payload,next_attempt_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,clock_timestamp())`, [eventId, input.organizationId, input.incidentId, input.runId, input.runId === null ? null : input.runKind, outboxId, sequence, input.transition, JSON.stringify(payload)]);
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const value = await work(client);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}

function buffersEqual(left: Buffer | null | undefined, right: Buffer): boolean {
  return left !== null && left !== undefined && left.length === right.length && left.equals(right);
}

function iso(value: DateLike | null): string | null {
  return value === null ? null : value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapState(row: StateRow): LifecycleRunStateView {
  return { organizationId: row.organization_id, runKind: row.run_kind, version: Number(row.version), activeRunId: row.active_run_id, claimExpiresAt: iso(row.claim_expires_at), consecutiveFailureCount: Number(row.consecutive_failure_count), totalFailureCount: Number(row.total_failure_count), lastStartedAt: iso(row.last_started_at), lastSuccessAt: iso(row.last_success_at), lastFailureAt: iso(row.last_failure_at), lastFailureCode: row.last_failure_code };
}

function mapRun(row: RunRow): LifecycleRunView {
  return { id: row.id, organizationId: row.organization_id, runKind: row.run_kind, workerRunId: row.worker_run_id, requestId: row.request_id, servicePrincipalId: row.actor_service_principal_id, observedServicePrincipalId: row.observed_service_principal_id, status: row.status, failureCode: row.failure_code, details: row.details ?? {}, startedAt: iso(row.started_at)!, completedAt: iso(row.completed_at) };
}

function mapBatch(row: BatchRow): LifecycleRunBatchView {
  return { id: row.id, runId: row.run_id, runKind: row.run_kind, sequence: Number(row.sequence), status: row.status, examined: row.examined === null ? null : Number(row.examined), released: row.released === null ? null : Number(row.released), skipped: row.skipped === null ? null : Number(row.skipped), checked: row.checked === null ? null : Number(row.checked), mismatchCount: row.mismatch_count === null ? null : Number(row.mismatch_count), fullMismatchCount: row.full_mismatch_count === null ? null : Number(row.full_mismatch_count), detailsTruncated: row.details_truncated, failureCode: row.failure_code, startedAt: iso(row.started_at)!, completedAt: iso(row.completed_at)! };
}

function mapMismatch(row: MismatchRow): LifecycleMismatchView {
  return { runId: row.run_id, balanceId: row.balance_id, skuId: row.sku_id, locationId: row.location_id, actualOnHand: row.actual_on_hand, expectedOnHand: row.expected_on_hand, actualReserved: row.actual_reserved, movementReserved: row.movement_reserved, activeReserved: row.active_reserved, observedAt: iso(row.observed_at)! };
}

function mapIncident(row: IncidentRow): LifecycleIncidentView {
  return { id: row.id, organizationId: row.organization_id, alertType: row.alert_type, subjectKey: row.subject_key, status: row.status, severity: row.severity, episode: Number(row.episode), occurrenceCount: Number(row.occurrence_count), firstSeenAt: iso(row.first_seen_at)!, lastSeenAt: iso(row.last_seen_at)!, resolvedAt: iso(row.resolved_at), nextNotificationAt: iso(row.next_notification_at), lastDeliveryStatus: row.last_delivery_status, lastDeliveryAttempts: row.last_delivery_attempts === null ? null : Number(row.last_delivery_attempts), lastDeliveryError: row.last_delivery_error, lastPublishedAt: iso(row.last_published_at) };
}

function replayOf(row: RunRow): LifecycleRunReplay {
  return { replayed: true, runId: row.id, organizationId: row.organization_id, runKind: row.run_kind, workerRunId: row.worker_run_id, requestId: row.request_id, servicePrincipalId: row.actor_service_principal_id, status: row.status as Exclude<LifecycleRunStatus, 'RUNNING'>, failureCode: row.failure_code, details: row.details ?? {} };
}

function defaultFailureCode(runKind: LifecycleRunKind, status: 'UNHEALTHY' | 'FAILED'): LifecycleFailureCode {
  if (status === 'UNHEALTHY') return 'RECONCILIATION_MISMATCH';
  return runKind === 'EXPIRY' ? 'EXPIRY_EXECUTION_FAILED' : 'RECONCILIATION_EXECUTION_FAILED';
}

function alertTypeFor(code: LifecycleFailureCode): string {
  if (code.startsWith('SERVICE_PRINCIPAL_')) return code;
  if (code === 'RECONCILIATION_MISMATCH') return 'RECONCILIATION_MISMATCH';
  if (code === 'LEASE_EXPIRED') return 'STALE_LEASE';
  return code;
}

function severityFor(code: LifecycleFailureCode): 'WARNING' | 'ERROR' | 'CRITICAL' {
  return code.startsWith('SERVICE_PRINCIPAL_') || code === 'LEASE_EXPIRED' ? 'WARNING' : 'ERROR';
}

function safeAlertDeliveryErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'safeCode' in error) {
    const safeCode = (error as { safeCode?: unknown }).safeCode;
    if (typeof safeCode === 'string' && /^EMAIL_SMTP_[A-Z_]+$/u.test(safeCode)) return safeCode;
  }
  if (error instanceof Error && /^[A-Z][A-Z0-9_]{2,80}$/u.test(error.name)) return error.name;
  return 'ALERT_DELIVERY_FAILED';
}
