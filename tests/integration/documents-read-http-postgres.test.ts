import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '00000000-0000-4000-8000-000000001a01';
const groupId = '00000000-0000-4000-8000-000000001a03';
const viewerId = '00000000-0000-4000-8000-000000001a10';
const noReadId = '00000000-0000-4000-8000-000000001a11';
const outOfScopeId = '00000000-0000-4000-8000-000000001a12';
const ownerId = '00000000-0000-4000-8000-000000001a13';
const orderId = '00000000-0000-4000-8000-000000001a20';
const customerId = '00000000-0000-4000-8000-000000001a21';
const documentId = '00000000-0000-4000-8000-000000001a30';
const versionId = '00000000-0000-4000-8000-000000001a31';
type Session = { cookie: string; csrf: string };
type JsonRecord = Record<string, unknown>;
type HttpResult = { status: number; headers: Headers; body: JsonRecord };

describe.skipIf(databaseUrl === undefined)('Documents read HTTP and PostgreSQL', () => {
  let pool: pg.Pool | undefined;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let baseUrl: string | undefined;
  let viewer: Session | undefined;
  let noRead: Session | undefined;
  let outOfScope: Session | undefined;

  beforeAll(async () => {
    if (databaseUrl === undefined) return;
    const expectedDatabase = process.env.INTEGRATION_ISOLATED_DATABASE;
    const target = new URL(databaseUrl);
    if (expectedDatabase === undefined || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase || !expectedDatabase.startsWith('joyho156_documents')) {
      throw new Error('Documents HTTP/PG fixture requires its explicitly identified task-private loopback database.');
    }
    pool = new pg.Pool({ connectionString: databaseUrl, max: 6 });
    const identity = await pool.query<{ database_name: string; server_version_num: string }>('SELECT current_database() AS database_name, current_setting(\'server_version_num\') AS server_version_num');
    if (identity.rows[0]?.database_name !== expectedDatabase || !identity.rows[0].server_version_num.startsWith('16')) throw new Error('Documents HTTP/PG fixture database identity does not match the approved isolated PostgreSQL target.');
    await seed(pool);
    const password = 'documents-read-test-password';
    app = await createApp({
      config: { nodeEnv: 'test', databaseUrl, sessionSecret: 'd'.repeat(32) },
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'documents-viewer@example.test', subject: 'documents-viewer', passwordHash: hashControlledPassword(password) },
        { username: 'documents-no-read@example.test', subject: 'documents-no-read', passwordHash: hashControlledPassword(password) },
        { username: 'documents-out-of-scope@example.test', subject: 'documents-out-of-scope', passwordHash: hashControlledPassword(password) },
      ]), localBusinessContract: 'JOYHO40_LOCAL',
    });
    await app.listen(0, '127.0.0.1'); baseUrl = await app.getUrl();
    viewer = await login(baseUrl, 'documents-viewer@example.test', password);
    noRead = await login(baseUrl, 'documents-no-read@example.test', password);
    outOfScope = await login(baseUrl, 'documents-out-of-scope@example.test', password);
  });
  afterAll(async () => { if (app !== undefined) await app.close(); if (pool !== undefined) await pool.end(); });

  it('returns the closed document projection and all three real read collections', async () => {
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const response = await request(origin, 'GET', `/api/v2/documents/${documentId}`, session, { 'x-request-id': '00000000-0000-4000-8000-000000001a90' });
    expect(response.status).toBe(200);
    expect(response.headers.get('etag')).toBe('"v2"'); expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('00000000-0000-4000-8000-000000001a90');
    expect(Object.keys(response.body).sort()).toEqual(['allowedTransitions','audit','capabilities','currentVersion','documentType','id','number','orderId','organizationId','owner','relations','render','status','title','version'].sort());
    expect(response.body).toMatchObject({ id: documentId, organizationId, orderId, documentType: 'QT', status: 'REVIEW_PENDING', title: 'Synthetic quotation', version: 2, owner: { visibility: 'REDACTED', id: null, label: null }, capabilities: ['document.readActivity'], allowedTransitions: [] });
    expect((response.body.currentVersion as JsonRecord)).toMatchObject({ id: versionId, documentId, versionNo: 1, title: 'Synthetic quotation', snapshotHash: 'a'.repeat(64), reviewOutcome: null });
    expect(response.body).not.toHaveProperty('snapshot'); expect(response.body).not.toHaveProperty('content');

    const list = await request(origin, 'GET', '/api/v2/documents?page[size]=1', session);
    expect(list.status).toBe(200); expect(list.body).toMatchObject({ data: [expect.objectContaining({ id: documentId })], page: { hasNext: false, nextCursor: null } });
    const versions = await request(origin, 'GET', `/api/v2/documents/${documentId}/versions`, session);
    expect(versions.status).toBe(200); expect(versions.body).toMatchObject({ data: [expect.objectContaining({ id: versionId, documentId, title: 'Synthetic quotation' })], page: { hasNext: false, nextCursor: null } });
    const activity = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity`, session);
    expect(activity.status).toBe(200); expect(activity.body).toMatchObject({ data: [expect.objectContaining({ id: expect.any(String), action: 'DOCUMENT_SUBMITTED', requestId: expect.any(String), actor: { visibility: 'VISIBLE', id: viewerId } })], page: { hasNext: false, nextCursor: null } });
  });

  it('applies permission and document scope before returning rows, with hidden 404 equivalence', async () => {
    const origin = requireUrl(baseUrl);
    const denied = await request(origin, 'GET', `/api/v2/documents/${documentId}`, requireSession(noRead));
    expect(denied.status).toBe(403); expect(denied.body.code).toBe('PERMISSION_DENIED');
    const hidden = await request(origin, 'GET', `/api/v2/documents/${documentId}`, requireSession(outOfScope));
    const absent = await request(origin, 'GET', '/api/v2/documents/00000000-0000-4000-8000-000000001a99', requireSession(viewer));
    expect(hidden.status).toBe(404); expect(absent.status).toBe(404);
    expect(hidden.body.code).toBe(absent.body.code);
  });

  it('rejects invalid filters and bad cursors before returning database results', async () => {
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const invalidSort = await request(origin, 'GET', '/api/v2/documents?sort=title', session);
    expect(invalidSort.status).toBe(400); expect(invalidSort.body.code).toBe('VALIDATION_FAILED');
    const duplicate = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity?page[after]=v2.invalid.invalid`, session);
    expect(duplicate.status).toBe(400); expect(duplicate.body.code).toBe('VALIDATION_FAILED');
  });
});

