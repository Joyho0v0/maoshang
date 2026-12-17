import 'reflect-metadata';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import pg from 'pg';
import type { Observable } from 'rxjs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';
import { loadRuntimeConfig } from '../../apps/api/src/config/runtime-config.js';
import { DeliveryApplicationService } from '../../apps/api/src/modules/operations/delivery/application/delivery.service.js';
import { DeliveryPlanService } from '../../apps/api/src/modules/operations/delivery/application/delivery-plan.service.js';
import { DeliveryProgressService } from '../../apps/api/src/modules/operations/delivery/application/delivery-progress.service.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';
import { hashToken } from '../../apps/api/src/modules/identity/application/session.service.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';
import { PostgresDeliverySnapshotReader } from '../../apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-snapshot.reader.js';
import { canonicalRequestHash } from '../../apps/api/src/common/security/canonical-request.js';
import { IDEMPOTENCY_REPOSITORY, type PostgresIdempotencyRepository } from '../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '00000000-0000-4000-8000-000000001801';
const otherOrganizationId = '00000000-0000-4000-8000-000000001802';
const groupId = '00000000-0000-4000-8000-00000000180A';
const otherGroupId = '00000000-0000-4000-8000-000000001804';
const staleGroupId = '00000000-0000-4000-8000-000000001805';
const viewerId = '00000000-0000-4000-8000-00000000181A';
const noReadId = '00000000-0000-4000-8000-000000001811';
const outOfScopeId = '00000000-0000-4000-8000-000000001812';
const ownerId = '1055104a-5243-533c-9d1a-bfda66fb882a';
const otherOrgViewerId = '00000000-0000-4000-8000-000000001814';
const orderContextViewerId = '0a659b79-1192-5466-be6d-6abfe7805d06';
const deliveryId = '0000000a-0000-4000-8000-00000000182a';
const foreignDeliveryId = '00000000-0000-4000-8000-000000001821';
const orderId = '00000000-0000-4000-8000-000000001830';
const otherOrderId = '00000000-0000-4000-8000-000000001831';
const orderWithoutDeliveryId = '00000000-0000-4000-8000-000000001836';
const activityOrderId = '00000000-0000-4000-8000-000000001835';
const activityDeliveryId = '0000000b-0000-4000-8000-00000000182b';
const activityEventIds = ['00000001-0000-4000-8000-000000001901', '00000002-0000-4000-8000-000000001902'] as const;
const activityRequestIds = ['00000003-0000-4000-8000-000000001903', '00000004-0000-4000-8000-000000001904'] as const;
const activityUncorrelatedEventId = '00000005-0000-4000-8000-000000001905';
const customerId = '00000000-0000-4000-8000-000000001840';
const otherCustomerId = '00000000-0000-4000-8000-000000001841';
const pageDeliveryIds = [
  '00000009-0000-4000-8000-000000001822',
  '00000008-0000-4000-8000-000000001823',
  '00000007-0000-4000-8000-000000001824',
] as const;
type Session = { cookie: string; csrf: string };
type JsonRecord = Record<string, unknown>;
type HttpResult = { statusCode: number; headers: Headers; body: JsonRecord };
let dynamicDeliveryFixtureCleanup: (() => Promise<void>) | undefined;

afterEach(async () => {
  const cleanup = dynamicDeliveryFixtureCleanup;
  dynamicDeliveryFixtureCleanup = undefined;
  await cleanup?.();
});

