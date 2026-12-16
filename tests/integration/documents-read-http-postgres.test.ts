import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/main.js';
import { loadRuntimeConfig } from '../../apps/api/src/config/runtime-config.js';
import { ControlledAuthenticationProvider, hashControlledPassword } from '../../apps/api/src/modules/identity/application/controlled-authentication.provider.js';

const databaseUrl = process.env.DATABASE_URL;
const organizationId = '00000000-0000-4000-8000-000000001a01';
const groupId = '00000000-0000-4000-8000-000000001a03';
const otherGroupId = '00000000-0000-4000-8000-000000001a04';
const viewerId = '00000000-0000-4000-8000-000000001a10';
const noReadId = '00000000-0000-4000-8000-000000001a11';
const outOfScopeId = '00000000-0000-4000-8000-000000001a12';
const ownerId = '00000000-0000-4000-8000-000000001a13';
const groupViewerId = '00000000-0000-4000-8000-000000001a14';
const orderId = '00000000-0000-4000-8000-000000001a20';
const secondOrderId = '00000000-0000-4000-8000-000000001a22';
const emptyOrderId = '00000000-0000-4000-8000-000000001a24';
const customerId = '00000000-0000-4000-8000-000000001a21';
const documentId = '00000000-0000-4000-8000-000000001a30';
const versionId = '00000000-0000-4000-8000-000000001a31';
const versionId2 = '00000000-0000-4000-8000-000000001a32';
const documentId2 = '00000000-0000-4000-8000-000000001a33';
const documentId3 = '00000000-0000-4000-8000-000000001a34';
const documentId4 = '00000000-0000-4000-8000-000000001a37';
const versionId4 = '00000000-0000-4000-8000-000000001a38';
const otherOrganizationId = '00000000-0000-4000-8000-000000001a05';
const otherOrganizationGroupId = '00000000-0000-4000-8000-000000001a06';
const otherOrganizationUserId = '00000000-0000-4000-8000-000000001a08';
const otherOrganizationCustomerId = '00000000-0000-4000-8000-000000001a07';
const otherOrganizationOrderId = '00000000-0000-4000-8000-000000001a09';
const otherOrganizationDocumentId = '00000000-0000-4000-8000-000000001a39';
const otherOrganizationVersionId = '00000000-0000-4000-8000-000000001a3a';
const linkedFileId = '00000000-0000-4000-8000-000000001a3b';
const orphanFileId = '00000000-0000-4000-8000-000000001a3c';
const secondOrderDocumentId = '00000000-0000-4000-8000-000000001a3d';
const secondOrderVersionId = '00000000-0000-4000-8000-000000001a3e';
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
  let groupViewer: Session | undefined;
  let ownerViewer: Session | undefined;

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
      config: loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: databaseUrl, SESSION_SECRET: 'd'.repeat(32), V2_CURSOR_SECRET: 'legacy-short-key' }),
      authenticationProvider: new ControlledAuthenticationProvider([
        { username: 'documents-viewer@example.test', subject: 'documents-viewer', passwordHash: hashControlledPassword(password) },
        { username: 'documents-no-read@example.test', subject: 'documents-no-read', passwordHash: hashControlledPassword(password) },
        { username: 'documents-out-of-scope@example.test', subject: 'documents-out-of-scope', passwordHash: hashControlledPassword(password) },
      { username: 'documents-group-viewer@example.test', subject: 'documents-group-viewer', passwordHash: hashControlledPassword(password) },
        { username: 'documents-owner@example.test', subject: 'documents-owner', passwordHash: hashControlledPassword(password) },
      ]), localBusinessContract: 'JOYHO40_LOCAL',
    });
    await app.listen(0, '127.0.0.1'); baseUrl = await app.getUrl();
    viewer = await login(baseUrl, 'documents-viewer@example.test', password);
    noRead = await login(baseUrl, 'documents-no-read@example.test', password);
    outOfScope = await login(baseUrl, 'documents-out-of-scope@example.test', password);
    groupViewer = await login(baseUrl, 'documents-group-viewer@example.test', password);
    ownerViewer = await login(baseUrl, 'documents-owner@example.test', password);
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
    expect((response.body.currentVersion as JsonRecord)).toMatchObject({ id: versionId2, documentId, versionNo: 2, title: 'Synthetic quotation', snapshotHash: 'b'.repeat(64), reviewOutcome: null, createdBy: { visibility: 'REDACTED', id: null, label: null } });
    expect((response.body.currentVersion as JsonRecord).createdAt).toBe('2026-12-13T00:01:00.000000Z');
    expect((response.body.relations as JsonRecord[]).map((relation) => relation.relatedDocumentId).sort()).toEqual([documentId2, documentId4].sort());
    expect(response.body).not.toHaveProperty('snapshot'); expect(response.body).not.toHaveProperty('content');

    const list = await request(origin, 'GET', '/api/v2/documents?page[size]=1', session);
    expect(list.status).toBe(200); expect(list.body).toMatchObject({ data: [expect.any(Object)], page: { hasNext: true, nextCursor: expect.any(String) } });
    const versions = await request(origin, 'GET', `/api/v2/documents/${documentId}/versions?page[size]=1`, session);
    expect(versions.status).toBe(200); expect(versions.body).toMatchObject({ data: [expect.objectContaining({ id: versionId2, documentId, versionNo: 2, title: 'Synthetic quotation' })], page: { hasNext: true, nextCursor: expect.any(String) } });
    const nextVersion = await request(origin, 'GET', `/api/v2/documents/${documentId}/versions?page[size]=1&page[after]=${encodeURIComponent(String(versions.body.page && (versions.body.page as JsonRecord).nextCursor))}`, session);
    expect(nextVersion.body).toMatchObject({ data: [expect.objectContaining({ id: versionId, documentId, versionNo: 1 })], page: { hasNext: false, nextCursor: null } });
    const activity = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity?page[size]=1`, session);
    expect(activity.status).toBe(200); expect(activity.body).toMatchObject({ data: [expect.objectContaining({ id: expect.any(String), action: expect.any(String) })], page: { hasNext: true, nextCursor: expect.any(String) } });
    const nextActivity = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity?page[size]=1&page[after]=${encodeURIComponent(String((activity.body.page as JsonRecord).nextCursor))}`, session);
    expect(nextActivity.body.data).toHaveLength(1); expect((nextActivity.body.data as JsonRecord[])[0]?.id).not.toBe((activity.body.data as JsonRecord[])[0]?.id);
    expect(nextActivity.body.page).toMatchObject({ hasNext: false, nextCursor: null });
    const reverseRelation = await request(origin, 'GET', `/api/v2/documents/${documentId2}`, session);
    expect(reverseRelation.body.relations).toMatchObject([expect.objectContaining({ relatedDocumentId: documentId, relatedDocumentType: 'QT' })]);
    const restrictedRelations = await request(origin, 'GET', `/api/v2/documents/${documentId}`, requireSession(groupViewer));
    expect((restrictedRelations.body.relations as JsonRecord[]).map((relation) => relation.relatedDocumentId)).toEqual([documentId2]);
    expect((await request(origin, 'GET', `/api/v2/documents/${documentId3}`, session)).body.relations).toEqual([]);
    const hiddenVersions = await request(origin, 'GET', `/api/v2/documents/${documentId}/versions`, requireSession(outOfScope));
    expect(hiddenVersions.status).toBe(404);
    const deniedActivity = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity`, requireSession(noRead));
    expect(deniedActivity.status).toBe(403);
    const hiddenActivity = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity`, requireSession(outOfScope));
    expect(hiddenActivity.status).toBe(404);
    const groupPage = await request(origin, 'GET', '/api/v2/documents?page[size]=20', requireSession(groupViewer));
    expect((groupPage.body.data as JsonRecord[]).map((row) => row.id).sort()).toEqual([documentId, documentId2, documentId3].sort());
    expect((await request(origin, 'GET', `/api/v2/documents/${documentId4}`, requireSession(groupViewer))).status).toBe(404);
    const emptyActivity = await request(origin, 'GET', `/api/v2/documents/${documentId2}/activity`, session);
    expect(emptyActivity).toMatchObject({ status: 200, body: { data: [], page: { hasNext: false, nextCursor: null } } });
  });

  it('pages all six frozen sorts with deterministic id tie-breakers', async () => {
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const combined = await request(origin, 'GET', '/api/v2/documents?page[size]=20', session);
    const byId = new Map((combined.body.data as JsonRecord[]).map((row) => [String(row.id), row]));
    expect((byId.get(documentId)?.relations as JsonRecord[]).map((relation) => relation.relatedDocumentId).sort()).toEqual([documentId2, documentId4].sort());
    expect((byId.get(documentId2)?.relations as JsonRecord[]).map((relation) => relation.relatedDocumentId)).toEqual([documentId]);
    const expectedBySort: Record<string, string[]> = {
      '-updatedAt,-id': [documentId4, documentId3, documentId2, documentId, secondOrderDocumentId],
      'updatedAt,id': [secondOrderDocumentId, documentId, documentId2, documentId3, documentId4],
      'title,id': [secondOrderDocumentId, documentId, documentId2, documentId3, documentId4],
      '-title,-id': [documentId4, documentId3, documentId2, documentId, secondOrderDocumentId],
      'documentType,id': [documentId4, documentId, documentId2, documentId3, secondOrderDocumentId],
      '-documentType,-id': [secondOrderDocumentId, documentId3, documentId2, documentId, documentId4],
    };
    for (const sort of ['-updatedAt,-id', 'updatedAt,id', 'title,id', '-title,-id', 'documentType,id', '-documentType,-id']) {
      const ids: string[] = []; let after: string | null = null;
      do {
        const query = new URLSearchParams({ sort, 'page[size]': '1' }); if (after !== null) query.set('page[after]', after);
        const page = await request(origin, 'GET', `/api/v2/documents?${query.toString()}`, session);
        expect(page.status).toBe(200); ids.push(...((page.body.data as JsonRecord[]).map((row) => String(row.id))));
        const metadata = page.body.page as JsonRecord; after = typeof metadata.nextCursor === 'string' ? metadata.nextCursor : null;
        if (after === null) expect(metadata).toMatchObject({ hasNext: false, nextCursor: null });
        else expect(metadata.hasNext).toBe(true);
      } while (after !== null);
      expect(ids).toHaveLength(5); expect(new Set(ids).size).toBe(5);
      expect(ids).toEqual(expectedBySort[sort]);
    }
  });

  it('lists only Documents visible in a visible order and binds pagination to that order', async () => {
    if (pool === undefined) throw new Error('Expected isolated database pool.');
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const before = await documentReadWriteCounts(pool, [organizationId, otherOrganizationId]);
    const first = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1`, session, { 'x-request-id': '00000000-0000-4000-8000-000000001a92' });
    expect(first.status).toBe(200);
    expect(first.headers.get('etag')).toBeNull();
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(first.headers.get('x-request-id')).toBe('00000000-0000-4000-8000-000000001a92');
    expect(first.body).toMatchObject({ data: [expect.objectContaining({ orderId })], page: { hasNext: true, nextCursor: expect.any(String) } });

    const nextCursor = String((first.body.page as JsonRecord).nextCursor);
    const next = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1&page[after]=${encodeURIComponent(nextCursor)}`, session);
    expect(next.status).toBe(200);
    expect((next.body.data as JsonRecord[])[0]?.id).not.toBe((first.body.data as JsonRecord[])[0]?.id);
    expect(await request(origin, 'GET', `/api/v2/orders/${secondOrderId}/documents?page[size]=1&page[after]=${encodeURIComponent(nextCursor)}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });

    const ascending = [documentId, documentId2, documentId3, documentId4];
    const descending = [...ascending].reverse();
    const expectedBySort: Record<string, string[]> = {
      '-updatedAt,-id': descending,
      'updatedAt,id': ascending,
      'title,id': ascending,
      '-title,-id': descending,
      'documentType,id': [documentId4, documentId, documentId2, documentId3],
      '-documentType,-id': [documentId3, documentId2, documentId, documentId4],
    };
    for (const sort of ['-updatedAt,-id', 'updatedAt,id', 'title,id', '-title,-id', 'documentType,id', '-documentType,-id']) {
      const ids: string[] = []; let after: string | null = null;
      do {
        const query = new URLSearchParams({ sort, 'page[size]': '1' }); if (after !== null) query.set('page[after]', after);
        const page = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?${query.toString()}`, session);
        expect(page.status).toBe(200); ids.push(...((page.body.data as JsonRecord[]).map((row) => String(row.id))));
        const metadata = page.body.page as JsonRecord; after = typeof metadata.nextCursor === 'string' ? metadata.nextCursor : null;
        if (after === null) expect(metadata).toMatchObject({ hasNext: false, nextCursor: null });
        else expect(metadata.hasNext).toBe(true);
      } while (after !== null);
      expect(ids).toEqual(expectedBySort[sort]);
      expect(new Set(ids).size).toBe(4);
    }
    const filtered = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BdocumentType%5D=PI&page%5Bsize%5D=1`, session);
    expect(filtered.body).toMatchObject({ data: [expect.objectContaining({ id: documentId4 })], page: { hasNext: false, nextCursor: null } });
    const filteredBeforePage = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BdocumentType%5D=QT&sort=title,id&page%5Bsize%5D=2`, session);
    expect((filteredBeforePage.body.data as JsonRecord[]).map((row) => row.id)).toEqual([documentId, documentId2]);
    expect(filteredBeforePage.body.page).toMatchObject({ hasNext: true, nextCursor: expect.any(String) });
    const filteredNext = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BdocumentType%5D=QT&sort=title,id&page%5Bsize%5D=2&page%5Bafter%5D=${encodeURIComponent(String((filteredBeforePage.body.page as JsonRecord).nextCursor))}`, session);
    expect((filteredNext.body.data as JsonRecord[]).map((row) => row.id)).toEqual([documentId3]);
    expect(filteredNext.body.page).toMatchObject({ hasNext: false, nextCursor: null });
    const filteredDefaultFirst = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BdocumentType%5D=QT&page%5Bsize%5D=1`, session);
    expect((filteredDefaultFirst.body.data as JsonRecord[]).map((row) => row.id)).toEqual([documentId3]);
    const filteredDefaultIds = [...(filteredDefaultFirst.body.data as JsonRecord[]).map((row) => String(row.id))];
    let filteredDefaultCursor: string | null = typeof (filteredDefaultFirst.body.page as JsonRecord).nextCursor === 'string' ? String((filteredDefaultFirst.body.page as JsonRecord).nextCursor) : null;
    while (filteredDefaultCursor !== null) {
      const page = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BdocumentType%5D=QT&page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(filteredDefaultCursor)}`, session);
      expect(page.status).toBe(200);
      filteredDefaultIds.push(...(page.body.data as JsonRecord[]).map((row) => String(row.id)));
      const pageInfo = page.body.page as JsonRecord;
      filteredDefaultCursor = typeof pageInfo.nextCursor === 'string' ? pageInfo.nextCursor : null;
      if (filteredDefaultCursor === null) expect(pageInfo).toEqual({ hasNext: false, nextCursor: null });
      else expect(pageInfo.hasNext).toBe(true);
    }
    expect(filteredDefaultIds).toEqual([documentId3, documentId2, documentId]);
    const normalizedPath = await request(origin, 'GET', `/api/v2/orders/${orderId.toUpperCase()}/documents?page[size]=1&page[after]=${encodeURIComponent(nextCursor)}`, session);
    const canonicalPath = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1&page[after]=${encodeURIComponent(nextCursor)}`, session);
    expect(normalizedPath).toMatchObject({ status: 200 });
    expect(normalizedPath.body.data).toEqual(canonicalPath.body.data);
    expect(normalizedPath.body.page).toEqual(canonicalPath.body.page);
    for (const query of [
      `filter%5BdocumentType%5D=QT&page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(nextCursor)}`,
      `sort=title,id&page%5Bsize%5D=1&page%5Bafter%5D=${encodeURIComponent(nextCursor)}`,
      `page%5Bsize%5D=2&page%5Bafter%5D=${encodeURIComponent(nextCursor)}`,
    ]) expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?${query}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
    const generalCursor = await request(origin, 'GET', '/api/v2/documents?page[size]=1', session);
    const generalAfter = String((generalCursor.body.page as JsonRecord).nextCursor);
    expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1&page[after]=${encodeURIComponent(generalAfter)}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
    expect(await request(origin, 'GET', `/api/v2/documents?page[size]=1&page[after]=${encodeURIComponent(nextCursor)}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
    expect(await request(origin, 'GET', '/api/v2/orders/not-a-uuid/documents', session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });

    const groupScoped = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, requireSession(groupViewer));
    expect((groupScoped.body.data as JsonRecord[]).map((row) => row.id).sort()).toEqual([documentId, documentId2, documentId3].sort());

    const hidden = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, requireSession(outOfScope));
    const absent = await request(origin, 'GET', '/api/v2/orders/00000000-0000-4000-8000-000000001a99/documents', session);
    expect(hidden).toMatchObject({ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } });
    expect(hidden.body).toMatchObject({
      type: absent.body.type,
      title: absent.body.title,
      status: absent.body.status,
      code: absent.body.code,
      retryable: absent.body.retryable,
    });
    expect(hidden.body.meta).toBe(absent.body.meta);
    expect(hidden.body.instance).toBe(`/api/v2/orders/${orderId}/documents`);
    expect(absent.body.instance).toBe('/api/v2/orders/00000000-0000-4000-8000-000000001a99/documents');
    expect(hidden.body.requestId).not.toBe(absent.body.requestId);
    expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, requireSession(noRead))).toMatchObject({ status: 403, body: { code: 'PERMISSION_DENIED' } });

    const afterInitialRequests = await documentReadWriteCounts(pool, [organizationId, otherOrganizationId]);
    expect(afterInitialRequests).toEqual(before);
    await recordReadonlySegment('stable-order-get-200-400-403-404', [organizationId, otherOrganizationId], before, afterInitialRequests);

    const outOfScopeSession = requireSession(outOfScope);
    const missingDocumentScope = await pool.query<{ id: string }>(`SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='DOCUMENT'`, [organizationId,outOfScopeId]);
    const missingDocumentScopeId = missingDocumentScope.rows[0]?.id;
    if (missingDocumentScopeId === undefined) throw new Error('Expected DOCUMENT scope fixture for independent grant denial.');
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='ORDER'`, [organizationId,outOfScopeId]);
    await pool.query(`DELETE FROM iam.user_data_scope WHERE organization_id=$1 AND id=$2`, [organizationId,missingDocumentScopeId]);
    await expectReadOnlySegment(pool, 'document-grant-missing-403', async () => {
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, outOfScopeSession)).toMatchObject({ status: 403, body: { code: 'PERMISSION_DENIED' } });
    });
    await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'DOCUMENT','OWN')`, [missingDocumentScopeId,organizationId,outOfScopeId]);
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='ORDER'`, [organizationId,outOfScopeId]);
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='ALL_ORG',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='DOCUMENT'`, [organizationId,outOfScopeId]);
    await expectReadOnlySegment(pool, 'parent-visible-document-scope-hidden-404', async () => {
      expect(await request(origin, 'GET', `/api/v2/documents/${documentId}`, outOfScopeSession)).toMatchObject({ status: 200, body: { id: documentId } });
      expect((await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, outOfScopeSession)).status).toBe(404);
    });
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND user_id=$2 AND resource_type='DOCUMENT'`, [organizationId,outOfScopeId]);

    const groupDocumentScope = await pool.query<{ id: string }>(`SELECT id FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='DOCUMENT'`, [organizationId,groupViewerId]);
    const groupDocumentScopeId = groupDocumentScope.rows[0]?.id;
    if (groupDocumentScopeId === undefined) throw new Error('Expected group-scoped DOCUMENT fixture.');
    await pool.query(`DELETE FROM iam.data_scope_group WHERE organization_id=$1 AND scope_id=$2`, [organizationId,groupDocumentScopeId]);
    await expectReadOnlySegment(pool, 'empty-document-group-200', async () => {
      const response = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, requireSession(groupViewer));
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
    });
    await pool.query(`INSERT INTO iam.data_scope_group (organization_id,scope_id,group_id) VALUES ($1,$2,$3)`, [organizationId,groupDocumentScopeId,groupId]);

    const orderScopeResult = await pool.query<{ id: string; scope_type: string }>(`SELECT id,scope_type FROM iam.user_data_scope WHERE organization_id=$1 AND user_id=$2 AND resource_type='ORDER'`, [organizationId,outOfScopeId]);
    const outOfScopeOrder = orderScopeResult.rows[0];
    if (outOfScopeOrder === undefined) throw new Error('Expected ORDER scope fixture.');
    await pool.query(`DELETE FROM iam.user_data_scope WHERE organization_id=$1 AND id=$2`, [organizationId,outOfScopeOrder.id]);
    await expectReadOnlySegment(pool, 'missing-order-grant-hidden-404', async () => {
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, outOfScopeSession)).toMatchObject({ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } });
    });
    await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'ORDER','GROUP_SET')`, [outOfScopeOrder.id,organizationId,outOfScopeId]);
    await expectReadOnlySegment(pool, 'empty-order-group-hidden-404', async () => {
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, outOfScopeSession)).toMatchObject({ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } });
    });
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1 WHERE organization_id=$1 AND id=$2`, [organizationId,outOfScopeOrder.id]);
    await expectReadOnlySegment(pool, 'own-hit-cross-order-exclusion-cross-organization-404-empty-200-and-invalid-400', async () => {
      expect((await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, requireSession(ownerViewer))).body.data).toHaveLength(4);
      expect((await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, session)).body.data).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: secondOrderDocumentId })]));
      expect(await request(origin, 'GET', `/api/v2/orders/${otherOrganizationOrderId}/documents`, session)).toMatchObject({ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } });
      const empty = await request(origin, 'GET', `/api/v2/orders/${emptyOrderId}/documents`, session);
      expect(empty.status).toBe(200);
      expect(empty.body).toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?filter%5BorderId%5D=${orderId}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?orderId=${orderId}`, session)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
    });
    expect(await documentReadWriteCounts(pool, [organizationId, otherOrganizationId])).toEqual(before);

    const ownerCursorPage = await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1`, requireSession(ownerViewer));
    const ownerCursor = String((ownerCursorPage.body.page as JsonRecord).nextCursor);
    const changedScope = await pool.query<{ id: string }>(`UPDATE iam.user_data_scope SET scope_type='GROUP_SET',version=version+1,updated_at=now() WHERE organization_id=$1 AND user_id=$2 AND resource_type='ORDER' RETURNING id`, [organizationId,ownerId]);
    expect(changedScope.rowCount).toBe(1);
    await pool.query(`UPDATE iam.user_account SET authz_version=authz_version+1 WHERE organization_id=$1 AND id=$2`, [organizationId,ownerId]);
    const currentAuthApp = await createApp({
      config: { nodeEnv: 'test', databaseUrl: databaseUrl!, sessionSecret: 'd'.repeat(32) },
      authenticationProvider: new ControlledAuthenticationProvider([{ username: 'documents-owner@example.test', subject: 'documents-owner', passwordHash: hashControlledPassword('documents-read-test-password') }]),
      localBusinessContract: 'JOYHO40_LOCAL',
    });
    await currentAuthApp.listen(0, '127.0.0.1');
    try {
      const currentOwnerSession = await login(await currentAuthApp.getUrl(), 'documents-owner@example.test', 'documents-read-test-password');
      const changedBefore = await documentReadWriteCounts(pool, [organizationId, otherOrganizationId]);
      expect(await request(await currentAuthApp.getUrl(), 'GET', '/api/v1/auth/sessions/current', currentOwnerSession)).toMatchObject({ status: 200 });
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents?page[size]=1&page[after]=${encodeURIComponent(ownerCursor)}`, currentOwnerSession)).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
      expect(await request(origin, 'GET', `/api/v2/orders/${orderId}/documents`, currentOwnerSession)).toMatchObject({ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } });
      const changedAfter = await documentReadWriteCounts(pool, [organizationId, otherOrganizationId]);
      expect(changedAfter).toEqual(changedBefore);
      await recordReadonlySegment('old-cursor-after-current-authz-and-parent-scope-change-400-404', [organizationId, otherOrganizationId], changedBefore, changedAfter);
    } finally { await currentAuthApp.close(); }
    await pool.query(`UPDATE iam.user_data_scope SET scope_type='OWN',version=version+1,updated_at=now() WHERE organization_id=$1 AND user_id=$2 AND resource_type='ORDER'`, [organizationId,ownerId]);
    await pool.query(`UPDATE iam.user_account SET authz_version=authz_version+1 WHERE organization_id=$1 AND id=$2`, [organizationId,ownerId]);
  });

  it('uses UTC half-open range filters and binds equivalent instants identically', async () => {
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const atStart = await request(origin, 'GET', '/api/v2/documents?filter[updatedFrom]=2026-12-13T00%3A00%3A00.123456Z', session);
    expect((atStart.body.data as JsonRecord[])).toHaveLength(4);
    const equivalent = await request(origin, 'GET', '/api/v2/documents?filter[updatedFrom]=2026-12-13T01%3A00%3A00.123456%2B01%3A00', session);
    expect((equivalent.body.data as JsonRecord[])).toHaveLength(4);
    const atExclusiveEnd = await request(origin, 'GET', '/api/v2/documents?filter[updatedTo]=2026-12-13T00%3A00%3A00.123456Z', session);
    expect((atExclusiveEnd.body.data as JsonRecord[])).toHaveLength(1);
  });

  it('applies permission and document scope before returning rows, with hidden 404 equivalence', async () => {
    const origin = requireUrl(baseUrl);
    const denied = await request(origin, 'GET', `/api/v2/documents/${documentId}`, requireSession(noRead));
    expect(denied.status).toBe(403); expect(denied.body.code).toBe('PERMISSION_DENIED');
    const hidden = await request(origin, 'GET', `/api/v2/documents/${documentId}`, requireSession(outOfScope));
    const absent = await request(origin, 'GET', '/api/v2/documents/00000000-0000-4000-8000-000000001a99', requireSession(viewer));
    expect(hidden.status).toBe(404); expect(absent.status).toBe(404);
    expect(hidden.body.code).toBe(absent.body.code);
    expect((await request(origin, 'GET', `/api/v2/documents/${otherOrganizationDocumentId}`, requireSession(viewer))).status).toBe(404);
  });

  it('rejects invalid filters and bad cursors before returning database results', async () => {
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    const invalidSort = await request(origin, 'GET', '/api/v2/documents?sort=priority', session);
    expect(invalidSort.status).toBe(400); expect(invalidSort.body.code).toBe('VALIDATION_FAILED');
    const duplicate = await request(origin, 'GET', `/api/v2/documents/${documentId}/activity?page[after]=v2.invalid.invalid`, session);
    expect(duplicate.status).toBe(400); expect(duplicate.body.code).toBe('VALIDATION_FAILED');
  });

  it('fails closed when a current version is attached to a different parent document', async () => {
    if (pool === undefined) throw new Error('Expected isolated database pool.');
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    await pool.query('UPDATE documents.document_version SET document_id=$2 WHERE organization_id=$1 AND id=$3', [organizationId,documentId2,versionId2]);
    try {
      const response = await request(origin, 'GET', `/api/v2/documents/${documentId}`, session);
      expect(response.status).toBe(500); expect(response.body.code).toBe('INTERNAL_ERROR');
    } finally {
      await pool.query('UPDATE documents.document_version SET document_id=$2 WHERE organization_id=$1 AND id=$3', [organizationId,documentId,versionId2]);
    }
  });

  it('fails closed for FAILED render rows without the required attempt and failure code', async () => {
    if (pool === undefined) throw new Error('Expected isolated database pool.');
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    await pool.query("UPDATE documents.document_version SET render_status='FAILED' WHERE organization_id=$1 AND id=$2", [organizationId,versionId2]);
    try {
      const response = await request(origin, 'GET', `/api/v2/documents/${documentId}`, session);
      expect(response.status).toBe(500); expect(response.body.code).toBe('INTERNAL_ERROR');
    } finally {
      await pool.query("UPDATE documents.document_version SET render_status='NOT_REQUESTED' WHERE organization_id=$1 AND id=$2", [organizationId,versionId2]);
    }
  });

  it('attributes file links to render attempts and fails closed for artifacts and orphan links', async () => {
    if (pool === undefined) throw new Error('Expected isolated database pool.');
    const origin = requireUrl(baseUrl); const session = requireSession(viewer);
    await pool.query(`INSERT INTO files.file_object (id,organization_id,created_by,object_key,original_name,declared_content_type,declared_size_bytes,status) VALUES ($1,$3,$4,'${'f'.repeat(40)}','linked.pdf','application/pdf',1,'AVAILABLE'),($2,$3,$4,'${'e'.repeat(40)}','orphan.pdf','application/pdf',1,'AVAILABLE')`, [linkedFileId,orphanFileId,organizationId,viewerId]);
    await pool.query(`INSERT INTO documents.render_attempt (id,organization_id,version_id,attempt_no,status,file_id,finished_at) VALUES ($1,$2,$3,1,'SUCCEEDED',$4,'2026-12-13T00:02:00Z')`, [randomUUID(),organizationId,versionId,linkedFileId]);
    await pool.query(`INSERT INTO files.file_link (id,organization_id,file_id,resource_type,resource_id,purpose,linked_by) VALUES ($1,$2,$3,'DOCUMENT',$4,'RENDERED_DOCUMENT',$5),($6,$2,$7,'DOCUMENT',$8,'ORPHANED_DOCUMENT',$5)`, [randomUUID(),organizationId,linkedFileId,documentId,viewerId,randomUUID(),orphanFileId,documentId3]);
    try {
      expect((await request(origin, 'GET', `/api/v2/documents/${documentId}`, session)).status).toBe(200);
      const page = await request(origin, 'GET', `/api/v2/documents/${documentId}/versions?page[size]=1`, session);
      const cursor = String((page.body.page as JsonRecord).nextCursor);
      expect((await request(origin, 'GET', `/api/v2/documents/${documentId}/versions?page[size]=1&page[after]=${encodeURIComponent(cursor)}`, session)).status).toBe(500);
      expect((await request(origin, 'GET', `/api/v2/documents/${documentId3}`, session)).status).toBe(500);
    } finally {
      await pool.query('DELETE FROM files.file_link WHERE organization_id=$1 AND file_id=ANY($2::uuid[])', [organizationId,[linkedFileId,orphanFileId]]);
      await pool.query('DELETE FROM documents.render_attempt WHERE organization_id=$1 AND version_id=$2', [organizationId,versionId]);
      await pool.query('DELETE FROM files.file_object WHERE organization_id=$1 AND id=ANY($2::uuid[])', [organizationId,[linkedFileId,orphanFileId]]);
    }
  });

  it('keeps Documents routes absent in the formal business profile', async () => {
    const formal = await createApp({
      config: loadRuntimeConfig({ NODE_ENV: 'test', DATABASE_URL: databaseUrl!, SESSION_SECRET: 'f'.repeat(32), V2_CURSOR_SECRET: 'legacy-short-key' }),
      authenticationProvider: new ControlledAuthenticationProvider([]), localBusinessContract: 'FORMAL_V2',
    });
    try {
      await formal.listen(0, '127.0.0.1');
      const response = await request(await formal.getUrl(), 'GET', `/api/v2/orders/${orderId}/documents`);
      expect(response.status).toBe(404);
      expect((await request(await formal.getUrl(), 'GET', '/api/v2/documents')).status).toBe(404);
    } finally { await formal.close(); }
  });
});

async function seed(pool: pg.Pool): Promise<void> {
  await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'documents-read','Documents read')`, [organizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,'documents-read-group','Documents group')`, [groupId, organizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,'documents-read-other-group','Other documents group')`, [otherGroupId, organizationId]);
  await pool.query(`INSERT INTO org.organization (id,code,name) VALUES ($1,'documents-read-other-org','Other documents tenant')`, [otherOrganizationId]);
  await pool.query(`INSERT INTO org.business_group (id,organization_id,code,name) VALUES ($1,$2,'documents-read-tenant-group','Other tenant group')`, [otherOrganizationGroupId, otherOrganizationId]);
  const users = [[viewerId,'documents-viewer','documents-viewer@example.test'],[noReadId,'documents-no-read','documents-no-read@example.test'],[outOfScopeId,'documents-out-of-scope','documents-out-of-scope@example.test'],[ownerId,'documents-owner','documents-owner@example.test'],[groupViewerId,'documents-group-viewer','documents-group-viewer@example.test']] as const;
  for (const [id, subject, username] of users) await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD',$3,$4,$3)`, [id, organizationId, subject, username]);
  await pool.query(`INSERT INTO iam.user_account (id,organization_id,provider,provider_subject,username_normalized,display_name) VALUES ($1,$2,'LOCAL_PASSWORD','documents-tenant-owner','documents-tenant-owner@example.test','Documents tenant owner')`, [otherOrganizationUserId, otherOrganizationId]);
  await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$2,'Documents customer',$3,'APPROVED')`, [customerId, organizationId, ownerId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DOC-HTTP-01',$4,$5,'USD','CONFIRMED','QUOTING',0,1)`, [orderId, organizationId, customerId, ownerId, groupId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DOC-HTTP-02',$4,$5,'USD','CONFIRMED','QUOTING',0,1)`, [secondOrderId, organizationId, customerId, ownerId, groupId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DOC-HTTP-EMPTY',$4,$5,'USD','CONFIRMED','QUOTING',0,1)`, [emptyOrderId, organizationId, customerId, ownerId, groupId]);
  await pool.query(`INSERT INTO crm.customer (id,organization_id,name,owner_user_id,status) VALUES ($1,$2,'Other tenant customer',$3,'APPROVED')`, [otherOrganizationCustomerId, otherOrganizationId, otherOrganizationUserId]);
  await pool.query(`INSERT INTO orders.order_header (id,organization_id,customer_id,order_no,owner_user_id,business_group_id,currency,status,stage,total_amount,version) VALUES ($1,$2,$3,'DOC-HTTP-OTHER',$4,$5,'USD','CONFIRMED','QUOTING',0,1)`, [otherOrganizationOrderId, otherOrganizationId, otherOrganizationCustomerId, otherOrganizationUserId, otherOrganizationGroupId]);
  const permissionId = '00000000-0000-4000-8000-000000001a40'; const roleRead = '00000000-0000-4000-8000-000000001a41'; const roleNoRead = '00000000-0000-4000-8000-000000001a42'; const roleGroupRead = '00000000-0000-4000-8000-000000001a43';
  await pool.query(`INSERT INTO iam.permission (id,code,description,is_system) VALUES ($1,'document.read','Read documents',true) ON CONFLICT (code) DO NOTHING`, [permissionId]);
  await pool.query(`INSERT INTO iam.role (id,organization_id,code,name,is_system) VALUES ($1,$3,'DOCUMENT_READ_TEST','Document read',false),($2,$3,'DOCUMENT_NO_READ_TEST','Document no read',false),($4,$3,'DOCUMENT_GROUP_READ_TEST','Document group read',false)`, [roleRead, roleNoRead, organizationId, roleGroupRead]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='document.read' ON CONFLICT DO NOTHING`, [roleRead]);
  await pool.query(`INSERT INTO iam.role_permission (role_id,permission_id) SELECT $1,id FROM iam.permission WHERE code='document.read' ON CONFLICT DO NOTHING`, [roleGroupRead]);
  const bindings = [[viewerId,roleRead],[noReadId,roleNoRead],[outOfScopeId,roleRead],[groupViewerId,roleGroupRead]] as const;
  const extraBindings = [[ownerId,roleRead]] as const;
  for (const [userId, roleId] of bindings) await pool.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4)`, [randomUUID(), organizationId, userId, roleId]);
  for (const [userId, roleId] of extraBindings) await pool.query(`INSERT INTO iam.user_role_binding (id,organization_id,user_id,role_id) VALUES ($1,$2,$3,$4)`, [randomUUID(), organizationId, userId, roleId]);
  const groupScopeId = randomUUID();
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'DOCUMENT','ALL_ORG'),($4,$2,$5,'DOCUMENT','ALL_ORG'),($6,$2,$7,'DOCUMENT','OWN'),($8,$2,$9,'DOCUMENT','GROUP_SET')`, [randomUUID(),organizationId,viewerId,randomUUID(),noReadId,randomUUID(),outOfScopeId,groupScopeId,groupViewerId]);
  await pool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1,$2,$3)`, [groupScopeId,organizationId,groupId]);
  const orderGroupScopeId = randomUUID();
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'ORDER','ALL_ORG'),($4,$2,$5,'ORDER','ALL_ORG'),($6,$2,$7,'ORDER','OWN'),($8,$2,$9,'ORDER','GROUP_SET')`, [randomUUID(),organizationId,viewerId,randomUUID(),noReadId,randomUUID(),outOfScopeId,orderGroupScopeId,groupViewerId]);
  await pool.query(`INSERT INTO iam.data_scope_group (scope_id,organization_id,group_id) VALUES ($1,$2,$3)`, [orderGroupScopeId,organizationId,groupId]);
  await pool.query(`INSERT INTO iam.user_data_scope (id,organization_id,user_id,resource_type,scope_type) VALUES ($1,$2,$3,'DOCUMENT','OWN'),($4,$2,$3,'ORDER','OWN')`, [randomUUID(),organizationId,ownerId,randomUUID()]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-TEST-01',2,$6,$6)`, [documentId,organizationId,orderId,ownerId,groupId,viewerId]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-TEST-02',1,$6,$6),($7,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-TEST-03',1,$6,$6)`, [documentId2,organizationId,orderId,ownerId,groupId,viewerId,documentId3]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'PI','REVIEW_PENDING',$4,$5,NULL,'PI-TEST-04',1,$6,$6)`, [documentId4,organizationId,orderId,ownerId,otherGroupId,viewerId]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-TEST-05',1,$6,$6)`, [secondOrderDocumentId,organizationId,secondOrderId,ownerId,otherGroupId,viewerId]);
  await pool.query(`INSERT INTO documents.document (id,organization_id,order_id,document_type,status,owner_user_id,owner_group_id,current_version_id,document_number,version,created_by,updated_by) VALUES ($1,$2,$3,'QT','REVIEW_PENDING',$4,$5,NULL,'QT-OTHER-01',1,$4,$4)`, [otherOrganizationDocumentId,otherOrganizationId,otherOrganizationOrderId,otherOrganizationUserId,otherOrganizationGroupId]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6)`, [versionId,organizationId,documentId,JSON.stringify({ title: 'Synthetic quotation', privateValue: 'must not leak' }),'a'.repeat(64),viewerId]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by,created_at) VALUES ($1,$2,$3,2,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6,'2026-12-13T00:01:00Z'),($7,$2,$8,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6,'2026-12-13T00:00:00Z'),($9,$2,$10,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6,'2026-12-13T00:00:00Z')`, [versionId2,organizationId,documentId,JSON.stringify({ title: 'Synthetic quotation', privateValue: 'must not leak' }),'b'.repeat(64),ownerId, '00000000-0000-4000-8000-000000001a35',documentId2,'00000000-0000-4000-8000-000000001a36',documentId3]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,documentId,versionId2]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,documentId2,'00000000-0000-4000-8000-000000001a35']);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,documentId3,'00000000-0000-4000-8000-000000001a36']);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,'REVIEW_PENDING','PI',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6)`, [versionId4,organizationId,documentId4,JSON.stringify({ title: 'Synthetic quotation' }),'c'.repeat(64),viewerId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,documentId4,versionId4]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6)`, [secondOrderVersionId,organizationId,secondOrderDocumentId,JSON.stringify({ title: 'Second order quotation' }),'e'.repeat(64),viewerId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [organizationId,secondOrderDocumentId,secondOrderVersionId]);
  await pool.query(`INSERT INTO documents.document_version (id,organization_id,document_id,version_no,status,template_key,template_version,schema_version,snapshot,content_hash,render_status,created_by) VALUES ($1,$2,$3,1,'REVIEW_PENDING','QT',1,1,$4::jsonb,$5,'NOT_REQUESTED',$6)`, [otherOrganizationVersionId,otherOrganizationId,otherOrganizationDocumentId,JSON.stringify({ title: 'Other tenant quotation' }),'d'.repeat(64),otherOrganizationUserId]);
  await pool.query(`UPDATE documents.document SET current_version_id=$3 WHERE organization_id=$1 AND id=$2`, [otherOrganizationId,otherOrganizationDocumentId,otherOrganizationVersionId]);
  await pool.query(`INSERT INTO documents.document_transition (id,organization_id,document_id,version_id,from_status,to_status,command,actor_user_id,request_id,reason,created_at) VALUES ($1,$2,$3,$4,'DRAFT','REVIEW_PENDING','DOCUMENT_SUBMITTED',$5,$6,'Submitted for review','2026-12-13T00:00:00Z')`, [randomUUID(),organizationId,documentId,versionId,viewerId,'00000000-0000-4000-8000-000000001a90']);
  await pool.query(`INSERT INTO documents.document_transition (id,organization_id,document_id,version_id,from_status,to_status,command,actor_user_id,request_id,reason,created_at) VALUES ($1,$2,$3,$4,'DRAFT','REVIEW_PENDING','DOCUMENT_REVIEWED',$5,$6,'Reviewed','2026-12-13T00:00:00Z')`, [randomUUID(),organizationId,documentId,versionId2,ownerId,'00000000-0000-4000-8000-000000001a91']);
  await pool.query(`INSERT INTO documents.document_relation (id,organization_id,from_document_id,to_document_id,relation_type,created_by) VALUES ($1,$2,$3,$4,'REFERENCES',$5)`, [randomUUID(),organizationId,documentId,documentId2,viewerId]);
  await pool.query(`INSERT INTO documents.document_relation (id,organization_id,from_document_id,to_document_id,relation_type,created_by) VALUES ($1,$2,$3,$4,'REFERENCES',$5)`, [randomUUID(),organizationId,documentId,documentId4,viewerId]);
  await pool.query(`UPDATE documents.document SET updated_at='2026-12-13T00:00:00.123456Z' WHERE organization_id=$1 AND id=ANY($2::uuid[])`, [organizationId,[documentId,documentId2,documentId3,documentId4]]);
  await pool.query(`UPDATE documents.document SET updated_at='2026-12-12T00:00:00Z' WHERE organization_id=$1 AND id=$2`, [organizationId,secondOrderDocumentId]);
}

async function documentReadWriteCounts(pool: pg.Pool, organizationIds: string[] = [organizationId]): Promise<Record<string, { count: number; digest: string }>> {
  const tables = [
    ['documents', 'documents.document'], ['versions', 'documents.document_version'], ['relations', 'documents.document_relation'],
    ['transitions', 'documents.document_transition'], ['orders', 'orders.order_header'], ['audit', 'audit.audit_event'],
    ['outbox', 'integration.outbox_event'], ['idempotency', 'integration.idempotency_record'],
  ] as const;
  const snapshot: Record<string, { count: number; digest: string }> = {};
  for (const [name, table] of tables) {
    const result = await pool.query<{ count: number; row_content: string }>(
      `SELECT count(*)::int AS count, COALESCE(string_agg(row_json::text, E'\\n' ORDER BY row_json::text),'') AS row_content
         FROM (SELECT to_jsonb(t) AS row_json FROM ${table} t WHERE organization_id=ANY($1::uuid[])) AS rows`,
      [organizationIds],
    );
    const row = result.rows[0];
    if (row === undefined) throw new Error(`Expected ${name} read-only row snapshot.`);
    snapshot[name] = { count: row.count, digest: createHash('sha256').update(row.row_content).digest('hex') };
  }
  return snapshot;
}

async function expectReadOnlySegment(pool: pg.Pool, label: string, action: () => Promise<void>): Promise<void> {
  const organizations = [organizationId, otherOrganizationId];
  const before = await documentReadWriteCounts(pool, organizations);
  await action();
  const after = await documentReadWriteCounts(pool, organizations);
  expect(after, `${label} changed business rows`).toEqual(before);
  await recordReadonlySegment(label, organizations, before, after);
}

async function recordReadonlySegment(label: string, organizations: string[], before: Record<string, { count: number; digest: string }>, after: Record<string, { count: number; digest: string }>): Promise<void> {
  const record = { label, organizations, before, after };
  const line = `DOCUMENTS_READONLY_SEGMENT ${JSON.stringify(record)}`;
  console.info(line);
  const tempDirectory = process.env.TMPDIR;
  if (process.env.INTEGRATION_ISOLATED_DATABASE === 'joyho156_documents_164' && tempDirectory !== undefined && basename(tempDirectory) === 'tmp' && basename(dirname(tempDirectory)).startsWith('attempt.')) {
    await appendFile(join(dirname(tempDirectory), 'readonly-ledger.jsonl'), `${line}\n`, { encoding: 'utf8', mode: 0o600 });
  }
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
