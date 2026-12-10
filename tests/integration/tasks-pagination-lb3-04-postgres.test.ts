import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg, { type Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';
import type { TaskReferencePolicy, TaskTimePolicy } from '../../apps/api/src/modules/operations/tasks/application/tasks.ports.js';
import { PostgresTasksStore } from '../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';

const PROFILE = 'joyho40-lb3-04-rd-v1';
function selectRDPgProfile(profile: string | undefined): boolean {
  if (profile === undefined) return false;
  if (profile !== PROFILE) throw new Error(`TASKS_RD_PG_PROFILE must equal ${PROFILE} when set.`);
  return true;
}

const PROFILE_SELECTED = selectRDPgProfile(process.env.TASKS_RD_PG_PROFILE);
const DATABASE_URL = process.env.DATABASE_URL;
const RUNNER_DATABASE = process.env.INTEGRATION_ISOLATED_DATABASE;
// run-isolated.ts truncates this file’s normalized name to an 18-character slug.
const RUNNER_FILE_SLUG = 'tasks_pagination_l';
const RUNNER_DATABASE_PATTERN = new RegExp(`^be_imp_04_i\\d+_p\\d+_[0-9a-f]{8}_${RUNNER_FILE_SLUG}$`);
const VALID_RUNNER_DATABASE = `be_imp_04_i7_p12345_0123abcd_${RUNNER_FILE_SLUG}`;
const MIGRATION_MANIFEST_SHA256 = 'a9d1c0fa594bfc61bc1d672495b96bde97f06c7c31558fd894321279e868dc45';

const MIGRATIONS = [
  ['packages/database/migrations/001_foundation.sql', '9aefbca087e8c962f9add0255baa36881b587b6a7f846669e4d56aead94a9deb'],
  ['packages/database/migrations/002_identity_authorization.sql', 'e3c17ba0469f95e75c7abd12d0e3a3f5b00d20f0554e181b646318f32501a9d7'],
  ['packages/database/migrations/003_files.sql', '9ce934a1b5db30bb03f6dc99725ebbbfaaf0ada49ff1436877bd7fd7663b8a99'],
  ['packages/database/migrations/004_crm_catalog_orders.sql', 'e6f99fd3aab7742d075b11a0c0c2c3876db3d69509895698193265d23d461796'],
  ['packages/database/migrations/005_catalog_orders_v2_expand.sql', 'fa805f56c71eae54d6378ed980ad08f6f869986c153c551f7476ea91261bdb55'],
  ['packages/database/migrations/006_catalog_orders_v2_dual_version.sql', '4aa1783345da78bf6fea08c3ce48ce20f09bb5a3dfa7422dc197f90eb87b2000'],
  ['packages/database/migrations/007_inventory_receivables.sql', '103b1f682544e300aa2675eb0ab0ca3b2f9187bf0562c1441369702177d08afe'],
  ['packages/database/migrations/008_inventory_receivables_integrity.sql', '059cefe9eb386f878c3f8a3af75a7d02e9f2487dcb5d7a6e12fed7bc284a0356'],
  ['packages/database/migrations/009_inventory_receivables_hardening.sql', '227d9a6473a0205c60df9f88c4b8982f7ab51051c0e62a21f9a315de92bf7432'],
  ['packages/database/migrations/010_inventory_receivables_facts.sql', '5a963a7515c36338f919318b24a209b990de518fb496b277693b4a3554a49c7c'],
  ['packages/database/migrations/011_inventory_service_principal_actor.sql', '463c4bd7641f597f49b636b6b7489e2595469cb6010f25c5cd39d4b5ed8070f9'],
  ['packages/database/migrations/012_inventory_service_principal_actor_hardening.sql', 'ef68a8bd06a8742168e5204104a9b04a55af99259873695a851c0ef07906e61f'],
  ['packages/database/migrations/013_inventory_lifecycle_observability.sql', '06ab7d2f62c4f3b81f82c21b5e4954fe5c19b87be3ae214c28ec17df02cf173f'],
  ['packages/database/migrations/014_inventory_lifecycle_observability_hardening.sql', 'fb451fcea9f7af7c1e86ad48b3e08acbba45474753ce0dc6e4f75b0e0a27278b'],
  ['packages/database/migrations/015_inventory_lifecycle_observability_delivery_fencing.sql', 'd187be79fe2c3b6076e1768b45f472975b4e672ef06d8618a4e5fcb358e3ef72'],
  ['packages/database/migrations/016_inventory_lifecycle_observability_delivery_attempts.sql', '00cd687a4b1f3bc074ccbecfcd9e4c834ff57fa3e9a48322317158b9f286adc1'],
  ['packages/database/migrations/017_documents_operations_expand.sql', '5fbeacc5142ca335ba06f888c6507a5c66153d94ef58bd369aa9eb6db5f1f1ad'],
  ['packages/database/migrations/018_documents_operations_integrity.sql', '3e797a2b218f2478a47d3d3966d26ecfc8974dee227221c99f96a5b9aac0633d'],
] as const;

const ORGANIZATION_ID = '00000000-0000-4000-8000-000000001801';
const OTHER_ORGANIZATION_ID = '00000000-0000-4000-8000-000000001802';
const GROUP_ID = '00000000-0000-4000-8000-000000001803';
const OTHER_GROUP_ID = '00000000-0000-4000-8000-000000001804';
const ACTOR_ID = '00000000-0000-4000-8000-000000001805';
const OTHER_ACTOR_ID = '00000000-0000-4000-8000-000000001806';
const TASK_TYPE = 'LB304_RD_CURSOR';
const EMPTY_TASK_TYPE = 'LB304_RD_EMPTY';
const EMPTY_TASK_ID = '00000000-0000-4000-8000-000000001899';
const ACTIVITY_TASK_ID = '00000000-0000-4000-8000-000000001801';

interface TaskFixture {
  readonly id: string;
  readonly dueAt: string | null;
  readonly updatedAt: string;
}

const TASK_FIXTURES: readonly TaskFixture[] = [
  { id: '00000000-0000-4000-8000-000000001801', dueAt: '2026-11-23T00:00:00.123999Z', updatedAt: '2026-11-23T00:00:00.123001Z' },
  { id: '00000000-0000-4000-8000-000000001807', dueAt: '2026-11-23T00:00:00.123456Z', updatedAt: '2026-11-23T00:00:00.123456Z' },
  { id: '00000000-0000-4000-8000-000000001803', dueAt: '2026-11-23T00:00:00.123001Z', updatedAt: '2026-11-23T00:00:00.123456Z' },
  { id: '00000000-0000-4000-8000-000000001804', dueAt: '2026-11-23T00:00:00.124000Z', updatedAt: '2026-11-23T00:00:00.123999Z' },
  { id: '00000000-0000-4000-8000-000000001802', dueAt: '2026-11-23T00:00:00.123456Z', updatedAt: '2026-11-23T00:00:00.124000Z' },
  { id: '00000000-0000-4000-8000-000000001806', dueAt: '2026-11-23T00:00:01.000000Z', updatedAt: '2026-11-23T00:00:01.000000Z' },
  { id: '00000000-0000-4000-8000-000000001808', dueAt: null, updatedAt: '2026-11-23T00:00:00.125000Z' },
  { id: '00000000-0000-4000-8000-000000001805', dueAt: null, updatedAt: '2026-11-23T00:00:01.000001Z' },
];

const ACTIVITY_FIXTURES = [
  { id: '00000000-0000-4000-8000-000000001811', occurredAt: '2026-11-23T00:00:00.123456Z' },
  { id: '00000000-0000-4000-8000-000000001818', occurredAt: '2026-11-23T00:00:00.123001Z' },
  { id: '00000000-0000-4000-8000-000000001813', occurredAt: '2026-11-23T00:00:00.123456Z' },
  { id: '00000000-0000-4000-8000-000000001814', occurredAt: '2026-11-23T00:00:00.123999Z' },
  { id: '00000000-0000-4000-8000-000000001815', occurredAt: '2026-11-23T00:00:00.124000Z' },
  { id: '00000000-0000-4000-8000-000000001812', occurredAt: '2026-11-23T00:00:01.000000Z' },
  { id: '00000000-0000-4000-8000-000000001817', occurredAt: '2026-11-23T00:00:00.125000Z' },
  { id: '00000000-0000-4000-8000-000000001816', occurredAt: '2026-11-23T00:00:01.000001Z' },
] as const;

const TASK_ORACLE_ORDER: Readonly<Record<string, string>> = {
  'updatedAt,id': 't.updated_at ASC, t.id ASC',
  '-updatedAt,-id': 't.updated_at DESC, t.id DESC',
  'dueAt,id': 't.due_at ASC NULLS LAST, t.id ASC',
  '-dueAt,-id': 't.due_at DESC NULLS LAST, t.id DESC',
};

const ACTIVITY_ORACLE_ORDER: Readonly<Record<string, string>> = {
  'occurredAt,id': 'a.occurred_at ASC, a.id ASC',
  '-occurredAt,-id': 'a.occurred_at DESC, a.id DESC',
};

const TASK_SORTS = ['updatedAt,id', '-updatedAt,-id', 'dueAt,id', '-dueAt,-id'] as const;
const ACTIVITY_SORTS = ['occurredAt,id', '-occurredAt,-id'] as const;
const PAGE_SIZES = [1, 2] as const;

const principal: AuthorizationPrincipal = {
  userId: ACTOR_ID,
  organizationId: ORGANIZATION_ID,
  status: 'ACTIVE',
  permissions: new Set(['task.read', 'organization.tree.read']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 1,
  sessionEpoch: 1,
};

const timePolicy: TaskTimePolicy = {
  timeZoneForOrganization: async () => 'Asia/Shanghai',
  nowForOrganization: async () => '2026-11-23T00:00:00.000000Z',
};

const referencePolicy: TaskReferencePolicy = {
  canReadSource: async () => true,
  canReadUser: async () => true,
  canReadGroup: async () => true,
};

interface MigrationSource {
  readonly path: string;
  readonly source: string;
}

interface SqlCall {
  readonly sql: string;
  readonly values: readonly unknown[];
}

interface CursorEvidence {
  readonly id: string;
  readonly value: string | null;
}

interface PageEvidence {
  readonly ids: readonly string[];
  readonly input: CursorEvidence | null;
  readonly inputTimestampParameter: string | null;
  readonly inputIdParameter: string | null;
  readonly output: CursorEvidence | null;
  readonly hasNext: boolean;
}

interface SequenceEvidence {
  readonly sort: string;
  readonly size: number;
  readonly ids: readonly string[];
  readonly pages: readonly PageEvidence[];
}

interface MatrixEvidence {
  readonly tasks: readonly SequenceEvidence[];
  readonly activity: readonly SequenceEvidence[];
}

interface OracleRow extends QueryResultRow {
  readonly id: string;
  readonly raw_value: string | null;
}

interface CursorPayload {
  readonly id?: unknown;
  readonly value?: unknown;
}

function assertDatabaseTarget(databaseUrl: string | undefined, runnerDatabase: string | undefined): URL {
  if (databaseUrl === undefined || databaseUrl.length === 0) throw new Error('DATABASE_URL is required for the explicit R-D profile.');
  if (runnerDatabase === undefined || !/^[A-Za-z0-9_-]{1,63}$/.test(runnerDatabase)) throw new Error('INTEGRATION_ISOLATED_DATABASE is missing or is not a PostgreSQL identifier.');
  if (['postgres', 'template0', 'template1'].includes(runnerDatabase.toLowerCase())) throw new Error('The R-D test refuses a shared PostgreSQL database.');
  if (!RUNNER_DATABASE_PATTERN.test(runnerDatabase)) {
    throw new Error('INTEGRATION_ISOLATED_DATABASE was not generated for this integration file.');
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') throw new Error('DATABASE_URL must use the PostgreSQL protocol.');
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) throw new Error('R-D requires a loopback PostgreSQL host.');
  const targetOverrides = new Set(['host', 'hostaddr', 'port', 'dbname', 'database', 'service', 'servicefile']);
  if ([...url.searchParams.keys()].some((key) => targetOverrides.has(key.toLowerCase()))) throw new Error('DATABASE_URL query parameters may not override the isolated database target.');

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } catch {
    throw new Error('DATABASE_URL has an invalid database path.');
  }
  if (databaseName !== runnerDatabase) throw new Error('DATABASE_URL database does not match INTEGRATION_ISOLATED_DATABASE.');
  return url;
}

async function readMigrationSources(): Promise<readonly MigrationSource[]> {
  const manifestText = `${MIGRATIONS.map(([path, digest]) => `${digest}  ${path}`).join('\n')}\n`;
  expect(createHash('sha256').update(manifestText).digest('hex')).toBe(MIGRATION_MANIFEST_SHA256);
  const sources: MigrationSource[] = [];
  for (const [path, digest] of MIGRATIONS) {
    const source = await readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
    expect(createHash('sha256').update(source).digest('hex')).toBe(digest);
    sources.push({ path, source });
  }
  return sources;
}

function decodeCursor(token: string): CursorEvidence {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v2' || parts[1] === undefined) throw new Error('Store returned an invalid cursor envelope.');
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as CursorPayload;
  if (typeof payload.id !== 'string' || !(typeof payload.value === 'string' || payload.value === null)) throw new Error('Store returned a cursor without a typed keyset position.');
  return { id: payload.id, value: payload.value };
}

function createObservedPool(client: PoolClient, calls: SqlCall[]): Pool {
  const facade = {
    query<T extends QueryResultRow = QueryResultRow>(sql: string, values?: unknown[]): Promise<QueryResult<T>> {
      const copiedValues = [...(values ?? [])];
      calls.push({ sql, values: copiedValues });
      return client.query<T>(sql, copiedValues);
    },
  };
  return facade as unknown as Pool;
}

function createStore(client: PoolClient, calls: SqlCall[]): PostgresTasksStore {
  return new PostgresTasksStore(createObservedPool(client, calls), timePolicy, undefined, referencePolicy);
}

async function seedFixture(client: PoolClient): Promise<void> {
  await client.query(`INSERT INTO org.organization (id,code,name) VALUES
    ($1,'lb304-rd','LB304 R-D'), ($2,'lb304-rd-other','LB304 R-D other')`, [ORGANIZATION_ID, OTHER_ORGANIZATION_ID]);
  await client.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES
    ($1,$3,'lb304-rd','LB304 R-D'), ($2,$4,'lb304-rd-other','LB304 R-D other')`, [GROUP_ID, OTHER_GROUP_ID, ORGANIZATION_ID, OTHER_ORGANIZATION_ID]);
  await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES
    ($1,$3,'LOCAL_PASSWORD','lb304-rd-actor','lb304-rd-actor@example.test','LB304 R-D actor'),
    ($2,$4,'LOCAL_PASSWORD','lb304-rd-other','lb304-rd-other@example.test','LB304 R-D other')`, [ACTOR_ID, OTHER_ACTOR_ID, ORGANIZATION_ID, OTHER_ORGANIZATION_ID]);

  for (const task of TASK_FIXTURES) await insertTask(client, task, ORGANIZATION_ID, GROUP_ID, ACTOR_ID, TASK_TYPE);
  await insertTask(client, { id: EMPTY_TASK_ID, dueAt: null, updatedAt: '2026-11-23T00:00:02.000000Z' }, ORGANIZATION_ID, GROUP_ID, ACTOR_ID, EMPTY_TASK_TYPE);
  await insertTask(client, { id: '00000000-0000-4000-8000-000000001901', dueAt: '2026-11-23T00:00:00.123456Z', updatedAt: '2026-11-23T00:00:00.123456Z' }, OTHER_ORGANIZATION_ID, OTHER_GROUP_ID, OTHER_ACTOR_ID, TASK_TYPE);

  for (let index = 0; index < ACTIVITY_FIXTURES.length; index += 1) {
    const activity = ACTIVITY_FIXTURES[index];
    if (activity === undefined) throw new Error('R-D activity fixture index is out of range.');
    const requestId = `00000000-0000-4000-8000-${String(1821 + index).padStart(12, '0')}`;
    await client.query(`INSERT INTO operations.task_activity (id,organization_id,task_id,action,actor_user_id,request_id,occurred_at)
      VALUES ($1,$2,$3,'LB304_RD_SEED',$4,$5,$6)`, [activity.id, ORGANIZATION_ID, ACTIVITY_TASK_ID, ACTOR_ID, requestId, activity.occurredAt]);
  }
}

