import { flushPromises, mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import AuditEventsPage from './AuditEventsPage.vue';
import { AUDIT_API_KEY, AuditValidationError, createAuditApi, type AuditApi, type AuditEventPage } from '../core/audit-api';
import { createGeneratedContractAdapter } from '../core/contract-adapter';
import { SessionRuntime } from '../core/session-runtime';

const page: AuditEventPage = {
  data: [{
    id: '00000000-0000-4000-8000-000000001001',
    organizationId: '00000000-0000-4000-8000-000000002001',
    version: 1,
    createdAt: '2026-11-23T01:02:03.000Z',
    updatedAt: '2026-11-23T01:02:03.000Z',
    actorUserId: '00000000-0000-4000-8000-000000003001',
    action: 'SESSION_LOGIN',
    resourceType: 'USER',
    resourceId: '00000000-0000-4000-8000-000000004001',
    details: { secret: 'must-not-render' },
  }],
  page: { nextCursor: 'next-audit-page', hasNext: true },
};

async function mountPage(api: AuditApi, path = '/admin/audit') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/admin/audit', component: AuditEventsPage }],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(AuditEventsPage, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]],
      provide: { [AUDIT_API_KEY as symbol]: api },
    },
  });
  return { wrapper, router };
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'X-Request-ID': '00000000-0000-4000-8000-000000009001', 'Cache-Control': 'no-store', ...headers },
  });
}

function problemResponse(status: number, title: string, code: string): Response {
  return jsonResponse(status, {
    type: `urn:autoflow:problem:${code.toLowerCase()}`,
    title,
    status,
    code,
    requestId: '00000000-0000-4000-8000-000000009002',
    retryable: true,
    meta: null,
  }, { 'content-type': 'application/problem+json', 'X-Request-ID': '00000000-0000-4000-8000-000000009002' });
}

async function mountRuntimePage(fetcher: ReturnType<typeof vi.fn>, path = '/admin/audit') {
  const adapter = createGeneratedContractAdapter({ fetch: fetcher as unknown as typeof globalThis.fetch });
  const api = createAuditApi(new SessionRuntime(adapter));
  return mountPage(api, path);
}

function requestedUrl(fetcher: ReturnType<typeof vi.fn>, callIndex: number): URL {
  const input = fetcher.mock.calls[callIndex]?.[0];
  return new URL(String(input), 'http://audit-fixture.test');
}

