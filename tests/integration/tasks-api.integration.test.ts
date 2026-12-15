import 'reflect-metadata';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../../apps/api/src/main.js';
import { canonicalRequestHash } from '../../apps/api/src/common/security/canonical-request.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';
import { SessionService } from '../../apps/api/src/modules/identity/application/session.service.js';
import { PostgresTasksStore } from '../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { TasksService } from '../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';
import type { TaskTimePolicy } from '../../apps/api/src/modules/operations/tasks/application/tasks.ports.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '00000000-0000-4000-8000-000000001701';
const otherOrganizationId = '00000000-0000-4000-8000-000000001702';
const groupA = '00000000-0000-4000-8000-000000001703';
const groupB = '00000000-0000-4000-8000-000000001704';
const otherGroup = '00000000-0000-4000-8000-000000001705';
const dueBucketTaskType = 'LB01_DUE_BUCKET';
const adminId = '00000000-0000-4000-8000-000000001710';
const scopedId = '00000000-0000-4000-8000-000000001711';
const editorId = '00000000-0000-4000-8000-000000001712';
const emptyScopeId = '00000000-0000-4000-8000-000000001713';
const otherOrgUserId = '00000000-0000-4000-8000-000000001714';
const futureUserId = '00000000-0000-4000-8000-000000001715';
const expiredUserId = '00000000-0000-4000-8000-000000001716';
const wrongGroupUserId = '00000000-0000-4000-8000-000000001717';
const commentWriterId = '00000000-0000-4000-8000-000000001718';

type Session = { cookie: string; csrf: string };
type JsonRecord = Record<string, unknown>;
type Http = FastifyInstance;

