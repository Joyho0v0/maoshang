import { flushPromises, mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';
import { defineComponent, h } from 'vue';

import { DomainApiError } from '../core/domain-api';
import { INVENTORY_API_KEY, type InventoryReceivablesApi } from '../core/inventory-api';
import { createFixtureInventoryApi } from '../core/inventory-fixtures';
import { createProductionInventoryApi } from '../core/inventory-api-production';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import InventoryOperationFormPage from './InventoryOperationFormPage.vue';

const SKU_ID = '00000000-0000-4000-8000-000000000301';
const LOCATION_ID = '00000000-0000-4000-8000-000000000601';
const OPERATION_ID = '00000000-0000-4000-8000-000000000901';
const USER: SessionUser = { id: '00000000-0000-4000-8000-000000000002', organizationId: '00000000-0000-4000-8000-000000000001', displayName: 'Inventory writer' };
const LIST_PAGE = defineComponent({ setup: () => () => h('main', 'Inventory list') });

type ScopeType = 'OWN' | 'GROUP_SET' | 'ALL_ORG';

function identity(
  capabilities: readonly string[] = ['inventory.adjust'],
  grants: readonly { resourceType: string; scopeType: ScopeType; groupIds?: readonly string[] }[] = [{ resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }],
  userId = USER.id,
): SessionIdentity {
  return {
    userId,
    organizationId: USER.organizationId,
    capabilities: [...capabilities],
    scopeSummary: { organizationId: USER.organizationId, grants },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
}

function createRuntime(sessionIdentity = identity()): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user: USER, identity: sessionIdentity, csrfToken: 'csrf-test' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-test' }),
    request: async () => ({ status: 200, data: {}, headers: {} }),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(sessionIdentity, USER);
  return runtime;
}

function createProductionRuntime(request: ContractAdapter['request']) {
  const sessionIdentity = identity();
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user: USER, identity: sessionIdentity, csrfToken: 'csrf-test' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-test' }),
    rotateCsrfV2: async () => ({ csrfToken: 'csrf-v2-test' }),
    request,
  };
  const runtime = new SessionRuntime(adapter, { sleep: async () => undefined });
  runtime.observeIdentity(sessionIdentity, USER);
  return { runtime, api: createProductionInventoryApi(runtime) };
}

async function mountForm(
  path: '/inventory/operations/new/initial-receipt' | '/inventory/operations/new/receipt' | '/inventory/operations/new/adjustment',
  options: { api?: InventoryReceivablesApi; runtime?: SessionRuntime; attachTo?: boolean } = {},
) {
  const api = options.api ?? createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/inventory/operations/new/initial-receipt', component: InventoryOperationFormPage },
      { path: '/inventory/operations/new/receipt', component: InventoryOperationFormPage },
      { path: '/inventory/operations/new/adjustment', component: InventoryOperationFormPage },
      { path: '/inventory/operations/:operationId', component: InventoryOperationFormPage },
      { path: '/inventory', component: LIST_PAGE },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(InventoryOperationFormPage, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: new QueryClient() }]],
      provide: {
        [INVENTORY_API_KEY as symbol]: api,
        ...(options.runtime === undefined ? {} : { 'session-runtime': options.runtime }),
      },
    },
    ...(options.attachTo === true ? { attachTo: document.body } : {}),
  });
  await flushPromises();
  return { api, router, wrapper };
}

function fillCommonFields(wrapper: ReturnType<typeof mount>) {
  return Promise.all([
    wrapper.get('#operation-sku').setValue(SKU_ID),
    wrapper.get('#operation-location').setValue(LOCATION_ID),
  ]);
}

