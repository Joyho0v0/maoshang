import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';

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
    const migrationNames = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql', '009_inventory_receivables_hardening.sql'];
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
});