describe('LB-01 Tasks real HTTP and PostgreSQL boundary', () => {
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let http: Http | undefined;
  let admin: Session | undefined;
  let scoped: Session | undefined;
  let editor: Session | undefined;
  let emptyScope: Session | undefined;
  let commentWriter: Session | undefined;
  let otherOrg: Session | undefined;
  const previousTimeZones = process.env.TASK_ORGANIZATION_TIMEZONES_JSON;
  const previousFixedNow = process.env.TASK_FIXED_NOW;

  beforeAll(async () => {
    if (databaseUrl === undefined) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 12 });
    await seedIdentity(pool);
    process.env.TASK_ORGANIZATION_TIMEZONES_JSON = JSON.stringify({ [organizationId]: 'Asia/Shanghai', [otherOrganizationId]: 'Asia/Shanghai' });
    process.env.TASK_FIXED_NOW = '2026-11-23T00:00:00.000Z';
    app = await createApp({
      config: { nodeEnv: 'test', databaseUrl, sessionSecret: 's'.repeat(32), v2CursorSecret: 'lb01-integration-cursor-signing-key-2026' },
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'lb01-admin@example.test', subject: 'lb01-admin-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'lb01-scoped@example.test', subject: 'lb01-scoped-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'lb01-editor@example.test', subject: 'lb01-editor-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'lb01-empty@example.test', subject: 'lb01-empty-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'lb01-other@example.test', subject: 'lb01-other-subject', passwordHash: hashControlledPassword('pw') },
        { username: 'lb01-comment-writer@example.test', subject: 'lb01-comment-writer-subject', passwordHash: hashControlledPassword('pw') },
      ]),
      localBusinessContract: 'JOYHO40_LOCAL',
    });
    await app.init();
    http = app.getHttpAdapter().getInstance() as Http;
    admin = await login(http, 'lb01-admin@example.test');
    scoped = await login(http, 'lb01-scoped@example.test');
    editor = await login(http, 'lb01-editor@example.test');
    emptyScope = await login(http, 'lb01-empty@example.test');
    otherOrg = await login(http, 'lb01-other@example.test');
    const commentWriterSession = await app.get(SessionService).createSession({ provider: 'LOCAL_PASSWORD', username: 'lb01-comment-writer@example.test', password: 'pw' });
    commentWriter = { cookie: `session_id=${commentWriterSession.sessionToken}`, csrf: commentWriterSession.document.csrfToken };
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (previousTimeZones === undefined) delete process.env.TASK_ORGANIZATION_TIMEZONES_JSON;
    else process.env.TASK_ORGANIZATION_TIMEZONES_JSON = previousTimeZones;
    if (previousFixedNow === undefined) delete process.env.TASK_FIXED_NOW;
    else process.env.TASK_FIXED_NOW = previousFixedNow;
  });

  it.skipIf(databaseUrl === undefined)('runs all ten Tasks operations through a real session, CSRF, HTTP and SQL-backed application', async () => {
    const client = requireState(http, admin, pool);
    const created = await createTask(client, requireSession(admin), groupA, 'LB-01 ten operations');
    expect(created.statusCode).toBe(201);
    expect(created.headers.etag).toBe('"v1"');
    expect(created.headers.location).toBe(`/api/v2/tasks/${stringField(created.json<JsonRecord>(), 'id')}`);
    const taskId = stringField(created.json<JsonRecord>(), 'id');

    const listed = await client.inject({ method: 'GET', url: '/api/v2/tasks?page[size]=10&sort=dueAt,id', headers: sessionHeaders(requireSession(admin)) });
    expect(listed.statusCode).toBe(200);
    expect(listed.headers['cache-control']).toBe('no-store');
    expect((listed.json<JsonRecord>().data as JsonRecord[]).some((row) => row.id === taskId)).toBe(true);
    const read = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
    expect(read.statusCode).toBe(200);
    expect(read.headers.etag).toBe('"v1"');
    const updated = await client.inject({ method: 'PATCH', url: `/api/v2/tasks/${taskId}`, headers: mutationHeaders(admin, 'task-update-operations', '"v1"'), payload: { title: 'LB-01 ten operations updated' } });
    expect(updated.statusCode).toBe(200);
    expect(updated.headers.etag).toBe('"v2"');
    const activity = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/activity?page[size]=2`, headers: sessionHeaders(requireSession(admin)) });
    expect(activity.statusCode).toBe(200);
    expect(activity.json<JsonRecord>()).toMatchObject({ data: expect.any(Array), page: expect.any(Object) });
    const started = await transition(client, requireSession(admin), taskId, 'start', '"v2"', {});
    expect(started.statusCode).toBe(200);
    expect(started.json<JsonRecord>()).toMatchObject({ id: taskId, status: 'IN_PROGRESS', version: 3 });
    const completed = await transition(client, requireSession(admin), taskId, 'complete', '"v3"', { note: 'completed in HTTP test' });
    expect(completed.statusCode).toBe(200);
    expect(completed.json<JsonRecord>()).toMatchObject({ id: taskId, status: 'COMPLETED', version: 4 });
    const reopened = await transition(client, requireSession(admin), taskId, 'reopen', '"v4"', { reason: 'regression coverage' });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json<JsonRecord>()).toMatchObject({ id: taskId, status: 'TODO', version: 5 });
    const cancelled = await transition(client, requireSession(admin), taskId, 'cancel', '"v5"', { reason: 'regression coverage' });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json<JsonRecord>()).toMatchObject({ id: taskId, status: 'CANCELLED', version: 6 });
    const reassigned = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/reassign`, headers: mutationHeaders(admin, 'task-reassign-operations', '"v6"'), payload: { assigneeUserId: null, reason: 'clear assignee' } });
    expect(reassigned.statusCode).toBe(409);
    expect(reassigned.json<JsonRecord>()).toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK', currentState: 'CANCELLED' } });
  });

  it.skipIf(databaseUrl === undefined)('adds and removes dependencies with live scope, ETags, idempotency and atomic task facts', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const source = await createTask(client, requireSession(admin), groupA, 'dependency source');
    const target = await createTask(client, requireSession(admin), groupB, 'dependency target');
    const sourceId = stringField(source.json<JsonRecord>(), 'id');
    const targetId = stringField(target.json<JsonRecord>(), 'id');
    const missingEtag = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-no-etag-${randomUUID()}`), payload: { dependsOnTaskId: targetId } });
    expect(missingEtag.statusCode).toBe(428);
    const missingCsrf = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': `dependency-no-csrf-${randomUUID()}`, 'if-match': '"v1"' }, payload: { dependsOnTaskId: targetId } });
    expect(missingCsrf.statusCode).toBe(403);
    expect(await taskFacts(database, sourceId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
    const addKey = `dependency-add-${randomUUID()}`;
    const add = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, addKey, '"v1"'), payload: { dependsOnTaskId: targetId } });
    expect(add.statusCode, JSON.stringify(add.json<JsonRecord>())).toBe(200);
    expect(add.headers.etag).toBe('"v2"');
    expect(add.json<JsonRecord>().dependencies).toEqual([expect.objectContaining({ visibility: 'VISIBLE', taskId: targetId, blocking: true })]);
    const staleAdd = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-stale-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: targetId } });
    expect(staleAdd.statusCode).toBe(412);
    const afterAdd = await database.query<{ task_version: number; edge_count: number; activity_count: number; audit_count: number; outbox_count: number }>(
      `SELECT t.version AS task_version,(SELECT count(*)::int FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2) edge_count,(SELECT count(*)::int FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2) activity_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) outbox_count FROM operations.task t WHERE t.organization_id=$1 AND t.id=$2`,
      [organizationId, sourceId],
    );
    expect(afterAdd.rows[0]).toMatchObject({ edge_count: 1, activity_count: 2, audit_count: 2, outbox_count: 2 });
    expect(Number(afterAdd.rows[0]?.task_version)).toBe(2);
    const commandStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': addKey, 'x-command-operation': 'addTaskDependencyV2' } });
    expect(commandStatus.statusCode).toBe(200);
    expect(commandStatus.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', resultHref: `/api/v2/tasks/${sourceId}` });
    const replay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, addKey, '"v1"'), payload: { dependsOnTaskId: targetId } });
    expect(replay.statusCode).toBe(200);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.json<JsonRecord>()).toEqual(add.json<JsonRecord>());
    const duplicate = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-duplicate-${randomUUID()}`, '"v2"'), payload: { dependsOnTaskId: targetId } });
    expect(duplicate.statusCode).toBe(409);
    expect(await taskFacts(database, sourceId)).toEqual({ task: 1, activity: 2, audit: 2, outbox: 2 });
    expect((await database.query(`SELECT 1 FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2`, [organizationId, sourceId])).rowCount).toBe(1);

    const scopedView = await client.inject({ method: 'GET', url: `/api/v2/tasks/${sourceId}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(scopedView.statusCode).toBe(200);
    expect(scopedView.json<JsonRecord>().dependencies).toEqual([{ visibility: 'REDACTED', blocking: true }]);
    expect(scopedView.json<JsonRecord>().capabilities).not.toContain('task.removeDependency');
    const hiddenTarget = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(scoped, `dependency-hidden-${randomUUID()}`, '"v2"'), payload: { dependsOnTaskId: targetId } });
    expect(hiddenTarget.statusCode, JSON.stringify(hiddenTarget.json<JsonRecord>())).toBe(404);

    const missingRemoveEtag = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${sourceId}/dependencies/${targetId}`, headers: mutationHeaders(admin, `dependency-remove-no-etag-${randomUUID()}`), payload: { reason: 'dependency no longer required' } });
    expect(missingRemoveEtag.statusCode).toBe(428);
    const missingRemoveCsrf = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${sourceId}/dependencies/${targetId}`, headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': `dependency-remove-no-csrf-${randomUUID()}`, 'if-match': '"v2"' }, payload: { reason: 'dependency no longer required' } });
    expect(missingRemoveCsrf.statusCode).toBe(403);
    expect(await taskFacts(database, sourceId)).toEqual({ task: 1, activity: 2, audit: 2, outbox: 2 });
    const removeKey = `dependency-remove-${randomUUID()}`;
    const removePayload = { reason: 'dependency no longer required' };
    const removed = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${sourceId}/dependencies/${targetId}`, headers: mutationHeaders(admin, removeKey, '"v2"'), payload: removePayload });
    expect(removed.statusCode, JSON.stringify(removed.json<JsonRecord>())).toBe(200);
    expect(removed.headers.etag).toBe('"v3"');
    expect(removed.json<JsonRecord>().dependencies).toEqual([]);
    const afterRemove = await database.query<{ task_version: number; edge_count: number; activity_count: number; audit_count: number; outbox_count: number }>(
      `SELECT t.version AS task_version,(SELECT count(*)::int FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2) edge_count,(SELECT count(*)::int FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2) activity_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) outbox_count FROM operations.task t WHERE t.organization_id=$1 AND t.id=$2`,
      [organizationId, sourceId],
    );
    expect(afterRemove.rows[0]).toMatchObject({ edge_count: 0, activity_count: 3, audit_count: 3, outbox_count: 3 });
    expect(Number(afterRemove.rows[0]?.task_version)).toBe(3);
    const removeStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': removeKey, 'x-command-operation': 'removeTaskDependencyV2' } });
    expect(removeStatus.statusCode).toBe(200);
    expect(removeStatus.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', resultHref: `/api/v2/tasks/${sourceId}` });
    const removeReplay = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${sourceId}/dependencies/${targetId}`, headers: mutationHeaders(admin, removeKey, '"v2"'), payload: removePayload });
    expect(removeReplay.statusCode).toBe(200);
    expect(removeReplay.headers['idempotent-replay']).toBe('true');
    expect(removeReplay.json<JsonRecord>()).toEqual(removed.json<JsonRecord>());
  });

  it.skipIf(databaseUrl === undefined)('rejects cross-organization, cyclic, and consumed dependency writes without partial business facts', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const source = await createTask(client, requireSession(admin), groupA, 'dependency rejection source');
    const sourceId = stringField(source.json<JsonRecord>(), 'id');
    const outside = await createTask(client, requireSession(otherOrg), otherGroup, 'dependency outside organization');
    const outsideId = stringField(outside.json<JsonRecord>(), 'id');
    const beforeCrossOrg = await taskFacts(database, sourceId);
    const crossOrg = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-cross-org-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: outsideId } });
    expect(crossOrg.statusCode).toBe(404);
    expect(await taskFacts(database, sourceId)).toEqual(beforeCrossOrg);

    const prerequisite = await createTask(client, requireSession(admin), groupA, 'cycle prerequisite');
    const prerequisiteId = stringField(prerequisite.json<JsonRecord>(), 'id');
    const firstEdge = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-cycle-first-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: prerequisiteId } });
    expect(firstEdge.statusCode).toBe(200);
    const beforeCycle = await taskFacts(database, prerequisiteId);
    const cycle = await client.inject({ method: 'POST', url: `/api/v2/tasks/${prerequisiteId}/dependencies`, headers: mutationHeaders(admin, `dependency-cycle-second-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: sourceId } });
    expect(cycle.statusCode).toBe(409);
    expect(await taskFacts(database, prerequisiteId)).toEqual(beforeCycle);

    const consumedSource = await createTask(client, requireSession(admin), groupA, 'consumed dependency source');
    const consumedSourceId = stringField(consumedSource.json<JsonRecord>(), 'id');
    const consumedTarget = await createTask(client, requireSession(admin), groupA, 'consumed dependency target');
    const consumedTargetId = stringField(consumedTarget.json<JsonRecord>(), 'id');
    const linked = await client.inject({ method: 'POST', url: `/api/v2/tasks/${consumedSourceId}/dependencies`, headers: mutationHeaders(admin, `dependency-consumed-link-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: consumedTargetId } });
    expect(linked.statusCode).toBe(200);
    const targetCompleted = await transition(client, requireSession(admin), consumedTargetId, 'complete', '"v1"', { note: 'allow dependent task to start' });
    expect(targetCompleted.statusCode).toBe(200);
    const dependentStarted = await transition(client, requireSession(admin), consumedSourceId, 'start', '"v2"', {});
    expect(dependentStarted.statusCode).toBe(200);
    const beforeConsumedRemoval = await taskFacts(database, consumedSourceId);
    const consumedRemoval = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${consumedSourceId}/dependencies/${consumedTargetId}`, headers: mutationHeaders(admin, `dependency-consumed-remove-${randomUUID()}`, '"v3"'), payload: { reason: 'already consumed' } });
    expect(consumedRemoval.statusCode).toBe(409);
    expect(await taskFacts(database, consumedSourceId)).toEqual(beforeConsumedRemoval);
  });

  it.skipIf(databaseUrl === undefined)('enforces the 100 dependency contract limit using hidden edges without advancing business facts on overflow', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const source = await createTask(client, requireSession(admin), groupA, 'dependency contract limit');
    const sourceId = stringField(source.json<JsonRecord>(), 'id');
    const hiddenTargetIds = Array.from({ length: 99 }, () => randomUUID());
    await database.query(
      `INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by)
       SELECT target_id,$1,$2,'MANUAL','LIMIT_TARGET','hidden dependency target','Asia/Shanghai','MEDIUM','TODO',0,'MANUAL_ACTION',1,$3,$3
         FROM unnest($4::uuid[]) AS target_id`,
      [organizationId, groupB, adminId, hiddenTargetIds],
    );
    await database.query(
      `INSERT INTO operations.task_dependency (organization_id,task_id,depends_on_task_id,created_by)
       SELECT $1,$2,target_id,$3 FROM unnest($4::uuid[]) AS target_id`,
      [organizationId, sourceId, adminId, hiddenTargetIds],
    );

    const atNinetyNine = await client.inject({ method: 'GET', url: `/api/v2/tasks/${sourceId}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(atNinetyNine.statusCode).toBe(200);
    expect((atNinetyNine.json<JsonRecord>().dependencies as JsonRecord[])).toHaveLength(99);
    expect((atNinetyNine.json<JsonRecord>().dependencies as JsonRecord[]).every((dependency) => dependency.visibility === 'REDACTED')).toBe(true);
    expect(atNinetyNine.json<JsonRecord>().capabilities).toContain('task.addDependency');

    const hundredthTarget = await createTask(client, requireSession(admin), groupA, 'visible hundredth dependency');
    const hundredthTargetId = stringField(hundredthTarget.json<JsonRecord>(), 'id');
    const hundredth = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(scoped, `dependency-limit-100-${randomUUID()}`, '"v1"'), payload: { dependsOnTaskId: hundredthTargetId } });
    expect(hundredth.statusCode, JSON.stringify(hundredth.json<JsonRecord>())).toBe(200);
    expect(hundredth.headers.etag).toBe('"v2"');
    expect((hundredth.json<JsonRecord>().dependencies as JsonRecord[])).toHaveLength(100);

    const atOneHundred = await client.inject({ method: 'GET', url: `/api/v2/tasks/${sourceId}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(atOneHundred.statusCode).toBe(200);
    expect(atOneHundred.json<JsonRecord>().capabilities).not.toContain('task.addDependency');
    const overflowTarget = await createTask(client, requireSession(admin), groupA, 'overflow dependency target');
    const overflowTargetId = stringField(overflowTarget.json<JsonRecord>(), 'id');
    const overflowKey = `dependency-limit-101-${randomUUID()}`;
    const beforeOverflow = await taskFacts(database, sourceId);
    const beforeOverflowVersion = await taskVersion(database, sourceId);
    const overflow = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceId}/dependencies`, headers: mutationHeaders(scoped, overflowKey, '"v2"'), payload: { dependsOnTaskId: overflowTargetId } });
    expect(overflow.statusCode).toBe(409);
    expect(overflow.json<JsonRecord>()).toMatchObject({ code: 'STATE_CONFLICT', meta: { reasonCode: 'DEPENDENCY_LIMIT_REACHED', currentState: 'TODO' } });
    expect(await taskFacts(database, sourceId)).toEqual(beforeOverflow);
    expect(await taskVersion(database, sourceId)).toBe(beforeOverflowVersion);
    expect((await database.query(`SELECT 1 FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2`, [organizationId, sourceId])).rowCount).toBe(100);
    expect((await database.query(`SELECT 1 FROM integration.idempotency_record WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id='addTaskDependencyV2' AND key_hash=$3 AND state='SUCCEEDED'`, [organizationId, scopedId, createHash('sha256').update(overflowKey).digest()])).rowCount).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('creates append-only text comments with task-version ETags, replay, scoped keyset paging and zero unauthorized writes', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'comment parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const emptyPage = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(requireSession(admin)) });
    expect(emptyPage.statusCode).toBe(200);
    expect(emptyPage.json<JsonRecord>()).toMatchObject({ data: [], page: { hasNext: false, nextCursor: null } });
    const missingCommentEtag = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-no-etag-${randomUUID()}`), payload: { body: 'first plain text' } });
    expect(missingCommentEtag.statusCode).toBe(428);
    const missingCommentCsrf = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': `task-comment-no-csrf-${randomUUID()}`, 'if-match': '"v1"' }, payload: { body: 'first plain text' } });
    expect(missingCommentCsrf.statusCode).toBe(403);
    expect(await taskFacts(database, taskId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
    const firstKey = `task-comment-first-${randomUUID()}`;
    const first = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, firstKey, '"v1"'), payload: { body: '  first plain text  ', fileIds: [] } });
    expect(first.statusCode, JSON.stringify(first.json<JsonRecord>())).toBe(201);
    expect(first.headers.etag).toBe('"v2"');
    expect(first.headers.location).toBe(`/api/v2/tasks/${taskId}/comments/${stringField(first.json<JsonRecord>(), 'id')}`);
    expect(first.json<JsonRecord>()).toMatchObject({ taskId, body: '  first plain text  ', version: 2, attachments: [] });
    const replay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, firstKey, '"v1"'), payload: { body: '  first plain text  ', fileIds: [] } });
    expect(replay.statusCode).toBe(201);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.json<JsonRecord>()).toEqual(first.json<JsonRecord>());

    const secondKey = `task-comment-second-${randomUUID()}`;
    const second = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, secondKey, '"v2"'), payload: { body: 'second plain text' } });
    expect(second.statusCode).toBe(201);
    expect(second.json<JsonRecord>()).toMatchObject({ taskId, body: 'second plain text', version: 3 });
    const commandStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': secondKey, 'x-command-operation': 'createTaskCommentV2' } });
    expect(commandStatus.statusCode).toBe(200);
    expect(commandStatus.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', resultHref: second.headers.location });
    const legacyTaskStatus = await client.inject({ method: 'GET', url: '/api/v1/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': secondKey, 'x-command-operation': 'createTaskCommentV2' } });
    expect(legacyTaskStatus.statusCode).toBe(404);
    expect(legacyTaskStatus.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
    const firstPage = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments?page[size]=1`, headers: sessionHeaders(requireSession(admin)) });
    expect(firstPage.statusCode).toBe(200);
    expect((firstPage.json<JsonRecord>().data as JsonRecord[]).map((comment) => comment.body)).toEqual(['second plain text']);
    const pageMeta = firstPage.json<JsonRecord>().page as JsonRecord;
    expect(pageMeta).toMatchObject({ hasNext: true, nextCursor: expect.any(String) });
    const cursor = stringField(pageMeta, 'nextCursor');
    const next = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments?page[size]=1&page[after]=${encodeURIComponent(cursor)}`, headers: sessionHeaders(requireSession(admin)) });
    expect(next.statusCode).toBe(200);
    expect((next.json<JsonRecord>().data as JsonRecord[]).map((comment) => comment.body)).toEqual(['  first plain text  ']);
    const invalidCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments?page[size]=1&page[after]=${encodeURIComponent(`${stringField(pageMeta, 'nextCursor')}x`)}`, headers: sessionHeaders(requireSession(admin)) });
    expect(invalidCursor.statusCode).toBe(400);
    const otherTask = await createTask(client, requireSession(admin), groupA, 'comments cursor parent binding');
    const otherTaskId = stringField(otherTask.json<JsonRecord>(), 'id');
    const crossTaskCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks/${otherTaskId}/comments?page[size]=1&page[after]=${encodeURIComponent(cursor)}`, headers: sessionHeaders(requireSession(admin)) });
    expect(crossTaskCursor.statusCode).toBe(400);
    const changedPageSizeCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments?page[size]=2&page[after]=${encodeURIComponent(cursor)}`, headers: sessionHeaders(requireSession(admin)) });
    expect(changedPageSizeCursor.statusCode).toBe(400);
    const changedActorCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments?page[size]=1&page[after]=${encodeURIComponent(cursor)}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(changedActorCursor.statusCode).toBe(400);

    const invalidWhitespace = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-whitespace-${randomUUID()}`, '"v3"'), payload: { body: ' \t  ' } });
    expect(invalidWhitespace.statusCode).toBe(400);
    const missingFile = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-files-${randomUUID()}`, '"v3"'), payload: { body: 'missing file is hidden', fileIds: [randomUUID()] } });
    expect(missingFile.statusCode).toBe(404);
    await expect(database.query(`UPDATE operations.task_comment SET body='changed' WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rejects.toMatchObject({ code: '55000' });

    const beforeDenied = await database.query<{ task_version: number; comment_count: number; activity_count: number; audit_count: number; outbox_count: number }>(
      `SELECT t.version AS task_version,(SELECT count(*)::int FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2) comment_count,(SELECT count(*)::int FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2) activity_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) outbox_count FROM operations.task t WHERE t.organization_id=$1 AND t.id=$2`,
      [organizationId, taskId],
    );
    const denied = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(editor, `task-comment-denied-${randomUUID()}`, '"v3"'), payload: { body: 'not authorized' } });
    expect(denied.statusCode).toBe(403);
    const afterDenied = await database.query(`SELECT t.version AS task_version,(SELECT count(*)::int FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2) comment_count,(SELECT count(*)::int FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2) activity_count,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) audit_count,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) outbox_count FROM operations.task t WHERE t.organization_id=$1 AND t.id=$2`, [organizationId, taskId]);
    expect(afterDenied.rows[0]).toEqual(beforeDenied.rows[0]);

    let version = 3;
    for (const body of ['a'.repeat(8192), 'b'.repeat(8193), '😀'.repeat(10_000)]) {
      const accepted = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-length-${randomUUID()}`, `"v${version}"`), payload: { body } });
      expect(accepted.statusCode, JSON.stringify(accepted.json<JsonRecord>())).toBe(201);
      version += 1;
      expect(accepted.headers.etag).toBe(`"v${version}"`);
    }
    const beforeTooLong = await taskFacts(database, taskId);
    const beforeTooLongVersion = await taskVersion(database, taskId);
    const tooLong = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-length-10001-${randomUUID()}`, `"v${version}"`), payload: { body: '😀'.repeat(10_001) } });
    expect(tooLong.statusCode).toBe(400);
    expect(await taskFacts(database, taskId)).toEqual(beforeTooLong);
    expect(await taskVersion(database, taskId)).toBe(beforeTooLongVersion);
    expect((await database.query(`SELECT count(*)::int AS comment_count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.comment_count).toBe(5);
  });

  it.skipIf(databaseUrl === undefined)('allows task.comment-only writers to create and recover their receipt, then hides it when parent scope is revoked', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const writer = requireSession(commentWriter);
    const task = await createTask(client, requireSession(admin), groupA, 'comment-only writer parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const key = `comment-only-${randomUUID()}`;
    const payload = { body: 'writer has comment permission only', fileIds: [] };
    const created = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, key, '"v1"'), payload });
    expect(created.statusCode, JSON.stringify(created.json<JsonRecord>())).toBe(201);
    const replay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, key, '"v1"'), payload });
    expect(replay.statusCode).toBe(201);
    expect(replay.headers['idempotent-replay']).toBe('true');
    const listDenied = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(writer) });
    expect(listDenied.statusCode).toBe(403);
    const status = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(writer), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
    expect(status.statusCode).toBe(200);
    expect(status.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', resultHref: created.headers.location });
    const missingStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(writer), 'idempotency-key': `missing-comment-${randomUUID()}`, 'x-command-operation': 'createTaskCommentV2' } });
    expect(missingStatus.statusCode).toBe(404);
    expect(missingStatus.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
    const beforeHiddenFacts = await taskFacts(database, taskId);
    const beforeHiddenVersion = await taskVersion(database, taskId);
    const beforeHiddenComments = (await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count;

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, commentWriterId]);
      const hiddenStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(writer), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
      expect(hiddenStatus.statusCode).toBe(404);
      expect(hiddenStatus.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      for (const field of ['commandId', 'operationId', 'state', 'httpStatus', 'resource', 'resultHref', 'authorizationResource']) expect(hiddenStatus.json<JsonRecord>()).not.toHaveProperty(field);
      expect(JSON.stringify(hiddenStatus.json<JsonRecord>())).not.toContain(taskId);
      expect(JSON.stringify(hiddenStatus.json<JsonRecord>())).not.toContain(stringField(created.json<JsonRecord>(), 'id'));
      const hiddenReplay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, key, '"v1"'), payload });
      expect(hiddenReplay.statusCode).toBe(404);
      expect(hiddenReplay.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(JSON.stringify(hiddenReplay.json<JsonRecord>())).not.toContain(taskId);
      expect(hiddenReplay.headers['idempotent-replay']).toBeUndefined();
      expect(hiddenReplay.headers['content-location']).toBeUndefined();
      expect(hiddenReplay.headers['retry-after']).toBeUndefined();

      const freshHiddenKey = `fresh-hidden-comment-${randomUUID()}`;
      const freshHiddenPayload = { body: 'hidden first attempt', fileIds: [] };
      const freshHidden = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, freshHiddenKey, '"v1"'), payload: freshHiddenPayload });
      expect(freshHidden.statusCode).toBe(404);
      expect(freshHidden.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(freshHidden.headers['idempotent-replay']).toBeUndefined();
      expect(freshHidden.headers['content-location']).toBeUndefined();
      expect(freshHidden.headers['retry-after']).toBeUndefined();
      const hiddenFailureReplay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, freshHiddenKey, '"v1"'), payload: freshHiddenPayload });
      expect(hiddenFailureReplay.statusCode).toBe(404);
      expect(hiddenFailureReplay.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(hiddenFailureReplay.headers['idempotent-replay']).toBeUndefined();
      expect(JSON.stringify(hiddenFailureReplay.json<JsonRecord>())).not.toContain('IN_PROGRESS');
      expect(await taskFacts(database, taskId)).toEqual(beforeHiddenFacts);
      expect(await taskVersion(database, taskId)).toBe(beforeHiddenVersion);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(beforeHiddenComments);
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, commentWriterId]);
    }
  });

  it.skipIf(databaseUrl === undefined)('creates authorized comment attachments atomically and returns live Files references', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'comment attachment writer parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const writerFileId = await insertTestFile(database, organizationId, commentWriterId, groupA);
    const writer = requireSession(commentWriter);
    const key = `task-comment-attachment-writer-${randomUUID()}`;
    const payload = { body: 'comment-only writer can attach an owned file', fileIds: [writerFileId] };

    const created = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, key, '"v1"'), payload });
    expect(created.statusCode, JSON.stringify(created.json<JsonRecord>())).toBe(201);
    const commentId = stringField(created.json<JsonRecord>(), 'id');
    expect(created.headers.etag).toBe('"v2"');
    expect(created.json<JsonRecord>().attachments).toEqual([taskCommentFileReference(writerFileId, 'AVAILABLE')]);

    const replay = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, key, '"v1"'), payload });
    expect(replay.statusCode).toBe(201);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.json<JsonRecord>()).toEqual(created.json<JsonRecord>());
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND resource_id=$3 AND purpose='COMMENT_ATTACHMENT'`, [organizationId, writerFileId, commentId])).rows[0]?.count).toBe(1);

    const writerList = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(writer) });
    expect(writerList.statusCode).toBe(403);
    const adminList = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(requireSession(admin)) });
    expect(adminList.statusCode).toBe(200);
    expect((adminList.json<JsonRecord>().data as JsonRecord[])[0]?.attachments).toEqual([taskCommentFileReference(writerFileId, 'AVAILABLE')]);

    const adminFileId = await insertTestFile(database, organizationId, adminId, groupA);
    const beforeDenied = await taskFacts(database, taskId);
    const beforeDeniedVersion = await taskVersion(database, taskId);
    const denied = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(writer, `task-comment-file-scope-${randomUUID()}`, '"v2"'), payload: { body: 'cannot attach a file outside FILE scope', fileIds: [adminFileId] } });
    expect(denied.statusCode).toBe(404);
    expect(denied.json<JsonRecord>()).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    expect(await taskFacts(database, taskId)).toEqual(beforeDenied);
    expect(await taskVersion(database, taskId)).toBe(beforeDeniedVersion);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(1);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, adminFileId])).rows[0]?.count).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('keeps same-file comment links independent and rechecks both live scopes for read, download, and detach', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'comment attachment live scope parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const fileId = await insertTestFile(database, organizationId, adminId, groupA);
    const first = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-file-first-${randomUUID()}`, '"v1"'), payload: { body: 'first file reference', fileIds: [fileId] } });
    expect(first.statusCode, JSON.stringify(first.json<JsonRecord>())).toBe(201);
    const firstCommentId = stringField(first.json<JsonRecord>(), 'id');
    const second = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-file-second-${randomUUID()}`, '"v2"'), payload: { body: 'second file reference', fileIds: [fileId] } });
    expect(second.statusCode, JSON.stringify(second.json<JsonRecord>())).toBe(201);
    const secondCommentId = stringField(second.json<JsonRecord>(), 'id');
    expect(second.headers.etag).toBe('"v3"');
    const otherTask = await createTask(client, requireSession(admin), groupA, 'same file different Task');
    const otherTaskId = stringField(otherTask.json<JsonRecord>(), 'id');
    const otherTaskComment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${otherTaskId}/comments`, headers: mutationHeaders(admin, `task-comment-file-other-task-${randomUUID()}`, '"v1"'), payload: { body: 'same file on another Task', fileIds: [fileId] } });
    expect(otherTaskComment.statusCode).toBe(201);
    const otherTaskCommentId = stringField(otherTaskComment.json<JsonRecord>(), 'id');
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(3);

    const scopedSession = requireSession(scoped);
    const visibleList = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(scopedSession) });
    expect(visibleList.statusCode).toBe(200);
    expect((visibleList.json<JsonRecord>().data as JsonRecord[]).map((comment) => comment.attachments)).toEqual([[taskCommentFileReference(fileId, 'AVAILABLE')], [taskCommentFileReference(fileId, 'AVAILABLE')]]);
    const independentFileRead = await client.inject({ method: 'GET', url: `/api/v2/files/${fileId}`, headers: sessionHeaders(scopedSession) });
    expect(independentFileRead.statusCode).toBe(200);
    const initialDownload = await client.inject({ method: 'POST', url: `/api/v2/files/${fileId}/download-intents`, headers: sessionHeaders(scopedSession, false) });
    expect(initialDownload.statusCode, JSON.stringify(initialDownload.json<JsonRecord>())).toBe(200);

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='FILE'`, [organizationId, scopedId]);
      const fileScopeList = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(scopedSession) });
      expect(fileScopeList.statusCode).toBe(200);
      expect((fileScopeList.json<JsonRecord>().data as JsonRecord[]).map((comment) => comment.attachments)).toEqual([[], []]);
      const fileScopeDownload = await client.inject({ method: 'POST', url: `/api/v2/files/${fileId}/download-intents`, headers: sessionHeaders(scopedSession, false) });
      expect(fileScopeDownload.statusCode).toBe(404);
      const beforeFileScopeDetach = await taskFacts(database, taskId);
      const versionBeforeFileScopeDetach = await taskVersion(database, taskId);
      const fileScopeDetach = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(scoped, `task-comment-detach-file-scope-${randomUUID()}`, '"v3"'), payload: { reason: 'FILE scope has been revoked' } });
      expect(fileScopeDetach.statusCode).toBe(404);
      expect(await taskFacts(database, taskId)).toEqual(beforeFileScopeDetach);
      expect(await taskVersion(database, taskId)).toBe(versionBeforeFileScopeDetach);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(3);
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='FILE'`, [organizationId, scopedId]);
    }

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
      const taskScopeList = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(scopedSession) });
      expect(taskScopeList.statusCode).toBe(404);
      const taskScopeFileRead = await client.inject({ method: 'GET', url: `/api/v2/files/${fileId}`, headers: sessionHeaders(scopedSession) });
      expect(taskScopeFileRead.statusCode).toBe(200);
      const taskScopeDownload = await client.inject({ method: 'POST', url: `/api/v2/files/${fileId}/download-intents`, headers: sessionHeaders(scopedSession, false) });
      expect(taskScopeDownload.statusCode).toBe(200);
      const beforeTaskScopeDetach = await taskFacts(database, taskId);
      const versionBeforeTaskScopeDetach = await taskVersion(database, taskId);
      const taskScopeDetach = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(scoped, `task-comment-detach-task-scope-${randomUUID()}`, '"v3"'), payload: { reason: 'TASK scope has been revoked' } });
      expect(taskScopeDetach.statusCode).toBe(404);
      expect(await taskFacts(database, taskId)).toEqual(beforeTaskScopeDetach);
      expect(await taskVersion(database, taskId)).toBe(versionBeforeTaskScopeDetach);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(3);
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
    }

    const wrongTask = await createTask(client, requireSession(admin), groupA, 'wrong comment parent');
    const wrongTaskId = stringField(wrongTask.json<JsonRecord>(), 'id');
    const wrongParent = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${wrongTaskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-wrong-task-${randomUUID()}`, '"v1"'), payload: { reason: 'parent mismatch' } });
    expect(wrongParent.statusCode).toBe(404);
    const missingEtag = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-no-etag-${randomUUID()}`), payload: { reason: 'missing version' } });
    expect(missingEtag.statusCode).toBe(428);
    const missingCsrf = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': `task-comment-detach-no-csrf-${randomUUID()}`, 'if-match': '"v3"' }, payload: { reason: 'missing csrf' } });
    expect(missingCsrf.statusCode).toBe(403);
    const missingReason = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-no-reason-${randomUUID()}`, '"v3"'), payload: {} });
    expect(missingReason.statusCode).toBe(400);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(3);

    const detachKey = `task-comment-detach-first-${randomUUID()}`;
    const factsBeforeDetach = await taskFacts(database, taskId);
    const detached = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, detachKey, '"v3"'), payload: { reason: 'remove only this comment link' } });
    expect(detached.statusCode, JSON.stringify(detached.json<JsonRecord>())).toBe(200);
    expect(detached.headers.etag).toBe('"v4"');
    expect(detached.json<JsonRecord>()).toMatchObject({ id: firstCommentId, taskId, version: 4, attachments: [] });
    const detachReplay = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${firstCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, detachKey, '"v3"'), payload: { reason: 'remove only this comment link' } });
    expect(detachReplay.statusCode).toBe(200);
    expect(detachReplay.headers['idempotent-replay']).toBe('true');
    expect(detachReplay.json<JsonRecord>()).toEqual(detached.json<JsonRecord>());
    expect(await taskVersion(database, taskId)).toBe(4);
    expect(await taskFacts(database, taskId)).toEqual({ task: factsBeforeDetach.task, activity: factsBeforeDetach.activity + 1, audit: factsBeforeDetach.audit + 1, outbox: factsBeforeDetach.outbox + 1 });
    expect((await database.query<{ resource_id: string }>(`SELECT resource_id FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT' ORDER BY resource_id`, [organizationId, fileId])).rows.map((row) => row.resource_id).sort()).toEqual([otherTaskCommentId, secondCommentId].sort());
    const remainingComments = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(scopedSession) });
    expect(remainingComments.statusCode).toBe(200);
    const remainingRows = remainingComments.json<JsonRecord>().data as JsonRecord[];
    expect(remainingRows.find((comment) => comment.id === firstCommentId)?.attachments).toEqual([]);
    expect(remainingRows.find((comment) => comment.id === secondCommentId)?.attachments).toEqual([taskCommentFileReference(fileId, 'AVAILABLE')]);

    const detachedSecond = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${secondCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-second-${randomUUID()}`, '"v4"'), payload: { reason: 'remove remaining comment link' } });
    expect(detachedSecond.statusCode).toBe(200);
    expect(detachedSecond.headers.etag).toBe('"v5"');
    expect((await database.query<{ resource_id: string }>(`SELECT resource_id FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows).toEqual([{ resource_id: otherTaskCommentId }]);
    const otherTaskCommentsBeforeDetach = await client.inject({ method: 'GET', url: `/api/v2/tasks/${otherTaskId}/comments`, headers: sessionHeaders(scopedSession) });
    expect(otherTaskCommentsBeforeDetach.json<JsonRecord>().data).toMatchObject([{ id: otherTaskCommentId, attachments: [taskCommentFileReference(fileId, 'AVAILABLE')] }]);
    const finalDetach = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${otherTaskId}/comments/${otherTaskCommentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-other-task-${randomUUID()}`, '"v2"'), payload: { reason: 'remove final Task association' } });
    expect(finalDetach.statusCode).toBe(200);
    expect(finalDetach.headers.etag).toBe('"v3"');
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(0);
    const detachedDownload = await client.inject({ method: 'POST', url: `/api/v2/files/${fileId}/download-intents`, headers: sessionHeaders(scopedSession, false) });
    expect(detachedDownload.statusCode).toBe(200);
    const directReadAfterFinalDetach = await client.inject({ method: 'GET', url: `/api/v2/files/${fileId}`, headers: sessionHeaders(scopedSession) });
    expect(directReadAfterFinalDetach.statusCode).toBe(200);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_object WHERE organization_id=$1 AND id=$2`, [organizationId, fileId])).rows[0]?.count).toBe(1);
  });

  it.skipIf(databaseUrl === undefined)('rejects stale ETags and serializes concurrent attachment detach writes', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'concurrent attachment detach');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const fileId = await insertTestFile(database, organizationId, adminId, groupA);
    const created = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-detach-race-create-${randomUUID()}`, '"v1"'), payload: { body: 'race target', fileIds: [fileId] } });
    expect(created.statusCode).toBe(201);
    const commentId = stringField(created.json<JsonRecord>(), 'id');
    const beforeStaleDetach = await taskFacts(database, taskId);
    const stale = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${commentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-stale-${randomUUID()}`, '"v1"'), payload: { reason: 'stale version must not detach' } });
    expect(stale.statusCode).toBe(412);
    expect(await taskFacts(database, taskId)).toEqual(beforeStaleDetach);
    expect(await taskVersion(database, taskId)).toBe(2);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(1);

    const factsBeforeRace = await taskFacts(database, taskId);
    const [first, second] = await Promise.all([
      client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${commentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-race-a-${randomUUID()}`, '"v2"'), payload: { reason: 'concurrent detach A' } }),
      client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${commentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-detach-race-b-${randomUUID()}`, '"v2"'), payload: { reason: 'concurrent detach B' } }),
    ]);
    expect([first.statusCode, second.statusCode].filter((status) => status === 200)).toHaveLength(1);
    expect([first.statusCode, second.statusCode].filter((status) => status === 412)).toHaveLength(1);
    expect(await taskVersion(database, taskId)).toBe(3);
    expect(await taskFacts(database, taskId)).toEqual({ task: factsBeforeRace.task, activity: factsBeforeRace.activity + 1, audit: factsBeforeRace.audit + 1, outbox: factsBeforeRace.outbox + 1 });
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('hides FILE_NOT_READY receipts after either live FILE or TASK access is revoked', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'failed attachment receipt scope');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const fileId = await insertTestFile(database, organizationId, scopedId, groupA, 'SCANNING');
    const key = `task-comment-not-ready-${randomUUID()}`;
    const request = { method: 'POST' as const, url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, key, '"v1"'), payload: { body: 'failed attachment reference', fileIds: [fileId] } };
    const originalFailure = await client.inject(request);
    expect(originalFailure.statusCode).toBe(409);
    expect(originalFailure.json<JsonRecord>()).toMatchObject({ code: 'FILE_NOT_READY', meta: { fileId, state: 'SCANNING', statusHref: `/api/v2/files/${fileId}` } });
    const factsBefore = await taskFacts(database, taskId);
    const originalTaskVersion = await taskVersion(database, taskId);

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='FILE'`, [organizationId, adminId]);
      const hiddenStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
      const hiddenReplay = await client.inject(request);
      for (const hidden of [hiddenStatus, hiddenReplay]) {
        expect(hidden.statusCode).toBe(404);
        for (const field of ['fileId', 'state', 'statusHref', 'problem', 'resource', 'resultHref']) expect(hidden.json<JsonRecord>()).not.toHaveProperty(field);
      }
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='FILE'`, [organizationId, adminId]);
    }

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, adminId]);
      const hiddenStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
      const hiddenReplay = await client.inject(request);
      for (const hidden of [hiddenStatus, hiddenReplay]) {
        expect(hidden.statusCode).toBe(404);
        for (const field of ['fileId', 'state', 'statusHref', 'problem', 'resource', 'resultHref']) expect(hidden.json<JsonRecord>()).not.toHaveProperty(field);
      }
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, adminId]);
    }
    expect(await taskFacts(database, taskId)).toEqual(factsBefore);
    expect(await taskVersion(database, taskId)).toBe(originalTaskVersion);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(0);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('returns an authorized FILE_NOT_READY command status with its problem metadata', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'visible failed attachment receipt');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const fileId = await insertTestFile(database, organizationId, scopedId, groupA, 'SCANNING');
    const key = `task-comment-visible-not-ready-${randomUUID()}`;
    const request = { method: 'POST' as const, url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, key, '"v1"'), payload: { body: 'visible failed attachment reference', fileIds: [fileId] } };
    expect((await client.inject(request)).statusCode).toBe(409);
    const factsBeforeReplay = await taskFacts(database, taskId);
    const versionBeforeReplay = await taskVersion(database, taskId);
    const replay = await client.inject(request);
    expect(replay.statusCode).toBe(409);
    expect(replay.json<JsonRecord>()).toMatchObject({ code: 'FILE_NOT_READY', meta: { fileId, state: 'SCANNING', statusHref: `/api/v2/files/${fileId}` } });
    const visibleStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
    expect(visibleStatus.statusCode, JSON.stringify(visibleStatus.json<JsonRecord>())).toBe(200);
    expect(visibleStatus.json<JsonRecord>()).toMatchObject({ state: 'FAILED', problem: { code: 'FILE_NOT_READY', meta: { fileId, state: 'SCANNING', statusHref: `/api/v2/files/${fileId}` } } });
    expect(await taskFacts(database, taskId)).toEqual(factsBeforeReplay);
    expect(await taskVersion(database, taskId)).toBe(versionBeforeReplay);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(0);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('hides attachment receipts and writes for an empty TASK GROUP_SET while preserving plain-comment and missing-permission semantics', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'empty TASK scope attachment hiding');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const unavailableFileId = await insertTestFile(database, organizationId, adminId, groupA, 'SCANNING');
    const key = `empty-task-scope-failed-attachment-${randomUUID()}`;
    const failedRequest = { method: 'POST' as const, url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(scoped, key, '"v1"'), payload: { body: 'failed attachment must be hidden', fileIds: [unavailableFileId] } };
    const originalFailure = await client.inject(failedRequest);
    expect(originalFailure.statusCode).toBe(409);
    expect(originalFailure.json<JsonRecord>()).toMatchObject({ code: 'FILE_NOT_READY', meta: { fileId: unavailableFileId } });

    const linkedFileId = await insertTestFile(database, organizationId, adminId, groupA);
    const linkedComment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `empty-task-scope-detach-fixture-${randomUUID()}`, '"v1"'), payload: { body: 'existing attachment for detach', fileIds: [linkedFileId] } });
    expect(linkedComment.statusCode).toBe(201);
    const linkedCommentId = stringField(linkedComment.json<JsonRecord>(), 'id');
    const factsBefore = await taskFacts(database, taskId);
    const versionBefore = await taskVersion(database, taskId);
    const commentsBefore = (await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count;
    const linksBefore = (await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND resource_type='TASK' AND resource_id IN (SELECT id FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2) AND purpose='COMMENT_ATTACHMENT'`, [organizationId, taskId])).rows[0]?.count;

    try {
      await database.query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK')`, [organizationId, scopedId]);
      await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);

      const hiddenStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(scoped)), 'idempotency-key': key, 'x-command-operation': 'createTaskCommentV2' } });
      const hiddenReplay = await client.inject(failedRequest);
      const hiddenFreshAttachment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(scoped, `empty-task-scope-fresh-${randomUUID()}`, `"v${versionBefore}"`), payload: { body: 'new attachment must be hidden', fileIds: [linkedFileId] } });
      const hiddenDetach = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${linkedCommentId}/attachments/${linkedFileId}`, headers: mutationHeaders(scoped, `empty-task-scope-detach-${randomUUID()}`, `"v${versionBefore}"`), payload: { reason: 'scope has no groups' } });
      const plainTextComment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(scoped, `empty-task-scope-plain-${randomUUID()}`, `"v${versionBefore}"`), payload: { body: 'plain text keeps its existing permission response' } });
      const missingPermissionAttachment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(editor, `empty-task-scope-no-permission-${randomUUID()}`, `"v${versionBefore}"`), payload: { body: 'permission is still required', fileIds: [linkedFileId] } });

      for (const [label, hidden] of [['status GET', hiddenStatus], ['original-key POST replay', hiddenReplay], ['fresh attachment POST', hiddenFreshAttachment], ['detach', hiddenDetach]] as const) {
        expect(hidden.statusCode, `${label}: ${JSON.stringify(hidden.json<JsonRecord>())}`).toBe(404);
        for (const field of ['fileId', 'state', 'statusHref', 'problem', 'resource', 'resultHref']) expect(hidden.json<JsonRecord>()).not.toHaveProperty(field);
        expect(JSON.stringify(hidden.json<JsonRecord>())).not.toContain(unavailableFileId);
        expect(JSON.stringify(hidden.json<JsonRecord>())).not.toContain(linkedFileId);
      }
      expect(hiddenReplay.headers['idempotent-replay']).toBeUndefined();
      expect(hiddenReplay.headers['content-location']).toBeUndefined();
      expect(hiddenFreshAttachment.headers['idempotent-replay']).toBeUndefined();
      expect(hiddenDetach.headers['idempotent-replay']).toBeUndefined();
      expect(plainTextComment.statusCode).toBe(403);
      expect(missingPermissionAttachment.statusCode).toBe(403);
      expect(await taskFacts(database, taskId)).toEqual(factsBefore);
      expect(await taskVersion(database, taskId)).toBe(versionBefore);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(commentsBefore);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND resource_type='TASK' AND resource_id IN (SELECT id FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2) AND purpose='COMMENT_ATTACHMENT'`, [organizationId, taskId])).rows[0]?.count).toBe(linksBefore);
    } finally {
      await database.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$3 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$2 AND s.resource_type='TASK' ON CONFLICT DO NOTHING`, [organizationId, scopedId, groupA]);
      await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
    }
  });

  it.skipIf(databaseUrl === undefined)('keeps comment attachment details and capability aligned to one read snapshot during detach', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'comment attachment snapshot');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const fileId = await insertTestFile(database, organizationId, adminId, groupA);
    const created = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-snapshot-${randomUUID()}`, '"v1"'), payload: { body: 'snapshot target', fileIds: [fileId] } });
    expect(created.statusCode).toBe(201);
    const commentId = stringField(created.json<JsonRecord>(), 'id');
    if (app === undefined) throw new Error('Integration app was not created.');
    const service = app.get(TasksService) as unknown as {
      projectCommentAttachments: (principal: AuthorizationPrincipal, comments: readonly unknown[], executor: pg.Pool | pg.PoolClient, taskPermission: 'task.read' | 'task.comment') => Promise<unknown[]>;
    };
    const originalProjection = service.projectCommentAttachments.bind(service);
    let detached = false;
    service.projectCommentAttachments = async (principal, comments, executor, taskPermission) => {
      if (!detached) {
        detached = true;
        const response = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${commentId}/attachments/${fileId}`, headers: mutationHeaders(admin, `task-comment-snapshot-detach-${randomUUID()}`, '"v2"'), payload: { reason: 'commit between page read and attachment projection' } });
        expect(response.statusCode, JSON.stringify(response.json<JsonRecord>())).toBe(200);
        expect(response.headers.etag).toBe('"v3"');
      }
      return originalProjection(principal, comments, executor, taskPermission);
    };

    try {
      const snapshotPage = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(requireSession(admin)) });
      expect(snapshotPage.statusCode).toBe(200);
      expect(snapshotPage.json<JsonRecord>().data).toMatchObject([{ id: commentId, version: 2, attachments: [taskCommentFileReference(fileId, 'AVAILABLE')] }]);
      const committedPage = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/comments`, headers: sessionHeaders(requireSession(admin)) });
      expect(committedPage.statusCode).toBe(200);
      expect(committedPage.json<JsonRecord>().data).toMatchObject([{ id: commentId, version: 3, attachments: [] }]);
    } finally {
      service.projectCommentAttachments = originalProjection;
    }
  });

  it.skipIf(databaseUrl === undefined)('omits detach capability without file.read permission or a usable FILE scope', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'detach capability FILE gate');
    const taskId = stringField(task.json<JsonRecord>(), 'id');

    try {
      await database.query(`DELETE FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='FILE'`, [organizationId, adminId]);
      const noFileScope = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
      expect(noFileScope.statusCode).toBe(200);
      expect((noFileScope.json<JsonRecord>().capabilities as string[])).toContain('task.comment');
      expect((noFileScope.json<JsonRecord>().capabilities as string[])).not.toContain('task.detachCommentAttachment');
    } finally {
      await database.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ('00000000-0000-4000-8000-000000001758',$1,$2,'FILE','ALL_ORG') ON CONFLICT (organization_id,user_id,resource_type) DO UPDATE SET scope_type='ALL_ORG',version=iam.user_data_scope.version+1`, [organizationId, adminId]);
    }

    try {
      await database.query(`DELETE FROM iam.role_permission WHERE role_id='00000000-0000-4000-8000-000000001720' AND permission_id=(SELECT id FROM iam.permission WHERE code='file.read')`);
      const noFilePermission = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
      expect(noFilePermission.statusCode).toBe(200);
      expect((noFilePermission.json<JsonRecord>().capabilities as string[])).toContain('task.comment');
      expect((noFilePermission.json<JsonRecord>().capabilities as string[])).not.toContain('task.detachCommentAttachment');
    } finally {
      await database.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT '00000000-0000-4000-8000-000000001720',id FROM iam.permission WHERE code='file.read' ON CONFLICT DO NOTHING`);
    }
  });

  it.skipIf(databaseUrl === undefined)('rejects unavailable and cross-organization comment files without partial writes', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'comment attachment validation parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const unavailableFileId = await insertTestFile(database, organizationId, adminId, groupA, 'SCANNING');
    const otherOrgFileId = await insertTestFile(database, otherOrganizationId, otherOrgUserId, otherGroup);

    for (const [fileId, expectedStatus, expectedCode] of [[unavailableFileId, 409, 'FILE_NOT_READY'], [otherOrgFileId, 404, 'RESOURCE_NOT_FOUND']] as const) {
      const before = await taskFacts(database, taskId);
      const beforeVersion = await taskVersion(database, taskId);
      const response = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-invalid-file-${randomUUID()}`, `"v${beforeVersion}"`), payload: { body: 'failed link must roll back', fileIds: [fileId] } });
      expect(response.statusCode, JSON.stringify(response.json<JsonRecord>())).toBe(expectedStatus);
      expect(response.json<JsonRecord>()).toMatchObject({ code: expectedCode });
      expect(await taskFacts(database, taskId)).toEqual(before);
      expect(await taskVersion(database, taskId)).toBe(beforeVersion);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(0);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, fileId])).rows[0]?.count).toBe(0);
    }

    const availableFileId = await insertTestFile(database, organizationId, adminId, groupA);
    const beforeMixed = await taskFacts(database, taskId);
    const mixed = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-mixed-file-failure-${randomUUID()}`, '"v1"'), payload: { body: 'all file links roll back together', fileIds: [availableFileId, unavailableFileId] } });
    expect(mixed.statusCode).toBe(409);
    expect(mixed.json<JsonRecord>()).toMatchObject({ code: 'FILE_NOT_READY', meta: { fileId: unavailableFileId, state: 'SCANNING' } });
    expect(await taskFacts(database, taskId)).toEqual(beforeMixed);
    expect(await taskVersion(database, taskId)).toBe(1);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_comment WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(0);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=ANY($2::uuid[]) AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, [availableFileId, unavailableFileId]])).rows[0]?.count).toBe(0);

    const validComment = await client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/comments`, headers: mutationHeaders(admin, `task-comment-cross-org-detach-parent-${randomUUID()}`, '"v1"'), payload: { body: 'valid Task comment for cross-organization detach check' } });
    expect(validComment.statusCode).toBe(201);
    const commentId = stringField(validComment.json<JsonRecord>(), 'id');
    const beforeCrossOrgDetach = await taskFacts(database, taskId);
    const crossOrgDetach = await client.inject({ method: 'DELETE', url: `/api/v2/tasks/${taskId}/comments/${commentId}/attachments/${otherOrgFileId}`, headers: mutationHeaders(admin, `task-comment-cross-org-detach-${randomUUID()}`, '"v2"'), payload: { reason: 'cross-organization file cannot be detached' } });
    expect(crossOrgDetach.statusCode).toBe(404);
    expect(await taskFacts(database, taskId)).toEqual(beforeCrossOrgDetach);
    expect(await taskVersion(database, taskId)).toBe(2);
    expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM files.file_link WHERE organization_id=$1 AND file_id=$2 AND resource_type='TASK' AND purpose='COMMENT_ATTACHMENT'`, [organizationId, availableFileId])).rows[0]?.count).toBe(0);
  });

  it.skipIf(databaseUrl === undefined)('authorizes pending command status and duplicate 202 against the current parent TASK scope', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const task = await createTask(client, requireSession(admin), groupA, 'pending dependency parent');
    const taskId = stringField(task.json<JsonRecord>(), 'id');
    const target = await createTask(client, requireSession(admin), groupA, 'pending dependency target');
    const body = { dependsOnTaskId: stringField(target.json<JsonRecord>(), 'id') };
    const key = `pending-dependency-${randomUUID()}`;
    const path = `/api/v2/tasks/${taskId}/dependencies`;
    await insertInProgressIdempotency(requirePool(pool), adminId, organizationId, 'addTaskDependencyV2', key, body, false, { path, ifMatch: '"v1"', resourceId: taskId });

    const authorizedStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': key, 'x-command-operation': 'addTaskDependencyV2' } });
    expect(authorizedStatus.statusCode).toBe(200);
    expect(authorizedStatus.json<JsonRecord>()).toMatchObject({ state: 'IN_PROGRESS', resource: null });
    expect(authorizedStatus.json<JsonRecord>()).not.toHaveProperty('authorizationResource');
    const missingStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': `missing-pending-${randomUUID()}`, 'x-command-operation': 'addTaskDependencyV2' } });
    expect(missingStatus.statusCode).toBe(404);
    expect(missingStatus.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
    const pendingDuplicate = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, key, '"v1"'), payload: body });
    expect(pendingDuplicate.statusCode).toBe(202);
    expect(pendingDuplicate.json<JsonRecord>()).toMatchObject({ state: 'IN_PROGRESS', resource: null });
    expect(pendingDuplicate.json<JsonRecord>()).not.toHaveProperty('authorizationResource');
    const conflictingBody = { dependsOnTaskId: randomUUID() };
    const authorizedConflict = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, key, '"v1"'), payload: conflictingBody });
    expect(authorizedConflict.statusCode).toBe(409);
    expect(authorizedConflict.json<JsonRecord>()).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    const beforeHiddenFacts = await taskFacts(database, taskId);
    const beforeHiddenVersion = await taskVersion(database, taskId);
    const beforeHiddenEdges = (await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count;

    try {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, adminId]);
      const hiddenStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(requireSession(admin)), 'idempotency-key': key, 'x-command-operation': 'addTaskDependencyV2' } });
      expect(hiddenStatus.statusCode).toBe(404);
      expect(JSON.stringify(hiddenStatus.json<JsonRecord>())).not.toContain(taskId);
      expect(JSON.stringify(hiddenStatus.json<JsonRecord>())).not.toContain('IN_PROGRESS');
      const hiddenDuplicate = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, key, '"v1"'), payload: body });
      expect(hiddenDuplicate.statusCode).toBe(404);
      expect(hiddenDuplicate.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(JSON.stringify(hiddenDuplicate.json<JsonRecord>())).not.toContain(taskId);
      expect(JSON.stringify(hiddenDuplicate.json<JsonRecord>())).not.toContain('IN_PROGRESS');
      for (const field of ['commandId', 'operationId', 'state', 'httpStatus', 'resource', 'resultHref', 'authorizationResource']) expect(hiddenDuplicate.json<JsonRecord>()).not.toHaveProperty(field);
      expect(hiddenDuplicate.headers['content-location']).toBeUndefined();
      expect(hiddenDuplicate.headers['retry-after']).toBeUndefined();
      const hiddenConflict = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, key, '"v1"'), payload: { dependsOnTaskId: randomUUID() } });
      expect(hiddenConflict.statusCode).toBe(404);
      expect(hiddenConflict.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(JSON.stringify(hiddenConflict.json<JsonRecord>())).not.toContain(taskId);
      expect(JSON.stringify(hiddenConflict.json<JsonRecord>())).not.toContain('IN_PROGRESS');
      expect(hiddenConflict.headers['idempotent-replay']).toBeUndefined();

      const freshHiddenKey = `fresh-hidden-dependency-${randomUUID()}`;
      const freshHidden = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, freshHiddenKey, '"v1"'), payload: body });
      expect(freshHidden.statusCode).toBe(404);
      expect(freshHidden.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(freshHidden.headers['idempotent-replay']).toBeUndefined();
      expect(freshHidden.headers['content-location']).toBeUndefined();
      expect(freshHidden.headers['retry-after']).toBeUndefined();
      const hiddenFailureReplay = await client.inject({ method: 'POST', url: path, headers: mutationHeaders(admin, freshHiddenKey, '"v1"'), payload: body });
      expect(hiddenFailureReplay.statusCode).toBe(404);
      expect(hiddenFailureReplay.json<JsonRecord>()).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      expect(hiddenFailureReplay.headers['idempotent-replay']).toBeUndefined();
      expect(await taskFacts(database, taskId)).toEqual(beforeHiddenFacts);
      expect(await taskVersion(database, taskId)).toBe(beforeHiddenVersion);
      expect((await database.query<{ count: number }>(`SELECT count(*)::int AS count FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2`, [organizationId, taskId])).rows[0]?.count).toBe(beforeHiddenEdges);
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, adminId]);
    }
  });

  it.skipIf(databaseUrl === undefined)('serves only the scoped organization user list with nullable email and keyset pagination', async () => {
    const client = requireState(http, admin, pool);
    const first = await client.inject({
      method: 'GET',
      url: `/api/v2/organizations/${organizationId}/users?page[size]=2`,
      headers: sessionHeaders(requireSession(admin)),
    });
    expect(first.statusCode, JSON.stringify(first.json<JsonRecord>())).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    const firstBody = first.json<JsonRecord>();
    const firstRows = firstBody.data as JsonRecord[];
    expect(firstRows).toHaveLength(2);
    expect(firstRows.every((row) => row.email === null)).toBe(true);
    expect(firstBody.page).toMatchObject({ hasNext: true, nextCursor: expect.any(String) });

    const cursor = stringField(firstBody.page as JsonRecord, 'nextCursor');
    const second = await client.inject({
      method: 'GET',
      url: `/api/v2/organizations/${organizationId}/users?page[size]=2&page[after]=${encodeURIComponent(cursor)}`,
      headers: sessionHeaders(requireSession(admin)),
    });
    expect(second.statusCode, JSON.stringify(second.json<JsonRecord>())).toBe(200);
    const secondRows = second.json<JsonRecord>().data as JsonRecord[];
    expect(secondRows).toHaveLength(2);
    expect(secondRows.every((row) => row.email === null)).toBe(true);
    expect(secondRows.some((row) => firstRows.some((firstRow) => firstRow.id === row.id))).toBe(false);

    const database = requirePool(pool);
    await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER'`, [organizationId, scopedId]);
    await database.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$3 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$2 AND s.resource_type='USER' ON CONFLICT DO NOTHING`, [organizationId, scopedId, groupA]);
    try {
      const groupScoped = await client.inject({
        method: 'GET',
        url: `/api/v2/organizations/${organizationId}/users?page[size]=20`,
        headers: sessionHeaders(requireSession(scoped)),
      });
      expect(groupScoped.statusCode, JSON.stringify(groupScoped.json<JsonRecord>())).toBe(200);
      const groupScopedRows = groupScoped.json<JsonRecord>().data as JsonRecord[];
      expect(groupScopedRows.length).toBeGreaterThan(0);
      const groupUsers = await database.query<{ id: string }>(`SELECT DISTINCT membership.user_id::text AS id FROM org.membership membership JOIN iam.user_account account ON account.organization_id=membership.organization_id AND account.id=membership.user_id WHERE membership.organization_id=$1 AND membership.business_group_id=$2 AND membership.status='ACTIVE' AND membership.valid_from <= now() AND (membership.valid_to IS NULL OR membership.valid_to > now()) AND account.status='ACTIVE' ORDER BY membership.user_id::text`, [organizationId, groupA]);
      expect(groupScopedRows.map((row) => stringField(row, 'id')).sort()).toEqual(groupUsers.rows.map((row) => row.id).sort());
      expect(groupScopedRows.every((row) => {
        const groups = row.groups as JsonRecord[];
        return groups.length > 0 && groups.every((group) => group.visibility === 'REDACTED' && group.id === null && group.label === null);
      })).toBe(true);

      await database.query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER')`, [organizationId, scopedId]);
      await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER'`, [organizationId, scopedId]);
      const ownScoped = await client.inject({
        method: 'GET',
        url: `/api/v2/organizations/${organizationId}/users?page[size]=20`,
        headers: sessionHeaders(requireSession(scoped)),
      });
      expect(ownScoped.statusCode, JSON.stringify(ownScoped.json<JsonRecord>())).toBe(200);
      expect((ownScoped.json<JsonRecord>().data as JsonRecord[]).map((row) => row.id)).toEqual([scopedId]);

      await database.query(`DELETE FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER'`, [organizationId, adminId]);
      try {
        const noUserScope = await client.inject({ method: 'GET', url: `/api/v2/organizations/${organizationId}/users`, headers: sessionHeaders(requireSession(admin)) });
        expect(noUserScope.statusCode).toBe(403);
      } finally {
        await database.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'USER','ALL_ORG') ON CONFLICT (organization_id,user_id,resource_type) DO NOTHING`, ['00000000-0000-4000-8000-000000001755', organizationId, adminId]);
      }

      const denied = await client.inject({ method: 'GET', url: `/api/v2/organizations/${organizationId}/users`, headers: sessionHeaders(requireSession(editor)) });
      expect(denied.statusCode).toBe(403);
      const hiddenOrganization = await client.inject({ method: 'GET', url: `/api/v2/organizations/${otherOrganizationId}/users`, headers: sessionHeaders(requireSession(admin)) });
      expect(hiddenOrganization.statusCode).toBe(404);
    } finally {
      await database.query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER')`, [organizationId, scopedId]);
      await database.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='USER'`, [organizationId, scopedId]);
    }
  });

  it.skipIf(databaseUrl === undefined)('returns the first OWN reassignment receipt and hides later reads and replay after scope loss', async () => {
    const client = requireState(http, scoped, pool);
    const database = requirePool(pool);
    const { assigned: taskId } = await seedOwnTasks(database);
    await database.query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK')`, [organizationId, scopedId]);
    await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
    const key = `own-reassign-${randomUUID()}`;
    const request = {
      method: 'POST' as const,
      url: `/api/v2/tasks/${taskId}/reassign`,
      headers: mutationHeaders(scoped, key, '"v1"'),
      payload: { assigneeUserId: adminId, reason: 'transfer outside own scope' },
    };
    try {
      const first = await client.inject(request);
      expect(first.statusCode, JSON.stringify(first.json<JsonRecord>())).toBe(200);
      expect(first.headers.etag).toBe('"v2"');
      expect(first.json<JsonRecord>()).toMatchObject({ id: taskId, version: 2, capabilities: [], allowedTransitions: [] });
      expect(await taskFacts(database, taskId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
      expect(await taskVersion(database, taskId)).toBe(2);
      const idempotencyAfterWrite = await reassignmentIdempotencyEvidence(database, scopedId, key);
      expect(idempotencyAfterWrite).toHaveLength(1);
      expect(idempotencyAfterWrite[0]).toMatchObject({ state: 'SUCCEEDED', httpStatus: 200, resourceType: 'TASK', resourceId: taskId, resourceVersion: 2, resourceHref: `/api/v2/tasks/${taskId}` });

      const hiddenRead = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(scoped)) });
      expect(hiddenRead.statusCode).toBe(404);
      const hiddenActivity = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/activity?page[size]=20`, headers: sessionHeaders(requireSession(scoped)) });
      expect(hiddenActivity.statusCode).toBe(404);
      const hiddenReplay = await client.inject(request);
      expect(hiddenReplay.statusCode).toBe(404);
      const hiddenCommandStatus = await client.inject({
        method: 'GET',
        url: '/api/v2/commands/status',
        headers: { ...sessionHeaders(requireSession(scoped)), 'idempotency-key': key, 'x-command-operation': 'reassignTaskV2' },
      });
      expect(hiddenCommandStatus.statusCode).toBe(404);
      expect(hiddenCommandStatus.json<JsonRecord>()).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
      for (const field of ['commandId', 'operationId', 'state', 'httpStatus', 'resource', 'resultHref']) expect(hiddenCommandStatus.json<JsonRecord>()).not.toHaveProperty(field);
      expect(await taskFacts(database, taskId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
      expect(await taskVersion(database, taskId)).toBe(2);
      expect(await reassignmentIdempotencyEvidence(database, scopedId, key)).toEqual(idempotencyAfterWrite);

      const newAssigneeRead = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
      expect(newAssigneeRead.statusCode).toBe(200);
      expect(newAssigneeRead.json<JsonRecord>()).toMatchObject({ id: taskId, version: 2, assignee: { visibility: 'VISIBLE', id: adminId } });
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
      await database.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$3 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$2 AND s.resource_type='TASK' ON CONFLICT DO NOTHING`, [organizationId, scopedId, groupA]);
    }
  });

  it.skipIf(databaseUrl === undefined)('replays a reassignment receipt while the actor remains in scope without repeating writes', async () => {
    const client = requireState(http, scoped, pool);
    const database = requirePool(pool);
    const { assigned: taskId } = await seedOwnTasks(database);
    const key = `visible-reassign-${randomUUID()}`;
    const request = {
      method: 'POST' as const,
      url: `/api/v2/tasks/${taskId}/reassign`,
      headers: mutationHeaders(scoped, key, '"v1"'),
      payload: { assigneeUserId: adminId, reason: 'transfer within visible group' },
    };
    const first = await client.inject(request);
    expect(first.statusCode, JSON.stringify(first.json<JsonRecord>())).toBe(200);
    expect(first.headers.etag).toBe('"v2"');
    const factsAfterWrite = await taskFacts(database, taskId);
    expect(factsAfterWrite).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
    expect(await taskVersion(database, taskId)).toBe(2);
    const idempotencyAfterWrite = await reassignmentIdempotencyEvidence(database, scopedId, key);
    expect(idempotencyAfterWrite).toHaveLength(1);
    expect(idempotencyAfterWrite[0]).toMatchObject({ state: 'SUCCEEDED', httpStatus: 200, resourceType: 'TASK', resourceId: taskId, resourceVersion: 2, resourceHref: `/api/v2/tasks/${taskId}` });
    const visibleCommandStatus = await client.inject({
      method: 'GET',
      url: '/api/v2/commands/status',
      headers: { ...sessionHeaders(requireSession(scoped)), 'idempotency-key': key, 'x-command-operation': 'reassignTaskV2' },
    });
    expect(visibleCommandStatus.statusCode).toBe(200);
    expect(visibleCommandStatus.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', operationId: 'reassignTaskV2', httpStatus: 200 });

    const replay = await client.inject(request);
    expect(replay.statusCode).toBe(200);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.headers.etag).toBe('"v2"');
    expect(replay.json<JsonRecord>()).toEqual(first.json<JsonRecord>());
    expect(await taskFacts(database, taskId)).toEqual(factsAfterWrite);
    expect(await taskVersion(database, taskId)).toBe(2);
    expect(await reassignmentIdempotencyEvidence(database, scopedId, key)).toEqual(idempotencyAfterWrite);
  });

  it.skipIf(databaseUrl === undefined)('returns local Tasks CSRF and precondition statuses for missing safety headers', async () => {
    const client = requireState(http, admin, pool);
    const session = requireSession(admin);
    const database = requirePool(pool);
    const created = await createTask(client, session, groupA, 'missing safety header checks');
    expect(created.statusCode).toBe(201);
    const taskId = stringField(created.json<JsonRecord>(), 'id');
    const payload = { assigneeUserId: scopedId, reason: 'safety header check' };
    const before = await taskFacts(database, taskId);
    const withoutCsrf = await client.inject({
      method: 'POST', url: `/api/v2/tasks/${taskId}/reassign`,
      headers: { cookie: session.cookie, 'idempotency-key': `missing-csrf-${randomUUID()}`, 'if-match': '"v1"' }, payload,
    });
    const withoutIdempotency = await client.inject({
      method: 'POST', url: `/api/v2/tasks/${taskId}/reassign`,
      headers: { cookie: session.cookie, 'x-csrf-token': session.csrf, 'if-match': '"v1"' }, payload,
    });
    const withoutIfMatch = await client.inject({
      method: 'POST', url: `/api/v2/tasks/${taskId}/reassign`,
      headers: { cookie: session.cookie, 'x-csrf-token': session.csrf, 'idempotency-key': `missing-if-match-${randomUUID()}` }, payload,
    });

    expect(withoutCsrf.statusCode).toBe(403);
    expect(withoutCsrf.json<JsonRecord>()).toMatchObject({ code: 'CSRF_FAILED', status: 403 });
    expect(withoutIdempotency.statusCode).toBe(428);
    expect(withoutIdempotency.json<JsonRecord>()).toMatchObject({ code: 'PRECONDITION_REQUIRED', status: 428 });
    expect(withoutIfMatch.statusCode).toBe(428);
    expect(withoutIfMatch.json<JsonRecord>()).toMatchObject({ code: 'PRECONDITION_REQUIRED', status: 428 });
    expect(await taskFacts(database, taskId)).toEqual(before);
    expect(await taskVersion(database, taskId)).toBe(1);
  });

  it.skipIf(databaseUrl === undefined)('rejects invalid reassignment targets and guards without changing task facts', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const invalidTargets = [
      { label: 'missing user', userId: randomUUID() },
      { label: 'another organization', userId: otherOrgUserId },
      { label: 'wrong task group', userId: wrongGroupUserId },
      { label: 'future membership', userId: futureUserId },
      { label: 'expired membership', userId: expiredUserId },
    ];
    for (const [index, { label, userId }] of invalidTargets.entries()) {
      const created = await createTask(client, requireSession(admin), groupA, `reject ${label}`);
      expect(created.statusCode).toBe(201);
      const taskId = stringField(created.json<JsonRecord>(), 'id');
      const before = await taskFacts(database, taskId);
      const rejected = await client.inject({
        method: 'POST',
        url: `/api/v2/tasks/${taskId}/reassign`,
        headers: mutationHeaders(admin, `invalid-target-${index}-${randomUUID()}`, '"v1"'),
        payload: { assigneeUserId: userId, reason: `reject ${label}` },
      });
      expect(rejected.statusCode, label).toBe(400);
      expect(await taskFacts(database, taskId)).toEqual(before);
    }

    const permissionTask = await createTask(client, requireSession(admin), groupA, 'reject reassignment without permission');
    const permissionTaskId = stringField(permissionTask.json<JsonRecord>(), 'id');
    const beforePermission = await taskFacts(database, permissionTaskId);
    const denied = await client.inject({
      method: 'POST',
      url: `/api/v2/tasks/${permissionTaskId}/reassign`,
      headers: mutationHeaders(editor, `no-reassign-permission-${randomUUID()}`, '"v1"'),
      payload: { assigneeUserId: adminId, reason: 'missing permission' },
    });
    expect(denied.statusCode).toBe(403);
    expect(await taskFacts(database, permissionTaskId)).toEqual(beforePermission);

    const staleTask = await createTask(client, requireSession(admin), groupA, 'reject stale reassignment');
    const staleTaskId = stringField(staleTask.json<JsonRecord>(), 'id');
    const beforeStale = await taskFacts(database, staleTaskId);
    const stale = await client.inject({
      method: 'POST',
      url: `/api/v2/tasks/${staleTaskId}/reassign`,
      headers: mutationHeaders(admin, `stale-reassign-${randomUUID()}`, '"v2"'),
      payload: { assigneeUserId: adminId, reason: 'stale ETag' },
    });
    expect(stale.statusCode).toBe(412);
    expect(await taskFacts(database, staleTaskId)).toEqual(beforeStale);

    const terminalTask = await createTask(client, requireSession(admin), groupA, 'reject terminal reassignment');
    const terminalTaskId = stringField(terminalTask.json<JsonRecord>(), 'id');
    const cancelled = await transition(client, requireSession(admin), terminalTaskId, 'cancel', '"v1"', { reason: 'terminal target fixture' });
    expect(cancelled.statusCode).toBe(200);
    const beforeTerminal = await taskFacts(database, terminalTaskId);
    const terminal = await client.inject({
      method: 'POST',
      url: `/api/v2/tasks/${terminalTaskId}/reassign`,
      headers: mutationHeaders(admin, `terminal-reassign-${randomUUID()}`, '"v2"'),
      payload: { assigneeUserId: adminId, reason: 'terminal task' },
    });
    expect(terminal.statusCode).toBe(409);
    expect(await taskFacts(database, terminalTaskId)).toEqual(beforeTerminal);
  });

  it.skipIf(databaseUrl === undefined)('filters due buckets against the organization day in different PostgreSQL session time zones', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const headers = sessionHeaders(requireSession(admin), true);
    await seedPagingTasks(database, adminId);
    const seeded = await seedDueBucketTasks(database, adminId);
    const oracle = await database.query<{ id: string }>(`SELECT id FROM operations.task
      WHERE organization_id=$1 AND task_type=$2
        AND due_at >= '2026-11-22 16:00:00+00'::timestamptz
        AND due_at < '2026-11-23 16:00:00+00'::timestamptz
      ORDER BY due_at,id`, [organizationId, dueBucketTaskType]);
    const todayIds = oracle.rows.map((row) => row.id);
    expect(todayIds).toHaveLength(22);
    const noDueQuery = new URLSearchParams({ 'page[size]': '20', sort: 'dueAt,id', 'filter[taskType]': dueBucketTaskType, 'filter[dueBucket]': 'NO_DUE' });
    const noDue = await client.inject({ method: 'GET', url: `/api/v2/tasks?${noDueQuery}`, headers });
    expect(noDue.statusCode, JSON.stringify(noDue.json<JsonRecord>())).toBe(200);
    expect((noDue.json<JsonRecord>().data as JsonRecord[]).map((row) => stringField(row, 'id'))).toEqual(seeded.noDueIds);

    const completedNoDueQuery = new URLSearchParams(noDueQuery);
    completedNoDueQuery.set('filter[status]', 'COMPLETED');
    const completedNoDue = await client.inject({ method: 'GET', url: `/api/v2/tasks?${completedNoDueQuery}`, headers });
    expect(completedNoDue.statusCode).toBe(200);
    expect((completedNoDue.json<JsonRecord>().data as JsonRecord[]).map((row) => stringField(row, 'id'))).toEqual(seeded.completedNoDueIds);

    const unionQuery = new URLSearchParams({ 'page[size]': '20', sort: 'dueAt,id', 'filter[taskType]': dueBucketTaskType, 'filter[status]': 'COMPLETED' });
    unionQuery.append('filter[dueBucket]', 'NO_DUE');
    unionQuery.append('filter[dueBucket]', 'TODAY');
    const union = await client.inject({ method: 'GET', url: `/api/v2/tasks?${unionQuery}`, headers });
    expect(union.statusCode, JSON.stringify(union.json<JsonRecord>())).toBe(200);
    expect((union.json<JsonRecord>().data as JsonRecord[]).map((row) => stringField(row, 'id'))).toEqual([todayIds[0], ...seeded.completedNoDueIds]);

    const firstPageQuery = new URLSearchParams({ 'page[size]': '4', sort: 'dueAt,id', 'filter[taskType]': dueBucketTaskType, 'filter[dueBucket]': 'TODAY' });
    const firstPage = await client.inject({ method: 'GET', url: `/api/v2/tasks?${firstPageQuery}`, headers });
    expect(firstPage.statusCode, JSON.stringify(firstPage.json<JsonRecord>())).toBe(200);
    const firstBody = firstPage.json<JsonRecord>();
    const firstIds = (firstBody.data as JsonRecord[]).map((row) => stringField(row, 'id'));
    expect(firstIds).toEqual(todayIds.slice(0, 4));
    const firstPageInfo = firstBody.page as JsonRecord;
    expect(firstPageInfo.hasNext).toBe(true);
    const allPagedIds = [...firstIds];
    let pageInfo = firstPageInfo;
    while (pageInfo.hasNext === true) {
      const nextPageQuery = new URLSearchParams(firstPageQuery);
      nextPageQuery.set('page[after]', stringField(pageInfo, 'nextCursor'));
      const nextPage = await client.inject({ method: 'GET', url: `/api/v2/tasks?${nextPageQuery}`, headers });
      expect(nextPage.statusCode, JSON.stringify(nextPage.json<JsonRecord>())).toBe(200);
      const nextBody = nextPage.json<JsonRecord>();
      const nextIds = (nextBody.data as JsonRecord[]).map((row) => stringField(row, 'id'));
      expect(nextIds.some((id) => allPagedIds.includes(id))).toBe(false);
      allPagedIds.push(...nextIds);
      pageInfo = nextBody.page as JsonRecord;
    }
    expect(allPagedIds).toEqual(todayIds);
    expect(new Set(allPagedIds).size).toBe(todayIds.length);
    expect(pageInfo).toMatchObject({ hasNext: false, nextCursor: null });

    const policy: TaskTimePolicy = { timeZoneForOrganization: async () => 'Asia/Shanghai', nowForOrganization: async () => '2026-11-23T00:00:00.000Z' };
    const pgSession = await database.connect();
    try {
      for (const sessionTimeZone of ['UTC', 'America/Los_Angeles']) {
        await pgSession.query(`SET TIME ZONE '${sessionTimeZone}'`);
        const store = new PostgresTasksStore(pgSession as unknown as pg.Pool, policy);
        const page = await store.listTasks(principalForAdmin(), { size: 100, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: [dueBucketTaskType] });
        expect(page.data.map((task) => task.id)).toEqual(todayIds);
      }

      await pgSession.query(`SET TIME ZONE 'America/New_York'`);
      const springPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/New_York', nowForOrganization: async () => '2026-03-08T12:00:00.000Z' };
      const springPage = await new PostgresTasksStore(pgSession as unknown as pg.Pool, springPolicy).listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DST_SPRING'] });
      expect(springPage.data.map((task) => task.title)).toEqual(['NY spring start', 'NY spring end']);

      await pgSession.query(`SET TIME ZONE 'America/New_York'`);
      const autumnPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/New_York', nowForOrganization: async () => '2026-11-01T12:00:00.000Z' };
      const autumnPage = await new PostgresTasksStore(pgSession as unknown as pg.Pool, autumnPolicy).listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DST_AUTUMN'] });
      expect(autumnPage.data.map((task) => task.title)).toEqual(['NY autumn start', 'NY autumn end']);
    } finally {
      pgSession.release();
    }
  });

  it.skipIf(databaseUrl === undefined)('keeps both occurrences of Havana midnight in the same organization day', async () => {
    const database = requirePool(pool);
    await seedHavanaMidnightTasks(database, adminId);
    const client = await database.connect();
    try {
      for (const sessionTimeZone of ['UTC', 'America/Los_Angeles']) {
        await client.query(`SET TIME ZONE '${sessionTimeZone}'`);
        const previousDayPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/Havana', nowForOrganization: async () => '2025-11-01T16:00:00.000Z' };
        const previousDayStore = new PostgresTasksStore(client as unknown as pg.Pool, previousDayPolicy);
        const previousDayUpcoming = await previousDayStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['UPCOMING'], taskTypes: ['LB01_DUE_HAVANA'] });
        expect(previousDayUpcoming.data.map((task) => task.id)).toEqual([
          '00000000-0000-4000-8000-001000000301',
          '00000000-0000-4000-8000-001000000302',
          '00000000-0000-4000-8000-001000000304',
        ]);

        const midnightPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/Havana', nowForOrganization: async () => '2025-11-02T05:00:00.000Z' };
        const midnightStore = new PostgresTasksStore(client as unknown as pg.Pool, midnightPolicy);
        const today = await midnightStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DUE_HAVANA'] });
        const overdue = await midnightStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['OVERDUE'], taskTypes: ['LB01_DUE_HAVANA'] });
        const upcoming = await midnightStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['UPCOMING'], taskTypes: ['LB01_DUE_HAVANA'] });
        expect(today.data.map((task) => task.id)).toEqual([
          '00000000-0000-4000-8000-001000000301',
          '00000000-0000-4000-8000-001000000302',
        ]);
        expect(overdue.data.map((task) => task.id)).toEqual(['00000000-0000-4000-8000-001000000303']);
        expect(upcoming.data.map((task) => task.id)).toEqual(['00000000-0000-4000-8000-001000000304']);
      }
    } finally {
      client.release();
    }
  });

  it.skipIf(databaseUrl === undefined)('classifies St Johns due dates by local date when a midnight rollback returns to the previous day', async () => {
    const database = requirePool(pool);
    await seedStJohnsMidnightTasks(database, adminId);
    const client = await database.connect();
    try {
      for (const sessionTimeZone of ['UTC', 'America/Los_Angeles']) {
        await client.query(`SET TIME ZONE '${sessionTimeZone}'`);

        const previousDayPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/St_Johns', nowForOrganization: async () => '2010-11-07T02:29:00.000Z' };
        const previousDayStore = new PostgresTasksStore(client as unknown as pg.Pool, previousDayPolicy);
        const previousDayToday = await previousDayStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DUE_ST_JOHNS'] });
        const previousDayUpcoming = await previousDayStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['UPCOMING'], taskTypes: ['LB01_DUE_ST_JOHNS'] });
        expect(previousDayToday.data.map((task) => task.id)).toEqual(['00000000-0000-4000-8000-001000000306']);
        expect(previousDayUpcoming.data.map((task) => task.id)).toEqual([
          '00000000-0000-4000-8000-001000000305',
          '00000000-0000-4000-8000-001000000307',
        ]);

        const currentDayPolicy: TaskTimePolicy = { timeZoneForOrganization: async () => 'America/St_Johns', nowForOrganization: async () => '2010-11-07T04:00:00.000Z' };
        const currentDayStore = new PostgresTasksStore(client as unknown as pg.Pool, currentDayPolicy);
        const currentDayToday = await currentDayStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DUE_ST_JOHNS'] });
        const currentDayOverdue = await currentDayStore.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['OVERDUE'], taskTypes: ['LB01_DUE_ST_JOHNS'] });
        expect(currentDayToday.data.map((task) => task.id)).toEqual([
          '00000000-0000-4000-8000-001000000305',
          '00000000-0000-4000-8000-001000000307',
        ]);
        expect(currentDayOverdue.data.map((task) => task.id)).toEqual(['00000000-0000-4000-8000-001000000306']);
      }
    } finally {
      client.release();
    }
  });

  it.skipIf(databaseUrl === undefined)('covers HTTP problem statuses, hidden scope, live replay authorization, and no partial facts', async () => {
    const client = requireState(http, admin, pool);
    const hiddenTask = await createTask(client, requireSession(admin), groupB, 'hidden group task');
    const visibleTask = await createTask(client, requireSession(admin), groupA, 'visible security task');
    const hiddenTaskId = stringField(hiddenTask.json<JsonRecord>(), 'id');
    const visibleTaskId = stringField(visibleTask.json<JsonRecord>(), 'id');
    const unauthenticated = await client.inject({ method: 'GET', url: `/api/v2/tasks/${visibleTaskId}` });
    expect(unauthenticated.statusCode).toBe(401);
    const csrfFailure = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: { cookie: adminCookie(admin) }, payload: createPayload(groupA, 'csrf failure') });
    expect(csrfFailure.statusCode).toBe(403);
    expect(csrfFailure.json<JsonRecord>()).toMatchObject({ code: 'CSRF_FAILED', status: 403 });
    const malformed = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(admin, 'malformed-task'), payload: { title: '' } });
    expect(malformed.statusCode).toBe(400);
    const noKey = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: sessionHeaders(requireSession(admin), false), payload: createPayload(groupA, 'missing key') });
    expect(noKey.statusCode).toBe(428);
    const noMatch = await client.inject({ method: 'PATCH', url: `/api/v2/tasks/${visibleTaskId}`, headers: mutationHeaders(admin, 'missing-if-match'), payload: { title: 'missing if match' } });
    expect(noMatch.statusCode).toBe(428);
    const hiddenRead = await client.inject({ method: 'GET', url: `/api/v2/tasks/${hiddenTaskId}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(hiddenRead.statusCode).toBe(404);
    const crossOrganizationRead = await client.inject({ method: 'GET', url: `/api/v2/tasks/${visibleTaskId}`, headers: sessionHeaders(requireSession(otherOrg)) });
    expect(crossOrganizationRead.statusCode).toBe(404);
    const emptyGroupPage = await client.inject({ method: 'GET', url: '/api/v2/tasks?page[size]=10', headers: sessionHeaders(requireSession(emptyScope)) });
    expect(emptyGroupPage.statusCode).toBe(200);
    expect(emptyGroupPage.json<JsonRecord>()).toMatchObject({ data: [], page: { hasNext: false, nextCursor: null } });
    const startWithoutPermission = await client.inject({ method: 'POST', url: `/api/v2/tasks/${visibleTaskId}/start`, headers: mutationHeaders(editor, 'editor-cannot-start', '"v1"'), payload: {} });
    expect(startWithoutPermission.statusCode).toBe(403);

    const firstWrite = await client.inject({ method: 'PATCH', url: `/api/v2/tasks/${visibleTaskId}`, headers: mutationHeaders(admin, 'stale-etag-first', '"v1"'), payload: { title: 'first write' } });
    expect(firstWrite.statusCode).toBe(200);
    const precondition = await client.inject({ method: 'PATCH', url: `/api/v2/tasks/${visibleTaskId}`, headers: mutationHeaders(admin, 'stale-etag-second', '"v1"'), payload: { title: 'stale write' } });
    expect(precondition.statusCode).toBe(412);
    expect(precondition.json<JsonRecord>()).toMatchObject({ code: 'PRECONDITION_FAILED', status: 412, meta: { kind: 'VERSION_CONFLICT' } });

    const sourceEventTaskId = await insertSystemTask(requirePool(pool), groupA, adminId);
    const beforeSourceEvent = await taskFacts(requirePool(pool), sourceEventTaskId);
    const sourceEventComplete = await client.inject({ method: 'POST', url: `/api/v2/tasks/${sourceEventTaskId}/complete`, headers: mutationHeaders(admin, 'source-event-complete', '"v1"'), payload: { note: 'must be source event' } });
    expect(sourceEventComplete.statusCode).toBe(422);
    expect(sourceEventComplete.json<JsonRecord>()).toMatchObject({ code: 'BUSINESS_RULE_VIOLATION', status: 422 });
    expect(await taskFacts(requirePool(pool), sourceEventTaskId)).toEqual(beforeSourceEvent);

    const cancelled = await transition(client, requireSession(admin), visibleTaskId, 'cancel', '"v2"', { reason: 'failed replay setup' });
    expect(cancelled.statusCode).toBe(200);
    const failedRequest = { method: 'POST' as const, url: `/api/v2/tasks/${visibleTaskId}/start`, headers: mutationHeaders(admin, 'failed-replay', '"v3"'), payload: {} };
    const failed = await client.inject(failedRequest);
    expect(failed.statusCode).toBe(409);
    const factsBeforeReplay = await taskFacts(requirePool(pool), visibleTaskId);
    const failedReplay = await client.inject(failedRequest);
    expect(failedReplay.statusCode).toBe(409);
    expect(failedReplay.headers['idempotent-replay']).toBe('true');
    expect(failedReplay.json<JsonRecord>()).toEqual(failed.json<JsonRecord>());
    expect(await taskFacts(requirePool(pool), visibleTaskId)).toEqual(factsBeforeReplay);

    const replayPayload = createPayload(groupA, 'live replay authorization');
    const replayKey = `live-replay-${randomUUID()}`;
    const replayCreate = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload: replayPayload });
    expect(replayCreate.statusCode).toBe(201);
    const replayTaskId = stringField(replayCreate.json<JsonRecord>(), 'id');
    const factsBeforeSuccessfulReplay = await taskFacts(requirePool(pool), replayTaskId);
    const successfulReplay = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload: replayPayload });
    expect(successfulReplay.statusCode).toBe(201);
    expect(successfulReplay.headers['idempotent-replay']).toBe('true');
    expect(successfulReplay.json<JsonRecord>()).toEqual(replayCreate.json<JsonRecord>());
    expect(await taskFacts(requirePool(pool), replayTaskId)).toEqual(factsBeforeSuccessfulReplay);
    await requirePool(pool).query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK')`, [organizationId, scopedId]);
    await requirePool(pool).query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET', version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
    const replayAfterRevocation = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload: replayPayload });
    expect(replayAfterRevocation.statusCode).toBe(403);
    expect(replayAfterRevocation.json<JsonRecord>()).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
    expect(await taskFacts(requirePool(pool), replayTaskId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
    await requirePool(pool).query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$2 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$3 AND s.resource_type='TASK' ON CONFLICT DO NOTHING`, [organizationId, groupA, scopedId]);
    const future = await client.inject({ method: 'POST', url: `/api/v2/tasks/${visibleTaskId}/reassign`, headers: mutationHeaders(admin, 'future-member', '"v3"'), payload: { assigneeUserId: futureUserId, reason: 'future member rejected' } });
    expect(future.statusCode).toBe(400);
    const expired = await client.inject({ method: 'POST', url: `/api/v2/tasks/${visibleTaskId}/reassign`, headers: mutationHeaders(admin, 'expired-member', '"v3"'), payload: { assigneeUserId: expiredUserId, reason: 'expired member rejected' } });
    expect(expired.statusCode).toBe(400);
  });

  it.skipIf(databaseUrl === undefined)('reprojects live source, group, user, activity and dependency references after visibility changes', async () => {
    const client = requireState(http, admin, pool);
    const database = requirePool(pool);
    const source = await createTask(client, requireSession(admin), groupA, 'projection source');
    const sourceId = stringField(source.json<JsonRecord>(), 'id');
    const replayKey = `projection-replay-${randomUUID()}`;
    const payload = createPayload(groupA, 'projection owner', { assigneeUserId: adminId });
    const created = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload });
    expect(created.statusCode).toBe(201);
    const taskId = stringField(created.json<JsonRecord>(), 'id');
    await database.query(`UPDATE operations.task SET source_type='TASK',source_id=$3,assignee_user_id=$4,version=version+1,updated_by=$5,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, taskId, sourceId, adminId, scopedId]);
    await database.query(`INSERT INTO operations.task_dependency (organization_id,task_id,depends_on_task_id,created_by) VALUES ($1,$2,$3,$4)`, [organizationId, taskId, sourceId, scopedId]);
    await database.query(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,'projection comment')`, [randomUUID(), organizationId, taskId, scopedId]);
    await database.query(`INSERT INTO operations.task_activity (id,organization_id,task_id,action,actor_user_id,request_id) VALUES ($1,$2,$3,'PROJECTION_REFERENCE',$4,$5)`, [randomUUID(), organizationId, taskId, adminId, randomUUID()]);

    const before = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload });
    expect(before.statusCode).toBe(201);
    expect(before.json<JsonRecord>().source).toMatchObject({ visibility: 'VISIBLE', id: sourceId });
    expect(before.json<JsonRecord>().assignee).toMatchObject({ visibility: 'VISIBLE', id: adminId });
    expect(before.json<JsonRecord>().dependencies).toEqual([expect.objectContaining({ visibility: 'VISIBLE', taskId: sourceId })]);
    expect(before.json<JsonRecord>().commentsCount).toBe(1);
    const activityBefore = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/activity?page[size]=20`, headers: sessionHeaders(requireSession(scoped)) });
    expect(activityBefore.statusCode).toBe(200);
    expect((activityBefore.json<JsonRecord>().data as JsonRecord[]).some((row) => (row.actor as JsonRecord).id === adminId)).toBe(true);
    const factsBefore = await taskFacts(database, taskId);

    const permissionRows = await database.query<{ permission_id: string }>(`SELECT rp.permission_id FROM iam.role_permission rp JOIN iam.user_role_binding b ON b.role_id=rp.role_id WHERE b.user_id=$1 AND b.organization_id=$2 AND rp.permission_id IN (SELECT id FROM iam.permission WHERE code IN ('organization.tree.read','user.list'))`, [scopedId, organizationId]);
    try {
      await database.query(`UPDATE operations.task SET owner_group_id=$3,version=version+1,updated_by=$4,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, sourceId, groupB, adminId]);
      await database.query(`DELETE FROM iam.role_permission WHERE role_id IN (SELECT role_id FROM iam.user_role_binding WHERE organization_id=$1 AND user_id=$2) AND permission_id IN (SELECT id FROM iam.permission WHERE code IN ('organization.tree.read','user.list'))`, [organizationId, scopedId]);
      const after = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(requireSession(scoped), replayKey), payload });
      expect(after.statusCode).toBe(201);
      expect(after.headers['idempotent-replay']).toBe('true');
      const body = after.json<JsonRecord>();
      expect(body.source).toEqual({ visibility: 'REDACTED', type: 'TASK', id: null, label: null, href: null });
      expect(body.assignee).toEqual({ visibility: 'REDACTED', id: null, label: null });
      expect(body.ownerGroup).toEqual({ visibility: 'REDACTED', id: null, label: null });
      expect(body.dependencies).toEqual([expect.objectContaining({ visibility: 'REDACTED', blocking: true })]);
      expect(body.commentsCount).toBe(1);
      const activityAfter = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}/activity?page[size]=20`, headers: sessionHeaders(requireSession(scoped)) });
      expect(activityAfter.statusCode).toBe(200);
      expect((activityAfter.json<JsonRecord>().data as JsonRecord[]).some((row) => (row.actor as JsonRecord).visibility === 'REDACTED')).toBe(true);
      expect(await taskFacts(database, taskId)).toEqual(factsBefore);
    } finally {
      await database.query(`UPDATE operations.task SET owner_group_id=$3,version=version+1,updated_by=$4,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2`, [organizationId, sourceId, groupA, adminId]);
      for (const row of permissionRows.rows) await database.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT b.role_id,$3 FROM iam.user_role_binding b WHERE b.organization_id=$1 AND b.user_id=$2 ON CONFLICT DO NOTHING`, [organizationId, scopedId, row.permission_id]);
    }
  });

  it.skipIf(databaseUrl === undefined)('uses real idempotency rows for 202/status recovery and detects key hash conflicts', async () => {
    const client = requireState(http, admin, pool);
    const session = requireSession(admin);
    const payload = createPayload(groupA, 'recovery status task');
    const key = `recovery-${randomUUID()}`;
    await insertInProgressIdempotency(requirePool(pool), adminId, organizationId, 'createTaskV2', key, payload, false);
    const accepted = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, key), payload });
    expect(accepted.statusCode).toBe(202);
    expect(accepted.headers['content-location']).toBe('/api/v2/commands/status');
    const status = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(session), 'idempotency-key': key, 'x-command-operation': 'createTaskV2' } });
    expect(status.statusCode).toBe(200);
    expect(status.json<JsonRecord>()).toMatchObject({ state: 'IN_PROGRESS', operationId: 'createTaskV2' });
    const recoveryKey = `recovery-required-${randomUUID()}`;
    const recoveryPayload = createPayload(groupA, 'recoverable task');
    await insertInProgressIdempotency(requirePool(pool), adminId, organizationId, 'createTaskV2', recoveryKey, recoveryPayload, true);
    const recoveryStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(session), 'idempotency-key': recoveryKey, 'x-command-operation': 'createTaskV2' } });
    expect(recoveryStatus.statusCode).toBe(200);
    expect(recoveryStatus.json<JsonRecord>()).toMatchObject({ state: 'RECOVERY_REQUIRED', operationId: 'createTaskV2' });
    const recovered = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, recoveryKey), payload: recoveryPayload });
    expect(recovered.statusCode).toBe(201);
    const recoveredId = stringField(recovered.json<JsonRecord>(), 'id');
    const recoveredStatus = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(session), 'idempotency-key': recoveryKey, 'x-command-operation': 'createTaskV2' } });
    expect(recoveredStatus.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', httpStatus: 201, resultHref: `/api/v2/tasks/${recoveredId}` });
    expect(await taskFacts(requirePool(pool), recoveredId)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
    const conflictKey = `hash-conflict-${randomUUID()}`;
    const first = await createTask(client, session, groupA, 'key hash original', conflictKey);
    expect(first.statusCode).toBe(201);
    const conflict = await client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, conflictKey), payload: createPayload(groupA, 'key hash changed') });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json<JsonRecord>()).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409, meta: { kind: 'IDEMPOTENCY' } });
  });

  it.skipIf(databaseUrl === undefined)('keeps same-key concurrent HTTP claims to one task and one fact set', async () => {
    const client = requireState(http, admin, pool);
    const session = requireSession(admin);
    const key = `same-key-${randomUUID()}`;
    const payload = createPayload(groupA, 'same key only once');
    const [first, second] = await Promise.all([
      client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, key), payload }),
      client.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, key), payload }),
    ]);
    expect([first.statusCode, second.statusCode].every((status) => status === 201 || status === 202)).toBe(true);
    const status = await client.inject({ method: 'GET', url: '/api/v2/commands/status', headers: { ...sessionHeaders(session), 'idempotency-key': key, 'x-command-operation': 'createTaskV2' } });
    expect(status.json<JsonRecord>()).toMatchObject({ state: 'SUCCEEDED', httpStatus: 201 });
    const created = await requirePool(pool).query<{ id: string }>(`SELECT id FROM operations.task WHERE organization_id=$1 AND title='same key only once'`, [organizationId]);
    expect(created.rows).toHaveLength(1);
    expect(await taskFacts(requirePool(pool), created.rows[0]!.id)).toEqual({ task: 1, activity: 1, audit: 1, outbox: 1 });
  });

  it.skipIf(databaseUrl === undefined)('checks real NULL-tail/tie pagination, activity last pages, REDACTED references, and DST day lengths', async () => {
    const client = requireState(http, admin, pool);
    const pagingIds = await seedPagingTasks(requirePool(pool), adminId);
    const sorts = ['dueAt,id', '-dueAt,-id', 'updatedAt,id', '-updatedAt,-id', '-priority,-id', 'priority,id'];
    for (const sort of sorts) {
      const seen: string[] = [];
      let after: string | undefined;
      let pages = 0;
      do {
        pages += 1;
        if (pages > 50) throw new Error(`Pagination did not terminate for ${sort}.`);
        const query = new URLSearchParams({ 'page[size]': '2', sort, 'filter[taskType]': 'LB01_PAGING' });
        if (after !== undefined) query.set('page[after]', after);
        const page = await client.inject({ method: 'GET', url: `/api/v2/tasks?${query.toString()}`, headers: sessionHeaders(requireSession(admin)) });
        expect(page.statusCode).toBe(200);
        const body = page.json<JsonRecord>();
        for (const row of body.data as JsonRecord[]) seen.push(stringField(row, 'id'));
        after = typeof (body.page as JsonRecord).nextCursor === 'string' ? (body.page as JsonRecord).nextCursor as string : undefined;
        if (after === undefined) expect((body.page as JsonRecord).hasNext).toBe(false);
      } while (after !== undefined);
      expect(seen).toEqual(expectedPagingOrder(pagingIds, sort));
    }
    const cursorProbe = await client.inject({ method: 'GET', url: '/api/v2/tasks?page[size]=1&sort=dueAt,id&filter[taskType]=LB01_PAGING', headers: sessionHeaders(requireSession(admin)) });
    const cursor = (cursorProbe.json<JsonRecord>().page as JsonRecord).nextCursor;
    expect(typeof cursor).toBe('string');
    const actorCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks?page[size]=1&sort=dueAt,id&filter[taskType]=LB01_PAGING&page[after]=${encodeURIComponent(cursor as string)}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(actorCursor.statusCode).toBe(400);
    const organizationCursor = await client.inject({ method: 'GET', url: `/api/v2/tasks?page[size]=1&sort=dueAt,id&filter[taskType]=LB01_PAGING&page[after]=${encodeURIComponent(cursor as string)}`, headers: sessionHeaders(requireSession(otherOrg)) });
    expect(organizationCursor.statusCode).toBe(400);
    await seedActivity(requirePool(pool), pagingIds[0] as string, adminId);
    const seenActivity: string[] = [];
    let activityAfter: string | undefined;
    let activityPages = 0;
    do {
      activityPages += 1;
      if (activityPages > 50) throw new Error('Activity pagination did not terminate.');
      const query = new URLSearchParams({ 'page[size]': '2' });
      if (activityAfter !== undefined) query.set('page[after]', activityAfter);
      const page = await client.inject({ method: 'GET', url: `/api/v2/tasks/${pagingIds[0]}/activity?${query.toString()}`, headers: sessionHeaders(requireSession(admin)) });
      expect(page.statusCode).toBe(200);
      const body = page.json<JsonRecord>();
      for (const row of body.data as JsonRecord[]) seenActivity.push(stringField(row, 'id'));
      activityAfter = typeof (body.page as JsonRecord).nextCursor === 'string' ? (body.page as JsonRecord).nextCursor as string : undefined;
      if (activityAfter === undefined) expect((body.page as JsonRecord).hasNext).toBe(false);
    } while (activityAfter !== undefined);
    const expectedActivity = (await requirePool(pool).query<{ id: string }>(`SELECT id FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2 ORDER BY occurred_at DESC,id DESC`, [organizationId, pagingIds[0]])).rows.map((row) => row.id);
    expect(seenActivity).toEqual(expectedActivity);
    const redacted = await client.inject({ method: 'GET', url: `/api/v2/tasks/${pagingIds[0] as string}`, headers: sessionHeaders(requireSession(scoped)) });
    expect(redacted.statusCode).toBe(200);
    expect(redacted.json<JsonRecord>().assignee).toMatchObject({ visibility: 'REDACTED', id: null, label: null });

    const fixedPolicy = (asOf: string, zone: string): TaskTimePolicy => ({ timeZoneForOrganization: async () => zone, nowForOrganization: async () => asOf });
    const pgSession = await requirePool(pool).connect();
    try {
      await pgSession.query(`SET TIME ZONE 'America/New_York'`);
      // listTasks deliberately receives the same PoolClient whose session zone
      // is configured above. A separate Pool would make this test a false
      // positive because PostgreSQL session settings are connection-local.
      const nySpring = new PostgresTasksStore(pgSession as unknown as pg.Pool, fixedPolicy('2026-03-08T12:00:00.000Z', 'America/New_York'));
      const springPage = await nySpring.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DST_SPRING'] });
      expect(springPage.data.map((task) => task.title)).toEqual(['NY spring start', 'NY spring end']);
      await pgSession.query(`SET TIME ZONE 'America/New_York'`);
      const nyAutumn = new PostgresTasksStore(pgSession as unknown as pg.Pool, fixedPolicy('2026-11-01T12:00:00.000Z', 'America/New_York'));
      const autumnPage = await nyAutumn.listTasks(principalForAdmin(), { size: 20, sort: 'dueAt,id', dueBuckets: ['TODAY'], taskTypes: ['LB01_DST_AUTUMN'] });
      expect(autumnPage.data.map((task) => task.title)).toEqual(['NY autumn start', 'NY autumn end']);
    } finally {
      pgSession.release();
    }
  });

  it.skipIf(databaseUrl === undefined)('applies OWN scope to unassigned and assigned rows through the real list endpoint', async () => {
    const client = requireState(http, scoped, pool);
    const database = requirePool(pool);
    const ownIds = await seedOwnTasks(database);
    await database.query(`DELETE FROM iam.data_scope_group WHERE scope_id IN (SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK')`, [organizationId, scopedId]);
    await database.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
    try {
      const page = await client.inject({ method: 'GET', url: '/api/v2/tasks?page[size]=20&filter[taskType]=LB01_OWN', headers: sessionHeaders(requireSession(scoped)) });
      expect(page.statusCode).toBe(200);
      expect((page.json<JsonRecord>().data as JsonRecord[]).map((row) => row.id)).toEqual([ownIds.assigned]);
    } finally {
      await database.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='TASK'`, [organizationId, scopedId]);
      await database.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$3 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$2 AND s.resource_type='TASK' ON CONFLICT DO NOTHING`, [organizationId, scopedId, groupA]);
    }
  });

  it.skipIf(databaseUrl === undefined)('serializes real HTTP start/complete/reopen races and leaves one legal committed state', async () => {
    const client = requireState(http, admin, pool);
    const taskResponse = await createTask(client, requireSession(admin), groupA, 'HTTP race task');
    const taskId = stringField(taskResponse.json<JsonRecord>(), 'id');
    const raceHeaders = (key: string): Record<string, string> => mutationHeaders(admin, key, '"v1"');
    const [start, complete] = await Promise.all([
      client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/start`, headers: raceHeaders('race-start'), payload: {} }),
      client.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/complete`, headers: raceHeaders('race-complete'), payload: { note: 'race complete' } }),
    ]);
    expect([start.statusCode, complete.statusCode].filter((status) => status === 200)).toHaveLength(1);
    expect([start.statusCode, complete.statusCode].some((status) => status === 412)).toBe(true);
    const afterRace = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
    expect(['IN_PROGRESS', 'COMPLETED']).toContain(afterRace.json<JsonRecord>().status);
    let version = Number(afterRace.json<JsonRecord>().version);
    if (afterRace.json<JsonRecord>().status === 'IN_PROGRESS') {
      const finish = await transition(client, requireSession(admin), taskId, 'complete', `"v${version}"`, { note: 'finish race' });
      expect(finish.statusCode).toBe(200);
      version = Number(finish.json<JsonRecord>().version);
    }
    const [reopen, duplicateReopen] = await Promise.all([
      transition(client, requireSession(admin), taskId, 'reopen', `"v${version}"`, { reason: 'reopen race' }),
      transition(client, requireSession(admin), taskId, 'reopen', `"v${version}"`, { reason: 'reopen race duplicate' }),
    ]);
    expect([reopen.statusCode, duplicateReopen.statusCode].filter((status) => status === 200)).toHaveLength(1);
    expect([reopen.statusCode, duplicateReopen.statusCode].some((status) => status === 412)).toBe(true);
    const final = await client.inject({ method: 'GET', url: `/api/v2/tasks/${taskId}`, headers: sessionHeaders(requireSession(admin)) });
    expect(final.statusCode).toBe(200);
    expect(final.json<JsonRecord>()).toMatchObject({ status: 'TODO' });
  });
});