describe('AuditEventsPage', () => {
  it('renders v1 rows, consumes repeated filters, and advances with an opaque cursor', async () => {
    const listAuditEvents = vi.fn<AuditApi['listAuditEvents']>(async () => page);
    const { wrapper, router } = await mountPage({ listAuditEvents }, '/admin/audit?filter[action]=SESSION_LOGIN&filter[action]=SESSION_LOGOUT&cursor=first');
    await flushPromises();

    expect(listAuditEvents).toHaveBeenCalledWith(expect.objectContaining({
      cursor: 'first',
      action: ['SESSION_LOGIN', 'SESSION_LOGOUT'],
    }));
    expect(wrapper.get('h1').text()).toContain('审计');
    expect(wrapper.get('table').text()).toContain('SESSION_LOGIN');
    expect(wrapper.text()).not.toContain('must-not-render');
    expect(wrapper.find('input[name="time"]').exists()).toBe(false);
    expect(wrapper.find('input[name="outcome"]').exists()).toBe(false);
    expect(wrapper.find('button[aria-label="下一页"]').exists()).toBe(true);

    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBe('next-audit-page');

    await wrapper.get('button[aria-label="上一页"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBe('first');
  });

  it('clears cursor history when explicitly returning to the first page', async () => {
    const listAuditEvents = vi.fn<AuditApi['listAuditEvents']>(async (options = {}) => ({
      ...page,
      page: {
        nextCursor: options.cursor === undefined ? 'c1' : options.cursor === 'c1' ? 'c2' : null,
        hasNext: options.cursor !== 'c2',
      },
    }));
    const { wrapper, router } = await mountPage({ listAuditEvents });
    await flushPromises();

    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await flushPromises();
    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBe('c2');

    await wrapper.get('button[type="button"].button--quiet').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBeUndefined();
    expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined();

    await wrapper.get('button[aria-label="上一页"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBeUndefined();
  });

  it('keeps at most eight opaque cursors in the previous-page history', async () => {
    const listAuditEvents = vi.fn<AuditApi['listAuditEvents']>(async (options = {}) => {
      const current = options.cursor === undefined ? 0 : Number(options.cursor.slice(1));
      return {
        ...page,
        page: { nextCursor: `c${current + 1}`, hasNext: true },
      };
    });
    const { wrapper, router } = await mountPage({ listAuditEvents });
    await flushPromises();

    for (let index = 0; index < 9; index += 1) {
      await wrapper.get('button[aria-label="下一页"]').trigger('click');
      await flushPromises();
    }
    expect(router.currentRoute.value.query.cursor).toBe('c9');

    for (let index = 0; index < 8; index += 1) {
      await wrapper.get('button[aria-label="上一页"]').trigger('click');
      await flushPromises();
    }
    expect(router.currentRoute.value.query.cursor).toBe('c1');
    expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined();
  });

  it('syncs applied filters on same-route query changes without dropping pagination drafts', async () => {
    const listAuditEvents = vi.fn<AuditApi['listAuditEvents']>(async () => page);
    const actor = '00000000-0000-4000-8000-000000003001';
    const { wrapper, router } = await mountPage(
      { listAuditEvents },
      `/admin/audit?filter[action]=SESSION_LOGIN&filter[action]=SESSION_LOGOUT&filter[actorUserId]=${actor}&filter[resourceType]=ORDER`,
    );
    await flushPromises();

    expect((wrapper.get('input[name="filter[action]"]').element as HTMLInputElement).value).toBe('SESSION_LOGIN, SESSION_LOGOUT');
    expect((wrapper.get('input[name="filter[actorUserId]"]').element as HTMLInputElement).value).toBe(actor);
    expect((wrapper.get('input[name="filter[resourceType]"]').element as HTMLInputElement).value).toBe('ORDER');

    await router.push(`/admin/audit?cursor=opaque-page&filter[action]=SESSION_LOGIN&filter[action]=SESSION_LOGOUT&filter[actorUserId]=${actor}&filter[resourceType]=ORDER`);
    await flushPromises();
    expect((wrapper.get('input[name="filter[action]"]').element as HTMLInputElement).value).toBe('SESSION_LOGIN, SESSION_LOGOUT');

    await router.push(`/admin/audit?filter[action]=USER_CREATED&filter[action]=USER_DISABLED&filter[resourceType]=TASK`);
    await flushPromises();
    expect((wrapper.get('input[name="filter[action]"]').element as HTMLInputElement).value).toBe('USER_CREATED, USER_DISABLED');
    expect((wrapper.get('input[name="filter[actorUserId]"]').element as HTMLInputElement).value).toBe('');
    expect((wrapper.get('input[name="filter[resourceType]"]').element as HTMLInputElement).value).toBe('TASK');

    await router.push('/admin/audit');
    await flushPromises();
    expect((wrapper.get('input[name="filter[action]"]').element as HTMLInputElement).value).toBe('');
    expect((wrapper.get('input[name="filter[resourceType]"]').element as HTMLInputElement).value).toBe('');
  });

  it('keeps invalid filter input visible and associates validation feedback with its field', async () => {
    const listAuditEvents = vi.fn<AuditApi['listAuditEvents']>(async () => {
      throw new AuditValidationError([
        { field: 'filter[actorUserId]', code: 'INVALID_UUID', message: '操作者 UUID 必须是合法 UUID。' },
      ]);
    });
    const { wrapper } = await mountPage(
      { listAuditEvents },
      '/admin/audit?filter[actorUserId]=not-a-uuid',
    );
    await flushPromises();

    const input = wrapper.get('input[name="filter[actorUserId]"]');
    expect((input.element as HTMLInputElement).value).toBe('not-a-uuid');
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe('audit-actor-filter-error');
    expect(wrapper.get('.form-error-summary').text()).toContain('合法 UUID');
    expect(wrapper.get('.form-error-summary a').attributes('href')).toBe('#audit-actor-filter');
    expect(wrapper.text()).not.toContain('请确认网络连接');
  });

  it.each([
    ['0', '0'],
    ['101', '101'],
    ['1.5', '1.5'],
    ['abc', 'abc'],
    ['page%5Bsize%5D=20&page%5Bsize%5D=50', '20, 50'],
  ])('rejects an illegal page[size] deep link before the real runtime request: %s', async (query, expectedInput) => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, page));
    const path = query.startsWith('page%5Bsize%5D=') ? `/admin/audit?${query}` : `/admin/audit?page%5Bsize%5D=${query}`;
    const { wrapper } = await mountRuntimePage(fetcher, path);
    await flushPromises();

    expect(fetcher).not.toHaveBeenCalled();
    const input = wrapper.get('#audit-page-size');
    expect((input.element as HTMLInputElement).value).toBe(expectedInput);
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe('audit-page-size-error');
    expect(wrapper.get('.form-error-summary').text()).toContain('1 到 100');
    expect(wrapper.text()).not.toContain('请确认网络连接');
  });

  it('turns an illegal page[size] into one legal URL and one real audit read after correction', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, page));
    const { wrapper, router } = await mountRuntimePage(
      fetcher,
      '/admin/audit?page%5Bsize%5D=0&filter%5Baction%5D=SESSION_LOGIN',
    );
    await flushPromises();
    expect(fetcher).not.toHaveBeenCalled();

    await wrapper.get('#audit-page-size').setValue('25');
    await wrapper.get('form[aria-label="审计事件筛选"]').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.query['page[size]']).toBe('25');
    expect(fetcher).toHaveBeenCalledTimes(1);
    const url = requestedUrl(fetcher, 0);
    expect(url.searchParams.get('page[size]')).toBe('25');
    expect(url.searchParams.getAll('filter[action]')).toEqual(['SESSION_LOGIN']);
    expect(wrapper.get('#audit-page-size').element).toHaveProperty('value', '25');
    expect(wrapper.find('.form-error-summary').exists()).toBe(false);
  });

  it.each([
    ['/admin/audit', undefined, '0'],
    ['/admin/audit', undefined, '101'],
    ['/admin/audit', undefined, '1.5'],
    ['/admin/audit', undefined, 'abc'],
    ['/admin/audit?page%5Bsize%5D=50', '50', '0'],
    ['/admin/audit?page%5Bsize%5D=50', '50', '101'],
    ['/admin/audit?page%5Bsize%5D=50', '50', '1.5'],
    ['/admin/audit?page%5Bsize%5D=50', '50', 'abc'],
  ])('reports submitted invalid page[size] draft %s from %s without changing the applied URL', async (path, appliedPageSize, invalidValue) => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, page));
    const focus = vi.spyOn(HTMLInputElement.prototype, 'focus');
    const { wrapper, router } = await mountRuntimePage(fetcher, path);
    await flushPromises();
    const initialRequestCount = fetcher.mock.calls.length;
    const initialPageSize = router.currentRoute.value.query['page[size]'];

    await wrapper.get('#audit-page-size').setValue(invalidValue);
    await wrapper.get('form[aria-label="审计事件筛选"]').trigger('submit');
    await flushPromises();

    expect(fetcher).toHaveBeenCalledTimes(initialRequestCount);
    expect(router.currentRoute.value.query['page[size]']).toBe(initialPageSize);
    expect(router.currentRoute.value.query['page[size]']).toBe(appliedPageSize);
    expect(wrapper.get('#audit-page-size').element).toHaveProperty('value', invalidValue);
    expect(wrapper.get('#audit-page-size').attributes('aria-invalid')).toBe('true');
    expect(wrapper.get('#audit-page-size').attributes('aria-describedby')).toBe('audit-page-size-error');
    expect(wrapper.get('.form-error-summary').text()).toContain('1 到 100 的整数');
    expect(wrapper.get('.state-panel').text()).toContain('1 到 100 的整数');
    expect(focus).toHaveBeenCalled();

    await wrapper.get('#audit-page-size').setValue('25');
    await wrapper.get('form[aria-label="审计事件筛选"]').trigger('submit');
    await flushPromises();

    expect(fetcher).toHaveBeenCalledTimes(initialRequestCount + 1);
    expect(router.currentRoute.value.query['page[size]']).toBe('25');
    expect(requestedUrl(fetcher, initialRequestCount).searchParams.get('page[size]')).toBe('25');
    expect(wrapper.get('#audit-page-size').element).toHaveProperty('value', '25');
    expect(wrapper.find('.form-error-summary').exists()).toBe(false);
    focus.mockRestore();
  });

  it('keeps omitted page[size] distinct so the generated contract wire applies its default of 20', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, page));
    await mountRuntimePage(fetcher);
    await flushPromises();

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(requestedUrl(fetcher, 0).searchParams.get('page[size]')).toBe('20');
  });

  it.each([
    ['valid 503 Problem', () => problemResponse(503, '审计服务暂时不可用', 'DEPENDENCY_UNAVAILABLE')],
    ['network interruption', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('provides one manual retry for %s without session or CSRF probes', async (_label, firstResponse) => {
    const fetcher = vi.fn()
      .mockImplementationOnce(firstResponse)
      .mockResolvedValueOnce(jsonResponse(200, page));
    const { wrapper } = await mountRuntimePage(fetcher, '/admin/audit?filter%5Baction%5D=SESSION_LOGIN');
    await flushPromises();

    expect(fetcher).toHaveBeenCalledTimes(1);
    const firstUrl = requestedUrl(fetcher, 0).toString();
    expect(wrapper.get('.state-panel').text()).toContain('重新加载');

    await wrapper.get('.state-panel button').trigger('click');
    await flushPromises();

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(requestedUrl(fetcher, 1).toString()).toBe(firstUrl);
    expect(fetcher.mock.calls.every(([input]) => !String(input).includes('/csrf') && !String(input).includes('/session'))).toBe(true);
    expect(wrapper.get('table').text()).toContain('SESSION_LOGIN');
  });

  it('distinguishes loading, filtered empty, forbidden, offline, and generic error states', async () => {
    let resolve!: (value: AuditEventPage) => void;
    const loading = new Promise<AuditEventPage>((promiseResolve) => { resolve = promiseResolve; });
    const loadingApi: AuditApi = { listAuditEvents: () => loading };
    const loadingPage = await mountPage(loadingApi);
    expect(loadingPage.wrapper.get('[role="status"]').text()).toContain('正在同步');
    resolve({ data: [], page: { nextCursor: null, hasNext: false } });
    await flushPromises();

    const emptyApi: AuditApi = { listAuditEvents: async () => ({ data: [], page: { nextCursor: null, hasNext: false } }) };
    const emptyPage = await mountPage(emptyApi, '/admin/audit?filter[action]=MISSING');
    await flushPromises();
    expect(emptyPage.wrapper.text()).toContain('没有匹配的审计事件');

    const scopeEmptyPage = await mountPage(emptyApi);
    await flushPromises();
    expect(scopeEmptyPage.wrapper.text()).toContain('当前范围暂无审计事件');

    for (const [problem, expected] of [
      [{ status: 403, title: '无权查看审计事件' }, '本次访问被拒绝'],
      [{ status: 503, title: '审计服务暂时不可用' }, '审计服务暂时不可用'],
      [{ status: 500, title: '审计读取失败' }, '审计读取失败'],
    ] as const) {
      const errorPage = await mountPage({ listAuditEvents: async () => { throw problem; } });
      await flushPromises();
      expect(errorPage.wrapper.text()).toContain(expected);
    }
  });
});
