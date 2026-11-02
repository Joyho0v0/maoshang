import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = [
  '001_foundation.sql',
  '002_identity_authorization.sql',
  '003_files.sql',
  '004_crm_catalog_orders.sql',
  '005_catalog_orders_v2_expand.sql',
  '006_catalog_orders_v2_dual_version.sql',
  '007_inventory_receivables.sql',
  '008_inventory_receivables_integrity.sql',
  '009_inventory_receivables_hardening.sql',
  '010_inventory_receivables_facts.sql',
  '011_inventory_service_principal_actor.sql',
  '012_inventory_service_principal_actor_hardening.sql',
  '013_inventory_lifecycle_observability.sql',
  '014_inventory_lifecycle_observability_hardening.sql',
  '015_inventory_lifecycle_observability_delivery_fencing.sql',
  '016_inventory_lifecycle_observability_delivery_attempts.sql',
] as const;

const databaseUrl = process.env.DATABASE_URL;

function adminUrlFor(url: string): string {
  const parsed = new URL(url);
  parsed.pathname = '/postgres';
  return parsed.toString();
}

function databaseUrlFor(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

async function applyMigrations(client: pg.Client, names: readonly string[] = MIGRATIONS): Promise<void> {
  for (const name of names) {
    await client.query(await readFile(new URL(`../../packages/database/migrations/${name}`, import.meta.url), 'utf8'));
  }
}

describe('013 inventory lifecycle observability migration', () => {
  it.skipIf(databaseUrl === undefined)('creates durable lifecycle facts, constraints, indexes, and is idempotent', async () => {
    if (databaseUrl === undefined) return;
    const databaseName = `be_imp_05_obs_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const admin = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const client = new pg.Client({ connectionString: databaseUrlFor(databaseUrl, databaseName) });
    const organizationId = '00000000-0000-4000-8000-000000000d01';
    const userId = '00000000-0000-4000-8000-000000000d02';
    const runId = '00000000-0000-4000-8000-000000000d03';
    const reconciliationRunId = '00000000-0000-4000-8000-000000000d13';
    const runRequestId = '00000000-0000-4000-8000-000000000d04';
    const workerRunId = '00000000-0000-4000-8000-000000000d05';
    const batchId = '00000000-0000-4000-8000-000000000d06';
    const balanceId = '00000000-0000-4000-8000-000000000d07';
    const skuId = '00000000-0000-4000-8000-000000000d08';
    const locationId = '00000000-0000-4000-8000-000000000d09';
    const incidentId = '00000000-0000-4000-8000-000000000d0a';
    const alertEventId = '00000000-0000-4000-8000-000000000d0b';
    const outboxId = '00000000-0000-4000-8000-000000000d0c';
    const secondOrganizationId = '00000000-0000-4000-8000-000000000d14';
    try {
      await client.connect();
      await applyMigrations(client);
      await client.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'OBS-ORG','Observability')`, [organizationId]);
      await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','obs-subject','obs@example.test','Observer')`, [userId, organizationId]);
      const principal = (await client.query<{ id: string }>('SELECT id FROM iam.service_principal WHERE organization_id=$1 AND service_code=$2', [organizationId, 'INVENTORY_LIFECYCLE_WORKER'])).rows[0]!;
      await client.query(`INSERT INTO catalog.product (id,organization_id,product_code,name,unit,status,metadata) VALUES ($1,$2,'OBS-PRODUCT','Observation product','PCS','ACTIVE','{}'::jsonb)`, [randomUUID(), organizationId]);
      const productId = (await client.query<{ id: string }>(`SELECT id FROM catalog.product WHERE organization_id=$1 AND product_code='OBS-PRODUCT'`, [organizationId])).rows[0]!.id;
      await client.query(`INSERT INTO catalog.sku (id,organization_id,product_id,sku_code,name,unit,base_unit,tracking_mode,low_stock_threshold,price,status,metadata,standardization_mode) VALUES ($1,$2,$3,'OBS-SKU','Observation SKU','PCS','PCS','NONE',0,1,'ACTIVE','{}'::jsonb,'STRICT')`, [skuId, organizationId, productId]);
      await client.query(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'OBS','Observation location')`, [locationId, organizationId]);
      await client.query(`INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,unit) VALUES ($1,$2,$3,$4,'PCS')`, [balanceId, organizationId, skuId, locationId]);
      await client.query(`INSERT INTO inventory.lifecycle_run_state (organization_id,run_kind) VALUES ($1,'EXPIRY')`, [organizationId]);
      await client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,started_at,completed_at) VALUES ($1,$2,'EXPIRY',$3,$4,$5,'SUCCEEDED',clock_timestamp(),clock_timestamp())`, [runId, organizationId, workerRunId, runRequestId, principal.id]);
      await client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,started_at,completed_at) VALUES ($1,$2,'RECONCILIATION',$3,$4,$5,'SUCCEEDED',clock_timestamp(),clock_timestamp())`, [reconciliationRunId, organizationId, randomUUID(), randomUUID(), principal.id]);
      await client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,examined,released,skipped) VALUES ($1,$2,$3,'EXPIRY',1,'SUCCEEDED',2,1,1)`, [batchId, organizationId, runId]);
      await client.query(`INSERT INTO inventory.lifecycle_reconciliation_mismatch (organization_id,run_id,balance_id,sku_id,location_id,actual_on_hand,expected_on_hand,actual_reserved,movement_reserved,active_reserved) VALUES ($1,$2,$3,$4,$5,2,1,1,0,1)`, [organizationId, reconciliationRunId, balanceId, skuId, locationId]);
      await client.query(`INSERT INTO inventory.lifecycle_alert_incident (id,organization_id,alert_type,subject_key,status,severity,episode,occurrence_count,first_seen_at,last_seen_at,next_notification_at) VALUES ($1,$2,'RECONCILIATION_MISMATCH','org:obs','OPEN','ERROR',1,1,clock_timestamp(),clock_timestamp(),clock_timestamp())`, [incidentId, organizationId]);
      await client.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,'INVENTORY_LIFECYCLE',$3,'inventory.lifecycle.alert.opened','{}'::jsonb)`, [outboxId, organizationId, incidentId]);
      await client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,run_id,run_kind,outbox_event_id,sequence,transition,payload,next_attempt_at) VALUES ($1,$2,$3,$4,'EXPIRY',$5,1,'OPENED','{}'::jsonb,clock_timestamp())`, [alertEventId, organizationId, incidentId, runId, outboxId]);
      const tables = await client.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema='inventory' AND table_name = ANY($1::text[]) ORDER BY table_name`, [['lifecycle_alert_event', 'lifecycle_alert_incident', 'lifecycle_reconciliation_mismatch', 'lifecycle_run', 'lifecycle_run_batch', 'lifecycle_run_state']]);
      expect(tables.rows.map((row) => row.table_name)).toEqual(['lifecycle_alert_event', 'lifecycle_alert_incident', 'lifecycle_reconciliation_mismatch', 'lifecycle_run', 'lifecycle_run_batch', 'lifecycle_run_state']);
      const indexes = await client.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname='inventory' AND indexname = ANY($1::text[]) ORDER BY indexname`, [['inventory_lifecycle_run_keyset_idx', 'inventory_lifecycle_run_state_claim_idx', 'inventory_lifecycle_mismatch_balance_idx', 'inventory_lifecycle_alert_open_idx', 'inventory_lifecycle_alert_event_idx', 'inventory_lifecycle_run_service_principal_idx', 'inventory_lifecycle_mismatch_run_keyset_idx', 'inventory_lifecycle_alert_event_outbox_idx']]);
      expect(indexes.rows.map((row) => row.indexname)).toEqual(['inventory_lifecycle_alert_event_idx', 'inventory_lifecycle_alert_event_outbox_idx', 'inventory_lifecycle_alert_open_idx', 'inventory_lifecycle_mismatch_balance_idx', 'inventory_lifecycle_mismatch_run_keyset_idx', 'inventory_lifecycle_run_keyset_idx', 'inventory_lifecycle_run_service_principal_idx', 'inventory_lifecycle_run_state_claim_idx']);
      const childIndex = await client.query<{ indexname: string; predicate: string | null }>(`SELECT c.relname AS indexname, pg_get_expr(i.indpred, i.indrelid) AS predicate FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid WHERE c.relname = ANY($1::text[]) ORDER BY c.relname`, [['inventory_lifecycle_alert_event_incident_idx', 'inventory_lifecycle_alert_event_outbox_idx', 'inventory_lifecycle_alert_event_run_idx', 'inventory_lifecycle_mismatch_location_idx', 'inventory_lifecycle_mismatch_sku_idx', 'inventory_lifecycle_run_service_principal_idx', 'inventory_lifecycle_run_state_active_idx']]);
      expect(childIndex.rows).toHaveLength(7);
      expect(childIndex.rows.every((row) => row.predicate === null)).toBe(true);
      await expect(client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,status,started_at) VALUES ($1,$2,'EXPIRY',$3,$4,'RUNNING',clock_timestamp())`, [randomUUID(), organizationId, randomUUID(), randomUUID()])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,started_at) VALUES ($1,$2,'EXPIRY',$3,$4,$5,'RUNNING',clock_timestamp())`, [randomUUID(), organizationId, randomUUID(), randomUUID(), randomUUID()])).rejects.toMatchObject({ code: '23503' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,failure_code,started_at,completed_at) VALUES ($1,$2,'EXPIRY',$3,$4,$5,'SUCCEEDED','EXPIRY_EXECUTION_FAILED',clock_timestamp(),clock_timestamp())`, [randomUUID(), organizationId, randomUUID(), randomUUID(), principal.id])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,started_at,completed_at) VALUES ($1,$2,'EXPIRY',$3,$4,$5,'FAILED',clock_timestamp(),clock_timestamp())`, [randomUUID(), organizationId, randomUUID(), randomUUID(), principal.id])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_run (id,organization_id,run_kind,worker_run_id,request_id,actor_service_principal_id,status,failure_code,started_at,completed_at) VALUES ($1,$2,'EXPIRY',$3,$4,$5,'FAILED','RECONCILIATION_MISMATCH',clock_timestamp(),clock_timestamp())`, [randomUUID(), organizationId, randomUUID(), randomUUID(), principal.id])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`UPDATE inventory.lifecycle_run_state SET active_run_id=$3,claim_owner_token=$4,claim_expires_at=clock_timestamp()+interval '1 minute' WHERE organization_id=$1 AND run_kind=$2`, [organizationId, 'EXPIRY', randomUUID(), Buffer.alloc(32, 1)])).rejects.toMatchObject({ code: '23503' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_run_batch (id,organization_id,run_id,run_kind,sequence,status,examined,released,skipped) VALUES ($1,$2,$3,'EXPIRY',9,'SUCCEEDED',0,0,0)`, [randomUUID(), organizationId, reconciliationRunId])).rejects.toMatchObject({ code: '23503' });
      await client.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'OBS-ORG-2','Observability 2')`, [secondOrganizationId]);
      const secondIncidentId = randomUUID();
      await client.query(`INSERT INTO inventory.lifecycle_alert_incident (id,organization_id,alert_type,subject_key,status,severity) VALUES ($1,$2,'STALE_LEASE','org:obs-2','OPEN','WARNING')`, [secondIncidentId, secondOrganizationId]);
      await expect(client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,run_id,run_kind,outbox_event_id,sequence,transition,payload,next_attempt_at) VALUES ($1,$2,$3,$4,'EXPIRY',$5,1,'OPENED','{}'::jsonb,clock_timestamp())`, [randomUUID(), organizationId, secondIncidentId, runId, outboxId])).rejects.toMatchObject({ code: '23503' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,sequence,transition,payload,delivery_status,next_attempt_at) VALUES ($1,$2,$3,90,'OPENED','{}'::jsonb,'BOGUS',clock_timestamp())`, [randomUUID(), organizationId, incidentId])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,sequence,transition,payload,delivery_status,last_delivery_error,next_attempt_at) VALUES ($1,$2,$3,91,'OPENED','{}'::jsonb,'PUBLISHED','unexpected error',clock_timestamp())`, [randomUUID(), organizationId, incidentId])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,sequence,transition,payload,delivery_status,published_at) VALUES ($1,$2,$3,92,'OPENED','{}'::jsonb,'FAILED',clock_timestamp())`, [randomUUID(), organizationId, incidentId])).rejects.toMatchObject({ code: '23514' });
      await expect(client.query(`INSERT INTO inventory.lifecycle_alert_event (id,organization_id,incident_id,sequence,transition,payload,delivery_status,delivery_attempts,last_delivery_error,delivery_claimed_at,delivery_claim_owner_token,delivery_claim_expires_at) VALUES ($1,$2,$3,93,'OPENED','{}'::jsonb,'CLAIMED',0,'stale error',clock_timestamp(),$4,clock_timestamp()+interval '1 minute')`, [randomUUID(), organizationId, incidentId, Buffer.alloc(32, 7)])).rejects.toMatchObject({ code: '23514' });
      await client.query(await readFile(new URL('../../packages/database/migrations/013_inventory_lifecycle_observability.sql', import.meta.url), 'utf8'));
      await client.query(await readFile(new URL('../../packages/database/migrations/014_inventory_lifecycle_observability_hardening.sql', import.meta.url), 'utf8'));
      await client.query(await readFile(new URL('../../packages/database/migrations/015_inventory_lifecycle_observability_delivery_fencing.sql', import.meta.url), 'utf8'));
      await client.query(await readFile(new URL('../../packages/database/migrations/016_inventory_lifecycle_observability_delivery_attempts.sql', import.meta.url), 'utf8'));
      const afterUpUp = await client.query<{ count: string }>(`SELECT count(*)::text AS count FROM pg_tables WHERE schemaname='inventory' AND tablename='lifecycle_run'`);
      expect(afterUpUp.rows).toEqual([{ count: '1' }]);
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('rolls back the whole migration when its preflight lock times out', async () => {
    if (databaseUrl === undefined) return;
    const databaseName = `be_imp_05_obs_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const admin = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const database = databaseUrlFor(databaseUrl, databaseName);
    const client = new pg.Client({ connectionString: database });
    const blocker = new pg.Client({ connectionString: database });
    try {
      await client.connect();
      await applyMigrations(client, MIGRATIONS.slice(0, -4));
      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE org.organization IN ACCESS EXCLUSIVE MODE');
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/013_inventory_lifecycle_observability.sql', import.meta.url), 'utf8'))).rejects.toMatchObject({ code: '55P03' });
      await client.query('ROLLBACK');
      const tables = await client.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema='inventory' AND table_name LIKE 'lifecycle_%'`);
      expect(tables.rows).toEqual([]);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('rolls back successor 014 entirely when its lock preflight times out', async () => {
    if (databaseUrl === undefined) return;
    const databaseName = `be_imp_05_obs_014_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const admin = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const database = databaseUrlFor(databaseUrl, databaseName);
    const client = new pg.Client({ connectionString: database });
    const blocker = new pg.Client({ connectionString: database });
    try {
      await client.connect();
      await applyMigrations(client, MIGRATIONS.slice(0, -3));
      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE org.organization IN ACCESS EXCLUSIVE MODE');
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/014_inventory_lifecycle_observability_hardening.sql', import.meta.url), 'utf8'))).rejects.toMatchObject({ code: '55P03' });
      await client.query('ROLLBACK');
      const columns = await client.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='lifecycle_run_batch' AND column_name='full_mismatch_count'`);
      expect(columns.rows).toEqual([]);
      const constraints = await client.query<{ constraint_name: string }>(`SELECT constraint_name FROM information_schema.table_constraints WHERE table_schema='inventory' AND constraint_name='lifecycle_run_terminal_shape_check'`);
      expect(constraints.rows).toEqual([]);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('rolls back successor 015 entirely when its delivery lock preflight times out', async () => {
    if (databaseUrl === undefined) return;
    const databaseName = `be_imp_05_obs_015_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const admin = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const database = databaseUrlFor(databaseUrl, databaseName);
    const client = new pg.Client({ connectionString: database });
    const blocker = new pg.Client({ connectionString: database });
    try {
      await client.connect();
      await applyMigrations(client, MIGRATIONS.slice(0, -2));
      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE inventory.lifecycle_alert_event IN ACCESS EXCLUSIVE MODE');
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/015_inventory_lifecycle_observability_delivery_fencing.sql', import.meta.url), 'utf8'))).rejects.toMatchObject({ code: '55P03' });
      await client.query('ROLLBACK');
      const constraints = await client.query<{ constraint_name: string }>(`SELECT constraint_name FROM information_schema.table_constraints WHERE table_schema='inventory' AND table_name='lifecycle_alert_event' AND constraint_name IN ('lifecycle_alert_event_delivery_status_check','lifecycle_alert_event_delivery_shape_check') ORDER BY constraint_name`);
      expect(constraints.rows.map((row) => row.constraint_name)).toEqual(['lifecycle_alert_event_delivery_shape_check']);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('rolls back successor 016 entirely when its delivery lock preflight times out', async () => {
    if (databaseUrl === undefined) return;
    const databaseName = `be_imp_05_obs_016_lock_${process.pid}_${randomUUID().slice(0, 8)}`.slice(0, 63);
    const admin = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    await admin.end();
    const database = databaseUrlFor(databaseUrl, databaseName);
    const client = new pg.Client({ connectionString: database });
    const blocker = new pg.Client({ connectionString: database });
    try {
      await client.connect();
      await applyMigrations(client, MIGRATIONS.slice(0, -1));
      await blocker.connect();
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE inventory.lifecycle_alert_event IN ACCESS EXCLUSIVE MODE');
      await expect(client.query(await readFile(new URL('../../packages/database/migrations/016_inventory_lifecycle_observability_delivery_attempts.sql', import.meta.url), 'utf8'))).rejects.toMatchObject({ code: '55P03' });
      await client.query('ROLLBACK');
      const constraints = await client.query<{ constraint_name: string }>(`SELECT constraint_name FROM information_schema.table_constraints WHERE table_schema='inventory' AND table_name='lifecycle_alert_event' AND constraint_name='lifecycle_alert_event_delivery_shape_check'`);
      expect(constraints.rows).toHaveLength(1);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      await blocker.end().catch(() => undefined);
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrlFor(databaseUrl) });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });
});
