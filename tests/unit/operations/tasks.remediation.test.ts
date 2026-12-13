import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { validateV2Request, v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.3-review/runtime-validator.js';
import { PostgresTasksStore, decodeTaskCursor, encodeTaskCursor } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { ProblemError } from '../../../apps/api/src/common/http/problem.js';
import { ProblemExceptionFilter } from '../../../apps/api/src/common/http/problem.filter.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../../apps/api/src/modules/identity/domain/authz.js';
import type { FastifyRequest } from 'fastify';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TasksV2Controller } from '../../../apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.js';

const organizationId = '00000000-0000-4000-8000-000000000002';
const actorId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000003';
const groupId = '00000000-0000-4000-8000-000000000004';

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 7,
  sessionEpoch: 3,
};

const timePolicy = {
  timeZoneForOrganization: async () => 'Asia/Shanghai',
  nowForOrganization: async () => '2026-11-23T00:00:00.000Z',
};

function taskRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = new Date('2026-11-23T00:00:00.000Z');
  return {
    id: taskId,
    organization_id: organizationId,
    origin: 'MANUAL',
    task_type: 'MANUAL_ACTION',
    source_type: null,
    source_id: null,
    rule_key: null,
    occurrence_key: null,
    title: 'Task',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    progress: 0,
    completion_mode: 'MANUAL_ACTION',
    assignee_user_id: actorId,
    owner_group_id: groupId,
    due_at: null,
    time_zone: 'Asia/Shanghai',
    version: 1,
    created_by: actorId,
    updated_by: actorId,
    created_at: now,
    updated_at: now,
    owner_group_label: 'Group',
    assignee_label: 'Actor',
    created_by_label: 'Actor',
    updated_by_label: 'Actor',
    comments_count: 0,
    ...overrides,
  };
}

