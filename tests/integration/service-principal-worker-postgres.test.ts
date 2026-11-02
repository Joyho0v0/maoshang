import pg from 'pg';
import { runInventoryLifecycleOnce, runWorkerFromEnvironment } from '../../apps/worker/src/main.js';
import { InventoryLifecycleService } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle.service.js';
import { PostgresInventoryStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory.store.js';
import { PostgresInventoryLifecycleObservabilityStore } from '../../apps/api/src/modules/inventory/infrastructure/postgres-inventory-lifecycle-observability.store.js';
import { PostgresServicePrincipalStore, ServicePrincipalValidationError } from '../../apps/api/src/modules/identity/infrastructure/postgres-service-principal.store.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';
import { userCommandActor } from '../../apps/api/src/common/security/command-actor.js';
import { LifecycleRunAlreadyRunningError, LifecycleRunOwnershipLostError } from '../../apps/api/src/modules/inventory/application/inventory-lifecycle-observability.service.js';

describe('Inventory lifecycle service-principal worker PostgreSQL boundary', () => {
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
      await expect(observability.beginRun({ organizationId: readyOrg, runKind: 'EXPIRY', workerRunId: '00000000-0000-4000-8000-000000000ae3', requestId: '00000000-0000-4000-8000-000000000ae4', servicePrincipalId: principalByOrg.get(readyOrg)! })).rejects.toBeInstanceOf(LifecycleRunAlreadyRunningError);
      await expect(observability.heartbeat({ ...lease, ownerToken: Buffer.alloc(32, 9) })).rejects.toBeInstanceOf(LifecycleRunOwnershipLostError);
      await observability.finishRun({ claim: lease, status: 'SUCCEEDED' });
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
    } finally {
      await pool.end();
    }
  });
});
