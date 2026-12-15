import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';

import { createGeneratedContractAdapter } from '../core/contract-adapter';
import { createStage9ReviewAdapter } from '../core/stage9-review-adapter';
import {
  createDeliveryReadApi,
  DELIVERY_READ_API_KEY,
  type DeliveryPageV2,
  type DeliveryReadApi,
} from '../core/delivery-read-api';
import { DomainApiError } from '../core/domain-api';
import { DELIVERY_READ_FIXTURE_RESPONSES, deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { configureStage9FixtureResponses } from '../core/stage9-fixtures';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

const user: SessionUser = { id: 'user-1', organizationId: 'org-1', displayName: 'User 1' };

function identity(organizationId = 'org-1', authzVersion = 1, capabilities: readonly string[] = ['delivery.read']): SessionIdentity {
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
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity('org-1', 1, capabilities), user);
  return runtime;
}

function deliveryPage(
  data: DeliveryPageV2['data'],
  nextCursor: string | null = null,
  hasNext = false,
): DeliveryPageV2 {
  return { data, page: { nextCursor, hasNext } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function problem(status: number, code: string, violations?: Array<{ field: string; code: string; message: string }>): DomainApiError {
  return new DomainApiError({ problem: {
    type: 'about:blank',
    title: status === 403 ? 'Forbidden' : 'Delivery service unavailable',
    status,
    code,
    retryable: status >= 500,
    ...(violations === undefined ? {} : { violations }),
  } });
}

describe('DeliveryListRoute', () => {
  afterEach(() => vi.unstubAllEnvs());

  function setup(
    api: DeliveryReadApi,
    capabilities: readonly string[] = ['delivery.read'],
    mode: 'fixture' | 'api' = 'fixture',
    runtime = createSessionRuntime(capabilities),
  ) {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_STAGE9_MODE', mode);
    const router = createAppRouter(createMemoryHistory(), runtime);
    const wrapperPromise = (async () => {
      await router.push('/deliveries');
      await router.isReady();
      return mount({ template: '<RouterView />' }, {
        global: {
          plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
          provide: { 'session-runtime': runtime, [DELIVERY_READ_API_KEY]: api },
        },
      });
    })();
    return { runtime, router, wrapperPromise };
  }

  it('renders the list through the generated adapter in explicit fixture mode', async () => {
    const disposeFixtures = configureStage9FixtureResponses(DELIVERY_READ_FIXTURE_RESPONSES);
    const fetchImpl = vi.fn();
    const adapter = createGeneratedContractAdapter({ fetch: fetchImpl });
    const runtime = createSessionRuntime(['delivery.read'], adapter.request);
    const mounted = setup(createDeliveryReadApi(runtime), ['delivery.read'], 'fixture', runtime);
    const wrapper = await mounted.wrapperPromise;

    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单'));
      expect(wrapper.findAll('.delivery-list__item')).toHaveLength(20);
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
      disposeFixtures();
    }
  });

  it('sends one same-origin list GET through the generated adapter in explicit api mode', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain('/api/v2/deliveries?');
      expect(init?.method).toBe('GET');
      return new Response(JSON.stringify(deliveryPage([deliveryDetailFixture])), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': '00000000-0000-4000-8000-000000000954',
          'Cache-Control': 'no-store',
        },
      });
    });
    const adapter = createGeneratedContractAdapter({ fetch: fetchImpl });
    const runtime = createSessionRuntime(['delivery.read'], adapter.request);
    const mounted = setup(createDeliveryReadApi(runtime), ['delivery.read'], 'api', runtime);
    const wrapper = await mounted.wrapperPromise;

    try {
      await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
      await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
      expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('/api/v2/deliveries?');
      expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({ method: 'GET', credentials: 'include' });
    } finally {
      wrapper.unmount();
    }
  });

  it('recovers a frozen Problem400 cursor violation through the application HTTP adapter', async () => {
    const nextCursor = 'v2.c3RhbGU.Y3Vyc29y';
    const requests: URLSearchParams[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input), window.location.origin);
      requests.push(new URLSearchParams(requestUrl.searchParams));
      if (requestUrl.searchParams.get('page[after]') === nextCursor) {
        return new Response(JSON.stringify({
          type: 'urn:autoflow:problem:validation-failed',
          title: 'Invalid cursor',
          status: 400,
          code: 'VALIDATION_FAILED',
          requestId: '00000000-0000-4000-8000-000000000954',
          retryable: false,
          meta: {
            kind: 'VALIDATION',
            violations: [{
              field: 'page[after]',
              code: 'INVALID_CURSOR',
              message: 'The cursor is no longer valid.',
            }],
          },
        }), {
          status: 400,
          headers: {
            'Content-Type': 'application/problem+json',
            'X-Request-ID': '00000000-0000-4000-8000-000000000954',
            'Cache-Control': 'no-store',
          },
        });
      }
      return new Response(JSON.stringify(deliveryPage([deliveryDetailFixture], nextCursor, true)), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': '00000000-0000-4000-8000-000000000954',
          'Cache-Control': 'no-store',
        },
      });
    });
    const adapter = createStage9ReviewAdapter({ mode: 'api', fetch: fetchImpl });
    const runtime = createSessionRuntime(['delivery.read'], adapter.request);
    const mounted = setup(createDeliveryReadApi(runtime), ['delivery.read'], 'api', runtime);
    const wrapper = await mounted.wrapperPromise;

    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await wrapper.get('select[aria-label="按交付状态筛选"]').setValue('BLOCKED');
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    await wrapper.get('select[aria-label="按里程碑筛选"]').setValue('SHIPPED');
    await vi.waitFor(() => expect(requests).toHaveLength(3));
    await wrapper.get('select[aria-label="交付排序"]').setValue('status,id');
    await vi.waitFor(() => expect(requests).toHaveLength(4));
    await vi.waitFor(() => expect(wrapper.find('button[aria-label="下一页"]').exists()).toBe(true));
    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.find('#delivery-list-invalid-cursor-heading').exists()).toBe(true));

    expect(wrapper.find('button[aria-label="重试交付列表"]').exists()).toBe(false);
    await wrapper.get('button[aria-label="返回交付列表首页"]').trigger('click');
    await vi.waitFor(() => expect(requests).toHaveLength(6));
    expect(requests[4]?.get('page[after]')).toBe(nextCursor);
    expect(requests[5]?.get('page[size]')).toBe('20');
    expect(requests[5]?.getAll('filter[status]')).toEqual(['BLOCKED']);
    expect(requests[5]?.getAll('filter[milestone]')).toEqual(['SHIPPED']);
    expect(requests[5]?.get('sort')).toBe('status,id');
    expect(requests[5]?.has('page[after]')).toBe(false);
    await vi.waitFor(() => expect(wrapper.find('.delivery-list__item').exists()).toBe(true));
    expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('retries a temporary service failure using the same continuation cursor', async () => {
    const requests: Array<Parameters<DeliveryReadApi['listDeliveries']>[0]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      listDeliveries: vi.fn(async (query = {}) => {
        requests.push(query);
        if (requests.length === 2) throw problem(503, 'UPSTREAM_UNAVAILABLE');
        return deliveryPage([deliveryDetailFixture], 'opaque-next', true);
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;
    await vi.waitFor(() => expect(wrapper.find('button[aria-label="下一页"]').exists()).toBe(true));

    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付服务暂时不可用'));
    await wrapper.get('button[aria-label="重试交付列表"]').trigger('click');
    await vi.waitFor(() => expect(api.listDeliveries).toHaveBeenCalledTimes(3));

    expect(requests[1]?.['page[after]']).toBe('opaque-next');
    expect(requests[2]?.['page[after]']).toBe('opaque-next');
    wrapper.unmount();
  });

  it('renders only server-visible evidence and navigates through the existing detail route', async () => {
    const listItem: DeliveryPageV2['data'][number] = {
      ...deliveryDetailFixture,
      evidence: [{
        id: '00000000-0000-4000-8000-000000000961',
        targetType: 'MILESTONE',
        targetId: '00000000-0000-4000-8000-000000000962',
        file: {
          fileId: '00000000-0000-4000-8000-000000000963',
          resourceType: 'DELIVERY',
          purpose: 'MILESTONE_EVIDENCE',
          status: 'AVAILABLE',
          statusHref: '/api/v2/files/00000000-0000-4000-8000-000000000963',
          downloadIntentHref: '/api/v2/files/00000000-0000-4000-8000-000000000963/download-intents',
          authorizationMode: 'LIVE_RESOURCE_RESOLVER',
        },
      }],
    };
    const api: DeliveryReadApi = {
      listDeliveries: vi.fn().mockResolvedValue(deliveryPage([listItem])),
      getDelivery: vi.fn().mockResolvedValue(deliveryDetailFixture),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;

    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
    expect(wrapper.text()).toContain('证据 1 项');
    expect(wrapper.text()).toContain('可用');
    expect(wrapper.text()).not.toContain('00000000-0000-4000-8000-000000000963');
    expect(api.listDeliveries).toHaveBeenCalledTimes(1);

    await wrapper.get(`a[href="/deliveries/${deliveryDetailFixture.id}"]`).trigger('click');
    await flushPromises();
    await vi.waitFor(() => expect(mounted.router.currentRoute.value.name).toBe('delivery-detail'));
    expect(api.getDelivery).toHaveBeenCalledWith(deliveryDetailFixture.id);

    await mounted.router.back();
    await flushPromises();
    await vi.waitFor(() => expect(mounted.router.currentRoute.value.name).toBe('deliveries'));
    expect(wrapper.text()).toContain('本地验证订单 950');
    wrapper.unmount();
  });

  it('keeps the pager usable on an empty continuation and clears its cursor after filters change', async () => {
    const requests: Array<Parameters<DeliveryReadApi['listDeliveries']>[0]> = [];
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      listDeliveries: vi.fn(async (query = {}) => {
        requests.push(query);
        if (query['page[after]'] === 'opaque-next') return deliveryPage([]);
        return deliveryPage([deliveryDetailFixture], 'opaque-next', true);
      }),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;
    await vi.waitFor(() => expect(wrapper.find('button[aria-label="下一页"]').exists()).toBe(true));

    await wrapper.get('button[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前筛选下没有交付。'));
    expect(wrapper.text()).toContain('当前筛选下没有交付。');
    expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeUndefined();

    await wrapper.get('button[aria-label="上一页"]').trigger('click');
    await vi.waitFor(() => expect(api.listDeliveries).toHaveBeenCalledTimes(3));
    expect(requests[2]?.['page[after]']).toBeUndefined();

    await wrapper.get('select[aria-label="按交付状态筛选"]').setValue('BLOCKED');
    await vi.waitFor(() => expect(api.listDeliveries).toHaveBeenCalledTimes(4));
    expect(requests[3]).toMatchObject({ 'page[size]': 20, 'filter[status]': ['BLOCKED'] });
    expect(requests[3]?.['page[after]']).toBeUndefined();
    wrapper.unmount();
  });

  it('clears the prior rows when a capable session receives a permission 403', async () => {
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      listDeliveries: vi.fn()
        .mockResolvedValueOnce(deliveryPage([deliveryDetailFixture]))
        .mockRejectedValueOnce(problem(403, 'PERMISSION_DENIED')),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;
    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));

    await wrapper.get('select[aria-label="按交付状态筛选"]').setValue('COMPLETED');
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前身份无权访问'));

    expect(wrapper.text()).not.toContain('本地验证订单 950');
    expect(api.listDeliveries).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('offers a retry after a service error and renders the recovered list', async () => {
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      listDeliveries: vi.fn()
        .mockRejectedValueOnce(problem(503, 'UPSTREAM_UNAVAILABLE'))
        .mockResolvedValueOnce(deliveryPage([deliveryDetailFixture])),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;
    await vi.waitFor(() => expect(wrapper.text()).toContain('交付服务暂时不可用'));

    await wrapper.get('button[aria-label="重试交付列表"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('本地验证订单 950'));
    expect(api.listDeliveries).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('hides late rows after the authenticated delivery scope changes', async () => {
    const first = deferred<DeliveryPageV2>();
    const second = deferred<DeliveryPageV2>();
    const api: DeliveryReadApi = {
      getDelivery: vi.fn(),
      getOrderDelivery: vi.fn(),
      listDeliveryActivity: vi.fn(),
      listDeliveries: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise),
    };
    const mounted = setup(api);
    const wrapper = await mounted.wrapperPromise;
    await vi.waitFor(() => expect(api.listDeliveries).toHaveBeenCalledTimes(1));

    mounted.runtime.observeIdentity(identity('org-2', 2), user);
    await vi.waitFor(() => expect(api.listDeliveries).toHaveBeenCalledTimes(2));
    await flushPromises();
    expect(wrapper.text()).toContain('正在读取当前身份可访问的交付。');
    expect(wrapper.text()).not.toContain('本地验证订单 950');

    const changedDelivery: DeliveryPageV2['data'][number] = {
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
    second.resolve(deliveryPage([changedDelivery]));
    await vi.waitFor(() => expect(wrapper.text()).toContain('新组织订单'));
    first.resolve(deliveryPage([deliveryDetailFixture]));
    await flushPromises();
    expect(wrapper.text()).toContain('新组织订单');
    expect(wrapper.text()).not.toContain('本地验证订单 950');
    wrapper.unmount();
  });

  it('does not request the list after a direct navigation without delivery.read', async () => {
    const api: DeliveryReadApi = { getDelivery: vi.fn(), getOrderDelivery: vi.fn(), listDeliveries: vi.fn(), listDeliveryActivity: vi.fn() };
    const mounted = setup(api, []);
    const wrapper = await mounted.wrapperPromise;
    await flushPromises();

    expect(mounted.router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
    expect(api.listDeliveries).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
