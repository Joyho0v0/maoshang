import { readFile, writeFile } from 'node:fs/promises';

const root = '/task';
const rows = (await readFile(`${root}/state/migrations-applied.tsv`, 'utf8'))
  .trim().split('\n').filter(Boolean).map((line) => {
    const [name, sha256, exit] = line.split('\t');
    return { name, sha256, exit: Number(exit) };
  });
if (rows.length !== 18 || rows.some((row, index) => row.exit !== 0 || row.name !== `${String(index + 1).padStart(3, '0')}_${[
  'foundation', 'identity_authorization', 'files', 'crm_catalog_orders',
  'catalog_orders_v2_expand', 'catalog_orders_v2_dual_version',
  'inventory_receivables', 'inventory_receivables_integrity', 'inventory_receivables_hardening',
  'inventory_receivables_facts', 'inventory_service_principal_actor',
  'inventory_service_principal_actor_hardening', 'inventory_lifecycle_observability',
  'inventory_lifecycle_observability_hardening',
  'inventory_lifecycle_observability_delivery_fencing',
  'inventory_lifecycle_observability_delivery_attempts',
  'documents_operations_expand', 'documents_operations_integrity',
][index]}.sql`)) {
  throw new Error(`Expected successful ordered 001-018 application, observed ${rows.length} entries.`);
}
await writeFile(`${root}/evidence/migrations.json`, `${JSON.stringify({ count: rows.length, first: rows[0].name, last: rows.at(-1).name, entries: rows }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
process.stdout.write(`migration_evidence_verified=${rows.length}\n`);