async function seedIdentity(pool: pg.Pool): Promise<void> {
  await pool.query(`INSERT INTO org.organization (id, code, name) VALUES ($1, 'lb01-http', 'LB-01 HTTP'), ($2, 'lb01-other', 'LB-01 Other') ON CONFLICT (id) DO NOTHING`, [organizationId, otherOrganizationId]);
  await pool.query(`INSERT INTO org.business_group (id, organization_id, code, name) VALUES ($1,$3,'lb01-a','LB-01 A'),($2,$3,'lb01-b','LB-01 B'),($4,$5,'lb01-other','LB-01 Other') ON CONFLICT (id) DO NOTHING`, [groupA, groupB, organizationId, otherGroup, otherOrganizationId]);
  const users = [[adminId, organizationId, 'lb01-admin-subject', 'lb01-admin@example.test', 'Admin'], [scopedId, organizationId, 'lb01-scoped-subject', 'lb01-scoped@example.test', 'Scoped'], [editorId, organizationId, 'lb01-editor-subject', 'lb01-editor@example.test', 'Editor'], [emptyScopeId, organizationId, 'lb01-empty-subject', 'lb01-empty@example.test', 'Empty'], [otherOrgUserId, otherOrganizationId, 'lb01-other-subject', 'lb01-other@example.test', 'Other'], [futureUserId, organizationId, 'lb01-future-subject', 'lb01-future@example.test', 'Future'], [expiredUserId, organizationId, 'lb01-expired-subject', 'lb01-expired@example.test', 'Expired'], [wrongGroupUserId, organizationId, 'lb01-wrong-group-subject', 'lb01-wrong-group@example.test', 'Wrong group'], [commentWriterId, organizationId, 'lb01-comment-writer-subject', 'lb01-comment-writer@example.test', 'Comment writer']] as const;
  for (const [id, org, subject, username, label] of users) await pool.query(`INSERT INTO iam.user_account (id, organization_id, provider, provider_subject, username_normalized, display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5) ON CONFLICT (id) DO NOTHING`, [id, org, subject, username, label]);
  await pool.query(`INSERT INTO iam.role (id, organization_id, code, name, is_system) VALUES ($1,$2,'TASK_OPERATOR','Task operator',false),($3,$2,'TASK_EDITOR','Task editor',false),($4,$2,'TASK_EMPTY','Task empty scope',false),($5,$6,'TASK_OPERATOR_OTHER','Task operator other',false),($7,$2,'TASK_COMMENT_WRITER','Task comment writer',false) ON CONFLICT (id) DO NOTHING`, ['00000000-0000-4000-8000-000000001720', organizationId, '00000000-0000-4000-8000-000000001721', '00000000-0000-4000-8000-000000001722', '00000000-0000-4000-8000-000000001723', otherOrganizationId, '00000000-0000-4000-8000-000000001724']);
  await pool.query(`INSERT INTO iam.role_permission (role_id, permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code = ANY($2::text[]) ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001720', ['task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency', 'task.comment', 'organization.tree.read', 'user.list', 'file.read']]);
  await pool.query(`INSERT INTO iam.role_permission (role_id, permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code = ANY($2::text[]) ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001723', ['task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency', 'task.comment', 'organization.tree.read']]);
  await pool.query(`INSERT INTO iam.role_permission (role_id, permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code = ANY($2::text[]) ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001721', ['task.read', 'task.update']]);
  await pool.query(`INSERT INTO iam.role_permission (role_id, permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code = 'task.read' ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001722']);
  await pool.query(`INSERT INTO iam.role_permission (role_id, permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code = ANY($2::text[]) ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001724', ['task.comment', 'file.read']]);
  const bindings = [['00000000-0000-4000-8000-000000001730', adminId, '00000000-0000-4000-8000-000000001720'], ['00000000-0000-4000-8000-000000001731', scopedId, '00000000-0000-4000-8000-000000001720'], ['00000000-0000-4000-8000-000000001732', editorId, '00000000-0000-4000-8000-000000001721'], ['00000000-0000-4000-8000-000000001733', emptyScopeId, '00000000-0000-4000-8000-000000001722'], ['00000000-0000-4000-8000-000000001734', otherOrgUserId, '00000000-0000-4000-8000-000000001723'], ['00000000-0000-4000-8000-000000001735', commentWriterId, '00000000-0000-4000-8000-000000001724']] as const;
  for (const [id, user, role] of bindings) await pool.query(`INSERT INTO iam.user_role_binding (id, organization_id, user_id, role_id) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`, [id, user === otherOrgUserId ? otherOrganizationId : organizationId, user, role]);
  await pool.query(`INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary,status,valid_from,valid_to) VALUES ($1,$2,$3,$4,true,'ACTIVE',$20,NULL),($5,$2,$6,$4,true,'ACTIVE',$20,NULL),($7,$2,$8,$4,true,'ACTIVE',$20,NULL),($9,$2,$10,$4,true,'ACTIVE',$20,NULL),($11,$12,$13,$14,true,'ACTIVE',$20,NULL),($15,$2,$16,$4,true,'ACTIVE',$17,NULL),($18,$2,$19,$4,true,'ACTIVE','2026-11-20T00:00:00Z','2026-11-22T00:00:00Z') ON CONFLICT (id) DO NOTHING`, ['00000000-0000-4000-8000-000000001740', organizationId, adminId, groupA, '00000000-0000-4000-8000-000000001741', scopedId, '00000000-0000-4000-8000-000000001742', editorId, '00000000-0000-4000-8000-000000001743', emptyScopeId, '00000000-0000-4000-8000-000000001744', otherOrganizationId, otherOrgUserId, otherGroup, '00000000-0000-4000-8000-000000001745', futureUserId, '2026-11-24T00:00:00Z', '00000000-0000-4000-8000-000000001746', expiredUserId, '2026-11-22T00:00:00Z']);
  await pool.query(`INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary,status,valid_from) VALUES ($1,$2,$3,$4,true,'ACTIVE','2026-11-22T00:00:00Z') ON CONFLICT (id) DO NOTHING`, ['00000000-0000-4000-8000-000000001747', organizationId, wrongGroupUserId, groupB]);
  await pool.query(`INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary,status,valid_from) VALUES ($1,$2,$3,$4,true,'ACTIVE','2026-11-22T00:00:00Z') ON CONFLICT (id) DO NOTHING`, ['00000000-0000-4000-8000-000000001748', organizationId, commentWriterId, groupA]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'TASK','ALL_ORG'),($4,$2,$5,'TASK','GROUP_SET'),($6,$2,$7,'TASK','ALL_ORG'),($8,$2,$9,'TASK','GROUP_SET'),($10,$11,$12,'TASK','ALL_ORG'),($13,$2,$3,'USER','ALL_ORG'),($14,$2,$5,'USER','ALL_ORG') ON CONFLICT (organization_id,user_id,resource_type) DO NOTHING`, ['00000000-0000-4000-8000-000000001750', organizationId, adminId, '00000000-0000-4000-8000-000000001751', scopedId, '00000000-0000-4000-8000-000000001752', editorId, '00000000-0000-4000-8000-000000001753', emptyScopeId, '00000000-0000-4000-8000-000000001754', otherOrganizationId, otherOrgUserId, '00000000-0000-4000-8000-000000001755', '00000000-0000-4000-8000-000000001756']);
  await pool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) SELECT s.id,$1,$2 FROM iam.user_data_scope s WHERE s.organization_id=$1 AND s.user_id=$3 AND s.resource_type='TASK' ON CONFLICT DO NOTHING`, [organizationId, groupA, scopedId]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'TASK','ALL_ORG'),($4,$2,$5,'FILE','ALL_ORG'),($6,$2,$7,'FILE','ALL_ORG'),($8,$2,$9,'FILE','OWN') ON CONFLICT (organization_id,user_id,resource_type) DO NOTHING`, ['00000000-0000-4000-8000-000000001757', organizationId, commentWriterId, '00000000-0000-4000-8000-000000001758', adminId, '00000000-0000-4000-8000-000000001759', scopedId, '00000000-0000-4000-8000-000000001760', commentWriterId]);
}

