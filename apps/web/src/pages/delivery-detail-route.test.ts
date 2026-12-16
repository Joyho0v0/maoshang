import { flushPromises, mount } from '@vue/test-utils';
import { focusManager } from '@tanstack/query-core';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  type DeliveryReadApi,
  type DeliveryV2,
} from '../core/delivery-read-api';
import { createDeliveryPlanApi, DELIVERY_PLAN_API_KEY, type DeliveryPlanApi } from '../core/delivery-plan-api';
import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { PendingCommandFailedError, SessionRuntime } from '../core/session-runtime';
import { ApiProblemError } from '../core/web-contract-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';
import DeliveryDetailRoute from './DeliveryDetailRoute.vue';

const user: SessionUser = { id: 'user-1', organizationId: 'org-1', displayName: 'User 1' };

function identity(
  organizationId = 'org-1',
  authzVersion = 1,
  capabilities: readonly string[] = ['delivery.read'],
): SessionIdentity {
  return {
    userId: user.id,
    organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId },
    authzVersion,
    serverSessionEpoch: authzVersion,
  };
}

function createSessionRuntime(
  capabilities: readonly string[] = ['delivery.read'],
  request: ContractAdapter['request'] = async () => ({ status: 200, data: {}, headers: {} }),
): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity: identity('org-1', 1, capabilities), csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    rotateCsrfV2: async () => ({ csrfToken: 'csrf-v2' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity('org-1', 1, capabilities));
  return runtime;
}

function createMountedPage(
  api: DeliveryReadApi,
  capabilities: readonly string[] = ['delivery.read'],
  planApi?: DeliveryPlanApi | ((runtime: SessionRuntime) => DeliveryPlanApi),
  initialPath = `/deliveries/${deliveryDetailFixture.id}`,
  request?: ContractAdapter['request'],
) {
  const runtime = createSessionRuntime(capabilities, request);
  const resolvedPlanApi = typeof planApi === 'function' ? planApi(runtime) : planApi;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/deliveries/:deliveryId', component: DeliveryDetailRoute },
      { path: '/orders/:orderId/delivery', component: DeliveryDetailRoute },
      { path: '/away', component: { template: '<main>离开交付</main>' } },
    ],
  });
  const queryClient = runtime.queryClient;
  return {
    runtime,
    queryClient,
    router,
    mount: async () => {
      await router.push(initialPath);
      await router.isReady();
      return mount({ template: '<RouterView />' }, {
        global: {
          plugins: [router, [VueQueryPlugin, { queryClient }]],
          provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api, [DELIVERY_PLAN_API_KEY]: resolvedPlanApi },
        },
      });
    },
  };
}

