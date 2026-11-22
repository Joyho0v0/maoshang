import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { INVENTORY_API_KEY } from '../core/inventory-api';
import { createFixtureInventoryApi } from '../core/inventory-fixtures';
import InventoryPage from './InventoryPage.vue';

async function mountInventory(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/inventory', component: InventoryPage }] });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(InventoryPage, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]],
      provide: { [INVENTORY_API_KEY as symbol]: createFixtureInventoryApi() },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

describe('Inventory list navigation semantics', () => {
  it('links the active tab to its panel and supports arrow keyboard navigation', async () => {
    const { wrapper, router } = await mountInventory('/inventory?tab=balances');
    const active = wrapper.get('[role="tab"][aria-selected="true"]');
    expect(active.attributes('aria-controls')).toBe('inventory-panel-balances');
    expect(wrapper.get('#inventory-panel-balances').attributes('aria-labelledby')).toBe('inventory-tab-balances');

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('movements');
    expect(wrapper.get('[role="tab"][aria-selected="true"]').attributes('id')).toBe('inventory-tab-movements');
    expect(wrapper.findAll('[role="tabpanel"]')).toHaveLength(4);
    expect(wrapper.get('#inventory-panel-balances').attributes('hidden')).toBeDefined();
    expect(wrapper.get('#inventory-panel-movements').attributes('hidden')).toBeUndefined();
  });

  it('clears the cursor when an endpoint filter changes', async () => {
    const { wrapper, router } = await mountInventory('/inventory?tab=movements&cursor=opaque-cursor');
    await wrapper.get('#inventory-movement-type').setValue('ISSUE');
    await wrapper.get('#inventory-movement-type').trigger('change');
    await flushPromises();

    expect(router.currentRoute.value.query['filter[movementType]']).toBe('ISSUE');
    expect(router.currentRoute.value.query.cursor).toBeUndefined();
  });

  it('keeps an opaque cursor back-stack including the first-page sentinel', async () => {
    const { wrapper, router } = await mountInventory('/inventory?tab=balances');
    await wrapper.get('nav[aria-label="库存列表分页"] button:last-child').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBe('fixture-cursor-2');
    await wrapper.get('nav[aria-label="库存列表分页"] button:first-child').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.cursor).toBeUndefined();
  });
});
