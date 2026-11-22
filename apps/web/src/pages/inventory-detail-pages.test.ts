import { flushPromises, mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { INVENTORY_API_KEY } from '../core/inventory-api';
import { createFixtureInventoryApi } from '../core/inventory-fixtures';
import InventoryOperationDetailPage from './InventoryOperationDetailPage.vue';
import InventoryReservationDetailPage from './InventoryReservationDetailPage.vue';

async function mountInventoryPage(component: Component, path: string, scenario: 'ready' | 'precondition' | 'conflict' = 'precondition', multiLine = false, partialConsumption = false, api = createFixtureInventoryApi({ scenario, multiLine, partialConsumption }), attachToDocument = false) {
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
      provide: { [INVENTORY_API_KEY as symbol]: api },
    },
    ...(attachToDocument ? { attachTo: document.body } : {}),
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

  it('takes reservation conflict metadata from the mutation problem', async () => {
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
      'conflict',
    );

    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="dialog"]').text()).toContain('当前版本：3');
    expect(wrapper.get('[role="dialog"]').text()).toContain('当前 ETag："v3"');
    expect(wrapper.get('[role="dialog"]').text()).toContain('请求编号：00000000-0000-4000-8000-000000000999');
  });

  it('renders and submits every selected executable reservation line with canonical six-decimal quantities', async () => {
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
      'ready',
      true,
    );

    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(2);
    const quantities = wrapper.findAll('input[aria-label="本次数量"]');
    expect(quantities).toHaveLength(2);
    await quantities[1]?.setValue('3.000000');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="status"]').text()).toContain('操作已完成');
  });

  it('filters fully consumed lines while preserving executable lines in a partial reservation', async () => {
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
      'ready',
      true,
      true,
    );

    expect(wrapper.text()).toContain('PARTIALLY_CONSUMED');
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(2);
    expect(wrapper.findAll('input[aria-label="本次数量"]')).toHaveLength(2);
  });

  it('supports a single-line ISSUE selection independently from a multi-line RELEASE', async () => {
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
      'ready',
      true,
    );

    await wrapper.get('#reservation-action').setValue('ISSUE');
    const checkboxes = wrapper.findAll('input[type="checkbox"]');
    await checkboxes[1]?.setValue(false);
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="status"]').text()).toContain('操作已完成');
  });

  it.each(['RELEASE', 'ISSUE'] as const)('rejects an invalid selected line atomically before %s', async (action) => {
    const api = createFixtureInventoryApi({ scenario: 'ready', multiLine: true });
    const command = action === 'RELEASE' ? vi.spyOn(api, 'releaseReservation') : vi.spyOn(api, 'issueReservation');
    const wrapper = await mountInventoryPage(
      InventoryReservationDetailPage,
      '/inventory/reservations/00000000-0000-4000-8000-000000000801',
      'ready',
      true,
      false,
      api,
      true,
    );
    if (action === 'ISSUE') await wrapper.get('#reservation-action').setValue('ISSUE');
    const quantities = wrapper.findAll('input[aria-label="本次数量"]');
    await quantities[1]?.setValue('1.2345678');
    await wrapper.get('button.button').trigger('click');
    await flushPromises();

    expect(command).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toContain('六位小数字符串');
    expect(document.activeElement).toBe(wrapper.get('.form-error-summary').element);
  });
});
