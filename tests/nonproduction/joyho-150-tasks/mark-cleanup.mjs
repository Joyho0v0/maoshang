import { readFile, writeFile } from 'node:fs/promises';

const [path, rootPath, stagingPath] = process.argv.slice(2);
if (!path || !rootPath || !stagingPath) throw new Error('Usage: mark-cleanup.mjs evidence.json private-root receipt-stage');
const evidence = JSON.parse(await readFile(path, 'utf8'));
evidence.cleanup.privateRootRemoved = !(await import('node:fs')).existsSync(rootPath);
evidence.cleanup.receiptStagingRemoved = !(await import('node:fs')).existsSync(stagingPath);
const cleanupKeys = [
  'postgres_data_removed', 'database_roles_and_database_removed', 'listeners_after_stop_empty',
  'systemd_cgroup_removed', 'container_carrier_removed', 'exact_exports_cleaned',
  'private_root_removed', 'privateRootRemoved', 'receiptStagingRemoved',
];
const cleanupComplete = cleanupKeys.every((key) => evidence.cleanup[key] === true)
  && evidence.cleanup.systemd_main_pid === 0
  && evidence.cleanup.lease?.lock_held === false;
if (!cleanupComplete) evidence.result = 'INCOMPLETE';
await writeFile(path, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
process.stdout.write(`cleanup_verified=${cleanupComplete}\n`);
