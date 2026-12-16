import { flushPromises, mount } from '@vue/test-utils';
import { focusManager } from '@tanstack/query-core';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  type DeliveryActivityPageV2,
  type DeliveryReadApi,
  type DeliveryV2,
} from '../core/delivery-read-api';
import { createDeliveryPlanApi, DELIVERY_PLAN_API_KEY, type DeliveryPlanApi } from '../core/delivery-plan-api';
import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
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


describe('independent PLAN-02/04/06 probes', () => {
  const editable: DeliveryV2 = {
    ...deliveryDetailFixture,
    status: 'BLOCKED',
    capabilities: ['delivery.readActivity', 'delivery.update'],
  };
  const currentPath = '/deliveries/' + editable.id;
  const planCapabilities = ['delivery.read', 'delivery.update'];
  const detailApi = (getDeliveryWithEtag: DeliveryReadApi['getDeliveryWithEtag']): DeliveryReadApi => ({
    ...(getDeliveryWithEtag === undefined ? {} : { getDeliveryWithEtag }),
    getDelivery: vi.fn().mockResolvedValue(editable),
    getOrderDelivery: vi.fn(),
    listDeliveries: vi.fn(),
    listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
  });

  it('does not open edit from a hot GET begun before a late successful PATCH', async () => {
    const patch = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    const preReceiptRead = deferred<{ data: DeliveryV2; etag: string }>();
    const postReceiptRead = deferred<{ data: DeliveryV2; etag: string }>();
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockReturnValueOnce(preReceiptRead.promise)
      .mockReturnValue(postReceiptRead.promise);
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      return input.method === 'PATCH' ? patch.promise : { status: 200, data: {}, headers: {} };
    };
    const page = createMountedPage(detailApi(get), planCapabilities, createDeliveryPlanApi, currentPath, request);
    const wrapper = await page.mount();
    const button = (label: string) => wrapper.findAll('button').find((item) => item.text() === label);
    try {
      await vi.waitFor(() => expect(button('编辑计划')).toBeDefined());
      await button('编辑计划')!.trigger('click');
      await wrapper.get('input[type="text"]').setValue('first write');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1));
      await page.router.push('/away');
      await page.router.push(currentPath);
      await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2));
      patch.resolve({ status: 200, data: { ...editable, version: 2 }, headers: { ETag: '"v2"' } });
      await vi.waitFor(() => expect(wrapper.text()).toContain('计划更新已确认'));
      preReceiptRead.resolve({ data: editable, etag: '"v1"' });
      await flushPromises();

      const unexpectedEdit = button('编辑计划');
      if (unexpectedEdit !== undefined) {
        await unexpectedEdit.trigger('click');
        await wrapper.get('input[type="text"]').setValue('second write');
        await wrapper.get('form').trigger('submit');
        await wrapper.get('button.button--primary').trigger('click');
        await flushPromises();
      }
      const patches = requests.filter((item) => item.method === 'PATCH');
      expect(patches.map((item) => item.etag)).toEqual(['"v1"']);
      expect(unexpectedEdit).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });

  it.each([false, true])('does not restore a failed command after conflict and remount (recover=%s)', async (recover) => {
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockResolvedValue({ data: { ...editable, version: 2 }, etag: '"v2"' });
    const requests: Parameters<ContractAdapter['request']>[0][] = [];
    const failure = { status: 412, code: 'PRECONDITION_FAILED', title: 'Version changed', type: 'about:blank', retryable: false };
    const request: ContractAdapter['request'] = async (input) => {
      requests.push(input);
      if (input.method === 'PATCH') {
        if (recover) return { status: 202, data: {}, headers: {} };
        throw problem(412, 'PRECONDITION_FAILED');
      }
      return { status: 200, data: {
        commandId: '00000000-0000-4000-8000-000000000511',
        operationId: 'updateDeliveryV2', state: 'FAILED',
        startedAt: '2026-12-16T12:00:00Z', completedAt: '2026-12-16T12:00:01Z', expiresAt: '2030-01-01T00:05:00Z',
        retryAfterMs: 0, httpStatus: 412, resource: null, resultHref: null, problem: failure,
      }, headers: {} };
    };
    const page = createMountedPage(detailApi(get), planCapabilities, createDeliveryPlanApi, currentPath, request);
    const wrapper = await page.mount();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('conflict draft');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      if (recover) {
        await vi.waitFor(() => expect(wrapper.text()).toContain('查询原计划命令状态'));
        await wrapper.get('.delivery-plan-pending button').trigger('click');
      }
      await vi.waitFor(() => {
        expect(wrapper.text()).toContain('确认使用新版本保存');
        expect(page.runtime.pendingCommands.list()[0]?.status).toBe('failed');
      });
      await page.router.push('/away');
      await page.router.push(currentPath);
      await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(3));
      await flushPromises();
      expect(requests.filter((item) => item.method === 'PATCH')).toHaveLength(1);
      expect(wrapper.text()).not.toContain('查询原计划命令状态');
      expect(wrapper.text()).toContain('编辑计划');
    } finally {
      wrapper.unmount();
    }
  });

  it('does not let activity tied to the prior detail clear the conflict draft while the newest detail has no strong ETag', async () => {
    const activity = deferred<DeliveryActivityPageV2>();
    const emptyActivity: DeliveryActivityPageV2 = { data: [], page: { nextCursor: null, hasNext: false } };
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 2 }, etag: '"v2"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 3 } })
      .mockResolvedValue({ data: { ...editable, version: 3 }, etag: '"v3"' });
    const list = vi.fn().mockResolvedValueOnce(emptyActivity).mockReturnValueOnce(activity.promise).mockResolvedValue(emptyActivity);
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')) };
    const page = createMountedPage({ ...detailApi(get), listDeliveryActivity: list }, planCapabilities, planApi);
    const wrapper = await page.mount();
    const wasFocused = focusManager.isFocused();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('preserve conflict draft');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(wrapper.text()).toContain('缺少强版本标记'));
      activity.resolve(emptyActivity);
      await flushPromises();
      expect(wrapper.text()).not.toContain('最新详情不再允许编辑该计划');
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', 'preserve conflict draft');
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    } finally {
      wrapper.unmount();
      focusManager.setFocused(wasFocused);
    }
  });

  it('shows a late success receipt when the return has no cached detail and the GET fails', async () => {
    const patch = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'));
    const request: ContractAdapter['request'] = async () => patch.promise;
    const page = createMountedPage(detailApi(get), planCapabilities, createDeliveryPlanApi, currentPath, request);
    const wrapper = await page.mount();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('cold cache location');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(page.runtime.pendingCommands.list()).toHaveLength(1));
      await page.router.push('/away');
      const context = deliveryReadSessionContext(page.runtime.snapshot)!;
      page.queryClient.removeQueries({ queryKey: deliveryReadQueryKey(editable.id, context), exact: true });
      patch.resolve({ status: 200, data: { ...editable, version: 2 }, headers: { ETag: '"v2"' } });
      await flushPromises();
      await page.router.push(currentPath);
      await vi.waitFor(() => expect(wrapper.text()).toMatch(/交付服务暂时不可用|交付读取失败/));
      expect(wrapper.text()).toContain('重试读取交付详情');
      expect(wrapper.text()).not.toContain('编辑计划');
      expect(wrapper.text()).toMatch(/计划更新已确认|计划已保存/);
    } finally {
      wrapper.unmount();
    }
  });

  it('keeps the save receipt visible when the accepted detail has no pending milestone', async () => {
    const completed: DeliveryV2 = {
      ...editable,
      currentMilestone: 'RECEIVED',
      milestones: editable.milestones.map((milestone) => ({
        ...milestone,
        status: 'COMPLETED',
        actualAt: milestone.actualAt ?? '2026-12-20T08:00:00Z',
      })),
    };
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockResolvedValueOnce({ data: completed, etag: '"v2"' });
    const planApi: DeliveryPlanApi = {
      updateDelivery: vi.fn().mockResolvedValue({ kind: 'resource', data: completed, etag: '"v2"' }),
    };
    const page = createMountedPage(detailApi(get), planCapabilities, planApi);
    const wrapper = await page.mount();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('complete plan');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');

      await vi.waitFor(() => expect(wrapper.text()).toContain('计划已保存，详情和活动已重新读取。'));
      expect(wrapper.text()).not.toContain('编辑计划');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
    } finally {
      wrapper.unmount();
    }
  });
});
