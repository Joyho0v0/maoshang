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

function createMountedPage(api: DeliveryReadApi) {
  const runtime = createSessionRuntime();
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
          provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api },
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
