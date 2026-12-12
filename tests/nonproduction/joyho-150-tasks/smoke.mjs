import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const origin = process.env.TASK_ORIGIN ?? 'http://127.0.0.1:31704';
const credentialsPath = process.env.TASK_CREDENTIALS_FILE;
const evidencePath = process.env.TASK_SMOKE_EVIDENCE;
assert.ok(credentialsPath, 'TASK_CREDENTIALS_FILE is required');
assert.ok(evidencePath, 'TASK_SMOKE_EVIDENCE is required');

const credentials = JSON.parse(await readFile(credentialsPath, 'utf8'));
assert.equal(credentials.schemaVersion, 1);
const byKey = new Map(credentials.identities.map((identity) => [identity.key, identity]));
for (const key of ['admin', 'scoped', 'empty-group-set', 'no-task-read', 'other-organization']) {
  assert.ok(byKey.has(key), `Missing synthetic identity ${key}`);
}

async function request(path, init = {}) {
  const response = await fetch(new URL(path, origin), { redirect: 'manual', ...init });
  const text = await response.text();
  let json;
  try {
    json = text.length === 0 ? null : JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { response, text, json };
}

function cookieFrom(headers) {
  const values = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  const value = values[0] ?? headers.get('set-cookie');
  assert.ok(value, 'Expected a session cookie');
  return value.split(';', 1)[0];
}

async function login(key) {
  const identity = byKey.get(key);
  const csrf = await request('/api/v1/auth/csrf');
  assert.equal(csrf.response.status, 200, `${key} CSRF bootstrap`);
  assert.equal(typeof csrf.json?.csrfToken, 'string');
  const created = await request('/api/v1/auth/sessions', {
    method: 'POST',
    headers: {
      cookie: cookieFrom(csrf.response.headers),
      'content-type': 'application/json',
      'x-csrf-token': csrf.json.csrfToken,
    },
    body: JSON.stringify({ provider: 'LOCAL_PASSWORD', username: identity.username, password: identity.password }),
  });
  assert.equal(created.response.status, 201, `${key} session login`);
  assert.equal(typeof created.json?.csrfToken, 'string');
  return { cookie: cookieFrom(created.response.headers), csrf: created.json.csrfToken };
}

async function createTask(session, ownerGroupId, title) {
  const created = await request('/api/v2/tasks', {
    method: 'POST',
    headers: {
      cookie: session.cookie,
      'content-type': 'application/json',
      'x-csrf-token': session.csrf,
      'idempotency-key': `joyho-150-${randomUUID()}`,
    },
    body: JSON.stringify({
      taskType: 'MANUAL_ACTION',
      title,
      priority: 'MEDIUM',
      ownerGroupId,
      completionMode: 'MANUAL_ACTION',
    }),
  });
  assert.equal(created.response.status, 201, `Create synthetic task: ${title}`);
  assert.equal(typeof created.json?.id, 'string');
  return created.json.id;
}

const web = await request('/');
assert.equal(web.response.status, 200, 'Same-origin Vite entry');
assert.match(web.response.headers.get('content-type') ?? '', /text\/html/u);

const admin = await login('admin');
const visibleTaskId = await createTask(admin, '00000000-0000-4000-8000-000000001703', 'JOYHO-150 visible synthetic task');
const hiddenTaskId = await createTask(admin, '00000000-0000-4000-8000-000000001704', 'JOYHO-150 same-org hidden synthetic task');
const otherOrganization = await login('other-organization');
const crossOrganizationTaskId = await createTask(otherOrganization, '00000000-0000-4000-8000-000000001705', 'JOYHO-150 other-org synthetic task');

const scoped = await login('scoped');
const detailPath = `/api/v2/tasks/${visibleTaskId}`;
const activityPath = `/api/v2/tasks/${visibleTaskId}/activity?page[size]=20`;
const detail = await request(detailPath, { headers: { cookie: scoped.cookie } });
assert.equal(detail.response.status, 200, 'Authorized task detail GET');
assert.ok(detail.json && typeof detail.json === 'object' && !Array.isArray(detail.json));
const detailId = detail.json.id ?? detail.json.data?.id;
assert.equal(detailId, visibleTaskId, 'Detail response belongs to the visible synthetic task');

const activity = await request(activityPath, { headers: { cookie: scoped.cookie } });
assert.equal(activity.response.status, 200, 'Authorized first activity GET');
assert.ok(Array.isArray(activity.json?.data), 'Activity response has a data array');
assert.ok(activity.json.data.length > 0, 'Task creation produced at least one activity row');
assert.ok(activity.json.page && typeof activity.json.page === 'object', 'Activity response has page metadata');

const evidence = {
  schemaVersion: 1,
  origin,
  webEntry: { path: '/', status: web.response.status, contentType: web.response.headers.get('content-type') },
  fixture: {
    visibleTaskId,
    hiddenTaskId,
    crossOrganizationTaskId,
    expectedAccess: {
      admin: 'organization 1701: ALL_ORG with task.read and task.create',
      scoped: 'organization 1701: GROUP_SET containing only group 1703; task.read',
      'empty-group-set': 'organization 1701: GROUP_SET with no groups; task.read',
      'no-task-read': 'organization 1701: ALL_ORG; task.read absent',
      'other-organization': 'organization 1702: ALL_ORG with task.read and task.create',
    },
  },
  smoke: {
    detail: {
      method: 'GET', path: detailPath, status: detail.response.status,
      etag: detail.response.headers.get('etag'), id: detailId,
      statusValue: detail.json.status ?? detail.json.data?.status ?? null,
    },
    activity: {
      method: 'GET', path: activityPath, status: activity.response.status,
      itemCount: activity.json.data.length,
      actions: activity.json.data.map((item) => item.action).filter((value) => typeof value === 'string'),
      page: activity.json.page,
    },
    processExit: 0,
  },
};
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
process.stdout.write(`TASKS_SMOKE_PASS detail=200 activity=200 activities=${activity.json.data.length}\n`);
