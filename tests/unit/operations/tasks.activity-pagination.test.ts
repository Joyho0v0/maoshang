import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { types } from 'pg';

describe('Tasks activity pagination', () => {
  it('returns a cursor whenever the activity page has another row', async () => {
    const taskId = '2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const organizationId = '3f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const actorId = '4f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const activityRows = [
      { id: '5f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019', action: 'TASK_UPDATED', actor_user_id: actorId, actor_label: 'Actor', reason: null, note: null, occurred_at: new Date('2026-11-23T02:00:00.000Z'), request_id: actorId },
      { id: '6f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019', action: 'TASK_CREATED', actor_user_id: actorId, actor_label: 'Actor', reason: null, note: null, occurred_at: new Date('2026-11-23T01:00:00.000Z'), request_id: actorId },
    ];
    const executor = {
      query: async (sql: string) => sql.includes('FROM operations.task_activity') ? { rows: activityRows.map((row, index) => ({
        ...row,
        ...(sql.includes('AS cursor_occurred_at_utc') ? { cursor_occurred_at_utc: index === 0 ? '2026-11-23T02:00:00.000000Z' : '2026-11-23T01:00:00.000000Z' } : {}),
      })) } : { rows: [{ organization_id: organizationId, assignee_user_id: actorId, owner_group_id: '7f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019' }] },
    } as never;
    const principal: AuthorizationPrincipal = {
      userId: actorId,
      organizationId,
      status: 'ACTIVE',
      permissions: new Set(['task.read']),
      scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
      authzVersion: 1,
      sessionEpoch: 1,
    };

    const page = await new PostgresTasksStore({} as never).listActivity(executor, principal, taskId, { size: 1 });

    expect(page?.page.hasNext).toBe(true);
    expect(page?.page.nextCursor).toMatch(/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  for (const scenario of [
    { sort: 'occurredAt,id', descending: false },
    { sort: '-occurredAt,-id', descending: true },
  ]) {
    it(`R-C pg1184 occurredAt key retains six digits and passes them to the next page (${scenario.sort})`, async () => {
      const parseTimestamp = types.getTypeParser(1184, 'text');
      const parsedTimestamp = (value: string): Date => {
        const parsed = parseTimestamp(value);
        if (!(parsed instanceof Date)) throw new Error('The default pg 1184 parser must return a Date.');
        return parsed;
      };
      const payload = (cursor: string): { value: unknown; id: unknown } => {
        const encoded = cursor.split('.')[1];
        return JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8')) as { value: unknown; id: unknown };
      };
      const organizationId = '00000000-0000-4000-8000-000000000002';
      const actorId = '00000000-0000-4000-8000-000000000001';
      const taskId = '00000000-0000-4000-8000-000000000003';
      const ownerGroupId = '00000000-0000-4000-8000-000000000004';
      const firstId = '00000000-0000-4000-8000-000000000011';
      const lookaheadId = '00000000-0000-4000-8000-000000000012';
      const principal: AuthorizationPrincipal = {
        userId: actorId,
        organizationId,
        status: 'ACTIVE',
        permissions: new Set(['task.read']),
        scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
        authzVersion: 7,
        sessionEpoch: 3,
      };
      const parentTask = {
        id: taskId,
        organization_id: organizationId,
        origin: 'MANUAL',
        task_type: 'FOLLOW_UP',
        source_type: null,
        source_id: null,
        rule_key: null,
        occurrence_key: null,
        title: 'Precision fixture',
        description: null,
        status: 'TODO',
        priority: 'MEDIUM',
        progress: 0,
        completion_mode: 'MANUAL_ACTION',
        assignee_user_id: null,
        owner_group_id: ownerGroupId,
        due_at: null,
        time_zone: 'Asia/Shanghai',
        version: 1,
        created_by: actorId,
        updated_by: actorId,
        created_at: parsedTimestamp('2026-11-23 00:00:00.000000+00'),
        updated_at: parsedTimestamp('2026-11-23 00:00:00.000000+00'),
        owner_group_label: 'Operations',
        assignee_label: null,
        created_by_label: 'Actor',
        updated_by_label: 'Actor',
        comments_count: 0,
      };
      const millisecondFirst = scenario.descending ? '2026-11-23 00:00:00.100000+00' : '2026-11-23 00:00:00.000000+00';
      const millisecondLookahead = scenario.descending ? '2026-11-23 00:00:00.000000+00' : '2026-11-23 00:00:00.100000+00';
      const microsecondFirst = scenario.descending ? '2026-11-23 00:00:00.123999+00' : '2026-11-23 00:00:00.123456+00';
      const microsecondLookahead = scenario.descending ? '2026-11-23 00:00:00.123456+00' : '2026-11-23 00:00:00.123999+00';
      let firstTimestamp = millisecondFirst;
      let firstRawTimestamp = scenario.descending ? '2026-11-23T00:00:00.100000Z' : '2026-11-23T00:00:00.000000Z';
      let lookaheadTimestamp = millisecondLookahead;
      let lookaheadRawTimestamp = scenario.descending ? '2026-11-23T00:00:00.000000Z' : '2026-11-23T00:00:00.100000Z';
      let nextPageQuery: { sql: string; values: unknown[] } | undefined;
      const activityRow = (id: string, occurredAt: string): Record<string, unknown> => ({
        id,
        action: 'TASK_UPDATED',
        actor_user_id: null,
        actor_label: null,
        reason: null,
        note: null,
        occurred_at: parsedTimestamp(occurredAt),
        request_id: actorId,
      });
      const executor = {
        query: async (sql: string, values: unknown[] = []) => {
          if (sql.includes('FROM operations.task t')) return { rows: [parentTask] };
          if (sql.includes('FROM operations.task_activity a')) {
            if (/a\.occurred_at\s*[<>]/.test(sql)) {
              nextPageQuery = { sql, values };
              return { rows: [] };
            }
            return {
              rows: [activityRow(firstId, firstTimestamp), activityRow(lookaheadId, lookaheadTimestamp)].map((row, index) => ({
                ...row,
                ...(sql.includes('AS cursor_occurred_at_utc') ? { cursor_occurred_at_utc: index === 0 ? firstRawTimestamp : lookaheadRawTimestamp } : {}),
              })),
            };
          }
          throw new Error(`Unexpected SQL in activity precision fixture: ${sql}`);
        },
      };
      const store = new PostgresTasksStore({} as never);
      const getPage = (after?: string) => store.listActivity(executor as never, principal, taskId, { size: 1, sort: scenario.sort, ...(after === undefined ? {} : { after }) });

      const millisecondPage = await getPage();
      const millisecondCursor = millisecondPage?.page.nextCursor;
      expect(millisecondCursor).toEqual(expect.any(String));
      expect(payload(millisecondCursor as string).value).toMatch(scenario.descending
        ? /^2026-11-23T00:00:00\.100(?:000)?Z$/
        : /^2026-11-23T00:00:00\.000(?:000)?Z$/);

      firstTimestamp = microsecondFirst;
      firstRawTimestamp = scenario.descending ? '2026-11-23T00:00:00.123999Z' : '2026-11-23T00:00:00.123456Z';
      lookaheadTimestamp = microsecondLookahead;
      lookaheadRawTimestamp = scenario.descending ? '2026-11-23T00:00:00.123456Z' : '2026-11-23T00:00:00.123999Z';
      expect(parsedTimestamp(firstTimestamp).toISOString()).toMatch(/2026-11-23T00:00:00\.123Z$/);
      const microsecondPage = await getPage();
      const microsecondCursor = microsecondPage?.page.nextCursor;
      expect(microsecondCursor).toEqual(expect.any(String));
      const expectedTimestamp = scenario.descending ? '2026-11-23T00:00:00.123999Z' : '2026-11-23T00:00:00.123456Z';
      expect(payload(microsecondCursor as string).value).toBe(expectedTimestamp);
      expect(payload(microsecondCursor as string).id).toBe(firstId);

      await getPage(microsecondCursor as string);
      expect(nextPageQuery?.values).toContain(expectedTimestamp);
      expect(nextPageQuery?.values).toContain(firstId);
    });
  }

  it('uses the last returned activity id for equal timestamps and returns null after the final page', async () => {
    const organizationId = '00000000-0000-4000-8000-000000000002';
    const actorId = '00000000-0000-4000-8000-000000000001';
    const taskId = '00000000-0000-4000-8000-000000000003';
    const ownerGroupId = '00000000-0000-4000-8000-000000000004';
    const firstId = '00000000-0000-4000-8000-000000000011';
    const lookaheadId = '00000000-0000-4000-8000-000000000012';
    const parseTimestamp = types.getTypeParser(1184, 'text');
    const sameTimestamp = '2026-11-23 00:00:00.123456+00';
    const parentTask = { organization_id: organizationId, assignee_user_id: null, owner_group_id: ownerGroupId };
    let nextPageQuery: { sql: string; values: unknown[] } | undefined;
    let parentTaskSelectCount = 0;
    let activityListSelectCount = 0;
    const executor = {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql.includes('FROM operations.task t')) {
          parentTaskSelectCount += 1;
          return { rows: [{ ...parentTask, id: values[1] as string }] };
        }
        if (sql.includes('FROM operations.task_activity a')) {
          activityListSelectCount += 1;
          if (/a\.occurred_at\s*[<>]/.test(sql)) {
            nextPageQuery = { sql, values };
            return { rows: [] };
          }
          const date = parseTimestamp(sameTimestamp);
          if (!(date instanceof Date)) throw new Error('The default pg 1184 parser must return a Date.');
          return { rows: [firstId, lookaheadId].map((id) => ({
            id,
            action: 'TASK_UPDATED',
            actor_user_id: null,
            actor_label: null,
            reason: null,
            note: null,
            occurred_at: date,
            request_id: actorId,
            ...(sql.includes('AS cursor_occurred_at_utc') ? { cursor_occurred_at_utc: '2026-11-23T00:00:00.123456Z' } : {}),
          })) };
        }
        throw new Error(`Unexpected SQL in activity binding fixture: ${sql}`);
      },
    };
    const principal: AuthorizationPrincipal = {
      userId: actorId,
      organizationId,
      status: 'ACTIVE',
      permissions: new Set(['task.read']),
      scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
      authzVersion: 7,
      sessionEpoch: 3,
    };
    const store = new PostgresTasksStore({} as never);
    const firstPage = await store.listActivity(executor as never, principal, taskId, { size: 1, sort: 'occurredAt,id' });
    const cursor = firstPage?.page.nextCursor;
    expect(firstPage?.page.hasNext).toBe(true);
    expect(cursor).toEqual(expect.any(String));
    const encoded = cursor?.split('.')[1];
    const payload = JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8')) as { value: unknown; id: unknown };
    expect(payload.value).toBe('2026-11-23T00:00:00.123456Z');
    expect(payload.id).toBe(firstId);

    const finalPage = await store.listActivity(executor as never, principal, taskId, { size: 1, sort: 'occurredAt,id', after: cursor as string });
    expect(nextPageQuery?.sql).toMatch(/a\.occurred_at = \$\d+::timestamptz AND a\.id > \$\d+::uuid/);
    expect(nextPageQuery?.values).toContain('2026-11-23T00:00:00.123456Z');
    expect(nextPageQuery?.values).toContain(firstId);
    expect(finalPage?.page.hasNext).toBe(false);
    expect(finalPage?.page.nextCursor).toBeNull();

    const activitySelectsBeforeOtherTask = activityListSelectCount;
    const parentSelectsBeforeOtherTask = parentTaskSelectCount;
    await expect(store.listActivity(executor as never, principal, '00000000-0000-4000-8000-000000000099', { size: 1, sort: 'occurredAt,id', after: cursor as string }))
      .rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(parentTaskSelectCount).toBe(parentSelectsBeforeOtherTask + 1);
    expect(activityListSelectCount).toBe(activitySelectsBeforeOtherTask);
  });
});
