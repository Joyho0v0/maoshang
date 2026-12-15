import { describe, expect, it, vi } from 'vitest';
import { DocumentsReadService, makeDocumentCursor, verifyDocumentCursor } from '../../../apps/api/src/modules/documents/application/documents-read.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const principal: AuthorizationPrincipal = {
  userId: '00000000-0000-4000-8000-000000000001', organizationId: '00000000-0000-4000-8000-000000000002',
  status: 'ACTIVE', permissions: new Set(['document.read']),
  scopes: new Map([['DOCUMENT', { resourceType: 'DOCUMENT', scopeType: 'ALL_ORG', groupIds: [] }]]), authzVersion: 3, sessionEpoch: 1,
};
const store = () => ({ list: vi.fn(), get: vi.fn(), versions: vi.fn(), activity: vi.fn() });
const cursorSecret = 'documents-test-signing-secret-32-bytes';

describe('DocumentsReadService', () => {
  it('binds a list cursor to the normalized operation and authorization context', () => {
    const cursor = makeDocumentCursor(principal, 'listDocumentsV2', 'DOCUMENTS', '-updatedAt,-id', {}, 20, { value: '2026-12-01T00:00:00.000Z', id: principal.userId }, 'test-secret');
    expect(verifyDocumentCursor(cursor, principal, 'listDocumentsV2', 'DOCUMENTS', '-updatedAt,-id', {}, 20, 'test-secret'))
      .toEqual({ value: '2026-12-01T00:00:00.000Z', id: principal.userId });
    expect(() => verifyDocumentCursor(cursor, principal, 'listDocumentVersionsV2', 'DOCUMENTS', '-updatedAt,-id', {}, 20, 'test-secret')).toThrow();
    expect(() => verifyDocumentCursor(cursor, { ...principal, userId: '00000000-0000-4000-8000-000000000099' }, 'listDocumentsV2', 'DOCUMENTS', '-updatedAt,-id', {}, 20, 'test-secret')).toThrow();
  });

  it('rejects an unsupported list sort before reaching persistence', async () => {
    const persistence = store();
    const service = new DocumentsReadService(persistence, cursorSecret);
    await expect(service.list(principal, { sort: 'priority' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(persistence.list).not.toHaveBeenCalled();
  });

  it('accepts the six frozen document list sort values', async () => {
    for (const sort of ['-updatedAt,-id', 'updatedAt,id', 'title,id', '-title,-id', 'documentType,id', '-documentType,-id']) {
      const persistence = store();
      persistence.list.mockResolvedValue({ data: [], page: { hasNext: false, nextCursor: null } });
      const service = new DocumentsReadService(persistence, cursorSecret);
      await expect(service.list(principal, { sort })).resolves.toMatchObject({ data: [] });
      expect(persistence.list).toHaveBeenCalledOnce();
    }
  });

  it('uses the approved document read permission for activity access', async () => {
    const persistence = store();
    persistence.activity.mockResolvedValue({ data: [], page: { hasNext: false, nextCursor: null } });
    const service = new DocumentsReadService(persistence, cursorSecret);
    await expect(service.activity(principal, principal.userId, {})).resolves.toMatchObject({ data: [] });
    expect(persistence.activity).toHaveBeenCalledOnce();
  });

  it('normalizes equivalent UTC filter instants without dropping microseconds', async () => {
    const persistence = store();
    persistence.list.mockResolvedValue({ data: [], page: { hasNext: false, nextCursor: null } });
    const service = new DocumentsReadService(persistence, cursorSecret);
    await service.list(principal, { updatedFrom: '2026-12-01T01:00:00.123456+01:00' });
    expect(persistence.list).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ updatedFrom: '2026-12-01T00:00:00.123456Z' }), 'listDocumentsV2', expect.objectContaining({ updatedFrom: '2026-12-01T00:00:00.123456Z' }));
  });

  it('returns hidden 404 when a scoped document has no version history parent', async () => {
    const persistence = store();
    persistence.versions.mockResolvedValue(undefined);
    const service = new DocumentsReadService(persistence, cursorSecret);
    await expect(service.versions(principal, principal.userId, {})).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
  });
});