describe('inventory operation location input', () => {
  it('disables submit until fields and current authorization are valid', async () => {
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { runtime: createRuntime() });
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();

    await fillCommonFields(wrapper);
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
  });

  it('disables submit when the capability is absent even with valid fields', async () => {
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', {
      runtime: createRuntime(identity([], [{ resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }])),
    });
    await fillCommonFields(wrapper);

    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
  });

  it.each([
    { name: 'OWN', grants: [{ resourceType: 'INVENTORY', scopeType: 'OWN' as const, groupIds: [] }] },
    { name: 'empty GROUP_SET', grants: [{ resourceType: 'INVENTORY', scopeType: 'GROUP_SET' as const, groupIds: [] }] },
  ])('shows the $name scope rejection before submit on every create route', async ({ grants }) => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const writes = [vi.spyOn(api, 'createInitialReceipt'), vi.spyOn(api, 'createReceipt'), vi.spyOn(api, 'createAdjustment')];
    const runtime = createRuntime(identity(['inventory.adjust'], grants));

    for (const path of [
      '/inventory/operations/new/initial-receipt',
      '/inventory/operations/new/receipt',
      '/inventory/operations/new/adjustment',
    ] as const) {
      const { wrapper } = await mountForm(path, { api, runtime });
      await fillCommonFields(wrapper);

      expect(wrapper.get('.authorization-error').text()).toContain('当前授权范围不能执行');
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();

      await wrapper.get('form').trigger('submit');
      expect(writes.every((write) => write.mock.calls.length === 0)).toBe(true);
      wrapper.unmount();
    }
  });

  it('hides the rejection and permits one write after scope recovers to ALL_ORG', async () => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt');
    const runtime = createRuntime(identity(['inventory.adjust'], [{ resourceType: 'INVENTORY', scopeType: 'OWN', groupIds: [] }]));
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(wrapper);

    expect(wrapper.find('.authorization-error').exists()).toBe(true);
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();

    runtime.observeIdentity(identity(['inventory.adjust'], [{ resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }]), USER);
    await flushPromises();

    expect(wrapper.find('.authorization-error').exists()).toBe(false);
    await fillCommonFields(wrapper);
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(createReceipt).toHaveBeenCalledTimes(1);
  });

  it.each([
    '/inventory/operations/new/initial-receipt',
    '/inventory/operations/new/receipt',
    '/inventory/operations/new/adjustment',
  ] as const)('starts %s with an empty location and no location lookup', async (path) => {
    const { wrapper } = await mountForm(path, { runtime: createRuntime() });

    expect((wrapper.get('#operation-location').element as HTMLInputElement).value).toBe('');
    expect(wrapper.get('#operation-location').attributes('name')).toBe('locationId');
    expect(wrapper.get('#operation-location').attributes('autocomplete')).toBe('off');
    expect(wrapper.text()).toContain('请填写当前身份获准操作的真实地点 UUID');
    expect(wrapper.findAll('[data-location-lookup]')).toHaveLength(0);
  });

  it.each([
    '/inventory/operations/new/initial-receipt',
    '/inventory/operations/new/receipt',
    '/inventory/operations/new/adjustment',
  ] as const)('rejects an empty or malformed location without a write', async (path) => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const writes = [vi.spyOn(api, 'createInitialReceipt'), vi.spyOn(api, 'createReceipt'), vi.spyOn(api, 'createAdjustment')];
    const { wrapper } = await mountForm(path, { api, runtime: createRuntime() });
    await wrapper.get('#operation-sku').setValue(SKU_ID);
    await wrapper.get('#operation-location').setValue('not-a-uuid');
    await wrapper.get('form').trigger('submit');

    expect(wrapper.get('[role="alert"]').text()).toContain('地点 UUID 格式不正确');
    expect(wrapper.get('#operation-location').attributes('aria-invalid')).toBe('true');
    expect(writes.every((write) => write.mock.calls.length === 0)).toBe(true);

    await wrapper.get('#operation-location').setValue('   ');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.get('[role="alert"]').text()).toContain('请填写真实地点 UUID');
    expect(writes.every((write) => write.mock.calls.length === 0)).toBe(true);
  });

  it('clears the location when the create kind changes', async () => {
    const { router, wrapper } = await mountForm('/inventory/operations/new/receipt', { runtime: createRuntime() });
    await wrapper.get('#operation-location').setValue(LOCATION_ID);

    await router.push('/inventory/operations/new/adjustment');
    await flushPromises();

    expect((wrapper.get('#operation-location').element as HTMLInputElement).value).toBe('');
  });

  it('uses the selected location only and does not read balances to fill it', async () => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const balanceRead = vi.spyOn(api, 'listBalances');
    const createReceipt = vi.spyOn(api, 'createReceipt');
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime: createRuntime() });
    await fillCommonFields(wrapper);
    await wrapper.get('#operation-location').setValue(`  ${LOCATION_ID}  `);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(balanceRead).not.toHaveBeenCalled();
    expect(createReceipt).toHaveBeenCalledWith(expect.objectContaining({ lines: [expect.objectContaining({ locationId: LOCATION_ID })] }));
  });

  it('focuses the error summary after an invalid location submission', async () => {
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { runtime: createRuntime(), attachTo: true });
    await wrapper.get('#operation-sku').setValue(SKU_ID);
    await wrapper.get('#operation-location').setValue('not-a-uuid');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(document.activeElement).toBe(wrapper.get('.form-error-summary').element);
    wrapper.unmount();
  });

  it('uses organization ALL_ORG only when the inventory grant is absent', async () => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt');
    const runtime = createRuntime(identity(['inventory.adjust'], [{ resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }]));
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(createReceipt).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the session snapshot is not provided', async () => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt');
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');

    expect(createReceipt).not.toHaveBeenCalled();
    expect(wrapper.get('.authorization-error').text()).toContain('当前授权范围不能执行');
  });

  it.each([
    { name: 'missing inventory grant', grants: [{ resourceType: 'ORGANIZATION', scopeType: 'OWN' as const, groupIds: [] }] },
    { name: 'narrow inventory grant', grants: [{ resourceType: 'INVENTORY', scopeType: 'GROUP_SET' as const, groupIds: [] }, { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG' as const, groupIds: [] }] },
  ])('fails closed for $name without a write', async ({ grants }) => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt');
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime: createRuntime(identity(['inventory.adjust'], grants)) });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');

    expect(createReceipt).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toContain('当前授权范围不能执行');
  });

  it('clears the draft and ignores an old operation after the session epoch changes', async () => {
    let resolveCreate!: (value: Awaited<ReturnType<InventoryReceivablesApi['createReceipt']>>) => void;
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    vi.spyOn(api, 'createReceipt').mockImplementation(() => new Promise((resolve) => { resolveCreate = resolve; }));
    const runtime = createRuntime();
    const { wrapper, router } = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(wrapper);
    const submit = wrapper.get('form').trigger('submit');
    await flushPromises();

    runtime.observeIdentity(identity(['inventory.adjust'], [{ resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }], '00000000-0000-4000-8000-000000000004'), {
      id: '00000000-0000-4000-8000-000000000004', organizationId: USER.organizationId, displayName: 'New user',
    });
    await flushPromises();
    expect((wrapper.get('#operation-location').element as HTMLInputElement).value).toBe('');
    expect((wrapper.get('#operation-sku').element as HTMLInputElement).value).toBe('');

    resolveCreate({ kind: 'resource', data: { id: OPERATION_ID } } as never);
    await submit;
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/inventory/operations/new/receipt');
    expect(wrapper.find('.success-notice').exists()).toBe(false);
    expect(wrapper.get('.session-notice').text()).toContain('身份或授权范围已变化');
  });

  it('redirects to the operation detail only when inventory read is present', async () => {
    const { router, wrapper } = await mountForm('/inventory/operations/new/receipt', {
      api: createFixtureInventoryApi({ capabilities: ['inventory.adjust', 'inventory.read'] }),
      runtime: createRuntime(identity(['inventory.adjust', 'inventory.read'])),
    });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.path).toBe(`/inventory/operations/${OPERATION_ID}`);
  });

  it('shows a safe structured 404 and does not create again for an unchanged body', async () => {
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt').mockRejectedValue(new DomainApiError({
      problem: {
        type: 'urn:autoflow:problem:resource-not-found',
        title: 'internal detail must not render',
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        requestId: 'request-404',
        detail: 'sensitive detail',
        meta: { location: LOCATION_ID },
      },
    }));
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime: createRuntime() });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain('资源不存在或不可见');
    expect(wrapper.get('[role="alert"]').text()).toContain('RESOURCE_NOT_FOUND');
    expect(wrapper.get('[role="alert"]').text()).toContain('请求编号：request-404');
    expect(wrapper.get('[role="alert"]').text()).not.toContain('sensitive detail');
    expect(wrapper.get('.problem-safe-explanation').text()).toContain('请核对 SKU、地点及当前授权范围后再提交');
    expect((wrapper.get('#operation-location').element as HTMLInputElement).value).toBe(LOCATION_ID);

    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(createReceipt).toHaveBeenCalledTimes(1);

    await wrapper.get('#operation-location').setValue('00000000-0000-4000-8000-000000000602');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(createReceipt).toHaveBeenCalledTimes(2);
  });

  it('keeps an unknown result on the original pending command instead of creating a new key', async () => {
    const recover = vi.fn().mockRejectedValue(new DomainApiError({
      problem: { type: 'about:blank', title: '暂时无法确认', status: 503, code: 'DEPENDENCY_UNAVAILABLE', requestId: 'request-503' },
    }));
    const pending = {
      kind: 'pending', commandId: 'command-1', operationId: 'createInventoryReceiptV2', idempotencyKey: 'idem-1',
      state: 'RESULT_UNKNOWN', recover,
    } as never;
    const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust'] });
    const createReceipt = vi.spyOn(api, 'createReceipt').mockResolvedValue(pending);
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime: createRuntime() });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(createReceipt).toHaveBeenCalledTimes(1);
    expect(recover).toHaveBeenCalledTimes(1);
    expect(wrapper.get('.button').attributes('disabled')).toBeDefined();
    await wrapper.get('form').trigger('submit');
    expect(createReceipt).toHaveBeenCalledTimes(1);
    await wrapper.get('button[type="button"]').trigger('click');
    expect(recover).toHaveBeenCalledTimes(2);
    expect(createReceipt).toHaveBeenCalledTimes(1);
  });

  it('restores a real runtime pending command after leaving and re-entering without a second create', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => {
      throw { type: 'about:blank', title: '暂时无法确认', status: 503, code: 'DEPENDENCY_UNAVAILABLE', requestId: 'request-503' };
    });
    const { runtime, api } = createProductionRuntime(request);
    const first = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(first.wrapper);
    const firstSubmit = first.wrapper.get('form').trigger('submit');
    await flushPromises();
    await firstSubmit;
    await flushPromises();
    expect(runtime.pendingCommands.list()).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(2);
    const initialRequest = request.mock.calls[0]?.[0];
    first.wrapper.unmount();

    const second = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    expect((second.wrapper.get('#operation-location').element as HTMLInputElement).value).toBe(LOCATION_ID);
    expect(second.wrapper.get('#operation-location').attributes('disabled')).toBeDefined();
    expect(second.wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    await second.wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      operationId: 'createInventoryReceiptV2',
      idempotencyKey: initialRequest?.idempotencyKey,
      body: initialRequest?.body,
      apiVersion: 'v2',
    });
  });

  it.each([
    ['/inventory/operations/new/initial-receipt', 'createInitialReceiptV2'],
    ['/inventory/operations/new/receipt', 'createInventoryReceiptV2'],
    ['/inventory/operations/new/adjustment', 'createInventoryAdjustmentV2'],
  ] as const)('restores the original %s command identity across re-entry', async (path, operationId) => {
    const request = vi.fn<ContractAdapter['request']>(async () => {
      throw { type: 'about:blank', title: '暂时无法确认', status: 503, code: 'DEPENDENCY_UNAVAILABLE', requestId: 'request-503' };
    });
    const { runtime, api } = createProductionRuntime(request);
    const first = await mountForm(path, { api, runtime });
    await fillCommonFields(first.wrapper);
    if (path.endsWith('adjustment')) await first.wrapper.get('#operation-note').setValue('re-entry recovery');
    await first.wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(runtime.pendingCommands.list()).toHaveLength(1);
    const original = request.mock.calls[0]?.[0];
    first.wrapper.unmount();

    const second = await mountForm(path, { api, runtime });
    expect((second.wrapper.get('#operation-location').element as HTMLInputElement).value).toBe(LOCATION_ID);
    expect(second.wrapper.get('#operation-location').attributes('disabled')).toBeDefined();
    await second.wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(request).toHaveBeenCalledTimes(2);
    expect(original).toMatchObject({ operationId, apiVersion: 'v2' });
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      operationId,
      idempotencyKey: original?.idempotencyKey,
      body: original?.body,
      apiVersion: 'v2',
    });
  });

  it('keeps an expired recovery command locked instead of treating expiry as a new create intent', async () => {
    const request = vi.fn<ContractAdapter['request']>(async () => {
      throw { type: 'about:blank', title: '暂时无法确认', status: 503, code: 'DEPENDENCY_UNAVAILABLE' };
    });
    const { runtime, api } = createProductionRuntime(request);
    const first = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(first.wrapper);
    await first.wrapper.get('form').trigger('submit');
    await flushPromises();
    const command = runtime.pendingCommands.list()[0];
    expect(command).toBeDefined();
    runtime.pendingCommands.update(command?.id ?? '', {
      status: 'failed',
      state: 'failed-stable',
      problem: { type: 'about:blank', title: 'Pending command recovery window expired', status: 409, code: 'RECOVERY_WINDOW_EXPIRED' },
    });
    first.wrapper.unmount();

    const second = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    expect(second.wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    expect(second.wrapper.get('button[type="button"]').text()).toContain('继续确认结果');
    await second.wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(request).toHaveBeenCalledTimes(2);
  });

  it('turns a runtime terminal FAILED 404 into an unchanged-body lock and allows one corrected intent', async () => {
    const request = vi.fn<ContractAdapter['request']>()
      .mockResolvedValueOnce({ status: 202, data: { accepted: true }, headers: {} })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          commandId: 'command-404', operationId: 'createInventoryReceiptV2', state: 'FAILED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z',
          retryAfterMs: 0, httpStatus: 404, resource: null, resultHref: null,
          problem: { type: 'urn:autoflow:problem:resource-not-found', title: '资源不存在或不可见', status: 404, code: 'RESOURCE_NOT_FOUND', requestId: 'request-404' },
        },
        headers: {},
      })
      .mockResolvedValue({ status: 201, data: { id: OPERATION_ID }, headers: {} });
    const { runtime, api } = createProductionRuntime(request);
    const { wrapper } = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(wrapper);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(runtime.pendingCommands.list()[0]).toMatchObject({ status: 'failed', state: 'failed-stable', problem: { status: 404 } });
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    await wrapper.get('#operation-location').setValue('00000000-0000-4000-8000-000000000602');
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(request).toHaveBeenCalledTimes(3);
  });

  it('does not navigate or write a receipt when an in-flight result arrives after unmount', async () => {
    let resolveRequest!: (response: { status: number; data: unknown; headers: Record<string, string> }) => void;
    const request = vi.fn<ContractAdapter['request']>(() => new Promise((resolve) => { resolveRequest = resolve; }));
    const { runtime, api } = createProductionRuntime(request);
    const { wrapper, router } = await mountForm('/inventory/operations/new/receipt', { api, runtime });
    await fillCommonFields(wrapper);
    const submit = wrapper.get('form').trigger('submit');
    await flushPromises();
    await router.push('/inventory');
    await flushPromises();
    resolveRequest({ status: 201, data: { id: OPERATION_ID }, headers: {} });
    await submit;
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/inventory');
  });
});
