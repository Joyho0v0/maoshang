import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  LifecycleRunAlreadyRunningError,
  LifecycleRunOwnershipLostError,
  type ExpiryBatchInput,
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
  type LifecycleRunDetails,
  type LifecycleRunKind,
  type LifecycleRunStateView,
  type LifecycleRunView,
} from '../application/inventory-lifecycle-observability.service.js';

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
}

export class PostgresInventoryLifecycleObservabilityStore implements InventoryLifecycleObservabilityStore {
  constructor(private readonly pool: Pool) {}

  async beginRun(input: LifecycleBeginInput): Promise<LifecycleRunClaim> {
    const ownerToken = randomBytes(32);
    const runId = randomUUID();
    return this.transaction(async (client) => {
      await this.ensureState(client, input.organizationId, input.runKind);
      const state = (await client.query<StateRow>(`SELECT organization_id,run_kind,version,active_run_id,claim_expires_at,consecutive_failure_count,total_failure_count,last_started_at,last_success_at,last_failure_at,last_failure_code FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2 FOR UPDATE`, [input.organizationId, input.runKind])).rows[0]!;
      if (state.active_run_id !== null && state.claim_expires_at !== null && new Date(state.claim_expires_at).getTime() > Date.now()) throw new LifecycleRunAlreadyRunningError();
      if (state.active_run_id !== null) {
        await client.query(`UPDATE inventory.lifecycle_run SET status='FAILED',failure_code='LEASE_EXPIRED',details=details || $3::jsonb,completed_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND status='RUNNING'`, [input.organizationId, state.active_run_id, JSON.stringify({ reason: 'expired-lease' })]);
        await this.updateFailureState(client, input.organizationId, input.runKind, 'LEASE_EXPIRED');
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
    await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,checked,mismatch_count,details_truncated,started_at,completed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,clock_timestamp(),clock_timestamp())`, [randomUUID(), claim.organizationId, claim.runId, claim.runKind, sequence, input.mismatches.length === 0 ? 'SUCCEEDED' : 'UNHEALTHY', input.checked, input.mismatches.length, input.detailsTruncated ?? false]);
    for (const mismatch of input.mismatches.slice(0, 1000)) {
      await client.query(`INSERT INTO inventory.lifecycle_reconciliation_mismatch (organization_id,run_id,balance_id,sku_id,location_id,actual_on_hand,expected_on_hand,actual_reserved,movement_reserved,active_reserved,observed_at) VALUES ($1,$2,$3,$4,$5,$6::numeric,$7::numeric,$8::numeric,$9::numeric,$10::numeric,clock_timestamp()) ON CONFLICT (organization_id,run_id,balance_id) DO NOTHING`, [claim.organizationId, claim.runId, mismatch.balanceId, mismatch.skuId, mismatch.locationId, mismatch.actualOnHand, mismatch.expectedOnHand, mismatch.actualReserved, mismatch.movementReserved, mismatch.activeReserved]);
    }
  }

  async heartbeat(claim: LifecycleRunClaim): Promise<void> {
    const result = await this.pool.query(`UPDATE inventory.lifecycle_run_state SET claim_expires_at=clock_timestamp()+interval '30 seconds',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2 AND active_run_id=$3 AND claim_owner_token=$4 AND claim_expires_at > clock_timestamp()`, [claim.organizationId, claim.runKind, claim.runId, claim.ownerToken]);
    if (result.rowCount !== 1) throw new LifecycleRunOwnershipLostError();
  }

  async finishRun(input: LifecycleFinishInput): Promise<void> {
    await this.transaction(async (client) => {
      const state = (await client.query<{ active_run_id: string | null; claim_owner_token: Buffer | null; claim_expires_at: DateLike | null }>(`SELECT active_run_id,claim_owner_token,claim_expires_at FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2 FOR UPDATE`, [input.claim.organizationId, input.claim.runKind])).rows[0];
      if (state?.active_run_id !== input.claim.runId || !buffersEqual(state.claim_owner_token, input.claim.ownerToken) || state.claim_expires_at === null || new Date(state.claim_expires_at).getTime() <= Date.now()) throw new LifecycleRunOwnershipLostError();
      const failureCode = input.failureCode
        ?? (input.status === 'UNHEALTHY'
          ? 'RECONCILIATION_MISMATCH'
          : input.claim.runKind === 'EXPIRY' ? 'EXPIRY_EXECUTION_FAILED' : 'RECONCILIATION_EXECUTION_FAILED');
      await client.query(`UPDATE inventory.lifecycle_run SET status=$3,failure_code=$4,details=details || $5::jsonb,completed_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND status='RUNNING'`, [input.claim.organizationId, input.claim.runId, input.status, failureCode, JSON.stringify(input.details ?? {})]);
      if (input.status === 'SUCCEEDED') {
        await client.query(`UPDATE inventory.lifecycle_run_state SET active_run_id=NULL,claim_owner_token=NULL,claim_expires_at=NULL,consecutive_failure_count=0,last_success_at=clock_timestamp(),version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND run_kind=$2`, [input.claim.organizationId, input.claim.runKind]);
        await this.resolveIncident(client, input.claim.organizationId, input.claim.runKind, input.claim.requestId, input.claim.workerRunId);
      } else {
        await this.updateFailureState(client, input.claim.organizationId, input.claim.runKind, failureCode!);
        await this.openIncident(client, { organizationId: input.claim.organizationId, runId: input.claim.runId, runKind: input.claim.runKind, requestId: input.claim.requestId, workerRunId: input.claim.workerRunId, failureCode: failureCode! });
      }
    });
  }

  async retain(input: { organizationId?: string; mismatchDays: number; terminalDays: number; limit: number }): Promise<{ mismatches: number; runs: number }> {
    return this.transaction(async (client) => {
      const orgClause = input.organizationId === undefined ? '' : ' AND organization_id=$3';
      const mismatchParams: unknown[] = [input.mismatchDays, input.limit];
      if (input.organizationId !== undefined) mismatchParams.push(input.organizationId);
      const mismatch = await client.query(`WITH doomed AS (SELECT organization_id,run_id,balance_id FROM inventory.lifecycle_reconciliation_mismatch WHERE observed_at < clock_timestamp() - ($1::int * interval '1 day')${orgClause} ORDER BY observed_at,balance_id LIMIT $2) DELETE FROM inventory.lifecycle_reconciliation_mismatch m USING doomed d WHERE m.organization_id=d.organization_id AND m.run_id=d.run_id AND m.balance_id=d.balance_id`, mismatchParams);
      const terminalParams: unknown[] = [input.terminalDays, input.limit];
      if (input.organizationId !== undefined) terminalParams.push(input.organizationId);
      const runs = await client.query(`WITH doomed AS (SELECT organization_id,id FROM inventory.lifecycle_run WHERE status <> 'RUNNING' AND completed_at < clock_timestamp() - ($1::int * interval '1 day') AND NOT EXISTS (SELECT 1 FROM inventory.lifecycle_alert_event e WHERE e.organization_id=inventory.lifecycle_run.organization_id AND e.run_id=inventory.lifecycle_run.id)${orgClause} ORDER BY completed_at,id LIMIT $2), deleted_batches AS (DELETE FROM inventory.lifecycle_run_batch b USING doomed d WHERE b.organization_id=d.organization_id AND b.run_id=d.id RETURNING b.id) DELETE FROM inventory.lifecycle_run r USING doomed d WHERE r.organization_id=d.organization_id AND r.id=d.id`, terminalParams);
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

  async getRun(input: { organizationId: string; runId: string; mismatchLimit: number }): Promise<LifecycleRunDetails | undefined> {
    const run = (await this.pool.query<RunRow>(`SELECT id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,observed_service_principal_id,status,failure_code,details,started_at,completed_at FROM inventory.lifecycle_run WHERE organization_id=$1 AND id=$2`, [input.organizationId, input.runId])).rows[0];
    if (run === undefined) return undefined;
    const [batches, mismatches, incidents] = await Promise.all([
      this.pool.query<BatchRow>(`SELECT id,run_id,run_kind,sequence,status,examined,released,skipped,checked,mismatch_count,details_truncated,failure_code,started_at,completed_at FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2 ORDER BY sequence`, [input.organizationId, input.runId]),
      this.pool.query<MismatchRow>(`SELECT run_id,balance_id,sku_id,location_id,actual_on_hand::text,expected_on_hand::text,actual_reserved::text,movement_reserved::text,active_reserved::text,observed_at FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2 ORDER BY observed_at,balance_id LIMIT $3`, [input.organizationId, input.runId, input.mismatchLimit]),
      this.pool.query<IncidentRow>(`SELECT i.id,i.organization_id,i.alert_type,i.subject_key,i.status,i.severity,i.episode,i.occurrence_count,i.first_seen_at,i.last_seen_at,i.resolved_at,i.next_notification_at FROM inventory.lifecycle_alert_incident i JOIN inventory.lifecycle_alert_event e ON e.organization_id=i.organization_id AND e.incident_id=i.id WHERE e.organization_id=$1 AND e.run_id=$2 GROUP BY i.id ORDER BY i.last_seen_at DESC`, [input.organizationId, input.runId]),
    ]);
    return { ...mapRun(run), batches: batches.rows.map(mapBatch), mismatches: mismatches.rows.map(mapMismatch), incidents: incidents.rows.map(mapIncident) };
  }

  async listIncidents(input: { organizationId: string; status?: 'OPEN' | 'RESOLVED'; limit: number }): Promise<readonly LifecycleIncidentView[]> {
    const values: unknown[] = [input.organizationId];
    const conditions = ['organization_id=$1'];
    if (input.status !== undefined) { values.push(input.status); conditions.push(`status=$${values.length}`); }
    values.push(input.limit);
    const result = await this.pool.query<IncidentRow>(`SELECT id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,resolved_at,next_notification_at FROM inventory.lifecycle_alert_incident WHERE ${conditions.join(' AND ')} ORDER BY last_seen_at DESC,id DESC LIMIT $${values.length}`, values);
    return result.rows.map(mapIncident);
  }

  private async ensureState(client: PoolClient, organizationId: string, runKind: LifecycleRunKind): Promise<void> {
    await client.query(`INSERT INTO inventory.lifecycle_run_state (organization_id,run_kind) VALUES ($1,$2) ON CONFLICT (organization_id,run_kind) DO NOTHING`, [organizationId, runKind]);
  }

  private async nextBatchSequence(client: PoolClient, claim: LifecycleRunClaim): Promise<number> {
    const row = (await client.query<{ next_sequence: number }>(`SELECT COALESCE(MAX(sequence),0)+1 AS next_sequence FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2`, [claim.organizationId, claim.runId])).rows[0]!;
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
    const existing = (await client.query<IncidentRow>(`SELECT id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,resolved_at,next_notification_at FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND alert_type=$2 AND subject_key=$3 FOR UPDATE`, [input.organizationId, alertType, subjectKey])).rows[0];
    let incidentId: string;
    let transition: 'OPENED' | 'REMINDER';
    let shouldEmit = true;
    if (existing === undefined) {
      incidentId = randomUUID();
      transition = 'OPENED';
      await client.query(`INSERT INTO inventory.lifecycle_alert_incident (id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,next_notification_at) VALUES ($1,$2,$3,$4,'OPEN',$5,1,1,clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '900 seconds')`, [incidentId, input.organizationId, alertType, subjectKey, severityFor(input.failureCode)]);
    } else {
      incidentId = existing.id;
      const nextAt = existing.next_notification_at === null ? 0 : new Date(existing.next_notification_at).getTime();
      shouldEmit = existing.status === 'RESOLVED' || nextAt <= Date.now();
      transition = existing.status === 'RESOLVED' ? 'OPENED' : 'REMINDER';
      await client.query(`UPDATE inventory.lifecycle_alert_incident SET status='OPEN',severity=$4,episode=CASE WHEN status='RESOLVED' THEN episode+1 ELSE episode END,occurrence_count=CASE WHEN status='RESOLVED' THEN 1 ELSE occurrence_count+1 END,last_seen_at=clock_timestamp(),resolved_at=NULL,next_notification_at=clock_timestamp()+interval '900 seconds',version=version+1 WHERE id=$1 AND organization_id=$2 AND alert_type=$3`, [incidentId, input.organizationId, alertType, severityFor(input.failureCode)]);
    }
    if (shouldEmit) await this.emitAlert(client, { organizationId: input.organizationId, incidentId, runId: input.runId, requestId: input.requestId, workerRunId: input.workerRunId, transition, alertType });
  }

  private async resolveIncident(client: PoolClient, organizationId: string, runKind: LifecycleRunKind, requestId: string, workerRunId: string): Promise<void> {
    const open = (await client.query<IncidentRow>(`SELECT id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,resolved_at,next_notification_at FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND status='OPEN' AND subject_key LIKE $2 FOR UPDATE`, [organizationId, `${runKind.toLowerCase()}:%`])).rows;
    for (const incident of open) {
      await client.query(`UPDATE inventory.lifecycle_alert_incident SET status='RESOLVED',resolved_at=clock_timestamp(),last_seen_at=clock_timestamp(),version=version+1 WHERE id=$1`, [incident.id]);
      await this.emitAlert(client, { organizationId, incidentId: incident.id, runId: null, requestId, workerRunId, transition: 'RESOLVED', alertType: incident.alert_type });
    }
  }

  private async emitAlert(client: PoolClient, input: { organizationId: string; incidentId: string; runId: string | null; requestId: string; workerRunId: string; transition: 'OPENED' | 'REMINDER' | 'RESOLVED'; alertType: string }): Promise<void> {
    const eventId = randomUUID();
    const sequence = Number((await client.query<{ next_sequence: number }>(`SELECT COALESCE(MAX(sequence),0)+1 AS next_sequence FROM inventory.lifecycle_alert_event WHERE organization_id=$1 AND incident_id=$2`, [input.organizationId, input.incidentId])).rows[0]!.next_sequence);
    const payload = { alertEventId: eventId, incidentId: input.incidentId, runId: input.runId, organizationId: input.organizationId, alertType: input.alertType, transition: input.transition, workerRunId: input.workerRunId, requestId: input.requestId, occurredAt: new Date().toISOString() };
    const outboxId = randomUUID();
    await client.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,'INVENTORY_LIFECYCLE_ALERT',$3,$4,$5::jsonb)`, [outboxId, input.organizationId, input.incidentId, `inventory.lifecycle.alert.${input.transition.toLowerCase()}`, JSON.stringify(payload)]);
    await client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,run_id,outbox_event_id,sequence,transition,payload) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`, [eventId, input.organizationId, input.incidentId, input.runId, outboxId, sequence, input.transition, JSON.stringify(payload)]);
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
  return { id: row.id, runId: row.run_id, runKind: row.run_kind, sequence: Number(row.sequence), status: row.status, examined: row.examined === null ? null : Number(row.examined), released: row.released === null ? null : Number(row.released), skipped: row.skipped === null ? null : Number(row.skipped), checked: row.checked === null ? null : Number(row.checked), mismatchCount: row.mismatch_count === null ? null : Number(row.mismatch_count), detailsTruncated: row.details_truncated, failureCode: row.failure_code, startedAt: iso(row.started_at)!, completedAt: iso(row.completed_at)! };
}

function mapMismatch(row: MismatchRow): LifecycleMismatchView {
  return { runId: row.run_id, balanceId: row.balance_id, skuId: row.sku_id, locationId: row.location_id, actualOnHand: row.actual_on_hand, expectedOnHand: row.expected_on_hand, actualReserved: row.actual_reserved, movementReserved: row.movement_reserved, activeReserved: row.active_reserved, observedAt: iso(row.observed_at)! };
}

function mapIncident(row: IncidentRow): LifecycleIncidentView {
  return { id: row.id, organizationId: row.organization_id, alertType: row.alert_type, subjectKey: row.subject_key, status: row.status, severity: row.severity, episode: Number(row.episode), occurrenceCount: Number(row.occurrence_count), firstSeenAt: iso(row.first_seen_at)!, lastSeenAt: iso(row.last_seen_at)!, resolvedAt: iso(row.resolved_at), nextNotificationAt: iso(row.next_notification_at) };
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
