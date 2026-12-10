import { createHash, createHmac } from 'node:crypto';
import { types } from 'pg';
import { PostgresTasksStore, decodeTaskCursor, encodeTaskCursor } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const organizationId = '00000000-0000-4000-8000-000000000002';
const actorId = '00000000-0000-4000-8000-000000000001';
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
const timePolicy = {
  timeZoneForOrganization: async () => 'Asia/Shanghai',
  nowForOrganization: async () => '2026-11-23T12:00:00.000Z',
};

function parsedTimestamp(value: string): Date {
  const parsed = types.getTypeParser(1184, 'text')(value);
  if (!(parsed instanceof Date)) throw new Error('The default pg 1184 parser must return a Date.');
  return parsed;
}

function cursorPayload(cursor: string): { value: unknown; id: unknown } {
  const encoded = cursor.split('.')[1];
  return JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8')) as { value: unknown; id: unknown };
}

function taskRow(id: string, updatedAt: Date, dueAt: Date | null, priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' = 'MEDIUM'): Record<string, unknown> {
  return {
    id,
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
    priority,
    progress: 0,
    completion_mode: 'MANUAL_ACTION',
    assignee_user_id: null,
    owner_group_id: ownerGroupId,
    due_at: dueAt,
    time_zone: 'Asia/Shanghai',
    version: 1,
    created_by: actorId,
    updated_by: actorId,
    created_at: parsedTimestamp('2026-11-23 00:00:00.000000+00'),
    updated_at: updatedAt,
    owner_group_label: 'Operations',
    assignee_label: null,
    created_by_label: 'Actor',
    updated_by_label: 'Actor',
    comments_count: 0,
  };
}

const precisionScenarios = [
  {
    sort: 'updatedAt,id',
    column: 'updated_at',
    firstMillisecond: '2026-11-23 00:00:00.000000+00',
    nextMillisecond: '2026-11-23 00:00:00.100000+00',
    firstMicrosecond: '2026-11-23 00:00:00.123456+00',
    nextMicrosecond: '2026-11-23 00:00:00.223456+00',
    expectedParserDate: '2026-11-23T00:00:00.123Z',
    expectedCursor: '2026-11-23T00:00:00.123456Z',
    operator: '>',
  },
  {
    sort: '-updatedAt,-id',
    column: 'updated_at',
    firstMillisecond: '2026-11-23 00:00:00.100000+00',
    nextMillisecond: '2026-11-23 00:00:00.000000+00',
    firstMicrosecond: '2026-11-23 00:00:00.223456+00',
    nextMicrosecond: '2026-11-23 00:00:00.123456+00',
    expectedParserDate: '2026-11-23T00:00:00.223Z',
    expectedCursor: '2026-11-23T00:00:00.223456Z',
    operator: '<',
  },
  {
    sort: 'dueAt,id',
    column: 'due_at',
    firstMillisecond: '2026-11-23 00:00:00.000000+00',
    nextMillisecond: '2026-11-23 00:00:00.100000+00',
    firstMicrosecond: '2026-11-23 00:00:00.123456+00',
    nextMicrosecond: '2026-11-23 00:00:00.223456+00',
    expectedParserDate: '2026-11-23T00:00:00.123Z',
    expectedCursor: '2026-11-23T00:00:00.123456Z',
    operator: '>',
  },
  {
    sort: '-dueAt,-id',
    column: 'due_at',
    firstMillisecond: '2026-11-23 00:00:00.100000+00',
    nextMillisecond: '2026-11-23 00:00:00.000000+00',
    firstMicrosecond: '2026-11-23 00:00:00.223456+00',
    nextMicrosecond: '2026-11-23 00:00:00.123456+00',
    expectedParserDate: '2026-11-23T00:00:00.223Z',
    expectedCursor: '2026-11-23T00:00:00.223456Z',
    operator: '<',
  },
] as const;

