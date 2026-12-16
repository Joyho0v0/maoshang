import { flushPromises, mount } from '@vue/test-utils';
import { focusManager, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createDocumentReadApi, DOCUMENT_READ_API_KEY } from '../core/document-read-api';
import { SessionRuntime } from '../core/session-runtime';
import { createStage9ReviewAdapter } from '../core/stage9-review-adapter';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

type DocumentV2 = components['schemas']['DocumentV2'];
type VersionV2 = components['schemas']['DocumentVersionV2'];
type ActivityV2 = components['schemas']['ActivityItemV2'];

const DOCUMENT_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_CURSOR = 'v2.dmVyc2lvbg.c2lnbmF0dXJl';
const ACTIVITY_CURSOR = 'v2.YWN0aXZpdHk.c2lnbmF0dXJl';
const user: SessionUser = { id: 'document-reader', organizationId: 'document-org', displayName: 'Document reader' };

const currentVersion: VersionV2 = {
  id: '44444444-4444-4444-8444-444444444444',
  documentId: DOCUMENT_ID,
  versionNo: 1,
  status: 'DRAFT',
  title: 'Current quotation version',
  snapshotHash: 'a'.repeat(64),
  render: { status: 'NOT_REQUESTED', attemptNo: 0, file: null, failureCode: null },
  reviewOutcome: null,
  createdAt: '2026-11-21T00:00:00Z',
  createdBy: { visibility: 'REDACTED', id: null, label: null },
};

const document: DocumentV2 = {
  id: DOCUMENT_ID,
  organizationId: '22222222-2222-4222-8222-222222222222',
  orderId: '33333333-3333-4333-8333-333333333333',
  documentType: 'QT',
  status: 'DRAFT',
  number: null,
  title: 'Scoped quotation',
  owner: null,
  currentVersion,
  render: { status: 'NOT_REQUESTED', attemptNo: 0, file: null, failureCode: null },
  relations: [],
  capabilities: ['document.readActivity'],
  allowedTransitions: [],
  audit: {
    createdBy: { visibility: 'REDACTED', id: null, label: null },
    createdAt: '2026-11-21T00:00:00Z',
    updatedBy: { visibility: 'REDACTED', id: null, label: null },
    updatedAt: '2026-11-21T00:00:00Z',
  },
  version: 1,
};

const secondVersion: VersionV2 = {
  ...currentVersion,
  id: '55555555-5555-4555-8555-555555555555',
  versionNo: 2,
  title: 'Second quotation version',
  createdBy: { visibility: 'VISIBLE', id: '66666666-6666-4666-8666-666666666666', label: 'Visible author' },
};

const firstActivity: ActivityV2 = {
  id: '77777777-7777-4777-8777-777777777777',
  action: 'DOCUMENT_CREATED',
  actor: { visibility: 'REDACTED', id: null, label: null },
  reason: null,
  note: null,
  occurredAt: '2026-11-21T01:00:00Z',
  requestId: '88888888-8888-4888-8888-888888888888',
};

const secondActivity: ActivityV2 = {
  ...firstActivity,
  id: '99999999-9999-4999-8999-999999999999',
  action: 'DOCUMENT_UPDATED',
  actor: { visibility: 'VISIBLE', id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', label: 'Visible actor' },
  occurredAt: '2026-11-21T02:00:00Z',
};

function createRuntime(fetchImpl: typeof globalThis.fetch, capabilities: readonly string[] = ['document.read', 'document.readActivity']) {
  const identity: SessionIdentity = {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId: user.organizationId },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
  const stage9 = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity, csrfToken: 'csrf-test' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
    request: (request, signal) => stage9.request(request, signal),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity, user);
  return runtime;
}

