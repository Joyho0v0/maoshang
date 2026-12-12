import { readFile, writeFile } from 'node:fs/promises';

const [candidatePath, stagingPath, leaseExitText, evidencePath] = process.argv.slice(2);
if (!candidatePath || !stagingPath || !leaseExitText || !evidencePath) {
  throw new Error('Usage: assemble-evidence.mjs candidates.json staging-dir lease-exit evidence.json');
}
const readJson = async (name, optional = false) => {
  try {
    return JSON.parse(await readFile(`${stagingPath}/${name}`, 'utf8'));
  } catch (error) {
    if (optional && error?.code === 'ENOENT') return null;
    throw error;
  }
};
const cleanReceipt = {};
for (const line of (await readFile(`${stagingPath}/cleanup-receipt.txt`, 'utf8')).split(/\r?\n/u).filter(Boolean)) {
  const split = line.indexOf('=');
  if (split < 1) continue;
  const key = line.slice(0, split);
  const value = line.slice(split + 1);
  cleanReceipt[key] = value === 'true' ? true : value === 'false' ? false : /^\d+$/u.test(value) ? Number(value) : value;
}
const lease = await readJson('lease.json', true);
const candidates = JSON.parse(await readFile(candidatePath, 'utf8'));
const beExport = await readJson('be-export.json', true);
const feExport = await readJson('fe-export.json', true);
const bePreflight = await readJson('be-preflight.json', true);
const fePreflight = await readJson('fe-preflight.json', true);
const nodeBuild = await readJson('node-build.json', true);
const migrations = await readJson('migrations.json', true);
const fixture = await readJson('fixture-counts.json', true);
const persisted = await readJson('task-counts.json', true);
const smoke = await readJson('smoke.json', true);
const startupFailure = await readJson('startup-failure.json', true);
const imageId = await readFile(`${stagingPath}/postgres-image-id.txt`, 'utf8').then((value) => value.trim()).catch(() => null);
const taskOverlaySha256 = await readFile(`${stagingPath}/task-overlay-sha256.txt`, 'utf8').then((value) => value.trim().split(/\r?\n/u)).catch(() => []);
const leaseExit = Number(leaseExitText);
const allMigrationsSucceeded = migrations?.count === 18
  && migrations.entries?.every((entry) => entry.exit === 0);
const cleanupSucceeded = [
  cleanReceipt.postgres_data_removed,
  cleanReceipt.database_roles_and_database_removed,
  cleanReceipt.listeners_after_stop_empty,
  cleanReceipt.systemd_main_pid === 0,
  cleanReceipt.systemd_cgroup_removed,
  cleanReceipt.container_carrier_removed,
  cleanReceipt.exact_exports_cleaned,
  cleanReceipt.private_root_removed,
].every((value) => value === true);
const passed = leaseExit === 0
  && bePreflight?.ready === true
  && fePreflight?.ready === true
  && nodeBuild?.apiWiring === 'Nest init/close exit=0'
  && allMigrationsSucceeded
  && smoke?.smoke?.processExit === 0
  && persisted?.tasks === 3
  && persisted?.activities >= 1
  && cleanupSucceeded
  && lease?.lock_held === false;

const evidence = {
  schemaVersion: 1,
  result: passed ? 'PASS' : 'INCOMPLETE',
  generatedAt: new Date().toISOString(),
  candidate: {
    frontend: { commit: candidates.frontend.commit, tree: candidates.frontend.tree, mode: candidates.frontend.mode },
    backend: { commit: candidates.backend.commit, tree: candidates.backend.tree, bundleSha256: candidates.backend.bundleSha256 },
    migrationManifestSha256: candidates.migrations.manifestSha256,
    node: candidates.dependencies.node,
    npm: candidates.dependencies.npm,
    rootLockSha256: candidates.dependencies.rootLockSha256,
    webLockSha256: candidates.dependencies.webLockSha256,
    exports: {
      frontend: feExport ? { base_commit: feExport.base_commit, base_tree: feExport.base_tree, composite_tree: feExport.composite_tree } : null,
      backend: beExport ? { base_commit: beExport.base_commit, base_tree: beExport.base_tree, composite_tree: beExport.composite_tree } : null,
    },
    taskOverlaySha256,
  },
  runtime: {
    postgres: { version: candidates.runtime.postgresMajorMinor, imageId, database: 'joyho150_tasks', applicationRole: 'task_runtime (NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOBYPASSRLS)' },
    listeners: { origin: candidates.runtime.origin, apiPort: candidates.runtime.apiPort, webPort: candidates.runtime.webPort, postgresPort: candidates.runtime.postgresPort },
    fixture,
    persisted,
    migrations,
  },
  dependencyPreflight: {
    backend: bePreflight ? { ready: bePreflight.ready, node: bePreflight.node, npm: bePreflight.npm, tools: Object.keys(bePreflight.tools ?? {}) } : null,
    frontend: fePreflight ? { ready: fePreflight.ready, node: fePreflight.node, npm: fePreflight.npm, tools: Object.keys(fePreflight.tools ?? {}) } : null,
  },
  backendBuild: nodeBuild,
  smoke: smoke?.smoke ?? null,
  failure: startupFailure,
  syntheticAccess: smoke?.fixture?.expectedAccess ?? {
    admin: 'org 1701 ALL_ORG with task.read/task.create',
    scoped: 'org 1701 GROUP_SET {group 1703} with task.read',
    'empty-group-set': 'org 1701 GROUP_SET {} with task.read',
    'no-task-read': 'org 1701 ALL_ORG without task.read',
    'other-organization': 'org 1702 ALL_ORG with task.read/task.create',
  },
  cleanup: { ...cleanReceipt, lease: lease ? { generation: lease.generation, lock_held: lease.lock_held, scope: lease.scope } : null, leaseExit, receiptStagingRemoved: false },
};
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
process.stdout.write(`runtime_evidence=${evidence.result}\n`);
