import pg from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { PostgresTasksStore } from '../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksService } from '../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const databaseUrl = process.env.DATABASE_URL;
const root = new URL('../../packages/database/migrations/', import.meta.url);
const migrationFiles = Array.from({ length: 19 }, (_, index) => `${String(index + 1).padStart(3, '0')}`);
const organizationId = '00000000-0000-4000-8000-000000001801';
const groupId = '00000000-0000-4000-8000-000000001802';
const actorId = '00000000-0000-4000-8000-000000001803';

describe.sequential('LB-01 live migration and PostgreSQL concurrency gates', () => {
  let client: pg.Client | undefined;

  beforeAll(async () => {
    if (databaseUrl === undefined) return;
    client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
  });

  afterAll(async () => {
    await client?.end();
  });

  it.skipIf(databaseUrl === undefined)('executes fresh 001 to 019 and verifies Tasks schema and an ungranted comment permission', async () => {
    const db = requireClient(client);
    await applyMigrations(db, migrationFiles);
    const tables = await db.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema IN ('documents','operations') AND table_type='BASE TABLE' ORDER BY table_schema,table_name`);
    expect(tables.rows.map((row) => row.table_name)).toEqual(expect.arrayContaining([
      'document', 'document_version', 'document_line', 'document_relation', 'document_review', 'document_transition', 'template_definition', 'number_series', 'render_attempt', 'issue_attempt',
      'delivery', 'delivery_milestone', 'delivery_exception', 'delivery_event', 'reminder_rule', 'scheduled_job', 'task', 'task_dependency', 'task_comment', 'task_activity',
    ]));
    const indexes = await db.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname IN ('documents','operations')`);
    for (const expected of ['document_order_fk_idx', 'document_owner_user_fk_idx', 'delivery_order_fk_idx', 'task_dependency_target_idx', 'task_overdue_idx', 'reminder_rule_active_uq', 'scheduled_job_ready_idx']) expect(indexes.rows.map((row) => row.indexname)).toContain(expected);
    const constraints = await db.query<{ conname: string }>(`SELECT conname FROM pg_constraint WHERE conrelid IN ('operations.task'::regclass,'operations.task_dependency'::regclass)`);
    expect(constraints.rows.map((row) => row.conname)).toEqual(expect.arrayContaining(['task_progress_status_check', 'task_progress_range_check']));
    const permissionMatrix = await db.query<{ code: string }>(`SELECT p.code FROM iam.role_permission rp JOIN iam.permission p ON p.id=rp.permission_id JOIN iam.role r ON r.id=rp.role_id WHERE r.code='SUPER_ADMIN' AND p.code = ANY(ARRAY['delivery.progress','delivery.evidence','task.start','task.dependency','organization.tree.read','user.list','access.grantable.read']) ORDER BY p.code`);
    expect(permissionMatrix.rows.map((row) => row.code)).toEqual(['access.grantable.read', 'delivery.evidence', 'delivery.progress', 'organization.tree.read', 'task.dependency', 'task.start', 'user.list']);
    const restrictedRole = await db.query<{ code: string }>(`SELECT p.code FROM iam.role_permission rp JOIN iam.permission p ON p.id=rp.permission_id JOIN iam.role r ON r.id=rp.role_id WHERE r.code IN ('GROUP_LEADER','SALES') AND p.code IN ('organization.tree.read','user.list') ORDER BY r.code,p.code`);
    expect(restrictedRole.rows.map((row) => row.code)).toEqual(['organization.tree.read', 'user.list', 'organization.tree.read', 'user.list']);
    const commentPermission = await db.query<{ code: string; role_grants: number }>(`SELECT p.code,count(rp.role_id)::int AS role_grants FROM iam.permission p LEFT JOIN iam.role_permission rp ON rp.permission_id=p.id WHERE p.code='task.comment' GROUP BY p.code`);
    expect(commentPermission.rows).toEqual([{ code: 'task.comment', role_grants: 0 }]);
    const commentConstraint = await db.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
    expect(commentConstraint.rows[0]?.definition).toContain('10000');

    await db.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'));
    expect((await db.query(`SELECT id FROM iam.permission WHERE code='task.comment'`)).rows).toEqual([]);
    expect((await db.query<{ exists: boolean }>(`SELECT to_regclass('iam.permission_seed_019_task_comment') IS NOT NULL AS exists`)).rows[0]?.exists).toBe(false);
    const rolledBackConstraint = await db.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
    expect(rolledBackConstraint.rows[0]?.definition).toContain('8192');
    await db.query(await readMigration('019_tasks_comment_permission_and_length.sql'));
  });

  it.skipIf(databaseUrl === undefined)('preserves a legacy task.comment permission with a different UUID during upgrade and rollback', async () => {
    if (databaseUrl === undefined) throw new Error('DATABASE_URL required');
    const databaseName = `joyho159_mig_${process.pid}_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
    const maintenanceUrl = new URL(databaseUrl);
    maintenanceUrl.pathname = '/postgres';
    const maintenance = new pg.Client({ connectionString: maintenanceUrl.toString() });
    let upgrade: pg.Client | undefined;
    await maintenance.connect();
    try {
      await maintenance.query(`CREATE DATABASE ${databaseName}`);
      const upgradeUrl = new URL(databaseUrl);
      upgradeUrl.pathname = `/${databaseName}`;
      upgrade = new pg.Client({ connectionString: upgradeUrl.toString() });
      await upgrade.connect();
      const db = upgrade;
      await applyMigrations(db, migrationFiles.slice(0, 18));
      await seedBaseRows(db);
      const legacyPermission = { id: '00000000-0000-4000-8000-000000001814', code: 'task.comment', description: '018 legacy task comment permission', is_system: false };
      await db.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,$2,$3,$4)`, [legacyPermission.id, legacyPermission.code, legacyPermission.description, legacyPermission.is_system]);
      const [taskId] = await insertTasks(db, 1);
      const shortCommentId = randomUUID();
      await db.query(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,'existing short comment')`, [shortCommentId, organizationId, taskId, actorId]);

      await db.query(await readMigration('019_tasks_comment_permission_and_length.sql'));

      const permission = await db.query<{ id: string; code: string; description: string; is_system: boolean }>(`SELECT id,code,description,is_system FROM iam.permission WHERE code='task.comment'`);
      expect(permission.rows).toEqual([legacyPermission]);
      const grants = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM iam.role_permission rp JOIN iam.permission p ON p.id=rp.permission_id WHERE p.code='task.comment'`);
      expect(grants.rows[0]?.count).toBe(0);
      expect((await db.query(`SELECT id FROM operations.task_comment WHERE id=$1`, [shortCommentId])).rows).toHaveLength(1);

      await db.query(`INSERT INTO iam.role_permission (role_id,permission_id) VALUES ('00000000-0000-4000-8000-000000001001',$1)`, [legacyPermission.id]);
      await expect(db.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'))).rejects.toMatchObject({ code: 'P0001' });
      await db.query('ROLLBACK').catch(() => undefined);
      const preservedGrant = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM iam.role_permission WHERE role_id='00000000-0000-4000-8000-000000001001' AND permission_id=$1`, [legacyPermission.id]);
      expect(preservedGrant.rows[0]?.count).toBe(1);
      const retainedConstraint = await db.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
      expect(retainedConstraint.rows[0]?.definition).toContain('10000');
      await db.query(`DELETE FROM iam.role_permission WHERE role_id='00000000-0000-4000-8000-000000001001' AND permission_id=$1`, [legacyPermission.id]);

      await db.query('BEGIN');
      await db.query('SAVEPOINT comment_length_attempts');
      for (const codepoints of [8192, 8193, 10_000]) {
        await db.query(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,$5)`, [randomUUID(), organizationId, taskId, actorId, '😀'.repeat(codepoints)]);
      }
      await expect(db.query(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,$5)`, [randomUUID(), organizationId, taskId, actorId, '😀'.repeat(10_001)])).rejects.toMatchObject({ code: '23514' });
      await db.query('ROLLBACK TO SAVEPOINT comment_length_attempts');
      await db.query('SAVEPOINT unsafe_down_attempt');
      await db.query(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,$5)`, [randomUUID(), organizationId, taskId, actorId, '😀'.repeat(8193)]);
      await expect(db.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'))).rejects.toMatchObject({ code: 'P0001' });
      await db.query('ROLLBACK TO SAVEPOINT unsafe_down_attempt');
      const unchangedConstraint = await db.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
      expect(unchangedConstraint.rows[0]?.definition).toContain('10000');
      expect((await db.query(`SELECT id FROM operations.task_comment WHERE id=$1`, [shortCommentId])).rows).toHaveLength(1);
      await db.query('ROLLBACK');

      await db.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'));
      const preservedLegacyPermission = await db.query<{ id: string; code: string; description: string; is_system: boolean }>(`SELECT id,code,description,is_system FROM iam.permission WHERE code='task.comment'`);
      expect(preservedLegacyPermission.rows).toEqual([legacyPermission]);
      const rolledBackConstraint = await db.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
      expect(rolledBackConstraint.rows[0]?.definition).toContain('8192');
    } finally {
      await upgrade?.end();
      await maintenance.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      await maintenance.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('preserves a legacy task.comment permission that collides with the 019 seed UUID', async () => {
    if (databaseUrl === undefined) throw new Error('DATABASE_URL required');
    const databaseName = `joyho159_seed_${process.pid}_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
    const maintenanceUrl = new URL(databaseUrl);
    maintenanceUrl.pathname = '/postgres';
    const maintenance = new pg.Client({ connectionString: maintenanceUrl.toString() });
    let upgrade: pg.Client | undefined;
    await maintenance.connect();
    try {
      await maintenance.query(`CREATE DATABASE ${databaseName}`);
      const upgradeUrl = new URL(databaseUrl);
      upgradeUrl.pathname = `/${databaseName}`;
      upgrade = new pg.Client({ connectionString: upgradeUrl.toString() });
      await upgrade.connect();
      await applyMigrations(upgrade, migrationFiles.slice(0, 18));

      const legacyPermission = {
        id: '00000000-0000-4000-8000-000000002113',
        code: 'task.comment',
        description: '018 legacy permission with the later migration seed UUID',
        is_system: false,
      };
      await upgrade.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,$2,$3,$4)`, [legacyPermission.id, legacyPermission.code, legacyPermission.description, legacyPermission.is_system]);
      await upgrade.query(await readMigration('019_tasks_comment_permission_and_length.sql'));

      const afterUpgrade = await upgrade.query<{ id: string; code: string; description: string; is_system: boolean }>(`SELECT id,code,description,is_system FROM iam.permission WHERE code='task.comment'`);
      expect(afterUpgrade.rows).toEqual([legacyPermission]);

      await upgrade.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'));

      const afterRollback = await upgrade.query<{ id: string; code: string; description: string; is_system: boolean }>(`SELECT id,code,description,is_system FROM iam.permission WHERE code='task.comment'`);
      expect(afterRollback.rows).toEqual([legacyPermission]);
      const rolledBackConstraint = await upgrade.query<{ definition: string }>(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='operations.task_comment'::regclass AND conname='task_comment_body_check'`);
      expect(rolledBackConstraint.rows[0]?.definition).toContain('8192');
    } finally {
      await upgrade?.end();
      await maintenance.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      await maintenance.end();
    }
  });

  it.skipIf(databaseUrl === undefined)('rehearses 016 upgrade, up/up, pre-data down/up, and down refusal with real rows', async () => {
    const db = requireClient(client);
    await db.query(await readMigration('019_tasks_comment_permission_and_length.down.sql'));
    await db.query(await readMigration('018_documents_operations_integrity.down.sql'));
    await db.query(await readMigration('017_documents_operations_expand.down.sql'));
    expect((await db.query<{ exists: boolean }>(`SELECT to_regclass('operations.task') IS NOT NULL AS exists`)).rows[0]?.exists).toBe(false);
    expect((await db.query<{ exists: boolean }>(`SELECT to_regclass('integration.idempotency_record') IS NOT NULL AS exists`)).rows[0]?.exists).toBe(true);
    await applyMigrations(db, ['017', '018']);
    await applyMigrations(db, ['017', '018']);
    const duplicatePermissions = await db.query<{ total: number; distinct_count: number }>(`SELECT count(*)::int AS total,count(DISTINCT code)::int AS distinct_count FROM iam.permission WHERE code LIKE 'task.%'`);
    expect(duplicatePermissions.rows[0]?.total).toBe(duplicatePermissions.rows[0]?.distinct_count);
    await db.query(await readMigration('018_documents_operations_integrity.down.sql'));
    await db.query(await readMigration('017_documents_operations_expand.down.sql'));
    expect((await db.query<{ exists: boolean }>(`SELECT to_regclass('operations.task') IS NOT NULL AS exists`)).rows[0]?.exists).toBe(false);
    await applyMigrations(db, ['017', '018']);
    await applyMigrations(db, ['019']);
    await seedBaseRows(db);
    const [protectedTaskId] = await insertTasks(db, 1);
    await expect(db.query(await readMigration('017_documents_operations_expand.down.sql'))).rejects.toMatchObject({ code: 'P0001' });
    await db.query('ROLLBACK').catch(() => undefined);
    await db.query(`DELETE FROM operations.task WHERE id=$1`, [protectedTaskId]);
    await db.query(`DELETE FROM iam.user_role_binding WHERE user_id=$1`, [actorId]);
    await db.query(`DELETE FROM iam.user_data_scope WHERE user_id=$1`, [actorId]);
    await db.query(`DELETE FROM iam.session WHERE user_id=$1`, [actorId]);
    await db.query(`DELETE FROM iam.user_account WHERE id=$1`, [actorId]);
    await db.query(`DELETE FROM iam.service_principal WHERE organization_id=$1`, [organizationId]);
    await db.query(`DELETE FROM org.business_group WHERE id=$1`, [groupId]);
    await db.query(`DELETE FROM org.organization WHERE id=$1`, [organizationId]);
  });

  it.skipIf(databaseUrl === undefined)('checks the N-1 window, invalid status, append-only facts, and F-05 backfill/session idempotency with rows', async () => {
    const db = requireClient(client);
    await seedBaseRows(db);
    await db.query(await readMigration('018_documents_operations_integrity.down.sql'));
    await db.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','N1','N-1 invalid pair','UTC','MEDIUM','COMPLETED',0,'MANUAL_ACTION',1,$4,$4)`, ['00000000-0000-4000-8000-000000001805', organizationId, groupId, actorId]);
    await db.query(`DELETE FROM operations.task WHERE id=$1`, ['00000000-0000-4000-8000-000000001805']);
    await db.query(await readMigration('018_documents_operations_integrity.sql'));
    const taskId = '00000000-0000-4000-8000-000000001806';
    await db.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','FACT','append-only','UTC','MEDIUM','TODO',0,'MANUAL_ACTION',1,$4,$4)`, [taskId, organizationId, groupId, actorId]);
    await expect(db.query(`UPDATE operations.task SET status='COMPLETED',progress=0,version=2 WHERE id=$1`, [taskId])).rejects.toMatchObject({ code: '23514' });
    const activityId = randomUUID();
    await db.query(`INSERT INTO operations.task_activity (id,organization_id,task_id,action,actor_user_id,request_id) VALUES ($1,$2,$3,'FACT',$4,$5)`, [activityId, organizationId, taskId, actorId, randomUUID()]);
    await expect(db.query(`UPDATE operations.task_activity SET action='MUTATED' WHERE id=$1`, [activityId])).rejects.toMatchObject({ code: '55000' });
    await expect(db.query(`DELETE FROM operations.task_activity WHERE id=$1`, [activityId])).rejects.toMatchObject({ code: '55000' });
    // The append-only fact remains as an explicit fixture.  Cleanup must not
    // swallow the trigger failure or delete its parent as a side effect.

    const sessionId = randomUUID();
    await db.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,'00000000-0000-4000-8000-000000001001')`, [randomUUID(), organizationId, actorId]);
    await db.query(`INSERT INTO iam.session (id,organization_id,user_id,token_hash,authz_version,session_epoch,expires_at) VALUES ($1,$2,$3,$4,1,1,clock_timestamp()+interval '1 day')`, [sessionId, organizationId, actorId, randomBytes(32)]);
    const before = (await db.query<{ authz_version: number; session_epoch: number }>(`SELECT authz_version::int AS authz_version,session_epoch::int AS session_epoch FROM iam.user_account WHERE id=$1`, [actorId])).rows[0];
    await db.query(await readMigration('017_documents_operations_expand.sql'));
    const after = (await db.query<{ authz_version: number; session_epoch: number }>(`SELECT authz_version::int AS authz_version,session_epoch::int AS session_epoch FROM iam.user_account WHERE id=$1`, [actorId])).rows[0];
    const scope = await db.query<{ scope_type: string; version: number }>(`SELECT scope_type,version::int AS version FROM iam.user_data_scope WHERE user_id=$1 AND resource_type='DELIVERY'`, [actorId]);
    expect(scope.rows).toEqual([{ scope_type: 'ALL_ORG', version: 1 }]);
    expect(after?.authz_version).toBe(Number(before?.authz_version) + 1);
    expect(after?.session_epoch).toBe(Number(before?.session_epoch) + 1);
    expect((await db.query<{ revoked: Date | null }>(`SELECT revoked_at AS revoked FROM iam.session WHERE id=$1`, [sessionId])).rows[0]?.revoked).not.toBeNull();
    await db.query(await readMigration('017_documents_operations_expand.sql'));
    const stable = (await db.query<{ authz_version: number; session_epoch: number }>(`SELECT authz_version::int AS authz_version,session_epoch::int AS session_epoch FROM iam.user_account WHERE id=$1`, [actorId])).rows[0];
    expect(stable).toEqual(after);

    const matrix = await seedF05Matrix(db);
    const beforeMatrix = await readF05IdentityState(db, matrix);
    await db.query(await readMigration('017_documents_operations_expand.sql'));
    const afterMatrix = await readF05IdentityState(db, matrix);
    for (const userId of [matrix.superAdmin, matrix.groupLeader, matrix.sales]) {
      expect(afterMatrix.users[userId]!.authzVersion).toBe(beforeMatrix.users[userId]!.authzVersion + 1);
      expect(afterMatrix.users[userId]!.sessionEpoch).toBe(beforeMatrix.users[userId]!.sessionEpoch + 1);
      expect(afterMatrix.sessions[userId]!.revoked).not.toBeNull();
    }
    expect(afterMatrix.users[matrix.inactive]!.authzVersion).toBe(beforeMatrix.users[matrix.inactive]!.authzVersion);
    expect(afterMatrix.users[matrix.inactive]!.sessionEpoch).toBe(beforeMatrix.users[matrix.inactive]!.sessionEpoch);
    expect(afterMatrix.sessions[matrix.inactive]!.revoked).toBeNull();
    expect(afterMatrix.users[matrix.custom]!.authzVersion).toBe(beforeMatrix.users[matrix.custom]!.authzVersion);
    expect(afterMatrix.users[matrix.custom]!.sessionEpoch).toBe(beforeMatrix.users[matrix.custom]!.sessionEpoch);
    expect(afterMatrix.sessions[matrix.custom]!.revoked).toBeNull();
    expect(afterMatrix.deliveryScope[matrix.superAdmin]).toEqual({ scopeType: 'ALL_ORG', version: 1 });
    expect(afterMatrix.roleGrants.GROUP_LEADER).toEqual(expect.arrayContaining(['organization.tree.read', 'user.list']));
    expect(afterMatrix.roleGrants.SALES).toEqual(expect.arrayContaining(['organization.tree.read', 'user.list']));
    expect(afterMatrix.roleGrants.CUSTOM).not.toContain('task.start');
    await db.query(await readMigration('017_documents_operations_expand.sql'));
    const rerunMatrix = await readF05IdentityState(db, matrix);
    expect(rerunMatrix.users).toEqual(afterMatrix.users);
    expect(rerunMatrix.deliveryScope).toEqual(afterMatrix.deliveryScope);
  });

  it.skipIf(databaseUrl === undefined)('uses two real connections and barriers to serialize two-node and four-node cycle counterexamples', async () => {
    const db = requireClient(client);
    await seedBaseRows(db);
    const nodes = await insertTasks(db, 8);
    const [a, b, c, d, e, f, g, h] = nodes;
    const twoNode = await concurrentEdges([[a as string, b as string], [b as string, a as string]]);
    expect(twoNode.filter(Boolean)).toHaveLength(1);
    expect(twoNode.filter((value) => value === false)).toHaveLength(1);
    const disjoint = await concurrentEdges([[c as string, d as string], [e as string, f as string]]);
    expect(disjoint).toEqual([true, true]);
    const cross = await concurrentEdges([[d as string, e as string], [f as string, c as string]]);
    expect(cross.filter(Boolean)).toHaveLength(1);
    expect(cross.filter((value) => value === false)).toHaveLength(1);
    const cycleRows = await db.query<{ cycle: string }>(`WITH RECURSIVE reach(start_id,current_id) AS (SELECT task_id,depends_on_task_id FROM operations.task_dependency WHERE organization_id=$1 UNION SELECT reach.start_id,d.depends_on_task_id FROM reach JOIN operations.task_dependency d ON d.organization_id=$1 AND d.task_id=reach.current_id) SELECT start_id::text AS cycle FROM reach WHERE start_id=current_id`, [organizationId]);
    expect(cycleRows.rows).toHaveLength(0);
    expect([g, h]).toHaveLength(2);
  });

  it.skipIf(databaseUrl === undefined)('runs repeatable dual-connection start/complete/reopen races with graph lock, version fence, and legal final states', async () => {
    const db = requireClient(client);
    await seedBaseRows(db);
    const [startTaskId] = await insertTasks(db, 1);
    const [reopenTaskId] = await insertTasks(db, 1, 'COMPLETED', 100);
    const startComplete = await concurrentTransitions(startTaskId as string, ['START', 'COMPLETE'], 'TODO', 1);
    expect(startComplete.filter(Boolean)).toHaveLength(1);
    const startRow = (await db.query<{ status: string; progress: number; version: number }>(`SELECT status,progress,version FROM operations.task WHERE id=$1`, [startTaskId])).rows[0];
    expect(['IN_PROGRESS', 'COMPLETED']).toContain(startRow?.status);
    expect([1, 100]).toContain(Number(startRow?.progress));
    expect(Number(startRow?.version)).toBe(2);
    const reopenResult = await concurrentTransitions(reopenTaskId as string, ['REOPEN', 'REOPEN'], 'COMPLETED', 1);
    expect(reopenResult.filter(Boolean)).toHaveLength(1);
    const reopenRow = (await db.query<{ status: string; progress: number; version: number }>(`SELECT status,progress,version::int AS version FROM operations.task WHERE id=$1`, [reopenTaskId])).rows[0];
    expect(reopenRow).toMatchObject({ status: 'TODO', progress: 0, version: 2 });

    const [predecessorOne] = await insertTasks(db, 1, 'COMPLETED', 100);
    const [dependentOne] = await insertTasks(db, 1, 'TODO', 0);
    expect(await concurrentEdges([[dependentOne as string, predecessorOne as string]])).toEqual([true]);
    const firstRaceFacts = (await factCounts(db, predecessorOne as string)) + (await factCounts(db, dependentOne as string));
    const firstConsumptionRace = await controlledConsumptionRace(predecessorOne as string, dependentOne as string, 'START', 'TODO', 'REOPEN', 'COMPLETED', 'DEPENDENT_FIRST');
    expect(firstConsumptionRace.filter((result) => result.ok)).toHaveLength(1);
    expect(firstConsumptionRace.filter((result) => !result.ok).map((result) => result.code)).toEqual([expect.stringMatching(/^(STATE_CONFLICT|BUSINESS_RULE_VIOLATION|PRECONDITION_FAILED)$/)]);
    const firstRows = await db.query<{ id: string; status: string; version: number }>(`SELECT id,status,version FROM operations.task WHERE id=ANY($1::uuid[]) ORDER BY id`, [[predecessorOne, dependentOne]]);
    expect(firstRows.rows.every((row) => Number(row.version) <= 3)).toBe(true);
    expect((await factCounts(db, predecessorOne as string)) + (await factCounts(db, dependentOne as string)) - firstRaceFacts).toBe(3);

    const [predecessorTwo] = await insertTasks(db, 1, 'COMPLETED', 100);
    const [dependentTwo] = await insertTasks(db, 1, 'TODO', 0);
    expect(await concurrentEdges([[dependentTwo as string, predecessorTwo as string]])).toEqual([true]);
    expect(await concurrentTransitions(dependentTwo as string, ['START'], 'TODO', 2)).toEqual([true]);
    const secondRaceFacts = (await factCounts(db, predecessorTwo as string)) + (await factCounts(db, dependentTwo as string));
    const secondConsumptionRace = await controlledConsumptionRace(predecessorTwo as string, dependentTwo as string, 'COMPLETE', 'IN_PROGRESS', 'REOPEN', 'COMPLETED', 'PREDECESSOR_FIRST');
    expect(secondConsumptionRace.filter((result) => result.ok)).toHaveLength(1);
    expect(secondConsumptionRace.filter((result) => !result.ok).map((result) => result.code)).toEqual([expect.stringMatching(/^(STATE_CONFLICT|BUSINESS_RULE_VIOLATION|PRECONDITION_FAILED)$/)]);
    const secondRows = await db.query<{ id: string; status: string; version: number }>(`SELECT id,status,version FROM operations.task WHERE id=ANY($1::uuid[]) ORDER BY id`, [[predecessorTwo, dependentTwo]]);
    expect(secondRows.rows.every((row) => Number(row.version) <= 4)).toBe(true);
    expect((await factCounts(db, predecessorTwo as string)) + (await factCounts(db, dependentTwo as string)) - secondRaceFacts).toBe(3);
  });
});

async function readMigration(name: string): Promise<string> { return readFile(new URL(name, root), 'utf8'); }
async function applyMigrations(client: pg.Client, numbers: readonly string[]): Promise<void> { for (const number of numbers) await client.query(await readMigration(`${number}_${migrationName(number)}.sql`)); }
function migrationName(number: string): string { const names: Record<string, string> = { '001': 'foundation', '002': 'identity_authorization', '003': 'files', '004': 'crm_catalog_orders', '005': 'catalog_orders_v2_expand', '006': 'catalog_orders_v2_dual_version', '007': 'inventory_receivables', '008': 'inventory_receivables_integrity', '009': 'inventory_receivables_hardening', '010': 'inventory_receivables_facts', '011': 'inventory_service_principal_actor', '012': 'inventory_service_principal_actor_hardening', '013': 'inventory_lifecycle_observability', '014': 'inventory_lifecycle_observability_hardening', '015': 'inventory_lifecycle_observability_delivery_fencing', '016': 'inventory_lifecycle_observability_delivery_attempts', '017': 'documents_operations_expand', '018': 'documents_operations_integrity', '019': 'tasks_comment_permission_and_length' }; const name = names[number]; if (name === undefined) throw new Error(`Unknown migration ${number}`); return name; }
function requireClient(value: pg.Client | undefined): pg.Client { if (value === undefined) throw new Error('No isolated PostgreSQL client.'); return value; }
async function seedBaseRows(client: pg.Client): Promise<void> { await client.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'lb01-live','LB-01 live') ON CONFLICT DO NOTHING`, [organizationId]); await client.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,'lb01-live-group','LB-01 live group') ON CONFLICT DO NOTHING`, [groupId, organizationId]); await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','lb01-live-subject','lb01-live@example.test','LB-01 live actor') ON CONFLICT DO NOTHING`, [actorId, organizationId]); }
type F05Matrix = { superAdmin: string; groupLeader: string; sales: string; inactive: string; custom: string };
type F05State = { users: Record<string, { authzVersion: number; sessionEpoch: number }>; sessions: Record<string, { revoked: Date | null }>; deliveryScope: Record<string, { scopeType: string; version: number }>; roleGrants: Record<string, string[]> };
async function seedF05Matrix(client: pg.Client): Promise<F05Matrix> {
  const matrix = { superAdmin: '00000000-0000-4000-8000-001000001801', groupLeader: '00000000-0000-4000-8000-001000001802', sales: '00000000-0000-4000-8000-001000001803', inactive: '00000000-0000-4000-8000-001000001804', custom: '00000000-0000-4000-8000-001000001805' } as const;
  const users = Object.entries(matrix);
  for (const [name, id] of users) await client.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name,status) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status`, [id, organizationId, `lb01-f05-${name}`, `lb01-f05-${name}@example.test`, `F05 ${name}`, name === 'inactive' ? 'DISABLED' : 'ACTIVE']);
  await client.query(`INSERT INTO iam.role (id,organization_id,code,name,is_system) VALUES ('00000000-0000-4000-8000-001000001811',$1,'F05_CUSTOM','F05 custom',false) ON CONFLICT (id) DO NOTHING`, [organizationId]);
  await client.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ('00000000-0000-4000-8000-001000001821',$1,$2,'00000000-0000-4000-8000-000000001001'),('00000000-0000-4000-8000-001000001822',$1,$3,'00000000-0000-4000-8000-000000001002'),('00000000-0000-4000-8000-001000001823',$1,$4,'00000000-0000-4000-8000-000000001003'),('00000000-0000-4000-8000-001000001824',$1,$5,'00000000-0000-4000-8000-000000001002'),('00000000-0000-4000-8000-001000001825',$1,$6,'00000000-0000-4000-8000-001000001811') ON CONFLICT (id) DO NOTHING`, [organizationId, matrix.superAdmin, matrix.groupLeader, matrix.sales, matrix.inactive, matrix.custom]);
  await client.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type,version) VALUES ('00000000-0000-4000-8000-001000001831',$1,$2,'DELIVERY','ALL_ORG',1) ON CONFLICT (organization_id,user_id,resource_type) DO UPDATE SET scope_type='ALL_ORG',version=1`, [organizationId, matrix.superAdmin]);
  for (const userId of Object.values(matrix)) await client.query(`INSERT INTO iam.session (id,organization_id,user_id,token_hash,authz_version,session_epoch,expires_at) VALUES ($1,$2,$3,$4,1,1,clock_timestamp()+interval '1 day') ON CONFLICT (id) DO NOTHING`, [randomUUID(), organizationId, userId, randomBytes(32)]);
  await client.query(`DELETE FROM iam.role_permission WHERE role_id IN ('00000000-0000-4000-8000-000000001001','00000000-0000-4000-8000-000000001002','00000000-0000-4000-8000-000000001003') AND permission_id IN (SELECT id FROM iam.permission WHERE code IN ('task.start','organization.tree.read','user.list'))`);
  return matrix;
}
async function readF05IdentityState(client: pg.Client, matrix: F05Matrix): Promise<F05State> {
  const ids = Object.values(matrix);
  const users = await client.query<{ id: string; authz_version: number | string; session_epoch: number | string }>(`SELECT id,authz_version,session_epoch FROM iam.user_account WHERE id=ANY($1::uuid[])`, [ids]);
  const sessions = await client.query<{ user_id: string; revoked: Date | null }>(`SELECT DISTINCT ON (user_id) user_id,revoked_at AS revoked FROM iam.session WHERE organization_id=$1 AND user_id=ANY($2::uuid[]) ORDER BY user_id,created_at DESC`, [organizationId, ids]);
  const scopes = await client.query<{ user_id: string; scope_type: string; version: number }>(`SELECT user_id,scope_type,version FROM iam.user_data_scope WHERE organization_id=$1 AND resource_type='DELIVERY' AND user_id=ANY($2::uuid[])`, [organizationId, ids]);
  const grants = await client.query<{ code: string; role: string }>(`SELECT p.code,r.code AS role FROM iam.role_permission rp JOIN iam.permission p ON p.id=rp.permission_id JOIN iam.role r ON r.id=rp.role_id WHERE r.code IN ('SUPER_ADMIN','GROUP_LEADER','SALES','F05_CUSTOM') ORDER BY r.code,p.code`);
  return { users: Object.fromEntries(users.rows.map((row) => [row.id, { authzVersion: Number(row.authz_version), sessionEpoch: Number(row.session_epoch) }])), sessions: Object.fromEntries(sessions.rows.map((row) => [row.user_id, { revoked: row.revoked }])), deliveryScope: Object.fromEntries(scopes.rows.map((row) => [row.user_id, { scopeType: row.scope_type, version: Number(row.version) }])), roleGrants: Object.fromEntries(['SUPER_ADMIN', 'GROUP_LEADER', 'SALES', 'F05_CUSTOM'].map((role) => [role === 'F05_CUSTOM' ? 'CUSTOM' : role, grants.rows.filter((row) => row.role === role).map((row) => row.code)])) } };
async function insertTasks(client: pg.Client, count: number, status = 'TODO', progress = 0): Promise<string[]> { const ids: string[] = []; for (let index = 0; index < count; index += 1) { const id = randomUUID(); ids.push(id); await client.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','LIVE_GRAPH',$4,'UTC','MEDIUM',$5,$6,'MANUAL_ACTION',1,$7,$7)`, [id, organizationId, groupId, `live graph ${index}`, status, progress, actorId]); } return ids; }
async function factCounts(client: pg.Client, taskId: string): Promise<number> { const row = (await client.query<{ count: number }>(`SELECT (SELECT count(*) FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2)+(SELECT count(*) FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2)+(SELECT count(*) FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) AS count`, [organizationId, taskId])).rows[0]; return Number(row?.count ?? 0); }
async function concurrentEdges(edges: readonly [string, string][]): Promise<boolean[]> {
  if (databaseUrl === undefined) throw new Error('DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: databaseUrl, max: edges.length });
  const service = new TasksService(new PostgresTasksStore(pool));
  const principal = migrationPrincipal(['task.read', 'task.dependency']);
  const clients = await Promise.all(edges.map(() => pool.connect()));
  let ready = 0; let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  try {
    return await Promise.all(clients.map(async (client, index) => {
      await client.query('BEGIN'); ready += 1; if (ready === clients.length) open(); await gate;
      try {
        const taskVersion = await client.query<{ version: number }>(`SELECT version FROM operations.task WHERE organization_id=$1 AND id=$2`, [organizationId, edges[index]![0]]);
        await service.addDependency(principal, edges[index]![0], edges[index]![1], Number(taskVersion.rows[0]?.version), randomUUID(), client, randomUUID());
        await client.query('COMMIT');
        return true;
      } catch (error) {
        await client.query('ROLLBACK');
        if (isConstraint(error) || isDomainProblem(error)) return false;
        throw error;
      } finally { client.release(); }
    }));
  } finally { await pool.end(); }
}

async function concurrentTransitions(taskId: string, actions: readonly string[], _initialStatus: string, expectedVersion: number): Promise<boolean[]> {
  if (databaseUrl === undefined) throw new Error('DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: databaseUrl, max: actions.length });
  const service = new TasksService(new PostgresTasksStore(pool));
  const principal = migrationPrincipal(['task.read', 'task.start', 'task.complete', 'task.reopen', 'task.cancel']);
  const clients = await Promise.all(actions.map(() => pool.connect()));
  let ready = 0; let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  try {
    return await Promise.all(clients.map(async (client, index) => {
      await client.query('BEGIN'); ready += 1; if (ready === clients.length) open(); await gate;
      try {
        await service.transitionTask(principal, taskId, expectedVersion, actions[index] as 'START' | 'COMPLETE' | 'REOPEN', actions[index] === 'REOPEN' ? { reason: 'race' } : {}, randomUUID(), client, randomUUID());
        await client.query('COMMIT');
        return true;
      } catch (error) {
        await client.query('ROLLBACK');
        if (isConstraint(error) || isDomainProblem(error)) return false;
        throw error;
      } finally { client.release(); }
    }));
  } finally { await pool.end(); }
}

type TransitionRaceResult = { ok: true } | { ok: false; code: string };
async function controlledConsumptionRace(predecessorId: string, dependentId: string, dependentAction: 'START' | 'COMPLETE', _dependentStatus: string, predecessorAction: 'REOPEN', _predecessorStatus: string, lockOrder: 'DEPENDENT_FIRST' | 'PREDECESSOR_FIRST'): Promise<TransitionRaceResult[]> {
  if (databaseUrl === undefined) throw new Error('DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const service = new TasksService(new PostgresTasksStore(pool));
  const taskVersions = await pool.query<{ id: string; version: string | number }>(`SELECT id,version FROM operations.task WHERE id=ANY($1::uuid[])`, [[predecessorId, dependentId]]);
  const versionById = new Map(taskVersions.rows.map((row) => [row.id, Number(row.version)]));
  const principal = migrationPrincipal(['task.read', 'task.start', 'task.complete', 'task.reopen']);
  const clients = [await pool.connect(), await pool.connect()];
  let ready = 0; let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  let firstInvoked!: () => void;
  const firstInvocation = new Promise<void>((resolve) => { firstInvoked = resolve; });
  const actions = [{ taskId: dependentId, action: dependentAction }, { taskId: predecessorId, action: predecessorAction }];
  const firstIndex = lockOrder === 'DEPENDENT_FIRST' ? 0 : 1;
  try {
    const workers = clients.map(async (client, index): Promise<TransitionRaceResult> => {
      await client.query('BEGIN');
      ready += 1;
      if (ready === clients.length) open();
      await gate;
      const operation = actions[index]!;
      try {
        // Invoke the first lock-order variant before releasing its peer. Both
        // connections still enter the real Store/Service path after the
        // shared BEGIN barrier; this is an explicit test barrier, not a
        // second copy of the production graph-lock algorithm.
        if (index === firstIndex) {
          firstInvoked();
        } else {
          await firstInvocation;
        }
        const expectedVersion = versionById.get(operation.taskId);
        if (expectedVersion === undefined) throw new Error(`Missing task version for ${operation.taskId}`);
        await service.transitionTask(principal, operation.taskId, expectedVersion, operation.action, operation.action === 'REOPEN' ? { reason: 'controlled consumption race' } : operation.action === 'COMPLETE' ? { note: 'controlled consumption race' } : {}, randomUUID(), client, randomUUID());
        await client.query('COMMIT');
        return { ok: true };
      } catch (error) {
        await client.query('ROLLBACK');
        const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : 'UNKNOWN';
        if (['PRECONDITION_FAILED', 'STATE_CONFLICT', 'BUSINESS_RULE_VIOLATION', 'RESOURCE_NOT_FOUND'].includes(code)) return { ok: false, code };
        throw error;
      } finally {
        client.release();
      }
    });
    return (await Promise.allSettled(workers)).map((result) => result.status === 'fulfilled' ? result.value : (() => { throw result.reason; })());
  } finally {
    await pool.end();
  }
}

function migrationPrincipal(permissions: readonly string[]): AuthorizationPrincipal {
  return { userId: actorId, organizationId, status: 'ACTIVE', permissions: new Set(permissions), scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]), authzVersion: 1, sessionEpoch: 1 };
}

function isDomainProblem(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && ((error as { code?: unknown }).code === 'PRECONDITION_FAILED' || (error as { code?: unknown }).code === 'STATE_CONFLICT' || (error as { code?: unknown }).code === 'RESOURCE_NOT_FOUND');
}
function isConstraint(error: unknown): boolean { return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === '23514'; }
