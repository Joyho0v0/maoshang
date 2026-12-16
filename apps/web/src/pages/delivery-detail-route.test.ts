import { flushPromises, mount } from '@vue/test-utils';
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
import { DELIVERY_PLAN_API_KEY, type DeliveryPlanApi } from '../core/delivery-plan-api';
import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { SessionRuntime } from '../core/session-runtime';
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

function createSessionRuntime(capabilities: readonly string[] = ['delivery.read']): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity: identity('org-1', 1, capabilities), csrfToken: 'csrf-1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-2' }),
    request: async () => ({ status: 200, data: {}, headers: {} }),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity('org-1', 1, capabilities));
  return runtime;
}

function createMountedPage(
  api: DeliveryReadApi,
  capabilities: readonly string[] = ['delivery.read'],
  planApi?: DeliveryPlanApi,
) {
  const runtime = createSessionRuntime(capabilities);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/deliveries/:deliveryId', component: DeliveryDetailRoute }],
  });
  const queryClient = runtime.queryClient;
  return {
    runtime,
    queryClient,
    router,
    mount: async () => {
      await router.push(`/deliveries/${deliveryDetailFixture.id}`);
      await router.isReady();
      return mount({ template: '<RouterView />' }, {
        global: {
          plugins: [router, [VueQueryPlugin, { queryClient }]],
          provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api, [DELIVERY_PLAN_API_KEY]: planApi },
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
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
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