describe.skipIf(databaseUrl === undefined)('getDeliveryV2 HTTP and PostgreSQL', () => {
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let formalApp: Awaited<ReturnType<typeof createApp>> | undefined;
  let baseUrl: string | undefined;
  let formalBaseUrl: string | undefined;
  let viewer: Session | undefined;
  let noRead: Session | undefined;
  let outOfScope: Session | undefined;
  let otherOrganization: Session | undefined;
  let orderContextViewer: Session | undefined;
  let requestBarrier: RequestBarrierInterceptor | undefined;

  beforeAll(async () => {
    if (databaseUrl === undefined) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    await seedFixture(pool);
    app = await createApp({
      config: loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: databaseUrl, SESSION_SECRET: 'd'.repeat(32), V2_CURSOR_SECRET: 'legacy-short-key' }),
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'delivery-viewer@example.test', subject: 'delivery-viewer', passwordHash: hashControlledPassword('pw') },
        { username: 'delivery-no-read@example.test', subject: 'delivery-no-read', passwordHash: hashControlledPassword('pw') },
        { username: 'delivery-out-of-scope@example.test', subject: 'delivery-out-of-scope', passwordHash: hashControlledPassword('pw') },
        { username: 'delivery-other-org@example.test', subject: 'delivery-other-org', passwordHash: hashControlledPassword('pw') },
        { username: 'delivery-order-context@example.test', subject: 'delivery-order-context', passwordHash: hashControlledPassword('pw') },
      ]),
      localBusinessContract: 'JOYHO40_LOCAL',
    });
    requestBarrier = new RequestBarrierInterceptor();
    app.useGlobalInterceptors(requestBarrier);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    formalApp = await createApp({ config: loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: databaseUrl, SESSION_SECRET: 'f'.repeat(32), V2_CURSOR_SECRET: 'legacy-short-key' }) });
    await formalApp.listen(0, '127.0.0.1');
    formalBaseUrl = await formalApp.getUrl();
    viewer = await login(baseUrl, 'delivery-viewer@example.test');
    noRead = await login(baseUrl, 'delivery-no-read@example.test');
    outOfScope = await login(baseUrl, 'delivery-out-of-scope@example.test');
    otherOrganization = await login(baseUrl, 'delivery-other-org@example.test');
    orderContextViewer = await login(baseUrl, 'delivery-order-context@example.test');
  });

  afterAll(async () => {
    if (formalApp !== undefined) await formalApp.close();
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
  });

  it('updates only the first pending plan under If-Match, serializes concurrent writers, and reauthorizes replay/status', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = '00000000-0000-4000-8000-000000001837';
    const planDeliveryId = '0000000c-0000-4000-8000-00000000182c';
    const planPath = `/api/v2/deliveries/${planDeliveryId}`;
    const mixedCasePlanPath = `/api/v2/deliveries/${planDeliveryId.toUpperCase()}`;
    const eventId = randomUUID();
    const requestIdsByKey = new Map<string, string[]>();
    const headersFor = (key: string, version: number, requestId = randomUUID()) => ({
      'idempotency-key': key,
      'if-match': `"v${version}"`,
      'x-request-id': recordRequestId(requestIdsByKey, key, requestId),
    });
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-PATCH-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-patch-fixture');
    const identityScopeId = randomUUID();

    try {
      await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'user.list','List organization users',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
      await testPool.query(
        `INSERT INTO iam.role_permission (role_id,permission_id)
         SELECT binding.role_id,permission.id FROM iam.user_role_binding binding CROSS JOIN iam.permission permission
          WHERE binding.organization_id=$1::uuid AND binding.user_id=$2::uuid AND permission.code='user.list'
         ON CONFLICT DO NOTHING`,
        [organizationId, orderContextViewerId],
      );
      await testPool.query(
        `INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type)
         VALUES ($1,$2,$3,'USER','ALL_ORG')`,
        [identityScopeId, organizationId, orderContextViewerId],
      );
      await testPool.query(
        `INSERT INTO iam.role_permission (role_id,permission_id)
         SELECT binding.role_id,permission.id FROM iam.user_role_binding binding CROSS JOIN iam.permission permission
          WHERE binding.organization_id=$1::uuid AND binding.user_id=$2::uuid AND permission.code='delivery.update'
         ON CONFLICT DO NOTHING`,
        [organizationId, viewerId],
      );
      const planRowsBefore = await testPool.query<JsonRecord>(
        `SELECT id::text AS id,code,status,planned_at,actual_at,location,note,completed_by::text AS completed_by
           FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid ORDER BY sequence_no,id`,
        [organizationId, planDeliveryId],
      );
      const pendingBefore = planRowsBefore.rows.find((row) => row.status === 'PENDING');
      expect(pendingBefore?.code).toBe('SHIPPED');
      const competingInputs = [
        { key: eventId, body: { plannedAt: '2027-01-03T12:05:06.123456+08:00', location: 'Harbor A', note: 'Gate 1' } },
        { key: randomUUID(), body: { plannedAt: '2027-01-04T05:06:07.654321Z', location: 'Harbor B', note: 'Gate 2' } },
      ] as const;
      const competingResponses = await Promise.all(competingInputs.map(({ key, body }) => request(
        base, 'PATCH', mixedCasePlanPath, session, headersFor(key, 1), body,
      )));
      expect(competingResponses.map(({ statusCode }) => statusCode).sort()).toEqual([200, 412]);

      const winnerIndex = competingResponses.findIndex(({ statusCode }) => statusCode === 200);
      expect(winnerIndex).toBeGreaterThanOrEqual(0);
      const winner = competingInputs[winnerIndex];
      const winnerResponse = competingResponses[winnerIndex];
      const expectedPlannedAt = winner?.body.plannedAt === '2027-01-03T12:05:06.123456+08:00'
        ? '2027-01-03T04:05:06.123456Z'
        : winner?.body.plannedAt;
      if (expectedPlannedAt === '2027-01-03T04:05:06.123456Z') {
        const shanghaiTime = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
        }).format(new Date(expectedPlannedAt));
        expect(shanghaiTime).toBe('03/01/2027, 12:05:06');
      }
      expect(winner).toBeDefined();
      expect(winnerResponse?.headers.get('etag')).toBe('"v2"');
      expect(winnerResponse?.headers.get('cache-control')).toBe('no-store');
      expect(winnerResponse?.body).toMatchObject({
        id: planDeliveryId,
        status: 'PLANNED',
        currentMilestone: 'FOB_COMPLETED',
        version: 2,
        milestones: expect.arrayContaining([expect.objectContaining({
          code: 'SHIPPED', status: 'PENDING', plannedAt: expectedPlannedAt,
          location: winner?.body.location, note: winner?.body.note,
        })]),
      });
      expect((winnerResponse?.body.audit as JsonRecord).createdBy).toMatchObject({ visibility: 'VISIBLE', id: ownerId });
      expect((winnerResponse?.body.audit as JsonRecord).updatedBy).toMatchObject({ visibility: 'VISIBLE', id: orderContextViewerId });
      expect(competingResponses.find(({ statusCode }) => statusCode === 412)?.body).toMatchObject({
        code: 'PRECONDITION_FAILED', status: 412, meta: { kind: 'VERSION_CONFLICT', currentVersion: 2 },
      });

      const factsBeforeDetailRead = await deliveryFacts(testPool, planDeliveryId);
      const writesBeforeDetailRead = await planWriteCounts(testPool, planDeliveryId);
      const detailAfterPatch = await request(base, 'GET', planPath, session);
      expect(detailAfterPatch.statusCode).toBe(200);
      expect(detailAfterPatch.headers.get('etag')).toBe('"v2"');
      expect(detailAfterPatch.headers.get('cache-control')).toBe('no-store');
      expect(detailAfterPatch.body).toMatchObject({ id: planDeliveryId, version: 2, capabilities: ['delivery.readActivity', 'delivery.update'] });
      expect(detailAfterPatch.body.milestones).toEqual(winnerResponse?.body.milestones);
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBeforeDetailRead);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(writesBeforeDetailRead);

      const milestonesAfterRace = await testPool.query<JsonRecord>(
        `SELECT id::text AS id,code,status,planned_at,actual_at,location,note,completed_by::text AS completed_by
           FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid ORDER BY sequence_no,id`,
        [organizationId, planDeliveryId],
      );
      expect(milestonesAfterRace.rows).toHaveLength(planRowsBefore.rows.length);
      expect(milestonesAfterRace.rows.filter((row) => row.code !== 'SHIPPED')).toEqual(planRowsBefore.rows.filter((row) => row.code !== 'SHIPPED'));
      expect(milestonesAfterRace.rows.find((row) => row.code === 'SHIPPED')).toMatchObject({ status: 'PENDING', actual_at: null, completed_by: null });

      const winnerReplay = await request(base, 'PATCH', planPath, session, headersFor(winner!.key, 1), winner!.body);
      expect(winnerReplay.statusCode).toBe(200);
      expect(winnerReplay.headers.get('idempotent-replay')).toBe('true');
      expect(winnerReplay.headers.get('etag')).toBe('"v2"');
      expect(winnerReplay.body.version).toBe(2);
      const detailAfterReplay = await request(base, 'GET', planPath, session);
      expect(detailAfterReplay.statusCode).toBe(200);
      expect(detailAfterReplay.headers.get('etag')).toBe('"v2"');
      expect(detailAfterReplay.body).toEqual(detailAfterPatch.body);
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBeforeDetailRead);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(writesBeforeDetailRead);

      const status = await request(base, 'GET', '/api/v2/commands/status', session, {
        'idempotency-key': winner!.key,
        'x-command-operation': 'updateDeliveryV2',
      });
      expect(status.statusCode).toBe(200);
      expect(status.body).toMatchObject({ state: 'SUCCEEDED', operationId: 'updateDeliveryV2', resource: { resourceType: 'DELIVERY', resourceId: planDeliveryId } });

      const staleFacts = await deliveryFacts(testPool, planDeliveryId);
      const stale = await request(base, 'PATCH', planPath, session, headersFor(randomUUID(), 1), { note: 'must not write' });
      expect(stale.statusCode).toBe(412);
      expect(stale.body).toMatchObject({ code: 'PRECONDITION_FAILED', meta: { currentVersion: 2 } });
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(staleFacts);

      const successorSession = requireSession(viewer);
      const clearLocation = await request(base, 'PATCH', planPath, successorSession, headersFor(randomUUID(), 2), { location: null });
      expect(clearLocation.statusCode).toBe(200);
      expect(clearLocation.body.version).toBe(3);
      expect(clearLocation.body.milestones).toEqual(expect.arrayContaining([expect.objectContaining({
        code: 'SHIPPED', plannedAt: expectedPlannedAt, location: null, note: winner!.body.note,
      })]));
      const clearDateAndNote = await request(base, 'PATCH', planPath, successorSession, headersFor(randomUUID(), 3), { plannedAt: null, note: null });
      expect(clearDateAndNote.statusCode).toBe(200);
      expect(clearDateAndNote.body.version).toBe(4);
      expect(clearDateAndNote.body.milestones).toEqual(expect.arrayContaining([expect.objectContaining({
        code: 'SHIPPED', plannedAt: null, location: null, note: null, actualAt: null,
      })]));

      const countsBeforeReplayAfterSuccessor = await planWriteCounts(testPool, planDeliveryId);
      const factsBeforeReplayAfterSuccessor = await deliveryFacts(testPool, planDeliveryId);
      const replayAfterSuccessor = await request(base, 'PATCH', planPath, session, headersFor(winner!.key, 1), winner!.body);
      expect(replayAfterSuccessor.statusCode).toBe(200);
      expect(replayAfterSuccessor.headers.get('etag')).toBe('"v2"');
      expect(replayAfterSuccessor.headers.get('idempotent-replay')).toBe('true');
      expect(replayAfterSuccessor.body.version).toBe(2);
      expect(replayAfterSuccessor.body.owner).toMatchObject({ visibility: 'VISIBLE', id: ownerId });
      expect((replayAfterSuccessor.body.audit as JsonRecord).createdBy).toMatchObject({ visibility: 'VISIBLE', id: ownerId });
      expect((replayAfterSuccessor.body.audit as JsonRecord).updatedBy).toMatchObject({ visibility: 'VISIBLE', id: orderContextViewerId });
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(countsBeforeReplayAfterSuccessor);
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBeforeReplayAfterSuccessor);

      await testPool.query(`UPDATE operations.delivery SET updated_by=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planDeliveryId, ownerId]);
      const countsBeforeFirstReplay = await planWriteCounts(testPool, planDeliveryId);
      const factsBeforeFirstReplay = await deliveryFacts(testPool, planDeliveryId);
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id='00000000-0000-4000-8000-000000001885'::uuid`);
      await testPool.query(
        `DELETE FROM iam.role_permission rp USING iam.permission p, iam.user_role_binding binding
          WHERE rp.permission_id=p.id AND rp.role_id=binding.role_id AND p.code='user.list'
            AND binding.organization_id=$1::uuid AND binding.user_id=$2::uuid`,
        [organizationId, orderContextViewerId],
      );
      await testPool.query(`DELETE FROM iam.user_data_scope WHERE id=$1::uuid`, [identityScopeId]);
      try {
        const firstReplay = await request(base, 'PATCH', planPath, session, headersFor(winner!.key, 1), winner!.body);
        expect(firstReplay.statusCode).toBe(200);
        expect(firstReplay.headers.get('etag')).toBe('"v2"');
        expect(firstReplay.headers.get('idempotent-replay')).toBe('true');
        expect(firstReplay.body.version).toBe(2);
        expect(firstReplay.body.milestones).toEqual(winnerResponse?.body.milestones);
        expect(firstReplay.body.order).toMatchObject({ visibility: 'REDACTED', id: null, href: null });
        expect(firstReplay.body.owner).toMatchObject({ visibility: 'REDACTED', id: null });
        expect((firstReplay.body.audit as JsonRecord).createdBy).toMatchObject({ visibility: 'REDACTED', id: null });
        expect((firstReplay.body.audit as JsonRecord).updatedBy).toMatchObject({ visibility: 'VISIBLE', id: orderContextViewerId });
        expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(countsBeforeFirstReplay);
        expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBeforeFirstReplay);
      } finally {
        await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id='00000000-0000-4000-8000-000000001885'::uuid`);
      }

      const noPermission = await request(base, 'PATCH', planPath, requireSession(noRead), headersFor(randomUUID(), 4), { note: 'denied' });
      const hidden = await request(base, 'PATCH', planPath, requireSession(outOfScope), headersFor(randomUUID(), 4), { note: 'hidden' });
      expect([noPermission.statusCode, hidden.statusCode]).toEqual([403, 404]);

      const scopeId = '00000000-0000-4000-8000-000000001884';
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [scopeId]);
      try {
        const hiddenReplay = await request(base, 'PATCH', planPath, session, headersFor(winner!.key, 1), winner!.body);
        const hiddenStatus = await request(base, 'GET', '/api/v2/commands/status', session, {
          'idempotency-key': winner!.key,
          'x-command-operation': 'updateDeliveryV2',
        });
        expect(hiddenReplay.statusCode).toBe(404);
        expect(hiddenStatus.statusCode).toBe(404);
        expect(hiddenStatus.body).toMatchObject({ code: 'COMMAND_NOT_FOUND' });
      } finally {
        await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [scopeId]);
      }

      await testPool.query(
        `UPDATE operations.delivery_milestone SET status='COMPLETED',actual_at=clock_timestamp(),completed_by=$3::uuid
          WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='PENDING'`,
        [organizationId, planDeliveryId, orderContextViewerId],
      );
      const noPendingFacts = await deliveryFacts(testPool, planDeliveryId);
      const noPending = await request(base, 'PATCH', planPath, session, headersFor(randomUUID(), 4), { note: 'no pending milestone' });
      expect(noPending.statusCode).toBe(409);
      expect(noPending.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { reasonCode: 'NO_PENDING_MILESTONE' } });
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(noPendingFacts);

      await testPool.query(
        `UPDATE operations.delivery SET status='COMPLETED',current_milestone='RECEIVED'
          WHERE organization_id=$1::uuid AND id=$2::uuid`,
        [organizationId, planDeliveryId],
      );
      const terminalFacts = await deliveryFacts(testPool, planDeliveryId);
      const terminal = await request(base, 'PATCH', planPath, session, headersFor(randomUUID(), 4), { note: 'terminal delivery' });
      expect(terminal.statusCode).toBe(409);
      expect(terminal.body).toMatchObject({ code: 'STATE_CONFLICT', meta: { reasonCode: 'DELIVERY_PLAN_NOT_EDITABLE', currentState: 'COMPLETED' } });
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(terminalFacts);

      const counts = await testPool.query<{ audit_count: string; outbox_count: string; event_count: string }>(
        `SELECT
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid AND action='delivery.plan.updated') AS audit_count,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated') AS outbox_count,
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type IN ('DELIVERY_STARTED','DELIVERY_MILESTONE_COMPLETED')) AS event_count`,
        [organizationId, planDeliveryId],
      );
      expect(counts.rows[0]).toEqual({ audit_count: '3', outbox_count: '3', event_count: '0' });
      const correlations = await testPool.query<{ request_id: string; trace_id: string; command_id: string; outbox_trace_id: string; outbox_payload: JsonRecord }>(
        `SELECT audit.request_id::text AS request_id,audit.trace_id::text AS trace_id,
                command.id::text AS command_id,outbox.payload->>'traceId' AS outbox_trace_id,outbox.payload AS outbox_payload
           FROM audit.audit_event audit
           JOIN integration.idempotency_record command ON command.id=audit.trace_id
           JOIN integration.outbox_event outbox ON outbox.aggregate_id=audit.resource_id
             AND outbox.event_type='delivery.plan.updated'
             AND outbox.payload->>'traceId'=audit.trace_id::text
          WHERE audit.organization_id=$1::uuid AND audit.resource_id=$2::uuid AND audit.action='delivery.plan.updated'`,
        [organizationId, planDeliveryId],
      );
      expect(correlations.rows).toHaveLength(3);
      expect(correlations.rows.every((row) => row.trace_id === row.command_id && row.trace_id === row.outbox_trace_id)).toBe(true);
      expect(correlations.rows.every((row) => Object.keys(row.outbox_payload).sort().join(',') === 'requestId,traceId,version'
        && row.outbox_payload.requestId === row.request_id
        && row.outbox_payload.traceId === row.command_id
        && typeof row.outbox_payload.version === 'number')).toBe(true);
      const activity = await request(base, 'GET', `/api/v2/deliveries/${planDeliveryId}/activity`, session);
      expect(activity.statusCode).toBe(200);
      expect((activity.body.data as JsonRecord[]).map(({ action }) => action)).toEqual(['DELIVERY_PLAN_UPDATED', 'DELIVERY_PLAN_UPDATED', 'DELIVERY_PLAN_UPDATED']);
    } finally {
      await testPool.query(`DELETE FROM iam.user_data_scope WHERE id=$1::uuid`, [identityScopeId]);
      await testPool.query(
        `DELETE FROM iam.role_permission rp USING iam.permission p, iam.user_role_binding binding
          WHERE rp.permission_id=p.id AND rp.role_id=binding.role_id AND p.code='delivery.update'
            AND binding.organization_id=$1::uuid AND binding.user_id=$2::uuid`,
        [organizationId, viewerId],
      );
      await testPool.query(
        `DELETE FROM iam.role_permission rp USING iam.permission p, iam.user_role_binding binding
          WHERE rp.permission_id=p.id AND rp.role_id=binding.role_id AND p.code='user.list'
            AND binding.organization_id=$1::uuid AND binding.user_id=$2::uuid`,
        [organizationId, orderContextViewerId],
      );
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated'`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND operation_id='updateDeliveryV2' AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planOrderId]);
    }
  });

  it('returns generic retryable recovery while owner, same-key observer, and status authorization wait on Delivery; retry writes once', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = randomUUID();
    const planDeliveryId = randomUUID();
    const key = randomUUID();
    const planPath = `/api/v2/deliveries/${planDeliveryId}`;
    const body = { note: 'recover after bounded lock wait' };
    const headers = { 'idempotency-key': key, 'if-match': '"v1"', 'x-request-id': randomUUID() };
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-LOCK-RECOVERY',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-lock-recovery-fixture');

    const lockOwner = await testPool.connect();
    let transactionOpen = false;
    try {
      try {
        await lockOwner.query('BEGIN');
        transactionOpen = true;
        await lockOwner.query(`SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE`, [organizationId, planDeliveryId]);

        const ownerRequest = request(base, 'PATCH', planPath, session, headers, body);
        await waitForIdempotencyRecord(testPool, orderContextViewerId, key);
        await waitForDeliveryLockWait(testPool);
        const observerRequest = request(base, 'PATCH', planPath, session, { ...headers, 'x-request-id': randomUUID() }, body);
        const statusRequest = request(base, 'GET', '/api/v2/commands/status', session, {
          'idempotency-key': key,
          'x-command-operation': 'updateDeliveryV2',
          'x-request-id': randomUUID(),
        });
        const [owner, observer, status] = await Promise.all([ownerRequest, observerRequest, statusRequest]);
        for (const [kind, response] of [['owner', owner], ['observer', observer], ['status', status]] as const) {
          expect(response.statusCode, JSON.stringify({ kind, status: response.statusCode, body: response.body, headers: Object.fromEntries(response.headers) })).toBe(503);
          expect(response.body).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
          if (response.body.meta !== undefined) expect(response.body.meta).toEqual({ kind: 'IDEMPOTENCY', operationId: 'updateDeliveryV2', commandStatusHref: '/api/v2/commands/status' });
        }
        expect(status.body).not.toHaveProperty('meta');
        expect(status.headers.get('content-location')).toBe('/api/v2/commands/status');
        expect(status.headers.get('retry-after')).toBe('1');
      } finally {
        if (transactionOpen) await lockOwner.query('ROLLBACK');
        lockOwner.release();
      }

      const currentStatus = await request(base, 'GET', '/api/v2/commands/status', session, {
        'idempotency-key': key,
        'x-command-operation': 'updateDeliveryV2',
        'x-request-id': randomUUID(),
      });
      expect(currentStatus.statusCode).toBe(200);
      expect(currentStatus.body).toMatchObject({ state: 'RECOVERY_REQUIRED', resource: null, resultHref: null });

      const recovered = await request(base, 'PATCH', planPath, session, { ...headers, 'x-request-id': randomUUID() }, body);
      expect(recovered.statusCode).toBe(200);
      expect(recovered.headers.get('etag')).toBe('"v2"');
      expect(recovered.body.version).toBe(2);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual({ audit_count: '1', outbox_count: '1' });
    } finally {
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('returns retryable generic recovery on a replay authorization timeout and replays the original receipt after release', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = randomUUID();
    const planDeliveryId = randomUUID();
    const key = randomUUID();
    const planPath = `/api/v2/deliveries/${planDeliveryId}`;
    const body = { note: 'replay after bounded lock wait' };
    const headers = { 'idempotency-key': key, 'if-match': '"v1"', 'x-request-id': randomUUID() };
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-REPLAY-LOCK',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-replay-lock-fixture');

    const lockOwner = await testPool.connect();
    let transactionOpen = false;
    try {
      const first = await request(base, 'PATCH', planPath, session, headers, body);
      expect(first.statusCode).toBe(200);
      const countsAfterSave = await planWriteCounts(testPool, planDeliveryId);
      try {
        await lockOwner.query('BEGIN');
        transactionOpen = true;
        await lockOwner.query(`SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE`, [organizationId, planDeliveryId]);

        const replayRequest = request(base, 'PATCH', planPath, session, { ...headers, 'x-request-id': randomUUID() }, body);
        await waitForDeliveryLockWait(testPool);
        const unavailable = await replayRequest;
        expect(unavailable.statusCode, JSON.stringify({ status: unavailable.statusCode, body: unavailable.body, headers: Object.fromEntries(unavailable.headers) })).toBe(503);
        expect(unavailable.body).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
        expect(unavailable.body.meta).toEqual({ kind: 'IDEMPOTENCY', operationId: 'updateDeliveryV2', commandStatusHref: '/api/v2/commands/status' });
      } finally {
        if (transactionOpen) await lockOwner.query('ROLLBACK');
        lockOwner.release();
      }

      const replayed = await request(base, 'PATCH', planPath, session, { ...headers, 'x-request-id': randomUUID() }, body);
      expect(replayed.statusCode).toBe(200);
      expect(replayed.headers.get('etag')).toBe(first.headers.get('etag'));
      expect(replayed.headers.get('idempotent-replay')).toBe('true');
      expect(replayed.body).toEqual(first.body);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(countsAfterSave);
    } finally {
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('returns retryable recovery to guarded same-key observers while the owner later commits successfully', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = randomUUID();
    const planDeliveryId = randomUUID();
    const key = randomUUID();
    const planPath = `/api/v2/deliveries/${planDeliveryId}`;
    const body = { note: 'guarded observer timeout while owner commits' };
    const patchHeaders = { 'idempotency-key': key, 'if-match': '"v1"' };
    const lookupHeaders = { 'idempotency-key': key, 'x-command-operation': 'updateDeliveryV2' };
    const planService = app!.get(DeliveryPlanService);
    const updatePlan = planService.updatePlan.bind(planService);
    let signalOwnerReached!: () => void;
    let releaseOwnerGate!: () => void;
    const ownerReachedGate = new Promise<void>((resolve) => { signalOwnerReached = resolve; });
    const ownerGate = new Promise<void>((resolve) => { releaseOwnerGate = resolve; });
    const holdOwner = vi.spyOn(planService, 'updatePlan').mockImplementation(async (input) => {
      const result = await updatePlan(input);
      if (input.deliveryId === planDeliveryId) {
        signalOwnerReached();
        await ownerGate;
      }
      return result;
    });
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-GUARDED-OBSERVER',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-guarded-observer');

    const duplicateRequestId = randomUUID();
    const statusRequestId = randomUUID();
    const barriers = requireBarrier(requestBarrier);
    const duplicateBarrier = barriers.block(duplicateRequestId);
    const statusBarrier = barriers.block(statusRequestId);
    const duplicateRequest = request(base, 'PATCH', planPath, session, { ...patchHeaders, 'x-request-id': duplicateRequestId }, body);
    const statusRequest = request(base, 'GET', '/api/v2/commands/status', session, { ...lookupHeaders, 'x-request-id': statusRequestId });
    let ownerRequest: Promise<HttpResult> | undefined;
    const autoRelease = setTimeout(() => releaseOwnerGate(), 3_500);

    try {
      await Promise.race([
        Promise.all([duplicateBarrier.reached, statusBarrier.reached]),
        new Promise((_, reject) => setTimeout(() => reject(new Error('observer requests did not reach the post-Guard barrier')), 2_000)),
      ]);
      ownerRequest = request(base, 'PATCH', planPath, session, patchHeaders, body);
      await ownerReachedGate;

      duplicateBarrier.release();
      statusBarrier.release();
      const [duplicate, status] = await Promise.all([duplicateRequest, statusRequest]);

      expect(duplicate.statusCode).toBe(503);
      expect(duplicate.body).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
      expect(duplicate.body.meta).toEqual({ kind: 'IDEMPOTENCY', operationId: 'updateDeliveryV2', commandStatusHref: '/api/v2/commands/status' });
      expect(status.statusCode).toBe(503);
      expect(status.body).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
      expect(status.body).not.toHaveProperty('meta');
      expect(status.headers.get('content-location')).toBe('/api/v2/commands/status');
      expect(status.headers.get('retry-after')).toBe('1');

      releaseOwnerGate();
      const owner = await ownerRequest;
      expect(owner.statusCode).toBe(200);
      expect(owner.headers.get('etag')).toBe('"v2"');
      const finalStatus = await request(base, 'GET', '/api/v2/commands/status', session, lookupHeaders);
      expect(finalStatus.statusCode).toBe(200);
      expect(finalStatus.body).toMatchObject({ state: 'SUCCEEDED', httpStatus: 200 });
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual({ audit_count: '1', outbox_count: '1' });
    } finally {
      clearTimeout(autoRelease);
      releaseOwnerGate();
      duplicateBarrier.release();
      statusBarrier.release();
      await Promise.allSettled([ownerRequest, duplicateRequest, statusRequest]);
      holdOwner.mockRestore();
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('rolls back plan, audit, and outbox writes when the in-transaction success receipt violates the contract', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = randomUUID();
    const planDeliveryId = randomUUID();
    const key = randomUUID();
    const planPath = `/api/v2/deliveries/${planDeliveryId}`;
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-CONTRACT-FAILURE',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-contract-failure-fixture');
    const factsBefore = await deliveryFacts(testPool, planDeliveryId);
    const countsBefore = await planWriteCounts(testPool, planDeliveryId);
    const planService = app!.get(DeliveryPlanService);
    const updatePlan = planService.updatePlan.bind(planService);
    const invalidReceipt = vi.spyOn(planService, 'updatePlan').mockImplementation(async (input) => ({
      ...await updatePlan(input),
      unexpectedContractField: true,
    } as Awaited<ReturnType<DeliveryPlanService['updatePlan']>>));

    try {
      const response = await request(base, 'PATCH', planPath, session, {
        'idempotency-key': key,
        'if-match': '"v1"',
        'x-request-id': randomUUID(),
      }, { note: 'must rollback when response contract fails' });
      expect(response.statusCode).toBe(500);
      expect(response.body).toMatchObject({ code: 'INTERNAL_ERROR' });
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBefore);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(countsBefore);

      const commandState = await testPool.query<{ state: string }>(
        `SELECT state FROM integration.idempotency_record
          WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND operation_id='updateDeliveryV2'
            AND resource_type='DELIVERY' AND resource_id=$3::uuid`,
        [organizationId, orderContextViewerId, planDeliveryId],
      );
      expect(commandState.rows).toHaveLength(1);
      expect(commandState.rows[0]?.state).toBe('FAILED');
      expect(commandState.rows[0]?.state).not.toBe('SUCCEEDED');

      invalidReceipt.mockRestore();
      const terminalStatus = await request(base, 'GET', '/api/v2/commands/status', session, {
        'idempotency-key': key,
        'x-command-operation': 'updateDeliveryV2',
        'x-request-id': randomUUID(),
      });
      expect(terminalStatus.statusCode).toBe(200);
      expect(terminalStatus.body).toMatchObject({
        state: 'FAILED',
        httpStatus: 500,
        problem: { status: 500, code: 'INTERNAL_ERROR', retryable: false },
      });
    } finally {
      invalidReceipt.mockRestore();
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('rejects a plan update when the authenticated session expires while waiting for the Delivery lock', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = '00000000-0000-4000-8000-000000001838';
    const planDeliveryId = '0000000d-0000-4000-8000-00000000182d';
    const locker = await testPool.connect();
    const priorSession = await testPool.query<{ id: string; expires_at: Date }>(
      `SELECT id::text AS id,expires_at FROM iam.session
        WHERE token_hash=$1 AND revoked_at IS NULL`,
      [sessionTokenHash(session)],
    );
    const sessionRow = priorSession.rows[0];
    expect(sessionRow).toBeDefined();
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-EXPIRY-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-expiry-fixture');
    const before = await deliveryFacts(testPool, planDeliveryId);
    let responsePromise: Promise<HttpResult> | undefined;

    try {
      await locker.query('BEGIN');
      await locker.query(
        'SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE',
        [organizationId, planDeliveryId],
      );
      const expiring = await testPool.query<{ expires_at: Date }>(
        `UPDATE iam.session SET expires_at=clock_timestamp()+interval '900 milliseconds'
          WHERE token_hash=$1 RETURNING expires_at`,
        [sessionTokenHash(session)],
      );
      const expiresAt = expiring.rows[0]?.expires_at;
      expect(expiresAt).toBeInstanceOf(Date);

      responsePromise = request(base, 'PATCH', `/api/v2/deliveries/${planDeliveryId}`, session, {
        'idempotency-key': randomUUID(), 'if-match': '"v1"', 'x-request-id': randomUUID(),
      }, { note: 'must not write after session expiry' });

      const waitDeadline = Date.now() + 700;
      let reachedDeliveryLock = false;
      while (Date.now() < waitDeadline) {
        const waiting = await testPool.query<{ waiting: boolean; before_expiry: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM pg_stat_activity
              WHERE wait_event_type='Lock'
                AND query ILIKE '%operations.delivery%'
                AND query ILIKE '%FOR UPDATE%'
           ) AS waiting,
           clock_timestamp() < $1::timestamptz AS before_expiry`,
          [expiresAt],
        );
        if (waiting.rows[0]?.waiting === true) {
          reachedDeliveryLock = true;
          expect(waiting.rows[0].before_expiry).toBe(true);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(reachedDeliveryLock).toBe(true);

      const remaining = await testPool.query<{ milliseconds: number }>(
        `SELECT GREATEST(0,ceil(extract(epoch FROM ($1::timestamptz-clock_timestamp()))*1000))::int AS milliseconds`,
        [expiresAt],
      );
      await new Promise((resolve) => setTimeout(resolve, Number(remaining.rows[0]?.milliseconds ?? 0) + 25));
      await locker.query('COMMIT');

      const response = await responsePromise;
      const after = await deliveryFacts(testPool, planDeliveryId);
      expect(response.statusCode).toBe(401);
      expect(response.body).toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
      expect(after).toEqual(before);
    } finally {
      await locker.query('ROLLBACK').catch(() => undefined);
      locker.release();
      if (sessionRow !== undefined) {
        await testPool.query('UPDATE iam.session SET expires_at=$2 WHERE id=$1::uuid', [sessionRow.id, sessionRow.expires_at]);
      }
      await responsePromise?.catch(() => undefined);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated'`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND operation_id='updateDeliveryV2' AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planOrderId]);
    }
  });

  it('revalidates the session after the guard when revocation commits before the Identity lock', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = '00000000-0000-4000-8000-00000000183a';
    const planDeliveryId = '0000000f-0000-4000-8000-00000000182f';
    const requestId = randomUUID();
    const idempotencyKey = randomUUID();
    const originalSession = await testPool.query<{ revoked_at: Date | null }>(
      'SELECT revoked_at FROM iam.session WHERE token_hash=$1',
      [sessionTokenHash(session)],
    );
    expect(originalSession.rows).toHaveLength(1);
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-REVOKE-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-revoke-fixture');
    const factsBefore = await deliveryFacts(testPool, planDeliveryId);
    const barrier = requireBarrier(requestBarrier).block(requestId);
    let releaseBarrier: (() => void) | undefined = barrier.release;
    let responsePromise: Promise<HttpResult> | undefined;

    try {
      responsePromise = request(base, 'PATCH', `/api/v2/deliveries/${planDeliveryId}`, session, {
        'idempotency-key': idempotencyKey, 'if-match': '"v1"', 'x-request-id': requestId,
      }, { note: 'must not write after revocation' });
      await barrier.reached;

      const revoked = await testPool.query<{ id: string }>(
        `UPDATE iam.session SET revoked_at=clock_timestamp()
          WHERE token_hash=$1 AND revoked_at IS NULL
          RETURNING id::text AS id`,
        [sessionTokenHash(session)],
      );
      expect(revoked.rows).toHaveLength(1);
      releaseBarrier();
      releaseBarrier = undefined;

      const response = await responsePromise;
      expect(response.statusCode).toBe(401);
      expect(response.body).toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
      expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(factsBefore);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual({ audit_count: '0', outbox_count: '0' });
    } finally {
      releaseBarrier?.();
      await responsePromise?.catch(() => undefined);
      await testPool.query('UPDATE iam.session SET revoked_at=$2 WHERE token_hash=$1', [sessionTokenHash(session), originalSession.rows[0]!.revoked_at]);
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('lets an Identity-locked update finish while later session revocation waits', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = '00000000-0000-4000-8000-00000000183b';
    const planDeliveryId = '00000010-0000-4000-8000-000000001830';
    const idempotencyKey = randomUUID();
    const originalSession = await testPool.query<{ revoked_at: Date | null }>(
      'SELECT revoked_at FROM iam.session WHERE token_hash=$1',
      [sessionTokenHash(session)],
    );
    expect(originalSession.rows).toHaveLength(1);
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-LOCK-ORDER-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-lock-order-fixture');
    const before = await deliveryFacts(testPool, planDeliveryId);
    const locker = await testPool.connect();
    const revoker = await testPool.connect();
    let responsePromise: Promise<HttpResult> | undefined;
    let revocationPromise: Promise<pg.QueryResult<{ id: string }>> | undefined;

    try {
      await locker.query('BEGIN');
      await locker.query(
        'SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE',
        [organizationId, planDeliveryId],
      );
      responsePromise = request(base, 'PATCH', `/api/v2/deliveries/${planDeliveryId}`, session, {
        'idempotency-key': idempotencyKey, 'if-match': '"v1"', 'x-request-id': randomUUID(),
      }, { note: 'Identity lock wins before revocation' });
      await waitForQueryLock(testPool, 'operations.delivery');

      revocationPromise = revoker.query<{ id: string }>(
        `UPDATE iam.session SET revoked_at=clock_timestamp()
          WHERE token_hash=$1 AND revoked_at IS NULL
          RETURNING id::text AS id`,
        [sessionTokenHash(session)],
      );
      await waitForQueryLock(testPool, 'UPDATE iam.session SET revoked_at');
      await locker.query('COMMIT');

      const response = await responsePromise;
      const revoked = await revocationPromise;
      expect(response.statusCode).toBe(200);
      expect(response.body).toMatchObject({ id: planDeliveryId, version: 2 });
      expect(revoked.rows).toHaveLength(1);
      expect(await planWriteCounts(testPool, planDeliveryId)).toEqual({ audit_count: '1', outbox_count: '1' });
      expect(await deliveryFacts(testPool, planDeliveryId)).not.toEqual(before);
    } finally {
      await locker.query('ROLLBACK').catch(() => undefined);
      await revocationPromise?.catch(() => undefined);
      await responsePromise?.catch(() => undefined);
      locker.release();
      revoker.release();
      await testPool.query('UPDATE iam.session SET revoked_at=$2 WHERE token_hash=$1', [sessionTokenHash(session), originalSession.rows[0]!.revoked_at]);
      await cleanupDeliveryPlanFixture(testPool, planOrderId, planDeliveryId, orderContextViewerId);
    }
  });

  it('rolls back Delivery and audit writes when audit or outbox persistence fails', async () => {
    const testPool = requirePool(pool);
    const base = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const planOrderId = '00000000-0000-4000-8000-000000001839';
    const planDeliveryId = '0000000e-0000-4000-8000-00000000182e';
    const suffix = randomUUID().replaceAll('-', '');
    const failures = [
      { functionName: `reject_delivery_audit_${suffix}`, triggerName: `reject_delivery_audit_${suffix}`, table: 'audit.audit_event', predicate: "NEW.action='delivery.plan.updated'" },
      { functionName: `reject_delivery_outbox_${suffix}`, triggerName: `reject_delivery_outbox_${suffix}`, table: 'integration.outbox_event', predicate: "NEW.event_type='delivery.plan.updated'" },
    ] as const;
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PLAN-ROLLBACK-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [planOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, planDeliveryId, planOrderId, ownerId, groupId, 'delivery-plan-rollback-fixture');
    let version = 1;

    try {
      for (const failure of failures) {
        const before = await deliveryFacts(testPool, planDeliveryId);
        const countsBefore = await planWriteCounts(testPool, planDeliveryId);
        const key = randomUUID();
        const body = { note: `rollback when ${failure.table} fails` };
        await testPool.query(
          `CREATE FUNCTION public.${failure.functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
           BEGIN
             IF ${failure.predicate} THEN RAISE EXCEPTION 'injected Delivery persistence failure' USING ERRCODE='XX000'; END IF;
             RETURN NEW;
           END $$`,
        );
        await testPool.query(
          `CREATE TRIGGER ${failure.triggerName} BEFORE INSERT ON ${failure.table}
           FOR EACH ROW EXECUTE FUNCTION public.${failure.functionName}()`,
        );
        try {
          const response = await request(base, 'PATCH', `/api/v2/deliveries/${planDeliveryId}`, session, {
            'idempotency-key': key, 'if-match': `"v${version}"`, 'x-request-id': randomUUID(),
          }, body);
          expect(response.statusCode).toBe(503);
          expect(response.body).toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE', status: 503, retryable: true });
          expect(response.body.meta).toEqual({ kind: 'IDEMPOTENCY', operationId: 'updateDeliveryV2', commandStatusHref: '/api/v2/commands/status' });
          expect(await deliveryFacts(testPool, planDeliveryId)).toEqual(before);
          expect(await planWriteCounts(testPool, planDeliveryId)).toEqual(countsBefore);
        } finally {
          await testPool.query(`DROP TRIGGER IF EXISTS ${failure.triggerName} ON ${failure.table}`);
          await testPool.query(`DROP FUNCTION IF EXISTS public.${failure.functionName}()`);
        }
        const recovered = await request(base, 'PATCH', `/api/v2/deliveries/${planDeliveryId}`, session, {
          'idempotency-key': key, 'if-match': `"v${version}"`, 'x-request-id': randomUUID(),
        }, body);
        version += 1;
        expect(recovered.statusCode).toBe(200);
        expect(recovered.headers.get('etag')).toBe(`"v${version}"`);
        expect(await planWriteCounts(testPool, planDeliveryId)).toEqual({ audit_count: String(Number(countsBefore.audit_count) + 1), outbox_count: String(Number(countsBefore.outbox_count) + 1) });
      }
    } finally {
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated'`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND operation_id='updateDeliveryV2' AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, planOrderId]);
    }
  });

  it('returns order context only when both the order and its Delivery are currently visible', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const before = await deliveryFacts(testPool, deliveryId);
    const requestId = '00000000-0000-4000-8000-000000001895';
    const response = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery`, requireSession(orderContextViewer), { 'x-request-id': requestId });

    expect(response.statusCode).toBe(200);
    expect(response.headers.get('etag')).toBe('"v1"');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(response.body).toMatchObject({ id: deliveryId, order: { visibility: 'VISIBLE', id: orderId } });
    expect(response.body.capabilities).toEqual(['delivery.readActivity']);

    const noOrderPermission = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery`, requireSession(viewer));
    const unknownOrderQuery = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery?unexpected=1`, requireSession(orderContextViewer));
    const foreignOrder = await request(client, 'GET', `/api/v2/orders/${otherOrderId}/delivery`, requireSession(orderContextViewer));
    const missingOrder = await request(client, 'GET', '/api/v2/orders/00000000-0000-4000-8000-000000001899/delivery', requireSession(orderContextViewer));
    const noDelivery = await request(client, 'GET', `/api/v2/orders/${orderWithoutDeliveryId}/delivery`, requireSession(orderContextViewer));
    const deliveryScopeId = '00000000-0000-4000-8000-000000001884';
    const orderScopeId = '00000000-0000-4000-8000-000000001885';
    await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [deliveryScopeId]);
    let hiddenDelivery: HttpResult;
    try {
      hiddenDelivery = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery`, requireSession(orderContextViewer));
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [deliveryScopeId]);
    }
    await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [orderScopeId]);
    let hiddenOrder: HttpResult;
    const evidenceFileId = randomUUID();
    const evidenceLinkId = randomUUID();
    try {
      await testPool.query(
        'INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [evidenceFileId, organizationId, viewerId, groupId, `private/hidden-order-evidence-${randomUUID()}`, 'proof.pdf', 'application/pdf', 32, 'AVAILABLE'],
      );
      await testPool.query(
        'INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [evidenceLinkId, organizationId, evidenceFileId, 'DELIVERY', deliveryId, 'MILESTONE_EVIDENCE', viewerId, ownerId, groupId],
      );
      hiddenOrder = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery`, requireSession(orderContextViewer));
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [orderScopeId]);
      await testPool.query(`DELETE FROM files.file_link WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, evidenceLinkId]);
      await testPool.query(`DELETE FROM files.file_object WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, evidenceFileId]);
    }
    expect([noOrderPermission.statusCode, unknownOrderQuery.statusCode, foreignOrder.statusCode, missingOrder.statusCode, noDelivery.statusCode, hiddenDelivery.statusCode, hiddenOrder.statusCode]).toEqual([404, 400, 404, 404, 404, 404, 404]);
    expect(noDelivery.body).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
    expect(missingOrder.body).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
    expect(hiddenOrder.body).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
    expect(hiddenOrder.body.code).toBe(noDelivery.body.code);
    expect(await deliveryFacts(testPool, deliveryId)).toEqual(before);
  });

  it('lists only request-correlated Delivery domain events with stable scoped cursors and no write side effects', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    await seedActivityDelivery(testPool);
    const before = await deliveryFacts(testPool, activityDeliveryId);
    const session = requireSession(viewer);
    const originalCursorSecret = process.env.V2_CURSOR_SECRET;
    delete process.env.V2_CURSOR_SECRET;
    try {
      const allCorrelatedEvents = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity`, session);
      expect(allCorrelatedEvents.statusCode).toBe(200);
      expect((allCorrelatedEvents.body.data as JsonRecord[]).map((row) => row.id)).toEqual([activityEventIds[1], activityEventIds[0]]);

      const requestId = '00000000-0000-4000-8000-000000001896';
      const first = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=1`, session, { 'x-request-id': requestId });

      expect(first.statusCode).toBe(200);
      expect(first.headers.get('cache-control')).toBe('no-store');
      expect(first.headers.get('x-request-id')).toBe(requestId);
      expect(first.body).toMatchObject({
        data: [{
          id: activityEventIds[1], action: 'DELIVERY_MILESTONE_COMPLETED', actor: { visibility: 'REDACTED', id: null, label: null },
          reason: null, note: null, occurredAt: '2026-12-04T00:06:00.000123Z', requestId: activityRequestIds[1],
        }],
        page: { hasNext: true },
      });
      const cursor = stringField(first.body.page as JsonRecord, 'nextCursor');
      const second = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(cursor)}`, session);
      expect(second.statusCode).toBe(200);
      expect(second.body).toMatchObject({
        data: [{
          id: activityEventIds[0], action: 'DELIVERY_STARTED', actor: { visibility: 'VISIBLE', id: viewerId.toLowerCase(), label: 'Delivery Viewer' },
          reason: null, note: null, occurredAt: '2026-12-04T00:06:00.000123Z', requestId: activityRequestIds[0],
        }],
        page: { hasNext: false, nextCursor: null },
      });
      const ascending = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?sort=occurredAt%2Cid`, session);
      expect(ascending.statusCode).toBe(200);
      expect((ascending.body.data as JsonRecord[]).map((row) => row.id)).toEqual([activityEventIds[0], activityEventIds[1]]);

      const changedSize = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=2&page%5Bafter%5D=${encodeURIComponent(cursor)}`, session);
      const unknownQuery = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?filter%5Baction%5D=DELIVERY_STARTED`, session);
      const unknownSort = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?sort=action,id`, session);
      const invalidSize = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=0`, session);
      const invalidCursor = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bafter%5D=invalid-cursor`, session);
      expect([unknownQuery.statusCode, unknownSort.statusCode, invalidSize.statusCode]).toEqual([400, 400, 400]);
      expectInvalidCursorProblem(changedSize, cursor);
      expectInvalidCursorFormatProblem(invalidCursor);

      const [, cursorPayload, cursorSignature] = cursor.split('.');
      expect(cursorPayload).toBeDefined();
      expect(cursorSignature).toBeDefined();
      const tamperedSignature = `${cursorSignature?.[0] === 'A' ? 'B' : 'A'}${cursorSignature?.slice(1) ?? ''}`;
      const badSignatureCursor = `v2.${cursorPayload}.${tamperedSignature}`;
      const badSignature = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bafter%5D=${encodeURIComponent(badSignatureCursor)}`, session);
      expectInvalidCursorProblem(badSignature, badSignatureCursor);

      const parsedCursor = JSON.parse(Buffer.from(cursorPayload as string, 'base64url').toString('utf8')) as JsonRecord;
      const lastTuple = parsedCursor.lastTuple as JsonRecord;
      const forgedPayload = Buffer.from(JSON.stringify({ ...parsedCursor, lastTuple: { ...lastTuple, id: activityEventIds[0] } }), 'utf8').toString('base64url');
      const knownKeySignature = createHmac('sha256', 'local-v2-cursor-secret').update(forgedPayload).digest('base64url');
      const knownKeyCursor = `v2.${forgedPayload}.${knownKeySignature}`;
      const knownKeyForgery = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bafter%5D=${encodeURIComponent(knownKeyCursor)}`, session);
      expectInvalidCursorProblem(knownKeyForgery, knownKeyCursor);

      const crossDeliveryCursor = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}/activity?page%5Bafter%5D=${encodeURIComponent(cursor)}`, session);
      expectInvalidCursorProblem(crossDeliveryCursor, cursor);

      const groupScopeId = '00000000-0000-4000-8000-000000001880';
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET' WHERE id=$1::uuid`, [groupScopeId]);
      await testPool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1,$2,$3)`, [groupScopeId, organizationId, groupId]);
      try {
        const changedScope = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(cursor)}`, session);
        const visibleGroup = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity`, session);
        expectInvalidCursorProblem(changedScope, cursor);
        expect(visibleGroup.statusCode).toBe(200);
        await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id=$1::uuid`, [groupScopeId]);
        const emptyGroup = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity`, session);
        expect(emptyGroup.statusCode).toBe(404);
      } finally {
        await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id=$1::uuid`, [groupScopeId]);
        await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [groupScopeId]);
      }

      const version = await testPool.query<{ authz_version: string }>(`SELECT authz_version::text AS authz_version FROM iam.user_account WHERE id=$1::uuid`, [viewerId]);
      const oldAuthzVersion = Number(version.rows[0]?.authz_version);
      await testPool.query(`UPDATE iam.user_account SET authz_version=$2 WHERE id=$1::uuid`, [viewerId, oldAuthzVersion + 1]);
      await testPool.query(`UPDATE iam.session SET authz_version=$2 WHERE user_id=$1::uuid`, [viewerId, oldAuthzVersion + 1]);
      try {
        const changedAuthzVersion = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity?page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(cursor)}`, session);
        expectInvalidCursorProblem(changedAuthzVersion, cursor);
      } finally {
        await testPool.query(`UPDATE iam.user_account SET authz_version=$2 WHERE id=$1::uuid`, [viewerId, oldAuthzVersion]);
        await testPool.query(`UPDATE iam.session SET authz_version=$2 WHERE user_id=$1::uuid`, [viewerId, oldAuthzVersion]);
      }

      const denied = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity`, requireSession(noRead));
      const hiddenOwnScope = await request(client, 'GET', `/api/v2/deliveries/${activityDeliveryId}/activity`, requireSession(outOfScope));
      const hiddenCrossOrganization = await request(client, 'GET', `/api/v2/deliveries/${foreignDeliveryId}/activity`, session);
      const missingDelivery = await request(client, 'GET', '/api/v2/deliveries/00000000-0000-4000-8000-000000001899/activity', session);
      expect([denied.statusCode, hiddenOwnScope.statusCode, hiddenCrossOrganization.statusCode, missingDelivery.statusCode]).toEqual([403, 404, 404, 404]);
      expect(await deliveryFacts(testPool, activityDeliveryId)).toEqual(before);
    } finally {
      if (originalCursorSecret === undefined) delete process.env.V2_CURSOR_SECRET;
      else process.env.V2_CURSOR_SECRET = originalCursorSecret;
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, activityDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, activityDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, activityDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, activityDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, activityOrderId]);
    }
  });

  it('projects delivery.update on direct detail reads only for the current permission and matching Delivery scope', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(viewer);
    const scopeId = '00000000-0000-4000-8000-000000001880';
    const factsBefore = await deliveryFacts(testPool, deliveryId);
    const writesBefore = await planWriteCounts(testPool, deliveryId);
    const roleResult = await testPool.query<{ role_id: string }>(
      `SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid`,
      [organizationId, viewerId],
    );
    expect(roleResult.rows).toHaveLength(1);
    const roleId = roleResult.rows[0]!.role_id;

    const readOnly = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
    expect(readOnly.statusCode).toBe(200);
    expect(readOnly.body.capabilities).toEqual(['delivery.readActivity']);

    try {
      await testPool.query(
        `INSERT INTO iam.role_permission (role_id,permission_id)
         SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.update' ON CONFLICT DO NOTHING`,
        [roleId],
      );
      const allOrganization = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(allOrganization.statusCode).toBe(200);
      expect(allOrganization.headers.get('etag')).toBe('"v1"');
      expect(allOrganization.headers.get('cache-control')).toBe('no-store');
      expect(allOrganization.body.capabilities).toEqual(['delivery.readActivity', 'delivery.update']);

      await testPool.query(
        `DELETE FROM iam.role_permission rp USING iam.permission p
          WHERE rp.permission_id=p.id AND rp.role_id=$1::uuid AND p.code='delivery.update'`,
        [roleId],
      );
      const revokedUpdate = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(revokedUpdate.statusCode).toBe(200);
      expect(revokedUpdate.body.capabilities).toEqual(['delivery.readActivity']);

      await testPool.query(
        `INSERT INTO iam.role_permission (role_id,permission_id)
         SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.update' ON CONFLICT DO NOTHING`,
        [roleId],
      );
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [scopeId]);
      const outsideOwn = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(outsideOwn.statusCode).toBe(404);
      expect(outsideOwn.headers.get('etag')).toBeNull();
      expect(outsideOwn.body).not.toHaveProperty('id');

      await testPool.query(
        `UPDATE operations.delivery SET owner_user_id=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`,
        [organizationId, deliveryId, viewerId],
      );
      const ownMatch = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(ownMatch.statusCode).toBe(200);
      expect(ownMatch.body.capabilities).toEqual(['delivery.readActivity', 'delivery.update']);
      await testPool.query(
        `UPDATE operations.delivery SET owner_user_id=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`,
        [organizationId, deliveryId, ownerId],
      );

      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET' WHERE id=$1::uuid`, [scopeId]);
      await testPool.query(
        `INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1::uuid,$2::uuid,$3::uuid)`,
        [scopeId, organizationId, groupId],
      );
      const matchingGroup = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(matchingGroup.statusCode).toBe(200);
      expect(matchingGroup.body.capabilities).toEqual(['delivery.readActivity', 'delivery.update']);

      await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id=$1::uuid`, [scopeId]);
      const emptyGroup = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(emptyGroup.statusCode).toBe(404);

      await testPool.query(
        `INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1::uuid,$2::uuid,$3::uuid)`,
        [scopeId, organizationId, staleGroupId],
      );
      const wrongGroup = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session);
      expect(wrongGroup.statusCode).toBe(404);

      await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id=$1::uuid`, [scopeId]);
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [scopeId]);
      const crossOrganization = await request(client, 'GET', `/api/v2/deliveries/${foreignDeliveryId}`, session);
      expect(crossOrganization.statusCode).toBe(404);
      expect(crossOrganization.headers.get('etag')).toBeNull();
      expect(crossOrganization.body).not.toHaveProperty('id');
    } finally {
      await testPool.query(`DELETE FROM iam.data_scope_group WHERE organization_id=$1::uuid AND scope_id=$2::uuid`, [organizationId, scopeId]);
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [scopeId]);
      await testPool.query(
        `UPDATE operations.delivery SET owner_user_id=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`,
        [organizationId, deliveryId, ownerId],
      );
      await testPool.query(
        `DELETE FROM iam.role_permission rp USING iam.permission p
          WHERE rp.permission_id=p.id AND rp.role_id=$1::uuid AND p.code='delivery.update'`,
        [roleId],
      );
    }

    expect(await deliveryFacts(testPool, deliveryId)).toEqual(factsBefore);
    expect(await planWriteCounts(testPool, deliveryId)).toEqual(writesBefore);
  });

  it('starts, completes, and skips milestones with RECEIVED as the unique linked Tasks source event', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const progressDeliveryId = randomUUID();
    const progressOrderId = randomUUID();
    const fullDeliveryId = randomUUID();
    const fullOrderId = randomUUID();
    const ownDeliveryId = randomUUID();
    const ownOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    const ownRoleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, outOfScopeId],
    );
    const ownRoleId = ownRoleResult.rows[0]?.role_id;
    expect(ownRoleId).toBeDefined();
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id='00000000-0000-4000-8000-000000001884'::uuid`);
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id='00000000-0000-4000-8000-000000001884'::uuid`);
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=ANY($1::uuid[]) AND rp.permission_id=p.id AND p.code IN ('delivery.progress','delivery.exception')`, [[roleId, ownRoleId]]);
      const deliveryIds = [progressDeliveryId, fullDeliveryId];
      const allDeliveryIds = [...deliveryIds, ownDeliveryId, foreignDeliveryId];
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=ANY($2::uuid[]) AND resource_type='DELIVERY' AND resource_id=ANY($3::uuid[])`, [organizationId, [orderContextViewerId, outOfScopeId], allDeliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, ownDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, allDeliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, allDeliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, allDeliveryIds]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=ANY($2::uuid[])`, [organizationId, allDeliveryIds]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, [progressOrderId, fullOrderId, ownOrderId]]);
    };

    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-PROGRESS-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [progressOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, progressDeliveryId, progressOrderId, ownerId, groupId, 'delivery-progress-http');
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.progress','Progress Delivery',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.exception','Manage delivery exceptions',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code IN ('delivery.progress','delivery.exception') ON CONFLICT DO NOTHING`,
      [roleId],
    );
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.exception' ON CONFLICT DO NOTHING`,
      [ownRoleId],
    );

    const plannedFacts = await deliveryFacts(testPool, progressDeliveryId);
    const readOnlyDetail = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}`, requireSession(viewer));
    expect(readOnlyDetail.statusCode).toBe(200);
    expect(readOnlyDetail.body.capabilities).not.toContain('delivery.start');
    const noProgressPermission = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, requireSession(viewer),
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(noProgressPermission.statusCode).toBe(403);
    const planAndExceptionOnly = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, requireSession(outOfScope),
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(planAndExceptionOnly.statusCode).toBe(403);
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.progress' ON CONFLICT DO NOTHING`,
      [ownRoleId],
    );
    const ownScopeHidden = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, requireSession(outOfScope),
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(ownScopeHidden.statusCode).toBe(404);
    const foreignFacts = await deliveryFacts(testPool, foreignDeliveryId);
    const crossOrganizationProgress = await request(client, 'POST', `/api/v2/deliveries/${foreignDeliveryId}/start`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(crossOrganizationProgress.statusCode).toBe(404);
    expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(plannedFacts);
    expect(await deliveryFacts(testPool, foreignDeliveryId)).toEqual(foreignFacts);

    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [ownOrderId, organizationId, customerId, `DELIVERY-OWN-${randomUUID()}`, outOfScopeId, groupId],
    );
    await seedDelivery(testPool, organizationId, ownDeliveryId, ownOrderId, outOfScopeId, groupId, 'delivery-progress-own-scope');
    const ownStart = await request(client, 'POST', `/api/v2/deliveries/${ownDeliveryId}/start`, requireSession(outOfScope),
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(ownStart.statusCode, JSON.stringify(ownStart.body)).toBe(200);
    expect(ownStart.body).toMatchObject({ status: 'IN_PROGRESS', version: 2 });

    const allOrganizationDetail = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}`, session);
    expect(allOrganizationDetail.statusCode).toBe(200);
    expect(allOrganizationDetail.body.capabilities).toContain('delivery.start');
    const progressScopeId = '00000000-0000-4000-8000-000000001884';
    await testPool.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET' WHERE id=$1::uuid`, [progressScopeId]);
    const emptyGroupDetail = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}`, session);
    const emptyGroupStart = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
    expect(emptyGroupDetail.statusCode).toBe(404);
    expect(emptyGroupStart.statusCode).toBe(404);
    await testPool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1::uuid,$2::uuid,$3::uuid)`, [progressScopeId, organizationId, groupId]);

    const initial = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}`, session);
    expect(initial.statusCode).toBe(200);
    expect(initial.body.capabilities).toContain('delivery.start');
    expect(initial.body.allowedTransitions).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'START', operationId: 'startDeliveryV2' })]));
    const listed = await request(client, 'GET', `/api/v2/deliveries?filter%5BorderId%5D=${progressOrderId}`, session);
    expect(listed.statusCode, JSON.stringify(listed.body)).toBe(200);
    expect(listed.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: progressDeliveryId,
        capabilities: expect.arrayContaining(['delivery.start']),
        allowedTransitions: expect.arrayContaining([expect.objectContaining({ action: 'START', operationId: 'startDeliveryV2' })]),
      }),
    ]));
    const clientTimeStart = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, { actualAt: '2026-12-04T01:00:00Z' });
    expect(clientTimeStart.statusCode).toBe(400);
    for (const milestoneCode of ['FOB_COMPLETED', 'ARRIVED_PORT', 'RECEIVED']) {
      const forbiddenSkip = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/${milestoneCode}/skip`, session,
        { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, { reason: 'Forbidden target.' });
      expect(forbiddenSkip.statusCode).toBe(409);
    }
    const blankSkip = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/skip`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, { reason: ' \t ' });
    expect(blankSkip.statusCode).toBe(400);
    expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(plannedFacts);

    const startKey = randomUUID();
    const startBody = { note: 'Carrier accepted the shipment.' };
    const start = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': startKey, 'if-match': '"v1"' }, startBody);
    expect(start.statusCode, JSON.stringify(start.body)).toBe(200);
    expect(start.body).toMatchObject({ status: 'IN_PROGRESS', version: 2 });
    expect(start.body.capabilities).toContain('delivery.completeMilestone');
    const startReplay = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': startKey, 'if-match': '"v1"' }, startBody);
    expect(startReplay.statusCode).toBe(200);
    expect(startReplay.headers.get('idempotent-replay')).toBe('true');
    expect(startReplay.headers.get('etag')).toBe(start.headers.get('etag'));
    expect(startReplay.body).toEqual(start.body);
    const startFactBinding = await testPool.query<{ delivery_event_id: string; audit_event_id: string | null }>(
      `SELECT de.id::text AS delivery_event_id,ae.after_summary->>'deliveryEventId' AS audit_event_id
         FROM operations.delivery_event de
         LEFT JOIN audit.audit_event ae ON ae.organization_id=de.organization_id
          AND ae.resource_type='DELIVERY' AND ae.resource_id=de.delivery_id
          AND ae.after_summary->>'deliveryEventId'=de.id::text
        WHERE de.organization_id=$1::uuid AND de.delivery_id=$2::uuid
          AND de.event_type='DELIVERY_STARTED' AND de.payload->'event'->>'version'='2'`,
      [organizationId, progressDeliveryId],
    );
    expect(startFactBinding.rows).toHaveLength(1);
    expect(startFactBinding.rows[0]?.audit_event_id).toBe(startFactBinding.rows[0]?.delivery_event_id);

    const startedEvent = await testPool.query<{ id: string; request_id: string; trace_id: string }>(
      `SELECT id::text AS id,request_id::text AS request_id,trace_id::text AS trace_id
         FROM operations.delivery_event
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid
          AND event_type='DELIVERY_STARTED' AND payload->'event'->>'version'='2'`,
      [organizationId, progressDeliveryId],
    );
    const started = startedEvent.rows[0];
    expect(started).toBeDefined();
    await testPool.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,'delivery.started','DELIVERY',$4,'SUCCEEDED',$5::uuid,$6::uuid,'{}'::jsonb,$7::jsonb)`,
      [randomUUID(), organizationId, orderContextViewerId, progressDeliveryId, started!.request_id, started!.trace_id, JSON.stringify({ note: 'Legacy note must lose to the bound fact.' })],
    );
    const legacyOnlyRequestId = randomUUID();
    const legacyOnlyTraceId = randomUUID();
    const legacyOnlyEventId = randomUUID();
    const legacyOnlyPayload = {
      profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'DOMAIN_EVENT',
      organizationId, deliveryId: progressDeliveryId, orderId: progressOrderId,
      event: {
        type: 'DELIVERY_STARTED', deliveryId: progressDeliveryId, status: 'IN_PROGRESS', milestone: null,
        actualAt: '2026-12-04T09:00:00.000000Z', version: 1,
      },
    };
    await testPool.query(
      `INSERT INTO operations.delivery_event
        (id,organization_id,delivery_id,event_type,payload,actor_user_id,request_id,trace_id)
       VALUES ($1,$2,$3,'DELIVERY_STARTED',$4::jsonb,$5,$6::uuid,$7::uuid)`,
      [legacyOnlyEventId, organizationId, progressDeliveryId, JSON.stringify(legacyOnlyPayload), orderContextViewerId, legacyOnlyRequestId, legacyOnlyTraceId],
    );
    await testPool.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,'delivery.started','DELIVERY',$4,'SUCCEEDED',$5::uuid,$6::uuid,'{}'::jsonb,$7::jsonb)`,
      [randomUUID(), organizationId, orderContextViewerId, progressDeliveryId, legacyOnlyRequestId, legacyOnlyTraceId, JSON.stringify({ note: 'Legacy-only note remains readable.' })],
    );
    const activityWithLegacyRows = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}/activity`, session);
    expect(activityWithLegacyRows.statusCode).toBe(200);
    expect(activityWithLegacyRows.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'DELIVERY_STARTED', requestId: started!.request_id, note: 'Carrier accepted the shipment.' }),
      expect.objectContaining({ action: 'DELIVERY_STARTED', requestId: legacyOnlyRequestId, note: 'Legacy-only note remains readable.' }),
    ]));
    await testPool.query('DELETE FROM operations.delivery_event WHERE id=$1::uuid', [legacyOnlyEventId]);
    const startReplayAfterAuditFallback = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': startKey, 'if-match': '"v1"' }, startBody);
    expect(startReplayAfterAuditFallback.statusCode).toBe(200);
    expect(startReplayAfterAuditFallback.headers.get('etag')).toBe(start.headers.get('etag'));
    expect(startReplayAfterAuditFallback.body).toEqual(start.body);

    const highException = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/exceptions`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v2"' }, { category: 'DELAY', severity: 'HIGH', summary: 'Carrier hold' });
    expect(highException.statusCode).toBe(200);
    expect(highException.body).toMatchObject({ status: 'BLOCKED', version: 3 });
    const blockedStartReplay = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session,
      { 'idempotency-key': startKey, 'if-match': '"v1"' }, startBody);
    expect(blockedStartReplay.statusCode).toBe(200);
    expect(blockedStartReplay.headers.get('idempotent-replay')).toBe('true');
    expect(blockedStartReplay.headers.get('etag')).toBe(start.headers.get('etag'));
    expect(blockedStartReplay.body).toMatchObject({ status: 'IN_PROGRESS', version: 2, allowedTransitions: [] });
    expect(blockedStartReplay.body.capabilities).not.toContain('delivery.completeMilestone');
    expect(blockedStartReplay.body).toMatchObject({ milestones: start.body.milestones });
    const highExceptionId = stringField((highException.body.openExceptions as JsonRecord[])[0] ?? {}, 'id');
    const factsAfterBlocker = await deliveryFacts(testPool, progressDeliveryId);
    const staleBlockedProgress = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v2"' }, { actualAt: '2026-12-04T10:00:00.123456+08:00', note: 'Loaded.' });
    expect(staleBlockedProgress.statusCode).toBe(412);
    expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(factsAfterBlocker);
    const blockedProgress = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v3"' }, { actualAt: '2026-12-04T10:00:00.123456+08:00', note: 'Loaded.' });
    expect(blockedProgress.statusCode, JSON.stringify(blockedProgress.body)).toBe(409);
    expect(blockedProgress.body).toMatchObject({ code: 'STATE_CONFLICT' });
    expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(factsAfterBlocker);
    const resolvedException = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/exceptions/${highExceptionId}/resolve`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v3"' }, { resolution: 'Carrier cleared the hold.' });
    expect(resolvedException.statusCode).toBe(200);
    expect(resolvedException.body).toMatchObject({ status: 'IN_PROGRESS', version: 4 });

    const staleProgress = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v3"' }, { actualAt: '2026-12-04T10:00:00.123456+08:00', note: 'Loaded.' });
    expect(staleProgress.statusCode).toBe(412);
    const outOfOrderProgress = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/ARRIVED_PORT/complete`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v4"' }, { actualAt: '2026-12-04T11:00:00.123456+08:00' });
    expect(outOfOrderProgress.statusCode).toBe(409);
    expect(await deliveryFacts(testPool, progressDeliveryId)).toMatchObject({ delivery: expect.objectContaining({ version: 4 }) });

    const shippedKey = randomUUID();
    const shippedBody = { actualAt: '2026-12-04T10:00:00.123456+08:00', location: ' ', note: ' ' };
    const shipped = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': shippedKey, 'if-match': '"v4"' }, shippedBody);
    expect(shipped.statusCode, JSON.stringify(shipped.body)).toBe(200);
    expect(shipped.body).toMatchObject({ status: 'IN_PROGRESS', currentMilestone: 'SHIPPED', version: 5 });
    expect(shipped.body.milestones).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'SHIPPED', status: 'COMPLETED', actualAt: '2026-12-04T02:00:00.123456Z', location: ' ', note: ' ' })]));
    const shippedOutbox = await testPool.query<{ count: string; source_event_links: string }>(
      `SELECT count(*)::text AS count,
              count(*) FILTER (WHERE de.source_event_id=oe.id)::text AS source_event_links
         FROM integration.outbox_event oe
         LEFT JOIN operations.delivery_event de ON de.organization_id=oe.organization_id AND de.source_event_id=oe.id
        WHERE oe.organization_id=$1::uuid AND oe.aggregate_id=$2::uuid
          AND oe.event_type='delivery.milestone.completed' AND oe.payload->>'milestone'='SHIPPED'`,
      [organizationId, progressDeliveryId],
    );
    expect(shippedOutbox.rows[0]).toEqual({ count: '1', source_event_links: '0' });
    const shippedAgain = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v5"' }, { actualAt: '2026-12-04T10:00:00.123456+08:00' });
    expect(shippedAgain.statusCode).toBe(409);

    const skipped = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/ARRIVED_PORT/skip`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v5"' }, { reason: 'Port call was omitted.' });
    expect(skipped.statusCode, JSON.stringify(skipped.body)).toBe(200);
    expect(skipped.body).toMatchObject({ status: 'IN_PROGRESS', currentMilestone: 'SHIPPED', version: 6 });
    expect(skipped.body.milestones).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'ARRIVED_PORT', status: 'SKIPPED', actualAt: null, location: null, note: null })]));
    const skipOutbox = await testPool.query<{ id: string; payload: JsonRecord }>(
      `SELECT id::text AS id,payload FROM integration.outbox_event
        WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.skipped'`,
      [organizationId, progressDeliveryId],
    );
    expect(skipOutbox.rows).toHaveLength(1);
    expect(skipOutbox.rows[0]?.payload).toMatchObject({
      eventId: skipOutbox.rows[0]?.id, organizationId, deliveryId: progressDeliveryId, orderId: progressOrderId,
      actorUserId: orderContextViewerId, milestone: 'ARRIVED_PORT', reason: 'Port call was omitted.', version: 6,
    });

    const skipAgain = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/ARRIVED_PORT/skip`, session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v6"' }, { reason: 'Repeated skip attempt.' });
    expect(skipAgain.statusCode).toBe(409);
    expect(JSON.stringify(await deliveryFacts(testPool, progressDeliveryId))).not.toContain('Repeated skip attempt.');
    const shippedReplay = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/SHIPPED/complete`, session,
      { 'idempotency-key': shippedKey, 'if-match': '"v4"' }, shippedBody);
    expect(shippedReplay.statusCode).toBe(200);
    expect(shippedReplay.headers.get('idempotent-replay')).toBe('true');
    expect(shippedReplay.headers.get('etag')).toBe(shipped.headers.get('etag'));
    expect(shippedReplay.body).toMatchObject({ version: 5, allowedTransitions: [] });
    expect(shippedReplay.body.capabilities).toContain('delivery.completeMilestone');
    expect(shippedReplay.body.milestones).toEqual(shipped.body.milestones);

    const receivedKey = randomUUID();
    const receivedBody = { actualAt: '2026-12-05T03:04:05.9999999Z' };
    const received = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/RECEIVED/complete`, session,
      { 'idempotency-key': receivedKey, 'if-match': '"v6"' }, receivedBody);
    expect(received.statusCode, JSON.stringify(received.body)).toBe(200);
    expect(received.body).toMatchObject({ status: 'COMPLETED', currentMilestone: 'RECEIVED', version: 7 });
    const receivedReplay = await request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/milestones/RECEIVED/complete`, session,
      { 'idempotency-key': receivedKey, 'if-match': '"v6"' }, receivedBody);
    expect(receivedReplay.statusCode).toBe(200);
    expect(receivedReplay.headers.get('idempotent-replay')).toBe('true');
    expect(receivedReplay.headers.get('etag')).toBe(received.headers.get('etag'));
    expect(receivedReplay.body).toEqual(received.body);
    const linked = await testPool.query<{ count: string; source_event_id: string; outbox_id: string; event_type: string; payload: JsonRecord }>(
      `SELECT count(*) OVER()::text AS count,de.source_event_id::text AS source_event_id,oe.id::text AS outbox_id,oe.event_type,oe.payload
         FROM operations.delivery_event de JOIN integration.outbox_event oe
           ON oe.organization_id=de.organization_id AND oe.id=de.source_event_id
        WHERE de.organization_id=$1::uuid AND de.delivery_id=$2::uuid AND de.event_type='DELIVERY_MILESTONE_COMPLETED'
          AND de.payload->'event'->>'milestone'='RECEIVED'`,
      [organizationId, progressDeliveryId],
    );
    expect(linked.rows).toHaveLength(1);
    expect(linked.rows[0]).toMatchObject({ count: '1', source_event_id: linked.rows[0]?.outbox_id, event_type: 'delivery.milestone.completed' });
    expect(linked.rows[0]?.payload).toMatchObject({
      eventId: linked.rows[0]?.outbox_id, organizationId, deliveryId: progressDeliveryId, orderId: progressOrderId,
      milestone: 'RECEIVED', version: 7, requestId: expect.any(String), traceId: expect.any(String), actualAt: '2026-12-05T03:04:06.000000Z',
    });

    const activity = await request(client, 'GET', `/api/v2/deliveries/${progressDeliveryId}/activity`, session);
    expect(activity.statusCode).toBe(200);
    expect(activity.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'DELIVERY_STARTED', note: 'Carrier accepted the shipment.' }),
      expect.objectContaining({ action: 'DELIVERY_MILESTONE_COMPLETED', note: ' ' }),
      expect.objectContaining({ action: 'DELIVERY_MILESTONE_SKIPPED', reason: 'Port call was omitted.' }),
    ]));

    await testPool.query(`DELETE FROM iam.data_scope_group WHERE scope_id=$1::uuid`, [progressScopeId]);
    await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [progressScopeId]);
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [fullOrderId, organizationId, customerId, `DELIVERY-FULL-${randomUUID()}`, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, fullDeliveryId, fullOrderId, ownerId, groupId, 'delivery-progress-full');
    const fullStartKey = randomUUID();
    const fullStartPath = `/api/v2/deliveries/${fullDeliveryId}/start`;
    const fullStartBody = {};
    const fullStartResource = { type: 'DELIVERY' as const, id: fullDeliveryId, href: `/api/v2/deliveries/${fullDeliveryId}` };
    const fullStartHash = canonicalRequestHash({ method: 'POST', path: fullStartPath, query: {}, body: fullStartBody, ifMatch: '"v1"' });
    const idempotency = app!.get<PostgresIdempotencyRepository>(IDEMPOTENCY_REPOSITORY);
    await idempotency.withTransaction((databaseClient) => idempotency.claim(databaseClient, {
      actorId: orderContextViewerId, organizationId, operationId: 'startDeliveryV2', idempotencyKey: fullStartKey,
      requestHash: fullStartHash, authorizationResource: fullStartResource,
    }));
    const fullStartHeaders = { 'idempotency-key': fullStartKey, 'if-match': '"v1"' };
    const claimedObserver = await request(client, 'POST', fullStartPath, session, fullStartHeaders, fullStartBody);
    expect(claimedObserver.statusCode).toBe(202);
    expect(claimedObserver.body).toMatchObject({ operationId: 'startDeliveryV2', state: 'IN_PROGRESS' });
    const claimedStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': fullStartKey, 'x-command-operation': 'startDeliveryV2',
    });
    expect(claimedStatus.statusCode).toBe(200);
    expect(claimedStatus.body).toMatchObject({ operationId: 'startDeliveryV2', state: 'IN_PROGRESS' });
    await testPool.query(
      `UPDATE integration.idempotency_record SET lease_expires_at=clock_timestamp()-INTERVAL '1 second'
        WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND operation_id='startDeliveryV2' AND key_hash=$3`,
      [organizationId, orderContextViewerId, createHash('sha256').update(fullStartKey).digest()],
    );
    const emptyStart = await request(client, 'POST', fullStartPath, session, fullStartHeaders, fullStartBody);
    expect(emptyStart.statusCode, JSON.stringify(emptyStart.body)).toBe(200);
    expect(emptyStart.body).toMatchObject({ status: 'IN_PROGRESS', version: 2 });
    const emptyStartReplay = await request(client, 'POST', fullStartPath, session, fullStartHeaders, fullStartBody);
    expect(emptyStartReplay.statusCode).toBe(200);
    expect(emptyStartReplay.headers.get('idempotent-replay')).toBe('true');
    expect(emptyStartReplay.headers.get('etag')).toBe(emptyStart.headers.get('etag'));
    expect(emptyStartReplay.body).toEqual(emptyStart.body);
    const noNoteStartBinding = await testPool.query<{ delivery_event_id: string; audit_event_id: string | null }>(
      `SELECT de.id::text AS delivery_event_id,ae.after_summary->>'deliveryEventId' AS audit_event_id
         FROM operations.delivery_event de
         LEFT JOIN audit.audit_event ae ON ae.organization_id=de.organization_id
          AND ae.resource_type='DELIVERY' AND ae.resource_id=de.delivery_id
          AND ae.after_summary->>'deliveryEventId'=de.id::text
        WHERE de.organization_id=$1::uuid AND de.delivery_id=$2::uuid
          AND de.event_type='DELIVERY_STARTED' AND de.payload->'event'->>'version'='2'`,
      [organizationId, fullDeliveryId],
    );
    expect(noNoteStartBinding.rows).toHaveLength(1);
    expect(noNoteStartBinding.rows[0]?.audit_event_id).toBe(noNoteStartBinding.rows[0]?.delivery_event_id);
    const noNoteActivity = await request(client, 'GET', `/api/v2/deliveries/${fullDeliveryId}/activity`, session);
    expect(noNoteActivity.statusCode).toBe(200);
    expect(noNoteActivity.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'DELIVERY_STARTED', note: null }),
    ]));
    const successStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': fullStartKey, 'x-command-operation': 'startDeliveryV2',
    });
    expect(successStatus.statusCode).toBe(200);
    expect(successStatus.body).toMatchObject({ operationId: 'startDeliveryV2', state: 'SUCCEEDED', httpStatus: 200 });
    const factsAfterStart = await deliveryFacts(testPool, fullDeliveryId);
    const conflictingReplay = await request(client, 'POST', fullStartPath, session, fullStartHeaders, { note: 'Different intent.' });
    expect(conflictingReplay.statusCode).toBe(409);
    expect(conflictingReplay.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(await deliveryFacts(testPool, fullDeliveryId)).toEqual(factsAfterStart);
    const hiddenStatus = await request(client, 'GET', '/api/v2/commands/status', requireSession(viewer), {
      'idempotency-key': fullStartKey, 'x-command-operation': 'startDeliveryV2',
    });
    expect(hiddenStatus.statusCode).toBe(404);
    const originalSession = await testPool.query<{ id: string; revoked_at: Date | null }>(
      'SELECT id::text AS id,revoked_at FROM iam.session WHERE token_hash=$1', [sessionTokenHash(session)],
    );
    expect(originalSession.rows).toHaveLength(1);
    try {
      await testPool.query('UPDATE iam.session SET revoked_at=clock_timestamp() WHERE token_hash=$1', [sessionTokenHash(session)]);
      const revokedStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
        'idempotency-key': fullStartKey, 'x-command-operation': 'startDeliveryV2',
      });
      const revokedReplay = await request(client, 'POST', fullStartPath, session, fullStartHeaders, fullStartBody);
      expect(revokedStatus.statusCode).toBe(401);
      expect(revokedReplay.statusCode).toBe(401);
      expect(await deliveryFacts(testPool, fullDeliveryId)).toEqual(factsAfterStart);
    } finally {
      await testPool.query('UPDATE iam.session SET revoked_at=$2 WHERE id=$1::uuid', [originalSession.rows[0]!.id, originalSession.rows[0]!.revoked_at]);
    }
    const fullMilestones = [
      ['SHIPPED', '2026-12-06T10:00:00.000001Z', 3],
      ['ARRIVED_PORT', '2026-12-07T10:00:00.000002Z', 4],
      ['RECEIVED', '2026-12-08T10:00:00.000003Z', 5],
    ] as const;
    for (const [milestoneCode, actualAt, version] of fullMilestones) {
      const completed = await request(client, 'POST', `/api/v2/deliveries/${fullDeliveryId}/milestones/${milestoneCode}/complete`, session,
        { 'idempotency-key': randomUUID(), 'if-match': `\"v${version - 1}\"` }, { actualAt });
      expect(completed.statusCode, JSON.stringify(completed.body)).toBe(200);
      expect(completed.body.version).toBe(version);
    }
    const fullReceived = await testPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM operations.delivery_event de
         JOIN integration.outbox_event oe ON oe.organization_id=de.organization_id AND oe.id=de.source_event_id
        WHERE de.organization_id=$1::uuid AND de.delivery_id=$2::uuid AND de.event_type='DELIVERY_MILESTONE_COMPLETED'
          AND de.payload->'event'->>'milestone'='RECEIVED' AND oe.event_type='delivery.milestone.completed'`,
      [organizationId, fullDeliveryId],
    );
    expect(fullReceived.rows[0]?.count).toBe('1');
  });

  it('reports and resolves Delivery exceptions under one versioned, authorized, idempotent aggregate', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const scopedDeliveryId = randomUUID();
    const scopedOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.exception'`, [roleId]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type IN ('delivery.exception.reported','delivery.exception.resolved')`, [organizationId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, scopedDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, scopedOrderId]);
    };
    try {
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,'DELIVERY-EXCEPTION-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
      [scopedOrderId, organizationId, customerId, ownerId, groupId],
    );
    await seedInProgressDelivery(testPool, organizationId, scopedDeliveryId, scopedOrderId, ownerId, groupId, 'delivery-exception-http');

    const denied = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v3"',
    }, { category: 'DELAY', severity: 'HIGH', summary: 'Denied until permission is granted' });
    expect(denied.statusCode).toBe(403);

    await testPool.query(
      `INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.exception','Manage delivery exceptions',true)
       ON CONFLICT (code) DO NOTHING`,
      [randomUUID()],
    );
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id)
       SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.exception' ON CONFLICT DO NOTHING`,
      [roleId],
    );

    const detailBefore = await request(client, 'GET', `/api/v2/deliveries/${scopedDeliveryId}`, session);
    expect(detailBefore.statusCode, JSON.stringify({ status: detailBefore.statusCode, body: detailBefore.body })).toBe(200);
    expect(detailBefore.body).toMatchObject({ status: 'IN_PROGRESS', version: 3, openExceptions: [] });
    expect(detailBefore.body.capabilities).toEqual(expect.arrayContaining(['delivery.reportException']));
    expect(detailBefore.body.capabilities).not.toContain('delivery.resolveException');

    const reportKey = randomUUID();
    const reportRequestId = randomUUID();
    const highBody = { category: 'DELAY', severity: 'HIGH', summary: 'Carrier delay', details: 'Private operational detail' };
    const high = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': reportKey, 'if-match': '"v3"', 'x-request-id': reportRequestId,
    }, highBody);
    expect(high.statusCode).toBe(200);
    expect(high.headers.get('etag')).toBe('"v4"');
    expect(high.body).toMatchObject({ status: 'BLOCKED', version: 4, openExceptions: [expect.objectContaining({ ...highBody, status: 'OPEN' })] });
    const highException = (high.body.openExceptions as JsonRecord[])[0];
    expect(highException?.id).toEqual(expect.any(String));

    const detailAfterHigh = await request(client, 'GET', `/api/v2/deliveries/${scopedDeliveryId}`, session);
    expect(detailAfterHigh.statusCode).toBe(200);
    expect(detailAfterHigh.headers.get('etag')).toBe('"v4"');
    expect(detailAfterHigh.body.capabilities).toEqual(expect.arrayContaining(['delivery.reportException', 'delivery.resolveException']));
    const activity = await request(client, 'GET', `/api/v2/deliveries/${scopedDeliveryId}/activity`, session);
    expect(activity.statusCode).toBe(200);
    expect(activity.body.data).toEqual(expect.arrayContaining([expect.objectContaining({
      action: 'DELIVERY_EXCEPTION_REPORTED', requestId: reportRequestId,
    })]));
    expect(JSON.stringify(activity.body)).not.toContain('Private operational detail');

    const reportReplay = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': reportKey, 'if-match': '"v3"', 'x-request-id': randomUUID(),
    }, highBody);
    expect(reportReplay.statusCode).toBe(200);
    expect(reportReplay.headers.get('idempotent-replay')).toBe('true');
    expect(reportReplay.headers.get('etag')).toBe('"v4"');
    expect(reportReplay.body.version).toBe(4);

    const reportStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': reportKey,
      'x-command-operation': 'reportDeliveryExceptionV2',
    });
    expect(reportStatus.statusCode).toBe(200);
    expect(reportStatus.body).toMatchObject({ operationId: 'reportDeliveryExceptionV2', state: 'SUCCEEDED', httpStatus: 200 });
    const reportStatusV1 = await request(client, 'GET', '/api/v1/commands/status', session, {
      'idempotency-key': reportKey, 'x-command-operation': 'reportDeliveryExceptionV2',
    });
    const reportStatusFormal = await request(requireHttp(formalBaseUrl), 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': reportKey, 'x-command-operation': 'reportDeliveryExceptionV2',
    });
    expect(reportStatusV1.statusCode).toBe(404);
    expect(reportStatusFormal.statusCode).toBe(400);
    expect(reportStatusFormal.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });

    const reusedKey = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': reportKey, 'if-match': '"v3"',
    }, { ...highBody, summary: 'Changed request' });
    expect(reusedKey.statusCode).toBe(409);
    expect(reusedKey.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409 });

    const critical = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v4"',
    }, { category: 'CUSTOMS', severity: 'CRITICAL', summary: 'Customs hold' });
    expect(critical.statusCode).toBe(200);
    expect(critical.headers.get('etag')).toBe('"v5"');
    const criticalId = (critical.body.openExceptions as JsonRecord[]).find((item) => item.severity === 'CRITICAL')?.id;
    expect(criticalId).toEqual(expect.any(String));

    const resolveBoth = await Promise.all([highException?.id, criticalId].map((exceptionId) => request(
      client,
      'POST',
      `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${String(exceptionId)}/resolve`,
      session,
      { 'idempotency-key': randomUUID(), 'if-match': '"v5"' },
      { resolution: 'Carrier confirmed revised arrival' },
    )));
    expect(resolveBoth.map(({ statusCode }) => statusCode).sort()).toEqual([200, 412]);
    const firstResolution = resolveBoth.find(({ statusCode }) => statusCode === 200);
    expect(firstResolution?.headers.get('etag')).toBe('"v6"');
    expect(firstResolution?.body.status).toBe('BLOCKED');
    expect((firstResolution?.body.openExceptions as JsonRecord[])).toHaveLength(1);

    const remaining = await testPool.query<{ id: string }>(
      `SELECT id::text AS id FROM operations.delivery_exception
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='OPEN'`,
      [organizationId, scopedDeliveryId],
    );
    expect(remaining.rows).toHaveLength(1);
    const lastResolveKey = randomUUID();
    const lastResolved = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${remaining.rows[0]!.id}/resolve`, session, {
      'idempotency-key': lastResolveKey, 'if-match': '"v6"',
    }, { resolution: 'Remaining blocker cleared' });
    expect(lastResolved.statusCode).toBe(200);
    expect(lastResolved.headers.get('etag')).toBe('"v7"');
    expect(lastResolved.body).toMatchObject({ status: 'IN_PROGRESS', version: 7, openExceptions: [] });

    const resolveStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': lastResolveKey, 'x-command-operation': 'resolveDeliveryExceptionV2',
    });
    const resolveStatusV1 = await request(client, 'GET', '/api/v1/commands/status', session, {
      'idempotency-key': lastResolveKey, 'x-command-operation': 'resolveDeliveryExceptionV2',
    });
    const resolveStatusFormal = await request(requireHttp(formalBaseUrl), 'GET', '/api/v2/commands/status', session, {
      'idempotency-key': lastResolveKey, 'x-command-operation': 'resolveDeliveryExceptionV2',
    });
    expect(resolveStatus.statusCode).toBe(200);
    expect(resolveStatus.body).toMatchObject({ operationId: 'resolveDeliveryExceptionV2', state: 'SUCCEEDED', httpStatus: 200 });
    expect(resolveStatusV1.statusCode).toBe(404);
    expect(resolveStatusFormal.statusCode).toBe(400);
    expect(resolveStatusFormal.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });

    const resolutionReplay = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${remaining.rows[0]!.id}/resolve`, session, {
      'idempotency-key': lastResolveKey, 'if-match': '"v6"',
    }, { resolution: 'Remaining blocker cleared' });
    expect(resolutionReplay.statusCode).toBe(200);
    expect(resolutionReplay.headers.get('idempotent-replay')).toBe('true');
    expect(resolutionReplay.headers.get('etag')).toBe('"v7"');

    const repeated = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${remaining.rows[0]!.id}/resolve`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v7"',
    }, { resolution: 'Repeated resolve' });
    expect(repeated.statusCode).toBe(409);
    expect(repeated.body).toMatchObject({ code: 'STATE_CONFLICT', status: 409 });

    const low = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v7"',
    }, { category: 'OTHER', severity: 'MEDIUM', summary: 'Non-blocking note' });
    expect(low.statusCode).toBe(200);
    expect(low.headers.get('etag')).toBe('"v8"');
    expect(low.body.status).toBe('IN_PROGRESS');
    const lowId = (low.body.openExceptions as JsonRecord[])[0]?.id;
    const lowResolve = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${String(lowId)}/resolve`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v8"',
    }, { resolution: 'No blocker was present' });
    expect(lowResolve.statusCode).toBe(200);
    expect(lowResolve.headers.get('etag')).toBe('"v9"');
    expect(lowResolve.body.status).toBe('IN_PROGRESS');

    const textFactsBefore = await deliveryFacts(testPool, scopedDeliveryId);
    const textCountsBefore = await exceptionCommandWriteCounts(testPool, scopedDeliveryId);
    const blankSummary = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v9"',
    }, { category: 'OTHER', severity: 'LOW', summary: ' \u2003 ' });
    const blankDetails = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v9"',
    }, { category: 'OTHER', severity: 'LOW', summary: 'Valid summary', details: ' \u2003 ' });
    expect(blankSummary.statusCode).toBe(400);
    expect(blankDetails.statusCode).toBe(400);
    expect(await deliveryFacts(testPool, scopedDeliveryId)).toEqual(textFactsBefore);
    expect(await exceptionCommandWriteCounts(testPool, scopedDeliveryId)).toEqual(textCountsBefore);

    const unicodeSummary = '🚚'.repeat(129);
    const unicodeDetails = '📦'.repeat(2049);
    const unicodeResolution = '🧭'.repeat(1025);
    const unicodeReport = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v9"',
    }, { category: 'OTHER', severity: 'LOW', summary: unicodeSummary, details: unicodeDetails });
    expect(unicodeReport.statusCode).toBe(200);
    expect(unicodeReport.headers.get('etag')).toBe('"v10"');
    expect(unicodeReport.body.openExceptions).toEqual([expect.objectContaining({ summary: unicodeSummary, details: unicodeDetails })]);
    const unicodeExceptionId = (unicodeReport.body.openExceptions as JsonRecord[])[0]?.id;
    expect(unicodeExceptionId).toEqual(expect.any(String));
    const unicodeResolve = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${String(unicodeExceptionId)}/resolve`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v10"',
    }, { resolution: unicodeResolution });
    expect(unicodeResolve.statusCode).toBe(200);
    expect(unicodeResolve.headers.get('etag')).toBe('"v11"');
    const unicodeStored = await testPool.query<{ summary_length: number; details_length: number; resolution_length: number }>(
      `SELECT char_length(summary) AS summary_length,char_length(details) AS details_length,char_length(resolution) AS resolution_length
         FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid`,
      [organizationId, scopedDeliveryId, unicodeExceptionId],
    );
    expect(unicodeStored.rows[0]).toEqual({ summary_length: 129, details_length: 2049, resolution_length: 1025 });

    const countsBeforeReportReplay = await exceptionCommandWriteCounts(testPool, scopedDeliveryId);
    const factsBeforeReportReplay = await deliveryFacts(testPool, scopedDeliveryId);
    const replayAfterResolution = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
      'idempotency-key': reportKey, 'if-match': '"v3"', 'x-request-id': randomUUID(),
    }, highBody);
    expect(replayAfterResolution.statusCode).toBe(200);
    expect(replayAfterResolution.headers.get('idempotent-replay')).toBe('true');
    expect(replayAfterResolution.headers.get('etag')).toBe('"v4"');
    expect(replayAfterResolution.body.version).toBe(4);
    expect(replayAfterResolution.body.openExceptions).toEqual([expect.objectContaining({ id: highException?.id, summary: 'Carrier delay' })]);
    expect(replayAfterResolution.body.capabilities).toContain('delivery.reportException');
    expect(replayAfterResolution.body.capabilities).not.toContain('delivery.resolveException');
    expect(await deliveryFacts(testPool, scopedDeliveryId)).toEqual(factsBeforeReportReplay);
    expect(await exceptionCommandWriteCounts(testPool, scopedDeliveryId)).toEqual(countsBeforeReportReplay);

    const deliveryScope = await testPool.query<{ id: string; scope_type: string }>(
      `SELECT id::text AS id,scope_type FROM iam.user_data_scope
        WHERE organization_id=$1::uuid AND user_id=$2::uuid AND resource_type='DELIVERY'`,
      [organizationId, orderContextViewerId],
    );
    expect(deliveryScope.rows).toHaveLength(1);
    const deliveryScopeId = deliveryScope.rows[0]!.id;
    const commandCases = [
      {
        operationId: 'reportDeliveryExceptionV2', key: reportKey,
        path: `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, etag: '"v3"', body: highBody,
      },
      {
        operationId: 'resolveDeliveryExceptionV2', key: lastResolveKey,
        path: `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${remaining.rows[0]!.id}/resolve`,
        etag: '"v6"', body: { resolution: 'Remaining blocker cleared' },
      },
    ] as const;
    await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [deliveryScopeId]);
    try {
      for (const command of commandCases) {
        const hiddenStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
          'idempotency-key': command.key, 'x-command-operation': command.operationId,
        });
        const hiddenReplay = await request(client, 'POST', command.path, session, {
          'idempotency-key': command.key, 'if-match': command.etag,
        }, command.body);
        expect(hiddenStatus.statusCode).toBe(404);
        expect(hiddenReplay.statusCode).toBe(404);
      }
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type=$2 WHERE id=$1::uuid`, [deliveryScopeId, deliveryScope.rows[0]!.scope_type]);
    }

    const sessionRow = await testPool.query<{ revoked_at: Date | null }>(
      'SELECT revoked_at FROM iam.session WHERE token_hash=$1', [sessionTokenHash(session)],
    );
    expect(sessionRow.rows).toHaveLength(1);
    await testPool.query('UPDATE iam.session SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=$1', [sessionTokenHash(session)]);
    try {
      for (const command of commandCases) {
        const revokedStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
          'idempotency-key': command.key, 'x-command-operation': command.operationId,
        });
        const revokedReplay = await request(client, 'POST', command.path, session, {
          'idempotency-key': command.key, 'if-match': command.etag,
        }, command.body);
        expect(revokedStatus.statusCode).toBe(401);
        expect(revokedReplay.statusCode).toBe(401);
      }
    } finally {
      await testPool.query('UPDATE iam.session SET revoked_at=$2 WHERE token_hash=$1', [sessionTokenHash(session), sessionRow.rows[0]!.revoked_at]);
    }

    const unknownResolve = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${randomUUID()}/resolve`, session, {
      'idempotency-key': randomUUID(), 'if-match': '"v11"',
    }, { resolution: 'Unknown target must remain hidden' });
    expect(unknownResolve.statusCode).toBe(404);

    const stored = await testPool.query<JsonRecord>(
      `SELECT status,severity,resolution,resolved_by::text AS resolved_by FROM operations.delivery_exception
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid`,
      [organizationId, scopedDeliveryId, remaining.rows[0]!.id],
    );
    expect(stored.rows[0]).toMatchObject({ status: 'RESOLVED', severity: expect.any(String), resolution: 'Remaining blocker cleared', resolved_by: orderContextViewerId });
    const resolutionSummaries = await testPool.query<{ audit_count: string; audit_severity: string | null; outbox_count: string; outbox_severity: string | null }>(
      `SELECT
         (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid AND action='delivery.exception.resolved' AND after_summary->>'exceptionId'=$3) AS audit_count,
         (SELECT after_summary->>'severity' FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid AND action='delivery.exception.resolved' AND after_summary->>'exceptionId'=$3 ORDER BY created_at DESC LIMIT 1) AS audit_severity,
         (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.exception.resolved' AND payload->>'exceptionId'=$3) AS outbox_count,
         (SELECT payload->>'severity' FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.exception.resolved' AND payload->>'exceptionId'=$3 ORDER BY created_at DESC LIMIT 1) AS outbox_severity`,
      [organizationId, scopedDeliveryId, remaining.rows[0]!.id],
    );
    expect(resolutionSummaries.rows[0]).toEqual({
      audit_count: '1', audit_severity: stored.rows[0]!.severity,
      outbox_count: '1', outbox_severity: stored.rows[0]!.severity,
    });
    const actionCounts = await testPool.query<{ audit_count: string; outbox_count: string }>(
      `SELECT
         (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action IN ('delivery.exception.reported','delivery.exception.resolved')) AS audit_count,
         (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type IN ('delivery.exception.reported','delivery.exception.resolved')) AS outbox_count`,
      [organizationId, scopedDeliveryId],
    );
    expect(actionCounts.rows[0]).toEqual({ audit_count: '8', outbox_count: '8' });
    } finally {
      const cleanup = dynamicDeliveryFixtureCleanup;
      dynamicDeliveryFixtureCleanup = undefined;
      await cleanup?.();
    }
  });

  it('returns 202 to a same-key exception observer while the owning report is still committing', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const scopedDeliveryId = randomUUID();
    const scopedOrderId = randomUUID();
    const roleId = await grantDeliveryExceptionPermission(testPool, orderContextViewerId);
    dynamicDeliveryFixtureCleanup = () => cleanupDeliveryExceptionFixture(testPool, scopedOrderId, scopedDeliveryId, orderContextViewerId, roleId);
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [scopedOrderId, organizationId, customerId, `DELIVERY-EXCEPTION-OBSERVER-${randomUUID()}`, ownerId, groupId],
    );
    await seedInProgressDelivery(testPool, organizationId, scopedDeliveryId, scopedOrderId, ownerId, groupId, 'delivery-exception-observer');

    const key = randomUUID();
    const body = { category: 'DELAY', severity: 'HIGH', summary: 'Concurrent report' };
    const headers = { 'idempotency-key': key, 'if-match': '"v3"' };
    const path = `/api/v2/deliveries/${scopedDeliveryId}/exceptions`;
    const idempotency = app!.get<PostgresIdempotencyRepository>(IDEMPOTENCY_REPOSITORY);
    const authorizationResource = { type: 'DELIVERY' as const, id: scopedDeliveryId, href: `/api/v2/deliveries/${scopedDeliveryId}` };
    const requestHash = canonicalRequestHash({ method: 'POST', path, query: {}, body, ifMatch: '"v3"' });
    try {
      await idempotency.withTransaction((databaseClient) => idempotency.claim(databaseClient, {
        actorId: orderContextViewerId,
        organizationId,
        operationId: 'reportDeliveryExceptionV2',
        idempotencyKey: key,
        requestHash,
        authorizationResource,
      }));
      const observer = await request(client, 'POST', path, session, headers, body);
      expect(observer.statusCode).toBe(202);
      expect(observer.body).toMatchObject({ operationId: 'reportDeliveryExceptionV2', state: 'IN_PROGRESS' });
      expect(observer.headers.get('content-location')).toBe('/api/v2/commands/status');

      await testPool.query(
        `UPDATE integration.idempotency_record SET lease_expires_at=clock_timestamp()-INTERVAL '1 second'
          WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND operation_id='reportDeliveryExceptionV2' AND key_hash=$3`,
        [organizationId, orderContextViewerId, createHash('sha256').update(key).digest()],
      );
      const recovered = await request(client, 'POST', path, session, headers, body);
      expect(recovered.statusCode).toBe(200);
      expect(recovered.headers.get('etag')).toBe('"v4"');
      const replay = await request(client, 'POST', path, session, headers, body);
      expect(replay.statusCode).toBe(200);
      expect(replay.headers.get('idempotent-replay')).toBe('true');
      expect(await exceptionCommandWriteCounts(testPool, scopedDeliveryId)).toEqual({ exception_count: '1', audit_count: '1', outbox_count: '1' });
    } finally {
      const cleanup = dynamicDeliveryFixtureCleanup;
      dynamicDeliveryFixtureCleanup = undefined;
      await cleanup?.();
    }
  });

  it('recovers exception resolutions with the same key after audit or outbox failure and rolls back business writes', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const scopedDeliveryId = randomUUID();
    const scopedOrderId = randomUUID();
    const roleId = await grantDeliveryExceptionPermission(testPool, orderContextViewerId);
    dynamicDeliveryFixtureCleanup = () => cleanupDeliveryExceptionFixture(testPool, scopedOrderId, scopedDeliveryId, orderContextViewerId, roleId);
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [scopedOrderId, organizationId, customerId, `DELIVERY-EXCEPTION-ROLLBACK-${randomUUID()}`, ownerId, groupId],
    );
    await seedInProgressDelivery(testPool, organizationId, scopedDeliveryId, scopedOrderId, ownerId, groupId, 'delivery-exception-rollback');

    const failures = [
      { label: 'audit', table: 'audit.audit_event', predicate: "NEW.action='delivery.exception.resolved'" },
      { label: 'outbox', table: 'integration.outbox_event', predicate: "NEW.event_type='delivery.exception.resolved'" },
    ] as const;
    let version = 3;
    try {
      for (const failure of failures) {
        const report = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions`, session, {
          'idempotency-key': randomUUID(), 'if-match': `"v${version}"`,
        }, { category: 'DELAY', severity: 'HIGH', summary: `Atomic rollback ${failure.label}` });
        expect(report.statusCode).toBe(200);
        version += 1;
        const exceptionId = (report.body.openExceptions as JsonRecord[])[0]?.id;
        expect(exceptionId).toEqual(expect.any(String));

        const factsBefore = await deliveryFacts(testPool, scopedDeliveryId);
        const countsBefore = await exceptionCommandWriteCounts(testPool, scopedDeliveryId);
        const suffix = randomUUID().replaceAll('-', '');
        const functionName = `reject_exception_${failure.label}_${suffix}`;
        const triggerName = `reject_exception_${failure.label}_${suffix}_trigger`;
        const key = randomUUID();
        const resolution = { resolution: `Retry after ${failure.label} recovers` };
        await testPool.query(
          `CREATE FUNCTION public.${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
           BEGIN
             IF ${failure.predicate} THEN RAISE EXCEPTION 'injected exception persistence failure' USING ERRCODE='XX000'; END IF;
             RETURN NEW;
           END $$`,
        );
        await testPool.query(
          `CREATE TRIGGER ${triggerName} BEFORE INSERT ON ${failure.table}
           FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`,
        );
        let failed: HttpResult;
        try {
          failed = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${String(exceptionId)}/resolve`, session, {
            'idempotency-key': key, 'if-match': `"v${version}"`,
          }, resolution);
          expect(failed.statusCode).toBe(503);
          expect(failed.body).toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE', status: 503, retryable: true });
          expect(await deliveryFacts(testPool, scopedDeliveryId)).toEqual(factsBefore);
          expect(await exceptionCommandWriteCounts(testPool, scopedDeliveryId)).toEqual(countsBefore);
          const recoveryStatus = await request(client, 'GET', '/api/v2/commands/status', session, {
            'idempotency-key': key, 'x-command-operation': 'resolveDeliveryExceptionV2',
          });
          expect(recoveryStatus.statusCode).toBe(200);
          expect(recoveryStatus.body).toMatchObject({ state: 'RECOVERY_REQUIRED', operationId: 'resolveDeliveryExceptionV2' });
        } finally {
          await testPool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON ${failure.table}`);
          await testPool.query(`DROP FUNCTION IF EXISTS public.${functionName}()`);
        }

        const recovered = await request(client, 'POST', `/api/v2/deliveries/${scopedDeliveryId}/exceptions/${String(exceptionId)}/resolve`, session, {
          'idempotency-key': key, 'if-match': `"v${version}"`,
        }, resolution);
        expect(recovered.statusCode).toBe(200);
        version += 1;
        expect(recovered.headers.get('etag')).toBe(`"v${version}"`);
        expect(await exceptionCommandWriteCounts(testPool, scopedDeliveryId)).toEqual({
          exception_count: String(Number(countsBefore.exception_count)),
          audit_count: String(Number(countsBefore.audit_count) + 1),
          outbox_count: String(Number(countsBefore.outbox_count) + 1),
        });
      }
    } finally {
      const cleanup = dynamicDeliveryFixtureCleanup;
      dynamicDeliveryFixtureCleanup = undefined;
      await cleanup?.();
    }
  });

  it('serializes exception reports against the real Delivery progress guard in either lock order', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const progressFirstDeliveryId = randomUUID();
    const progressFirstOrderId = randomUUID();
    const reportFirstDeliveryId = randomUUID();
    const reportFirstOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(
      `INSERT INTO iam.permission (id,code,description,is_system)
       VALUES ($1,'delivery.exception','Report and resolve Delivery exceptions',true),
              ($2,'delivery.progress','Progress Delivery milestones',true)
       ON CONFLICT (code) DO NOTHING`,
      [randomUUID(), randomUUID()],
    );
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id)
       SELECT $1,p.id FROM iam.permission p WHERE p.code=ANY($2::text[]) ON CONFLICT DO NOTHING`,
      [roleId, ['delivery.exception', 'delivery.progress']],
    );
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code=ANY($2::text[])`, [roleId, ['delivery.exception', 'delivery.progress']]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=ANY($2::uuid[]) AND event_type IN ('delivery.exception.reported','delivery.exception.resolved')`, [organizationId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=ANY($3::uuid[])`, [organizationId, orderContextViewerId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, [progressFirstDeliveryId, reportFirstDeliveryId]]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, [progressFirstOrderId, reportFirstOrderId]]);
    };

    try {
      for (const [id, orderId, suffix] of [
        [progressFirstDeliveryId, progressFirstOrderId, 'exception-race-progress-first'],
        [reportFirstDeliveryId, reportFirstOrderId, 'exception-race-report-first'],
      ] as const) {
        await testPool.query(
          `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
           VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
          [orderId, organizationId, customerId, `DELIVERY-${randomUUID()}`, ownerId, groupId],
        );
        await seedInProgressDelivery(testPool, organizationId, id, orderId, ownerId, groupId, suffix);
      }

      const loadedActor = await new PostgresIdentityStore(testPool).findUserForProvider('LOCAL_PASSWORD', {
        subject: 'delivery-order-context', username: 'delivery-order-context@example.test',
      });
      expect(loadedActor).toBeDefined();
      const principal: AuthorizationPrincipal = {
        userId: loadedActor!.id,
        organizationId: loadedActor!.organizationId,
        status: loadedActor!.status,
        permissions: new Set(loadedActor!.permissions),
        scopes: new Map(loadedActor!.scopes.map((scope) => [scope.resourceType, scope])),
        authzVersion: loadedActor!.authzVersion,
        sessionEpoch: loadedActor!.sessionEpoch,
      };
      const reportBody = { category: 'DELAY', severity: 'HIGH', summary: 'Blocking exception wins the row lock' };
      const prepareProgress = (progressClient: pg.PoolClient, deliveryId: string, expectedVersion: number) =>
        new DeliveryApplicationService(new PostgresDeliverySnapshotReader(progressClient)).prepareCompleteMilestone(
          { principal, deliveryId, expectedVersion }, 'ARRIVED_PORT', { actualAt: '2026-12-04T01:00:00.000Z' },
        );

      // Hold the report after Guard while the progress guard locks and commits a synthetic versioned transition.
      const progressClient = await testPool.connect();
      let progressTransactionOpen = false;
      const progressFirstRequestId = randomUUID();
      const progressFirstBarrier = requireBarrier(requestBarrier).block(progressFirstRequestId);
      try {
        await progressClient.query('BEGIN');
        progressTransactionOpen = true;
        const prepared = await prepareProgress(progressClient, progressFirstDeliveryId, 3);
        expect(prepared).toMatchObject({ operationId: 'completeDeliveryMilestoneV2', expectedVersion: 3 });
        const reportRequest = request(client, 'POST', `/api/v2/deliveries/${progressFirstDeliveryId}/exceptions`, session, {
          'idempotency-key': randomUUID(), 'if-match': '"v3"', 'x-request-id': progressFirstRequestId,
        }, reportBody);
        await Promise.race([
          progressFirstBarrier.reached,
          new Promise((_, reject) => setTimeout(() => reject(new Error('stale exception report did not reach the post-Guard barrier')), 2_000)),
        ]);
        const versionCommit = await progressClient.query<{ version: string }>(
          `WITH completed AS (
             UPDATE operations.delivery_milestone
                SET status='COMPLETED',actual_at='2026-12-04T01:00:00.000Z',completed_by=$3::uuid
              WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='ARRIVED_PORT' AND status='PENDING'
              RETURNING organization_id,delivery_id
           )
           UPDATE operations.delivery d
              SET status='IN_PROGRESS',current_milestone='ARRIVED_PORT',version=version+1,updated_by=$3::uuid,updated_at=clock_timestamp()
            WHERE d.organization_id=$1::uuid AND d.id=$2::uuid AND d.version=3
              AND EXISTS (SELECT 1 FROM completed WHERE organization_id=d.organization_id AND delivery_id=d.id)
           RETURNING d.version::text AS version`,
          [organizationId, progressFirstDeliveryId, loadedActor!.id],
        );
        expect(versionCommit.rows[0]?.version).toBe('4');
        await progressClient.query('COMMIT');
        progressTransactionOpen = false;
        progressFirstBarrier.release();
        const staleReport = await reportRequest;
        expect(staleReport.statusCode, JSON.stringify({ status: staleReport.statusCode, body: staleReport.body })).toBe(412);
        expect(staleReport.body).toMatchObject({ code: 'PRECONDITION_FAILED', meta: { currentVersion: 4 } });
        const refreshed = await request(client, 'GET', `/api/v2/deliveries/${progressFirstDeliveryId}`, session);
        expect(refreshed.statusCode).toBe(200);
        expect(refreshed.headers.get('etag')).toBe('"v4"');
        expect(refreshed.body).toMatchObject({ status: 'IN_PROGRESS', version: 4 });
        expect(refreshed.body.milestones).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'ARRIVED_PORT', status: 'COMPLETED' })]));
        const freshReport = await request(client, 'POST', `/api/v2/deliveries/${progressFirstDeliveryId}/exceptions`, session, {
          'idempotency-key': randomUUID(), 'if-match': '"v4"', 'x-request-id': randomUUID(),
        }, reportBody);
        expect(freshReport.statusCode).toBe(200);
        expect(freshReport.headers.get('etag')).toBe('"v5"');
        expect(freshReport.body).toMatchObject({ status: 'BLOCKED', version: 5 });
      } finally {
        progressFirstBarrier.release();
        if (progressTransactionOpen) await progressClient.query('ROLLBACK');
        progressClient.release();
      }

      // The report is queued before the progress probe behind a real PG row lock. The probe then sees stale 412, and fresh 409.
      const reportLockOwner = await testPool.connect();
      let reportLockTransactionOpen = false;
      try {
        await reportLockOwner.query('BEGIN');
        reportLockTransactionOpen = true;
        await reportLockOwner.query('SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE', [organizationId, reportFirstDeliveryId]);
        const reportRequest = request(client, 'POST', `/api/v2/deliveries/${reportFirstDeliveryId}/exceptions`, session, {
          'idempotency-key': randomUUID(), 'if-match': '"v3"', 'x-request-id': randomUUID(),
        }, reportBody);
        await waitForDeliveryLockWait(testPool, 1);

        const blockedProgressClient = await testPool.connect();
        let blockedProgressTransactionOpen = false;
        try {
          await blockedProgressClient.query('BEGIN');
          blockedProgressTransactionOpen = true;
          const staleProgress = prepareProgress(blockedProgressClient, reportFirstDeliveryId, 3)
            .then((value) => ({ value }), (error: unknown) => ({ error }));
          await waitForDeliveryLockWait(testPool, 2);
          await reportLockOwner.query('COMMIT');
          reportLockTransactionOpen = false;

          const [report, staleResult] = await Promise.all([reportRequest, staleProgress]);
          expect(report.statusCode).toBe(200);
          expect(report.headers.get('etag')).toBe('"v4"');
          expect(report.body).toMatchObject({ status: 'BLOCKED', version: 4 });
          expect(staleResult).toHaveProperty('error');
          expect((staleResult as { error: { status?: number; code?: string } }).error).toMatchObject({ status: 412, code: 'PRECONDITION_FAILED' });

          const factsBeforeFreshProbe = await deliveryFacts(testPool, reportFirstDeliveryId);
          await expect(prepareProgress(blockedProgressClient, reportFirstDeliveryId, 4)).rejects.toMatchObject({ status: 409, code: 'STATE_CONFLICT' });
          expect(await deliveryFacts(testPool, reportFirstDeliveryId)).toEqual(factsBeforeFreshProbe);
          await blockedProgressClient.query('ROLLBACK');
          blockedProgressTransactionOpen = false;

          const blockerId = ((report.body.openExceptions as JsonRecord[])[0]?.id);
          expect(blockerId).toEqual(expect.any(String));
          const unblock = await request(client, 'POST', `/api/v2/deliveries/${reportFirstDeliveryId}/exceptions/${String(blockerId)}/resolve`, session, {
            'idempotency-key': randomUUID(), 'if-match': '"v4"',
          }, { resolution: 'Last blocker cleared' });
          expect(unblock.statusCode).toBe(200);
          expect(unblock.headers.get('etag')).toBe('"v5"');
          expect(unblock.body).toMatchObject({ status: 'IN_PROGRESS', version: 5, openExceptions: [] });

          const resumedProgressClient = await testPool.connect();
          try {
            await resumedProgressClient.query('BEGIN');
            const resumedProgress = await prepareProgress(resumedProgressClient, reportFirstDeliveryId, 5);
            expect(resumedProgress).toMatchObject({ operationId: 'completeDeliveryMilestoneV2', expectedVersion: 5 });
          } finally {
            await resumedProgressClient.query('ROLLBACK').catch(() => undefined);
            resumedProgressClient.release();
          }
        } finally {
          if (blockedProgressTransactionOpen) await blockedProgressClient.query('ROLLBACK');
          blockedProgressClient.release();
        }
      } finally {
        if (reportLockTransactionOpen) await reportLockOwner.query('ROLLBACK');
        reportLockOwner.release();
      }
    } finally {
      const cleanup = dynamicDeliveryFixtureCleanup;
      dynamicDeliveryFixtureCleanup = undefined;
      await cleanup?.();
    }
  });

  it('serializes HTTP milestone progress and exception reports in both lock orders', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const progressFirstDeliveryId = randomUUID();
    const progressFirstOrderId = randomUUID();
    const reportFirstDeliveryId = randomUUID();
    const reportFirstOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(
      `INSERT INTO iam.permission (id,code,description,is_system)
       VALUES ($1,'delivery.exception','Manage delivery exceptions',true),($2,'delivery.progress','Progress Delivery milestones',true)
       ON CONFLICT (code) DO NOTHING`,
      [randomUUID(), randomUUID()],
    );
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id)
       SELECT $1::uuid,id FROM iam.permission WHERE code IN ('delivery.exception','delivery.progress') ON CONFLICT DO NOTHING`,
      [roleId],
    );
    dynamicDeliveryFixtureCleanup = async () => {
      const deliveryIds = [progressFirstDeliveryId, reportFirstDeliveryId];
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code IN ('delivery.exception','delivery.progress')`, [roleId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=ANY($3::uuid[])`, [organizationId, orderContextViewerId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, [progressFirstOrderId, reportFirstOrderId]]);
    };

    for (const [id, orderId, suffix] of [
      [progressFirstDeliveryId, progressFirstOrderId, 'http-progress-first'],
      [reportFirstDeliveryId, reportFirstOrderId, 'http-report-first'],
    ] as const) {
      await testPool.query(
        `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
         VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
        [orderId, organizationId, customerId, `DELIVERY-${randomUUID()}`, ownerId, groupId],
      );
      await seedInProgressDelivery(testPool, organizationId, id, orderId, ownerId, groupId, suffix);
    }

    const progressBody = { actualAt: '2026-12-09T10:00:00.000123Z', note: 'Reached the port.' };
    const reportBody = { category: 'DELAY', severity: 'HIGH', summary: 'Carrier hold' };
    for (const first of ['progress', 'report'] as const) {
      const delivery = first === 'progress' ? progressFirstDeliveryId : reportFirstDeliveryId;
      const lockOwner = await testPool.connect();
      let transactionOpen = false;
      try {
        await lockOwner.query('BEGIN');
        transactionOpen = true;
        await lockOwner.query('SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE', [organizationId, delivery]);

        const progressCall = () => request(client, 'POST', `/api/v2/deliveries/${delivery}/milestones/ARRIVED_PORT/complete`, session, {
          'idempotency-key': randomUUID(), 'if-match': '"v3"', 'x-request-id': randomUUID(),
        }, progressBody);
        const reportCall = () => request(client, 'POST', `/api/v2/deliveries/${delivery}/exceptions`, session, {
          'idempotency-key': randomUUID(), 'if-match': '"v3"', 'x-request-id': randomUUID(),
        }, reportBody);
        const firstRequest = first === 'progress' ? progressCall() : reportCall();
        await waitForDeliveryLockWait(testPool, 1);
        const secondRequest = first === 'progress' ? reportCall() : progressCall();
        await waitForDeliveryLockWait(testPool, 2);
        await lockOwner.query('COMMIT');
        transactionOpen = false;

        const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);
        const progress = first === 'progress' ? firstResponse : secondResponse;
        const report = first === 'report' ? firstResponse : secondResponse;
        if (first === 'progress') {
          expect(progress.statusCode, JSON.stringify(progress.body)).toBe(200);
          expect(progress.headers.get('etag')).toBe('"v4"');
          expect(report.statusCode).toBe(412);
          expect(report.body).toMatchObject({ code: 'PRECONDITION_FAILED', meta: { currentVersion: 4 } });
          expect(progress.body).toMatchObject({ status: 'IN_PROGRESS', version: 4, currentMilestone: 'ARRIVED_PORT' });
          expect(await exceptionCommandWriteCounts(testPool, delivery)).toEqual({ exception_count: '0', audit_count: '0', outbox_count: '0' });
        } else {
          expect(report.statusCode, JSON.stringify(report.body)).toBe(200);
          expect(report.headers.get('etag')).toBe('"v4"');
          expect(report.body).toMatchObject({ status: 'BLOCKED', version: 4 });
          expect(progress.statusCode).toBe(412);
          expect(progress.body).toMatchObject({ code: 'PRECONDITION_FAILED', meta: { currentVersion: 4 } });
          const beforeBlockedRetry = await deliveryFacts(testPool, delivery);
          const freshBlocked = await request(client, 'POST', `/api/v2/deliveries/${delivery}/milestones/ARRIVED_PORT/complete`, session, {
            'idempotency-key': randomUUID(), 'if-match': '"v4"',
          }, progressBody);
          expect(freshBlocked.statusCode).toBe(409);
          expect(freshBlocked.body).toMatchObject({ code: 'STATE_CONFLICT' });
          expect(await deliveryFacts(testPool, delivery)).toEqual(beforeBlockedRetry);
          const blockerId = stringField((report.body.openExceptions as JsonRecord[])[0] ?? {}, 'id');
          const resolved = await request(client, 'POST', `/api/v2/deliveries/${delivery}/exceptions/${blockerId}/resolve`, session, {
            'idempotency-key': randomUUID(), 'if-match': '"v4"',
          }, { resolution: 'Carrier hold cleared.' });
          expect(resolved.statusCode).toBe(200);
          expect(resolved.body).toMatchObject({ status: 'IN_PROGRESS', version: 5, openExceptions: [] });
          const resumed = await request(client, 'POST', `/api/v2/deliveries/${delivery}/milestones/ARRIVED_PORT/complete`, session, {
            'idempotency-key': randomUUID(), 'if-match': '"v5"',
          }, progressBody);
          expect(resumed.statusCode, JSON.stringify(resumed.body)).toBe(200);
          expect(resumed.body).toMatchObject({ currentMilestone: 'ARRIVED_PORT', version: 6 });
        }
      } finally {
        if (transactionOpen) await lockOwner.query('ROLLBACK');
        lockOwner.release();
      }
    }
  });

  it('commits only one of two distinct-key progress commands carrying the same ETag', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const progressDeliveryId = randomUUID();
    const progressOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.progress','Progress Delivery milestones',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.progress' ON CONFLICT DO NOTHING`, [roleId]);
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.progress'`, [roleId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, progressOrderId]);
    };
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [progressOrderId, organizationId, customerId, `DELIVERY-${randomUUID()}`, ownerId, groupId],
    );
    await seedInProgressDelivery(testPool, organizationId, progressDeliveryId, progressOrderId, ownerId, groupId, 'delivery-progress-two-keys');

    const service = app!.get(DeliveryProgressService);
    const complete = service.complete.bind(service);
    let signalOwnerReached!: () => void;
    let releaseOwnerGate!: () => void;
    const ownerReached = new Promise<void>((resolve) => { signalOwnerReached = resolve; });
    const ownerGate = new Promise<void>((resolve) => { releaseOwnerGate = resolve; });
    const holdOwner = vi.spyOn(service, 'complete').mockImplementation(async (input) => {
      const result = await complete(input);
      if (input.deliveryId === progressDeliveryId) {
        signalOwnerReached();
        await ownerGate;
      }
      return result;
    });
    const path = `/api/v2/deliveries/${progressDeliveryId}/milestones/ARRIVED_PORT/complete`;
    const body = { actualAt: '2026-12-10T10:00:00.000456Z', note: 'Single winning progress.' };
    const ownerRequest = request(client, 'POST', path, session, { 'idempotency-key': randomUUID(), 'if-match': '"v3"' }, body);
    let observerRequest: Promise<HttpResult> | undefined;
    const autoRelease = setTimeout(releaseOwnerGate, 3_500);
    try {
      await Promise.race([ownerReached, new Promise((_, reject) => setTimeout(() => reject(new Error('progress owner did not reach its locked write')), 2_000))]);
      observerRequest = request(client, 'POST', path, session, { 'idempotency-key': randomUUID(), 'if-match': '"v3"' }, body);
      await waitForQueryLock(testPool, 'operations.delivery');
      releaseOwnerGate();
      const [owner, observer] = await Promise.all([ownerRequest, observerRequest]);
      expect(owner.statusCode, JSON.stringify(owner.body)).toBe(200);
      expect(owner.headers.get('etag')).toBe('"v4"');
      expect(observer.statusCode).toBe(412);
      expect(observer.body).toMatchObject({ code: 'PRECONDITION_FAILED', meta: { currentVersion: 4 } });
      const counts = await testPool.query<{ progress_events: string; progress_audits: string; progress_outbox: string; completed: string }>(
        `SELECT
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_MILESTONE_COMPLETED' AND payload->'event'->>'milestone'='ARRIVED_PORT') AS progress_events,
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.milestone.completed') AS progress_audits,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed') AS progress_outbox,
           (SELECT count(*)::text FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='ARRIVED_PORT' AND status='COMPLETED') AS completed`,
        [organizationId, progressDeliveryId],
      );
      expect(counts.rows[0]).toEqual({ progress_events: '1', progress_audits: '1', progress_outbox: '1', completed: '1' });
    } finally {
      clearTimeout(autoRelease);
      releaseOwnerGate();
      await Promise.allSettled([ownerRequest, observerRequest]);
      holdOwner.mockRestore();
    }
  });

  it('recovers RECEIVED commands after audit/outbox failures and rolls back invalid success receipts', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const deliveryIds = [randomUUID(), randomUUID(), randomUUID()];
    const orderIds = [randomUUID(), randomUUID(), randomUUID()];
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.progress','Progress Delivery milestones',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.progress' ON CONFLICT DO NOTHING`, [roleId]);
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.progress'`, [roleId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=ANY($3::uuid[])`, [organizationId, orderContextViewerId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, orderIds]);
    };
    for (const [index, deliveryIdValue] of deliveryIds.entries()) {
      const orderIdValue = orderIds[index]!;
      await testPool.query(
        `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
         VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
        [orderIdValue, organizationId, customerId, `DELIVERY-ROLLBACK-${randomUUID()}`, ownerId, groupId],
      );
      await seedInProgressDelivery(testPool, organizationId, deliveryIdValue, orderIdValue, ownerId, groupId, `delivery-progress-rollback-${index}`);
      const arrived = await request(client, 'POST', `/api/v2/deliveries/${deliveryIdValue}/milestones/ARRIVED_PORT/complete`, session, {
        'idempotency-key': randomUUID(), 'if-match': '"v3"',
      }, { actualAt: `2026-12-${12 + index}T10:00:00.000789Z`, note: 'Port arrival.' });
      expect(arrived.statusCode, JSON.stringify(arrived.body)).toBe(200);
      expect(arrived.body).toMatchObject({ status: 'IN_PROGRESS', currentMilestone: 'ARRIVED_PORT', version: 4 });
    }

    const failures = [
      { index: 0, functionName: `reject_delivery_progress_audit_${randomUUID().replaceAll('-', '')}`, triggerName: `reject_delivery_progress_audit_${randomUUID().replaceAll('-', '')}`, table: 'audit.audit_event', predicate: "NEW.action='delivery.milestone.completed'" },
      { index: 1, functionName: `reject_delivery_progress_outbox_${randomUUID().replaceAll('-', '')}`, triggerName: `reject_delivery_progress_outbox_${randomUUID().replaceAll('-', '')}`, table: 'integration.outbox_event', predicate: "NEW.event_type='delivery.milestone.completed'" },
    ] as const;
    for (const failure of failures) {
      const deliveryIdValue = deliveryIds[failure.index]!;
      const key = randomUUID();
      const body = { actualAt: '2026-12-20T10:00:00.000987Z', note: 'Received at warehouse.' };
      const factsBefore = await deliveryFacts(testPool, deliveryIdValue);
      const writesBefore = await testPool.query<{ event_count: string; audit_count: string; outbox_count: string }>(
        `SELECT
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_MILESTONE_COMPLETED' AND payload->'event'->>'milestone'='RECEIVED') AS event_count,
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.milestone.completed') AS audit_count,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed') AS outbox_count`,
        [organizationId, deliveryIdValue],
      );
      await testPool.query(
        `CREATE FUNCTION public.${failure.functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN IF ${failure.predicate} THEN RAISE EXCEPTION 'injected progress persistence failure' USING ERRCODE='XX000'; END IF; RETURN NEW; END $$`,
      );
      await testPool.query(`CREATE TRIGGER ${failure.triggerName} BEFORE INSERT ON ${failure.table} FOR EACH ROW EXECUTE FUNCTION public.${failure.functionName}()`);
      try {
        const failed = await request(client, 'POST', `/api/v2/deliveries/${deliveryIdValue}/milestones/RECEIVED/complete`, session, {
          'idempotency-key': key, 'if-match': '"v4"', 'x-request-id': randomUUID(),
        }, body);
        expect(failed.statusCode).toBe(503);
        expect(failed.body).toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE', retryable: true });
        expect(await deliveryFacts(testPool, deliveryIdValue)).toEqual(factsBefore);
        const writesAfter = await testPool.query(
          `SELECT
             (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_MILESTONE_COMPLETED' AND payload->'event'->>'milestone'='RECEIVED') AS event_count,
             (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.milestone.completed') AS audit_count,
             (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed') AS outbox_count`,
          [organizationId, deliveryIdValue],
        );
        expect(writesAfter.rows[0]).toEqual(writesBefore.rows[0]);
      } finally {
        await testPool.query(`DROP TRIGGER IF EXISTS ${failure.triggerName} ON ${failure.table}`);
        await testPool.query(`DROP FUNCTION IF EXISTS public.${failure.functionName}()`);
      }
      const recovered = await request(client, 'POST', `/api/v2/deliveries/${deliveryIdValue}/milestones/RECEIVED/complete`, session, {
        'idempotency-key': key, 'if-match': '"v4"', 'x-request-id': randomUUID(),
      }, body);
      expect(recovered.statusCode, JSON.stringify(recovered.body)).toBe(200);
      expect(recovered.body).toMatchObject({ status: 'COMPLETED', currentMilestone: 'RECEIVED', version: 5 });
      const completedCounts = await testPool.query<{ event_count: string; audit_count: string; outbox_count: string }>(
        `SELECT
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_MILESTONE_COMPLETED' AND payload->'event'->>'milestone'='RECEIVED') AS event_count,
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.milestone.completed') AS audit_count,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed') AS outbox_count`,
        [organizationId, deliveryIdValue],
      );
      expect(completedCounts.rows[0]).toEqual({ event_count: '1', audit_count: '2', outbox_count: '2' });
    }

    const receiptDeliveryId = deliveryIds[2]!;
    const receiptKey = randomUUID();
    const receiptPath = `/api/v2/deliveries/${receiptDeliveryId}/milestones/RECEIVED/complete`;
    const receiptBody = { actualAt: '2026-12-21T10:00:00.000654Z', note: 'Receipt contract rollback.' };
    const receiptFactsBefore = await deliveryFacts(testPool, receiptDeliveryId);
    const receiptOutboxBefore = await testPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed'`,
      [organizationId, receiptDeliveryId],
    );
    const progressService = app!.get(DeliveryProgressService);
    const complete = progressService.complete.bind(progressService);
    const invalidReceipt = vi.spyOn(progressService, 'complete').mockImplementation(async (input) => ({
      ...await complete(input), ...(input.deliveryId === receiptDeliveryId ? { unexpectedContractField: true } : {}),
    } as Awaited<ReturnType<DeliveryProgressService['complete']>>));
    try {
      const failed = await request(client, 'POST', receiptPath, session, { 'idempotency-key': receiptKey, 'if-match': '"v4"' }, receiptBody);
      expect(failed.statusCode).toBe(500);
      expect(failed.body).toMatchObject({ code: 'INTERNAL_ERROR' });
      expect(await deliveryFacts(testPool, receiptDeliveryId)).toEqual(receiptFactsBefore);
      const receiptOutboxAfter = await testPool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed'`,
        [organizationId, receiptDeliveryId],
      );
      expect(receiptOutboxAfter.rows).toEqual(receiptOutboxBefore.rows);
      const failedCommand = await testPool.query<{ state: string }>(
        `SELECT state FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid
          AND operation_id='completeDeliveryMilestoneV2' AND resource_id=$3::uuid AND key_hash=$4`,
        [organizationId, orderContextViewerId, receiptDeliveryId, createHash('sha256').update(receiptKey).digest()],
      );
      expect(failedCommand.rows).toHaveLength(1);
      expect(failedCommand.rows[0]?.state).toBe('FAILED');
    } finally {
      invalidReceipt.mockRestore();
    }
  });

  it('keeps PostgreSQL 57014 recoverable at Delivery snapshot, COMPLETE time canonicalization, and success-receipt query boundaries', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const deliveryIds = [randomUUID(), randomUUID(), randomUUID()];
    const orderIds = [randomUUID(), randomUUID(), randomUUID()];
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.progress','Progress Delivery milestones',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.progress' ON CONFLICT DO NOTHING`, [roleId]);
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.progress'`, [roleId]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=ANY($3::uuid[])`, [organizationId, orderContextViewerId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=ANY($2::uuid[])`, [organizationId, deliveryIds]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=ANY($2::uuid[])`, [organizationId, orderIds]);
    };
    for (const [index, deliveryIdValue] of deliveryIds.entries()) {
      await testPool.query(
        `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
         VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
        [orderIds[index], organizationId, customerId, `DELIVERY-TIMEOUT-${randomUUID()}`, ownerId, groupId],
      );
      await seedDelivery(testPool, organizationId, deliveryIdValue!, orderIds[index]!, ownerId, groupId, `delivery-timeout-${index}`);
    }

    const injectPgTimeout = () => Object.assign(new Error('synthetic query cancellation'), { code: '57014' });
    type QueryFault = { readonly mockRestore: () => void; readonly wasInjected: () => boolean };
    const installQueryFailure = (matches: (text: string, values: readonly unknown[]) => boolean): QueryFault => {
      const queryPrototype = pg.Client.prototype as unknown as { query: (...args: unknown[]) => Promise<unknown> };
      const originalQuery = queryPrototype.query;
      let injected = false;
      const mock = vi.spyOn(queryPrototype, 'query').mockImplementation(function (this: unknown, ...args: unknown[]) {
        const query = args[0];
        const text = typeof query === 'string'
          ? query
          : query !== null && typeof query === 'object' && 'text' in query && typeof query.text === 'string'
            ? query.text
            : undefined;
        const values = Array.isArray(args[1]) ? args[1] : [];
        if (!injected && text !== undefined && matches(text, values)) {
          injected = true;
          return Promise.reject(injectPgTimeout());
        }
        return originalQuery.apply(this, args);
      });
      return { mockRestore: () => mock.mockRestore(), wasInjected: () => injected };
    };
    const scenarios: Array<{
      readonly name: string;
      readonly matches: (deliveryIdValue: string, actualAt: string) => (text: string, values: readonly unknown[]) => boolean;
    }> = [
      {
        name: 'snapshot milestone query',
        matches: (deliveryIdValue) => (text, values) => text.includes('FROM operations.delivery_milestone')
          && text.includes('ORDER BY sequence_no ASC, id ASC') && values[1] === deliveryIdValue,
      },
      {
        name: 'COMPLETE actual-time canonicalization query',
        matches: (_deliveryIdValue, actualAt) => (text, values) => text.includes("SELECT to_char($1::timestamptz AT TIME ZONE 'UTC'")
          && values[0] === actualAt,
      },
      {
        name: 'success receipt projection query',
        matches: (deliveryIdValue) => (text, values) => text.includes('owner.display_name AS owner_label')
          && text.includes('FROM operations.delivery d') && values[1] === deliveryIdValue,
      },
    ];

    for (const [index, scenario] of scenarios.entries()) {
      const deliveryIdValue = deliveryIds[index]!;
      const milestonePath = `/api/v2/deliveries/${deliveryIdValue}/milestones/SHIPPED/complete`;
      const start = await request(client, 'POST', `/api/v2/deliveries/${deliveryIdValue}/start`, session,
        { 'idempotency-key': randomUUID(), 'if-match': '"v1"' }, {});
      expect(start.statusCode, `${scenario.name} setup start: ${JSON.stringify(start.body)}`).toBe(200);
      expect(start.body).toMatchObject({ status: 'IN_PROGRESS', version: 2 });

      const key = randomUUID();
      const actualAt = `2026-12-12T10:00:0${index}.123456Z`;
      const body = { actualAt, note: `recover ${scenario.name}` };
      const headers = { 'idempotency-key': key, 'if-match': '"v2"' };
      const before = await deliveryFacts(testPool, deliveryIdValue);
      const fault = installQueryFailure(scenario.matches(deliveryIdValue, actualAt));
      let unavailable: HttpResult;
      try {
        unavailable = await request(client, 'POST', milestonePath, session, headers, body);
      } finally {
        fault.mockRestore();
      }
      expect(fault.wasInjected(), `${scenario.name} did not reach the injected SQL query`).toBe(true);
      expect(unavailable!.statusCode, `${scenario.name}: ${JSON.stringify(unavailable!.body)}`).toBe(503);
      expect(unavailable!.body).toMatchObject({ status: 503, retryable: true });
      expect(unavailable!.headers.get('content-location')).toBe('/api/v2/commands/status');
      expect(unavailable!.headers.get('retry-after')).toBe('1');
      expect(unavailable!.headers.get('cache-control')).toContain('no-store');
      expect(await deliveryFacts(testPool, deliveryIdValue)).toEqual(before);

      const recovered = await request(client, 'POST', milestonePath, session, headers, body);
      expect(recovered.statusCode, `${scenario.name} retry: ${JSON.stringify(recovered.body)}`).toBe(200);
      expect(recovered.body).toMatchObject({ status: 'IN_PROGRESS', version: 3 });
      const replay = await request(client, 'POST', milestonePath, session, headers, body);
      expect(replay.statusCode).toBe(200);
      expect(replay.headers.get('idempotent-replay')).toBe('true');
      expect(replay.headers.get('etag')).toBe(recovered.headers.get('etag'));
      expect(replay.body).toEqual(recovered.body);
      const writeCounts = await testPool.query<{ facts: string; audits: string; outbox: string; status: string; version: string }>(
        `SELECT
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_MILESTONE_COMPLETED' AND payload->'event'->>'milestone'='SHIPPED') AS facts,
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.milestone.completed' AND after_summary->>'milestoneCode'='SHIPPED') AS audits,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.milestone.completed') AS outbox,
           (SELECT status FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid) AS status,
           (SELECT version::text FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid) AS version`,
        [organizationId, deliveryIdValue],
      );
      expect(writeCounts.rows[0]).toEqual({ facts: '1', audits: '1', outbox: '1', status: 'IN_PROGRESS', version: '3' });
    }
  });

  it('rejects progress when the session expires on the Delivery lock or is revoked before the Identity lock', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(orderContextViewer);
    const progressDeliveryId = randomUUID();
    const progressOrderId = randomUUID();
    const roleResult = await testPool.query<{ role_id: string }>(
      'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid',
      [organizationId, orderContextViewerId],
    );
    const roleId = roleResult.rows[0]?.role_id;
    expect(roleId).toBeDefined();
    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.progress','Progress Delivery milestones',true) ON CONFLICT (code) DO NOTHING`, [randomUUID()]);
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.progress' ON CONFLICT DO NOTHING`, [roleId]);
    const sessionState = await testPool.query<{ id: string; expires_at: Date; revoked_at: Date | null }>(
      'SELECT id::text AS id,expires_at,revoked_at FROM iam.session WHERE token_hash=$1', [sessionTokenHash(session)],
    );
    expect(sessionState.rows).toHaveLength(1);
    dynamicDeliveryFixtureCleanup = async () => {
      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.progress'`, [roleId]);
      await testPool.query('UPDATE iam.session SET expires_at=$2,revoked_at=$3 WHERE id=$1::uuid', [sessionState.rows[0]!.id, sessionState.rows[0]!.expires_at, sessionState.rows[0]!.revoked_at]);
      await testPool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, orderContextViewerId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid`, [organizationId, progressDeliveryId]);
      await testPool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, progressOrderId]);
    };
    await testPool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [progressOrderId, organizationId, customerId, `DELIVERY-SESSION-${randomUUID()}`, ownerId, groupId],
    );
    await seedDelivery(testPool, organizationId, progressDeliveryId, progressOrderId, ownerId, groupId, 'delivery-progress-session-guard');
    const before = await deliveryFacts(testPool, progressDeliveryId);
    const locker = await testPool.connect();
    let transactionOpen = false;
    let responsePromise: Promise<HttpResult> | undefined;
    const requestId = randomUUID();
    const expiry = await testPool.query<{ expires_at: Date }>(
      `UPDATE iam.session SET expires_at=clock_timestamp()+interval '900 milliseconds' WHERE token_hash=$1 RETURNING expires_at`,
      [sessionTokenHash(session)],
    );
    const expiresAt = expiry.rows[0]?.expires_at;
    expect(expiresAt).toBeInstanceOf(Date);
    try {
      await locker.query('BEGIN');
      transactionOpen = true;
      await locker.query('SELECT id FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE', [organizationId, progressDeliveryId]);
      responsePromise = request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session, {
        'idempotency-key': randomUUID(), 'if-match': '"v1"', 'x-request-id': requestId,
      }, {});
      await waitForDeliveryLockWait(testPool);
      const remaining = await testPool.query<{ milliseconds: number }>(
        `SELECT GREATEST(0,ceil(extract(epoch FROM ($1::timestamptz-clock_timestamp()))*1000))::int AS milliseconds`, [expiresAt],
      );
      await new Promise((resolve) => setTimeout(resolve, Number(remaining.rows[0]?.milliseconds ?? 0) + 25));
      await locker.query('COMMIT');
      transactionOpen = false;
      const expired = await responsePromise;
      expect(expired.statusCode).toBe(401);
      expect(expired.body).toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
      expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(before);
    } finally {
      if (transactionOpen) await locker.query('ROLLBACK');
      locker.release();
      await responsePromise?.catch(() => undefined);
      await testPool.query('UPDATE iam.session SET expires_at=$2 WHERE id=$1::uuid', [sessionState.rows[0]!.id, sessionState.rows[0]!.expires_at]);
    }

    const childLocker = await testPool.connect();
    let childTransactionOpen = false;
    let childResponsePromise: Promise<HttpResult> | undefined;
    const childExpiry = await testPool.query<{ expires_at: Date }>(
      `UPDATE iam.session SET expires_at=clock_timestamp()+interval '900 milliseconds' WHERE token_hash=$1 RETURNING expires_at`,
      [sessionTokenHash(session)],
    );
    const childExpiresAt = childExpiry.rows[0]?.expires_at;
    expect(childExpiresAt).toBeInstanceOf(Date);
    try {
      await childLocker.query('BEGIN');
      childTransactionOpen = true;
      await childLocker.query(
        `SELECT id FROM operations.delivery_milestone
          WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='SHIPPED' FOR UPDATE`,
        [organizationId, progressDeliveryId],
      );
      childResponsePromise = request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session, {
        'idempotency-key': randomUUID(), 'if-match': '"v1"', 'x-request-id': randomUUID(),
      }, {});
      await waitForQueryLock(testPool, 'operations.delivery_milestone');
      const remaining = await testPool.query<{ milliseconds: number }>(
        `SELECT GREATEST(0,ceil(extract(epoch FROM ($1::timestamptz-clock_timestamp()))*1000))::int AS milliseconds`, [childExpiresAt],
      );
      await new Promise((resolve) => setTimeout(resolve, Number(remaining.rows[0]?.milliseconds ?? 0) + 25));
      await childLocker.query('COMMIT');
      childTransactionOpen = false;
      const expiredAfterChildWait = await childResponsePromise;
      expect(expiredAfterChildWait.statusCode).toBe(401);
      expect(expiredAfterChildWait.body).toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
      expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(before);
      const progressWrites = await testPool.query<{ event_count: string; audit_count: string; outbox_count: string; completed_count: string }>(
        `SELECT
           (SELECT count(*)::text FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND event_type='DELIVERY_STARTED') AS event_count,
           (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_id=$2::uuid AND action='delivery.started') AS audit_count,
           (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type IN ('delivery.milestone.completed','delivery.milestone.skipped')) AS outbox_count,
           (SELECT count(*)::text FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='COMPLETED') AS completed_count`,
        [organizationId, progressDeliveryId],
      );
      expect(progressWrites.rows[0]).toEqual({ event_count: '0', audit_count: '0', outbox_count: '0', completed_count: '1' });
    } finally {
      if (childTransactionOpen) await childLocker.query('ROLLBACK');
      childLocker.release();
      await childResponsePromise?.catch(() => undefined);
      await testPool.query('UPDATE iam.session SET expires_at=$2 WHERE id=$1::uuid', [sessionState.rows[0]!.id, sessionState.rows[0]!.expires_at]);
    }

    const barrierId = randomUUID();
    const barrier = requireBarrier(requestBarrier).block(barrierId);
    let releaseBarrier: (() => void) | undefined = barrier.release;
    try {
      const revokedRequest = request(client, 'POST', `/api/v2/deliveries/${progressDeliveryId}/start`, session, {
        'idempotency-key': randomUUID(), 'if-match': '"v1"', 'x-request-id': barrierId,
      }, {});
      await barrier.reached;
      await testPool.query('UPDATE iam.session SET revoked_at=clock_timestamp() WHERE id=$1::uuid', [sessionState.rows[0]!.id]);
      releaseBarrier();
      releaseBarrier = undefined;
      const revoked = await revokedRequest;
      expect(revoked.statusCode).toBe(401);
      expect(revoked.body).toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
      expect(await deliveryFacts(testPool, progressDeliveryId)).toEqual(before);
    } finally {
      releaseBarrier?.();
      await testPool.query('UPDATE iam.session SET expires_at=$2,revoked_at=$3 WHERE id=$1::uuid', [sessionState.rows[0]!.id, sessionState.rows[0]!.expires_at, sessionState.rows[0]!.revoked_at]);
    }
  });

  it('returns a closed DeliveryV2 projection with read-only capabilities and representation headers', async () => {
    const client = requireState(baseUrl, viewer, pool);
    const before = await deliveryFacts(requirePool(pool), deliveryId);
    const requestId = '00000000-0000-4000-8000-000000001890';

    const uppercaseResponse = await request(client, 'GET', `/api/v2/deliveries/${deliveryId.toUpperCase()}`, requireSession(viewer), { 'x-request-id': requestId });
    const response = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, requireSession(viewer), { 'x-request-id': requestId });

    expect(uppercaseResponse.statusCode).toBe(200);
    expect(uppercaseResponse.body).toEqual(response.body);
    expect(response.statusCode).toBe(200);
    expect(response.headers.get('etag')).toBe('"v1"');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe(requestId);
    const body = response.body;
    expect(Object.keys(body).sort()).toEqual([
      'allowedTransitions', 'audit', 'capabilities', 'currentMilestone', 'evidence', 'id', 'milestones',
      'openExceptions', 'order', 'organizationId', 'owner', 'ownerGroup', 'status', 'version',
    ].sort());
    expect(Object.keys(body.order as JsonRecord).sort()).toEqual(['href', 'id', 'label', 'type', 'visibility']);
    expect(Object.keys(body.ownerGroup as JsonRecord).sort()).toEqual(['id', 'label', 'visibility']);
    expect(Object.keys(body.audit as JsonRecord).sort()).toEqual(['createdAt', 'createdBy', 'updatedAt', 'updatedBy']);
    const audit = body.audit as JsonRecord;
    expect(Object.keys(audit.createdBy as JsonRecord).sort()).toEqual(['id', 'label', 'visibility']);
    expect(Object.keys(audit.updatedBy as JsonRecord).sort()).toEqual(['id', 'label', 'visibility']);
    expect(body).toMatchObject({
      id: deliveryId,
      organizationId,
      order: { visibility: 'REDACTED', type: 'ORDER', id: null, label: null, href: null },
      owner: { visibility: 'REDACTED', id: null, label: null },
      ownerGroup: { visibility: 'REDACTED', id: null, label: null },
      status: 'PLANNED',
      currentMilestone: 'FOB_COMPLETED',
      openExceptions: [],
      evidence: [],
      capabilities: ['delivery.readActivity'],
      allowedTransitions: [],
      version: 1,
      audit: {
        createdBy: { visibility: 'REDACTED', id: null, label: null },
        updatedBy: { visibility: 'REDACTED', id: null, label: null },
      },
    });
    const milestones = body.milestones as JsonRecord[];
    expect(milestones).toHaveLength(4);
    expect(milestones.map((milestone) => milestone.code)).toEqual(['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED']);
    for (const milestone of milestones) {
      expect(Object.keys(milestone).sort()).toEqual(['actualAt', 'code', 'location', 'note', 'plannedAt', 'status']);
    }
    expect(body.milestones).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'FOB_COMPLETED', status: 'COMPLETED', actualAt: '2026-12-04T00:00:00.123456Z' }),
    ]));
    expect(await deliveryFacts(requirePool(pool), deliveryId)).toEqual(before);
    const grants = await requirePool(pool).query<{ code: string }>(
      `SELECT p.code FROM iam.user_role_binding b JOIN iam.role_permission rp ON rp.role_id=b.role_id JOIN iam.permission p ON p.id=rp.permission_id WHERE b.organization_id=$1 AND b.user_id=$2 ORDER BY p.code`,
      [organizationId, viewerId],
    );
    expect(grants.rows.map((row) => row.code)).toEqual(['delivery.read']);
  });

  it('lists the scoped Delivery projection with bounded pagination headers and no Files disclosure without file.read', async () => {
    const client = requireState(baseUrl, viewer, pool);
    const requestId = '00000000-0000-4000-8000-000000001891';
    const response = await request(client, 'GET', '/api/v2/deliveries?page[size]=1&sort=-updatedAt%2C-id', requireSession(viewer), { 'x-request-id': requestId });

    expect(response.statusCode).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(Object.keys(response.body).sort()).toEqual(['data', 'page']);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data).toEqual([expect.objectContaining({
      id: deliveryId,
      organizationId,
      evidence: [],
      capabilities: ['delivery.readActivity'],
      allowedTransitions: [],
    })]);
    expect(response.body.page).toEqual({ hasNext: false, nextCursor: null });

    const hidden = await request(client, 'GET', '/api/v2/deliveries?filter[ownerId]=00000000-0000-4000-8000-000000001813', requireSession(outOfScope), {});
    expect(hidden.statusCode).toBe(200);
    expect(hidden.body).toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
  });

  it('continues all supported tuple pages at microsecond precision and binds cursors to filters and current scope', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(viewer);
    await seedPaginationDeliveries(testPool);
    const listPath = (params: Record<string, string>) => `/api/v2/deliveries?${new URLSearchParams(params).toString()}`;
    const collect = async (sort?: string): Promise<string[]> => {
      const ids: string[] = [];
      let after: string | undefined;
      for (let pageIndex = 0; pageIndex < 5; pageIndex += 1) {
        const response = await request(client, 'GET', listPath({ 'page[size]': '1', ...(sort === undefined ? {} : { sort }), ...(after === undefined ? {} : { 'page[after]': after }) }), session);
        expect(response.statusCode).toBe(200);
        const rows = response.body.data as JsonRecord[];
        ids.push(...rows.map((row) => stringField(row, 'id')));
        const page = response.body.page as JsonRecord;
        if (page.hasNext === false) {
          expect(page.nextCursor).toBeNull();
          return ids;
        }
        expect(typeof page.nextCursor).toBe('string');
        after = page.nextCursor as string;
      }
      throw new Error(`Delivery pagination did not terminate for ${sort}.`);
    };

    expect(await collect('updatedAt,id')).toEqual([pageDeliveryIds[2], pageDeliveryIds[1], pageDeliveryIds[0], deliveryId]);
    expect(await collect('status,id')).toEqual([pageDeliveryIds[2], pageDeliveryIds[1], pageDeliveryIds[0], deliveryId]);
    expect(await collect('plannedAt,id')).toEqual([pageDeliveryIds[0], pageDeliveryIds[1], pageDeliveryIds[2], deliveryId]);
    expect(await collect('-plannedAt,-id')).toEqual([pageDeliveryIds[1], pageDeliveryIds[0], deliveryId, pageDeliveryIds[2]]);
    expect(await collect()).toEqual([deliveryId, ...pageDeliveryIds]);

    const microsecondRange = await request(client, 'GET', listPath({
      'filter[plannedFrom]': '2026-12-04T00:00:00Z',
      'filter[plannedTo]': '2026-12-04T00:00:00.000001Z',
      sort: 'plannedAt,id',
    }), session);
    expect(microsecondRange.statusCode).toBe(200);
    expect((microsecondRange.body.data as JsonRecord[]).map((row) => row.id)).toEqual([pageDeliveryIds[0]]);

    const cursorQuery = { 'page[size]': '1', sort: 'updatedAt,id' };
    const firstPage = await request(client, 'GET', listPath(cursorQuery), session);
    const cursor = stringField(firstPage.body.page as JsonRecord, 'nextCursor');
    const validContinuation = await request(client, 'GET', listPath({ ...cursorQuery, 'page[after]': cursor }), session);
    const wrongSort = await request(client, 'GET', listPath({ 'page[size]': '1', sort: 'plannedAt,id', 'page[after]': cursor }), session);
    const wrongSize = await request(client, 'GET', listPath({ 'page[size]': '2', sort: 'updatedAt,id', 'page[after]': cursor }), session);
    const wrongFilter = await request(client, 'GET', listPath({ ...cursorQuery, 'filter[status]': 'PLANNED', 'page[after]': cursor }), session);
    const invalidSignatureCursor = 'v2.invalid.invalid';
    const invalidSignature = await request(client, 'GET', listPath({ 'page[after]': invalidSignatureCursor }), session);
    expect(validContinuation.statusCode).toBe(200);
    expect((validContinuation.body.data as JsonRecord[])).toHaveLength(1);
    const invalidCursorMessages = [
      [wrongSort, cursor], [wrongSize, cursor], [wrongFilter, cursor],
      [invalidSignature, invalidSignatureCursor],
    ] as const;
    const errorMessages = invalidCursorMessages.map(([response, cursorValue]) => expectInvalidCursorProblem(response, cursorValue));
    for (const message of errorMessages) expect(message).toBe(errorMessages[0]);

    const deliveryScope = await testPool.query<{ id: string }>(
      `SELECT id::text AS id FROM iam.user_data_scope WHERE organization_id=$1::uuid AND user_id=$2::uuid AND resource_type='DELIVERY'`,
      [organizationId, viewerId],
    );
    const scopeId = deliveryScope.rows[0]?.id;
    expect(scopeId).toBeDefined();
    try {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET' WHERE id=$1::uuid`, [scopeId]);
      await testPool.query(`DELETE FROM iam.data_scope_group WHERE organization_id=$1::uuid AND scope_id=$2::uuid`, [organizationId, scopeId]);
      const staleScopeCursor = await request(client, 'GET', listPath({ ...cursorQuery, 'page[after]': cursor }), session);
      const emptyFirstPage = await request(client, 'GET', '/api/v2/deliveries', session);
      expect(expectInvalidCursorProblem(staleScopeCursor, cursor)).toBe(errorMessages[0]);
      expect(emptyFirstPage.statusCode).toBe(200);
      expect(emptyFirstPage.body).toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE id=$1::uuid`, [scopeId]);
      await testPool.query(`DELETE FROM iam.data_scope_group WHERE organization_id=$1::uuid AND scope_id=$2::uuid`, [organizationId, scopeId]);
    }

    await testPool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'organization.tree.read','Read organization tree',true) ON CONFLICT (code) DO NOTHING`, ['00000000-0000-4000-8000-000000001896']);
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='organization.tree.read' ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001860']);
    await testPool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'ORGANIZATION','ALL_ORG') ON CONFLICT (organization_id,user_id,resource_type) DO NOTHING`, ['00000000-0000-4000-8000-000000001897', organizationId, viewerId]);
    const upperOwner = await request(client, 'GET', listPath({ 'filter[ownerId]': viewerId.toUpperCase() }), session);
    const lowerOwner = await request(client, 'GET', listPath({ 'filter[ownerId]': viewerId.toLowerCase() }), session);
    const upperGroup = await request(client, 'GET', listPath({ 'filter[groupId]': groupId.toUpperCase() }), session);
    expect(upperOwner.statusCode).toBe(200);
    expect(upperOwner.body).toEqual(lowerOwner.body);
    expect((upperOwner.body.data as JsonRecord[]).map((row) => row.id)).toEqual([...pageDeliveryIds]);
    expect(upperGroup.statusCode).toBe(200);
    expect((upperGroup.body.data as JsonRecord[]).map((row) => row.id)).toEqual([deliveryId, ...pageDeliveryIds]);
  });

  it('uses the same transaction-time membership validity for owner filtering and owner projection on an existing session', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const session = requireSession(viewer);
    const userListPermissionId = '00000000-0000-4000-8000-0000000018A5';
    const userScopeId = '00000000-0000-4000-8000-0000000018A6';
    const membershipId = '00000000-0000-4000-8000-0000000018A7';
    await testPool.query(
      `INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'user.list','List organization users',true) ON CONFLICT (code) DO NOTHING`,
      [userListPermissionId],
    );
    await testPool.query(
      `INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='user.list' ON CONFLICT DO NOTHING`,
      ['00000000-0000-4000-8000-000000001860'],
    );
    await testPool.query(
      `INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type)
       VALUES ($1,$2,$3,'USER','GROUP_SET') ON CONFLICT (organization_id,user_id,resource_type) DO UPDATE SET scope_type='GROUP_SET'`,
      [userScopeId, organizationId, viewerId],
    );
    await testPool.query(
      `INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
      [userScopeId, organizationId, groupId],
    );
    await testPool.query(
      `INSERT INTO org.membership (id,organization_id,user_id,business_group_id,is_primary,status,valid_from,valid_to)
       VALUES ($1,$2,$3,$4,false,'ACTIVE',CURRENT_TIMESTAMP-INTERVAL '1 day',CURRENT_TIMESTAMP+INTERVAL '1 day')`,
      [membershipId, organizationId, ownerId, groupId],
    );

    try {
      const activeOwnerFilter = await request(client, 'GET', `/api/v2/deliveries?filter[ownerId]=${ownerId}`, session);
      expect(activeOwnerFilter.statusCode).toBe(200);
      expect((activeOwnerFilter.body.data as JsonRecord[]).map((row) => row.id)).toEqual([deliveryId]);
      expect((activeOwnerFilter.body.data as JsonRecord[])[0]).toMatchObject({ owner: { visibility: 'VISIBLE', id: ownerId } });

      await testPool.query(`UPDATE org.membership SET valid_to=CURRENT_TIMESTAMP-INTERVAL '1 minute' WHERE id=$1::uuid`, [membershipId]);
      const expiredOwnerFilter = await request(client, 'GET', `/api/v2/deliveries?filter[ownerId]=${ownerId}`, session);
      const expiredOwnerProjection = await request(client, 'GET', '/api/v2/deliveries', session);
      expect(expiredOwnerFilter.statusCode).toBe(200);
      expect(expiredOwnerFilter.body.data).toEqual([]);
      expect((expiredOwnerProjection.body.data as JsonRecord[]).find((row) => row.id === deliveryId)).toMatchObject({
        owner: { visibility: 'REDACTED', id: null },
      });
    } finally {
      await testPool.query(`DELETE FROM org.membership WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, membershipId]);
      await testPool.query(`DELETE FROM iam.data_scope_group WHERE organization_id=$1::uuid AND scope_id=$2::uuid`, [organizationId, userScopeId]);
      await testPool.query(`DELETE FROM iam.user_data_scope WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, userScopeId]);
    }
  });

  it('validates GET query and headers against the local operation and keeps the route out of the formal profile', async () => {
    const client = requireHttp(baseUrl);
    const session = requireSession(viewer);
    const before = await deliveryFacts(requirePool(pool), deliveryId);

    const unknownQuery = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}?unexpected=value`, session);
    expect(unknownQuery.statusCode).toBe(400);
    expect(unknownQuery.headers.get('content-type')).toMatch(/^application\/problem\+json(?:;|$)/);
    expect(unknownQuery.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(unknownQuery.body.retryable).toBe(false);
    expect(unknownQuery.body.meta).toMatchObject({ kind: 'VALIDATION' });
    expect(unknownQuery.body).not.toHaveProperty('violations');
    expect((unknownQuery.body.meta as JsonRecord).violations).toEqual([
      expect.objectContaining({ field: 'unexpected', code: 'UNKNOWN_QUERY_PARAMETER', message: expect.any(String) }),
    ]);

    const orderUnknownHeader = await request(client, 'GET', `/api/v2/orders/${orderId}/delivery`, session, { 'x-undeclared-test': 'unexpected' });
    expect(orderUnknownHeader.statusCode).toBe(400);
    expect(orderUnknownHeader.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect((orderUnknownHeader.body.meta as JsonRecord).violations).toEqual([
      expect.objectContaining({ field: 'x-undeclared-test', code: 'UNKNOWN_HEADER' }),
    ]);

    const activityUnknownQuery = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}/activity?filter%5Baction%5D=DELIVERY_STARTED`, session);
    expect(activityUnknownQuery.statusCode).toBe(400);
    expect((activityUnknownQuery.body.meta as JsonRecord).violations).toEqual([
      expect.objectContaining({ field: 'filter[action]', code: 'UNKNOWN_QUERY_PARAMETER' }),
    ]);

    const activityUnknownHeader = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}/activity`, session, { 'x-undeclared-test': 'unexpected' });
    expect(activityUnknownHeader.statusCode).toBe(400);
    expect((activityUnknownHeader.body.meta as JsonRecord).violations).toEqual([
      expect.objectContaining({ field: 'x-undeclared-test', code: 'UNKNOWN_HEADER' }),
    ]);

    const unknownHeader = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, session, { 'x-undeclared-test': 'unexpected' });
    expect(unknownHeader.statusCode).toBe(400);
    expect(unknownHeader.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(unknownHeader.body.meta).toMatchObject({
      violations: expect.arrayContaining([
        expect.objectContaining({ field: 'x-undeclared-test', code: 'UNKNOWN_HEADER' }),
      ]),
    });

    const formalRoute = await request(requireHttp(formalBaseUrl), 'GET', `/api/v2/deliveries/${deliveryId}`);
    const formalOrderRoute = await request(requireHttp(formalBaseUrl), 'GET', `/api/v2/orders/${orderId}/delivery`);
    const formalActivityRoute = await request(requireHttp(formalBaseUrl), 'GET', `/api/v2/deliveries/${deliveryId}/activity`);
    expect([formalRoute.statusCode, formalOrderRoute.statusCode, formalActivityRoute.statusCode]).toEqual([404, 404, 404]);
    expect(await deliveryFacts(requirePool(pool), deliveryId)).toEqual(before);
  });

  it('returns 403 without delivery.read and hidden 404 for out-of-scope, cross-organization, and absent ids', async () => {
    const client = requireHttp(baseUrl);
    const before = {
      local: await deliveryFacts(requirePool(pool), deliveryId),
      foreign: await deliveryFacts(requirePool(pool), foreignDeliveryId),
    };
    const noPermission = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, requireSession(noRead));
    expect(noPermission.statusCode).toBe(403);
    expect(noPermission.body).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });

    const hidden = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, requireSession(outOfScope));
    const crossOrganization = await request(client, 'GET', `/api/v2/deliveries/${foreignDeliveryId}`, requireSession(viewer));
    const absent = await request(client, 'GET', '/api/v2/deliveries/00000000-0000-4000-8000-000000001899', requireSession(viewer));
    const otherOrgPrincipal = await request(client, 'GET', `/api/v2/deliveries/${deliveryId}`, requireSession(otherOrganization));
    for (const response of [hidden, crossOrganization, absent, otherOrgPrincipal]) {
      expect(response.statusCode).toBe(404);
      expect(response.body).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    }
    expect(hidden.body).toMatchObject({ code: crossOrganization.body.code, status: crossOrganization.body.status });
    expect(crossOrganization.body).toMatchObject({ code: absent.body.code, status: absent.body.status });
    expect({
      local: await deliveryFacts(requirePool(pool), deliveryId),
      foreign: await deliveryFacts(requirePool(pool), foreignDeliveryId),
    }).toEqual(before);
  });

  it('resolves list evidence through the real target and current file scope, ignoring cached link ownership', async () => {
    const testPool = requirePool(pool);
    const targetResult = await testPool.query<{ id: string }>(
      'SELECT id::text AS id FROM operations.delivery_milestone WHERE organization_id=$1 AND delivery_id=$2 ORDER BY sequence_no LIMIT 1',
      [organizationId, deliveryId],
    );
    const targetId = targetResult.rows[0]?.id;
    expect(targetId).toBeDefined();
    const fileIdForEvidence = '00000000-0000-4000-8000-000000001892';
    const linkId = '00000000-0000-4000-8000-000000001893';
    const hiddenFileId = '00000000-0000-4000-8000-000000001898';
    const hiddenLinkId = '00000000-0000-4000-8000-000000001899';
    const exceptionId = '00000000-0000-4000-8000-0000000018a2';
    const exceptionFileId = '00000000-0000-4000-8000-0000000018a3';
    const exceptionLinkId = '00000000-0000-4000-8000-0000000018a4';
    await testPool.query(
      `INSERT INTO operations.delivery_exception (id,organization_id,delivery_id,category,severity,summary,reported_by)
       VALUES ($1,$2,$3,'DOCUMENTATION','LOW','List evidence exception',$4)`,
      [exceptionId, organizationId, deliveryId, ownerId],
    );
    await testPool.query('INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code=$2 ON CONFLICT DO NOTHING', ['00000000-0000-4000-8000-000000001860', 'file.read']);
    await testPool.query('INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,$4,$5)', ['00000000-0000-4000-8000-000000001894', organizationId, viewerId, 'FILE', 'OWN']);
    await testPool.query(
      'INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [fileIdForEvidence, organizationId, viewerId, groupId, 'private/delivery-evidence-test-object-key', 'proof.pdf', 'application/pdf', 32, 'AVAILABLE'],
    );
    await testPool.query(
      'INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [hiddenFileId, organizationId, ownerId, groupId, 'private/delivery-evidence-hidden-object-key', 'hidden-proof.pdf', 'application/pdf', 32, 'AVAILABLE'],
    );
    await testPool.query(
      'INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [exceptionFileId, organizationId, viewerId, groupId, 'private/delivery-exception-evidence-object-key', 'exception-proof.pdf', 'application/pdf', 32, 'AVAILABLE'],
    );
    await testPool.query(
      'INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [linkId, organizationId, fileIdForEvidence, 'DELIVERY', targetId, 'MILESTONE_EVIDENCE', viewerId, ownerId, staleGroupId],
    );
    await testPool.query(
      'INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [hiddenLinkId, organizationId, hiddenFileId, 'DELIVERY', targetId, 'MILESTONE_EVIDENCE', viewerId, viewerId, groupId],
    );
    await testPool.query(
      'INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [exceptionLinkId, organizationId, exceptionFileId, 'DELIVERY', exceptionId, 'EXCEPTION_EVIDENCE', viewerId, ownerId, staleGroupId],
    );
    const localBaseUrl = requireState(baseUrl, viewer, pool);
    const visible = await request(localBaseUrl, 'GET', '/api/v2/deliveries', requireSession(viewer), {});

    expect(visible.statusCode).toBe(200);
    const visibleDelivery = (visible.body.data as JsonRecord[]).find((row) => row.id === deliveryId);
    expect(visibleDelivery).toEqual(expect.objectContaining({
      evidence: expect.arrayContaining([expect.objectContaining({
        id: linkId,
        targetType: 'MILESTONE',
        targetId,
        file: expect.objectContaining({
          fileId: fileIdForEvidence,
          purpose: 'MILESTONE_EVIDENCE',
          status: 'AVAILABLE',
          authorizationMode: 'LIVE_RESOURCE_RESOLVER',
        }),
      }), expect.objectContaining({
        id: exceptionLinkId,
        targetType: 'EXCEPTION',
        targetId: exceptionId,
        file: expect.objectContaining({ fileId: exceptionFileId, purpose: 'EXCEPTION_EVIDENCE', status: 'AVAILABLE' }),
      })]),
    }));
    expect(JSON.stringify(visibleDelivery)).not.toContain(hiddenFileId);
    await testPool.query(`UPDATE files.file_object SET status='QUARANTINED',version=version+1 WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, fileIdForEvidence]);
    const changedStatus = await request(localBaseUrl, 'GET', '/api/v2/deliveries', requireSession(viewer), {});
    const changedDelivery = (changedStatus.body.data as JsonRecord[]).find((row) => row.id === deliveryId);
    expect(changedStatus.statusCode).toBe(200);
    expect(changedDelivery).toEqual(expect.objectContaining({
      evidence: expect.arrayContaining([
        expect.objectContaining({ id: linkId, targetId, file: expect.objectContaining({ fileId: fileIdForEvidence, status: 'QUARANTINED' }) }),
        expect.objectContaining({ id: exceptionLinkId, targetId: exceptionId, file: expect.objectContaining({ fileId: exceptionFileId, status: 'AVAILABLE' }) }),
      ]),
    }));

    const collisionTargetResult = await testPool.query<{ id: string }>(
      `SELECT id::text AS id FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='SHIPPED'`,
      [organizationId, pageDeliveryIds[0]],
    );
    const originalCollisionTargetId = collisionTargetResult.rows[0]?.id;
    expect(originalCollisionTargetId).toBeDefined();
    const collisionFileId = '00000000-0000-4000-8000-0000000018a8';
    const collisionLinkId = '00000000-0000-4000-8000-0000000018a9';
    const deliveryScopeResult = await testPool.query<{ id: string }>(
      `SELECT id::text AS id FROM iam.user_data_scope WHERE organization_id=$1::uuid AND user_id=$2::uuid AND resource_type='DELIVERY'`,
      [organizationId, viewerId],
    );
    const deliveryScopeId = deliveryScopeResult.rows[0]?.id;
    expect(deliveryScopeId).toBeDefined();
    try {
      await testPool.query(
        `INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status)
         VALUES ($1,$2,$3,$4,'private/delivery-collision-object-key','collision-proof.pdf','application/pdf',32,'AVAILABLE')`,
        [collisionFileId, organizationId, viewerId, groupId],
      );
      await testPool.query(`UPDATE operations.delivery_milestone SET id=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, originalCollisionTargetId, deliveryId]);
      await testPool.query(
        `INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id)
         VALUES ($1,$2,$3,'DELIVERY',$4,'MILESTONE_EVIDENCE',$5,$6,$7)`,
        [collisionLinkId, organizationId, collisionFileId, deliveryId, viewerId, ownerId, staleGroupId],
      );
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryScopeId]);
      const childOnlyList = await request(localBaseUrl, 'GET', '/api/v2/deliveries', requireSession(viewer));
      expect(childOnlyList.statusCode).toBe(200);
      const childOnlyDelivery = (childOnlyList.body.data as JsonRecord[]).find((row) => row.id === pageDeliveryIds[0]);
      expect(JSON.stringify(childOnlyDelivery)).not.toContain(collisionFileId);

      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryScopeId]);
      const ambiguousList = await request(localBaseUrl, 'GET', '/api/v2/deliveries', requireSession(viewer));
      expect(ambiguousList.statusCode).toBe(500);
      expect(ambiguousList.body).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
      expect(JSON.stringify(ambiguousList.body)).not.toContain(collisionFileId);
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG' WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryScopeId]);
      await testPool.query(`UPDATE operations.delivery_milestone SET id=$3::uuid WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryId, originalCollisionTargetId]);
      await testPool.query(`DELETE FROM files.file_link WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, collisionLinkId]);
      await testPool.query(`DELETE FROM files.file_object WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, collisionFileId]);
    }
  });

  it('fails closed on an authorized legacy parent link and keeps it hidden without intersecting FILE authority', async () => {
    const testPool = requirePool(pool);
    const client = requireHttp(baseUrl);
    const fileIdForLegacy = '00000000-0000-4000-8000-0000000018a0';
    const legacyLinkId = '00000000-0000-4000-8000-0000000018a1';
    const fileScope = await testPool.query<{ id: string }>(
      `SELECT id::text AS id FROM iam.user_data_scope WHERE organization_id=$1::uuid AND user_id=$2::uuid AND resource_type='FILE'`,
      [organizationId, viewerId],
    );
    const fileScopeId = fileScope.rows[0]?.id ?? '00000000-0000-4000-8000-000000001894';
    await testPool.query(
      `INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'FILE','OWN')
       ON CONFLICT (organization_id,user_id,resource_type) DO UPDATE SET scope_type='OWN'`,
      [fileScopeId, organizationId, viewerId],
    );
    await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='file.read' ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001860']);
    await testPool.query(
      `INSERT INTO files.file_object (id,organization_id,created_by,business_group_id,object_key,original_name,declared_content_type,declared_size_bytes,status)
       VALUES ($1,$2,$3,$4,'private/delivery-legacy-link-object-key','legacy-proof.pdf','application/pdf',32,'AVAILABLE')`,
      [fileIdForLegacy, organizationId, viewerId, groupId],
    );
    await testPool.query(
      `INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by,resource_owner_id,resource_business_group_id)
       VALUES ($1,$2,$3,'DELIVERY',$4,'MILESTONE_EVIDENCE',$5,$5,$6)`,
      [legacyLinkId, organizationId, fileIdForLegacy, deliveryId, viewerId, groupId],
    );

    try {
      const authorized = requireSession(viewer);
      const ambiguous = await request(client, 'GET', '/api/v2/deliveries', authorized);
      expect(ambiguous.statusCode).toBe(500);
      expect(ambiguous.body).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
      expect(JSON.stringify(ambiguous.body)).not.toContain(fileIdForLegacy);
      expect(JSON.stringify(ambiguous.body)).not.toContain(legacyLinkId);

      await testPool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='file.read'`, ['00000000-0000-4000-8000-000000001860']);
      const hiddenByPermission = await request(client, 'GET', '/api/v2/deliveries', authorized);
      expect(hiddenByPermission.statusCode).toBe(200);
      expect((hiddenByPermission.body.data as JsonRecord[]).find((row) => row.id === deliveryId)).toEqual(expect.objectContaining({ evidence: [] }));

      await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='file.read' ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001860']);
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET' WHERE id=$1::uuid`, [fileScopeId]);
      const hiddenByScope = await request(client, 'GET', '/api/v2/deliveries', authorized);
      expect(hiddenByScope.statusCode).toBe(200);
      expect((hiddenByScope.body.data as JsonRecord[]).find((row) => row.id === deliveryId)).toEqual(expect.objectContaining({ evidence: [] }));
    } finally {
      await testPool.query(`UPDATE iam.user_data_scope SET scope_type='OWN' WHERE id=$1::uuid`, [fileScopeId]);
      await testPool.query(`DELETE FROM files.file_link WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, legacyLinkId]);
      await testPool.query(`DELETE FROM files.file_object WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, fileIdForLegacy]);
      await testPool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='file.read' ON CONFLICT DO NOTHING`, ['00000000-0000-4000-8000-000000001860']);
    }
  });
});

async function seedFixture(pool: pg.Pool): Promise<void> {
  await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'delivery-http','Delivery HTTP'),($2,'delivery-http-other','Delivery HTTP other')`, [organizationId, otherOrganizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$3,'delivery-http-group','Delivery HTTP group'),($2,$4,'delivery-http-other-group','Delivery HTTP other group'),($5,$3,'delivery-http-stale-group','Delivery HTTP stale link group')`, [groupId, otherGroupId, organizationId, otherOrganizationId, staleGroupId]);
  const users = [
    [viewerId, organizationId, 'delivery-viewer', 'delivery-viewer@example.test', 'Delivery Viewer'],
    [noReadId, organizationId, 'delivery-no-read', 'delivery-no-read@example.test', 'No Delivery Read'],
    [outOfScopeId, organizationId, 'delivery-out-of-scope', 'delivery-out-of-scope@example.test', 'Out of Scope'],
    [ownerId, organizationId, 'delivery-owner', 'delivery-owner@example.test', 'Delivery Owner'],
    [otherOrgViewerId, otherOrganizationId, 'delivery-other-org', 'delivery-other-org@example.test', 'Other Org Viewer'],
    [orderContextViewerId, organizationId, 'delivery-order-context', 'delivery-order-context@example.test', 'Order Context Viewer'],
  ] as const;
  for (const [id, orgId, subject, username, label] of users) {
    await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$5)`, [id, orgId, subject, username, label]);
  }
  const readPermissionId = '00000000-0000-4000-8000-000000001899';
  await pool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.read','Read delivery details',true) ON CONFLICT (code) DO NOTHING`, [readPermissionId]);
  await pool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ('00000000-0000-4000-8000-00000000188A','delivery.update','Update delivery plan',true) ON CONFLICT (code) DO NOTHING`);
  const roleRead = '00000000-0000-4000-8000-000000001860';
  const roleNoRead = '00000000-0000-4000-8000-000000001861';
  const roleOtherOrg = '00000000-0000-4000-8000-000000001862';
  const roleOrderContext = '00000000-0000-4000-8000-000000001863';
  const roleUpdate = '00000000-0000-4000-8000-000000001864';
  await pool.query(`INSERT INTO iam.role (id,organization_id,code,name,is_system) VALUES ($1,$4,'DELIVERY_READ_TEST','Delivery read test',false),($2,$4,'DELIVERY_NO_READ_TEST','Delivery no-read test',false),($3,$5,'DELIVERY_READ_OTHER_TEST','Delivery read other test',false),($6,$4,'DELIVERY_ORDER_CONTEXT_TEST','Delivery order context test',false),($7,$4,'DELIVERY_UPDATE_TEST','Delivery update test',false)`, [roleRead, roleNoRead, roleOtherOrg, organizationId, otherOrganizationId, roleOrderContext, roleUpdate]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT r.id,p.id FROM iam.role r CROSS JOIN iam.permission p WHERE r.id=ANY($1::uuid[]) AND p.code='delivery.read' ON CONFLICT DO NOTHING`, [[roleRead, roleOtherOrg]]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code IN ('delivery.read','delivery.update') ON CONFLICT DO NOTHING`, [roleUpdate]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,p.id FROM iam.permission p WHERE p.code IN ('delivery.read','order.read','delivery.update') ON CONFLICT DO NOTHING`, [roleOrderContext]);
  const bindings = [
    ['00000000-0000-4000-8000-000000001870', organizationId, viewerId, roleRead],
    ['00000000-0000-4000-8000-000000001871', organizationId, noReadId, roleNoRead],
    ['00000000-0000-4000-8000-000000001872', organizationId, outOfScopeId, roleUpdate],
    ['00000000-0000-4000-8000-000000001873', otherOrganizationId, otherOrgViewerId, roleOtherOrg],
    ['00000000-0000-4000-8000-000000001874', organizationId, orderContextViewerId, roleOrderContext],
  ] as const;
  for (const [id, orgId, userId, roleId] of bindings) await pool.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4)`, [id, orgId, userId, roleId]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'DELIVERY','ALL_ORG'),($4,$2,$5,'DELIVERY','ALL_ORG'),($6,$2,$7,'DELIVERY','OWN'),($8,$9,$10,'DELIVERY','ALL_ORG')`, [
    '00000000-0000-4000-8000-000000001880', organizationId, viewerId,
    '00000000-0000-4000-8000-000000001881', noReadId,
    '00000000-0000-4000-8000-000000001882', outOfScopeId,
    '00000000-0000-4000-8000-000000001883', otherOrganizationId, otherOrgViewerId,
  ]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES
    ('00000000-0000-4000-8000-000000001884',$1,$2,'DELIVERY','ALL_ORG'),
    ('00000000-0000-4000-8000-000000001885',$1,$2,'ORDER','ALL_ORG')`, [organizationId, orderContextViewerId]);
  await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$3,'Delivery HTTP customer',$4,'APPROVED'),($2,$5,'Delivery HTTP other customer',$6,'APPROVED')`, [customerId, otherCustomerId, organizationId, ownerId, otherOrganizationId, otherOrgViewerId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$3,$4,'DELIVERY-HTTP-01',$5,$6,'USD','FULFILLED','CLOSED',0,1),($2,$7,$8,'DELIVERY-HTTP-02',$9,$10,'USD','FULFILLED','CLOSED',0,1)`, [orderId, otherOrderId, organizationId, customerId, ownerId, groupId, otherOrganizationId, otherCustomerId, otherOrgViewerId, otherGroupId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DELIVERY-HTTP-NO-DELIVERY',$4,$5,'USD','FULFILLED','CLOSED',0,1)`, [orderWithoutDeliveryId, organizationId, customerId, ownerId, groupId]);
  await seedDelivery(pool, organizationId, deliveryId, orderId, ownerId, groupId, 'delivery-http-fixture');
  await seedDelivery(pool, otherOrganizationId, foreignDeliveryId, otherOrderId, otherOrgViewerId, otherGroupId, 'delivery-http-other-fixture');
}

