import { flushPromises, mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { INVENTORY_API_KEY } from '../core/inventory-api';
import { createFixtureInventoryApi } from '../core/inventory-fixtures';
import InventoryOperationDetailPage from './InventoryOperationDetailPage.vue';
import InventoryReservationDetailPage from './InventoryReservationDetailPage.vue';

async function mountInventoryPage(component: Component, path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/inventory/reservations/:reservationId', component },
      { path: '/inventory/operations/:operationId', component },
      { path: '/inventory', component },
      { path: '/payments/:paymentId', component },
      { path: '/orders/:id', component },
    ],
  });
  await router.push(path);
  await router.isReady();

  const wrapper = mount(component, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]],
      provide: { [INVENTORY_API_KEY as symbol]: createFixtureInventoryApi({ scenario: 'precondition' }) },
    },
  });
  await flushPromises();
  return wrapper;
}

describe('inventory detail mutation errors', () => {
  it('renders a ProblemSummary when releasing a reservation needs a fresh precondition', async () => {
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
    );

    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain('PRECONDITION_REQUIRED');
    expect(wrapper.text()).toContain('此操作需要最新版本标识，请先刷新。');
  });

  it('renders a ProblemSummary when reversing an operation needs a fresh precondition', async () => {
    const wrapper = await mountInventoryPage(
      InventoryOperationDetailPage,
      '/inventory/operations/00000000-0000-4000-8000-000000000901',
    );

    await wrapper.get('#reverse-note').setValue('需要最新版本');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain('PRECONDITION_REQUIRED');
    expect(wrapper.text()).toContain('此操作需要最新版本标识，请先刷新。');
  });
});
