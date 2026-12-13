import { SessionEpochChangedError } from './session-runtime';
import type { ApiRequest, HttpResponse, SessionIdentity, SessionSnapshot, SessionUser } from './types';
import {
  createDocumentReadApi,
  type DocumentPageV2,
} from './document-read-api';

const user: SessionUser = { id: 'reader-1', organizationId: 'org-1', displayName: 'Reader' };

function identity(capabilities: readonly string[], authzVersion = 1): SessionIdentity {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId: user.organizationId },
    authzVersion,
    serverSessionEpoch: authzVersion,
  };
}

function snapshot(capabilities: readonly string[], epoch = 1): SessionSnapshot {
  return { status: 'authenticated', epoch, user, identity: identity(capabilities, epoch) };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('DocumentReadApi', () => {
  it('builds only the four signed read operations with their scoped paths and pagination', async () => {
    const requests: ApiRequest[] = [];
    const runtime = {
      snapshot: snapshot(['document.read']),
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    };
    const api = createDocumentReadApi(runtime);

    await api.listDocuments({
      'page[size]': 20,
      'page[after]': 'opaque-list-cursor',
      'filter[documentType]': ['QT'],
      sort: '-updatedAt,-id',
    });
    await api.getDocument('00000000-0000-4000-8000-000000000001');
    await api.listDocumentVersions('00000000-0000-4000-8000-000000000001', {
      'page[size]': 20,
      'page[after]': 'opaque-version-cursor',
      sort: '-versionNo,-id',
    });
    await api.listDocumentActivity({
      id: '00000000-0000-4000-8000-000000000001',
      capabilities: ['document.readActivity'],
    }, {
      'page[size]': 20,
      'page[after]': 'opaque-activity-cursor',
      sort: '-occurredAt,-id',
    });

    expect(requests.map(({ operationId, method, href }) => ({
      operationId,
      method,
      path: new URL(href, 'http://localhost').pathname,
    }))).toEqual([
      { operationId: 'listDocumentsV2', method: 'GET', path: '/api/v2/documents' },
      { operationId: 'getDocumentV2', method: 'GET', path: '/api/v2/documents/00000000-0000-4000-8000-000000000001' },
      { operationId: 'listDocumentVersionsV2', method: 'GET', path: '/api/v2/documents/00000000-0000-4000-8000-000000000001/versions' },
      { operationId: 'listDocumentActivityV2', method: 'GET', path: '/api/v2/documents/00000000-0000-4000-8000-000000000001/activity' },
    ]);
    expect([...new URL(requests[0]!.href, 'http://localhost').searchParams.entries()].sort()).toEqual([
      ['filter[documentType]', 'QT'], ['page[after]', 'opaque-list-cursor'], ['page[size]', '20'], ['sort', '-updatedAt,-id'],
    ].sort());
    expect([...new URL(requests[2]!.href, 'http://localhost').searchParams.entries()].sort()).toEqual([
      ['page[after]', 'opaque-version-cursor'], ['page[size]', '20'], ['sort', '-versionNo,-id'],
    ].sort());
    expect([...new URL(requests[3]!.href, 'http://localhost').searchParams.entries()].sort()).toEqual([
      ['page[after]', 'opaque-activity-cursor'], ['page[size]', '20'], ['sort', '-occurredAt,-id'],
    ].sort());
    expect(requests.every((request) => request.apiVersion === 'v2' && request.requiresCsrf === false)).toBe(true);
  });

  it('requires session document.read and gates activity by the returned document capability', async () => {
    const requests: ApiRequest[] = [];
    const runtime = {
      snapshot: snapshot(['delivery.read']),
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    };
    const api = createDocumentReadApi(runtime);
    await expect(api.listDocuments()).rejects.toBeInstanceOf(SessionEpochChangedError);
    await expect(api.getDocument('document-1')).rejects.toBeInstanceOf(SessionEpochChangedError);
    await expect(api.listDocumentVersions('document-1')).rejects.toBeInstanceOf(SessionEpochChangedError);
    await expect(api.listDocumentActivity({ id: 'document-1', capabilities: ['document.readActivity'] }))
      .rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(requests).toHaveLength(0);

    runtime.snapshot = snapshot(['document.read']);
    await api.listDocuments();
    await expect(api.listDocumentActivity({ id: 'document-1', capabilities: [] }))
      .rejects.toBeInstanceOf(SessionEpochChangedError);
    await api.listDocumentActivity({ id: 'document-1', capabilities: ['document.readActivity'] });
    expect(requests).toHaveLength(2);
    expect(requests[0]?.operationId).toBe('listDocumentsV2');
    expect(requests[1]?.operationId).toBe('listDocumentActivityV2');
  });

  it('rejects a response that arrives after document read access changes', async () => {
    const pending = deferred<HttpResponse<DocumentPageV2>>();
    const runtime: {
      snapshot: SessionSnapshot;
      request<T>(request: ApiRequest): Promise<HttpResponse<T>>;
    } = {
      snapshot: snapshot(['document.read']),
      async request<T>(): Promise<HttpResponse<T>> {
        return pending.promise as Promise<HttpResponse<T>>;
      },
    };
    const request = createDocumentReadApi(runtime).listDocuments();
    runtime.snapshot = snapshot([], 2);
    pending.resolve({ status: 200, data: {} as DocumentPageV2, headers: {} });

    await expect(request).rejects.toBeInstanceOf(SessionEpochChangedError);
  });

});