async function insertTask(client: PoolClient, task: TaskFixture, organizationId: string, groupId: string, actorId: string, taskType: string): Promise<void> {
  await client.query(`INSERT INTO operations.task
    (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by,created_at,updated_at,due_at)
    VALUES ($1,$2,$3,'MANUAL',$4,$5,'Asia/Shanghai','MEDIUM','TODO',0,'MANUAL_ACTION',1,$6,$6,'2026-11-23T00:00:00.000000Z',$7,$8)`,
  [task.id, organizationId, groupId, taskType, `LB304 R-D ${task.id}`, actorId, task.updatedAt, task.dueAt]);
}

async function taskOracle(client: PoolClient, sort: string, taskType: string): Promise<readonly OracleRow[]> {
  const order = TASK_ORACLE_ORDER[sort];
  if (order === undefined) throw new Error(`No independent task oracle order is declared for ${sort}.`);
  const keyColumn = sort.includes('dueAt') ? 't.due_at' : 't.updated_at';
  const rawValue = keyColumn === 't.due_at'
    ? `CASE WHEN ${keyColumn} IS NULL THEN NULL ELSE to_char(${keyColumn} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END`
    : `to_char(${keyColumn} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  const result = await client.query<OracleRow>(`SELECT t.id,${rawValue} AS raw_value FROM operations.task t
    WHERE t.organization_id=$1 AND t.task_type=$2 ORDER BY ${order}`, [ORGANIZATION_ID, taskType]);
  return result.rows;
}

async function activityOracle(client: PoolClient, sort: string, taskId: string): Promise<readonly OracleRow[]> {
  const order = ACTIVITY_ORACLE_ORDER[sort];
  if (order === undefined) throw new Error(`No independent activity oracle order is declared for ${sort}.`);
  const result = await client.query<OracleRow>(`SELECT a.id,to_char(a.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS raw_value
    FROM operations.task_activity a WHERE a.organization_id=$1 AND a.task_id=$2 ORDER BY ${order}`, [ORGANIZATION_ID, taskId]);
  return result.rows;
}

function assertCursorParameters(call: SqlCall, cursor: CursorEvidence, timeExpression: string, idExpression: string): { readonly timestamp: string | null; readonly id: string } {
  const idMatch = new RegExp(`${idExpression}\\s*[<>]\\s*\\$(\\d+)::uuid`).exec(call.sql);
  if (idMatch === null || idMatch[1] === undefined) throw new Error('Cursor query did not bind the last returned UUID.');
  const id = call.values[Number(idMatch[1]) - 1];
  expect(id).toBe(cursor.id);

  const timeMatch = new RegExp(`${timeExpression}\\s*[<>]\\s*\\$(\\d+)::timestamptz`).exec(call.sql);
  if (cursor.value === null) {
    expect(timeMatch).toBeNull();
    return { timestamp: null, id: String(id) };
  }
  if (timeMatch === null || timeMatch[1] === undefined) throw new Error('Cursor query omitted its timestamp parameter.');
  const timestamp = call.values[Number(timeMatch[1]) - 1];
  expect(timestamp).toBe(cursor.value);
  return { timestamp: String(timestamp), id: String(id) };
}

async function collectTaskSequence(client: PoolClient, sort: string, size: number, taskType: string): Promise<SequenceEvidence> {
  const oracle = await taskOracle(client, sort, taskType);
  const expectedIds = oracle.map((row) => row.id);
  const expectedValues = new Map(oracle.map((row) => [row.id, row.raw_value]));
  const ids: string[] = [];
  const pages: PageEvidence[] = [];
  let after: string | undefined;
  let terminated = false;

  for (let pageNumber = 0; pageNumber <= expectedIds.length; pageNumber += 1) {
    const incoming = after === undefined ? null : decodeCursor(after);
    const start = ids.length;
    const calls: SqlCall[] = [];
    const pageStore = createStore(client, calls);
    const page = await pageStore.listTasks(principal, { size, sort, taskTypes: [taskType], ...(after === undefined ? {} : { after }) });
    const pageIds = page.data.map((row) => row.id);
    const taskCall = calls.find((call) => call.sql.includes('FROM operations.task t'));
    if (taskCall === undefined) throw new Error('R-D task page did not issue its real Store SELECT.');
    const inputParameters = incoming === null ? null : assertCursorParameters(taskCall, incoming, sort.includes('dueAt') ? 't\\.due_at' : 't\\.updated_at', 't\\.id');

    expect(pageIds).toEqual(expectedIds.slice(start, start + size));
    ids.push(...pageIds);
    const hasNext = ids.length < expectedIds.length;
    expect(page.page.hasNext).toBe(hasNext);
    const nextToken = page.page.nextCursor;
    if (hasNext) {
      expect(typeof nextToken).toBe('string');
      if (typeof nextToken !== 'string') throw new Error('R-D nonterminal page omitted nextCursor.');
      const output = decodeCursor(nextToken);
      const lastId = pageIds.at(-1);
      if (lastId === undefined) throw new Error('R-D nonterminal page returned no last row.');
      expect(output.id).toBe(lastId);
      expect(output.value).toBe(expectedValues.get(lastId));
      pages.push({ ids: pageIds, input: incoming, inputTimestampParameter: inputParameters?.timestamp ?? null, inputIdParameter: inputParameters?.id ?? null, output, hasNext });
      after = nextToken;
    } else {
      expect(nextToken).toBeNull();
      pages.push({ ids: pageIds, input: incoming, inputTimestampParameter: inputParameters?.timestamp ?? null, inputIdParameter: inputParameters?.id ?? null, output: null, hasNext });
      terminated = true;
      break;
    }
  }

  expect(terminated).toBe(true);
  expect(ids).toEqual(expectedIds);
  expect(new Set(ids).size).toBe(expectedIds.length);
  return { sort, size, ids, pages };
}

async function collectActivitySequence(client: PoolClient, sort: string, size: number, taskId: string): Promise<SequenceEvidence> {
  const oracle = await activityOracle(client, sort, taskId);
  const expectedIds = oracle.map((row) => row.id);
  const expectedValues = new Map(oracle.map((row) => [row.id, row.raw_value]));
  const ids: string[] = [];
  const pages: PageEvidence[] = [];
  let after: string | undefined;
  let terminated = false;

  for (let pageNumber = 0; pageNumber <= expectedIds.length; pageNumber += 1) {
    const incoming = after === undefined ? null : decodeCursor(after);
    const start = ids.length;
    const calls: SqlCall[] = [];
    const observedPool = createObservedPool(client, calls);
    const pageStore = new PostgresTasksStore(observedPool, timePolicy, undefined, referencePolicy);
    const page = await pageStore.listActivity(observedPool, principal, taskId, { size, sort, ...(after === undefined ? {} : { after }) });
    if (page === undefined) throw new Error('R-D activity Store did not find its synthetic parent Task.');
    const pageIds = page.data.map((row) => row.id);
    const activityCall = calls.find((call) => call.sql.includes('FROM operations.task_activity a'));
    if (activityCall === undefined) throw new Error('R-D activity page did not issue its real Store SELECT.');
    const inputParameters = incoming === null ? null : assertCursorParameters(activityCall, incoming, 'a\\.occurred_at', 'a\\.id');

    expect(pageIds).toEqual(expectedIds.slice(start, start + size));
    ids.push(...pageIds);
    const hasNext = ids.length < expectedIds.length;
    expect(page.page.hasNext).toBe(hasNext);
    const nextToken = page.page.nextCursor;
    if (hasNext) {
      expect(typeof nextToken).toBe('string');
      if (typeof nextToken !== 'string') throw new Error('R-D nonterminal activity page omitted nextCursor.');
      const output = decodeCursor(nextToken);
      const lastId = pageIds.at(-1);
      if (lastId === undefined) throw new Error('R-D nonterminal activity page returned no last row.');
      expect(output.id).toBe(lastId);
      expect(output.value).toBe(expectedValues.get(lastId));
      pages.push({ ids: pageIds, input: incoming, inputTimestampParameter: inputParameters?.timestamp ?? null, inputIdParameter: inputParameters?.id ?? null, output, hasNext });
      after = nextToken;
    } else {
      expect(nextToken).toBeNull();
      pages.push({ ids: pageIds, input: incoming, inputTimestampParameter: inputParameters?.timestamp ?? null, inputIdParameter: inputParameters?.id ?? null, output: null, hasNext });
      terminated = true;
      break;
    }
  }

  expect(terminated).toBe(true);
  expect(ids).toEqual(expectedIds);
  expect(new Set(ids).size).toBe(expectedIds.length);
  return { sort, size, ids, pages };
}

async function verifyTimeZone(client: PoolClient, zone: 'UTC' | 'America/New_York'): Promise<MatrixEvidence> {
  await client.query(`SET TIME ZONE '${zone}'`);
  const zoneResult = await client.query<{ readonly TimeZone: string }>('SHOW TimeZone');
  expect(zoneResult.rows[0]?.TimeZone).toBe(zone);

  const tasks: SequenceEvidence[] = [];
  const activity: SequenceEvidence[] = [];
  for (const sort of TASK_SORTS) for (const size of PAGE_SIZES) tasks.push(await collectTaskSequence(client, sort, size, TASK_TYPE));
  for (const sort of ACTIVITY_SORTS) for (const size of PAGE_SIZES) activity.push(await collectActivitySequence(client, sort, size, ACTIVITY_TASK_ID));
  tasks.push(await collectTaskSequence(client, 'dueAt,id', 1, EMPTY_TASK_TYPE));
  activity.push(await collectActivitySequence(client, '-occurredAt,-id', 1, EMPTY_TASK_ID));
  return { tasks, activity };
}

describe('R-D frozen target and migration inputs', () => {
  it('matches the accepted 001 to 018 manifest and every migration blob', async () => {
    const sources = await readMigrationSources();
    expect(sources.map((entry) => entry.path)).toEqual(MIGRATIONS.map(([path]) => path));
    expect(sources).toHaveLength(18);
  });

  it('accepts only this file’s runner-generated database name before connecting', () => {
    const validUrl = `postgres://rd:secret@127.0.0.1:5432/${VALID_RUNNER_DATABASE}`;
    expect(assertDatabaseTarget(validUrl, VALID_RUNNER_DATABASE).pathname).toBe(`/${VALID_RUNNER_DATABASE}`);

    expect(() => assertDatabaseTarget('postgres://rd:secret@127.0.0.1:5432/it_tasks_rd', 'it_tasks_rd'))
      .toThrow('generated for this integration file');
    const otherFileDatabase = 'be_imp_04_i7_p12345_0123abcd_audit_sort_postgres';
    expect(() => assertDatabaseTarget(`postgres://rd:secret@127.0.0.1:5432/${otherFileDatabase}`, otherFileDatabase))
      .toThrow('generated for this integration file');
  });

  it('rejects a mismatched or overridden isolated database target before connection', () => {
    const databaseUrl = `postgres://rd:secret@127.0.0.1:5432/${VALID_RUNNER_DATABASE}`;
    expect(assertDatabaseTarget(databaseUrl, VALID_RUNNER_DATABASE).hostname).toBe('127.0.0.1');
    expect(() => assertDatabaseTarget(`postgres://rd:secret@203.0.113.8:5432/${VALID_RUNNER_DATABASE}`, VALID_RUNNER_DATABASE)).toThrow('loopback');
    expect(() => assertDatabaseTarget('postgres://rd:secret@127.0.0.1:5432/other_db', VALID_RUNNER_DATABASE)).toThrow('does not match');
    expect(() => assertDatabaseTarget(`${databaseUrl}?host=203.0.113.8`, VALID_RUNNER_DATABASE)).toThrow('override');
  });
});

