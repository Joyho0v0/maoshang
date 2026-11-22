import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { PostgresTasksStore } from '../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

describe('LB-01 tasks PostgreSQL vertical slice', () => {
  const organizationId = '00000000-0000-4000-8000-000000001701';
  const actorId = '00000000-0000-4000-8000-000000001702';
  const groupId = '00000000-0000-4000-8000-000000001703';
  let pool: pg.Pool | undefined;

  beforeAll(async () => {
    if (process.env.DATABASE_URL === undefined) return;
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
    await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [organizationId, 'lb01-test', 'LB-01 Test']);
    await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [groupId, organizationId, 'lb01-group', 'LB-01 Group']);
    await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5) ON CONFLICT DO NOTHING`, [actorId, organizationId, 'lb01-subject', 'lb01@example.test', 'LB-01 Actor']);
    await pool.query(`INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary) VALUES ($1,$2,$3,$4,true) ON CONFLICT DO NOTHING`, [randomUUID(), organizationId, actorId, groupId]);
  });

  afterAll(async () => { await pool?.end(); });

  it.skipIf(process.env.DATABASE_URL === undefined)('persists state transitions, activity, audit, outbox and idempotent version guards', async () => {
    if (pool === undefined) return;
    const store = new PostgresTasksStore(pool);
    const principal: AuthorizationPrincipal = { userId: actorId, organizationId, status: 'ACTIVE', permissions: new Set(['task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign']), scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]), authzVersion: 1, sessionEpoch: 1 };
    const create = await pool.connect();
    let task;
    try {
      await create.query('BEGIN');
      task = await store.createTask(create, principal, { taskType: 'MANUAL_ACTION', title: 'Verify LB-01', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' }, '00000000-0000-4000-8000-000000001704', '00000000-0000-4000-8000-000000001705');
      await create.query('COMMIT');
    } finally { create.release(); }
    expect(task).toMatchObject({ status: 'TODO', progress: 0, version: 1 });
    const start = await pool.connect();
    try {
      await start.query('BEGIN');
      task = await store.transitionTask(start, principal, task.id, 1, 'START', {}, '00000000-0000-4000-8000-000000001706', '00000000-0000-4000-8000-000000001707');
      await start.query('COMMIT');
    } finally { start.release(); }
    expect(task).toMatchObject({ status: 'IN_PROGRESS', progress: 1, version: 2 });
    const updated = await pool.connect();
    try {
      await updated.query('BEGIN');
      task = await store.updateTask(updated, principal, task.id, 2, { progress: 42 }, '00000000-0000-4000-8000-000000001708', '00000000-0000-4000-8000-000000001709');
      await updated.query('COMMIT');
    } finally { updated.release(); }
    expect(task).toMatchObject({ progress: 42, version: 3 });
    await expect(store.getTask(pool, principal, task.id)).resolves.toMatchObject({ id: task.id, progress: 42 });
    await expect(store.listActivity(pool, principal, task.id, {})).resolves.toMatchObject({ data: expect.arrayContaining([expect.objectContaining({ action: 'TASK_CREATED' }), expect.objectContaining({ action: 'TASK_START' }), expect.objectContaining({ action: 'TASK_UPDATED' })]) });
    const facts = await pool.query<{ audit: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) AS audit,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) AS outbox`, [organizationId, task.id]);
    expect(facts.rows[0]).toEqual({ audit: 3, outbox: 3 });
  });
});