describe('LB-01 first-round remediation regressions', () => {
  it('normalizes one query value for an array parameter with the candidate validator while preserving duplicate scalar rejection', async () => {
    const operation = v2OperationForRequest({ method: 'GET', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, query: {}, headers: {} } as never, 'JOYHO40_LOCAL');
    expect(operation).toBeDefined();
    const document = JSON.parse(await readFile(new URL('../../../packages/contracts/openapi/v2/review/2.2.3-review/document.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const validator = createV2RuntimeValidator(document);
    const request = { method: 'GET', url: '/api/v2/tasks?filter%5Bstatus%5D=TODO', routeOptions: { url: '/api/v2/tasks' }, params: {}, query: { 'filter[status]': 'TODO' }, headers: {} };
    expect(() => validateV2Request(request as unknown as FastifyRequest, operation!, validator)).not.toThrow();
    const duplicate = { ...request, query: { 'filter[status]': ['TODO', 'COMPLETED'] } };
    expect(() => validateV2Request(duplicate as unknown as FastifyRequest, operation!, validator)).not.toThrow();
    const invalid = { ...request, query: { 'filter[status]': ['TODO', 'NOT_A_STATUS'] } };
    expect(() => validateV2Request(invalid as unknown as FastifyRequest, operation!, validator)).toThrow();
  });

  it('keeps the DESC dueAt seek predicate connected to the NULLS LAST tail', async () => {
    let sql = '';
    const pool = { query: async (statement: string) => { sql = statement; return { rows: [] }; } } as never;
    const binding = { operation: 'listTasksV2', resource: 'TASKS', organization: principal.organizationId, actor: principal.userId, authzVersion: principal.authzVersion, scope: [['TASK', 'TASK', 'ALL_ORG', []]], timeZone: 'Asia/Shanghai', asOf: '2026-11-23T00:00:00.000Z', query: { size: 20, sort: '-dueAt,-id' } };
    const cursor = encodeTaskCursor('-dueAt,-id', binding, '2026-11-23T01:00:00.000Z', taskId);
    await new PostgresTasksStore(pool, timePolicy).listTasks(principal, { size: 20, sort: '-dueAt,-id', after: cursor });
    expect(sql).toMatch(/OR t\.due_at IS NULL/);
  });

  it('binds calendar parameters only when a selected due bucket uses them', async () => {
    let captured: { statement: string; values: readonly unknown[] } | undefined;
    const pool = { query: async (statement: string, values: readonly unknown[]) => {
      captured = { statement, values };
      return { rows: [] };
    } } as never;

    await new PostgresTasksStore(pool, timePolicy).listTasks(principal, { dueBuckets: ['NO_DUE'] });

    expect(captured).toBeDefined();
    const { statement, values } = captured!;
    const placeholders = new Set([...statement.matchAll(/\$(\d+)/g)].map((match) => Number(match[1])));
    expect(Array.from({ length: values.length }, (_, index) => placeholders.has(index + 1))).toEqual(Array(values.length).fill(true));
    expect(values).not.toContain('Asia/Shanghai');
    expect(values).not.toContain('2026-11-23T00:00:00.000Z');
  });

  it('ORs NO_DUE with calendar buckets and binds the calendar inputs for that combination', async () => {
    let captured: { statement: string; values: readonly unknown[] } | undefined;
    const pool = { query: async (statement: string, values: readonly unknown[]) => {
      captured = { statement, values };
      return { rows: [] };
    } } as never;

    await new PostgresTasksStore(pool, timePolicy).listTasks(principal, { dueBuckets: ['NO_DUE', 'TODAY'] });

    expect(captured).toBeDefined();
    expect(captured!.statement).toContain('t.due_at IS NULL OR');
    expect(captured!.values).toContain('Asia/Shanghai');
    expect(captured!.values).toContain('2026-11-23T00:00:00.000Z');
    const placeholders = new Set([...captured!.statement.matchAll(/\$(\d+)/g)].map((match) => Number(match[1])));
    expect(Array.from({ length: captured!.values.length }, (_, index) => placeholders.has(index + 1))).toEqual(Array(captured!.values.length).fill(true));
  });

  it('reuses the first-page as-of when the clock advances before the next page', async () => {
    let now = '2026-11-22T23:59:59.000Z';
    let calls = 0;
    const pool = { query: async (statement: string) => {
      calls += 1;
      if (!statement.startsWith('SELECT t.*')) return { rows: [] };
      return { rows: calls === 1 ? [taskRow({ due_at: new Date('2026-11-23T00:10:00.000Z'), cursor_due_at_utc: '2026-11-23T00:10:00.000000Z', cursor_updated_at_utc: '2026-11-23T00:00:00.000000Z' }), taskRow({ id: '00000000-0000-4000-8000-000000000005', due_at: new Date('2026-11-23T00:20:00.000Z'), cursor_due_at_utc: '2026-11-23T00:20:00.000000Z', cursor_updated_at_utc: '2026-11-23T00:00:00.000000Z' })] : [] };
    } } as never;
    const store = new PostgresTasksStore(pool, { timeZoneForOrganization: async () => 'Asia/Shanghai', nowForOrganization: async () => now });
    const first = await store.listTasks(principal, { size: 1, sort: 'dueAt,id' });
    expect(first.page.nextCursor).toEqual(expect.any(String));
    now = '2026-11-23T00:00:01.000Z';
    await expect(store.listTasks(principal, { size: 1, sort: 'dueAt,id', after: first.page.nextCursor as string })).resolves.toBeDefined();
  });

  it('rejects a task cursor under a different organization or actor', async () => {
    const pool = { query: async () => ({ rows: [] }) } as never;
    const binding = { operation: 'listTasksV2', resource: 'TASKS', organization: principal.organizationId, actor: principal.userId, authzVersion: principal.authzVersion, scope: [['TASK', 'TASK', 'ALL_ORG', []]], timeZone: 'Asia/Shanghai', asOf: '2026-11-23T00:00:00.000Z', query: { size: 20, sort: 'dueAt,id' } };
    const cursor = encodeTaskCursor('dueAt,id', binding, '2026-11-23T01:00:00.000Z', taskId);
    await expect(new PostgresTasksStore(pool, timePolicy).listTasks({ ...principal, userId: '00000000-0000-4000-8000-000000000099' }, { size: 20, sort: 'dueAt,id', after: cursor })).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
  });

  it('binds task cursors to normalized filters and defaults, not only actor identity', () => {
    const binding = { operation: 'listTasksV2', resource: 'TASKS', organization: principal.organizationId, actor: principal.userId, authzVersion: principal.authzVersion, scope: [['TASK', 'TASK', 'ALL_ORG', []]], timeZone: 'Asia/Shanghai', asOf: '2026-11-23T00:00:00.000Z', query: { size: 20, sort: 'dueAt,id', statuses: ['TODO'] } };
    const cursor = encodeTaskCursor('dueAt,id', binding, null, taskId);
    expect(() => decodeTaskCursor(cursor, 'dueAt,id', binding)).not.toThrow();
    expect(() => decodeTaskCursor(cursor, 'dueAt,id', { ...binding, query: { ...binding.query, statuses: ['COMPLETED'] } })).toThrow();
    expect(() => decodeTaskCursor(cursor, 'dueAt,id', { ...binding, timeZone: 'America/New_York' })).toThrow();
  });

  it('keeps all six task sort orders explicit and keyset-compatible', async () => {
    let sql = '';
    const pool = { query: async (statement: string) => { sql = statement; return { rows: [] }; } } as never;
    for (const sort of ['dueAt,id', '-dueAt,-id', 'updatedAt,id', '-updatedAt,-id', 'priority,id', '-priority,-id']) {
      await new PostgresTasksStore(pool, timePolicy).listTasks(principal, { size: 20, sort });
      expect(sql).toContain('ORDER BY');
      expect(sql).toContain(sort.startsWith('-') ? 'DESC' : 'ASC');
      expect(sql).toMatch(/, t\.id (?:ASC|DESC) LIMIT/);
    }
  });

  it('fails closed for an unknown organization time zone and does not use a database session clock', async () => {
    let sql = '';
    const pool = { query: async (statement: string) => { sql = statement; return { rows: [] }; } } as never;
    const badPolicy = { timeZoneForOrganization: async () => 'Mars/Phobos', nowForOrganization: async () => '2026-11-23T00:00:00.000Z' };
    await expect(new PostgresTasksStore(pool, badPolicy).listTasks(principal, { dueBuckets: ['TODAY'] })).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(sql).not.toContain('clock_timestamp()');
  });

  it('derives local-day boundaries from an injected IANA policy and fixed as-of clock', async () => {
    for (const [zone, asOf] of [['Asia/Shanghai', '2026-03-08T00:00:00.000Z'], ['America/New_York', '2026-03-08T06:00:00.000Z'], ['America/New_York', '2026-11-01T05:00:00.000Z']] as const) {
      let sql = '';
      const pool = { query: async (statement: string) => { sql = statement; return { rows: [] }; } } as never;
      const policy = { timeZoneForOrganization: async () => zone, nowForOrganization: async () => asOf };
      await new PostgresTasksStore(pool, policy).listTasks(principal, { dueBuckets: ['TODAY'] });
      expect(sql).toMatch(/::timestamptz AT TIME ZONE/);
      expect(sql).toContain("interval '1 microsecond'");
      expect(sql).toContain("AT TIME ZONE 'UTC'");
      expect(sql).toContain('CASE WHEN');
      expect(sql).not.toContain('clock_timestamp()');
    }
  });

  it('projects the predecessor id and gates SYSTEM capabilities by the shared rules', async () => {
    const statements: string[] = [];
    let dependencyQueries = 0;
    const pool = { query: async (statement: string) => {
      statements.push(statement);
      if (statement.includes('FROM operations.task_dependency')) {
        dependencyQueries += 1;
        return { rows: dependencyQueries === 1 ? [{ task_id: '00000000-0000-4000-8000-000000000010', title: 'Prerequisite', status: 'TODO', assignee_user_id: actorId, owner_group_id: groupId }] : [] };
      }
      return { rows: [taskRow({ origin: 'SYSTEM', source_type: 'ORDER', source_id: '00000000-0000-4000-8000-000000000010', completion_mode: 'SOURCE_EVENT' })] };
    } } as never;
    const result = await new PostgresTasksStore(pool, timePolicy).getTask(pool, principal, taskId);
    expect(result?.capabilities).not.toContain('task.start');
    expect(result?.capabilities).not.toContain('task.complete');
    expect(result?.dependencies[0]).toMatchObject({ visibility: 'VISIBLE', taskId: '00000000-0000-4000-8000-000000000010' });
    expect(statements.find((statement) => statement.includes('FROM operations.task_dependency'))).toMatch(/d\.depends_on_task_id\s+AS\s+task_id/i);
  });

  it('uses the TASK scope predicate for the authoritative read instead of a second unscoped reload', async () => {
    const statements: string[] = [];
    const pool = { query: async (statement: string) => { statements.push(statement); return { rows: [taskRow()] }; } } as never;
    const own = { ...principal, scopes: new Map<string, DataScopeGrant>([['TASK', { resourceType: 'TASK', scopeType: 'OWN', groupIds: [] }]]) };
    await new PostgresTasksStore(pool, timePolicy).getTask(pool, own, taskId);
    const taskSelects = statements.filter((statement) => statement.includes('FROM operations.task t'));
    expect(taskSelects).toHaveLength(1);
    expect(taskSelects[0]).toMatch(/t\.assignee_user_id = \$2/);
  });

  it('validates malformed local Problems against the local operation registry', () => {
    const headers: Record<string, string> = {};
    const response = { statusCode: 200, header(name: string, value: string) { headers[name.toLowerCase()] = value; return this; }, status(value: number) { this.statusCode = value; return this; }, send() { return this; }, type() { return this; }, getHeader(name: string) { return headers[name.toLowerCase()]; } };
    const request = { method: 'GET', url: '/api/v2/tasks', routeOptions: { url: '/api/v2/tasks' }, headers: {} } as never;
    const filter = new ProblemExceptionFilter(undefined, { validate: () => false, validateSchema: () => true } as never, 'JOYHO40_LOCAL');
    filter.catch(new ProblemError({ type: 'urn:example:problem', title: 'Malformed', status: 422, code: 'BUSINESS_RULE_VIOLATION', requestId: actorId, retryable: false, meta: { kind: 'INVALID_KIND' } }), { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as never);
    expect(response.statusCode).toBe(500);
  });

  it('rechecks live authorization before returning a successful idempotency replay', async () => {
    let replayChecked = false;
    const store = { getTaskForReplay: async () => undefined } as never;
    const service = new TasksService(store);
    const repository = {
      execute: async (_input: unknown, _work: unknown, replay: ((stored: unknown) => Promise<unknown>) | undefined) => {
        replayChecked = true;
        if (replay === undefined) throw new Error('replay callback was not supplied');
        return replay({ status: 201, body: { id: taskId, organizationId, status: 'TODO', version: 1, capabilities: [], allowedTransitions: [], readonlyFields: [], dependencies: [], audit: {} }, resource: { type: 'TASK', id: taskId, version: 1, href: `/api/v2/tasks/${taskId}` }, resultHref: `/api/v2/tasks/${taskId}`, responseHeaders: { etag: '"v1"', location: `/api/v2/tasks/${taskId}` } });
      },
    } as never;
    const controller = new TasksV2Controller({} as never, repository, service);
    const request = {
      method: 'POST', url: '/api/v2/tasks', headers: { 'idempotency-key': 'replay-key', 'x-request-id': actorId },
      user: principal, body: {}, query: {}, params: {}, routeOptions: { url: '/api/v2/tasks' },
    } as never;
    await expect(controller.create(request, { taskType: 'MANUAL_ACTION', title: 'Task', priority: 'MEDIUM', ownerGroupId: groupId, completionMode: 'MANUAL_ACTION' }, {} as never)).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    expect(replayChecked).toBe(true);
  });

  it('checks assignee membership before inserting a new task fact', async () => {
    const statements: string[] = [];
    const client = { query: async (statement: string) => { statements.push(statement); return { rows: [], rowCount: 0 }; } } as never;
    const input = { taskType: 'MANUAL_ACTION', title: 'Task', priority: 'MEDIUM' as const, ownerGroupId: groupId, assigneeUserId: '00000000-0000-4000-8000-000000000099', completionMode: 'MANUAL_ACTION' as const };
    await expect(new PostgresTasksStore({} as never, timePolicy).createTask(client, principal, input, '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000006')).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(statements[0]).toMatch(/FROM iam\.user_account/u);
  });
});
