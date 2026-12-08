import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { runInventoryLifecycleOnce, runWorkerFromEnvironment } from '../../apps/worker/src/main.js';
import { InventoryLifecycleService } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle.service.js';
import { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';
import { PostgresInventoryLifecycleObservabilityStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory-lifecycle-observability.store.js';
import { PostgresServicePrincipalStore, ServicePrincipalValidationError } from '../../apps/api/src/modules/identity/infrastructure/postgres-service-principal.store.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';
import { userCommandActor } from '../../apps/api/src/common/security/command-actor.js';
import { LifecycleRunAlreadyRunningError, LifecycleRunFinalizationConflictError, LifecycleRunOwnershipLostError, type LifecycleRunClaim } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle-observability.service.js';
import { PostgresOutboxSource } from '../../apps/worker/src/postgres-outbox-source.js';
import { OutboxWorker, type OutboxSource } from '../../apps/worker/src/worker.js';
import { DisabledInventoryLifecycleAlertSink, InventoryLifecycleAlertProcessor } from '../../apps/worker/src/inventory-lifecycle-alert-processor.js';
import { EmailInventoryLifecycleAlertSink, type InventoryEmailAlertConfig, type InventoryEmailMessage, type InventoryEmailSendResult, type InventoryEmailTransport } from '../../apps/worker/src/inventory-email-alert-sink.js';

describe('Inventory lifecycle service-principal worker PostgreSQL boundary', () => {
  it.skipIf(process.env.DATABASE_URL === undefined)('takes over stale runs with an existing batch for both lifecycle kinds', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 6 });
    const organizationId = '00000000-0000-4000-8000-000000000b11';
    await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,\'STALE-BATCH\',\'STALE-BATCH\')', [organizationId]);
    try {
      const principal = (await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=\'INVENTORY_LIFECYCLE_WORKER\'', [organizationId])).rows[0];
      expect(principal?.id).toBeDefined();
      const observability = new PostgresInventoryLifecycleObservabilityStore(pool);
      const recordBatch = async (claim: LifecycleRunClaim): Promise<void> => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          if (claim.runKind === 'EXPIRY') {
            await observability.recordExpiryBatch(client, claim, { examined: 1, released: 0, skipped: 1 });
          } else {
            await observability.recordReconciliationBatch(client, claim, { checked: 0, fullMismatchCount: 0, mismatches: [] });
          }
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          client.release();
        }
      };

      for (const runKind of ['EXPIRY', 'RECONCILIATION'] as const) {
        const staleInput = { organizationId, runKind, workerRunId: randomUUID(), requestId: randomUUID(), servicePrincipalId: principal!.id };
        const stale = await observability.beginRun(staleInput);
        if ('replayed' in stale) throw new Error('expected a fresh stale batch claim');
        await recordBatch(stale);
        await pool.query('UPDATE inventory.lifecycle_run_state SET claim_expires_at=clock_timestamp()-interval \'1 second\' WHERE organization_id=$1 AND run_kind=$2 AND active_run_id=$3', [organizationId, runKind, stale.runId]);

        const replacement = await observability.beginRun({ ...staleInput, workerRunId: randomUUID(), requestId: randomUUID() });
        if ('replayed' in replacement) throw new Error('expected stale batch replacement claim');
        await expect(pool.query<{ status: string; failure_code: string | null; sequence: number }>(`SELECT r.status,r.failure_code,b.sequence FROM inventory.lifecycle_run r JOIN inventory.lifecycle_run_batch b ON b.organization_id=r.organization_id AND b.run_id=r.id WHERE r.id=$1 ORDER BY b.sequence DESC LIMIT 1`, [stale.runId])).resolves.toMatchObject({ rows: [{ status: 'FAILED', failure_code: 'LEASE_EXPIRED', sequence: 2 }] });
        await expect(pool.query<{ active_run_id: string }>('SELECT active_run_id FROM inventory.lifecycle_run_state WHERE organization_id=$1 AND run_kind=$2', [organizationId, runKind])).resolves.toMatchObject({ rows: [{ active_run_id: replacement.runId }] });
        await expect(pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND alert_type='STALE_LEASE' AND subject_key=$2`, [organizationId, `${runKind.toLowerCase()}:STALE_LEASE`])).resolves.toMatchObject({ rows: [{ count: '1' }] });
        const replay = await observability.beginRun(staleInput);
        expect(replay).toEqual(expect.objectContaining({ replayed: true, runId: stale.runId, status: 'FAILED', failureCode: 'LEASE_EXPIRED' }));
        await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_run_batch WHERE organization_id=$1 AND run_id=$2', [organizationId, stale.runId])).resolves.toMatchObject({ rows: [{ count: '2' }] });
        await expect(pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND alert_type='STALE_LEASE' AND subject_key=$2`, [organizationId, `${runKind.toLowerCase()}:STALE_LEASE`])).resolves.toMatchObject({ rows: [{ count: '1' }] });

        await recordBatch(replacement);
        await observability.finishRun({ claim: replacement, status: 'SUCCEEDED' });
      }
    } finally {
      await pool.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('runs a real discovered worker round without human actors and isolates bad tenants', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    const readyOrg = '00000000-0000-4000-8000-000000000a01';
    const disabledOrg = '00000000-0000-4000-8000-000000000a02';
    const missingOrg = '00000000-0000-4000-8000-000000000a03';
    const readyUser = '00000000-0000-4000-8000-000000000a11';
    const disabledUser = '00000000-0000-4000-8000-000000000a12';
    const missingUser = '00000000-0000-4000-8000-000000000a13';
    const readyProduct = '00000000-0000-4000-8000-000000000a21';
    const disabledProduct = '00000000-0000-4000-8000-000000000a22';
    const missingProduct = '00000000-0000-4000-8000-000000000a23';
    const readySku = '00000000-0000-4000-8000-000000000a31';
    const disabledSku = '00000000-0000-4000-8000-000000000a32';
    const missingSku = '00000000-0000-4000-8000-000000000a33';
    const readyLocation = '00000000-0000-4000-8000-000000000a41';
    const disabledLocation = '00000000-0000-4000-8000-000000000a42';
    const missingLocation = '00000000-0000-4000-8000-000000000a43';
    const readyReservation = '00000000-0000-4000-8000-000000000a51';
    const disabledReservation = '00000000-0000-4000-8000-000000000a52';
    const missingReservation = '00000000-0000-4000-8000-000000000a53';
    const readyLine = '00000000-0000-4000-8000-000000000a61';
    const disabledLine = '00000000-0000-4000-8000-000000000a62';
    const missingLine = '00000000-0000-4000-8000-000000000a63';
    try {
      for (const [id, code] of [[readyOrg, 'WORKER-READY'], [disabledOrg, 'WORKER-DISABLED'], [missingOrg, 'WORKER-MISSING']] as const) {
        await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [id, code, code]);
      }
      for (const [id, organizationId, subject] of [[readyUser, readyOrg, 'worker-ready'], [disabledUser, disabledOrg, 'worker-disabled'], [missingUser, missingOrg, 'worker-missing']] as const) {
        await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5)`, [id, organizationId, `${subject}-subject`, `${subject}@example.test`, subject]);
      }
      const seedInventory = async (organizationId: string, productId: string, skuId: string, locationId: string, reservationId: string, lineId: string, actorUserId: string): Promise<void> => {
        await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,$3,$3,'PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId, `WORKER-${organizationId}`]);
        await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,standardization_mode) VALUES ($1,$2,$3,$4,$4,'PCS','PCS','NONE',0,1,'ACTIVE','{}'::jsonb,'STRICT')`, [skuId, organizationId, productId, `WORKER-SKU-${organizationId}`]);
        await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'DEFAULT','Worker default')`, [locationId, organizationId]);
        await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES (gen_random_uuid(),$1,$2,$3,1.000000,1.000000,'PCS')`, [organizationId, skuId, locationId]);
        const receiptOperation = '00000000-0000-4000-8000-' + (organizationId.endsWith('a01') ? '000000000a71' : organizationId.endsWith('a02') ? '000000000a72' : '000000000a73');
        const reservationOperation = '00000000-0000-4000-8000-' + (organizationId.endsWith('a01') ? '000000000a81' : organizationId.endsWith('a02') ? '000000000a82' : '000000000a83');
        await pool.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,'RECEIPT',$3),($4,$2,'RESERVATION',$3)`, [receiptOperation, organizationId, actorUserId, reservationOperation]);
        await pool.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,movement_type,quantity,unit,on_hand_delta,reserved_delta) VALUES (gen_random_uuid(),$1,$2,$3,$4,'RECEIPT',1.000000,'PCS',1.000000,0.000000),(gen_random_uuid(),$1,$2,$3,$5,'RESERVATION',1.000000,'PCS',0.000000,1.000000)`, [organizationId, skuId, locationId, receiptOperation, reservationOperation]);
        await pool.query(`INSERT INTO inventory.reservation (id,organization_id,status,expires_at) VALUES ($1,$2,'ACTIVE',clock_timestamp()-interval '1 minute')`, [reservationId, organizationId]);
        await pool.query(`INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,1.000000,'PCS')`, [lineId, organizationId, reservationId, skuId, locationId]);
      };
      await seedInventory(readyOrg, readyProduct, readySku, readyLocation, readyReservation, readyLine, readyUser);
      await seedInventory(disabledOrg, disabledProduct, disabledSku, disabledLocation, disabledReservation, disabledLine, disabledUser);
      await seedInventory(missingOrg, missingProduct, missingSku, missingLocation, missingReservation, missingLine, missingUser);
      await pool.query('UPDATE iam.user_account SET status=\'DISABLED\' WHERE id = ANY($1::uuid[])', [[readyUser, disabledUser, missingUser]]);
      const principals = await pool.query<{ organization_id: string; id: string }>('SELECT organization_id,id FROM iam.service_principal WHERE organization_id = ANY($1::uuid[]) ORDER BY organization_id', [[readyOrg, disabledOrg, missingOrg]]);
      expect(principals.rows).toHaveLength(3);
      const principalByOrg = new Map(principals.rows.map((row) => [row.organization_id, row.id]));
      const disabledPrincipal = principalByOrg.get(disabledOrg)!;
      const missingPrincipal = principalByOrg.get(missingOrg)!;
      await pool.query('UPDATE iam.service_principal SET status=\'DISABLED\' WHERE organization_id=$1 AND id=$2', [disabledOrg, disabledPrincipal]);
      await pool.query('DELETE FROM iam.service_principal WHERE organization_id=$1 AND id=$2', [missingOrg, missingPrincipal]);

      const observability = new PostgresInventoryLifecycleObservabilityStore(pool);
      const lifecycle = new InventoryLifecycleService(pool, new PostgresInventoryStore(pool), new PostgresServicePrincipalStore(pool), observability);
      const recordEmptyExpiryBatch = async (claim: LifecycleRunClaim): Promise<void> => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await observability.recordExpiryBatch(client, claim, { examined: 0, released: 0, skipped: 0 });
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          client.release();
        }
      };
      const recordUnhealthyReconciliationBatch = async (claim: LifecycleRunClaim): Promise<void> => {
        const balance = (await pool.query<{ id: string; sku_id: string; location_id: string }>('SELECT id,sku_id,location_id FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 LIMIT 1', [readyOrg, readySku, readyLocation])).rows[0]!;
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await observability.recordReconciliationBatch(client, claim, {
            checked: 1,
            fullMismatchCount: 1,
            mismatches: [{ runId: claim.runId, balanceId: balance.id, skuId: balance.sku_id, locationId: balance.location_id, actualOnHand: '1.000000', expectedOnHand: '0.000000', actualReserved: '1.000000', movementReserved: '0.000000', activeReserved: '1.000000' }],
          });
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          client.release();
        }
      };
      const discovered = await lifecycle.listExpiryTenants();
      expect(discovered).toEqual(expect.arrayContaining([
        expect.objectContaining({ organizationId: readyOrg, actor: expect.objectContaining({ kind: 'SERVICE', servicePrincipalId: principalByOrg.get(readyOrg) }) }),
        expect.objectContaining({ organizationId: disabledOrg, failure: 'SERVICE_PRINCIPAL_DISABLED' }),
        expect.objectContaining({ organizationId: missingOrg, failure: 'SERVICE_PRINCIPAL_MISSING' }),
      ]));
      const alerts: string[] = [];
      await expect(runInventoryLifecycleOnce(lifecycle, discovered, (line) => alerts.push(line), observability)).resolves.toEqual({ expiredCount: 1, failed: true });
      expect(alerts.map((line) => JSON.parse(line))).toEqual(expect.arrayContaining([
        expect.objectContaining({ type: 'inventory.expiry_service_principal_disabled', organizationId: disabledOrg, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' }),
        expect.objectContaining({ type: 'inventory.expiry_service_principal_missing', organizationId: missingOrg, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' }),
      ]));
      await expect(pool.query<{ status: string }>('SELECT status FROM inventory.reservation WHERE id=$1', [readyReservation])).resolves.toMatchObject({ rows: [{ status: 'EXPIRED' }] });
      await expect(pool.query<{ status: string }>('SELECT status FROM inventory.reservation WHERE id=$1', [disabledReservation])).resolves.toMatchObject({ rows: [{ status: 'ACTIVE' }] });
      await expect(pool.query<{ status: string }>('SELECT status FROM inventory.reservation WHERE id=$1', [missingReservation])).resolves.toMatchObject({ rows: [{ status: 'ACTIVE' }] });

      const states = await pool.query<{ run_kind: string; last_success_at: Date | null }>('SELECT run_kind,last_success_at FROM inventory.lifecycle_run_state WHERE organization_id=$1 ORDER BY run_kind', [readyOrg]);
      expect(states.rows).toEqual(expect.arrayContaining([
        expect.objectContaining({ run_kind: 'EXPIRY', last_success_at: expect.anything() }),
        expect.objectContaining({ run_kind: 'RECONCILIATION', last_success_at: expect.anything() }),
      ]));
      const batchKinds = await pool.query<{ run_kind: string; status: string }>('SELECT run_kind,status FROM inventory.lifecycle_run_batch WHERE organization_id=$1 ORDER BY run_kind,sequence', [readyOrg]);
      expect(batchKinds.rows).toEqual(expect.arrayContaining([
        { run_kind: 'EXPIRY', status: 'SUCCEEDED' },
        { run_kind: 'RECONCILIATION', status: 'SUCCEEDED' },
      ]));
      const lease = await observability.beginRun({ organizationId: readyOrg, runKind: 'EXPIRY', workerRunId: '00000000-0000-4000-8000-000000000ae1', requestId: '00000000-0000-4000-8000-000000000ae2', servicePrincipalId: principalByOrg.get(readyOrg)! });
      if ('replayed' in lease) throw new Error('expected a fresh lifecycle claim');
      await expect(observability.beginRun({ organizationId: readyOrg, runKind: 'EXPIRY', workerRunId: '00000000-0000-4000-8000-000000000ae3', requestId: '00000000-0000-4000-8000-000000000ae4', servicePrincipalId: principalByOrg.get(readyOrg)! })).rejects.toBeInstanceOf(LifecycleRunAlreadyRunningError);
      await expect(observability.heartbeat({ ...lease, ownerToken: Buffer.alloc(32, 9) })).rejects.toBeInstanceOf(LifecycleRunOwnershipLostError);
      await expect(observability.finishRun({ claim: lease, status: 'SUCCEEDED' })).rejects.toBeInstanceOf(LifecycleRunFinalizationConflictError);
      await recordEmptyExpiryBatch(lease);
      await observability.finishRun({ claim: lease, status: 'SUCCEEDED' });

      const contradictoryClaim = await observability.beginRun({ organizationId: readyOrg, runKind: 'EXPIRY', workerRunId: '00000000-0000-4000-8000-000000000ae5', requestId: '00000000-0000-4000-8000-000000000ae6', servicePrincipalId: principalByOrg.get(readyOrg)! });
      if ('replayed' in contradictoryClaim) throw new Error('expected a fresh contradictory terminal test claim');
      await recordEmptyExpiryBatch(contradictoryClaim);
      await expect(observability.finishRun({ claim: contradictoryClaim, status: 'FAILED', failureCode: 'EXPIRY_EXECUTION_FAILED' })).rejects.toBeInstanceOf(LifecycleRunFinalizationConflictError);
      await observability.finishRun({ claim: contradictoryClaim, status: 'SUCCEEDED' });

      const unhealthyClaim = await observability.beginRun({ organizationId: readyOrg, runKind: 'RECONCILIATION', workerRunId: '00000000-0000-4000-8000-000000000ae7', requestId: '00000000-0000-4000-8000-000000000ae8', servicePrincipalId: principalByOrg.get(readyOrg)! });
      if ('replayed' in unhealthyClaim) throw new Error('expected a fresh unhealthy terminal test claim');
      await recordUnhealthyReconciliationBatch(unhealthyClaim);
      await expect(observability.finishRun({ claim: unhealthyClaim, status: 'SUCCEEDED' })).rejects.toBeInstanceOf(LifecycleRunFinalizationConflictError);
      await observability.finishRun({ claim: unhealthyClaim, status: 'UNHEALTHY', failureCode: 'RECONCILIATION_MISMATCH' });
      await pool.query(`UPDATE inventory.lifecycle_alert_event SET delivery_status='PENDING',delivery_claimed_at=NULL,delivery_claim_owner_token=NULL,delivery_claim_expires_at=NULL,published_at=NULL,last_delivery_error=NULL,next_attempt_at=clock_timestamp() WHERE organization_id = ANY($1::uuid[])`, [[readyOrg, disabledOrg, missingOrg]]);
      const alertRows = await pool.query<{ event_type: string; payload: Record<string, unknown> }>(`SELECT event_type,payload FROM integration.outbox_event WHERE organization_id = ANY($1::uuid[]) AND event_type LIKE 'inventory.lifecycle.alert.%' ORDER BY created_at`, [[disabledOrg, missingOrg]]);
      expect(alertRows.rows.length).toBeGreaterThanOrEqual(2);
      expect(alertRows.rows.every((row) => row.payload.workerRunId !== undefined)).toBe(true);

      await expect(runWorkerFromEnvironment({
        NODE_ENV: 'test',
        DATABASE_URL: databaseUrl,
        SESSION_SECRET: 'r7-r2-worker-test-secret-r7-r2-worker-test-secret',
        WORKER_ONCE: 'true',
      })).rejects.toThrow();

      const readyPrincipal = principalByOrg.get(readyOrg)!;
      const actorFacts = await pool.query<{ actor_kind: string; actor_user_id: string | null; actor_service_principal_id: string | null; payload: Record<string, unknown> | null }>(`SELECT o.actor_kind,o.actor_user_id,o.actor_service_principal_id,NULL::jsonb AS payload FROM inventory.operation o WHERE o.organization_id=$1 AND o.operation_type='EXPIRY_RELEASE' UNION ALL SELECT a.actor_kind,a.actor_user_id,a.actor_service_principal_id,NULL::jsonb FROM audit.audit_event a WHERE a.organization_id=$1 AND a.action='inventory.reservation.expired' UNION ALL SELECT NULL,NULL,NULL,e.payload FROM integration.outbox_event e WHERE e.organization_id=$1 AND e.event_type='inventory.reservation.expired'`, [readyOrg]);
      expect(actorFacts.rows).toHaveLength(3);
      expect(actorFacts.rows.filter((row) => row.actor_kind === 'SERVICE' && row.actor_service_principal_id === readyPrincipal && row.actor_user_id === null)).toHaveLength(2);
      expect(actorFacts.rows.filter((row) => {
        const actor = row.payload?.actor;
        return typeof actor === 'object' && actor !== null
          && (actor as Record<string, unknown>).kind === 'SERVICE'
          && (actor as Record<string, unknown>).servicePrincipalId === readyPrincipal
          && (actor as Record<string, unknown>).serviceCode === 'INVENTORY_LIFECYCLE_WORKER';
      })).toHaveLength(1);

      await pool.query('INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,\'LOCAL_PASSWORD\',\'later-user\',\'later-user@example.test\',\'Later user\')', ['00000000-0000-4000-8000-000000000a14', readyOrg]);
      await pool.query('UPDATE iam.user_account SET status=\'DISABLED\' WHERE id=$1', ['00000000-0000-4000-8000-000000000a14']);
      await expect(pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=\'INVENTORY_LIFECYCLE_WORKER\'', [readyOrg])).resolves.toMatchObject({ rows: [{ id: readyPrincipal }] });

      const wrongOrgClient = await pool.connect();
      try {
        await expect(new PostgresServicePrincipalStore(pool).requireActiveInventoryLifecyclePrincipal(wrongOrgClient, disabledOrg, readyPrincipal)).rejects.toBeInstanceOf(ServicePrincipalValidationError);
      } finally {
        wrongOrgClient.release();
      }
      await expect(pool.query('UPDATE iam.service_principal SET service_code=\'WRONG_CODE\' WHERE organization_id=$1 AND id=$2', [readyOrg, readyPrincipal])).rejects.toThrow();

      await pool.query('UPDATE iam.user_account SET status=\'ACTIVE\' WHERE id=$1', [missingUser]);
      const repairClient = await pool.connect();
      try {
        await repairClient.query('BEGIN');
        await new PostgresServicePrincipalStore(pool).provisionInventoryLifecyclePrincipal(repairClient, missingOrg, userCommandActor(missingUser), '00000000-0000-4000-8000-000000000af1');
        await repairClient.query('COMMIT');
      } catch (error) {
        await repairClient.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        repairClient.release();
      }
      await pool.query('UPDATE iam.user_account SET status=\'DISABLED\' WHERE id=$1', [missingUser]);
      const repaired = await lifecycle.listExpiryTenants();
      await expect(runInventoryLifecycleOnce(lifecycle, repaired, (line) => alerts.push(line), observability)).resolves.toMatchObject({ expiredCount: 1, failed: true });
      await expect(pool.query<{ status: string }>('SELECT status FROM inventory.reservation WHERE id=$1', [missingReservation])).resolves.toMatchObject({ rows: [{ status: 'EXPIRED' }] });
      await expect(pool.query<{ releases: number }>(`SELECT count(*)::int AS releases FROM inventory.movement WHERE reservation_id=$1 AND movement_type='EXPIRY_RELEASE'`, [missingReservation])).resolves.toMatchObject({ rows: [{ releases: 1 }] });

      const identity = new PostgresIdentityStore(pool);
      await expect(identity.findUserForProvider('LOCAL_PASSWORD', { subject: readyPrincipal })).resolves.toBeUndefined();
      const internalAudit = await identity.listInternalAuditEvents({ organizationId: readyOrg });
      expect(internalAudit.some((event) => event.actor.kind === 'SERVICE' && event.actor.servicePrincipalId === readyPrincipal)).toBe(true);

      const replayInput = { organizationId: readyOrg, runKind: 'EXPIRY' as const, workerRunId: '00000000-0000-4000-8000-000000000b01', requestId: '00000000-0000-4000-8000-000000000b02', servicePrincipalId: readyPrincipal };
      const replayClaim = await observability.beginRun(replayInput);
      if ('replayed' in replayClaim) throw new Error('expected a new replay test claim');
      await recordEmptyExpiryBatch(replayClaim);
      await observability.finishRun({ claim: replayClaim, status: 'SUCCEEDED' });
      const replay = await observability.beginRun(replayInput);
      expect(replay).toEqual(expect.objectContaining({ replayed: true, status: 'SUCCEEDED', failureCode: null, runId: replayClaim.runId }));
      await expect(pool.query<{ failure_code: string | null }>('SELECT failure_code FROM inventory.lifecycle_run WHERE id=$1', [replayClaim.runId])).resolves.toMatchObject({ rows: [{ failure_code: null }] });

      const staleInput = { organizationId: readyOrg, runKind: 'EXPIRY' as const, workerRunId: '00000000-0000-4000-8000-000000000b03', requestId: '00000000-0000-4000-8000-000000000b04', servicePrincipalId: readyPrincipal };
      const staleClaim = await observability.beginRun(staleInput);
      if ('replayed' in staleClaim) throw new Error('expected a new stale-lease claim');
      await pool.query('UPDATE inventory.lifecycle_run_state SET claim_expires_at=clock_timestamp()-interval \'1 second\' WHERE organization_id=$1 AND run_kind=\'EXPIRY\' AND active_run_id=$2', [readyOrg, staleClaim.runId]);
      const replacement = await observability.beginRun({ ...staleInput, workerRunId: '00000000-0000-4000-8000-000000000b05', requestId: '00000000-0000-4000-8000-000000000b06' });
      if ('replayed' in replacement) throw new Error('expected a replacement claim after lease expiry');
      await expect(pool.query<{ status: string; failure_code: string | null; batch_count: string }>(`SELECT r.status,r.failure_code,count(b.id)::text AS batch_count FROM inventory.lifecycle_run r LEFT JOIN inventory.lifecycle_run_batch b ON b.organization_id=r.organization_id AND b.run_id=r.id WHERE r.id=$1 GROUP BY r.id,r.status,r.failure_code`, [staleClaim.runId])).resolves.toMatchObject({ rows: [{ status: 'FAILED', failure_code: 'LEASE_EXPIRED', batch_count: '1' }] });
      const staleReplay = await observability.beginRun(staleInput);
      expect(staleReplay).toEqual(expect.objectContaining({ replayed: true, status: 'FAILED', failureCode: 'LEASE_EXPIRED', runId: staleClaim.runId }));
      await expect(pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM inventory.lifecycle_alert_event WHERE organization_id=$1 AND transition='OPENED' AND payload->>'alertType'='STALE_LEASE'`, [readyOrg])).resolves.toMatchObject({ rows: [{ count: '1' }] });
      await recordEmptyExpiryBatch(replacement);
      await observability.finishRun({ claim: replacement, status: 'SUCCEEDED' });

      const deliveryEvents = await pool.query<{ id: string }>(`SELECT id FROM inventory.lifecycle_alert_event WHERE organization_id = ANY($1::uuid[]) AND delivery_status='PENDING' AND next_attempt_at <= clock_timestamp() ORDER BY created_at,id`, [[readyOrg, disabledOrg, missingOrg]]);
      expect(deliveryEvents.rows.length).toBeGreaterThanOrEqual(2);
      const staleEvent = deliveryEvents.rows[0]!;
      const firstOwner = await observability.beginAlertDelivery(staleEvent.id);
      if (firstOwner.status !== 'CLAIMED') throw new Error('expected a first alert delivery claim');
      await pool.query('UPDATE inventory.lifecycle_alert_event SET delivery_claim_expires_at=clock_timestamp()-interval \'1 second\' WHERE id=$1', [staleEvent.id]);
      const secondOwner = await observability.beginAlertDelivery(staleEvent.id);
      if (secondOwner.status !== 'CLAIMED') throw new Error('expected a takeover alert delivery claim');
      await expect(observability.markAlertDeliveryFailed(staleEvent.id, new Error('late old owner'), firstOwner.claim.ownerToken)).rejects.toMatchObject({ code: 'LIFECYCLE_ALERT_DELIVERY_OWNERSHIP_LOST' });
      await observability.markAlertDeliveryPublished(staleEvent.id, secondOwner.claim.ownerToken);
      const staleOutboxId = (await pool.query<{ outbox_event_id: string }>('SELECT outbox_event_id FROM inventory.lifecycle_alert_event WHERE id=$1', [staleEvent.id])).rows[0]!.outbox_event_id;
      await pool.query(`UPDATE integration.outbox_event SET available_at=clock_timestamp()+interval '1 day' WHERE organization_id = ANY($1::uuid[]) AND id <> $2`, [[readyOrg, disabledOrg, missingOrg], staleOutboxId]);
      await pool.query(`UPDATE integration.outbox_event SET status='PENDING',available_at=clock_timestamp(),attempts=0,claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE id=$1`, [staleOutboxId]);
      const alreadyPublishedWorker = new OutboxWorker(new PostgresOutboxSource(pool), { publish: (event) => new InventoryLifecycleAlertProcessor(new DisabledInventoryLifecycleAlertSink(), observability).process(event) });
      await expect(alreadyPublishedWorker.runOnce(1)).resolves.toBe(1);
      await expect(pool.query<{ status: string }>('SELECT status FROM integration.outbox_event WHERE id=$1', [staleOutboxId])).resolves.toMatchObject({ rows: [{ status: 'PUBLISHED' }] });

      const retryEvent = deliveryEvents.rows[1]!;
      const failedOwner = await observability.beginAlertDelivery(retryEvent.id);
      if (failedOwner.status !== 'CLAIMED') throw new Error('expected a retry alert delivery claim');
      await observability.markAlertDeliveryFailed(retryEvent.id, new Error('controlled sink down'), failedOwner.claim.ownerToken);
      await pool.query('UPDATE inventory.lifecycle_alert_event SET next_attempt_at=clock_timestamp()-interval \'1 second\' WHERE id=$1', [retryEvent.id]);
      const retryOwner = await observability.beginAlertDelivery(retryEvent.id);
      if (retryOwner.status !== 'CLAIMED') throw new Error('expected a second retry alert delivery claim');
      await observability.markAlertDeliveryPublished(retryEvent.id, retryOwner.claim.ownerToken);
      await expect(pool.query<{ delivery_status: string; delivery_attempts: number }>(`SELECT delivery_status,delivery_attempts FROM inventory.lifecycle_alert_event WHERE id = ANY($1::uuid[]) ORDER BY id`, [[staleEvent.id, retryEvent.id]])).resolves.toMatchObject({ rows: expect.arrayContaining([expect.objectContaining({ delivery_status: 'PUBLISHED', delivery_attempts: 2 })]) });

      const deferredEvent = deliveryEvents.rows[2] ?? retryEvent;
      await pool.query(`UPDATE inventory.lifecycle_alert_event SET delivery_status='FAILED',delivery_attempts=GREATEST(delivery_attempts,1),last_delivery_error='backoff',next_attempt_at=clock_timestamp()+interval '1 hour',delivery_claimed_at=NULL,delivery_claim_owner_token=NULL,delivery_claim_expires_at=NULL,published_at=NULL WHERE id=$1`, [deferredEvent.id]);
      await pool.query(`UPDATE integration.outbox_event SET status='PUBLISHED',published_at=clock_timestamp(),available_at=clock_timestamp()+interval '1 day',claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE organization_id = ANY($1::uuid[]) AND id <> $2`, [[readyOrg, disabledOrg, missingOrg], (await pool.query<{ outbox_event_id: string }>('SELECT outbox_event_id FROM inventory.lifecycle_alert_event WHERE id=$1', [deferredEvent.id])).rows[0]!.outbox_event_id]);
      const deferredOutboxId = (await pool.query<{ outbox_event_id: string }>('SELECT outbox_event_id FROM inventory.lifecycle_alert_event WHERE id=$1', [deferredEvent.id])).rows[0]!.outbox_event_id!;
      await pool.query(`UPDATE integration.outbox_event SET status='PENDING',available_at=clock_timestamp(),published_at=NULL,last_error_code=NULL,claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE id=$1`, [deferredOutboxId]);
      const deferredWorker = new OutboxWorker(new PostgresOutboxSource(pool), { publish: (event) => new InventoryLifecycleAlertProcessor(new DisabledInventoryLifecycleAlertSink(), observability).process(event) });
      for (let attempt = 0; attempt < 6; attempt += 1) {
        await pool.query(`UPDATE integration.outbox_event SET status='PENDING',available_at=clock_timestamp(),attempts=0,claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE id=$1`, [deferredOutboxId]);
        await expect(deferredWorker.runOnce(1)).resolves.toBe(1);
      }
      await expect(pool.query<{ status: string; attempts: number }>('SELECT status,attempts FROM integration.outbox_event WHERE id=$1', [deferredOutboxId])).resolves.toMatchObject({ rows: [{ status: 'PENDING', attempts: 0 }] });
      await expect(pool.query<{ delivery_status: string }>('SELECT delivery_status FROM inventory.lifecycle_alert_event WHERE id=$1', [deferredEvent.id])).resolves.toMatchObject({ rows: [{ delivery_status: 'FAILED' }] });
      await pool.query(`UPDATE inventory.lifecycle_alert_event SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1`, [deferredEvent.id]);
      await pool.query(`UPDATE integration.outbox_event SET available_at=clock_timestamp(),status='PENDING',attempts=0 WHERE id=$1`, [deferredOutboxId]);
      const recoveredSink = new (await import('../../apps/worker/src/inventory-lifecycle-alert-processor.js')).ControlledInventoryLifecycleAlertSink();
      const recoveredWorker = new OutboxWorker(new PostgresOutboxSource(pool), { publish: (event) => new InventoryLifecycleAlertProcessor(recoveredSink, observability).process(event) });
      await expect(recoveredWorker.runOnce(1)).resolves.toBe(1);
      expect(recoveredSink.delivered).toHaveLength(1);
      await expect(pool.query<{ delivery_status: string }>('SELECT delivery_status FROM inventory.lifecycle_alert_event WHERE id=$1', [deferredEvent.id])).resolves.toMatchObject({ rows: [{ delivery_status: 'PUBLISHED' }] });
      await expect(pool.query<{ status: string }>('SELECT status FROM integration.outbox_event WHERE id=$1', [deferredOutboxId])).resolves.toMatchObject({ rows: [{ status: 'PUBLISHED' }] });

      const staleIds = [staleClaim.runId, replacement.runId];
      await pool.query('UPDATE inventory.lifecycle_alert_incident SET status=\'RESOLVED\',resolved_at=clock_timestamp()-interval \'400 days\',last_seen_at=clock_timestamp()-interval \'400 days\' WHERE organization_id=$1 AND alert_type=\'STALE_LEASE\'', [readyOrg]);
      await pool.query('UPDATE inventory.lifecycle_alert_event SET created_at=clock_timestamp()-interval \'400 days\',delivery_status=\'PUBLISHED\',delivery_attempts=GREATEST(delivery_attempts,1),delivery_claimed_at=NULL,delivery_claim_owner_token=NULL,delivery_claim_expires_at=NULL,published_at=clock_timestamp()-interval \'400 days\',last_delivery_error=NULL,next_attempt_at=NULL WHERE organization_id=$1 AND payload->>\'alertType\'=\'STALE_LEASE\'', [readyOrg]);
      await pool.query('UPDATE integration.outbox_event SET created_at=clock_timestamp()-interval \'400 days\',status=\'PUBLISHED\',published_at=clock_timestamp()-interval \'400 days\' WHERE organization_id=$1 AND event_type LIKE \'inventory.lifecycle.alert.%\' AND payload->>\'alertType\'=\'STALE_LEASE\'', [readyOrg]);
      await pool.query('UPDATE inventory.lifecycle_run SET started_at=clock_timestamp()-interval \'400 days\',completed_at=clock_timestamp()-interval \'400 days\' WHERE id=ANY($1::uuid[])', [staleIds]);
      await observability.retain({ organizationId: readyOrg, mismatchDays: 90, terminalDays: 365, limit: 500 });
      await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_run WHERE id=ANY($1::uuid[])', [staleIds])).resolves.toMatchObject({ rows: [{ count: '0' }] });
      await expect(pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM inventory.lifecycle_alert_incident WHERE organization_id=$1 AND alert_type='STALE_LEASE'`, [readyOrg])).resolves.toMatchObject({ rows: [{ count: '0' }] });
    } finally {
      await pool.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('retains running mismatches and skips a locked terminal mismatch for a later batch', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 6 });
    const organizationId = randomUUID();
    const productId = randomUUID();
    const skuId = randomUUID();
    const locationId = randomUUID();
    const balanceId = randomUUID();
    await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$2)', [organizationId, `RET-${organizationId.slice(0, 8)}`]);
    try {
      await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,$3,$3,'PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId, `RET-P-${organizationId.slice(0, 8)}`]);
      await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,standardization_mode) VALUES ($1,$2,$3,$4,$4,'PCS','PCS','NONE',0,1,'ACTIVE','{}'::jsonb,'STRICT')`, [skuId, organizationId, productId, `RET-S-${organizationId.slice(0, 8)}`]);
      await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'RET','Retention')`, [locationId, organizationId]);
      await pool.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit) VALUES ($1,$2,$3,$4,1,0,'PCS')`, [balanceId, organizationId, skuId, locationId]);
      const principal = (await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0]!;
      const runningRunId = randomUUID();
      const lockedTerminalRunId = randomUUID();
      const freeTerminalRunId = randomUUID();
      for (const [runId, status, completedAt] of [[runningRunId, 'RUNNING', null], [lockedTerminalRunId, 'UNHEALTHY', "clock_timestamp()-interval '100 days'"], [freeTerminalRunId, 'UNHEALTHY', "clock_timestamp()-interval '100 days'"]] as const) {
        await pool.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,failure_code,started_at,completed_at) VALUES ($1,$2,'RECONCILIATION',$3,$4,$5,$6,CASE WHEN $6='RUNNING' THEN NULL ELSE 'RECONCILIATION_MISMATCH' END,clock_timestamp()-interval '100 days',${completedAt === null ? 'NULL' : completedAt})`, [runId, organizationId, randomUUID(), randomUUID(), principal.id, status]);
        await pool.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,checked,mismatch_count,full_mismatch_count,details_truncated,failure_code,started_at,completed_at) VALUES ($1,$2,$3,'RECONCILIATION',1,'UNHEALTHY',1,1,1,false,'RECONCILIATION_MISMATCH',clock_timestamp()-interval '100 days',clock_timestamp()-interval '100 days')`, [randomUUID(), organizationId, runId]);
      }
      for (const runId of [runningRunId, lockedTerminalRunId, freeTerminalRunId]) {
        await pool.query(`INSERT INTO inventory.lifecycle_reconciliation_mismatch (organization_id,run_id,run_kind,balance_id,sku_id,location_id,actual_on_hand,expected_on_hand,actual_reserved,movement_reserved,active_reserved,observed_at) VALUES ($1,$2,'RECONCILIATION',$3,$4,$5,1,0,0,0,0,clock_timestamp()-interval '100 days')`, [organizationId, runId, balanceId, skuId, locationId]);
      }
      const observability = new PostgresInventoryLifecycleObservabilityStore(pool);
      const blocker = await pool.connect();
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT balance_id FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2 FOR UPDATE', [organizationId, lockedTerminalRunId]);
        await expect(observability.retain({ organizationId, mismatchDays: 90, terminalDays: 365, limit: 10 })).resolves.toMatchObject({ mismatches: 1 });
        await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2', [organizationId, runningRunId])).resolves.toMatchObject({ rows: [{ count: '1' }] });
        await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2', [organizationId, lockedTerminalRunId])).resolves.toMatchObject({ rows: [{ count: '1' }] });
        await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2', [organizationId, freeTerminalRunId])).resolves.toMatchObject({ rows: [{ count: '0' }] });
        await blocker.query('COMMIT');
      } finally {
        await blocker.query('ROLLBACK').catch(() => undefined);
        blocker.release();
      }
      await expect(observability.retain({ organizationId, mismatchDays: 90, terminalDays: 365, limit: 10 })).resolves.toMatchObject({ mismatches: 1 });
      await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2', [organizationId, lockedTerminalRunId])).resolves.toMatchObject({ rows: [{ count: '0' }] });
      await expect(pool.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.lifecycle_reconciliation_mismatch WHERE organization_id=$1 AND run_id=$2', [organizationId, runningRunId])).resolves.toMatchObject({ rows: [{ count: '1' }] });
    } finally {
      await pool.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('persists the full reconciliation count and stable mismatch keyset pages', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
    const organizationId = '00000000-0000-4000-8000-000000000c01';
    const productId = '00000000-0000-4000-8000-000000000c02';
    const workerRunId = '00000000-0000-4000-8000-000000000c04';
    const requestId = '00000000-0000-4000-8000-000000000c05';
    try {
      await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,\'OBS-MANY\',\'Observability many\')', [organizationId]);
      await pool.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,'OBS-MANY-PRODUCT','Observation many product','PCS','ACTIVE','{}'::jsonb)`, [productId, organizationId]);
      await pool.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,standardization_mode)
        SELECT gen_random_uuid(),$1,$2,'OBS-MANY-SKU-'||n,'Observation many SKU','PCS','PCS','NONE',0,1,'ACTIVE','{}'::jsonb,'STRICT'
          FROM generate_series(1,1001) AS series(n)`, [organizationId, productId]);
      await pool.query(`INSERT INTO inventory.location (id,organization_id,code,name)
        SELECT gen_random_uuid(),$1,'OBS-MANY-'||n,'Observation many location'
          FROM generate_series(1,1001) AS series(n)`, [organizationId]);
      await pool.query(`WITH skus AS (SELECT id,row_number() OVER (ORDER BY id) AS n FROM catalog.sku WHERE organization_id=$1 AND product_id=$2), locations AS (SELECT id,row_number() OVER (ORDER BY id) AS n FROM inventory.location WHERE organization_id=$1)
        INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,on_hand,reserved,unit)
        SELECT gen_random_uuid(),$1,skus.id,locations.id,1.000000,0.000000,'PCS' FROM skus JOIN locations USING (n)`, [organizationId, productId]);
      const balances = (await pool.query<{ id: string; sku_id: string; location_id: string }>('SELECT id,sku_id,location_id FROM inventory.balance WHERE organization_id=$1 ORDER BY id LIMIT 1001', [organizationId])).rows;
      expect(balances).toHaveLength(1001);
      const servicePrincipals = new PostgresServicePrincipalStore(pool);
      const principal = await pool.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER']);
      expect(principal.rows).toHaveLength(1);
      const principalId = principal.rows[0]!.id;
      const observability = new PostgresInventoryLifecycleObservabilityStore(pool, servicePrincipals);
      const begun = await observability.beginRun({ organizationId, runKind: 'RECONCILIATION', workerRunId, requestId, servicePrincipalId: principalId });
      if ('replayed' in begun) throw new Error('expected a new reconciliation claim');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await observability.recordReconciliationBatch(client, begun, {
          checked: 1001,
          fullMismatchCount: 1001,
          mismatches: balances.map((balance) => ({ runId: begun.runId, balanceId: balance.id, skuId: balance.sku_id, locationId: balance.location_id, actualOnHand: '1.000000', expectedOnHand: '0.000000', actualReserved: '0.000000', movementReserved: '0.000000', activeReserved: '0.000000' })),
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
      await observability.finishRun({ claim: begun, status: 'UNHEALTHY', failureCode: 'RECONCILIATION_MISMATCH' });
      const first = await observability.getRun({ organizationId, runId: begun.runId, mismatchLimit: 100 });
      expect(first?.batches).toEqual(expect.arrayContaining([expect.objectContaining({ fullMismatchCount: 1001, mismatchCount: 1000, detailsTruncated: true })]));
      expect(first?.mismatches).toHaveLength(100);
      expect(first?.mismatchNextCursor).not.toBeNull();
      const second = await observability.getRun({ organizationId, runId: begun.runId, mismatchLimit: 100, mismatchAfter: first!.mismatchNextCursor! });
      const repeatedSecond = await observability.getRun({ organizationId, runId: begun.runId, mismatchLimit: 100, mismatchAfter: first!.mismatchNextCursor! });
      expect(second?.mismatches).toHaveLength(100);
      expect(second?.mismatches).toEqual(repeatedSecond?.mismatches);
      expect(second?.mismatches[0]?.balanceId).not.toBe(first?.mismatches[0]?.balanceId);
    } finally {
      await pool.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('persists safe email failures and prevents duplicate sends after an outer outbox ack failure', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl === undefined) return;
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 6 });
    const organizationId = randomUUID();
    const config: InventoryEmailAlertConfig = {
      routeName: '我的测试邮箱', fromName: 'Autoflow Inventory Alerts', messageIdDomain: 'alerts.example.test', smtpHost: 'smtp.example.test', smtpPort: 587,
      tlsMode: 'STARTTLS_REQUIRED', authMethod: 'AUTO', secretFile: '/tmp/fake-secret.json', smtpUsername: 'fake-user@example.test', smtpSecret: 'fake-secret',
      fromAddress: 'alerts@example.test', toAddress: 'test-recipient@example.test',
    };
    const transport = new IntegrationFakeEmailTransport(config.toAddress);
    try {
      await pool.query(`UPDATE integration.outbox_event SET status='PENDING',available_at=clock_timestamp()+interval '1 day',claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE status IN ('PENDING','CLAIMED')`);
      await pool.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$2)', [organizationId, `EMAIL-${organizationId.slice(0, 8)}`]);
      const observability = new PostgresInventoryLifecycleObservabilityStore(pool);
      const failedEvent = await insertEmailLifecycleEvent(pool, organizationId, 'EMAIL-FAILURE', 'RECONCILIATION_EXECUTION_FAILED');
      transport.error = Object.assign(new Error('provider response=451 recipient=test-recipient@example.test secret=fake-secret'), { code: 'ETIMEDOUT', permanent: false });
      const sink = new EmailInventoryLifecycleAlertSink(config, transport);
      const processor = new InventoryLifecycleAlertProcessor(sink, observability);
      const source = new PostgresOutboxSource(pool);
      const failedClaim = (await source.claimBatch(1))[0];
      expect(failedClaim?.id).toBe(failedEvent.outboxEventId);
      await expect(processor.process(failedClaim!)).rejects.toMatchObject({ safeCode: 'EMAIL_SMTP_TRANSIENT_FAILURE' });
      await expect(pool.query<{ delivery_status: string; last_delivery_error: string }>('SELECT delivery_status,last_delivery_error FROM inventory.lifecycle_alert_event WHERE id=$1', [failedEvent.alertEventId])).resolves.toMatchObject({ rows: [{ delivery_status: 'FAILED', last_delivery_error: 'EMAIL_SMTP_TRANSIENT_FAILURE' }] });
      const failedFacts = await pool.query<{ last_delivery_error: string; payload: Record<string, unknown> }>('SELECT last_delivery_error,payload FROM inventory.lifecycle_alert_event WHERE id=$1', [failedEvent.alertEventId]);
      expect(JSON.stringify(failedFacts.rows[0])).not.toContain('provider response=451');
      expect(JSON.stringify(failedFacts.rows[0])).not.toContain('fake-secret');
      await pool.query(`UPDATE integration.outbox_event SET status='PENDING',available_at=clock_timestamp()+interval '1 hour',claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE id=$1`, [failedEvent.outboxEventId]);

      transport.error = undefined;
      const successEvent = await insertEmailLifecycleEvent(pool, organizationId, 'EMAIL-ACK', 'RECONCILIATION_EXECUTION_FAILED');
      await pool.query('UPDATE integration.outbox_event SET available_at=clock_timestamp()+interval \'1 hour\' WHERE id=$1', [failedEvent.outboxEventId]);
      const ackFailureSource = ackFailureOnceSource(source);
      const successWorker = new OutboxWorker(ackFailureSource, { publish: (event) => processor.process(event) });
      await expect(successWorker.runOnce(1)).rejects.toThrow('outer outbox acknowledgement unavailable');
      const sendsAfterFirstSuccess = transport.messages.filter((message) => message.messageId.includes(successEvent.alertEventId)).length;
      expect(sendsAfterFirstSuccess).toBe(1);
      await expect(pool.query<{ delivery_status: string; delivery_attempts: number }>('SELECT delivery_status,delivery_attempts FROM inventory.lifecycle_alert_event WHERE id=$1', [successEvent.alertEventId])).resolves.toMatchObject({ rows: [{ delivery_status: 'PUBLISHED', delivery_attempts: 1 }] });
      await pool.query('UPDATE integration.outbox_event SET status=\'PENDING\',available_at=clock_timestamp(),published_at=NULL,claimed_at=NULL,claim_owner_token=NULL,claim_expires_at=NULL WHERE id=$1', [successEvent.outboxEventId]);
      await expect(successWorker.runOnce(1)).resolves.toBe(1);
      expect(transport.messages.filter((message) => message.messageId.includes(successEvent.alertEventId))).toHaveLength(1);
      await expect(pool.query<{ status: string }>('SELECT status FROM integration.outbox_event WHERE id=$1', [successEvent.outboxEventId])).resolves.toMatchObject({ rows: [{ status: 'PUBLISHED' }] });
    } finally {
      await pool.end();
    }
  });
});

class IntegrationFakeEmailTransport implements InventoryEmailTransport {
  readonly messages: InventoryEmailMessage[] = [];
  error: unknown;

  constructor(private readonly acceptedAddress: string) {}

  async send(message: InventoryEmailMessage): Promise<InventoryEmailSendResult> {
    this.messages.push(message);
    if (this.error !== undefined) throw this.error;
    return { accepted: [this.acceptedAddress], rejected: [] };
  }

  async verify(): Promise<void> {}

  async close(): Promise<void> {}
}

async function insertEmailLifecycleEvent(pool: pg.Pool, organizationId: string, label: string, alertType: string): Promise<{ alertEventId: string; outboxEventId: string }> {
  const incidentId = randomUUID();
  const alertEventId = randomUUID();
  const outboxEventId = randomUUID();
  const payload = {
    alertEventId,
    incidentId,
    runId: null,
    organizationId,
    alertType,
    severity: 'ERROR',
    transition: 'OPENED',
    workerRunId: randomUUID(),
    requestId: randomUUID(),
    occurredAt: new Date().toISOString(),
  };
  await pool.query(`INSERT INTO inventory.lifecycle_alert_incident (id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,next_notification_at)
    VALUES ($1,$2,$3,$4,'OPEN','ERROR',1,1,clock_timestamp())`, [incidentId, organizationId, alertType, `${label}:${organizationId}`]);
  await pool.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
    VALUES ($1,$2,'INVENTORY_LIFECYCLE_ALERT',$3,'inventory.lifecycle.alert.opened',$4::jsonb)`, [outboxEventId, organizationId, incidentId, JSON.stringify(payload)]);
  await pool.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,outbox_event_id,sequence,transition,payload,next_attempt_at)
    VALUES ($1,$2,$3,$4,1,'OPENED',$5::jsonb,clock_timestamp())`, [alertEventId, organizationId, incidentId, outboxEventId, JSON.stringify(payload)]);
  return { alertEventId, outboxEventId };
}

function ackFailureOnceSource(source: PostgresOutboxSource): OutboxSource {
  let fail = true;
  return {
    claimBatch: (limit) => source.claimBatch(limit),
    markPublished: async (id, claimToken) => {
      if (fail) {
        fail = false;
        throw new Error('outer outbox acknowledgement unavailable');
      }
      await source.markPublished(id, claimToken);
    },
    markFailed: (id, error, claimToken) => source.markFailed(id, error, claimToken),
    defer: (id, retryAt, claimToken) => source.defer(id, retryAt, claimToken),
  };
}
