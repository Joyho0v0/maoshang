import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';
import { PostgresWorkbenchStore } from '../../apps/api/src/modules/workbench/infrastructure/postgres-workbench.store.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '00000000-0000-4000-8000-000000001a01';
const foreignOrganizationId = '00000000-0000-4000-8000-000000001a02';
const viewerId = '00000000-0000-4000-8000-000000001a11';
const topOnlyId = '00000000-0000-4000-8000-000000001a12';
const noWorkbenchId = '00000000-0000-4000-8000-000000001a13';
const emptyGroupId = '00000000-0000-4000-8000-000000001a14';
const foreignUserId = '00000000-0000-4000-8000-000000001a15';
const groupId = '00000000-0000-4000-8000-000000001a21';
const otherGroupId = '00000000-0000-4000-8000-000000001a22';
const foreignGroupId = '00000000-0000-4000-8000-000000001a23';
const customerId = '00000000-0000-4000-8000-000000001a31';
const orderId = '00000000-0000-4000-8000-000000001a32';
const documentReviewId = '00000000-0000-4000-8000-000000001a41';
const documentRenderId = '00000000-0000-4000-8000-000000001a42';
const documentIssuedId = '00000000-0000-4000-8000-000000001a43';
const documentOutsideScopeId = '00000000-0000-4000-8000-000000001a44';
const deliveryId = '00000000-0000-4000-8000-000000001a51';
const outsideScopeDeliveryId = '00000000-0000-4000-8000-000000001a52';
type Session = { cookie: string; csrf: string };
type Result = { status: number; headers: Headers; body: Record<string, unknown> };

