import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  type DeliveryActivityPageV2,
  type DeliveryReadApi,
  type DeliveryV2,
} from '../core/delivery-read-api';
import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

const user: SessionUser = { id: 'delivery-user', organizationId: 'org-delivery', displayName: 'Delivery user' };
const orderId = '00000000-0000-4000-8000-000000000952';
const activityId = '00000000-0000-4000-8000-000000000971';

function identity(capabilities: readonly string[] = ['delivery.read']): SessionIdentity {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId: user.organizationId },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
}

function createRuntime(capabilities: readonly string[] = ['delivery.read']): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user, identity: identity(capabilities), csrfToken: 'csrf' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-next' }),
    request: async () => ({ status: 200, data: {}, headers: {} }),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity(capabilities), user);
  return runtime;
}

function activityPage(
  data: DeliveryActivityPageV2['data'],
  nextCursor: string | null = null,
  hasNext = false,
): DeliveryActivityPageV2 {
  return { data, page: { nextCursor, hasNext } };
}

function problem(status: number, code: string, meta?: Record<string, unknown>): DomainApiError {
  return new DomainApiError({ problem: {
    type: 'about:blank',
    title: status === 403 ? 'Forbidden' : 'Delivery unavailable',
    status,
    code,
    retryable: status >= 500,
    ...(meta === undefined ? {} : { meta }),
  } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function setup(api: DeliveryReadApi, capabilities: readonly string[] = ['delivery.read']) {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_STAGE9_MODE', 'api');
  const runtime = createRuntime(capabilities);
  const router = createAppRouter(createMemoryHistory(), runtime);
  return {
    runtime,
    router,
    async mount(path = `/orders/${orderId}/delivery`) {
      await router.push(path);
      await router.isReady();
      return mount({ template: '<RouterView />' }, {
        global: {
          plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
          provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api },
        },
      });
    },
  };
}

describe('Delivery order context and activity reads', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('loads order context through getOrderDelivery and pages current activity', async () => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const firstActivity: DeliveryActivityPageV2['data'][number] = {
      id: activityId,
      action: 'MILESTONE_COMPLETED',
      actor: { visibility: 'VISIBLE', id: user.id, label: '交付用户' },
      reason: null,
      note: '里程碑已确认',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000972',
    };
    const secondActivity: DeliveryActivityPageV2['data'][number] = {
      ...firstActivity,
      id: '00000000-0000-4000-8000-000000000973',
      action: 'DELIVERY_STARTED',
      note: null,
      occurredAt: '2026-12-13T08:30:00Z',
    };
    const activityQueries: Array<Parameters<DeliveryReadApi['listDeliveryActivity']>[1]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(async (_resource, query = {}) => {
        activityQueries.push(query);
        return query['page[after]'] === 'activity-next'
          ? activityPage([secondActivity])
          : activityPage([firstActivity], 'activity-next', true);
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('里程碑已确认'));
    expect(mounted.router.currentRoute.value.name).toBe('order-delivery');
    expect(api.getOrderDelivery).toHaveBeenCalledWith(orderId);
    expect(api.getDelivery).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('交付用户');
    expect(wrapper.text()).toContain('2026-12-14 08:30:00 UTC');
    expect(api.listDeliveryActivity).toHaveBeenCalledTimes(1);

    await wrapper.get('button[aria-label="下一页交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('DELIVERY_STARTED'));
    expect(activityQueries).toEqual([
      { 'page[size]': 20, sort: '-occurredAt,-id' },
      { 'page[size]': 20, 'page[after]': 'activity-next', sort: '-occurredAt,-id' },
    ]);
    wrapper.unmount();
  });

  it('does not read activity when the current Delivery projection omits delivery.readActivity', async () => {
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      getOrderDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount(`/deliveries/${deliveryDetailFixture.id}`);

    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
    expect(api.listDeliveryActivity).not.toHaveBeenCalled();
    expect(wrapper.find('[aria-label="交付活动分页"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('keeps the detail usable and exposes a retry when activity read fails', async () => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const recovered: DeliveryActivityPageV2['data'][number] = {
      id: activityId,
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'REDACTED', id: null, label: null },
      reason: null,
      note: null,
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000972',
    };
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(delivery),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn()
        .mockRejectedValueOnce(problem(503, 'UPSTREAM_UNAVAILABLE'))
        .mockResolvedValueOnce(activityPage([recovered])),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('交付活动读取失败'));
    expect(wrapper.text()).toContain('本地验证订单 950');
    await wrapper.get('button[aria-label="重试读取交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('DELIVERY_STARTED'));
    expect(api.listDeliveryActivity).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it.each([403, 404])('keeps old activity hidden and clears cached pages after a %s', async (status) => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const oldActivity: DeliveryActivityPageV2['data'][number] = {
      id: '00000000-0000-4000-8000-000000000980',
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'VISIBLE', id: user.id, label: '旧操作者' },
      reason: null,
      note: '旧权限活动备注',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000981',
    };
    const currentActivity: DeliveryActivityPageV2['data'][number] = {
      ...oldActivity,
      id: '00000000-0000-4000-8000-000000000982',
      note: '重新授权后的活动备注',
    };
    const retryFirstPage = deferred<DeliveryActivityPageV2>();
    const requests: Array<Parameters<DeliveryReadApi['listDeliveryActivity']>[1]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(delivery),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(async (_resource, query = {}) => {
        requests.push(query);
        if (query['page[after]'] !== undefined) throw problem(status, status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND');
        return requests.length === 1 ? activityPage([oldActivity], 'old-next', true) : retryFirstPage.promise;
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧权限活动备注'));
    await wrapper.get('button[aria-label="下一页交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付活动读取失败'));

    expect(wrapper.text()).not.toContain('旧权限活动备注');
    expect(wrapper.text()).not.toContain('旧操作者');
    expect(wrapper.get('button[aria-label="上一页交付活动"]').attributes('disabled')).toBeDefined();
    const cachedActivityPages = mounted.runtime.queryClient.getQueryCache().findAll().filter(({ queryKey }) => {
      const identityValue = queryKey[3];
      return queryKey[1] === 'deliveries' && queryKey[2] === 'activity'
        && typeof identityValue === 'object' && identityValue !== null
        && 'resourceId' in identityValue && identityValue.resourceId === delivery.id;
    });
    expect(cachedActivityPages.length).toBeGreaterThan(0);
    expect(cachedActivityPages.every((query) => query.state.data === undefined)).toBe(true);

    await wrapper.get('button[aria-label="重试读取交付活动"]').trigger('click');
    await vi.waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2]).toEqual({ 'page[size]': 20, sort: '-occurredAt,-id' });
    expect(wrapper.text()).not.toContain('旧权限活动备注');
    expect(wrapper.text()).not.toContain('旧操作者');
    expect(wrapper.get('button[aria-label="上一页交付活动"]').attributes('disabled')).toBeDefined();

    retryFirstPage.resolve(activityPage([currentActivity]));
    await vi.waitFor(() => expect(wrapper.text()).toContain('重新授权后的活动备注'));
    expect(wrapper.text()).not.toContain('旧权限活动备注');
    wrapper.unmount();
  });

  it('retries a transient activity failure with the same cursor', async () => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const activity: DeliveryActivityPageV2['data'][number] = {
      id: activityId,
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'REDACTED', id: null, label: null },
      reason: null,
      note: '重试后活动',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000972',
    };
    const requests: Array<Parameters<DeliveryReadApi['listDeliveryActivity']>[1]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(delivery),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(async (_resource, query = {}) => {
        requests.push(query);
        if (query['page[after]'] === 'retry-next' && requests.length === 2) {
          throw problem(503, 'UPSTREAM_UNAVAILABLE');
        }
        return query['page[after]'] === 'retry-next'
          ? activityPage([activity])
          : activityPage([], 'retry-next', true);
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(api.listDeliveryActivity).toHaveBeenCalledTimes(1));
    await wrapper.get('button[aria-label="下一页交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付活动读取失败'));
    await wrapper.get('button[aria-label="重试读取交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('重试后活动'));

    expect(requests).toEqual([
      { 'page[size]': 20, sort: '-occurredAt,-id' },
      { 'page[size]': 20, 'page[after]': 'retry-next', sort: '-occurredAt,-id' },
      { 'page[size]': 20, 'page[after]': 'retry-next', sort: '-occurredAt,-id' },
    ]);
    wrapper.unmount();
  });

  it('restarts from the first activity page after an INVALID_CURSOR response', async () => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const firstActivity: DeliveryActivityPageV2['data'][number] = {
      id: activityId,
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'REDACTED', id: null, label: null },
      reason: null,
      note: '已失效游标前的累积页',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000972',
    };
    const newFirstActivity: DeliveryActivityPageV2['data'][number] = {
      ...firstActivity,
      id: '00000000-0000-4000-8000-000000000983',
      note: '最新评论首页',
    };
    const freshFirstPage = deferred<DeliveryActivityPageV2>();
    const requests: Array<Parameters<DeliveryReadApi['listDeliveryActivity']>[1]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(delivery),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(async (_resource, query = {}) => {
        requests.push(query);
        if (query['page[after]'] === 'invalid-next') {
          throw problem(400, 'VALIDATION_FAILED', {
            kind: 'VALIDATION',
            violations: [{ field: 'page[after]', code: 'INVALID_CURSOR', message: 'Cursor expired.' }],
          });
        }
        return requests.length === 1 ? activityPage([firstActivity], 'invalid-next', true) : freshFirstPage.promise;
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('已失效游标前的累积页'));
    await wrapper.get('button[aria-label="下一页交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付活动读取失败'));
    const recover = wrapper.find('button[aria-label="重新从第一页读取交付活动"]');
    expect(recover.exists()).toBe(true);
    await recover.trigger('click');
    await vi.waitFor(() => expect(requests).toHaveLength(3));

    expect(requests[2]).toEqual({ 'page[size]': 20, sort: '-occurredAt,-id' });
    expect(wrapper.text()).not.toContain('已失效游标前的累积页');
    expect(wrapper.get('button[aria-label="上一页交付活动"]').attributes('disabled')).toBeDefined();
    freshFirstPage.resolve(activityPage([newFirstActivity]));
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新评论首页'));
    wrapper.unmount();
  });

  it('keeps ordinary validation errors on the generic activity retry path', async () => {
    const delivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.readActivity'] };
    const requests: Array<Parameters<DeliveryReadApi['listDeliveryActivity']>[1]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(delivery),
      getOrderDelivery: vi.fn().mockResolvedValue(delivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(async (_resource, query = {}) => {
        requests.push(query);
        if (query['page[after]'] !== undefined) throw problem(400, 'VALIDATION_FAILED', {
          kind: 'VALIDATION',
          violations: [{ field: 'page[size]', code: 'INVALID_RANGE', message: 'Invalid page size.' }],
        });
        return activityPage([], 'generic-next', true);
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(api.listDeliveryActivity).toHaveBeenCalledTimes(1));
    await wrapper.get('button[aria-label="下一页交付活动"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付活动读取失败'));

    expect(wrapper.find('button[aria-label="重新从第一页读取交付活动"]').exists()).toBe(false);
    expect(wrapper.find('button[aria-label="重试读取交付活动"]').exists()).toBe(true);
    expect(requests[1]?.['page[after]']).toBe('generic-next');
    await wrapper.get('button[aria-label="重试读取交付活动"]').trigger('click');
    await vi.waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2]?.['page[after]']).toBe('generic-next');
    wrapper.unmount();
  });

  it('discards a detail response from the previous delivery route', async () => {
    const first = deferred<DeliveryV2>();
    const second: DeliveryV2 = {
      ...deliveryDetailFixture,
      id: '00000000-0000-4000-8000-000000000974',
      order: {
        visibility: 'VISIBLE',
        type: 'ORDER',
        id: orderId,
        label: '第二个订单',
        href: `/api/v2/orders/${orderId}`,
      },
    };
    const api: DeliveryReadApi = {
      getDelivery: vi.fn((id: string) => id === deliveryDetailFixture.id ? first.promise : Promise.resolve(second)),
      getOrderDelivery: vi.fn(),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount(`/deliveries/${deliveryDetailFixture.id}`);
    await vi.waitFor(() => expect(api.getDelivery).toHaveBeenCalledTimes(1));

    await mounted.router.push(`/deliveries/${second.id}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('第二个订单'));
    first.resolve(deliveryDetailFixture);
    await flushPromises();

    expect(wrapper.text()).toContain('第二个订单');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    wrapper.unmount();
  });

  it('ignores a late activity page after navigating from the order context to another delivery', async () => {
    const pendingActivity = deferred<DeliveryActivityPageV2>();
    const firstDelivery: DeliveryV2 = {
      ...deliveryDetailFixture,
      capabilities: ['delivery.readActivity'],
    };
    const secondDelivery: DeliveryV2 = {
      ...deliveryDetailFixture,
      id: '00000000-0000-4000-8000-000000000975',
      order: {
        visibility: 'VISIBLE',
        type: 'ORDER',
        id: '00000000-0000-4000-8000-000000000976',
        label: '当前订单活动',
        href: '/api/v2/orders/00000000-0000-4000-8000-000000000976',
      },
      capabilities: ['delivery.readActivity'],
    };
    const currentActivity: DeliveryActivityPageV2['data'][number] = {
      id: '00000000-0000-4000-8000-000000000977',
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'REDACTED', id: null, label: null },
      reason: null,
      note: '当前订单活动内容',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000978',
    };
    const api: DeliveryReadApi = {
      getDelivery: vi.fn().mockResolvedValue(secondDelivery),
      getOrderDelivery: vi.fn().mockResolvedValue(firstDelivery),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn((resource) => resource.id === firstDelivery.id
        ? pendingActivity.promise
        : Promise.resolve(activityPage([currentActivity]))),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();
    await vi.waitFor(() => expect(api.listDeliveryActivity).toHaveBeenCalledTimes(1));

    await mounted.router.push(`/deliveries/${secondDelivery.id}`);
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前订单活动内容'));
    pendingActivity.resolve(activityPage([{
      ...currentActivity,
      id: '00000000-0000-4000-8000-000000000979',
      note: '旧订单迟到活动',
    }]));
    await flushPromises();

    expect(wrapper.text()).toContain('当前订单活动内容');
    expect(wrapper.text()).not.toContain('旧订单迟到活动');
    wrapper.unmount();
  });

  it('renders a generic hidden state for an order delivery 404', async () => {
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn().mockRejectedValue(problem(404, 'RESOURCE_NOT_FOUND')),
      listDeliveries: vi.fn(),
      listDeliveryActivity: vi.fn(),
    };
    const mounted = setup(api);
    const wrapper = await mounted.mount();

    await vi.waitFor(() => expect(wrapper.text()).toContain('交付不可见'));
    expect(wrapper.text()).not.toContain(orderId);
    expect(api.listDeliveryActivity).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