async function seedActivityDelivery(pool: pg.Pool): Promise<void> {
  await pool.query(
    `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
     VALUES ($1,$2,$3,'DELIVERY-ACTIVITY-01',$4,$5,'USD','FULFILLED','CLOSED',0,1)`,
    [activityOrderId, organizationId, customerId, ownerId, groupId],
  );
  await seedDelivery(pool, organizationId, activityDeliveryId, activityOrderId, ownerId, groupId, 'delivery-http-activity-fixture');
  await markDeliveryInProgress(pool, organizationId, activityDeliveryId, activityOrderId, ownerId, activityEventIds, activityRequestIds, activityUncorrelatedEventId, viewerId, ownerId);
}

async function seedInProgressDelivery(pool: pg.Pool, orgId: string, id: string, order: string, owner: string, group: string, profileSuffix: string): Promise<void> {
  await seedDelivery(pool, orgId, id, order, owner, group, profileSuffix);
  await markDeliveryInProgress(pool, orgId, id, order, owner, [randomUUID(), randomUUID()] as const, [randomUUID(), randomUUID()] as const, null, owner, owner);
}

async function markDeliveryInProgress(
  pool: pg.Pool,
  orgId: string,
  id: string,
  orderId: string,
  owner: string,
  eventIds: readonly [string, string],
  requestIds: readonly [string, string],
  uncorrelatedEventId: string | null,
  startActor: string,
  completionActor: string,
): Promise<void> {
  await pool.query(
    `UPDATE operations.delivery SET status='IN_PROGRESS',current_milestone='SHIPPED',version=3,updated_at='2026-12-04T00:06:00.000123Z'
      WHERE organization_id=$1::uuid AND id=$2::uuid`,
    [orgId, id],
  );
  await pool.query(
    `UPDATE operations.delivery_milestone SET status='COMPLETED',actual_at='2026-12-04T00:06:00.000123Z',completed_by=$3::uuid
      WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='SHIPPED'`,
    [orgId, id, owner],
  );
  const events: Array<{ id: string; type: string; status: string; milestone: string | null; version: number; actor: string; requestId: string | null }> = [
    { id: eventIds[0], type: 'DELIVERY_STARTED', status: 'IN_PROGRESS', milestone: null, version: 2, actor: startActor, requestId: requestIds[0] },
    { id: eventIds[1], type: 'DELIVERY_MILESTONE_COMPLETED', status: 'IN_PROGRESS', milestone: 'SHIPPED', version: 3, actor: completionActor, requestId: requestIds[1] },
  ];
  if (uncorrelatedEventId !== null) events.push({ id: uncorrelatedEventId, type: 'DELIVERY_STARTED', status: 'IN_PROGRESS', milestone: null, version: 2, actor: startActor, requestId: null });
  for (const event of events) {
    const payload = {
      profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'DOMAIN_EVENT', organizationId: orgId,
      deliveryId: id, orderId,
      event: { type: event.type, deliveryId: id, status: event.status, milestone: event.milestone, actualAt: '2026-12-04T00:06:00.000123Z', version: event.version },
    };
    await pool.query(
      `INSERT INTO operations.delivery_event (id,organization_id,delivery_id,event_type,payload,actor_user_id,request_id,created_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,'2026-12-04T00:06:00.000123Z')`,
      [event.id, orgId, id, event.type, JSON.stringify(payload), event.actor, event.requestId],
    );
  }
}