async function mountDocumentDetail(runtime: SessionRuntime, documentId = DOCUMENT_ID) {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_STAGE9_MODE', 'api');
  const router = createAppRouter(createMemoryHistory(), runtime);
  await router.push(`/documents/${documentId}?returnTo=%2Fdocuments%3Fsort%3Dtitle%252Cid`);
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    attachTo: globalThis.document.body,
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: { 'session-runtime': runtime, [DOCUMENT_READ_API_KEY]: createDocumentReadApi(runtime) },
    },
  });
  return { wrapper, router };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': '00000000-0000-4000-8000-000000000951',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function page<T>(data: readonly T[], nextCursor: string | null = null, hasNext = false) {
  return { data, page: { nextCursor, hasNext } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('DocumentDetailRoute', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
    vi.unstubAllEnvs();
  });

  it('paginates version and activity collections independently and keeps redacted identity hidden', async () => {
    const calls: Array<{ url: URL; init?: RequestInit }> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), window.location.origin);
      calls.push({ url, ...(init === undefined ? {} : { init }) });
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) return jsonResponse(document, 200, { ETag: '"v1"' });
      if (url.pathname.endsWith('/versions')) {
        return url.searchParams.get('page[after]') === VERSION_CURSOR
          ? jsonResponse(page([secondVersion]))
          : jsonResponse(page([currentVersion], VERSION_CURSOR, true));
      }
      if (url.pathname.endsWith('/activity')) {
        return url.searchParams.get('page[after]') === ACTIVITY_CURSOR
          ? jsonResponse(page([secondActivity]))
          : jsonResponse(page([firstActivity], ACTIVITY_CURSOR, true));
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper } = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      expect(wrapper.text()).toContain('DOCUMENT_CREATED');
      expect(wrapper.text()).toContain('不可见的操作人');
      expect(wrapper.text()).not.toContain('88888888-8888-4888-8888-888888888888');

      await wrapper.get('button[aria-label="下一页历史版本"]').trigger('click');
      await vi.waitFor(() => expect(calls.filter(({ url }) => url.pathname.endsWith('/versions'))).toHaveLength(2));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Second quotation version'));
      await wrapper.get('button[aria-label="下一页文档活动"]').trigger('click');
      await vi.waitFor(() => expect(calls.filter(({ url }) => url.pathname.endsWith('/activity'))).toHaveLength(2));
      await vi.waitFor(() => expect(wrapper.text()).toContain('DOCUMENT_UPDATED'));

      const versionCalls = calls.filter(({ url }) => url.pathname.endsWith('/versions'));
      const activityCalls = calls.filter(({ url }) => url.pathname.endsWith('/activity'));
      expect(versionCalls[0]?.url.searchParams.has('page[after]')).toBe(false);
      expect(versionCalls[1]?.url.searchParams.get('page[after]')).toBe(VERSION_CURSOR);
      expect(activityCalls[0]?.url.searchParams.has('page[after]')).toBe(false);
      expect(activityCalls[1]?.url.searchParams.get('page[after]')).toBe(ACTIVITY_CURSOR);
      expect(calls.every(({ init }) => init?.method === 'GET' && init.credentials === 'include')).toBe(true);

      await wrapper.get('button[aria-label="上一页历史版本"]').trigger('click');
      await flushPromises();
      expect(wrapper.text()).not.toContain('Second quotation version');
      expect(wrapper.text()).toContain('DOCUMENT_UPDATED');
      await wrapper.get('button[aria-label="上一页文档活动"]').trigger('click');
      await flushPromises();
      expect(wrapper.text()).toContain('Current quotation version');
      expect(wrapper.text()).not.toContain('DOCUMENT_UPDATED');
    } finally {
      wrapper.unmount();
    }
  });

  it('preserves both child page histories when a focus refresh only changes the document title', async () => {
    const calls: URL[] = [];
    let detailReads = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) {
        detailReads += 1;
        return jsonResponse({ ...document, title: detailReads === 1 ? document.title : 'Refreshed quotation title' }, 200, {
          ETag: detailReads === 1 ? '"v1"' : '"v2"',
        });
      }
      if (url.pathname.endsWith('/versions')) {
        return url.searchParams.get('page[after]') === VERSION_CURSOR
          ? jsonResponse(page([secondVersion]))
          : jsonResponse(page([currentVersion], VERSION_CURSOR, true));
      }
      if (url.pathname.endsWith('/activity')) {
        return url.searchParams.get('page[after]') === ACTIVITY_CURSOR
          ? jsonResponse(page([secondActivity]))
          : jsonResponse(page([firstActivity], ACTIVITY_CURSOR, true));
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper } = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      await wrapper.get('button[aria-label="下一页历史版本"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('Second quotation version'));
      await wrapper.get('button[aria-label="下一页文档活动"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('DOCUMENT_UPDATED'));

      const versionReadsBeforeFocus = calls.filter((url) => url.pathname.endsWith('/versions')).length;
      const activityReadsBeforeFocus = calls.filter((url) => url.pathname.endsWith('/activity')).length;
      focusManager.setFocused(false);
      focusManager.setFocused(true);

      await vi.waitFor(() => expect(detailReads).toBe(2));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Refreshed quotation title'));
      await vi.waitFor(() => expect(runtime.queryClient.isFetching()).toBe(0));

      expect(wrapper.text()).toContain('Second quotation version');
      expect(wrapper.text()).toContain('DOCUMENT_UPDATED');
      expect(wrapper.get('button[aria-label="上一页历史版本"]').attributes('disabled')).toBeUndefined();
      expect(wrapper.get('button[aria-label="上一页文档活动"]').attributes('disabled')).toBeUndefined();
      const refreshedVersionReads = calls.filter((url) => url.pathname.endsWith('/versions')).slice(versionReadsBeforeFocus);
      const refreshedActivityReads = calls.filter((url) => url.pathname.endsWith('/activity')).slice(activityReadsBeforeFocus);
      expect(refreshedVersionReads.at(-1)?.searchParams.get('page[after]')).toBe(VERSION_CURSOR);
      expect(refreshedActivityReads.at(-1)?.searchParams.get('page[after]')).toBe(ACTIVITY_CURSOR);
    } finally {
      wrapper.unmount();
    }
  });

  it('clears and hides activity when a focus refresh revokes the document activity capability', async () => {
    const calls: URL[] = [];
    let detailReads = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) {
        detailReads += 1;
        return jsonResponse(detailReads === 1 ? document : { ...document, capabilities: [] }, 200, {
          ETag: detailReads === 1 ? '"v1"' : '"v2"',
        });
      }
      if (url.pathname.endsWith('/versions')) {
        return url.searchParams.get('page[after]') === VERSION_CURSOR
          ? jsonResponse(page([secondVersion]))
          : jsonResponse(page([currentVersion], VERSION_CURSOR, true));
      }
      if (url.pathname.endsWith('/activity')) {
        return url.searchParams.get('page[after]') === ACTIVITY_CURSOR
          ? jsonResponse(page([secondActivity]))
          : jsonResponse(page([firstActivity], ACTIVITY_CURSOR, true));
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper } = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      await wrapper.get('button[aria-label="下一页历史版本"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('Second quotation version'));
      await wrapper.get('button[aria-label="下一页文档活动"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('DOCUMENT_UPDATED'));

      focusManager.setFocused(false);
      focusManager.setFocused(true);

      await vi.waitFor(() => expect(detailReads).toBe(2));
      await vi.waitFor(() => expect(wrapper.find('[aria-label="文档活动分页"]').exists()).toBe(false));
      await vi.waitFor(() => expect(runtime.queryClient.isFetching()).toBe(0));

      expect(wrapper.text()).toContain('Second quotation version');
      expect(wrapper.get('button[aria-label="上一页历史版本"]').attributes('disabled')).toBeUndefined();
      expect(wrapper.find('[aria-labelledby="document-status-timeline-heading"]').exists()).toBe(false);
      expect(wrapper.text()).not.toContain('DOCUMENT_CREATED');
      expect(wrapper.text()).not.toContain('DOCUMENT_UPDATED');
      const activityReadsAfterRevoke = calls.filter((url) => url.pathname.endsWith('/activity')).length;
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(detailReads).toBe(3));
      await vi.waitFor(() => expect(runtime.queryClient.isFetching()).toBe(0));
      expect(calls.filter((url) => url.pathname.endsWith('/activity'))).toHaveLength(activityReadsAfterRevoke);
    } finally {
      wrapper.unmount();
    }
  });

  it('does not request activity when the detail omits document.readActivity and sends no request without document.read', async () => {
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) {
        return jsonResponse({ ...document, capabilities: [] }, 200, { ETag: '"v1"' });
      }
      if (url.pathname.endsWith('/versions')) return jsonResponse(page([currentVersion]));
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl);
    const mounted = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(mounted.wrapper.text()).toContain('Current quotation version'));
      expect(calls.map((url) => url.pathname)).toEqual([
        `/api/v2/documents/${DOCUMENT_ID}`,
        `/api/v2/documents/${DOCUMENT_ID}/versions`,
      ]);
      expect(mounted.wrapper.find('[aria-label="文档活动分页"]').exists()).toBe(false);
      expect(mounted.wrapper.find('[aria-labelledby="document-status-timeline-heading"]').exists()).toBe(false);
    } finally {
      mounted.wrapper.unmount();
    }

    const deniedCalls: URL[] = [];
    const deniedRuntime = createRuntime(async (input) => {
      deniedCalls.push(new URL(String(input), window.location.origin));
      throw new Error('No request should be sent');
    }, ['delivery.read']);
    const denied = await mountDocumentDetail(deniedRuntime);
    try {
      expect(denied.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
      await flushPromises();
      expect(deniedCalls).toHaveLength(0);
    } finally {
      denied.wrapper.unmount();
    }
  });

  it('recognizes the signed Problem400 cursor violation and reloads the first version page without the cursor', async () => {
    const invalidCursor = 'v2.aW52YWxpZA.c2lnbmF0dXJl';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) return jsonResponse(document, 200, { ETag: '"v1"' });
      if (url.pathname.endsWith('/versions') && url.searchParams.get('page[after]') === invalidCursor) {
        return jsonResponse({
          type: 'urn:autoflow:problem:validation-failed',
          title: 'Invalid cursor',
          status: 400,
          code: 'VALIDATION_FAILED',
          requestId: '00000000-0000-4000-8000-000000000952',
          retryable: false,
          meta: {
            kind: 'VALIDATION',
            violations: [{ field: 'page[after]', code: 'INVALID_CURSOR', message: 'The cursor is no longer valid.' }],
          },
        }, 400, {
          'Content-Type': 'application/problem+json',
          'X-Request-ID': '00000000-0000-4000-8000-000000000952',
        });
      }
      if (url.pathname.endsWith('/versions')) return jsonResponse(page([currentVersion], invalidCursor, true));
      if (url.pathname.endsWith('/activity')) return jsonResponse(page([firstActivity]));
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl);
    const { wrapper } = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      await wrapper.get('button[aria-label="下一页历史版本"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('分页标记已失效'));
      expect(wrapper.text()).not.toContain('DOCUMENT_CREATED');
      await wrapper.get('button[aria-label="返回历史版本首页"]').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      await vi.waitFor(() => expect(calls.filter((url) => url.pathname.endsWith('/versions'))).toHaveLength(3));

      const versionCalls = calls.filter((url) => url.pathname.endsWith('/versions'));
      expect(versionCalls.map((url) => url.searchParams.get('page[after]'))).toEqual([null, invalidCursor, null]);
      expect(wrapper.get('button[aria-label="上一页历史版本"]').attributes('disabled')).toBeDefined();
      expect(wrapper.text()).toContain('DOCUMENT_CREATED');
    } finally {
      wrapper.unmount();
    }
  });

  it('discards late activity when navigation changes the document identity', async () => {
    const secondDocumentId = '12121212-1212-4121-8121-121212121212';
    const secondDocument: DocumentV2 = {
      ...document,
      id: secondDocumentId,
      title: 'Other document',
      currentVersion: { ...currentVersion, documentId: secondDocumentId },
      capabilities: [],
    };
    const pendingActivity = deferred<Response>();
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) return jsonResponse(document, 200, { ETag: '"v1"' });
      if (url.pathname === `/api/v2/documents/${secondDocumentId}`) return jsonResponse(secondDocument, 200, { ETag: '"v2"' });
      if (url.pathname.endsWith('/versions')) return jsonResponse(page([currentVersion]));
      if (url.pathname.endsWith('/activity')) return pendingActivity.promise;
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const mounted = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(calls.some((url) => url.pathname.endsWith('/activity'))).toBe(true));
      await mounted.router.push(`/documents/${secondDocumentId}?returnTo=%2Fdocuments`);
      await vi.waitFor(() => expect(mounted.wrapper.text()).toContain('Other document'));
      pendingActivity.resolve(jsonResponse(page([firstActivity])));
      await flushPromises();

      expect(mounted.wrapper.text()).not.toContain('DOCUMENT_CREATED');
      expect(mounted.wrapper.find('[aria-label="文档活动分页"]').exists()).toBe(false);
      expect(calls.filter((url) => url.pathname.endsWith('/activity'))).toHaveLength(1);
    } finally {
      mounted.wrapper.unmount();
    }
  });

  it('clears prior scoped content and discards a late page after scope changes', async () => {
    const calls: URL[] = [];
    const pendingVersion = deferred<Response>();
    let holdNextVersion = false;
    const nextScopeDocument = { ...document, title: 'Other scoped quotation' };
    const nextScopeActivity = { ...firstActivity, action: 'DOCUMENT_REVIEWED' };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === `/api/v2/documents/${DOCUMENT_ID}`) {
        const initial = calls.filter(({ pathname }) => pathname === `/api/v2/documents/${DOCUMENT_ID}`).length === 1;
        return jsonResponse(initial ? document : nextScopeDocument, 200, { ETag: initial ? '"v1"' : '"v2"' });
      }
      if (url.pathname.endsWith('/versions')) {
        if (url.searchParams.get('page[after]') === VERSION_CURSOR && holdNextVersion) return pendingVersion.promise;
        return jsonResponse(page([currentVersion], VERSION_CURSOR, true));
      }
      if (url.pathname.endsWith('/activity')) {
        const activityRequestCount = calls.filter(({ pathname }) => pathname.endsWith('/activity')).length;
        return jsonResponse(page([activityRequestCount === 1 ? firstActivity : nextScopeActivity]));
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl);
    const { wrapper } = await mountDocumentDetail(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('DOCUMENT_CREATED'));
      holdNextVersion = true;
      await wrapper.get('button[aria-label="下一页历史版本"]').trigger('click');
      await vi.waitFor(() => expect(calls.some((url) => url.pathname.endsWith('/versions')
        && url.searchParams.get('page[after]') === VERSION_CURSOR)).toBe(true));
      await vi.waitFor(() => expect(calls.filter((url) => url.pathname.endsWith('/versions'))).toHaveLength(2));

      runtime.observeIdentity({
        userId: user.id,
        organizationId: user.organizationId,
        capabilities: ['document.read', 'document.readActivity'],
        scopeSummary: { organizationId: user.organizationId, teamId: 'new-scope' },
        authzVersion: 2,
        serverSessionEpoch: 2,
      }, user);
      await vi.waitFor(() => expect(wrapper.text()).not.toContain('Scoped quotation'));
      expect(wrapper.text()).not.toContain('DOCUMENT_CREATED');

      pendingVersion.resolve(jsonResponse(page([secondVersion])));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Other scoped quotation'));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Current quotation version'));
      await vi.waitFor(() => expect(wrapper.text()).toContain('DOCUMENT_REVIEWED'));
      expect(wrapper.text()).not.toContain('DOCUMENT_CREATED');
      expect(wrapper.text()).not.toContain('Second quotation version');
      expect(wrapper.text()).not.toContain('Scoped quotation');
      expect(calls.filter((url) => url.pathname === `/api/v2/documents/${DOCUMENT_ID}`)).toHaveLength(2);
    } finally {
      wrapper.unmount();
    }
  });
});