function createPayload(ownerGroupId: string, title: string, extra: JsonRecord = {}): JsonRecord { return { taskType: 'MANUAL_ACTION', title, priority: 'MEDIUM', ownerGroupId, completionMode: 'MANUAL_ACTION', ...extra }; }
async function createTask(http: Http, session: Session, ownerGroupId: string, title: string, key = `create-${randomUUID()}`, extra: JsonRecord = {}): Promise<Awaited<ReturnType<Http['inject']>>> { return http.inject({ method: 'POST', url: '/api/v2/tasks', headers: mutationHeaders(session, key), payload: createPayload(ownerGroupId, title, extra) }); }
async function transition(http: Http, session: Session, taskId: string, action: string, etag: string, payload: JsonRecord): Promise<Awaited<ReturnType<Http['inject']>>> { return http.inject({ method: 'POST', url: `/api/v2/tasks/${taskId}/${action}`, headers: mutationHeaders(session, `${action}-${randomUUID()}`, etag), payload }); }
async function login(http: Http, username: string): Promise<Session> { const csrf = await http.inject({ method: 'GET', url: '/api/v1/auth/csrf' }); const bootstrapCookie = cookieFrom(csrf.headers['set-cookie']); const response = await http.inject({ method: 'POST', url: '/api/v1/auth/sessions', headers: { cookie: bootstrapCookie, 'x-csrf-token': csrf.json<JsonRecord>().csrfToken as string }, payload: { provider: 'LOCAL_PASSWORD', username, password: 'pw' } }); expect(response.statusCode).toBe(201); return { cookie: cookieFrom(response.headers['set-cookie']), csrf: response.json<JsonRecord>().csrfToken as string }; }
function sessionHeaders(session: Session, noCsrf = true): Record<string, string> { return { cookie: session.cookie, ...(noCsrf ? {} : { 'x-csrf-token': session.csrf }) }; }
function mutationHeaders(session: Session | undefined, key: string, etag?: string): Record<string, string> { const result: Record<string, string> = { ...sessionHeaders(requireSession(session), false), 'idempotency-key': key }; if (etag !== undefined) result['if-match'] = etag; return result; }
function adminCookie(session: Session | undefined): string { return requireSession(session).cookie; }
function requireSession(session: Session | undefined): Session { if (session === undefined) throw new Error('Integration session was not created.'); return session; }
function requirePool(pool: pg.Pool | undefined): pg.Pool { if (pool === undefined) throw new Error('Integration pool was not created.'); return pool; }
function requireState(http: Http | undefined, session: Session | undefined, pool: pg.Pool | undefined): Http { if (http === undefined || session === undefined || pool === undefined) throw new Error('Integration database/app was not created.'); return http; }
function cookieFrom(value: string | string[] | undefined): string { const raw = Array.isArray(value) ? value[0] : value; if (raw === undefined) throw new Error('Expected Set-Cookie.'); return raw.split(';', 1)[0] as string; }
function stringField(value: JsonRecord, key: string): string { const field = value[key]; if (typeof field !== 'string') throw new Error(`Expected ${key} string.`); return field; }
function principalForAdmin(): AuthorizationPrincipal { return { userId: adminId, organizationId, status: 'ACTIVE', permissions: new Set(['task.read', 'organization.tree.read']), scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]), authzVersion: 1, sessionEpoch: 1 }; }
async function insertSystemTask(pool: pg.Pool, ownerGroupId: string, actorId: string): Promise<string> { const id = randomUUID(); await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,rule_key,source_type,source_id,occurrence_key,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'SYSTEM','SYSTEM_EVENT','LB01_SYSTEM_RULE','ORDER',$4,'LB01_SYSTEM_OCCURRENCE',$5,'Asia/Shanghai','MEDIUM','TODO',0,'SOURCE_EVENT',1,$6,$6)`, [id, organizationId, ownerGroupId, randomUUID(), 'system event task', actorId]); return id; }
async function taskFacts(pool: pg.Pool, taskId: string): Promise<{ task: number; activity: number; audit: number; outbox: number }> { const result = await pool.query<{ task: number; activity: number; audit: number; outbox: number }>(`SELECT (SELECT count(*)::int FROM operations.task WHERE organization_id=$1 AND id=$2) task,(SELECT count(*)::int FROM operations.task_activity WHERE organization_id=$1 AND task_id=$2) activity,(SELECT count(*)::int FROM audit.audit_event WHERE organization_id=$1 AND resource_type='TASK' AND resource_id=$2) audit,(SELECT count(*)::int FROM integration.outbox_event WHERE organization_id=$1 AND aggregate_type='TASK' AND aggregate_id=$2) outbox`, [organizationId, taskId]); return result.rows[0] as { task: number; activity: number; audit: number; outbox: number }; }
async function taskVersion(pool: pg.Pool, taskId: string): Promise<number | undefined> { const result = await pool.query<{ version: string | number }>('SELECT version FROM operations.task WHERE organization_id=$1 AND id=$2', [organizationId, taskId]); const version = result.rows[0]?.version; return version === undefined ? undefined : Number(version); }
async function insertTestFile(pool: pg.Pool, orgId: string, creatorId: string, businessGroupId: string | undefined, status: 'AVAILABLE' | 'SCANNING' = 'AVAILABLE'): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO files.file_object
       (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,detected_content_type,declared_size_bytes,actual_size_bytes,status)
     VALUES ($1,$2,$3,$4,$5,'task-attachment.pdf','application/pdf',$6,128,$7,$8)`,
    [id, orgId, creatorId, businessGroupId ?? null, `private/${orgId}/${id}/synthetic-object`, status === 'AVAILABLE' ? 'application/pdf' : null, status === 'AVAILABLE' ? 128 : null, status],
  );
  return id;
}
function taskCommentFileReference(fileId: string, status: string): JsonRecord {
  return { fileId, resourceType: 'TASK', purpose: 'COMMENT_ATTACHMENT', status, statusHref: `/api/v2/files/${fileId}`, downloadIntentHref: `/api/v2/files/${fileId}/download-intents`, authorizationMode: 'LIVE_RESOURCE_RESOLVER' };
}
async function reassignmentIdempotencyEvidence(pool: pg.Pool, actorId: string, key: string): Promise<Array<{ state: string; httpStatus: number | null; resourceType: string | null; resourceId: string | null; resourceVersion: number | null; resourceHref: string | null }>> {
  const result = await pool.query<{ state: string; httpStatus: number | null; resourceType: string | null; resourceId: string | null; resourceVersion: number | null; resourceHref: string | null }>(
    `SELECT state,http_status AS "httpStatus",resource_type AS "resourceType",resource_id AS "resourceId",resource_version AS "resourceVersion",resource_href AS "resourceHref"
       FROM integration.idempotency_record
      WHERE organization_id=$1 AND actor_user_id=$2 AND operation_id='reassignTaskV2' AND key_hash=$3`,
    [organizationId, actorId, createHash('sha256').update(key).digest()],
  );
  return result.rows;
}
async function insertInProgressIdempotency(pool: pg.Pool, actorId: string, orgId: string, operationId: string, key: string, body: JsonRecord, expired: boolean, options: { path?: string; ifMatch?: string; resourceId?: string } = {}): Promise<void> {
  const requestHash = canonicalRequestHash({ method: 'POST', path: options.path ?? '/api/v2/tasks', query: {}, body, ...(options.ifMatch === undefined ? {} : { ifMatch: options.ifMatch }) });
  const lease = expired ? "clock_timestamp() - interval '1 second'" : "clock_timestamp() + interval '1 hour'";
  const taskHref = options.resourceId === undefined ? null : `/api/v2/tasks/${options.resourceId}`;
  await pool.query(
    `INSERT INTO integration.idempotency_record (id,organization_id,actor_user_id,operation_id,key_hash,request_hash,state,owner_token,lease_expires_at,expires_at,resource_type,resource_id,resource_href)
     VALUES ($1,$2,$3,$4,$5,$6,'IN_PROGRESS',$7,${lease},clock_timestamp()+interval '1 day',$8,$9,$10)`,
    [randomUUID(), orgId, actorId, operationId, createHash('sha256').update(key).digest(), createHash('sha256').update(requestHash).digest(), randomBytes(32), options.resourceId === undefined ? null : 'TASK', options.resourceId ?? null, taskHref],
  );
}
async function seedPagingTasks(pool: pg.Pool, actorId: string): Promise<string[]> {
  const rows = [['00000000-0000-4000-8000-001000000001', '2026-03-08T05:30:00.000Z', 'LOW', 'tie one'], ['00000000-0000-4000-8000-001000000002', '2026-03-08T04:30:00.000Z', 'MEDIUM', 'tie two'], ['00000000-0000-4000-8000-001000000003', '2026-11-01T04:30:00.000Z', 'HIGH', 'ordered three'], ['00000000-0000-4000-8000-001000000004', '2026-11-01T03:30:00.000Z', 'URGENT', 'ordered four'], ['00000000-0000-4000-8000-001000000005', null, 'LOW', 'null tail one'], ['00000000-0000-4000-8000-001000000006', null, 'LOW', 'null tail two'], ['00000000-0000-4000-8000-001000000007', '2026-01-01T00:00:00.000Z', 'MEDIUM', 'same timestamp one'], ['00000000-0000-4000-8000-001000000008', '2026-01-01T00:00:00.000Z', 'MEDIUM', 'same timestamp two']] as const;
  for (const [id, dueAt, priority, title] of rows) await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by,updated_at) VALUES ($1,$2,$3,'MANUAL','LB01_PAGING',$4,$5,$6,'Asia/Shanghai',$7,'TODO',0,'MANUAL_ACTION',1,$5,$5,'2026-01-01T00:00:00.000Z') ON CONFLICT (id) DO NOTHING`, [id, organizationId, groupA, title, actorId, dueAt, priority]);
  const dstRows = [
    ['00000000-0000-4000-8000-001000000101', 'LB01_DST_SPRING', 'NY spring before', '2026-03-08T04:59:59.999Z'],
    ['00000000-0000-4000-8000-001000000102', 'LB01_DST_SPRING', 'NY spring start', '2026-03-08T05:00:00.000Z'],
    ['00000000-0000-4000-8000-001000000103', 'LB01_DST_SPRING', 'NY spring end', '2026-03-09T03:59:59.999Z'],
    ['00000000-0000-4000-8000-001000000104', 'LB01_DST_SPRING', 'NY spring after', '2026-03-09T04:00:00.000Z'],
    ['00000000-0000-4000-8000-001000000105', 'LB01_DST_AUTUMN', 'NY autumn before', '2026-11-01T03:59:59.999Z'],
    ['00000000-0000-4000-8000-001000000106', 'LB01_DST_AUTUMN', 'NY autumn start', '2026-11-01T04:00:00.000Z'],
    ['00000000-0000-4000-8000-001000000107', 'LB01_DST_AUTUMN', 'NY autumn end', '2026-11-02T04:59:59.999Z'],
    ['00000000-0000-4000-8000-001000000108', 'LB01_DST_AUTUMN', 'NY autumn after', '2026-11-02T05:00:00.000Z'],
  ] as const;
  for (const [id, taskType, title, dueAt] of dstRows) await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL',$4,$5,$6,$7,'America/New_York','MEDIUM','TODO',0,'MANUAL_ACTION',1,$6,$6) ON CONFLICT (id) DO NOTHING`, [id, organizationId, groupA, taskType, title, actorId, dueAt]);
  return rows.map(([id]) => id);
}
async function seedDueBucketTasks(pool: pg.Pool, actorId: string): Promise<{ noDueIds: string[]; completedNoDueIds: string[] }> {
  const rows: Array<{ id: string; dueAt: string | null; status: 'TODO' | 'COMPLETED' }> = [];
  for (let index = 0; index < 22; index += 1) {
    const dueAt = index === 0 ? '2026-11-22T16:00:00.000Z' : index === 1 ? '2026-11-22T16:00:00.000001Z' : index < 4 ? '2026-11-22T16:00:01.000Z' : `2026-11-22T16:00:${String(index).padStart(2, '0')}.000Z`;
    rows.push({ id: `00000000-0000-4000-8000-001000000${String(201 + index).padStart(3, '0')}`, dueAt, status: index === 0 ? 'COMPLETED' : 'TODO' });
  }
  rows.push(
    { id: '00000000-0000-4000-8000-001000000230', dueAt: '2026-11-22T15:59:59.999999Z', status: 'TODO' },
    { id: '00000000-0000-4000-8000-001000000231', dueAt: '2026-11-23T16:00:00.000Z', status: 'TODO' },
  );
  for (let index = 0; index < 4; index += 1) {
    rows.push({ id: `00000000-0000-4000-8000-001000000${String(232 + index).padStart(3, '0')}`, dueAt: null, status: index < 2 ? 'COMPLETED' : 'TODO' });
  }
  for (const row of rows) {
    const progress = row.status === 'COMPLETED' ? 100 : 0;
    await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by,updated_at) VALUES ($1,$2,$3,'MANUAL',$4,$5,$6,$7,'Asia/Shanghai','MEDIUM',$8,$9,'MANUAL_ACTION',1,$6,$6,'2026-01-01T00:00:00.000Z') ON CONFLICT (id) DO NOTHING`, [row.id, organizationId, groupA, dueBucketTaskType, `due bucket ${row.id}`, actorId, row.dueAt, row.status, progress]);
  }
  return { noDueIds: rows.filter((row) => row.dueAt === null).map((row) => row.id), completedNoDueIds: rows.filter((row) => row.dueAt === null && row.status === 'COMPLETED').map((row) => row.id) };
}
async function seedHavanaMidnightTasks(pool: pg.Pool, actorId: string): Promise<void> {
  const rows = [
    ['00000000-0000-4000-8000-001000000301', 'Havana first 00:30', '2025-11-02T04:30:00.000Z'],
    ['00000000-0000-4000-8000-001000000302', 'Havana second 00:30', '2025-11-02T05:30:00.000Z'],
    ['00000000-0000-4000-8000-001000000303', 'Havana previous day end', '2025-11-02T03:59:59.999999Z'],
    ['00000000-0000-4000-8000-001000000304', 'Havana next day start', '2025-11-03T05:00:00.000Z'],
  ] as const;
  for (const [id, title, dueAt] of rows) {
    await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','LB01_DUE_HAVANA',$4,$5,$6,'America/Havana','MEDIUM','TODO',0,'MANUAL_ACTION',1,$5,$5) ON CONFLICT (id) DO NOTHING`, [id, organizationId, groupA, title, actorId, dueAt]);
  }
}
async function seedStJohnsMidnightTasks(pool: pg.Pool, actorId: string): Promise<void> {
  const rows = [
    ['00000000-0000-4000-8000-001000000305', 'St Johns first 00:00:30', '2010-11-07T02:30:30.000Z'],
    ['00000000-0000-4000-8000-001000000306', 'St Johns rollback to previous day', '2010-11-07T02:31:00.000Z'],
    ['00000000-0000-4000-8000-001000000307', 'St Johns second 00:00:30', '2010-11-07T03:30:30.000Z'],
  ] as const;
  for (const [id, title, dueAt] of rows) {
    await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','LB01_DUE_ST_JOHNS',$4,$5,$6,'America/St_Johns','MEDIUM','TODO',0,'MANUAL_ACTION',1,$5,$5) ON CONFLICT (id) DO NOTHING`, [id, organizationId, groupA, title, actorId, dueAt]);
  }
}
async function seedActivity(pool: pg.Pool, taskId: string, actorId: string): Promise<string[]> { const ids: string[] = []; for (let index = 0; index < 5; index += 1) { const id = randomUUID(); ids.push(id); await pool.query(`INSERT INTO operations.task_activity (id,organization_id,task_id,action,actor_user_id,request_id,occurred_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, organizationId, taskId, `LB01_ACTIVITY_${index}`, actorId, randomUUID(), new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()]); } return ids; }
async function seedOwnTasks(pool: pg.Pool): Promise<{ assigned: string; unassigned: string }> {
  const assigned = randomUUID(); const unassigned = randomUUID();
  await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$3,$4,'MANUAL','LB01_OWN','OWN assigned',$2,'Asia/Shanghai','MEDIUM','TODO',0,'MANUAL_ACTION',1,$5,$5),($6,$3,$4,'MANUAL','LB01_OWN','OWN unassigned',NULL,'Asia/Shanghai','MEDIUM','TODO',0,'MANUAL_ACTION',1,$5,$5)`, [assigned, scopedId, organizationId, groupA, adminId, unassigned]);
  return { assigned, unassigned };
}

function expectedPagingOrder(ids: readonly string[], sort: string): string[] {
  const due: Record<string, string | null> = { [ids[0] as string]: '2026-03-08T05:30:00.000Z', [ids[1] as string]: '2026-03-08T04:30:00.000Z', [ids[2] as string]: '2026-11-01T04:30:00.000Z', [ids[3] as string]: '2026-11-01T03:30:00.000Z', [ids[4] as string]: null, [ids[5] as string]: null, [ids[6] as string]: '2026-01-01T00:00:00.000Z', [ids[7] as string]: '2026-01-01T00:00:00.000Z' };
  const priority: Record<string, number> = { [ids[0] as string]: 1, [ids[1] as string]: 2, [ids[2] as string]: 3, [ids[3] as string]: 4, [ids[4] as string]: 1, [ids[5] as string]: 1, [ids[6] as string]: 2, [ids[7] as string]: 2 };
  return [...ids].sort((left, right) => {
    const descending = sort.startsWith('-');
    let comparison = 0;
    if (sort.includes('dueAt')) {
      const leftDue = due[left] ?? null; const rightDue = due[right] ?? null;
      // NULLS LAST is independent of ASC/DESC. Only non-null values reverse.
      if (leftDue === null && rightDue !== null) return 1;
      if (rightDue === null && leftDue !== null) return -1;
      comparison = leftDue === null && rightDue === null ? 0 : (leftDue as string).localeCompare(rightDue as string);
    } else if (sort.includes('priority')) {
      comparison = (priority[left] ?? 0) - (priority[right] ?? 0);
    }
    if (comparison === 0) comparison = left.localeCompare(right);
    return descending ? -comparison : comparison;
  });
}