async function seedPaginationDeliveries(pool: pg.Pool): Promise<void> {
  const plannedAt = ['2026-12-04T00:00:00.000000Z', '2026-12-04T00:00:00.000001Z', null] as const;
  for (const [index, pageDeliveryId] of pageDeliveryIds.entries()) {
    const pageOrderId = `00000000-0000-4000-8000-00000000183${index + 2}`;
    await pool.query(
      `INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version)
       VALUES ($1,$2,$3,$4,$5,$6,'USD','FULFILLED','CLOSED',0,1)`,
      [pageOrderId, organizationId, customerId, `DELIVERY-HTTP-PAGE-${index + 1}`, viewerId, groupId],
    );
    await seedDelivery(pool, organizationId, pageDeliveryId, pageOrderId, viewerId, groupId, `delivery-http-page-${index + 1}`);
    if (plannedAt[index] !== null) {
      await pool.query(
        `UPDATE operations.delivery_milestone SET planned_at=$3::timestamptz
          WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND code='SHIPPED'`,
        [organizationId, pageDeliveryId, plannedAt[index]],
      );
    }
  }
}

async function seedDelivery(pool: pg.Pool, orgId: string, id: string, order: string, owner: string, group: string, profileSuffix: string): Promise<void> {
  await pool.query(`INSERT INTO operations.delivery (id,organization_id,order_id,owner_user_id,owner_group_id,status,current_milestone,version,created_by,updated_by,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'PLANNED','FOB_COMPLETED',1,$4,$4,'2026-12-04T00:00:00Z','2026-12-04T00:00:00Z')`, [id, orgId, order, owner, group]);
  const milestoneIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()] as const;
  await pool.query(`INSERT INTO operations.delivery_milestone (id,organization_id,delivery_id,code,sequence_no,status,planned_at,actual_at,location,note,completed_by) VALUES ($1,$5,$6,'FOB_COMPLETED',1,'COMPLETED',NULL,'2026-12-04T00:00:00.123456Z',NULL,NULL,$7),($2,$5,$6,'SHIPPED',2,'PENDING',NULL,NULL,NULL,NULL,NULL),($3,$5,$6,'ARRIVED_PORT',3,'PENDING',NULL,NULL,NULL,NULL,NULL),($4,$5,$6,'RECEIVED',4,'PENDING',NULL,NULL,NULL,NULL,NULL)`, [...milestoneIds, orgId, id, owner]);
  const capture = {
    profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'FOB_CAPTURE', organizationId: orgId, deliveryId: id, orderId: order,
    fob: { sourceId: `${profileSuffix}:proof`, completedAt: '2026-12-04T00:00:00.123456Z', status: 'COMPLETED' },
    source: { owner: 'Orders', sourceKind: 'FOB_COMPLETION', sourceId: `${profileSuffix}:proof`, sourceVersion: '1', sourceEventId: null },
  };
  await pool.query(`INSERT INTO operations.delivery_event (id,organization_id,delivery_id,event_type,source_event_id,created_at,payload) VALUES ($1,$2,$3,'DELIVERY_FOB_CAPTURED',NULL,'2026-12-04T00:05:00.000001Z',$4::jsonb)`, [randomUUID(), orgId, id, JSON.stringify(capture)]);
}

