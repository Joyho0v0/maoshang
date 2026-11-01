import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

describe('Inventory / Receivables integrity migration', () => {
  it('appends the reservation reference constraints after migration 007 without rewriting prior migrations', async () => {
    const sql = await readFile(new URL('../../packages/database/migrations/008_inventory_receivables_integrity.sql', import.meta.url), 'utf8');
    expect(sql).toMatch(/inventory_reservation_organization_order_fk/i);
    expect(sql).toMatch(/FOREIGN KEY \(organization_id, order_id\)\s+REFERENCES orders\.order_header \(organization_id, id\)/i);
    expect(sql).toMatch(/inventory_reservation_organization_payment_fk/i);
    expect(sql).toMatch(/FOREIGN KEY \(organization_id, payment_id\)\s+REFERENCES receivables\.payment \(organization_id, id\)/i);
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
    const migrationNames = ['001_foundation.sql', '002_identity_authorization.sql', '003_files.sql', '004_crm_catalog_orders.sql', '005_catalog_orders_v2_expand.sql', '006_catalog_orders_v2_dual_version.sql', '007_inventory_receivables.sql', '008_inventory_receivables_integrity.sql'];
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
    } finally {
      await client.end().catch(() => undefined);
      const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
      await cleanup.end();
    }
  });
});
