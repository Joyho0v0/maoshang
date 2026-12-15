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
const requestStartTodayTaskId = '00000000-0000-4000-8000-0010000000a1';
const requestStartUpcomingTaskId = '00000000-0000-4000-8000-0010000000a2';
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
  let controlledRequestStart: string | undefined;
  let onWorkbenchRequestStart: (() => void) | undefined;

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
      workbenchRequestClock: () => {
        const instant = controlledRequestStart === undefined ? new Date() : new Date(controlledRequestStart);
        onWorkbenchRequestStart?.();
        return instant;
      },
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
    expect(deliveries.milestonesDue).toMatchObject({ count: 1, items: [{ id: deliveryId, milestone: 'SHIPPED', plannedAt: '2026-12-13T06:00:00.000000Z' }] });
    const documents = response.body.documents as Record<string, { items: Array<Record<string, unknown>> }>;
    expect(Object.values(documents).flatMap((bucket) => bucket.items).map((item) => item.id)).not.toContain(documentOutsideScopeId);

    const v1 = await request(requireBaseUrl(baseUrl), '/api/v1/auth/sessions/current', requireSession(viewer));
    expect(v1.status).toBe(200);
  });

  it('uses successful issuance facts for the local seven-day window, order, and per-document count', async () => {
    const testPool = requirePool(pool);
    const ids = Array.from({ length: 25 }, () => randomUUID());
    const asOf = '2026-12-13T12:00:00Z';
    const seeded: Array<{ id: string; versionId: string }> = [];
    try {
      const insertIssued = async (index: number, issuedAt: string, updatedAt: string): Promise<string> => {
        const id = ids[index];
        if (id === undefined) throw new Error('Missing issued document fixture id');
        const versionId = await seedDocument(testPool, id, 'ISSUED', 'SUCCEEDED', `WB-ISSUED-${index}`, viewerId, updatedAt);
        seeded.push({ id, versionId });
        await seedDocumentTransition(testPool, id, versionId, issuedAt);
        return id;
      };

      const atAsOf = await insertIssued(0, asOf, asOf);
      const mostRecentlyIssued = await insertIssued(1, '2026-12-12T10:00:00Z', '2026-12-12T11:00:00Z');
      const oldestIncluded = await insertIssued(2, '2026-12-06T16:00:00Z', '2026-12-07T08:00:00Z');
      const excludedBeforeWindow = await insertIssued(3, '2026-12-06T15:59:59.999Z', '2026-12-07T08:00:00Z');
      const excludedAfterAsOf = await insertIssued(4, '2026-12-13T12:00:00.001Z', '2026-12-13T12:01:00Z');
      const noSuccessfulTransition = ids[5];
      if (noSuccessfulTransition === undefined) throw new Error('Missing unissued document fixture id');
      await seedDocument(testPool, noSuccessfulTransition, 'ISSUED', 'SUCCEEDED', 'WB-ISSUED-WITHOUT-FACT');

      for (let index = 0; index < 17; index += 1) {
        const day = String(9 + Math.floor(index / 6)).padStart(2, '0');
        const hour = String(8 + (index % 6)).padStart(2, '0');
        await insertIssued(index + 6, `2026-12-${day}T${hour}:00:00Z`, asOf);
      }

      const repeatedChannelDocument = seeded.find((entry) => entry.id === mostRecentlyIssued);
      if (repeatedChannelDocument === undefined) throw new Error('Missing repeated-channel document fixture');
      await testPool.query(
        `INSERT INTO documents.issue_attempt (id,organization_id,version_id,channel,recipient_fingerprint,status) VALUES
         ($1,$2,$3,'EMAIL','buyer-a','SENT'),($4,$2,$3,'EMAIL','buyer-b','SENT'),($5,$2,$3,'PORTAL','buyer-a','SENT')`,
        [randomUUID(), organizationId, repeatedChannelDocument.versionId, randomUUID(), randomUUID()],
      );

      const response = await request(requireBaseUrl(baseUrl), `/api/v2/workbench/summary?asOf=${encodeURIComponent(asOf)}`, requireSession(viewer));
      expect(response.status).toBe(200);
      const recentlyIssued = (response.body.documents as { recentlyIssued: { count: number; items: Array<Record<string, unknown>> } }).recentlyIssued;
      expect(recentlyIssued.count).toBe(21);
      expect(recentlyIssued.items).toHaveLength(20);
      expect(recentlyIssued.items.slice(0, 2).map((item) => item.id)).toEqual([atAsOf, mostRecentlyIssued]);
      // The exact lower-bound fact contributes to count but is the 21st card, beyond the item cap.
      expect(recentlyIssued.items.some((item) => item.id === oldestIncluded)).toBe(false);
      expect(recentlyIssued.items.some((item) => item.id === excludedBeforeWindow)).toBe(false);
      expect(recentlyIssued.items.some((item) => item.id === excludedAfterAsOf)).toBe(false);
      expect(recentlyIssued.items.some((item) => item.id === noSuccessfulTransition)).toBe(false);
      const olderButRecentlyUpdated = recentlyIssued.items.find((item) => item.id === documentIssuedId);
      expect(olderButRecentlyUpdated).toMatchObject({ updatedAt: '2026-12-13T11:00:00.000000Z' });
      expect(recentlyIssued.items.findIndex((item) => item.id === documentIssuedId)).toBeGreaterThan(2);
    } finally {
      await testPool.query('UPDATE documents.document SET current_version_id=NULL WHERE id=ANY($1::uuid[])', [ids]);
      await testPool.query('DELETE FROM documents.issue_attempt WHERE version_id IN (SELECT id FROM documents.document_version WHERE document_id=ANY($1::uuid[]))', [ids]);
      await testPool.query('DELETE FROM documents.document_transition WHERE document_id=ANY($1::uuid[])', [ids]);
      await testPool.query('DELETE FROM documents.document_version WHERE document_id=ANY($1::uuid[])', [ids]);
      await testPool.query('DELETE FROM documents.document WHERE id=ANY($1::uuid[])', [ids]);
    }
  });

  it('buckets due milestones by Havana local date across the repeated midnight', async () => {
    const testPool = requirePool(pool);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    await seedDelivery(testPool, ids[0] as string, groupId, 'PLANNED', '2026-11-01T03:59:59.999Z');
    await seedDelivery(testPool, ids[1] as string, groupId, 'PLANNED', '2026-11-01T04:30:00Z');
    await seedDelivery(testPool, ids[2] as string, groupId, 'IN_PROGRESS', '2026-11-01T05:30:00Z');

    const beforeRollback = await request(
      requireBaseUrl(baseUrl),
      '/api/v2/workbench/summary?asOf=2026-11-01T03%3A59%3A59.999Z&timeZone=America%2FHavana',
      requireSession(viewer),
    );
    expect(beforeRollback.status).toBe(200);
    const octoberThirtyFirst = (beforeRollback.body.deliveries as { milestonesDue: { count: number; items: Array<{ id: string }> } }).milestonesDue;
    expect(octoberThirtyFirst.count).toBe(1);
    expect(octoberThirtyFirst.items.map((item) => item.id)).toEqual([ids[0]]);

    const afterRollback = await request(
      requireBaseUrl(baseUrl),
      '/api/v2/workbench/summary?asOf=2026-11-01T05%3A30%3A01Z&timeZone=America%2FHavana',
      requireSession(viewer),
    );
    expect(afterRollback.status).toBe(200);
    const novemberFirst = (afterRollback.body.deliveries as { milestonesDue: { count: number; items: Array<{ id: string }> } }).milestonesDue;
    expect(novemberFirst.count).toBe(2);
    expect(novemberFirst.items.map((item) => item.id)).toEqual(ids.slice(1).reverse());
  });

  it('includes both repeated-midnight local dates in the Havana seven-day issuance window', async () => {
    const testPool = requirePool(pool);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const issuedAt = ['2026-11-01T03:59:59.999Z', '2026-11-01T04:30:00Z', '2026-11-01T05:30:00Z'];
    for (const [index, id] of ids.entries()) {
      const versionId = await seedDocument(testPool, id, 'ISSUED', 'SUCCEEDED', `WB-HAVANA-${index}`);
      await seedDocumentTransition(testPool, id, versionId, issuedAt[index] as string);
    }

    const response = await request(
      requireBaseUrl(baseUrl),
      '/api/v2/workbench/summary?asOf=2026-11-07T15%3A00%3A00Z&timeZone=America%2FHavana',
      requireSession(viewer),
    );
    expect(response.status).toBe(200);
    const recentlyIssued = (response.body.documents as { recentlyIssued: { count: number; items: Array<{ id: string }> } }).recentlyIssued;
    expect(recentlyIssued.count).toBe(2);
    expect(recentlyIssued.items.map((item) => item.id)).toEqual(ids.slice(1).reverse());
  });

  it('fails the authorized summary when a current version belongs to another visible document', async () => {
    const testPool = requirePool(pool);
    const versions = await testPool.query<{ review_version_id: string; render_version_id: string }>(
      `SELECT review.current_version_id AS review_version_id, render.current_version_id AS render_version_id
         FROM documents.document review CROSS JOIN documents.document render
        WHERE review.id=$1 AND render.id=$2`,
      [documentReviewId, documentRenderId],
    );
    const versionsRow = versions.rows[0];
    if (versionsRow === undefined) throw new Error('Workbench document versions were not seeded');
    await testPool.query('UPDATE documents.document SET current_version_id=$1 WHERE id=$2', [versionsRow.render_version_id, documentReviewId]);
    try {
      const response = await request(requireBaseUrl(baseUrl), '/api/v2/workbench/summary?asOf=2026-12-13T12%3A00%3A00Z', requireSession(viewer));
      expect(response.status).toBe(500);
      expect(response.body).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
    } finally {
      await testPool.query('UPDATE documents.document SET current_version_id=$1 WHERE id=$2', [versionsRow.review_version_id, documentReviewId]);
    }
  });

  it('freezes default asOf at request entry when processing crosses local midnight', async () => {
    const testPool = requirePool(pool);
    const beforeMidnight = '2026-12-12T15:59:59.999Z';
    const afterMidnight = '2026-12-12T16:00:00.001Z';
    await seedTask(testPool, requestStartTodayTaskId, 'Before local midnight', viewerId, '2026-12-12T15:59:59.998Z', groupId);
    await seedTask(testPool, requestStartUpcomingTaskId, 'At next local day', viewerId, '2026-12-12T16:00:00Z', groupId);
    controlledRequestStart = beforeMidnight;
    onWorkbenchRequestStart = () => { controlledRequestStart = afterMidnight; };
    try {
      const response = await request(requireBaseUrl(baseUrl), '/api/v2/workbench/summary', requireSession(viewer));
      expect(response.status).toBe(200);
      expect(response.body.asOf).toBe('2026-12-12T15:59:59.999000Z');
      const tasks = response.body.tasks as { today: { items: Array<{ id: string }> }; upcoming: { items: Array<{ id: string }> } };
      expect(tasks.today.items.map((item) => item.id)).toContain(requestStartTodayTaskId);
      expect(tasks.upcoming.items.map((item) => item.id)).toContain(requestStartUpcomingTaskId);
    } finally {
      controlledRequestStart = undefined;
      onWorkbenchRequestStart = undefined;
      await testPool.query('DELETE FROM operations.task WHERE id=ANY($1::uuid[])', [[requestStartTodayTaskId, requestStartUpcomingTaskId]]);
    }
  });

  it('buckets task due dates by Havana local date across the repeated midnight', async () => {
    const testPool = requirePool(pool);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const repeatedTaskIds: string[] = [ids[1] as string, ids[2] as string];
    const url = requireBaseUrl(baseUrl);
    const beforeUrl = '/api/v2/workbench/summary?asOf=2026-11-01T03%3A59%3A59.999Z&timeZone=America%2FHavana';
    const afterUrl = '/api/v2/workbench/summary?asOf=2026-11-01T05%3A30%3A01Z&timeZone=America%2FHavana';
    const baselineBefore = await request(url, beforeUrl, requireSession(viewer));
    expect(baselineBefore.status).toBe(200);
    const baselineBeforeTasks = baselineBefore.body.tasks as {
      today: { count: number };
      upcoming: { count: number };
      overdue: { count: number };
    };
    const baselineAfter = await request(url, afterUrl, requireSession(viewer));
    expect(baselineAfter.status).toBe(200);
    const baselineAfterTasks = baselineAfter.body.tasks as {
      today: { count: number };
      upcoming: { count: number };
      overdue: { count: number };
    };
    try {
      await seedTask(testPool, ids[0] as string, 'Havana previous-day final instant', viewerId, '2026-11-01T03:59:59.999Z', groupId);
      await seedTask(testPool, ids[1] as string, 'Havana first midnight occurrence', viewerId, '2026-11-01T04:30:00Z', groupId);
      await seedTask(testPool, ids[2] as string, 'Havana second midnight occurrence', viewerId, '2026-11-01T05:30:00Z', groupId);
      const beforeRollback = await request(
        url,
        beforeUrl,
        requireSession(viewer),
      );
      expect(beforeRollback.status).toBe(200);
      const beforeTasks = beforeRollback.body.tasks as {
        today: { count: number; items: Array<{ id: string }> };
        upcoming: { count: number; items: Array<{ id: string }> };
        overdue: { count: number; items: Array<{ id: string }> };
      };
      expect(beforeTasks.today.count).toBe(baselineBeforeTasks.today.count + 1);
      expect(beforeTasks.today.items.map((item) => item.id)).toContain(ids[0]);
      expect(beforeTasks.upcoming.count).toBe(baselineBeforeTasks.upcoming.count + 2);
      expect(beforeTasks.upcoming.items.map((item) => item.id).filter((id) => repeatedTaskIds.includes(id))).toEqual(repeatedTaskIds);
      expect(beforeTasks.overdue.count).toBe(baselineBeforeTasks.overdue.count);
      for (const id of ids) expect(beforeTasks.overdue.items.map((item) => item.id)).not.toContain(id);

      const afterRollback = await request(
        url,
        afterUrl,
        requireSession(viewer),
      );
      expect(afterRollback.status).toBe(200);
      const afterTasks = afterRollback.body.tasks as {
        today: { count: number; items: Array<{ id: string }> };
        upcoming: { count: number; items: Array<{ id: string }> };
        overdue: { count: number; items: Array<{ id: string }> };
      };
      expect(afterTasks.today.count).toBe(baselineAfterTasks.today.count + 2);
      expect(afterTasks.today.items.map((item) => item.id).filter((id) => repeatedTaskIds.includes(id))).toEqual(repeatedTaskIds);
      expect(afterTasks.upcoming.count).toBe(baselineAfterTasks.upcoming.count);
      for (const id of ids) expect(afterTasks.upcoming.items.map((item) => item.id)).not.toContain(id);
      expect(afterTasks.overdue.count).toBe(baselineAfterTasks.overdue.count + 1);
      expect(afterTasks.overdue.items.map((item) => item.id)).toContain(ids[0]);
    } finally {
      await testPool.query('DELETE FROM operations.task WHERE id=ANY($1::uuid[])', [ids]);
    }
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
    const deliveryBoundaryIds = [
      '00000000-0000-4000-8000-000000001a57',
      '00000000-0000-4000-8000-000000001a58',
      '00000000-0000-4000-8000-000000001a59',
      '00000000-0000-4000-8000-000000001a5a',
    ];
    await seedTask(testPool, ids[0] as string, 'DST before local day', viewerId, '2026-03-08T04:59:59.999Z', groupId);
    await seedTask(testPool, ids[1] as string, 'DST local day starts', viewerId, '2026-03-08T05:00:00Z', groupId);
    await seedTask(testPool, ids[2] as string, 'DST jump', viewerId, '2026-03-08T07:00:00Z', groupId);
    await seedTask(testPool, ids[3] as string, 'DST next local day', viewerId, '2026-03-09T04:00:00Z', groupId);
    await seedDelivery(testPool, deliveryBoundaryIds[0] as string, groupId, 'PLANNED', '2026-03-08T04:59:59.999Z');
    await seedDelivery(testPool, deliveryBoundaryIds[1] as string, groupId, 'PLANNED', '2026-03-08T05:00:00Z');
    await seedDelivery(testPool, deliveryBoundaryIds[2] as string, groupId, 'IN_PROGRESS', '2026-03-08T07:00:00Z');
    await seedDelivery(testPool, deliveryBoundaryIds[3] as string, groupId, 'IN_PROGRESS', '2026-03-09T04:00:00Z');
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
      const deliveries = response.body.deliveries as { milestonesDue: { count: number; items: Array<{ id: string; milestone: string; plannedAt: string | null }> } };
      expect(deliveries.milestonesDue.count).toBe(2);
      expect(deliveries.milestonesDue.items).toEqual(expect.arrayContaining([
        { id: deliveryBoundaryIds[1], status: 'PLANNED', milestone: 'SHIPPED', plannedAt: '2026-03-08T05:00:00.000000Z', href: `/api/v2/deliveries/${deliveryBoundaryIds[1]}` },
        { id: deliveryBoundaryIds[2], status: 'IN_PROGRESS', milestone: 'SHIPPED', plannedAt: '2026-03-08T07:00:00.000000Z', href: `/api/v2/deliveries/${deliveryBoundaryIds[2]}` },
      ]));
      expect(deliveries.milestonesDue.items.map((item) => item.id)).not.toContain(deliveryBoundaryIds[0]);
      expect(deliveries.milestonesDue.items.map((item) => item.id)).not.toContain(deliveryBoundaryIds[3]);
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
  await seedDocument(pool, documentIssuedId, 'ISSUED', 'SUCCEEDED', 'WB-ISSUED', viewerId, '2026-12-13T11:00:00Z', '2026-12-08T10:00:00Z');
  await seedDocument(pool, documentOutsideScopeId, 'REVIEW_PENDING', 'SUCCEEDED', 'WB-OUTSIDE', topOnlyId);
  await seedDelivery(pool, deliveryId, groupId, 'BLOCKED', '2026-12-13T06:00:00Z');
  await seedDelivery(pool, outsideScopeDeliveryId, otherGroupId, 'BLOCKED', '2026-12-13T06:00:00Z');
  await seedDelivery(pool, '00000000-0000-4000-8000-000000001a53', groupId, 'PLANNED', '2026-12-12T15:59:59.999Z');
  await seedDelivery(pool, '00000000-0000-4000-8000-000000001a54', groupId, 'IN_PROGRESS', '2026-12-13T16:00:00Z');
  await seedDelivery(pool, '00000000-0000-4000-8000-000000001a55', groupId, 'CANCELLED', '2026-12-13T06:00:00Z');
  await seedDelivery(pool, '00000000-0000-4000-8000-000000001a56', groupId, 'COMPLETED', null);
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

async function seedDocument(
  pool: pg.Pool,
  id: string,
  status: string,
  renderStatus: string,
  number: string,
  ownerUserId = viewerId,
  updatedAt = '2026-12-13T05:00:00Z',
  issuedAt?: string,
): Promise<string> {
  const versionId = randomUUID();
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,document_number,created_by,updated_by,updated_at) VALUES ($1,$2,$3,'QT',$4,$5,$6,$7,$8,$8,$9)`, [id, organizationId, orderId, status, ownerUserId, groupId, number, viewerId, updatedAt]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,$4,'workbench-test',1,1,'{}'::jsonb,'fixture-hash',$5,$6)`, [versionId, organizationId, id, status, renderStatus, viewerId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$1 WHERE id=$2`, [versionId, id]);
  if (issuedAt !== undefined) await seedDocumentTransition(pool, id, versionId, issuedAt);
  return versionId;
}

async function seedDocumentTransition(pool: pg.Pool, documentId: string, versionId: string, issuedAt: string): Promise<void> {
  await pool.query(
    `INSERT INTO documents.document_transition (id,organization_id,document_id,version_id,from_status,to_status,command,actor_user_id,request_id,created_at)
     VALUES ($1,$2,$3,$4,'FINALIZED','ISSUED','issue',$5,$6,$7)`,
    [randomUUID(), organizationId, documentId, versionId, viewerId, randomUUID(), issuedAt],
  );
}

async function seedDelivery(pool: pg.Pool, id: string, ownerGroupId: string, status: string, shippedPlannedAt: string | null): Promise<void> {
  const order = id === deliveryId ? orderId : randomUUID();
  if (order !== orderId) await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`, [order, organizationId, customerId, `WORKBENCH-${id.slice(-4)}`, viewerId, ownerGroupId]);
  const completed = status === 'COMPLETED';
  const milestoneStatuses = completed ? ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED'] : ['COMPLETED', 'PENDING', 'PENDING', 'PENDING'];
  await pool.query(`INSERT INTO operations.delivery (id,organization_id,order_id,owner_user_id,owner_group_id,status,current_milestone,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$4,$4)`, [id, organizationId, order, viewerId, ownerGroupId, status, completed ? 'RECEIVED' : 'FOB_COMPLETED']);
  await pool.query(
    `INSERT INTO operations.delivery_milestone (id,organization_id,delivery_id,code,sequence_no,status,planned_at,actual_at,completed_by) VALUES
      ($1,$5,$6,'FOB_COMPLETED',1,$7,'2026-12-04T00:00:00Z','2026-12-04T00:00:00Z',$8),
      ($2,$5,$6,'SHIPPED',2,$9,$10,CASE WHEN $9='COMPLETED' THEN '2026-12-05T00:00:00Z'::timestamptz ELSE NULL END,CASE WHEN $9='COMPLETED' THEN $8 ELSE NULL END),
      ($3,$5,$6,'ARRIVED_PORT',3,$11,NULL,CASE WHEN $11='COMPLETED' THEN '2026-12-06T00:00:00Z'::timestamptz ELSE NULL END,CASE WHEN $11='COMPLETED' THEN $8 ELSE NULL END),
      ($4,$5,$6,'RECEIVED',4,$12,NULL,CASE WHEN $12='COMPLETED' THEN '2026-12-07T00:00:00Z'::timestamptz ELSE NULL END,CASE WHEN $12='COMPLETED' THEN $8 ELSE NULL END)`,
    [randomUUID(), randomUUID(), randomUUID(), randomUUID(), organizationId, id, milestoneStatuses[0], viewerId, milestoneStatuses[1], shippedPlannedAt, milestoneStatuses[2], milestoneStatuses[3]],
  );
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