async function deliveryFacts(pool: pg.Pool, id: string): Promise<unknown> {
  const result = await pool.query(`SELECT jsonb_build_object(
      'delivery',to_jsonb(d),
      'milestones',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sequence_no,m.id) FROM operations.delivery_milestone m WHERE m.organization_id=d.organization_id AND m.delivery_id=d.id),'[]'::jsonb),
      'exceptions',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.reported_at,e.id) FROM operations.delivery_exception e WHERE e.organization_id=d.organization_id AND e.delivery_id=d.id),'[]'::jsonb),
      'events',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at,e.id) FROM operations.delivery_event e WHERE e.organization_id=d.organization_id AND e.delivery_id=d.id),'[]'::jsonb),
      'audit',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at,a.id) FROM audit.audit_event a WHERE a.organization_id=d.organization_id AND a.resource_type='DELIVERY' AND a.resource_id=d.id),'[]'::jsonb),
      'fileLinks',COALESCE((SELECT jsonb_agg(to_jsonb(f) ORDER BY f.linked_at,f.id) FROM files.file_link f WHERE f.organization_id=d.organization_id AND f.resource_type='DELIVERY' AND f.resource_id=d.id),'[]'::jsonb)
    ) AS facts
      FROM operations.delivery d WHERE d.id=$1`, [id]);
  return result.rows[0]?.facts;
}