describe.skipIf(databaseUrl === undefined)('getWorkbenchSummaryV2 HTTP and PostgreSQL', () => {
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let baseUrl: string | undefined;
  let viewer: Session | undefined;
  let topOnly: Session | undefined;
  let noWorkbench: Session | undefined;
  let emptyGroup: Session | undefined;
  let previousTimeZones: string | undefined;

  beforeAll(async () => {
    if (databaseUrl === undefined) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    await seedFixture(pool);
    previousTimeZones = process.env.TASK_ORGANIZATION_TIMEZONES_JSON;
    process.env.TASK_ORGANIZATION_TIMEZONES_JSON = JSON.stringify({ [organizationId]: 'Asia/Shanghai' });
    app = await createApp({
      config: { nodeEnv: 'test', databaseUrl, sessionSecret: 'w'.repeat(32) },
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'workbench-viewer@example.test', subject: 'workbench-viewer', passwordHash: hashControlledPassword('pw') },
        { username: 'workbench-top-only@example.test', subject: 'workbench-top-only', passwordHash: hashControlledPassword('pw') },
        { username: 'workbench-no-permission@example.test', subject: 'workbench-no-permission', passwordHash: hashControlledPassword('pw') },
        { username: 'workbench-empty-group@example.test', subject: 'workbench-empty-group', passwordHash: hashControlledPassword('pw') },
      ]),
      localBusinessContract: 'JOYHO40_LOCAL',
    });
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    viewer = await login(baseUrl, 'workbench-viewer@example.test');
    topOnly = await login(baseUrl, 'workbench-top-only@example.test');
    noWorkbench = await login(baseUrl, 'workbench-no-permission@example.test');
    emptyGroup = await login(baseUrl, 'workbench-empty-group@example.test');
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (previousTimeZones === undefined) delete process.env.TASK_ORGANIZATION_TIMEZONES_JSON;
    else process.env.TASK_ORGANIZATION_TIMEZONES_JSON = previousTimeZones;
  });

  it('projects scoped sections from the signed schema, caps cards while preserving full counts, and keeps v1 live', async () => {
    const response = await request(requireBaseUrl(baseUrl), '/api/v2/workbench/summary?asOf=2026-12-13T12%3A00%3A00Z', requireSession(viewer));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.body).toMatchObject({
      asOf: '2026-12-13T12:00:00.000000Z',
      timeZone: 'Asia/Shanghai',
      appliedScope: 'OWN',
      documents: {
        reviewPending: { count: 1 }, renderFailed: { count: 1 }, recentlyIssued: { count: 1 },
      },
      deliveries: { blocked: { count: 1 }, milestonesDue: { count: 1 }, openExceptions: { count: 1 } },
      tasks: { today: { count: 22 }, upcoming: { count: 1 }, overdue: { count: 1 }, unassigned: { count: 1 } },
    });
    const tasks = response.body.tasks as {
      today: { count: number; items: Array<Record<string, unknown>> };
      upcoming: { count: number; items: Array<Record<string, unknown>> };
      overdue: { count: number; items: Array<Record<string, unknown>> };
      unassigned: { count: number; items: Array<Record<string, unknown>> };
    };
    expect(tasks.today.items).toHaveLength(20);
    expect(tasks.today.items.every((item) => String(item.id).startsWith('00000000-0000-4000-8000-001000000'))).toBe(true);
    expect(tasks.unassigned.items[0]).toMatchObject({ id: '00000000-0000-4000-8000-001000000099', dueAt: null });
    const deliveries = response.body.deliveries as { blocked: { items: Array<Record<string, unknown>> }; milestonesDue: { items: Array<Record<string, unknown>> }; openExceptions: { items: Array<Record<string, unknown>> } };
    expect(deliveries.blocked.items.map((item) => item.id)).toEqual([deliveryId]);
    expect(deliveries.blocked.items[0]).toMatchObject({ milestone: 'SHIPPED', plannedAt: '2026-12-13T06:00:00.000000Z' });
    const documents = response.body.documents as Record<string, { items: Array<Record<string, unknown>> }>;
    expect(Object.values(documents).flatMap((bucket) => bucket.items).map((item) => item.id)).not.toContain(documentOutsideScopeId);

    const v1 = await request(requireBaseUrl(baseUrl), '/api/v1/auth/sessions/current', requireSession(viewer));
    expect(v1.status).toBe(200);
  });

  it('enforces the top-level permission, omits unauthorized sections, and preserves authorized empty group scopes', async () => {
    const url = requireBaseUrl(baseUrl);
    const denied = await request(url, '/api/v2/workbench/summary', requireSession(noWorkbench));
    expect(denied.status).toBe(403);
    expect(denied.body).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });

    const top = await request(url, '/api/v2/workbench/summary', requireSession(topOnly));
    expect(top.status).toBe(200);
    expect(Object.keys(top.body).sort()).toEqual(['appliedScope', 'asOf', 'generatedAt', 'timeZone'].sort());

    const empty = await request(url, '/api/v2/workbench/summary', requireSession(emptyGroup));
    expect(empty.status).toBe(200);
    expect(empty.body.deliveries).toEqual({
      blocked: { count: 0, items: [] },
      milestonesDue: { count: 0, items: [] },
      openExceptions: { count: 0, items: [] },
    });
  });

  it('uses the requested IANA zone for a 23-hour daylight-saving day boundary', async () => {
    const testPool = requirePool(pool);
    const ids = ['00000000-0000-4000-8000-001000000081', '00000000-0000-4000-8000-001000000082', '00000000-0000-4000-8000-001000000083', '00000000-0000-4000-8000-001000000084'];
    await seedTask(testPool, ids[0] as string, 'DST before local day', viewerId, '2026-03-08T04:59:59.999Z', groupId);
    await seedTask(testPool, ids[1] as string, 'DST local day starts', viewerId, '2026-03-08T05:00:00Z', groupId);
    await seedTask(testPool, ids[2] as string, 'DST jump', viewerId, '2026-03-08T07:00:00Z', groupId);
    await seedTask(testPool, ids[3] as string, 'DST next local day', viewerId, '2026-03-09T04:00:00Z', groupId);
    try {
      const response = await request(
        requireBaseUrl(baseUrl),
        '/api/v2/workbench/summary?asOf=2026-03-08T12%3A00%3A00Z&timeZone=America%2FNew_York',
        requireSession(viewer),
      );
      expect(response.status).toBe(200);
      expect(response.body.timeZone).toBe('America/New_York');
      const tasks = response.body.tasks as { today: { items: Array<{ id: string }> }; upcoming: { items: Array<{ id: string }> }; overdue: { items: Array<{ id: string }> } };
      expect(tasks.overdue.items.map((item) => item.id)).toContain(ids[0]);
      expect(tasks.today.items.map((item) => item.id)).toEqual(expect.arrayContaining([ids[1], ids[2]]));
      expect(tasks.upcoming.items.map((item) => item.id)).toContain(ids[3]);
    } finally {
      await testPool.query('DELETE FROM operations.task WHERE id=ANY($1::uuid[])', [ids]);
    }
  });

  it('rejects invalid time input and fails the entire response when an authorized source is unavailable', async () => {
    const url = requireBaseUrl(baseUrl);
    const invalid = await request(url, '/api/v2/workbench/summary?timeZone=Mars%2FOlympus', requireSession(viewer));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    const invalidAsOf = await request(url, '/api/v2/workbench/summary?asOf=2026-02-30T12%3A00%3A00Z', requireSession(viewer));
    expect(invalidAsOf.status).toBe(400);
    expect(invalidAsOf.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });

    await requirePool(pool).query('ALTER TABLE documents.document_version RENAME TO document_version_unavailable');
    const failed = await request(url, '/api/v2/workbench/summary', requireSession(viewer));
    expect(failed.status).toBe(500);
    expect(failed.body).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
    await requirePool(pool).query('ALTER TABLE documents.document_version_unavailable RENAME TO document_version');
  });

  it('uses one repeatable-read snapshot even when a task is committed between domain projections', async () => {
    const basePool = requirePool(pool);
    const baseRead = basePool.connect.bind(basePool);
    let injected = false;
    const wrappedPool = {
      connect: async () => {
        const client = await baseRead();
        return new Proxy(client, {
          get(target, property, receiver) {
            if (property === 'query') return async (...args: unknown[]) => {
              const queryText = typeof args[0] === 'string' ? args[0] : '';
              const result = await (target.query as (...values: unknown[]) => Promise<unknown>)(...args);
              if (!injected && queryText.includes("'reviewPending'::text AS name")) {
                injected = true;
                await basePool.query(
                  `INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ($1,$2,$3,'MANUAL','LATE_WRITE','late snapshot task',$4,'2026-12-13T06:30:00Z','Asia/Shanghai','HIGH','TODO',0,'MANUAL_ACTION',1,$4,$4)`,
                  ['00000000-0000-4000-8000-001000000097', organizationId, groupId, viewerId],
                );
              }
              return result;
            };
            const value = Reflect.get(target, property, receiver) as unknown;
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      },
    } as unknown as pg.Pool;
    const store = new PostgresWorkbenchStore(wrappedPool);
    const summary = await store.readSummary({
      principal: fixturePrincipal(),
      asOf: '2026-12-13T12:00:00Z',
      timeZone: 'Asia/Shanghai',
      sectionScopes: {
        documents: { resourceType: 'DOCUMENT', scopeType: 'OWN', groupIds: [] },
        deliveries: { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [groupId] },
        tasks: { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] },
      },
    });
    expect(injected).toBe(true);
    expect(summary.tasks?.today.count).toBe(22);
    expect((summary.tasks?.today.items as Array<{ id: string }>).some((item) => item.id === '00000000-0000-4000-8000-001000000097')).toBe(false);
  });
});