async function seed(pool: pg.Pool): Promise<void> {
  await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'documents-read','Documents read')`, [organizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,'documents-read-group','Documents group')`, [groupId, organizationId]);
  const users = [[viewerId,'documents-viewer','documents-viewer@example.test'],[noReadId,'documents-no-read','documents-no-read@example.test'],[outOfScopeId,'documents-out-of-scope','documents-out-of-scope@example.test'],[ownerId,'documents-owner','documents-owner@example.test']] as const;
  for (const [id, subject, username] of users) await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$3)`, [id, organizationId, subject, username]);
  await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$2,'Documents customer',$3,'APPROVED')`, [customerId, organizationId, ownerId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DOC-HTTP-01',$4,$5,'USD','CONFIRMED','QUOTING',0,1)`, [orderId, organizationId, customerId, ownerId, groupId]);
  const permissionId = '00000000-0000-4000-8000-000000001a40'; const roleRead = '00000000-0000-4000-8000-000000001a41'; const roleNoRead = '00000000-0000-4000-8000-000000001a42';
  await pool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'document.read','Read documents',true) ON CONFLICT (code) DO NOTHING`, [permissionId]);
  await pool.query(`INSERT INTO iam.role (id,organization_id,code,name,is_system) VALUES ($1,$3,'DOCUMENT_READ_TEST','Document read',false),($2,$3,'DOCUMENT_NO_READ_TEST','Document no read',false)`, [roleRead, roleNoRead, organizationId]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='document.read' ON CONFLICT DO NOTHING`, [roleRead]);
  const bindings = [[viewerId,roleRead],[noReadId,roleNoRead],[outOfScopeId,roleRead]] as const;
  for (const [userId, roleId] of bindings) await pool.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4)`, [randomUUID(), organizationId, userId, roleId]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'DOCUMENT','ALL_ORG'),($4,$2,$5,'DOCUMENT','ALL_ORG'),($6,$2,$7,'DOCUMENT','OWN')`, [randomUUID(),organizationId,viewerId,randomUUID(),noReadId,randomUUID(),outOfScopeId]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-TEST-01',1,$6,$6)`, [documentId,organizationId,orderId,ownerId,groupId,viewerId]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6)`, [versionId,organizationId,documentId,JSON.stringify({ title: 'Synthetic quotation', privateValue: 'must not leak' }),'a'.repeat(64),viewerId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,documentId,versionId]);
  await pool.query(`INSERT INTO documents.document_transition (id,organization_id,document_id,version_id,from_status,to_status,command,actor_user_id,request_id,reason,created_at) VALUES ($1,$2,$3,$4,'DRAFT','REVIEW_PENDING','DOCUMENT_SUBMITTED',$5,$6,'Submitted for review','2026-12-13T00:00:00Z')`, [randomUUID(),organizationId,documentId,versionId,viewerId,'00000000-0000-4000-8000-000000001a90']);
}

