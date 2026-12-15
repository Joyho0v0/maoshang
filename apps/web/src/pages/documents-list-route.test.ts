import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';

import { createDocumentReadApi, DOCUMENT_READ_API_KEY } from '../core/document-read-api';
import { SessionRuntime } from '../core/session-runtime';
import { createStage9ReviewAdapter } from '../core/stage9-review-adapter';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

const user: SessionUser = { id: 'document-reader', organizationId: 'document-org', displayName: 'Document reader' };
const document = {
  id: '11111111-1111-4111-8111-111111111111',
  organizationId: '22222222-2222-4222-8222-222222222222',
  orderId: '33333333-3333-4333-8333-333333333333',
  documentType: 'QT' as const,
  status: 'DRAFT' as const,
  number: null,
  title: 'Fixture quotation',
  owner: null,
  currentVersion: {
    id: '44444444-4444-4444-8444-444444444444',
    documentId: '11111111-1111-4111-8111-111111111111',
    versionNo: 1,
    status: 'DRAFT' as const,
    title: 'Fixture quotation',
    snapshotHash: 'a'.repeat(64),
    render: { status: 'NOT_REQUESTED' as const, attemptNo: 0, file: null, failureCode: null },
    reviewOutcome: null,
    createdAt: '2026-11-21T00:00:00Z',
    createdBy: { visibility: 'REDACTED' as const, id: null, label: null },
  },
  render: { status: 'NOT_REQUESTED' as const, attemptNo: 0, file: null, failureCode: null },
  relations: [],
  capabilities: [],
  allowedTransitions: [],
  audit: {
    createdBy: { visibility: 'REDACTED' as const, id: null, label: null },
    createdAt: '2026-11-21T00:00:00Z',
    updatedBy: { visibility: 'REDACTED' as const, id: null, label: null },
    updatedAt: '2026-11-21T00:00:00Z',
  },
  version: 1,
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

async function mountDocumentsList(runtime: SessionRuntime, path = '/documents') {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_STAGE9_MODE', 'api');
  const router = createAppRouter(createMemoryHistory(), runtime);
  await router.push(path);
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

function page(data: typeof document[], nextCursor: string | null = null, hasNext = false) {
  return { data, page: { nextCursor, hasNext } };
}

describe('DocumentsListRoute', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the local v2 adapter for list and detail, then returns to the filtered list', async () => {
    const calls: Array<{ url: URL; init?: RequestInit }> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), window.location.origin);
      calls.push({ url, ...(init === undefined ? {} : { init }) });
      if (url.pathname === '/api/v2/documents') return jsonResponse(page([document]));
      if (url.pathname === `/api/v2/documents/${document.id}`) return jsonResponse(document, 200, { ETag: '"v1"' });
      if (url.pathname.endsWith('/versions') || url.pathname.endsWith('/activity')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasNext: false } });
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl);
    const { wrapper, router } = await mountDocumentsList(runtime, '/documents?filter%5BdocumentType%5D=QT&sort=title%2Cid');

    try {
      await vi.waitFor(() => expect(wrapper.find('.documents-list__open').exists()).toBe(true));
      const documentLink = wrapper.get('a.documents-list__open');
      expect(documentLink.attributes('href')).toContain(`/documents/${document.id}`);
      expect(documentLink.attributes('aria-label')).toBe('查看文档：Fixture quotation');
      (documentLink.element as HTMLAnchorElement).focus();
      expect(globalThis.document.activeElement).toBe(documentLink.element);
      await documentLink.trigger('click');
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Fixture quotation'));
      expect(wrapper.get('a.document-detail-back').attributes('href')).toContain('/documents?filter');
      await wrapper.get('a.document-detail-back').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('documents'));
      await flushPromises();

      expect(router.currentRoute.value.query['filter[documentType]']).toBe('QT');
      expect(router.currentRoute.value.query.sort).toBe('title,id');
      expect(calls.map(({ url }) => url.pathname)).toEqual([
        '/api/v2/documents',
        `/api/v2/documents/${document.id}`,
        `/api/v2/documents/${document.id}/versions`,
        '/api/v2/documents',
      ]);
      expect(calls.every(({ init }) => init?.method === 'GET' && init.credentials === 'include')).toBe(true);
    } finally {
      wrapper.unmount();
    }
  });

  it('keeps the previous cursor available after opening detail from page two and returning', async () => {
    const secondPageCursor = 'v2.documents.page-two-signature';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.pathname === '/api/v2/documents') {
        return url.searchParams.get('page[after]') === secondPageCursor
          ? jsonResponse(page([document]))
          : jsonResponse(page([document], secondPageCursor, true));
      }
      if (url.pathname === `/api/v2/documents/${document.id}`) return jsonResponse(document, 200, { ETag: '"v1"' });
      if (url.pathname.endsWith('/versions') || url.pathname.endsWith('/activity')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasNext: false } });
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper, router } = await mountDocumentsList(runtime,
      '/documents?filter%5Bstatus%5D=APPROVED&sort=title%2Cid');

    try {
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined());
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.query['page[after]']).toBe(secondPageCursor));
      await vi.waitFor(() => expect(calls.filter((url) => url.pathname === '/api/v2/documents')).toHaveLength(2));

      await wrapper.get('a.documents-list__open').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('document-detail'));
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Fixture quotation'));
      await wrapper.get('a.document-detail-back').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('documents'));
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeUndefined());
      expect(router.currentRoute.value.query['page[after]']).toBe(secondPageCursor);
      expect(router.currentRoute.value.query['filter[status]']).toBe('APPROVED');
      expect(router.currentRoute.value.query.sort).toBe('title,id');

      await wrapper.get('button[aria-label="上一页"]').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.query['page[after]']).toBeUndefined());
      expect(router.currentRoute.value.query['filter[status]']).toBe('APPROVED');
      expect(router.currentRoute.value.query.sort).toBe('title,id');
      expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined();
      expect(calls.every((url) => !url.searchParams.has('cursorHistory'))).toBe(true);
      expect(calls[0]?.searchParams.has('page[after]')).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });

  it('recovers the signed Problem400 invalid cursor on the first page while retaining filters and sort', async () => {
    const invalidCursor = 'v2.Y3Vyc29y.c2lnbmF0dXJl';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.searchParams.get('page[after]') === invalidCursor) {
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
      const cursor = calls.length === 1 ? invalidCursor : null;
      return jsonResponse(page([], cursor, cursor !== null));
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper, router } = await mountDocumentsList(runtime,
      '/documents?filter%5BdocumentType%5D=QT&filter%5Bstatus%5D=DRAFT&sort=title%2Cid');

    try {
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined());
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      await vi.waitFor(() => expect(wrapper.text()).toContain('分页标记已失效'));
      await wrapper.get('button[aria-label="返回文档列表首页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(3));

      expect(calls[1]?.searchParams.get('page[after]')).toBe(invalidCursor);
      expect(calls[2]?.searchParams.has('page[after]')).toBe(false);
      expect(calls[2]?.searchParams.get('filter[documentType]')).toBe('QT');
      expect(calls[2]?.searchParams.get('filter[status]')).toBe('DRAFT');
      expect(calls[2]?.searchParams.get('sort')).toBe('title,id');
      expect(router.currentRoute.value.query['page[after]']).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });

  it('recovers the Documents API cursor INVALID validation shape and retains the full list query', async () => {
    const cursor = 'v2.documents.api-cursor';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.searchParams.get('page[after]') === cursor) {
        return jsonResponse({
          type: 'urn:autoflow:problem:validation-failed',
          title: 'Validation failed',
          status: 400,
          code: 'VALIDATION_FAILED',
          requestId: 'e4e5df8f-23cd-4951-8e79-b0b7a0566fcc',
          retryable: false,
          meta: { kind: 'VALIDATION', violations: [{ field: 'cursor', code: 'INVALID', message: 'Cursor is invalid.' }] },
        }, 400, {
          'Content-Type': 'application/problem+json',
          'X-Request-ID': 'e4e5df8f-23cd-4951-8e79-b0b7a0566fcc',
        });
      }
      return jsonResponse(page([document], calls.length === 1 ? cursor : null, calls.length === 1));
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper, router } = await mountDocumentsList(runtime,
      '/documents?filter%5BdocumentType%5D=QT&filter%5Bstatus%5D=DRAFT&sort=title%2Cid&page%5Bsize%5D=20&cursorHistory=');

    try {
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined());
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      await vi.waitFor(() => expect(wrapper.text()).toContain('分页标记已失效'));
      await wrapper.get('button[aria-label="返回文档列表首页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(3));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Fixture quotation'));

      expect(calls[1]?.searchParams.get('page[after]')).toBe(cursor);
      expect(calls[2]?.searchParams.has('page[after]')).toBe(false);
      expect(calls[2]?.searchParams.has('cursorHistory')).toBe(false);
      expect(calls[2]?.searchParams.get('filter[documentType]')).toBe('QT');
      expect(calls[2]?.searchParams.get('filter[status]')).toBe('DRAFT');
      expect(calls[2]?.searchParams.get('sort')).toBe('title,id');
      expect(calls[2]?.searchParams.get('page[size]')).toBe('20');
      expect(router.currentRoute.value.query['page[after]']).toBeUndefined();
      expect(router.currentRoute.value.query.cursorHistory).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });

  it('keeps ordinary validation errors generic and retries a continuation 503 on the same cursor', async () => {
    const cursor = 'v2.documents.retry-cursor';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      if (url.searchParams.get('page[after]') === cursor) {
        if (calls.filter((call) => call.searchParams.get('page[after]') === cursor).length === 1) {
          return jsonResponse({
            type: 'urn:autoflow:problem:validation-failed', title: 'Validation failed', status: 400,
            code: 'VALIDATION_FAILED', requestId: '00000000-0000-4000-8000-000000000954', retryable: false,
            meta: {
              kind: 'VALIDATION',
              violations: [{ field: 'sort', code: 'INVALID', message: 'Sort is invalid.' }],
            },
          }, 400, {
            'Content-Type': 'application/problem+json',
            'X-Request-ID': '00000000-0000-4000-8000-000000000954',
          });
        }
        if (calls.filter((call) => call.searchParams.get('page[after]') === cursor).length === 2) {
          return jsonResponse({
            type: 'urn:autoflow:problem:service-unavailable', title: 'Unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: '00000000-0000-4000-8000-000000000953', retryable: true,
          }, 503, {
            'Content-Type': 'application/problem+json',
            'X-Request-ID': '00000000-0000-4000-8000-000000000953',
          });
        }
      }
      return jsonResponse(page([document], calls.length === 1 ? cursor : null, calls.length === 1));
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper } = await mountDocumentsList(runtime);

    try {
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined());
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      await vi.waitFor(() => expect(wrapper.find('button[aria-label="重试文档列表"]').exists()).toBe(true));
      expect(wrapper.text()).toContain('文档读取失败');
      expect(wrapper.text()).not.toContain('分页标记已失效');
      expect(wrapper.find('button[aria-label="返回文档列表首页"]').exists()).toBe(false);

      await wrapper.get('button[aria-label="重试文档列表"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(3));
      await vi.waitFor(() => expect(wrapper.text()).toContain('文档服务暂时不可用'));
      expect(wrapper.text()).toContain('00000000-0000-4000-8000-000000000953');
      expect(wrapper.text()).not.toContain('分页标记已失效');
      expect(wrapper.find('button[aria-label="返回文档列表首页"]').exists()).toBe(false);
      expect(calls[1]?.searchParams.get('page[after]')).toBe(cursor);
      expect(calls[2]?.searchParams.get('page[after]')).toBe(cursor);

      await wrapper.get('button[aria-label="重试文档列表"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(4));
      await vi.waitFor(() => expect(wrapper.text()).toContain('Fixture quotation'));
      expect(calls[3]?.searchParams.get('page[after]')).toBe(cursor);
    } finally {
      wrapper.unmount();
    }
  });

  it('clears list pagination history and the cursor when a filter changes', async () => {
    const cursor = 'v2.Y3Vyc29y.c2lnbmF0dXJl';
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      calls.push(url);
      return jsonResponse(page([], calls.length === 1 ? cursor : null, calls.length === 1));
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper, router } = await mountDocumentsList(runtime,
      '/documents?filter%5Bstatus%5D=APPROVED&sort=title%2Cid');

    try {
      await vi.waitFor(() => expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined());
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      expect(calls[1]?.searchParams.get('page[after]')).toBe(cursor);

      await wrapper.get('select[aria-label="按文档状态筛选"]').setValue('DRAFT');
      await vi.waitFor(() => expect(calls).toHaveLength(3));
      expect(calls[2]?.searchParams.has('page[after]')).toBe(false);
      expect(calls[2]?.searchParams.get('filter[status]')).toBe('DRAFT');
      expect(calls[2]?.searchParams.get('sort')).toBe('title,id');
      expect(router.currentRoute.value.query['page[after]']).toBeUndefined();
      expect(router.currentRoute.value.query.cursorHistory).toBeUndefined();
      expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined();
    } finally {
      wrapper.unmount();
    }
  });

  it('shows a retry action after a read timeout and retries the same filtered first page', async () => {
    const calls: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(new URL(String(input), window.location.origin));
      if (calls.length === 1) throw new Error('request timed out');
      return jsonResponse(page([]));
    });
    const runtime = createRuntime(fetchImpl, ['document.read']);
    const { wrapper } = await mountDocumentsList(runtime, '/documents?filter%5Bstatus%5D=APPROVED&sort=title%2Cid');

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('文档服务暂时不可用'));
      await vi.waitFor(() => expect(wrapper.find('button[aria-label="重试文档列表"]').exists()).toBe(true));
      await wrapper.get('button[aria-label="重试文档列表"]').trigger('click');
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      expect(calls[0]?.searchParams.get('filter[status]')).toBe('APPROVED');
      expect(calls[1]?.searchParams.get('filter[status]')).toBe('APPROVED');
      expect(calls[1]?.searchParams.get('sort')).toBe('title,id');
    } finally {
      wrapper.unmount();
    }
  });
});
