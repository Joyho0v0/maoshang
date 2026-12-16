import { flushPromises, mount } from '@vue/test-utils';
import { focusManager } from '@tanstack/query-core';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  type DeliveryActivityPageV2,
  type DeliveryReadApi,
  type DeliveryV2,
} from '../core/delivery-read-api';
import { DELIVERY_PLAN_API_KEY, type DeliveryPlanApi } from '../core/delivery-plan-api';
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


describe('PLAN-04 activity response and current detail', () => {
  const editable: DeliveryV2 = {
    ...deliveryDetailFixture,
    status: 'BLOCKED',
    capabilities: ['delivery.readActivity', 'delivery.update'],
  };
  const planCapabilities = ['delivery.read', 'delivery.update'];
  const verifiedActivityPage: DeliveryActivityPageV2 = {
    data: [{
      id: '00000000-0000-4000-8000-000000000982',
      action: 'DELIVERY_STARTED',
      actor: { visibility: 'REDACTED', id: null, label: null },
      reason: null,
      note: '现权活动备注',
      occurredAt: '2026-12-14T08:30:00Z',
      requestId: '00000000-0000-4000-8000-000000000981',
    }],
    page: { nextCursor: null, hasNext: false },
  };
  const detailApi = (getDeliveryWithEtag: DeliveryReadApi['getDeliveryWithEtag']): DeliveryReadApi => ({
    ...(getDeliveryWithEtag === undefined ? {} : { getDeliveryWithEtag }),
    getDelivery: vi.fn().mockResolvedValue(editable),
    getOrderDelivery: vi.fn(),
    listDeliveries: vi.fn(),
    listDeliveryActivity: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
  });

  it('restores explicit confirmation after a superseded activity response and the current strong detail plus activity', async () => {
    const activity = deferred<DeliveryActivityPageV2>();
    const currentActivity = deferred<DeliveryActivityPageV2>();
    const emptyActivity: DeliveryActivityPageV2 = { data: [], page: { nextCursor: null, hasNext: false } };
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 2 }, etag: '"v2"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 3 } })
      .mockResolvedValue({ data: { ...editable, version: 3 }, etag: '"v3"' });
    const list = vi.fn().mockResolvedValueOnce(emptyActivity).mockReturnValueOnce(activity.promise).mockReturnValue(currentActivity.promise);
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')) };
    const page = createMountedPage({ ...detailApi(get), listDeliveryActivity: list }, planCapabilities, planApi);
    const wrapper = await page.mount();
    const wasFocused = focusManager.isFocused();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      const activitySection = wrapper.get('section[aria-labelledby="delivery-activity-heading"]');
      expect(activitySection.text()).toContain('暂无交付活动。');
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('preserve conflict draft');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(wrapper.text()).toContain('缺少强版本标记'));
      expect(activitySection.text()).not.toContain('暂无交付活动。');
      activity.resolve(emptyActivity);
      await flushPromises();
      const activityAfterSupersededResponse = activitySection.text();
      expect(wrapper.text()).not.toContain('交付活动读取失败');
      expect(wrapper.text()).not.toContain('最新详情不再允许编辑该计划');
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', 'preserve conflict draft');
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => {
        expect(get).toHaveBeenCalledTimes(4);
        expect(list.mock.calls.length).toBeGreaterThanOrEqual(3);
      });
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      currentActivity.resolve(emptyActivity);
      await vi.waitFor(() => expect(activitySection.text()).toContain('暂无交付活动。'));
      await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', 'preserve conflict draft');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(planApi.updateDelivery).toHaveBeenCalledTimes(2));
      expect(vi.mocked(planApi.updateDelivery).mock.calls[1]).toContain('"v3"');
      expect(activityAfterSupersededResponse).not.toContain('暂无交付活动。');
    } finally {
      wrapper.unmount();
      focusManager.setFocused(wasFocused);
    }
  });

  it('restores explicit confirmation after a superseded activity 403 and the current strong detail plus activity', async () => {
    const activity = deferred<DeliveryActivityPageV2>();
    const currentActivity = deferred<DeliveryActivityPageV2>();
    const emptyActivity: DeliveryActivityPageV2 = { data: [], page: { nextCursor: null, hasNext: false } };
    const get = vi.fn()
      .mockResolvedValueOnce({ data: editable, etag: '"v1"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 2 }, etag: '"v2"' })
      .mockResolvedValueOnce({ data: { ...editable, version: 3 } })
      .mockResolvedValue({ data: { ...editable, version: 3 }, etag: '"v3"' });
    const list = vi.fn().mockResolvedValueOnce(emptyActivity).mockReturnValueOnce(activity.promise).mockReturnValue(currentActivity.promise);
    const planApi: DeliveryPlanApi = { updateDelivery: vi.fn().mockRejectedValue(problem(412, 'PRECONDITION_FAILED')) };
    const page = createMountedPage({ ...detailApi(get), listDeliveryActivity: list }, planCapabilities, planApi);
    const wrapper = await page.mount();
    const wasFocused = focusManager.isFocused();
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('编辑计划'));
      const activitySection = wrapper.get('section[aria-labelledby="delivery-activity-heading"]');
      expect(activitySection.text()).toContain('暂无交付活动。');
      await wrapper.get('button').trigger('click');
      await wrapper.get('input[type="text"]').setValue('preserve conflict draft');
      await wrapper.get('form').trigger('submit');
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => expect(wrapper.text()).toContain('缺少强版本标记'));
      expect(activitySection.text()).not.toContain('暂无交付活动。');
      activity.reject(problem(403, 'FORBIDDEN'));
      await flushPromises();
      const activityAfterSupersededResponse = activitySection.text();
      expect(wrapper.text()).not.toContain('交付活动读取失败');
      expect(wrapper.text()).not.toContain('最新详情不再允许编辑该计划');
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', 'preserve conflict draft');
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.waitFor(() => {
        expect(get).toHaveBeenCalledTimes(4);
        expect(list.mock.calls.length).toBeGreaterThanOrEqual(3);
      });
      expect(wrapper.text()).not.toContain('确认使用新版本保存');
      currentActivity.resolve(verifiedActivityPage);
      await vi.waitFor(() => expect(activitySection.text()).toContain('现权活动备注'));
      await vi.waitFor(() => expect(wrapper.text()).toContain('确认使用新版本保存'));
      expect(wrapper.get('input[type="text"]').element).toHaveProperty('value', 'preserve conflict draft');
      expect(planApi.updateDelivery).toHaveBeenCalledOnce();
      await wrapper.get('button.button--primary').trigger('click');
      await vi.waitFor(() => expect(planApi.updateDelivery).toHaveBeenCalledTimes(2));
      expect(vi.mocked(planApi.updateDelivery).mock.calls[1]).toContain('"v3"');
      expect(activityAfterSupersededResponse).not.toContain('暂无交付活动。');
    } finally {
      wrapper.unmount();
      focusManager.setFocused(wasFocused);
    }
  });

});