async function login(origin: string, username: string, password: string): Promise<Session> {
  const csrf = await request(origin, 'GET', '/api/v1/auth/csrf'); const bootstrap = cookieFrom(csrf.headers);
  const response = await request(origin, 'POST', '/api/v1/auth/sessions', undefined, { cookie: bootstrap, 'x-csrf-token': stringField(csrf.body, 'csrfToken') }, { provider: 'LOCAL_PASSWORD', username, password });
  expect(response.status).toBe(201); return { cookie: cookieFrom(response.headers), csrf: stringField(response.body, 'csrfToken') };
}
async function request(origin: string, method: string, path: string, session?: Session, headers: Record<string, string> = {}, payload?: JsonRecord): Promise<HttpResult> {
  const isV2Get = method === 'GET' && path.startsWith('/api/v2/'); const requestHeaders: Record<string, string> = isV2Get ? { ...headers } : { accept: 'application/json', origin, ...headers };
  if (session !== undefined) { requestHeaders.cookie = session.cookie; if (!isV2Get) requestHeaders['x-csrf-token'] = session.csrf; }
  const body = payload === undefined ? undefined : JSON.stringify(payload); if (body !== undefined) requestHeaders['content-type'] = 'application/json';
  const response = await fetch(new URL(path, origin), { method, headers: requestHeaders, ...(body === undefined ? {} : { body }), redirect: 'manual' });
  const raw = await response.text(); const parsed: unknown = raw.length === 0 ? {} : JSON.parse(raw);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected JSON object response.');
  return { status: response.status, headers: response.headers, body: parsed as JsonRecord };
}
function requireSession(value: Session | undefined): Session { if (value === undefined) throw new Error('Expected test session.'); return value; }
function requireUrl(value: string | undefined): string { if (value === undefined) throw new Error('Expected API origin.'); return value; }
function cookieFrom(headers: Headers): string { const multi = headers as Headers & { getSetCookie?: () => string[] }; const raw = multi.getSetCookie?.()[0] ?? headers.get('set-cookie') ?? undefined; if (raw === undefined) throw new Error('Expected Set-Cookie.'); return raw.split(';', 1)[0] as string; }
function stringField(body: JsonRecord, key: string): string { const value = body[key]; if (typeof value !== 'string') throw new Error(`Expected ${key} string.`); return value; }
