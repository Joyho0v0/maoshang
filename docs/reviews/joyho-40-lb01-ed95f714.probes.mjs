// Review-only, no database access. Compile the target with npm run build:node,
// then run Node 22: node <this-file> <target>. Built modules preserve Nest DI metadata.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const target = resolve(process.argv[2] ?? '.');
const require = createRequire(resolve(target, 'package.json'));
require('reflect-metadata');
require('@nestjs/common').Logger.overrideLogger(false);
const load = (path) => import(pathToFileURL(resolve(target, path.endsWith('.ts') ? `dist/${path.slice(0, -3)}.js` : path)).href);
const { Task } = await load('apps/api/src/modules/operations/tasks/domain/task.ts');
const { TasksV2Controller } = await load('apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts');
const { PostgresTasksStore } = await load('apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts');
const { TasksService } = await load('apps/api/src/modules/operations/tasks/application/tasks.service.ts');
const { v2OperationForRequest, validateV2Request } = await load('apps/api/src/modules/v2/v2-contract.ts');
const { projectV2Problem } = await load('apps/api/src/modules/v2/v2.controller.ts');
const { ProblemExceptionFilter } = await load('apps/api/src/common/http/problem.filter.ts');
const { DomainProblemError } = await load('apps/api/src/common/http/domain-error.ts');
const { ProblemError } = await load('apps/api/src/common/http/problem.ts');
const { IdempotencyConflictError } = await load('apps/api/src/modules/integration/idempotency/in-memory-idempotency-store.ts');
const { createV2RuntimeValidator } = await load('packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs');
const { createApp } = await load('apps/api/src/main.ts');
const source = require('yaml').parse(readFileSync(resolve(target, 'packages/contracts/openapi/v2/review/2.2.0-review/openapi.yaml'), 'utf8'));
const validator = createV2RuntimeValidator(source);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const principal = {
  userId: id(1), organizationId: id(2), status: 'ACTIVE',
  permissions: new Set(['task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 1, sessionEpoch: 1,
};
const row = {
  id: id(3), organization_id: principal.organizationId, origin: 'MANUAL', task_type: 'FOLLOW_UP',
  source_type: null, source_id: null, rule_key: null, occurrence_key: null, title: 'Task', description: null,
  status: 'TODO', priority: 'MEDIUM', progress: 0, completion_mode: 'MANUAL_ACTION',
  assignee_user_id: principal.userId, owner_group_id: id(4), due_at: new Date('2026-11-23T01:00:00.000Z'),
  time_zone: 'Asia/Shanghai', version: 1, created_by: principal.userId, updated_by: principal.userId,
  created_at: new Date('2026-11-23T00:00:00.000Z'), updated_at: new Date('2026-11-23T00:00:00.000Z'),
  owner_group_label: 'Group', assignee_label: 'Actor', created_by_label: 'Actor', updated_by_label: 'Actor', comments_count: 0,
};
const snapshot = {
  id: row.id, organizationId: row.organization_id, origin: 'SYSTEM', taskType: row.task_type,
  sourceType: 'ORDER', sourceId: id(5), ruleKey: 'payment.due', occurrenceKey: '1',
  title: row.title, description: null, status: 'IN_PROGRESS', priority: 'MEDIUM', progress: 1,
  completionMode: 'SOURCE_EVENT', assigneeUserId: principal.userId, ownerGroupId: row.owner_group_id,
  dueAt: row.due_at.toISOString(), timeZone: row.time_zone, version: 1,
  createdBy: principal.userId, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(),
};
const request = (path, query = {}, headers = {}) => ({ method: 'GET', routeOptions: { url: `/api/v2${path}` }, url: `/api/v2${path}`, query, params: {}, headers, user: principal });
const reply = () => ({ statusCode: 200, headers: {}, body: undefined, header(k, v) { this.headers[k.toLowerCase()] = v; return this; }, code(v) { this.statusCode = v; return this; }, status(v) { return this.code(v); }, type(v) { return this.header('content-type', v); }, send(v) { this.body = v; return this; }, getHeader(k) { return this.headers[k.toLowerCase()]; } });
const results = [];
async function probe(name, work) {
  try { await work(); results.push({ name, result: 'PASS' }); }
  catch (error) { results.push({ name, result: 'FAIL', detail: error instanceof Error ? error.message : String(error) }); }
}

await probe('control-repeated-array-filter-accepted', () => {
  const req = request('/tasks', { 'filter[status]': ['TODO', 'IN_PROGRESS'] });
  validateV2Request(req, v2OperationForRequest(req, 'JOYHO40_LOCAL'), validator);
});
await probe('single-member-array-filter-accepted', () => {
  const req = request('/tasks', { 'filter[status]': 'TODO' });
  validateV2Request(req, v2OperationForRequest(req, 'JOYHO40_LOCAL'), validator);
});
await probe('local-task-command-recovery-header-accepted', () => {
  const req = request('/commands/status', {}, { 'idempotency-key': id(7), 'x-command-operation': 'startTaskV2' });
  validateV2Request(req, v2OperationForRequest(req, 'JOYHO40_LOCAL'), validator);
});
await probe('control-system-completion-rejected', () => {
  assert.throws(() => Task.from(snapshot).complete());
});
await probe('system-title-due-priority-readonly-enforced', () => {
  assert.throws(() => Task.from(snapshot).update({ title: 'Changed', priority: 'URGENT', dueAt: null }));
});
await probe('domain-invalid-state-remains-409', async () => {
  const service = new TasksService({ transitionTask: async () => { const t = Task.from({ ...snapshot, origin: 'MANUAL', completionMode: 'MANUAL_ACTION' }); return t.start(); } });
  let error;
  try { await service.transitionTask(principal, row.id, 1, 'START', {}, id(8), {}, id(9)); } catch (value) { error = value; }
  let status;
  try { status = projectV2Problem(error, request('/tasks/:taskId/start')).status; } catch (value) { status = value.status; }
  assert.equal(status, 409);
});
await probe('idempotency-key-reuse-remains-409', async () => {
  const controller = new TasksV2Controller({}, { execute: async () => { throw new IdempotencyConflictError(); } }, {});
  const req = { ...request('/tasks'), method: 'POST', headers: { 'idempotency-key': id(7) }, body: {} };
  let status;
  try { await controller.create(req, {}, reply()); } catch (error) { status = error.status; }
  assert.equal(status, 409);
});
await probe('revoked-principal-cannot-replay-task-body', async () => {
  const controller = new TasksV2Controller({}, { execute: async () => ({ status: 201, body: { id: row.id, title: 'Previously authorized' }, replayed: true }) }, {});
  const req = { ...request('/tasks'), method: 'POST', headers: { 'idempotency-key': id(7) }, body: {}, user: { ...principal, permissions: new Set(), scopes: new Map(), authzVersion: 2 } };
  let status;
  try { await controller.create(req, {}, reply()); } catch (error) { status = error.status; }
  assert.equal(status, 403);
});
await probe('dependency-projects-prerequisite-id', async () => {
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [{ task_id: row.id, title: 'Prerequisite', status: 'TODO', assignee_user_id: principal.userId, owner_group_id: row.owner_group_id }] : [row] }) };
  const value = await new PostgresTasksStore(executor).getTask(executor, principal, row.id);
  assert.equal(value.dependencies[0].taskId, id(10));
});
await probe('source-without-order-read-scope-is-redacted', async () => {
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [] : [{ ...row, origin: 'SYSTEM', source_type: 'ORDER', source_id: id(5) }] }) };
  const value = await new PostgresTasksStore(executor).getTask(executor, principal, row.id);
  assert.equal(value.source.visibility, 'REDACTED');
});
await probe('own-scope-rechecked-on-authoritative-reload', async () => {
  let reads = 0;
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [] : [{ ...row, assignee_user_id: ++reads === 1 ? principal.userId : id(20) }] }) };
  const own = { ...principal, scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'OWN', groupIds: [] }]]) };
  const value = await new PostgresTasksStore(executor).getTask(executor, own, row.id);
  assert.equal(value, undefined);
});
await probe('capabilities-do-not-offer-start-in-progress-or-manual-source-complete', async () => {
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [] : [{ ...row, origin: 'SYSTEM', status: 'IN_PROGRESS', progress: 1, completion_mode: 'SOURCE_EVENT' }] }) };
  const value = await new PostgresTasksStore(executor).getTask(executor, principal, row.id);
  assert.equal(value.capabilities.includes('task.start') || value.capabilities.includes('task.complete'), false);
});
await probe('descending-due-cursor-includes-null-tail', async () => {
  const queries = [];
  const executor = { query: async (sql) => { queries.push(sql); return { rows: sql.includes('FROM operations.task_dependency') ? [] : [row, { ...row, id: id(11), due_at: null }] }; } };
  const store = new PostgresTasksStore(executor);
  const first = await store.listTasks(principal, { size: 1, sort: '-dueAt,-id' });
  await store.listTasks(principal, { size: 1, sort: '-dueAt,-id', after: first.page.nextCursor });
  assert.match(queries.filter(q => q.includes('ORDER BY t.due_at'))[1], /OR t\.due_at IS NULL/);
});
await probe('task-cursor-binds-organization-and-actor', async () => {
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [] : [row, { ...row, id: id(11) }] }) };
  const store = new PostgresTasksStore(executor);
  const first = await store.listTasks(principal, { size: 1 });
  await assert.rejects(() => store.listTasks({ ...principal, organizationId: id(30), userId: id(31) }, { size: 1, after: first.page.nextCursor }));
});
await probe('local-error-response-is-validated', () => {
  const req = request('/tasks');
  const res = reply();
  const filter = new ProblemExceptionFilter(undefined, validator);
  filter.catch(new ProblemError({ type: 'urn:example:problem', title: 'Malformed', status: 422, code: 'BUSINESS_RULE_VIOLATION', requestId: id(8), retryable: false, meta: { kind: 'INVALID_KIND' } }), { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) });
  assert.equal(res.statusCode, 500);
});
await probe('control-412-shared-problem-support-is-valid', () => {
  const error = projectV2Problem(new DomainProblemError('PRECONDITION_FAILED', 412, { kind: 'VERSION_CONFLICT', currentVersion: 2, currentEtag: '"v2"', resourceHref: `/api/v2/tasks/${row.id}` }), request('/tasks/:taskId'));
  assert.equal(error.status, 412);
  assert.equal(validator.validate('Problem412Joyho40V2', error.problem), true);
});
await probe('empty-group-set-collection-is-empty-page', async () => {
  const service = new TasksService({ listTasks: async () => ({ data: [], page: { hasNext: false, nextCursor: null } }) });
  const value = await service.listTasks({ ...principal, scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'GROUP_SET', groupIds: [] }]]) }, {});
  assert.deepEqual(value.data, []);
});
await probe('create-rejects-disabled-assignee', async () => {
  const executor = { query: async (sql) => ({ rows: sql.includes('FROM operations.task_dependency') ? [] : [{ ...row, assignee_user_id: id(40), assignee_label: 'Disabled user' }], rowCount: 1 }) };
  await assert.rejects(() => new PostgresTasksStore(executor).createTask(executor, principal, { taskType: 'FOLLOW_UP', title: 'Task', priority: 'MEDIUM', ownerGroupId: row.owner_group_id, assigneeUserId: id(40), completionMode: 'MANUAL_ACTION' }, id(8), id(9)));
});
await probe('control-production-local-profile-rejected', async () => {
  await assert.rejects(() => createApp({ config: { nodeEnv: 'production', databaseUrl: 'postgres://localhost/review_no_connection', sessionSecret: 's'.repeat(32) }, localBusinessContract: 'JOYHO40_LOCAL' }), /not allowed in production/);
});
await probe('staging-local-profile-rejected', async () => {
  let app;
  try {
    await assert.rejects(async () => { app = await createApp({ config: { nodeEnv: 'staging', databaseUrl: 'postgres://localhost/review_no_connection', sessionSecret: 's'.repeat(32) }, localBusinessContract: 'JOYHO40_LOCAL' }); });
  } finally { await app?.close(); }
});
await probe('control-real-formal-local-controller-registration', async () => {
  const config = { nodeEnv: 'test', databaseUrl: 'postgres://localhost/review_no_connection', sessionSecret: 's'.repeat(32) };
  for (const local of [false, true]) {
    const app = await createApp({ config, ...(local ? { localBusinessContract: 'JOYHO40_LOCAL' } : {}) });
    try {
      await app.init();
      const fastify = app.getHttpAdapter().getInstance();
      assert.equal(fastify.hasRoute({ method: 'GET', url: '/api/v2/tasks' }), local);
      assert.equal(fastify.hasRoute({ method: 'POST', url: '/api/v2/tasks/:taskId/dependencies' }), false);
    } finally { await app.close(); }
  }
});

console.log(JSON.stringify({ kind: 'PURE_REVIEW_PROBES_NO_DATABASE', target, passed: results.filter(r => r.result === 'PASS').length, failed: results.filter(r => r.result === 'FAIL').length, results }, null, 2));
process.exitCode = results.some(r => r.result === 'FAIL') ? 1 : 0;