async function seedFixture(pool: pg.Pool): Promise<void> {
  await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'workbench-test','Workbench test'),($2,'workbench-foreign','Workbench foreign')`, [organizationId, foreignOrganizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$3,'workbench-own','Workbench own'),($2,$3,'workbench-outside','Workbench outside'),($4,$5,'workbench-foreign','Workbench foreign')`, [groupId, otherGroupId, organizationId, foreignGroupId, foreignOrganizationId]);
  for (const [id, orgId, subject, username, name] of [
    [viewerId, organizationId, 'workbench-viewer', 'workbench-viewer@example.test', 'Workbench Viewer'],
    [topOnlyId, organizationId, 'workbench-top-only', 'workbench-top-only@example.test', 'Workbench Top Only'],
    [noWorkbenchId, organizationId, 'workbench-no-permission', 'workbench-no-permission@example.test', 'Workbench No Permission'],
    [emptyGroupId, organizationId, 'workbench-empty-group', 'workbench-empty-group@example.test', 'Workbench Empty Group'],
    [foreignUserId, foreignOrganizationId, 'workbench-foreign-user', 'workbench-foreign-user@example.test', 'Workbench Foreign User'],
  ] as const) {
    await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5)`, [id, orgId, subject, username, name]);
  }
  const permissions = ['workbench.read', 'document.read', 'delivery.read', 'task.read'];
  for (const [index, code] of permissions.entries()) await pool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,$2,$2,true) ON CONFLICT (code) DO NOTHING`, [`00000000-0000-4000-8000-0010000000${String(index + 1).padStart(2, '0')}`, code]);
  const roles = [
    ['00000000-0000-4000-8000-001000000101', organizationId, 'WORKBENCH_ALL', viewerId, permissions],
    ['00000000-0000-4000-8000-001000000102', organizationId, 'WORKBENCH_TOP', topOnlyId, ['workbench.read']],
    ['00000000-0000-4000-8000-001000000103', organizationId, 'WORKBENCH_NONE', noWorkbenchId, []],
    ['00000000-0000-4000-8000-001000000104', organizationId, 'WORKBENCH_EMPTY', emptyGroupId, ['workbench.read', 'delivery.read']],
  ] as const;
  for (const [roleId, orgId, code, userId, granted] of roles) {
    await pool.query(`INSERT INTO iam.role (id,organization_id,code,name,is_system) VALUES ($1,$2,$3,$3,false)`, [roleId, orgId, code]);
    await pool.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4)`, [randomUUID(), orgId, userId, roleId]);
    if (granted.length > 0) await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code=ANY($2::text[])`, [roleId, granted]);
  }
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$4,$5,'DOCUMENT','OWN'),($2,$4,$5,'DELIVERY','GROUP_SET'),($3,$4,$5,'TASK','ALL_ORG'),($6,$4,$7,'DELIVERY','GROUP_SET')`, [
    '00000000-0000-4000-8000-001000000201', '00000000-0000-4000-8000-001000000202', '00000000-0000-4000-8000-001000000203', organizationId, viewerId,
    '00000000-0000-4000-8000-001000000204', emptyGroupId,
  ]);
  await pool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ('00000000-0000-4000-8000-001000000202',$1,$2)`, [organizationId, groupId]);

  await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$2,'Workbench customer',$3,'APPROVED')`, [customerId, organizationId, viewerId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'WORKBENCH-ORDER',$4,$5,'USD','FULFILLED','CLOSED',0,1)`, [orderId, organizationId, customerId, viewerId, groupId]);
  await seedDocument(pool, documentReviewId, 'REVIEW_PENDING', 'SUCCEEDED', 'WB-REVIEW');
  await seedDocument(pool, documentRenderId, 'APPROVED', 'FAILED', 'WB-RENDER');
  await seedDocument(pool, documentIssuedId, 'ISSUED', 'SUCCEEDED', 'WB-ISSUED');
  await seedDocument(pool, documentOutsideScopeId, 'REVIEW_PENDING', 'SUCCEEDED', 'WB-OUTSIDE', topOnlyId);
  await seedDelivery(pool, deliveryId, groupId, 'BLOCKED');
  await seedDelivery(pool, outsideScopeDeliveryId, otherGroupId, 'BLOCKED');
  await pool.query(`INSERT INTO operations.delivery_exception (id,organization_id,delivery_id,category,severity,summary,reported_by) VALUES ('00000000-0000-4000-8000-001000000301',$1,$2,'DELAY','HIGH','Workbench exception',$3)`, [organizationId, deliveryId, viewerId]);
  for (let index = 1; index <= 22; index += 1) {
    const id = `00000000-0000-4000-8000-001000000${String(index).padStart(3, '0')}`;
    await seedTask(pool, id, `Workbench today ${index}`, viewerId, '2026-12-13T06:00:00Z', groupId);
  }
  await seedTask(pool, '00000000-0000-4000-8000-001000000091', 'Workbench upcoming', viewerId, '2026-12-14T01:00:00Z', groupId);
  await seedTask(pool, '00000000-0000-4000-8000-001000000092', 'Workbench overdue', viewerId, '2026-12-12T15:00:00Z', groupId);
  await seedTask(pool, '00000000-0000-4000-8000-001000000099', 'Workbench unassigned', null, null, groupId);
  await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by) VALUES ('00000000-0000-4000-8000-001000000098',$1,$2,'MANUAL','FOREIGN','Foreign task','Asia/Shanghai','HIGH','TODO',0,'MANUAL_ACTION',1,$3,$3)`, [foreignOrganizationId, foreignGroupId, foreignUserId]);
}

async function seedDocument(pool: pg.Pool, id: string, status: string, renderStatus: string, number: string, ownerUserId = viewerId): Promise<void> {
  const versionId = randomUUID();
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,document_number,created_by,updated_by,updated_at) VALUES ($1,$2,$3,'QT',$4,$5,$6,$7,$8,$8,'2026-12-13T05:00:00Z')`, [id, organizationId, orderId, status, ownerUserId, groupId, number, viewerId]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,$4,'workbench-test',1,1,'{}'::jsonb,'fixture-hash',$5,$6)`, [versionId, organizationId, id, status, renderStatus, viewerId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$1 WHERE id=$2`, [versionId, id]);
}