describe('Tasks v2 cursors', () => {
  it('uses the v2 cursor secret to sign the opaque payload', () => {
    const binding = { operation: 'listTasksV2', resource: 'TASKS', pageSize: 20 };
    const id = '2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const cursor = encodeTaskCursor('dueAt,id', binding, '2026-11-23T00:00:00.000Z', id);
    const [, payload, signature] = cursor.split('.');

    expect(signature).toBe(createHmac('sha256', process.env.V2_CURSOR_SECRET ?? 'local-v2-cursor-secret').update(payload ?? '').digest('base64url'));
    expect(decodeTaskCursor(cursor, 'dueAt,id', binding)).toEqual({ value: '2026-11-23T00:00:00.000Z', id });
  });

  for (const scenario of precisionScenarios) {
    it(scenario.sort === 'updatedAt,id' ? 'R-C pg1184 updatedAt key retains six digits' : `R-C pg1184 ${scenario.sort} key retains six digits`, async () => {
      let firstTimestamp: string = scenario.firstMillisecond;
      let lookaheadTimestamp: string = scenario.nextMillisecond;
      let firstRawTimestamp = '2026-11-23T00:00:00.000000Z';
      let lookaheadRawTimestamp = '2026-11-23T00:00:00.100000Z';
      if (scenario.operator === '<') {
        firstRawTimestamp = '2026-11-23T00:00:00.100000Z';
        lookaheadRawTimestamp = '2026-11-23T00:00:00.000000Z';
      }
      let nextPageQuery: { sql: string; values: unknown[] } | undefined;
      const pool = {
        query: async (sql: string, values: unknown[] = []) => {
          if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
          if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
            if (/(t\.updated_at|t\.due_at)\s*[<>]/.test(sql)) {
              nextPageQuery = { sql, values };
              return { rows: [] };
            }
            return {
              rows: [firstId, lookaheadId].map((id, index) => {
                const text = index === 0 ? firstTimestamp : lookaheadTimestamp;
                const raw = index === 0 ? firstRawTimestamp : lookaheadRawTimestamp;
                const timestamp = parsedTimestamp(text);
                const row = taskRow(id, scenario.column === 'updated_at' ? timestamp : parsedTimestamp('2026-11-23 00:00:00.000000+00'), scenario.column === 'due_at' ? timestamp : null);
                return {
                  ...row,
                  ...(sql.includes('AS cursor_updated_at_utc') ? { cursor_updated_at_utc: scenario.column === 'updated_at' ? raw : '2026-11-23T00:00:00.000000Z' } : {}),
                  ...(sql.includes('AS cursor_due_at_utc') ? { cursor_due_at_utc: scenario.column === 'due_at' ? raw : null } : {}),
                };
              }),
            };
          }
          throw new Error(`Unexpected SQL in cursor precision fixture: ${sql}`);
        },
      };
      const store = new PostgresTasksStore(pool as never, timePolicy);
      const query = { size: 1, sort: scenario.sort };

      const millisecondPage = await store.listTasks(principal, query);
      expect(millisecondPage.page.hasNext).toBe(true);
      expect(cursorPayload(millisecondPage.page.nextCursor as string).value).toMatch(/^2026-11-23T00:00:00\.(?:000|100)(?:000)?Z$/);

      firstTimestamp = scenario.firstMicrosecond;
      lookaheadTimestamp = scenario.nextMicrosecond;
      firstRawTimestamp = scenario.expectedCursor;
      lookaheadRawTimestamp = scenario.operator === '>' ? '2026-11-23T00:00:00.223456Z' : '2026-11-23T00:00:00.123456Z';
      expect(parsedTimestamp(firstTimestamp).toISOString()).toBe(scenario.expectedParserDate);
      const microsecondPage = await store.listTasks(principal, query);
      expect(microsecondPage.page.hasNext).toBe(true);
      const microsecondCursor = microsecondPage.page.nextCursor;
      expect(microsecondCursor).toEqual(expect.any(String));
      expect(cursorPayload(microsecondCursor as string).value).toBe(scenario.expectedCursor);
      expect(cursorPayload(microsecondCursor as string).id).toBe(firstId);

      await store.listTasks(principal, { ...query, after: microsecondCursor as string });
      expect(nextPageQuery?.sql).toContain(`${scenario.column} ${scenario.operator}`);
      expect(nextPageQuery?.values).toContain(scenario.expectedCursor);
      expect(nextPageQuery?.values).toContain(firstId);
    });
  }

  it.each([
    { sort: 'dueAt,id', operator: '>' },
    { sort: '-dueAt,-id', operator: '<' },
  ])('keeps the null dueAt tail ordered by id and returns no cursor at the end ($sort)', async ({ sort, operator }) => {
    const firstPageId = operator === '>' ? firstId : lookaheadId;
    const lookaheadPageId = operator === '>' ? lookaheadId : firstId;
    let nextPageQuery: { sql: string; values: unknown[] } | undefined;
    const pool = {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
        if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
          if (sql.includes('t.due_at IS NULL AND t.id')) {
            nextPageQuery = { sql, values };
            return { rows: [] };
          }
          return {
            rows: [firstPageId, lookaheadPageId].map((id) => ({
              ...taskRow(id, parsedTimestamp('2026-11-23 00:00:00.000000+00'), null),
              ...(sql.includes('AS cursor_updated_at_utc') ? { cursor_updated_at_utc: '2026-11-23T00:00:00.000000Z' } : {}),
              ...(sql.includes('AS cursor_due_at_utc') ? { cursor_due_at_utc: null } : {}),
            })),
          };
        }
        return { rows: [] };
      },
    };
    const store = new PostgresTasksStore(pool as never, timePolicy);

    const firstPage = await store.listTasks(principal, { size: 1, sort });
    expect(firstPage.page.hasNext).toBe(true);
    expect(cursorPayload(firstPage.page.nextCursor as string).value).toBeNull();
    expect(cursorPayload(firstPage.page.nextCursor as string).id).toBe(firstPageId);
    const finalPage = await store.listTasks(principal, { size: 1, sort, after: firstPage.page.nextCursor as string });
    expect(finalPage.page.hasNext).toBe(false);
    expect(finalPage.page.nextCursor).toBeNull();
    expect(nextPageQuery?.sql).toContain(`t.due_at IS NULL AND t.id ${operator}`);
    expect(nextPageQuery?.values).toContain(firstPageId);
    expect(nextPageQuery?.values.some((value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value))).toBe(false);
  });

  it('uses the last returned id when updatedAt timestamps are equal', async () => {
    const sameTimestamp = '2026-11-23 00:00:00.123456+00';
    let nextPageQuery: { sql: string; values: unknown[] } | undefined;
    const pool = {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
        if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
          if (/t\.updated_at\s*[<>]/.test(sql)) {
            nextPageQuery = { sql, values };
            return { rows: [] };
          }
          return {
            rows: [firstId, lookaheadId].map((id) => ({
              ...taskRow(id, parsedTimestamp(sameTimestamp), null),
              ...(sql.includes('AS cursor_updated_at_utc') ? { cursor_updated_at_utc: '2026-11-23T00:00:00.123456Z' } : {}),
              ...(sql.includes('AS cursor_due_at_utc') ? { cursor_due_at_utc: null } : {}),
            })),
          };
        }
        return { rows: [] };
      },
    };
    const store = new PostgresTasksStore(pool as never, timePolicy);
    const firstPage = await store.listTasks(principal, { size: 1, sort: 'updatedAt,id' });
    expect(cursorPayload(firstPage.page.nextCursor as string).value).toBe('2026-11-23T00:00:00.123456Z');
    expect(cursorPayload(firstPage.page.nextCursor as string).id).toBe(firstId);
    await store.listTasks(principal, { size: 1, sort: 'updatedAt,id', after: firstPage.page.nextCursor as string });
    expect(nextPageQuery?.sql).toMatch(/t\.updated_at = \$\d+::timestamptz AND t\.id > \$\d+::uuid/);
    expect(nextPageQuery?.values).toContain('2026-11-23T00:00:00.123456Z');
    expect(nextPageQuery?.values).toContain(firstId);
  });

  it.each([
    { name: 'missing', includeKey: false, rawValue: undefined },
    { name: 'malformed', includeKey: true, rawValue: '2026-11-23T00:00:00.123Z' },
    { name: 'non-string', includeKey: true, rawValue: 123 },
  ])('fails internally for a $name updatedAt key instead of falling back to Date', async ({ includeKey, rawValue }) => {
    const pool = {
      query: async (sql: string) => {
        if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
        if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
          const rows = [firstId, lookaheadId].map((id) => ({ ...taskRow(id, parsedTimestamp('2026-11-23 00:00:00.123456+00'), null) }));
          return { rows: rows.map((row) => ({
            ...row,
            ...(includeKey && sql.includes('AS cursor_updated_at_utc') ? { cursor_updated_at_utc: rawValue } : {}),
            ...(sql.includes('AS cursor_due_at_utc') ? { cursor_due_at_utc: null } : {}),
          })) };
        }
        return { rows: [] };
      },
    };
    const store = new PostgresTasksStore(pool as never, timePolicy);
    await expect(store.listTasks(principal, { size: 1, sort: 'updatedAt,id' })).rejects.toThrow('Invalid cursor_updated_at_utc returned for a keyset cursor.');
  });

  it('passes a valid legacy millisecond timestamp token to the next-page SQL unchanged', async () => {
    const binding = {
      operation: 'listTasksV2',
      resource: 'TASKS',
      organization: principal.organizationId,
      actor: principal.userId,
      authzVersion: principal.authzVersion,
      scope: [['TASK', 'TASK', 'ALL_ORG', []]],
      timeZone: 'Asia/Shanghai',
      asOf: '2026-11-23T12:00:00.000Z',
      query: { size: 1, sort: 'updatedAt,id' },
    };
    const legacyValue = '2026-11-23T00:00:00.123Z';
    const legacyCursor = encodeTaskCursor('updatedAt,id', binding, legacyValue, firstId);
    let nextPageQuery: { sql: string; values: unknown[] } | undefined;
    const pool = { query: async (sql: string, values: unknown[] = []) => { nextPageQuery = { sql, values }; return { rows: [] }; } };
    await new PostgresTasksStore(pool as never, timePolicy).listTasks(principal, { size: 1, sort: 'updatedAt,id', after: legacyCursor });
    expect(nextPageQuery?.values).toContain(legacyValue);
    expect(nextPageQuery?.values).toContain(firstId);
  });

  it.each([
    { sort: 'priority,id', firstPriority: 'LOW', lookaheadPriority: 'MEDIUM', rank: 1 },
    { sort: '-priority,-id', firstPriority: 'URGENT', lookaheadPriority: 'HIGH', rank: 4 },
  ] as const)('continues a $sort cursor with the integer priority rank and id', async ({ sort, firstPriority, lookaheadPriority, rank }) => {
    let nextPageQuery: { sql: string; values: unknown[] } | undefined;
    const pool = {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
        if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
          if (sql.includes('::integer OR')) {
            nextPageQuery = { sql, values };
            return { rows: [] };
          }
          return {
            rows: [
              taskRow(firstId, parsedTimestamp('2026-11-23 00:00:00.123456+00'), null, firstPriority),
              taskRow(lookaheadId, parsedTimestamp('2026-11-23 00:00:00.223456+00'), null, lookaheadPriority),
            ],
          };
        }
        throw new Error(`Unexpected SQL in priority cursor fixture: ${sql}`);
      },
    };
    const store = new PostgresTasksStore(pool as never, timePolicy);
    const query = { size: 1, sort };

    const firstPage = await store.listTasks(principal, query);
    const cursor = firstPage.page.nextCursor;
    expect(firstPage.page.hasNext).toBe(true);
    expect(cursor).toEqual(expect.any(String));
    expect(cursorPayload(cursor as string).value).toBe(rank);
    expect(cursorPayload(cursor as string).id).toBe(firstId);

    const nextPage = await store.listTasks(principal, { ...query, after: cursor as string });
    expect(nextPage.page.hasNext).toBe(false);
    expect(nextPageQuery?.sql).toContain('::integer');
    expect(nextPageQuery?.values.slice(-3)).toEqual([rank, firstId, 2]);
  });

  it('rejects modified signatures and every public cursor binding before the next-page SELECT', async () => {
    const query = { size: 1, sort: 'updatedAt,id', statuses: ['TODO'] as const };
    let listSelectCount = 0;
    const pool = {
      query: async (sql: string) => {
        if (sql.includes('FROM operations.task_dependency')) return { rows: [] };
        if (sql.includes('FROM operations.task t') && sql.includes('ORDER BY')) {
          listSelectCount += 1;
          if (sql.includes('t.updated_at >')) return { rows: [] };
          return { rows: [firstId, lookaheadId].map((id) => ({
            ...taskRow(id, parsedTimestamp('2026-11-23 00:00:00.123456+00'), null),
            ...(sql.includes('AS cursor_updated_at_utc') ? { cursor_updated_at_utc: '2026-11-23T00:00:00.123456Z' } : {}),
            ...(sql.includes('AS cursor_due_at_utc') ? { cursor_due_at_utc: null } : {}),
          })) };
        }
        throw new Error(`Unexpected SQL in binding fixture: ${sql}`);
      },
    };
    const store = new PostgresTasksStore(pool as never, timePolicy);
    const firstPage = await store.listTasks(principal, query);
    const cursor = firstPage.page.nextCursor as string;
    const [, encoded] = cursor.split('.');
    const tokenPayload = JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8')) as { bindingHash: string };
    const fullBinding = {
      operation: 'listTasksV2',
      resource: 'TASKS',
      organization: principal.organizationId,
      actor: principal.userId,
      authzVersion: principal.authzVersion,
      scope: [['TASK', 'TASK', 'ALL_ORG', []]],
      timeZone: 'Asia/Shanghai',
      asOf: '2026-11-23T12:00:00.000Z',
      query: { size: 1, sort: 'updatedAt,id', statuses: ['TODO'] },
    };
    expect(tokenPayload.bindingHash).toBe(createHash('sha256').update(JSON.stringify(fullBinding)).digest('hex'));

    const [, payloadSegment, signature] = cursor.split('.');
    const replacement = signature?.endsWith('A') ? 'B' : 'A';
    const changedSignature = `v2.${payloadSegment}.${signature?.slice(0, -1)}${replacement}`;
    const rejectedRequests: Array<() => Promise<unknown>> = [
      () => store.listTasks(principal, { ...query, after: changedSignature }),
      () => store.listTasks({ ...principal, organizationId: '00000000-0000-4000-8000-000000000099' }, { ...query, after: cursor }),
      () => store.listTasks({ ...principal, userId: '00000000-0000-4000-8000-000000000099' }, { ...query, after: cursor }),
      () => store.listTasks({ ...principal, authzVersion: principal.authzVersion + 1 }, { ...query, after: cursor }),
      () => {
        const scopes = new Map(principal.scopes);
        scopes.set('TASK', { resourceType: 'TASK', scopeType: 'OWN', groupIds: [] });
        return store.listTasks({ ...principal, scopes }, { ...query, after: cursor });
      },
      () => store.listTasks(principal, { ...query, statuses: ['COMPLETED'] as const, after: cursor }),
      () => store.listTasks(principal, { ...query, size: 2, after: cursor }),
      () => store.listTasks(principal, { ...query, sort: '-updatedAt,-id', after: cursor }),
      () => new PostgresTasksStore(pool as never, { ...timePolicy, timeZoneForOrganization: async () => 'America/New_York' })
        .listTasks(principal, { ...query, after: cursor }),
    ];

    const firstPageSelectCount = listSelectCount;
    for (const rejectedRequest of rejectedRequests) {
      await expect(rejectedRequest()).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
      expect(listSelectCount).toBe(firstPageSelectCount);
    }

    const equivalentQuery = await store.listTasks(principal, { ...query, statuses: ['TODO', 'TODO'] as const, after: cursor });
    expect(equivalentQuery.page.hasNext).toBe(false);
    expect(listSelectCount).toBe(firstPageSelectCount + 1);
  });
});