const describeProfile = PROFILE_SELECTED ? describe.sequential : describe.skip;

describeProfile('JOYHO-40 LB3-04 R-D PostgreSQL full keyset sequences', () => {
  let pool: Pool | undefined;
  let utcEvidence: MatrixEvidence | undefined;

  beforeAll(async () => {
    assertDatabaseTarget(DATABASE_URL, RUNNER_DATABASE);
    if (DATABASE_URL === undefined) throw new Error('DATABASE_URL disappeared after target validation.');
    pool = new pg.Pool({ connectionString: DATABASE_URL, max: 1 });
    const client = await pool.connect();
    try {
      const identity = await client.query<{ readonly database_name: string; readonly server_version_num: string; readonly server_address: string | null }>(
        `SELECT current_database() AS database_name, current_setting('server_version_num') AS server_version_num, inet_server_addr()::text AS server_address`,
      );
      const row = identity.rows[0];
      if (row === undefined) throw new Error('Could not read the PostgreSQL target identity.');
      expect(row.database_name).toBe(RUNNER_DATABASE);
      const serverVersion = Number(row.server_version_num);
      expect(serverVersion).toBeGreaterThanOrEqual(160000);
      expect(serverVersion).toBeLessThan(170000);
      expect(isLoopbackAddress(row.server_address)).toBe(true);

      const migrations = await readMigrationSources();
      for (const migration of migrations) await client.query(migration.source);
      await seedFixture(client);
    } finally {
      client.release();
    }
  }, 90_000);

  afterAll(async () => {
    await pool?.end();
  });

  it('walks updatedAt and dueAt in both directions at size 1 and 2 on a UTC session', { timeout: 30_000 }, async () => {
    const client = await requirePool(pool).connect();
    try {
      utcEvidence = await verifyTimeZone(client, 'UTC');
    } finally {
      client.release();
    }
  });

  it('matches the complete keyset matrix on an America/New_York session', { timeout: 30_000 }, async () => {
    const client = await requirePool(pool).connect();
    try {
      const newYorkEvidence = await verifyTimeZone(client, 'America/New_York');
      expect(utcEvidence).toBeDefined();
      expect(newYorkEvidence).toEqual(utcEvidence);
    } finally {
      client.release();
    }
  });
});

function isLoopbackAddress(address: string | null): boolean {
  if (address === null) return false;
  const normalized = address.toLowerCase();
  return normalized === '::1' || normalized === '::ffff:127.0.0.1' || normalized === '127.0.0.1' || normalized.startsWith('127.');
}

function requirePool(value: Pool | undefined): Pool {
  if (value === undefined) throw new Error('The explicit R-D profile did not initialize its isolated Pool.');
  return value;
}