async function seedDelivery(pool: pg.Pool, id: string, ownerGroupId: string, status: string): Promise<void> {
  const order = id === deliveryId ? orderId : '00000000-0000-4000-8000-001000000302';
  if (order !== orderId) await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`, [order, organizationId, customerId, `WORKBENCH-${id.slice(-4)}`, viewerId, ownerGroupId]);
  await pool.query(`INSERT INTO operations.delivery (id,organization_id,order_id,owner_user_id,owner_group_id,status,current_milestone,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,'SHIPPED',$4,$4)`, [id, organizationId, order, viewerId, ownerGroupId, status]);
  await pool.query(`INSERT INTO operations.delivery_milestone (id,organization_id,delivery_id,code,sequence_no,status,planned_at) VALUES ($1,$2,$3,'SHIPPED',1,'PENDING','2026-12-13T06:00:00Z')`, [randomUUID(), organizationId, id]);
}

async function seedTask(pool: pg.Pool, id: string, title: string, assignee: string | null, dueAt: string | null, ownerGroup: string): Promise<void> {
  await pool.query(`INSERT INTO operations.task (id,organization_id,owner_group_id,origin,task_type,title,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by,updated_at) VALUES ($1,$2,$3,'MANUAL','WORKBENCH',$4,$5,$6,'Asia/Shanghai','HIGH','TODO',0,'MANUAL_ACTION',1,$7,$7,'2026-12-13T05:00:00Z')`, [id, organizationId, ownerGroup, title, assignee, dueAt, viewerId]);
}

async function login(baseUrl: string, username: string): Promise<Session> {
  const csrf = await fetch(new URL('/api/v1/auth/csrf', baseUrl), { headers: { origin: baseUrl } });
  const csrfBody = await csrf.json() as { csrfToken: string };
  const bootstrapCookie = cookieValue(csrf.headers);
  const response = await fetch(new URL('/api/v1/auth/sessions', baseUrl), {
    method: 'POST',
    headers: { accept: 'application/json', origin: baseUrl, cookie: bootstrapCookie, 'x-csrf-token': csrfBody.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'LOCAL_PASSWORD', username, password: 'pw' }),
  });
  expect(response.status).toBe(201);
  const body = await response.json() as { csrfToken: string };
  return { cookie: cookieValue(response.headers), csrf: body.csrfToken };
}

async function request(baseUrl: string, path: string, session: Session): Promise<Result> {
  const response = await fetch(new URL(path, baseUrl), {
    headers: { accept: 'application/json', origin: baseUrl, cookie: session.cookie },
    redirect: 'manual',
  });
  const text = await response.text();
  const body: unknown = text.length === 0 ? {} : JSON.parse(text);
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected an object response');
  return { status: response.status, headers: response.headers, body: body as Record<string, unknown> };
}

function cookieValue(headers: Headers): string {
  const cookie = headers.get('set-cookie')?.split(';', 1)[0];
  if (cookie === undefined) throw new Error('Expected a session cookie');
  return cookie;
}

function fixturePrincipal(): AuthorizationPrincipal {
  return {
    userId: viewerId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(['workbench.read', 'document.read', 'delivery.read', 'task.read']),
    scopes: new Map([
      ['DOCUMENT', { resourceType: 'DOCUMENT', scopeType: 'OWN', groupIds: [] }],
      ['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [groupId] }],
      ['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }],
    ]),
    authzVersion: 1,
    sessionEpoch: 1,
  };
}

function requireSession(session: Session | undefined): Session {
  if (session === undefined) throw new Error('HTTP test session was not initialized');
  return session;
}

function requireBaseUrl(baseUrl: string | undefined): string {
  if (baseUrl === undefined) throw new Error('HTTP test server was not initialized');
  return baseUrl;
}

function requirePool(pool: pg.Pool | undefined): pg.Pool {
  if (pool === undefined) throw new Error('PostgreSQL test pool was not initialized');
  return pool;
}