function problem(status: number, code: string) {
  return new DomainApiError({ problem: {
    type: status === 404 ? 'urn:autoflow:problem:resource-not-found' : 'about:blank',
    title: status === 404 ? 'Resource not found' : 'Forbidden',
    status,
    code,
    retryable: false,
  } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe('DeliveryDetailRoute', () => {
  it('redirects an unauthorized direct URL before making a delivery request', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'api');
    const runtime = createSessionRuntime([]);
    const api: DeliveryReadApi = { getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveries: vi.fn(), listDeliveryActivity: vi.fn() };
    const router = createAppRouter(createMemoryHistory(), runtime);
    await router.push('/deliveries/' + deliveryDetailFixture.id);
    await router.isReady();

    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
        provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api },
      },
    });
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
    expect(api.getDelivery).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('does not read after authorization is revoked between the route guard and component mount', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
    const runtime = createSessionRuntime();
    const router = createAppRouter(createMemoryHistory(), { get snapshot() { return runtime.snapshot; } });
    const api: DeliveryReadApi = { getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveries: vi.fn(), listDeliveryActivity: vi.fn() };
    await router.push(`/deliveries/${deliveryDetailFixture.id}`);
    await router.isReady();
    expect(router.currentRoute.value.name).toBe('delivery-detail');

    runtime.observeIdentity(identity('org-1', 2, []), user);
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
        provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api },
      },
    });
    await flushPromises();

    expect(router.currentRoute.value.path).toBe(`/deliveries/${deliveryDetailFixture.id}`);
    expect(wrapper.text()).toContain('当前身份无权访问');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    expect(api.getDelivery).not.toHaveBeenCalled();
    wrapper.unmount();
    vi.unstubAllEnvs();
  });

  it('renders the fetched milestones and visible references while omitting redacted values and write controls', async () => {
    const api: DeliveryReadApi = { getDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture), getOrderDelivery: vi.fn(), listDeliveries: vi.fn(), listDeliveryActivity: vi.fn() };
    const mounted = createMountedPage(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));

    expect(wrapper.text()).toContain('本地合成里程碑');
    expect(wrapper.text()).toContain('2026-12-11 08:00:00 UTC');
    expect(wrapper.findAll('time').map((time) => time.attributes('datetime')))
      .toContain('2026-12-11T08:00:00Z');
    expect(wrapper.text()).toContain('—');
    expect(wrapper.text()).toContain('已隐藏');
    expect(wrapper.text()).not.toContain('00000000-0000-4000-8000-000000000952');
    expect(wrapper.text()).not.toContain('undefined');
    expect(wrapper.find('button').exists()).toBe(false);
    expect(api.getDelivery).toHaveBeenCalledTimes(1);
    expect(api.getDelivery).toHaveBeenCalledWith(deliveryDetailFixture.id);
    wrapper.unmount();
  });

  it.each([
    `/deliveries/${deliveryDetailFixture.id}`,
    `/orders/${deliveryDetailFixture.order.id}/delivery`,
  ])('returns from another route with a warm detail cache without a setup crash (%s)', async (path) => {
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      getDeliveryWithEtag: vi.fn().mockResolvedValue({ data: deliveryDetailFixture, etag: '"v1"' }),
      getOrderDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const mounted = createMountedPage(api, ['delivery.read'], undefined, path);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
    await mounted.router.push('/away');
    await flushPromises();
    await mounted.router.push(path);
    await flushPromises();

    expect(wrapper.text()).toContain('本地验证订单 950');
    if (path.startsWith('/deliveries/')) expect(api.getDeliveryWithEtag).toHaveBeenCalled();
    else expect(api.getOrderDelivery).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('does not expose plan editing when the session can update but the current resource projection cannot', async () => {
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      getDeliveryWithEtag: vi.fn().mockResolvedValue({ data: deliveryDetailFixture, etag: '"v4"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn() };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(wrapper.find('.delivery-plan-editor').exists()).toBe(false);
    expect(planApi.updateDelivery).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('opens plan editing only with both capabilities and a strong detail ETag, then saves and rereads', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValue({ data: editable, etag: '"v4"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: editable, etag: '"v5"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    const location = wrapper.get('input[type="text"]');
    await location.setValue('新地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，详情和活动已重新读取。'));
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    expect(planApi.updateDelivery).toHaveBeenCalledWith(editable, '"v4"', { location: '新地点' });
    expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('keeps plan editing closed until the post-save detail with a fresh ETag is accepted', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const freshDetail = deferred<{ data: DeliveryV2; etag: string }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(freshDetail.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: editable, etag: '"v2"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('已确认地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(wrapper.text()).toContain('正在刷新当前详情');
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();

    freshDetail.resolve({ data: editable, etag: '"v2"' });
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it.each([200, 202] as const)('retains a late %s plan result across a route remount and exposes only its recovery action', async (status) => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const patchResponse = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE')),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      if (input.method === 'PATCH') return patchResponse.promise;
      return { status: 200, data: {}, headers: {} };
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], (runtime) => createDeliveryPlanApi(runtime), undefined, request);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('离页后返回地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(requests.some((item) => item.method === 'PATCH')).toBe(true));
    await mounted.router.push('/away');
    await flushPromises();

    if (status === 200) {
      patchResponse.resolve({ status, data: editable, headers: { ETag: '"v2"' } });
      await flushPromises();
    } else {
      patchResponse.resolve({ status, data: {}, headers: {} });
      await flushPromises();
    }

    await mounted.router.push(`/deliveries/${editable.id}`);
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));
    if (status === 200) {
      await vi.waitFor(() => expect(wrapper.text()).toContain('计划更新已确认'));
      expect(wrapper.text()).toContain('重试读取最新详情');
      expect(wrapper.text()).not.toContain('查询原计划命令状态');
    } else {
      await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
      expect(wrapper.text()).not.toContain('编辑计划');
    }
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);
    wrapper.unmount();
  });

  it('publishes a late success receipt to a remounted page that already read the warm detail', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const patchResponse = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValue({ data: editable, etag: '"v1"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      if (input.method === 'PATCH') return patchResponse.promise;
      return { status: 200, data: {}, headers: {} };
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], (runtime) => createDeliveryPlanApi(runtime), undefined, request);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('迟到成功地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(requests.some((item) => item.method === 'PATCH')).toBe(true));
    await mounted.router.push('/away');
    await flushPromises();
    await mounted.router.push(`/deliveries/${editable.id}`);
    await flushPromises();
    patchResponse.resolve({ status: 200, data: editable, headers: { ETag: '"v2"' } });

    await vi.waitFor(() => expect(wrapper.text()).toContain('计划更新已确认'));
    expect(wrapper.text()).not.toContain('查询原计划命令状态');
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);
    wrapper.unmount();
  });

  it('clears the post-save read barrier on the first successful detail read after its cache was evicted', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'))
        .mockResolvedValueOnce({ data: editable, etag: '"v2"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: editable, etag: '"v2"' }) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('冷缓存读回地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新详情读取失败'));
    await mounted.router.push('/away');
    await flushPromises();
    const context = deliveryReadSessionContext(mounted.runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated delivery context');
    mounted.queryClient.removeQueries({ queryKey: deliveryReadQueryKey(editable.id, context), exact: true });
    await mounted.router.push(`/deliveries/${editable.id}`);

    await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，最新详情已读取。'));
    expect(wrapper.text()).toContain('编辑计划');
    expect(wrapper.text()).not.toContain('最新详情尚未确认');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('preserves a conflict draft when a later focused detail read succeeds after the first read failed', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const currentActivity = {
      id: 'activity-after-conflict', action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE' as const, id: user.id, label: '交付用户' },
      reason: null, note: '冲突后现权活动', occurredAt: '2026-12-14T08:30:00Z', requestId: 'request-after-conflict',
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'))
        .mockResolvedValueOnce({ data: editable, etag: '"v2"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn()
        .mockResolvedValueOnce({ data: [], page: { nextCursor: null, hasNext: false } })
        .mockResolvedValueOnce({ data: [currentActivity], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    const wasFocused = focusManager.isFocused();

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('跨获焦保留地点');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('最新详情读取失败'));
      expect(wrapper.text()).not.toContain('确认使用新版本保存');

      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '跨获焦保留地点');
      expect(wrapper.text()).toContain('冲突后现权活动');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(planApi.updateDelivery).toHaveBeenCalledTimes(2));
      expect(planApi.updateDelivery).toHaveBeenNthCalledWith(2, editable, '"v2"', { location: '跨获焦保留地点' });
    } finally {
      wrapper.unmount();
      focusManager.setFocused(wasFocused);
    }
  });

  it('restores the accepted 202 command from the runtime ledger before a warm cached detail can be edited again', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const freshDetail = deferred<{ data: DeliveryV2; etag: string }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(freshDetail.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      return { status: input.method === 'PATCH' ? 202 : 200, data: {}, headers: {} };
    };
    const mounted = createMountedPage(
      readApi,
      ['delivery.read', 'delivery.update'],
      (runtime) => createDeliveryPlanApi(runtime),
      undefined,
      request,
    );
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('已受理地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    await mounted.router.push('/away');
    await flushPromises();
    await mounted.router.push(`/deliveries/${editable.id}`);
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(wrapper.text()).toContain('查询原计划命令状态');
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);

    freshDetail.resolve({ data: editable, etag: '"v2"' });
    await flushPromises();
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);
    wrapper.unmount();
  });

  it('offers a detail retry when a late 202 is restored after route return and the current read fails', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const patchResponse = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'))
        .mockResolvedValueOnce({ data: editable, etag: '"v2"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      if (input.method === 'PATCH') return patchResponse.promise;
      return { status: 200, data: {}, headers: {} };
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], (runtime) => createDeliveryPlanApi(runtime), undefined, request);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('迟到受理地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(requests.some((item) => item.method === 'PATCH')).toBe(true));

    await mounted.router.push('/away');
    await flushPromises();
    patchResponse.resolve({ status: 202, data: {}, headers: {} });
    await flushPromises();
    await mounted.router.push(`/deliveries/${editable.id}`);
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(wrapper.text()).not.toContain('编辑计划');
    await vi.waitFor(() => expect(wrapper.findAll('button').some((button) => button.text() === '重试读取交付详情')).toBe(true));
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);

    await wrapper.findAll('button').find((button) => button.text() === '重试读取交付详情')?.trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);
    wrapper.unmount();
  });

  it('keeps editing disabled after a confirmed 200 while the same route remounts from its warm detail cache', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const freshDetail = deferred<{ data: DeliveryV2; etag: string }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(freshDetail.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: editable, etag: '"v2"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('已确认地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));
    await mounted.router.push('/away');
    await flushPromises();
    await mounted.router.push(`/deliveries/${editable.id}`);
    await flushPromises();

    expect(wrapper.text()).not.toContain('编辑计划');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    freshDetail.resolve({ data: editable, etag: '"v2"' });
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('completes conflict revalidation when a focused activity read succeeds after the first read failed', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const activity = {
      id: 'activity-current-plan', action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE' as const, id: user.id, label: '交付用户' },
      reason: null, note: '获焦后的现权活动', occurredAt: '2026-12-14T08:30:00Z', requestId: 'request-current',
    };
    let detailReads = 0;
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockImplementation(async () => {
        detailReads += 1;
        const etag = detailReads === 1 ? '"v1"' : detailReads < 4 ? '"v2"' : '"v3"';
        return { data: editable, etag };
      }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn()
        .mockResolvedValueOnce({ data: [], page: { nextCursor: null, hasNext: false } })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'))
        .mockResolvedValue({ data: [activity], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn()
        .mockRejectedValueOnce(problem(412, 'PRECONDITION_FAILED'))
        .mockResolvedValueOnce({ kind: 'resource', data: editable, etag: '"v3"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    const wasFocused = focusManager.isFocused();

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('保留获焦草稿');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('活动读取完成前不能重新确认计划'));
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();

      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(wrapper.text()).toContain('获焦后的现权活动'));
      await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '保留获焦草稿');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(planApi.updateDelivery).toHaveBeenCalledTimes(2));
      expect(planApi.updateDelivery).toHaveBeenNthCalledWith(2, editable, '"v2"', { location: '保留获焦草稿' });
    } finally {
      wrapper.unmount();
      focusManager.setFocused(wasFocused);
    }
  });

  it('keeps the success receipt visible with a page-level detail retry after the post-save GET fails', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const freshDetail = deferred<{ data: DeliveryV2; etag: string }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'))
        .mockReturnValueOnce(freshDetail.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: editable, etag: '"v2"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('保存后地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新详情读取失败'));

    expect(wrapper.text()).toContain('计划已保存');
    expect(wrapper.find('.delivery-plan-editor').exists()).toBe(false);
    const retry = wrapper.findAll('button').find((button) => button.text().includes('重试读取最新详情'));
    expect(retry).toBeDefined();
    expect(retry?.element.closest('form')).toBeNull();
    await retry?.trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(3));
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();

    freshDetail.resolve({ data: editable, etag: '"v2"' });
    await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，最新详情已读取。'));
    expect(wrapper.text()).toContain('编辑计划');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('passes a route and projection guard to recovery so a stale route cannot replay', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    let recoveryOptions: { shouldReplay?: () => boolean } | undefined;
    const recovery = deferred<never>();
    const pendingResult = {
      kind: 'pending' as const,
      commandId: 'plan-stale-recovery',
      operationId: 'updateDeliveryV2' as const,
      idempotencyKey: 'original-key',
      state: 'RESULT_UNKNOWN' as const,
      recover: vi.fn((options?: { shouldReplay?: () => boolean }) => {
        recoveryOptions = options;
        return recovery.promise;
      }),
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValue({ data: editable, etag: '"v1"' }),
      getOrderDelivery: vi.fn(), listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockResolvedValue(pendingResult) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('计划地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    await wrapper.get('.delivery-plan-pending button').trigger('click');
    await vi.waitFor(() => expect(pendingResult.recover).toHaveBeenCalledOnce());

    wrapper.unmount();
    expect(recoveryOptions?.shouldReplay).toEqual(expect.any(Function));
    expect(recoveryOptions?.shouldReplay?.()).toBe(false);
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
  });

  it.each([409, 412])('requires explicit reconfirmation with the refreshed ETag after a %s', async (status) => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v2"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v3"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn()
        .mockRejectedValueOnce(problem(status, status === 412 ? 'PRECONDITION_FAILED' : 'VERSION_CONFLICT'))
        .mockResolvedValueOnce({ kind: 'resource', data: editable, etag: '"v3"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('保留草稿地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
    expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '保留草稿地点');
    expect(planApi.updateDelivery).toHaveBeenCalledTimes(1);
    expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2);
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，详情和活动已重新读取。'));

    expect(planApi.updateDelivery).toHaveBeenCalledTimes(2);
    expect(planApi.updateDelivery).toHaveBeenNthCalledWith(2, editable, '"v2"', { location: '保留草稿地点' });
    wrapper.unmount();
  });

  it.each([[409, 'VERSION_CONFLICT'], [412, 'PRECONDITION_FAILED']] as const)(
    'clears the failed command gate after a real %s and allows one explicit save with the refreshed ETag',
    async (status, code) => {
      const editable: DeliveryV2 = {
        ...deliveryDetailFixture,
        status: 'BLOCKED',
        capabilities: ['delivery.readActivity', 'delivery.update'],
      };
      const readApi: DeliveryReadApi = {
        getDelivery: vi.fn().mockResolvedValue(editable),
        getDeliveryWithEtag: vi.fn()
          .mockResolvedValueOnce({ data: editable, etag: '"v5"' })
          .mockResolvedValueOnce({ data: editable, etag: '"v6"' })
          .mockResolvedValueOnce({ data: editable, etag: '"v7"' }),
        getOrderDelivery: vi.fn(),
        listDeliveries: vi.fn(),
        listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
      };
      const requests: Parameters<ContractAdapter['request']>[0][] = [];
      let patchCount = 0;
      const request: ContractAdapter['request'] = async (input) => {
        requests.push(input);
        if (input.method !== 'PATCH') return { status: 200, data: {}, headers: {} };
        patchCount += 1;
        if (patchCount === 1) {
          throw new ApiProblemError(status, {
            type: status === 412 ? 'urn:autoflow:problem:precondition-failed' : 'urn:autoflow:problem:version-conflict',
            title: status === 412 ? 'Precondition failed' : 'Version conflict',
            status,
            code,
            requestId: 'delivery-plan-real-conflict',
            retryable: false,
          });
        }
        return { status: 200, data: editable, headers: { ETag: '"v7"' } };
      };
      const mounted = createMountedPage(
        readApi,
        ['delivery.read', 'delivery.update'],
        (runtime) => createDeliveryPlanApi(runtime),
        undefined,
        request,
      );
      const wrapper = await mounted.mount();

      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('真实冲突后的新计划');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');

      await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
      expect(wrapper.text()).not.toContain('存在尚未确认的计划更新');
      expect((wrapper.get('button.button--primary').element as HTMLButtonElement).disabled).toBe(false);
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，详情和活动已重新读取。'));

      const patches = requests.filter((input) => input.method === 'PATCH');
      expect(patches).toHaveLength(2);
      expect(patches[0]?.headers?.['If-Match']).toBe('"v5"');
      expect(patches[1]?.headers?.['If-Match']).toBe('"v6"');
      expect(patches[1]?.headers?.['Idempotency-Key']).toEqual(expect.any(String));
      expect(patches[1]?.headers?.['Idempotency-Key']).not.toBe(patches[0]?.headers?.['Idempotency-Key']);
      expect(patches[1]?.body).toContain('真实冲突后的新计划');
      wrapper.unmount();
    },
  );

  it.each([
    { state: 'FAILED' as const, firstStatus: 202, replayStatus: undefined },
    { state: 'RECOVERY_REQUIRED' as const, firstStatus: 503, replayStatus: 409 },
    { state: 'RECOVERY_REQUIRED' as const, firstStatus: 503, replayStatus: 412 },
  ])('clears a terminal $state command gate after recovery and allows explicit re-confirmation', async ({ state, firstStatus, replayStatus }) => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v5"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v6"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v7"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    let patchCount = 0;
    const conflictStatus = replayStatus ?? 412;
    const conflictCode = conflictStatus === 412 ? 'PRECONDITION_FAILED' : 'VERSION_CONFLICT';
    const failure = {
      type: conflictStatus === 412 ? 'urn:autoflow:problem:precondition-failed' : 'urn:autoflow:problem:version-conflict',
      title: conflictStatus === 412 ? 'Precondition failed' : 'Version conflict',
      status: conflictStatus,
      code: conflictCode,
      retryable: false,
    };
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      if (input.method === 'PATCH') {
        patchCount += 1;
        if (patchCount === 1 && firstStatus === 503) {
          throw new ApiProblemError(503, {
            type: 'urn:autoflow:problem:dependency-unavailable',
            title: 'Temporary unavailable',
            status: 503,
            code: 'DEPENDENCY_UNAVAILABLE',
            retryable: true,
          });
        }
        if (patchCount === 1) return { status: 202, data: { accepted: true }, headers: {} };
        if (patchCount === 2 && replayStatus !== undefined) throw new ApiProblemError(replayStatus, failure);
        return { status: 200, data: editable, headers: { ETag: '"v7"' } };
      }
      if (input.href.endsWith('/api/v2/commands/status')) {
        return {
          status: 200,
          data: {
            commandId: 'delivery-plan-recovery-command',
            operationId: 'updateDeliveryV2',
            state,
            startedAt: '2026-12-16T12:00:00.000Z',
            completedAt: state === 'FAILED' ? '2026-12-16T12:00:01.000Z' : null,
            expiresAt: '2030-01-01T00:05:00.000Z',
            retryAfterMs: 0,
            httpStatus: state === 'FAILED' ? conflictStatus : null,
            resource: null,
            resultHref: null,
            problem: state === 'FAILED' ? failure : null,
          },
          headers: {},
        };
      }
      return { status: 200, data: {}, headers: {} };
    };
    const mounted = createMountedPage(
      readApi,
      ['delivery.read', 'delivery.update'],
      (runtime) => createDeliveryPlanApi(runtime),
      undefined,
      request,
    );
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('恢复后待确认地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    const original = mounted.runtime.pendingCommands.list()[0];
    if (original === undefined) throw new Error('Expected the original delivery plan command in the runtime ledger.');
    await wrapper.get('.delivery-plan-pending button').trigger('click');

    await vi.waitFor(() => {
      expect(mounted.runtime.pendingCommands.get(original.id)).toMatchObject({ status: 'failed', state: 'failed-stable' });
      expect(wrapper.text()).toContain('确认使用新版本保存');
    });
    expect(wrapper.text()).not.toContain('存在尚未确认的计划更新');
    expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '恢复后待确认地点');
    expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2);
    expect(readApi.listDeliveryActivity).toHaveBeenCalledTimes(2);
    const confirmation = wrapper.get('button.button--primary');
    expect((confirmation.element as HTMLButtonElement).disabled).toBe(false);
    await confirmation.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，详情和活动已重新读取。'));

    const patches = requests.filter((input) => input.method === 'PATCH');
    expect(patches).toHaveLength(replayStatus === undefined ? 2 : 3);
    expect(patches[0]?.headers?.['If-Match']).toBe('"v5"');
    if (replayStatus !== undefined) {
      expect(patches[1]?.headers?.['If-Match']).toBe('"v5"');
      expect(patches[1]?.headers?.['Idempotency-Key']).toBe(patches[0]?.headers?.['Idempotency-Key']);
      expect(patches[1]?.body).toEqual(patches[0]?.body);
      expect(mounted.runtime.pendingCommands.get(original.id)).toMatchObject({ problem: { status: replayStatus, code: conflictCode } });
      expect(patches[2]?.headers?.['If-Match']).toBe('"v6"');
      expect(patches[2]?.headers?.['Idempotency-Key']).not.toBe(patches[0]?.headers?.['Idempotency-Key']);
      expect(patches[2]?.body).toEqual(patches[0]?.body);
    } else {
      expect(patches[1]?.headers?.['If-Match']).toBe('"v6"');
      expect(patches[1]?.headers?.['Idempotency-Key']).not.toBe(patches[0]?.headers?.['Idempotency-Key']);
      expect(patches[1]?.body).toEqual(patches[0]?.body);
    }
    wrapper.unmount();
  });

  it('keeps the pending gate when a mocked failure is not backed by a failed runtime ledger entry', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const terminalConflict = new PendingCommandFailedError({
      type: 'about:blank', title: 'Version changed', status: 412, code: 'PRECONDITION_FAILED', retryable: false,
    });
    const pendingResult = {
      kind: 'pending' as const,
      commandId: 'plan-terminal-conflict',
      operationId: 'updateDeliveryV2' as const,
      idempotencyKey: 'original-key',
      state: 'RESULT_UNKNOWN' as const,
      recover: vi.fn().mockRejectedValue(terminalConflict),
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v2"' })
        .mockResolvedValueOnce({ data: editable, etag: '"v3"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn()
        .mockResolvedValueOnce(pendingResult)
        .mockResolvedValueOnce({ kind: 'resource', data: editable, etag: '"v3"' }),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('待确认地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    await wrapper.get('.delivery-plan-pending button').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
    const confirmation = wrapper.get('button.button--primary');
    expect((confirmation.element as HTMLButtonElement).disabled).toBe(true);
    expect(wrapper.text()).toContain('存在尚未确认的计划更新');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('waits for the current detail and activity after a conflict before offering re-confirmation', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const oldActivity = {
      id: 'activity-old-plan', action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE' as const, id: user.id, label: '交付用户' },
      reason: null, note: '冲突前活动', occurredAt: '2026-12-14T08:30:00Z', requestId: 'request-old',
    };
    const currentActivity = { ...oldActivity, id: 'activity-current-plan', note: '现权活动' };
    const detailRefresh = deferred<{ data: DeliveryV2; etag: string }>();
    const activityRefresh = deferred<{ data: typeof currentActivity[]; page: { nextCursor: null; hasNext: false } }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(detailRefresh.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn()
        .mockResolvedValueOnce({ data: [oldActivity], page: { nextCursor: null, hasNext: false } })
        .mockReturnValueOnce(activityRefresh.promise),
    };
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')),
    };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('冲突前活动'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('保留地点');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(wrapper.text()).not.toContain('冲突前活动');
    expect(wrapper.text()).not.toContain('确认使用新版本保存');
    expect(readApi.listDeliveryActivity).toHaveBeenCalledTimes(1);

    detailRefresh.resolve({ data: editable, etag: '"v2"' });
    await vi.waitFor(() => expect(readApi.listDeliveryActivity).toHaveBeenCalledTimes(2));
    expect(wrapper.text()).not.toContain('确认使用新版本保存');
    activityRefresh.resolve({ data: [currentActivity], page: { nextCursor: null, hasNext: false } });
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
    expect(wrapper.text()).toContain('现权活动');
    expect(wrapper.text()).not.toContain('冲突前活动');
    expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '保留地点');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('removes hidden delivery detail and activity cache before starting the current-scope retry', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const detailRetry = deferred<{ data: DeliveryV2; etag: string }>();
    const oldActivity = {
      id: 'activity-hidden-plan', action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE' as const, id: user.id, label: '交付用户' },
      reason: null, note: '旧的私有活动', occurredAt: '2026-12-14T08:30:00Z', requestId: 'request-old',
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(detailRetry.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [oldActivity], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(404, 'RESOURCE_NOT_FOUND')) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('旧的私有活动'));
    const context = deliveryReadSessionContext(mounted.runtime.snapshot);
    if (context === undefined) throw new Error('Test session must be authenticated.');
    const detailKey = deliveryReadQueryKey(editable.id, context);
    expect(mounted.queryClient.getQueryData(detailKey)).toBeDefined();

    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('尝试变更');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(mounted.queryClient.getQueryData(detailKey)).toBeUndefined();
    expect(wrapper.text()).not.toContain('旧的私有活动');
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    detailRetry.reject(problem(404, 'RESOURCE_NOT_FOUND'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付不可见'));
    wrapper.unmount();
  });

  it('also removes old detail and activity cache when command-status recovery returns a hidden 404', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const detailRetry = deferred<{ data: DeliveryV2; etag: string }>();
    const oldActivity = {
      id: 'activity-hidden-command', action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE' as const, id: user.id, label: '交付用户' },
      reason: null, note: '命令失权前的活动', occurredAt: '2026-12-14T08:30:00Z', requestId: 'request-old',
    };
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn().mockResolvedValueOnce({ data: editable, etag: '"v1"' }).mockReturnValueOnce(detailRetry.promise),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [oldActivity], page: { nextCursor: null, hasNext: false } }),
    };
    const pendingResult = {
      kind: 'pending' as const,
      commandId: 'plan-hidden-command',
      operationId: 'updateDeliveryV2' as const,
      idempotencyKey: 'original-key',
      state: 'RESULT_UNKNOWN' as const,
      recover: vi.fn().mockRejectedValue(problem(404, 'RESOURCE_NOT_FOUND')),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockResolvedValue(pendingResult) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('命令失权前的活动'));
    const context = deliveryReadSessionContext(mounted.runtime.snapshot);
    if (context === undefined) throw new Error('Test session must be authenticated.');
    const detailKey = deliveryReadQueryKey(editable.id, context);

    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('计划更新');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
    await wrapper.get('.delivery-plan-pending button').trigger('click');
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));

    expect(mounted.queryClient.getQueryData(detailKey)).toBeUndefined();
    expect(wrapper.text()).not.toContain('命令失权前的活动');
    expect(wrapper.text()).not.toContain('编辑计划');
    expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    detailRetry.reject(problem(404, 'RESOURCE_NOT_FOUND'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付不可见'));
    wrapper.unmount();
  });

  it.each([[403, '当前身份无权访问'], [404, '交付不可见']] as const)(
    'clears the edit draft when the conflict refresh returns %s', async (status, expectedHeading) => {
      const editable: DeliveryV2 = {
        ...deliveryDetailFixture,
        status: 'BLOCKED',
        capabilities: ['delivery.readActivity', 'delivery.update'],
      };
      const readApi: DeliveryReadApi = {
        getDelivery: vi.fn().mockResolvedValue(editable),
        getDeliveryWithEtag: vi.fn()
          .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
          .mockRejectedValueOnce(problem(status, status === 403 ? 'PERMISSION_DENIED' : 'RESOURCE_NOT_FOUND')),
        getOrderDelivery: vi.fn(),
        listDeliveries: vi.fn(),
        listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
      };
      const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')) };
      const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
      const wrapper = await mounted.mount();

      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('旧编辑草稿');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');

      await vi.waitFor(() => expect(wrapper.text()).toContain(expectedHeading));
      expect(wrapper.find('.delivery-plan-editor').exists()).toBe(false);
      expect(wrapper.text()).not.toContain('旧编辑草稿');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
      expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2);
      wrapper.unmount();
    },
  );

  it('ignores a write result from an older detail projection without replacing a newer draft', async () => {
    const editable: DeliveryV2 = {
      ...deliveryDetailFixture,
      status: 'BLOCKED',
      capabilities: ['delivery.readActivity', 'delivery.update'],
    };
    const refreshed: DeliveryV2 = { ...editable, version: editable.version + 1 };
    const lateWrite = deferred<{ kind: 'resource'; data: DeliveryV2; etag: string }>();
    const readApi: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(editable),
      getDeliveryWithEtag: vi.fn()
        .mockResolvedValueOnce({ data: editable, etag: '"v4"' })
        .mockResolvedValueOnce({ data: refreshed, etag: '"v5"' }),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
    };
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockReturnValue(lateWrite.promise) };
    const mounted = createMountedPage(readApi, ['delivery.read', 'delivery.update'], planApi);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    await wrapper.get('input[type="text"]').setValue('旧草稿');
    await wrapper.get('form').trigger('submit');
    await wrapper.get('button.button--primary').trigger('click');
    await vi.waitFor(() => expect(planApi.updateDelivery).toHaveBeenCalledOnce());

    const context = deliveryReadSessionContext(mounted.runtime.snapshot);
    if (context === undefined) throw new Error('Test session must be authenticated.');
    await mounted.queryClient.invalidateQueries({
      queryKey: deliveryReadQueryKey(editable.id, context), exact: true,
    });
    await vi.waitFor(() => expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
    await wrapper.get('button').trigger('click');
    const location = wrapper.get('input[type="text"]');
    await location.setValue('新草稿');
    await wrapper.get('form').trigger('submit');

    lateWrite.resolve({ kind: 'resource', data: editable, etag: '"v5"' });
    await flushPromises();

    expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', '新草稿');
    expect(wrapper.text()).toContain('请核对本次计划变更后确认保存。');
    expect(wrapper.text()).not.toContain('计划已保存');
    expect(readApi.getDeliveryWithEtag).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('hides the current and late delivery detail immediately when authorization is revoked', async () => {
    const pendingDelivery = deferred<DeliveryV2>();
    const api: DeliveryReadApi = { getDelivery: vi.fn().mockReturnValue(pendingDelivery.promise), getOrderDelivery: vi.fn(), listDeliveries: vi.fn(), listDeliveryActivity: vi.fn() };
    const mounted = createMountedPage(api);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(api.getDelivery).toHaveBeenCalledTimes(1));

    mounted.runtime.observeIdentity(identity('org-1', 2, []), user);
    await flushPromises();
    expect(wrapper.text()).toContain('当前身份无权访问');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    expect(api.getDelivery).toHaveBeenCalledTimes(1);

    pendingDelivery.resolve(deliveryDetailFixture);
    await flushPromises();
    expect(wrapper.text()).toContain('当前身份无权访问');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    expect(api.getDelivery).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('clears the detail after a server 403 and renders a generic state for hidden 404', async () => {
    const api: DeliveryReadApi = {
      listDeliveries: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      getDelivery: vi.fn()
        .mockResolvedValueOnce(deliveryDetailFixture)
        .mockRejectedValueOnce(problem(403, 'PERMISSION_DENIED'))
        .mockRejectedValueOnce(problem(404, 'RESOURCE_NOT_FOUND')),
    };
    const mounted = createMountedPage(api);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));

    const context = deliveryReadSessionContext(mounted.runtime.snapshot);
    if (context === undefined) throw new Error('Test session must be authenticated.');
    await mounted.queryClient.invalidateQueries({
      queryKey: deliveryReadQueryKey(deliveryDetailFixture.id, context),
      exact: true,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前身份无权访问'));
    expect(wrapper.text()).not.toContain('本地验证订单 950');

    await mounted.queryClient.invalidateQueries({
      queryKey: deliveryReadQueryKey(deliveryDetailFixture.id, context),
      exact: true,
    });
    if (!wrapper.text().includes('交付不可见')) {
      await wrapper.get('button').trigger('click');
    }
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付不可见'));
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    wrapper.unmount();
  });

  it('clears old content on session scope change and ignores the late response from the previous identity', async () => {
    const first = deferred<DeliveryV2>();
    const second = deferred<DeliveryV2>();
    const changedDelivery: DeliveryV2 = {
      ...deliveryDetailFixture,
      organizationId: 'org-2',
      order: {
        visibility: 'VISIBLE',
        type: 'ORDER',
        id: '00000000-0000-4000-8000-000000000952',
        label: '新组织订单',
        href: '/api/v2/orders/00000000-0000-4000-8000-000000000952',
      },
    };
    const api: DeliveryReadApi = {
      listDeliveries: vi.fn(),
      getDelivery: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
    };
    const mounted = createMountedPage(api);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(api.getDelivery).toHaveBeenCalledTimes(1));

    mounted.runtime.observeIdentity(identity('org-2', 2), { ...user, organizationId: 'org-2' });
    await vi.waitFor(() => expect(api.getDelivery).toHaveBeenCalledTimes(2));
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    expect(wrapper.text()).toContain('正在加载交付');

    second.resolve(changedDelivery);
    await vi.waitFor(() => expect(wrapper.text()).toContain('新组织订单'));
    first.resolve(deliveryDetailFixture);
    await flushPromises();

    expect(wrapper.text()).toContain('新组织订单');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    wrapper.unmount();
  });
});