async function planWriteCounts(pool: pg.Pool, id: string): Promise<{ audit_count: string; outbox_count: string }> {
  const result = await pool.query<{ audit_count: string; outbox_count: string }>(
    `SELECT
       (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid AND action='delivery.plan.updated') AS audit_count,
       (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated') AS outbox_count`,
    [organizationId, id],
  );
  const counts = result.rows[0];
  if (counts === undefined) throw new Error('Delivery write counts were not returned.');
  return counts;
}

async function exceptionCommandWriteCounts(pool: pg.Pool, id: string): Promise<{ exception_count: string; audit_count: string; outbox_count: string }> {
  const result = await pool.query<{ exception_count: string; audit_count: string; outbox_count: string }>(
    `SELECT
       (SELECT count(*)::text FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid) AS exception_count,
       (SELECT count(*)::text FROM audit.audit_event WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid AND action IN ('delivery.exception.reported','delivery.exception.resolved')) AS audit_count,
       (SELECT count(*)::text FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type IN ('delivery.exception.reported','delivery.exception.resolved')) AS outbox_count`,
    [organizationId, id],
  );
  const counts = result.rows[0];
  if (counts === undefined) throw new Error('Delivery exception write counts were not returned.');
  return counts;
}

async function grantDeliveryExceptionPermission(pool: pg.Pool, actorId: string): Promise<string> {
  const roles = await pool.query<{ role_id: string }>(
    'SELECT role_id::text AS role_id FROM iam.user_role_binding WHERE organization_id=$1::uuid AND user_id=$2::uuid ORDER BY role_id LIMIT 1',
    [organizationId, actorId],
  );
  const roleId = roles.rows[0]?.role_id;
  if (roleId === undefined) throw new Error('Delivery exception test actor has no role.');
  await pool.query(
    `INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'delivery.exception','Manage delivery exceptions',true)
     ON CONFLICT (code) DO NOTHING`,
    [randomUUID()],
  );
  await pool.query(
    `INSERT INTO iam.role_permission (role_id,permission_id)
     SELECT $1::uuid,id FROM iam.permission WHERE code='delivery.exception' ON CONFLICT DO NOTHING`,
    [roleId],
  );
  return roleId;
}

