import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { userCommandActor } from '../../apps/api/src/common/security/command-actor.js';
import { PostgresServicePrincipalStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-service-principal.store.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';

describe('Inventory / Receivables integrity migration', () => {
  it('appends the reservation reference constraints after migration 007 without rewriting prior migrations', async () => {
    const sql = await readFile(new URL('../../packages/database/migrations/008_inventory_receivables_integrity.sql', import.meta.url), 'utf8');
    const followUp = await readFile(new URL('../../packages/database/migrations/009_inventory_receivables_hardening.sql', import.meta.url), 'utf8');
    expect(createHash('sha256').update(sql).digest('hex')).toBe('059cefe9eb386f878c3f8a3af75a7d02e9f2487dcb5d7a6e12fed7bc284a0356');
    expect(sql).toMatch(/inventory_reservation_organization_order_fk/i);
    expect(sql).toMatch(/FOREIGN KEY \(organization_id, order_id\)\s+REFERENCES orders\.order_header \(organization_id, id\)/i);
    expect(sql).toMatch(/inventory_reservation_organization_payment_fk/i);
    expect(sql).toMatch(/FOREIGN KEY \(organization_id, payment_id\)\s+REFERENCES receivables\.payment \(organization_id, id\)/i);
    expect(sql).not.toMatch(/inventory_operation_actor_idx/i);
    expect(sql).not.toMatch(/receivables_review_status_check/i);
    expect(followUp).toMatch(/inventory_operation_actor_idx/i);
    expect(followUp).toMatch(/inventory_reservation_line_location_idx/i);
    expect(followUp).toMatch(/inventory_movement_location_idx/i);
    expect(followUp).toMatch(/inventory_observation_location_idx/i);
    expect(followUp).toMatch(/receivables_payment_submitter_idx/i);
    expect(followUp).toMatch(/receivables_payment_proof_attached_by_idx/i);
    expect(followUp).toMatch(/receivables_review_status_check/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS consumed_quantity/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS active_quantity/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS on_hand_delta/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS reserved_delta/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS reservation_line_id/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS reason_code/i);
    expect(followUp).toMatch(/ADD COLUMN IF NOT EXISTS reversal_of_operation_id/i);
    expect(sql).not.toMatch(/CREATE TABLE|DROP TABLE|DROP SCHEMA/i);
  });

  it('defines the additive 011 service-principal actor migration without changing earlier migration identity', async () => {
    const servicePrincipal = await readFile(new URL('../../packages/database/migrations/011_inventory_service_principal_actor.sql', import.meta.url), 'utf8');
    const successor = await readFile(new URL('../../packages/database/migrations/012_inventory_service_principal_actor_hardening.sql', import.meta.url), 'utf8');
    const migrationNames = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql', '010_inventory_receivables_facts.sql', '011_inventory_service_principal_actor.sql', '012_inventory_service_principal_actor_hardening.sql'];
    expect(servicePrincipal).toMatch(/CREATE TABLE IF NOT EXISTS iam\.service_principal/i);
    expect(servicePrincipal).toMatch(/INVENTORY_LIFECYCLE_WORKER/i);
    expect(servicePrincipal).toMatch(/inventory_service_principal_uuid/i);
    expect(servicePrincipal).toMatch(/AFTER INSERT/i);
    expect(servicePrincipal).toMatch(/NOT VALID/i);
    expect(servicePrincipal).toMatch(/VALIDATE CONSTRAINT/i);
    expect(servicePrincipal).toMatch(/lock_timeout/i);
    expect(servicePrincipal).toMatch(/statement_timeout/i);
    expect(servicePrincipal).not.toMatch(/iam\.user_account.*provider/i);
    expect(successor).toMatch(/audit_event_require_attributed_actor/i);
    expect(successor).toMatch(/LEGACY_UNATTRIBUTED/i);
    expect(successor).toMatch(/lock_timeout/i);
    expect(successor).toMatch(/statement_timeout/i);
    expect(successor).not.toMatch(/ALTER TABLE.*011|DROP TABLE|DROP SCHEMA/i);
    for (const migrationName of migrationNames) await expect(readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8')).resolves.toBeTypeOf('string');
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('provisions stable service actors and classifies legacy audit rows transactionally', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Service principal migration test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_actor_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const organizationId = '00000000-0000-4000-8000-000000000911';
    const userId = '00000000-0000-4000-8000-000000000912';
    const auditId = '00000000-0000-4000-8000-000000000913';
    const requestId = '00000000-0000-4000-8000-000000000914';
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrl.toString() });
    try {
      await client.connect();
      const baseMigrations = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql', '010_inventory_receivables_facts.sql'];
      for (const migrationName of baseMigrations) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'ACTOR-BACKFILL', 'Actor backfill']);
      await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','actor-backfill-subject','actor-backfill@example.test','Actor backfill')`, [userId, organizationId]);
      await client.query(`INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,NULL,'legacy.test','INVENTORY',$3,'SUCCEEDED',$4)`, [auditId, organizationId, userId, requestId]);
      await client.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,'RECEIPT',$3)`, [randomUUID(), organizationId, userId]);
      await client.query(await readFile(new URL('../../packages/database/migrations/011_inventory_service_principal_actor.sql', import.meta.url), 'utf8'));
      await client.query(await readFile(new URL('../../packages/database/migrations/012_inventory_service_principal_actor_hardening.sql', import.meta.url), 'utf8'));
      const principal = (await client.query<{ id: string; status: string }>('SELECT id,status FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
      expect(principal).toMatchObject({ status: 'ACTIVE', id: expect.any(String) });
      const triggerOrganizationId = '00000000-0000-4000-8000-000000000915';
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [triggerOrganizationId, 'ACTOR-TRIGGER', 'Actor trigger']);
      const triggerPrincipal = (await client.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [triggerOrganizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
      expect(triggerPrincipal).toEqual({ id: expect.any(String) });
      expect((await client.query<{ actor_kind: string; actor_user_id: string | null; actor_service_principal_id: string | null }>('SELECT actor_kind,actor_user_id,actor_service_principal_id FROM audit.audit_event WHERE id=$1', [auditId])).rows).toEqual([{ actor_kind: 'LEGACY_UNATTRIBUTED', actor_user_id: null, actor_service_principal_id: null }]);
      await expect(client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_kind,actor_user_id,actor_service_principal_id) VALUES ($1,$2,\'RELEASE\',\'SERVICE\',$3,$4)', [randomUUID(), organizationId, userId, principal!.id])).rejects.toThrow();
      await expect(client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_kind,actor_service_principal_id) VALUES ($1,$2,\'RELEASE\',\'SERVICE\',$3)', [randomUUID(), organizationId, '00000000-0000-4000-8000-000000000999'])).rejects.toThrow();
      await expect(client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_kind) VALUES ($1,$2,\'RELEASE\',\'USER\')', [randomUUID(), organizationId])).rejects.toThrow();
      await expect(client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_kind,actor_user_id,actor_service_principal_id) VALUES ($1,$2,\'RELEASE\',\'USER\',$3,$4)', [randomUUID(), organizationId, userId, principal!.id])).rejects.toThrow();
      await expect(client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,\'USER\',\'invalid.no-actor\',\'INVENTORY\',$3,\'FAILED\',$4)', [randomUUID(), organizationId, auditId, requestId])).rejects.toThrow();
      await expect(client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,\'LEGACY_UNATTRIBUTED\',\'invalid.new-legacy\',\'INVENTORY\',$3,\'FAILED\',$4)', [randomUUID(), organizationId, auditId, requestId])).rejects.toThrow();
      await expect(client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,actor_user_id,actor_service_principal_id,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,\'USER\',$3,$4,\'invalid.dual-actor\',\'INVENTORY\',$5,\'FAILED\',$6)', [randomUUID(), organizationId, userId, principal!.id, auditId, requestId])).rejects.toThrow();
      const otherOrganizationId = '00000000-0000-4000-8000-000000000916';
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [otherOrganizationId, 'ACTOR-OTHER', 'Actor other']);
      const otherPrincipal = (await client.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [otherOrganizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0];
      await expect(client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_kind,actor_service_principal_id) VALUES ($1,$2,\'EXPIRY_RELEASE\',\'SERVICE\',$3)', [randomUUID(), organizationId, otherPrincipal!.id])).rejects.toThrow();
      const principalStore = new PostgresServicePrincipalStore({} as never);
      await expect(principalStore.provisionInventoryLifecyclePrincipal(client as never, organizationId, userCommandActor(userId), '00000000-0000-4000-8000-000000000917')).resolves.toMatchObject({ kind: 'SERVICE', servicePrincipalId: principal!.id });
      expect((await client.query<{ action: string; actor_kind: string; actor_user_id: string }>('SELECT action,actor_kind,actor_user_id FROM audit.audit_event WHERE action=\'identity.service_principal.provisioned\' AND resource_id=$1', [principal!.id])).rows).toEqual([{ action: 'identity.service_principal.provisioned', actor_kind: 'USER', actor_user_id: userId }]);
      const serviceAuditId = '00000000-0000-4000-8000-000000000918';
      await client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,actor_service_principal_id,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,\'SERVICE\',$3,\'inventory.expiry.released\',\'INVENTORY\',$4,\'SUCCEEDED\',$5)', [serviceAuditId, organizationId, principal!.id, auditId, requestId]);
      const groupId = '00000000-0000-4000-8000-000000000919';
      await client.query('INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,\'ACTOR-GROUP\',\'Actor group\')', [groupId, organizationId]);
      await expect(client.query('INSERT INTO org.membership (id,organization_id,user_id,business_group_id) VALUES ($1,$2,$3,$4)', [randomUUID(), organizationId, principal!.id, groupId])).rejects.toThrow();
      await expect(client.query(`INSERT INTO iam.session (id,organization_id,user_id,token_hash,authz_version,session_epoch,expires_at) VALUES ($1,$2,$3,decode(repeat('00',32),'hex'),1,1,clock_timestamp()+interval '1 hour')`, [randomUUID(), organizationId, principal!.id])).rejects.toThrow();
      await expect(client.query('INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,\'00000000-0000-4000-8000-000000001001\')', [randomUUID(), organizationId, principal!.id])).rejects.toThrow();
      await expect(client.query('INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,\'INVENTORY\',\'ALL_ORG\')', [randomUUID(), organizationId, principal!.id])).rejects.toThrow();
      const auditPool = new pg.Pool({ connectionString: databaseUrl.toString() });
      try {
        const internalAudit = await new PostgresIdentityStore(auditPool).listInternalAuditEvents({ organizationId });
        expect(internalAudit).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: serviceAuditId, actor: { kind: 'SERVICE', servicePrincipalId: principal!.id, serviceCode: 'INVENTORY_LIFECYCLE_WORKER', displayName: 'Inventory lifecycle worker' } }),
          expect.objectContaining({ id: auditId, actor: { kind: 'LEGACY_UNATTRIBUTED' } }),
        ]));
      } finally {
        await auditPool.end();
      }
      await client.query(await readFile(new URL('../../packages/database/migrations/011_inventory_service_principal_actor.sql', import.meta.url), 'utf8'));
      await client.query(await readFile(new URL('../../packages/database/migrations/012_inventory_service_principal_actor_hardening.sql', import.meta.url), 'utf8'));
      const stable = await client.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER']);
      expect(stable.rows).toEqual([{ id: principal!.id }]);
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('rejects orphan reservation order and payment references at the PostgreSQL boundary', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Migration integrity test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_migration_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrl.toString() });
    const organizationId = '00000000-0000-4000-8000-000000000801';
    const migrationNames = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql', '010_inventory_receivables_facts.sql', '011_inventory_service_principal_actor.sql', '012_inventory_service_principal_actor_hardening.sql'];
    try {
      await client.connect();
      for (const migrationName of migrationNames) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'BE-IMP-05-MIGRATION', 'BE IMP 05 migration']);
      await client.query('BEGIN');
      await client.query('SAVEPOINT invalid_reservation_order');
      await expect(client.query('INSERT INTO inventory.reservation (id,organization_id,order_id) VALUES ($1,$2,$3)', ['00000000-0000-4000-8000-000000000802', organizationId, '00000000-0000-4000-8000-000000000803'])).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT invalid_reservation_order');
      await client.query('SAVEPOINT invalid_reservation_payment');
      await expect(client.query('INSERT INTO inventory.reservation (id,organization_id,payment_id) VALUES ($1,$2,$3)', ['00000000-0000-4000-8000-000000000804', organizationId, '00000000-0000-4000-8000-000000000805'])).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT invalid_reservation_payment');
      await client.query('COMMIT');
      const indexes = await client.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname IN ('inventory', 'receivables') AND indexname = ANY($1::text[])`, [[
        'inventory_operation_actor_idx',
        'inventory_reservation_line_location_idx',
        'inventory_movement_location_idx',
        'inventory_observation_location_idx',
        'receivables_payment_submitter_idx',
        'receivables_payment_proof_attached_by_idx',
      ]]);
      expect(indexes.rows.map((row) => row.indexname).sort()).toEqual([
        'inventory_movement_location_idx',
        'inventory_observation_location_idx',
        'inventory_operation_actor_idx',
        'inventory_reservation_line_location_idx',
        'receivables_payment_proof_attached_by_idx',
        'receivables_payment_submitter_idx',
      ]);
      const checks = await client.query<{ conname: string }>(`SELECT conname FROM pg_constraint WHERE conrelid = 'receivables.review'::regclass AND conname = 'receivables_review_status_check'`);
      expect(checks.rows).toEqual([{ conname: 'receivables_review_status_check' }]);
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('preserves signed legacy ISSUE and RELEASE deltas during 008 to 009 upgrade', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Migration upgrade test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_upgrade_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const organizationId = '00000000-0000-4000-8000-000000000821';
    const actorId = '00000000-0000-4000-8000-000000000822';
    const productId = '00000000-0000-4000-8000-000000000823';
    const skuId = '00000000-0000-4000-8000-000000000824';
    const locationId = '00000000-0000-4000-8000-000000000825';
    const issueOperationId = '00000000-0000-4000-8000-000000000826';
    const releaseOperationId = '00000000-0000-4000-8000-000000000827';
    const issueMovementId = '00000000-0000-4000-8000-000000000828';
    const releaseMovementId = '00000000-0000-4000-8000-000000000829';
    const migrationNames = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql'];
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrl.toString() });
    try {
      await client.connect();
      for (const migrationName of migrationNames) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'BE-IMP-05-UPGRADE', 'BE IMP 05 upgrade']);
      await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','upgrade-subject','upgrade@example.test','Upgrade User')`, [actorId, organizationId]);
      await client.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata,version) VALUES ($1,$2,'UPGRADE-PRODUCT','Upgrade Product','PCS','ACTIVE','{}'::jsonb,1)`, [productId, organizationId]);
      await client.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,version) VALUES ($1,$2,$3,'UPGRADE-SKU','Upgrade SKU','PCS','PCS','NONE',0,1.0000,'ACTIVE','{}'::jsonb,1)`, [skuId, organizationId, productId]);
      await client.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'UPGRADE','Upgrade location')`, [locationId, organizationId]);
      await client.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,'ISSUE',$3),($4,$2,'RELEASE',$3)`, [issueOperationId, organizationId, actorId, releaseOperationId]);
      await client.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,movement_type,quantity,unit) VALUES ($1,$2,$3,$4,$5,'ISSUE',-2.000000,'PCS'),($6,$2,$3,$4,$7,'RELEASE',-1.000000,'PCS')`, [issueMovementId, organizationId, skuId, locationId, issueOperationId, releaseMovementId, releaseOperationId]);
      for (const migrationName of ['009_inventory_receivables_hardening.sql', '010_inventory_receivables_facts.sql', '011_inventory_service_principal_actor.sql', '012_inventory_service_principal_actor_hardening.sql']) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      const rows = await client.query<{ movement_type: string; quantity: string; on_hand_delta: string; reserved_delta: string }>('SELECT movement_type,quantity::text,on_hand_delta::text,reserved_delta::text FROM inventory.movement WHERE organization_id=$1 ORDER BY movement_type', [organizationId]);
      expect(rows.rows).toEqual([
        { movement_type: 'ISSUE', quantity: '-2.000000', on_hand_delta: '-2.000000', reserved_delta: '0.000000' },
        { movement_type: 'RELEASE', quantity: '-1.000000', on_hand_delta: '0.000000', reserved_delta: '-1.000000' },
      ]);
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('aborts a locked 008 to 009 upgrade without partial schema or data changes', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Migration timeout test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const organizationId = '00000000-0000-4000-8000-000000000831';
    const actorId = '00000000-0000-4000-8000-000000000832';
    const operationId = '00000000-0000-4000-8000-000000000833';
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrl.toString() });
    const blocker = new pg.Client({ connectionString: databaseUrl.toString() });
    try {
      await client.connect();
      for (const migrationName of ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql']) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'BE-IMP-05-LOCK', 'BE IMP 05 lock test']);
      await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','lock-test-subject','lock-test@example.test','Lock Test')`, [actorId, organizationId]);
      await client.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,'RECEIPT',$3)`, [operationId, organizationId, actorId]);

      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE inventory.operation IN ACCESS EXCLUSIVE MODE');
      const started = Date.now();
      const hardening = await readFile(new URL('../../packages/database/migrations/009_inventory_receivables_hardening.sql', import.meta.url), 'utf8');
      await expect(client.query(hardening)).rejects.toMatchObject({ code: '55P03' });
      expect(Date.now() - started).toBeLessThan(5000);
      await client.query('ROLLBACK');
      await blocker.query('ROLLBACK');
      const schemaState = await client.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='movement' AND column_name IN ('on_hand_delta','reserved_delta')`);
      const indexState = await client.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname='inventory' AND indexname='inventory_operation_actor_idx'`);
      const dataState = await client.query<{ count: string }>('SELECT count(*)::text AS count FROM inventory.operation WHERE organization_id=$1 AND id=$2', [organizationId, operationId]);
      expect(schemaState.rows).toEqual([]);
      expect(indexState.rows).toEqual([]);
      expect(dataState.rows).toEqual([{ count: '1' }]);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('rejects a durable 009 orphan preflight without partial schema or data changes', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Migration preflight test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_orphan_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const organizationId = '00000000-0000-4000-8000-000000000834';
    const actorId = '00000000-0000-4000-8000-000000000835';
    const operationId = '00000000-0000-4000-8000-000000000836';
    const movementId = '00000000-0000-4000-8000-000000000837';
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    let client = new pg.Client({ connectionString: databaseUrl.toString() });
    try {
      await client.connect();
      for (const migrationName of ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql']) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'BE-IMP-05-ORPHAN', 'BE IMP 05 orphan']);
      await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','orphan-subject','orphan@example.test','Orphan')`, [actorId, organizationId]);
      await client.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,'ORPHAN-PRODUCT','Orphan product','PCS','ACTIVE','{}'::jsonb)`, [randomUUID(), organizationId]);
      const productId = (await client.query<{ id: string }>(`SELECT id FROM catalog.product WHERE organization_id=$1 AND product_code='ORPHAN-PRODUCT'`, [organizationId])).rows[0]!.id;
      await client.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,standardization_mode) VALUES ($1,$2,$3,'ORPHAN-SKU','Orphan SKU','PCS','PCS','NONE',0,1,'ACTIVE','{}'::jsonb,'STRICT')`, [randomUUID(), organizationId, productId]);
      const skuId = (await client.query<{ id: string }>(`SELECT id FROM catalog.sku WHERE organization_id=$1 AND sku_code='ORPHAN-SKU'`, [organizationId])).rows[0]!.id;
      const locationId = randomUUID();
      await client.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'ORPHAN','Orphan location')`, [locationId, organizationId]);
      await client.query(`INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,'RECEIPT',$3)`, [operationId, organizationId, actorId]);
      await client.query('BEGIN');
      await client.query(`ALTER TABLE inventory.movement ADD COLUMN reservation_line_id uuid`);
      await client.query(`INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,movement_type,quantity,unit,reservation_line_id) VALUES ($1,$2,$3,$4,$5,'RECEIPT',1.000000,'PCS',$6)`, [movementId, organizationId, skuId, locationId, operationId, randomUUID()]);
      await client.query('COMMIT');
      // Run the migration on a fresh connection.  The durable orphan fixture
      // must be committed independently of the migration's own transaction;
      // otherwise an aborted simple-query transaction can obscure whether
      // the preflight failure preserved the input data.
      await client.end();
      client = new pg.Client({ connectionString: databaseUrl.toString() });
      await client.connect();
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/009_inventory_receivables_hardening.sql', import.meta.url), 'utf8'))).rejects.toThrow(/orphan reservation_line_id/i);
      // The migration owns one transaction.  Clear the aborted transaction
      // before inspecting the durable preflight fixture and its rollback
      // boundary.
      await client.query('ROLLBACK');
      const schema = await client.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='movement' AND column_name IN ('on_hand_delta','reserved_delta')`);
      const index = await client.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname='inventory' AND indexname='inventory_movement_reservation_line_idx'`);
      const durable = await client.query<{ reservation_line_id: string | null }>('SELECT reservation_line_id::text FROM inventory.movement WHERE id=$1', [movementId]);
      expect(schema.rows).toEqual([]);
      expect(index.rows).toEqual([]);
      expect(durable.rows).toEqual([{ reservation_line_id: expect.any(String) }]);
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('rolls back successor 012 when its audit trigger lock cannot be acquired', async () => {
    const baseUrl = process.env.DATABASE_URL;
    if (baseUrl === undefined) return;
    const parsed = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)) throw new Error('Successor migration timeout test requires a local PostgreSQL host.');
    const databaseName = `be_imp_05_actor_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const adminUrl = new URL(baseUrl); adminUrl.pathname = '/postgres';
    const databaseUrl = new URL(baseUrl); databaseUrl.pathname = `/${databaseName}`;
    const quoteIdentifier = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const organizationId = '00000000-0000-4000-8000-000000000941';
    const auditId = '00000000-0000-4000-8000-000000000942';
    const requestId = '00000000-0000-4000-8000-000000000943';
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrl.toString() });
    const blocker = new pg.Client({ connectionString: databaseUrl.toString() });
    try {
      await client.connect();
      for (const migrationName of ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql', '010_inventory_receivables_facts.sql', '011_inventory_service_principal_actor.sql']) await client.query(await readFile(new URL(`../../packages/database/migrations/${migrationName}`, import.meta.url), 'utf8'));
      await client.query('INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3)', [organizationId, 'BE-IMP-05-ACTOR-LOCK', 'Actor lock']);
      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE audit.audit_event IN ACCESS EXCLUSIVE MODE');
      const started = Date.now();
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/012_inventory_service_principal_actor_hardening.sql', import.meta.url), 'utf8'))).rejects.toMatchObject({ code: '55P03' });
      expect(Date.now() - started).toBeLessThan(5000);
      await client.query('ROLLBACK');
      await blocker.query('ROLLBACK');
      const triggerState = await client.query<{ trigger_name: string }>(`SELECT trigger_name FROM information_schema.triggers WHERE event_object_schema='audit' AND event_object_table='audit_event' AND trigger_name='audit_event_require_attributed_actor'`);
      const functionState = await client.query<{ count: string }>(`SELECT count(*)::text AS count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='audit' AND p.proname='reject_new_unattributed_actor'`);
      expect(triggerState.rows).toEqual([]);
      expect(functionState.rows).toEqual([{ count: '0' }]);
      await expect(client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,action,resource_type,resource_id,outcome,request_id) VALUES ($1,$2,\'LEGACY_UNATTRIBUTED\',\'rollback.legacy\',\'INVENTORY\',$1,\'FAILED\',$3)', [auditId, organizationId, requestId])).resolves.toBeDefined();
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });
});
