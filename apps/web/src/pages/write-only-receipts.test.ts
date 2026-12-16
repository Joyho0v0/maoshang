import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { INVENTORY_API_KEY } from '../core/inventory-api';
import { createFixtureInventoryApi } from '../core/inventory-fixtures';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import InventoryOperationFormPage from './InventoryOperationFormPage.vue';
import PaymentFormPage from './PaymentFormPage.vue';

const inventoryUser: SessionUser = { id: '00000000-0000-4000-8000-000000000002', organizationId: '00000000-0000-4000-8000-000000000001', displayName: 'Inventory writer' };
function createInventoryRuntime(): SessionRuntime {
  const identity: SessionIdentity = {
    userId: inventoryUser.id,
    organizationId: inventoryUser.organizationId,
    capabilities: ['inventory.adjust'],
    scopeSummary: {
      organizationId: inventoryUser.organizationId,
      grants: [{ resourceType: 'INVENTORY', scopeType: 'ALL_ORG', groupIds: [] }],
    },
    authzVersion: 1,
    serverSessionEpoch: 1,
  };
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => ({ user: inventoryUser, identity, csrfToken: 'csrf-test' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-test' }),
    request: async () => ({ status: 200, data: {}, headers: {} }),
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(identity, inventoryUser);
  return runtime;
}

async function mountWriteOnly(component: typeof InventoryOperationFormPage | typeof PaymentFormPage, path: string, runtime?: SessionRuntime) {
  const api = createFixtureInventoryApi({ capabilities: ['inventory.adjust', 'payment.create'] });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/inventory/operations/new/receipt', component: InventoryOperationFormPage }, { path: '/payments/new', component: PaymentFormPage }],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(component, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: new QueryClient() }]],
      provide: { [INVENTORY_API_KEY as symbol]: api, ...(runtime === undefined ? {} : { 'session-runtime': runtime }) },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

describe('write-only v2 create receipts', () => {
  it('keeps inventory create on the writable page and persists the operation receipt', async () => {
    const { wrapper, router } = await mountWriteOnly(InventoryOperationFormPage, '/inventory/operations/new/receipt', createInventoryRuntime());
    await wrapper.get('#operation-sku').setValue('00000000-0000-4000-8000-000000000301');
    await wrapper.get('#operation-location').setValue('00000000-0000-4000-8000-000000000601');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/inventory/operations/new/receipt');
    expect(wrapper.get('[role="status"]').text()).toContain('资源 ID：00000000-0000-4000-8000-000000000901');
  });

  it('keeps payment create on the writable page and persists the payment receipt', async () => {
    const { wrapper, router } = await mountWriteOnly(PaymentFormPage, '/payments/new');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/payments/new');
    expect(wrapper.get('[role="status"]').text()).toContain('资源 ID：00000000-0000-4000-8000-000000000701');
  });

  it('rejects invalid UUID and decimal boundary values before a write', async () => {
    const operation = await mountWriteOnly(InventoryOperationFormPage, '/inventory/operations/new/receipt');
    await operation.wrapper.get('#operation-sku').setValue('not-a-uuid');
    await operation.wrapper.get('#operation-quantity').setValue('-1.000000');
    await operation.wrapper.get('form').trigger('submit');
    expect(operation.wrapper.get('[role="alert"]').text()).toContain('有效的 SKU UUID');
    expect(operation.wrapper.get('[role="alert"]').text()).toContain('正的六位小数字符串');

    const payment = await mountWriteOnly(PaymentFormPage, '/payments/new');
    await payment.wrapper.get('#payment-order').setValue('not-a-uuid');
    await payment.wrapper.get('#payment-amount').setValue('1000000000000000.0000');
    await payment.wrapper.get('#payment-currency').setValue('cn');
    await payment.wrapper.get('form').trigger('submit');
    expect(payment.wrapper.get('[role="alert"]').text()).toContain('有效的订单 UUID');
    expect(payment.wrapper.get('[role="alert"]').text()).toContain('numeric(19,4)');
    expect(payment.wrapper.get('[role="alert"]').text()).toContain('三个大写字母');
  });
});