async function cleanupDeliveryExceptionFixture(pool: pg.Pool, orderIdValue: string, deliveryIdValue: string, actorId: string, roleId: string): Promise<void> {
  await pool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type IN ('delivery.exception.reported','delivery.exception.resolved')`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, actorId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, orderIdValue]);
  await pool.query(`DELETE FROM iam.role_permission rp USING iam.permission p WHERE rp.role_id=$1::uuid AND rp.permission_id=p.id AND p.code='delivery.exception'`, [roleId]);
}

async function waitForIdempotencyRecord(pool: pg.Pool, actorId: string, key: string): Promise<void> {
  const keyHash = createHash('sha256').update(key).digest();
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const result = await pool.query(
      `SELECT 1 FROM integration.idempotency_record
        WHERE organization_id=$1::uuid AND actor_user_id=$2::uuid AND operation_id='updateDeliveryV2' AND key_hash=$3`,
      [organizationId, actorId, keyHash],
    );
    if (result.rowCount === 1) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for the Delivery idempotency claim.');
}

async function waitForDeliveryLockWait(pool: pg.Pool, minimumWaiters = 1): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const result = await pool.query<{ waiting_count: string }>(
      `SELECT count(*)::text AS waiting_count FROM (
         SELECT 1 FROM pg_stat_activity
          WHERE pid <> pg_backend_pid() AND wait_event_type='Lock' AND query ILIKE '%operations.delivery%'
       ) AS waiting`,
    );
    if (Number(result.rows[0]?.waiting_count ?? 0) >= minimumWaiters) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for an HTTP request blocked on the Delivery row.');
}

async function login(baseUrl: string, username: string): Promise<Session> {
  const csrf = await request(baseUrl, 'GET', '/api/v1/auth/csrf');
  const bootstrapCookie = cookieFrom(csrf.headers);
  const response = await request(baseUrl, 'POST', '/api/v1/auth/sessions', undefined, {
    cookie: bootstrapCookie,
    'x-csrf-token': stringField(csrf.body, 'csrfToken'),
  }, { provider: 'LOCAL_PASSWORD', username, password: 'pw' });
  expect(response.statusCode).toBe(201);
  return { cookie: cookieFrom(response.headers), csrf: stringField(response.body, 'csrfToken') };
}

function expectInvalidCursorProblem(response: HttpResult, cursor: string): string {
  expect(response.statusCode).toBe(400);
  expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json(?:;|$)/);
  expect(response.body).toMatchObject({
    code: 'VALIDATION_FAILED', status: 400, retryable: false,
    meta: { kind: 'VALIDATION' },
  });
  expect(response.body).not.toHaveProperty('violations');
  const violations = (response.body.meta as JsonRecord).violations as JsonRecord[];
  expect(violations).toHaveLength(1);
  expect(violations[0]).toMatchObject({ field: 'page[after]', code: 'INVALID_CURSOR' });
  const message = violations[0]?.message;
  expect(typeof message).toBe('string');
  expect((message as string).trim().length).toBeGreaterThan(0);
  expect(message).not.toContain(cursor);
  expect(JSON.stringify(response.body)).not.toContain(cursor);
  return message as string;
}

function expectInvalidCursorFormatProblem(response: HttpResult): void {
  expect(response.statusCode).toBe(400);
  expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json(?:;|$)/);
  expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400, retryable: false, meta: { kind: 'VALIDATION' } });
  expect((response.body.meta as JsonRecord).violations).toEqual([
    expect.objectContaining({ field: 'page[after]', code: 'INVALID_PARAMETER', message: expect.any(String) }),
  ]);
}

async function request(
  baseUrl: string,
  method: string,
  path: string,
  session?: Session,
  extraHeaders: Record<string, string> = {},
  payload?: JsonRecord,
): Promise<HttpResult> {
  const isV2Get = method.toUpperCase() === 'GET' && path.startsWith('/api/v2/');
  const headers: Record<string, string> = isV2Get ? { ...extraHeaders } : { accept: 'application/json', origin: baseUrl, ...extraHeaders };
  if (session !== undefined) {
    headers.cookie = session.cookie;
    if (!isV2Get) headers['x-csrf-token'] = session.csrf;
  }
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(new URL(path, baseUrl), { method, headers, ...(body === undefined ? {} : { body }), redirect: 'manual' });
  const responseText = await response.text();
  const parsed: unknown = responseText.length === 0 ? {} : JSON.parse(responseText);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected a JSON object response.');
  return { statusCode: response.status, headers: response.headers, body: parsed as JsonRecord };
}

function requireSession(session: Session | undefined): Session { if (session === undefined) throw new Error('Integration session was not created.'); return session; }
function requirePool(pool: pg.Pool | undefined): pg.Pool { if (pool === undefined) throw new Error('Integration pool was not created.'); return pool; }
function requireHttp(baseUrl: string | undefined): string { if (baseUrl === undefined) throw new Error('Loopback API was not started.'); return baseUrl; }
function requireState(baseUrl: string | undefined, session: Session | undefined, pool: pg.Pool | undefined): string { if (session === undefined || pool === undefined) throw new Error('Integration state was not created.'); return requireHttp(baseUrl); }
function requireBarrier(barrier: RequestBarrierInterceptor | undefined): RequestBarrierInterceptor { if (barrier === undefined) throw new Error('Request barrier was not created.'); return barrier; }

class RequestBarrierInterceptor implements NestInterceptor {
  private readonly barriers = new Map<string, { reached: () => void; wait: Promise<void> }>();

  block(requestId: string): { reached: Promise<void>; release: () => void } {
    let signalReached!: () => void;
    const reached = new Promise<void>((resolve) => { signalReached = resolve; });
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    this.barriers.set(requestId, { reached: signalReached, wait });
    return { reached, release };
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const requestId = context.switchToHttp().getRequest<{ headers: Record<string, unknown> }>().headers['x-request-id'];
    if (typeof requestId === 'string') {
      const barrier = this.barriers.get(requestId);
      if (barrier !== undefined) {
        this.barriers.delete(requestId);
        barrier.reached();
        await barrier.wait;
      }
    }
    return next.handle();
  }
}

function sessionTokenHash(session: Session): Buffer {
  const token = sessionToken(session);
  return Buffer.from(hashToken(token), 'hex');
}

function sessionToken(session: Session): string {
  const cookie = session.cookie.split(';', 1)[0] ?? '';
  const separator = cookie.indexOf('=');
  if (cookie.slice(0, separator) !== 'session_id') throw new Error('Expected a session_id cookie.');
  return decodeURIComponent(cookie.slice(separator + 1));
}

async function waitForQueryLock(database: pg.Pool, queryFragment: string): Promise<void> {
  const deadline = Date.now() + 1_500;
  while (Date.now() < deadline) {
    const waiting = await database.query<{ query: string }>(
      `SELECT query FROM pg_stat_activity
        WHERE pid <> pg_backend_pid()
          AND datname = current_database()
          AND state = 'active'
          AND wait_event_type = 'Lock'
          AND query ILIKE $1
        LIMIT 1`,
      [`%${queryFragment}%`],
    );
    if (waiting.rows.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const activity = await database.query<{ pid: number; state: string; wait_event_type: string | null; wait_event: string | null; query: string }>(
    `SELECT pid,state,wait_event_type,wait_event,left(query,240) AS query
       FROM pg_stat_activity
      WHERE pid <> pg_backend_pid() AND datname = current_database() AND state <> 'idle'
      ORDER BY pid`,
  );
  throw new Error(`Timed out waiting for PostgreSQL lock wait containing ${queryFragment}: ${JSON.stringify(activity.rows)}`);
}

async function cleanupDeliveryPlanFixture(pool: pg.Pool, orderIdValue: string, deliveryIdValue: string, actorUserId: string): Promise<void> {
  await pool.query(`DELETE FROM integration.outbox_event WHERE organization_id=$1::uuid AND aggregate_id=$2::uuid AND event_type='delivery.plan.updated'`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM integration.idempotency_record WHERE organization_id=$1::uuid AND operation_id='updateDeliveryV2' AND actor_user_id=$2::uuid AND resource_type='DELIVERY' AND resource_id=$3::uuid`, [organizationId, actorUserId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_event WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_milestone WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, deliveryIdValue]);
  await pool.query(`DELETE FROM orders.order_header WHERE organization_id=$1::uuid AND id=$2::uuid`, [organizationId, orderIdValue]);
}

function recordRequestId(requestIdsByKey: Map<string, string[]>, key: string, requestId: string): string {
  const values = requestIdsByKey.get(key) ?? [];
  values.push(requestId);
  requestIdsByKey.set(key, values);
  return requestId;
}

function cookieFrom(headers: Headers): string {
  const multi = headers as Headers & { getSetCookie?: () => string[] };
  const raw = multi.getSetCookie?.()[0] ?? headers.get('set-cookie') ?? undefined;
  if (raw === undefined) throw new Error('Expected Set-Cookie.');
  return raw.split(';', 1)[0] as string;
}
function stringField(value: JsonRecord, key: string): string { const field = value[key]; if (typeof field !== 'string') throw new Error(`Expected ${key} string.`); return field; }
