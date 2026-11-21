<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, type InventoryBalancePage, type InventoryMovementPage, type InventoryObservationPage, type InventoryReservationPage, type V2ListOptions } from '../core/inventory-api';
import { inventoryListQueryKey, type InventoryListTab } from '../core/v2-cache';
import { toDomainApiError } from '../core/domain-api';
import { asDecimalString } from '../core/formatters';
import { inject } from 'vue';
import DataTable from '../ui/DataTable.vue';
import PageState from '../ui/PageState.vue';
import QuantityText from '../ui/QuantityText.vue';
import { listState, pageStateMessage, problemRequestId, routeString } from './domain-page-helpers';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const router = useRouter();
const tabs: readonly { key: InventoryListTab; label: string }[] = [
  { key: 'balances', label: '余额' }, { key: 'movements', label: '流水' }, { key: 'reservations', label: '预留' }, { key: 'observations', label: '观察' },
];
const tab = computed<InventoryListTab>(() => {
  const value = route.query.tab;
  return value === 'movements' || value === 'reservations' || value === 'observations' ? value : 'balances';
});
const skuId = computed(() => routeString(route.query['filter[skuId]']));
const locationId = computed(() => routeString(route.query['filter[locationId]']));
const status = computed(() => routeString(route.query['filter[status]']));
const availabilityStatus = computed(() => routeString(route.query['filter[availabilityStatus]']));
const cursor = computed(() => routeString(route.query.cursor));
const sort = computed(() => routeString(route.query.sort));
const options = computed<V2ListOptions>(() => ({
  ...(skuId.value ? { skuId: skuId.value } : {}),
  ...(tab.value !== 'observations' && locationId.value ? { locationId: locationId.value } : {}),
  ...(tab.value === 'reservations' && status.value ? { status: status.value } : {}),
  ...(tab.value === 'observations' && availabilityStatus.value ? { availabilityStatus: availabilityStatus.value } : {}),
  ...(sort.value ? { sort: sort.value } : {}),
  ...(cursor.value ? { cursor: cursor.value } : {}),
}));
type InventoryPageResult = InventoryBalancePage | InventoryMovementPage | InventoryReservationPage | InventoryObservationPage;
const inventoryQuery = useQuery<InventoryPageResult>({
  queryKey: computed(() => inventoryListQueryKey(tab.value, options.value)),
  queryFn: () => {
    if (tab.value === 'balances') return api.listBalances(options.value);
    if (tab.value === 'movements') return api.listMovements(options.value);
    if (tab.value === 'reservations') return api.listReservations(options.value);
    return api.listObservations(options.value);
  },
});
const state = computed(() => listState(inventoryQuery.isPending.value, inventoryQuery.data.value?.data.length, inventoryQuery.error.value));
const copy = computed(() => pageStateMessage(state.value));
const rows = computed(() => (inventoryQuery.data.value?.data ?? []) as readonly Record<string, unknown>[]);
const columns = computed(() => tab.value === 'balances'
  ? [{ key: 'skuId', label: 'SKU' }, { key: 'locationId', label: '地点' }, { key: 'onHand', label: '在手' }, { key: 'reserved', label: '已预留' }, { key: 'available', label: '可用' }]
  : tab.value === 'movements'
    ? [{ key: 'movementType', label: '类型' }, { key: 'skuId', label: 'SKU' }, { key: 'quantity', label: '数量' }, { key: 'onHandDelta', label: '在手变化' }, { key: 'occurredAt', label: '发生时间' }]
    : tab.value === 'reservations'
      ? [{ key: 'id', label: '预留 ID' }, { key: 'orderId', label: '订单' }, { key: 'status', label: '状态' }, { key: 'updatedAt', label: '更新时间' }]
      : [{ key: 'id', label: '观察 ID' }, { key: 'skuId', label: 'SKU' }, { key: 'availabilityStatus', label: '可用状态' }, { key: 'observedAt', label: '观察时间' }]);

function can(capability: string): boolean { return api.capabilities === undefined || api.capabilities.includes(capability); }
function changeQuery(values: Record<string, string | undefined>): void {
  const next = Object.fromEntries(Object.entries({ ...route.query, tab: tab.value, ...values }).filter(([, value]) => typeof value === 'string' && value.length > 0));
  void router.replace({ path: '/inventory', query: next });
}
function selectTab(next: InventoryListTab): void {
  void router.replace({ path: '/inventory', query: { tab: next } });
}
function retry(): void { void inventoryQuery.refetch(); }
function nextPage(): void { const next = inventoryQuery.data.value?.page.nextCursor; if (next) changeQuery({ cursor: next }); }
function resetCursor(): void { if (cursor.value) changeQuery({ cursor: undefined }); }
function quantity(value: unknown, unit: unknown = '件'): string { return typeof value === 'string' ? `${asDecimalString(value)} ${String(unit)}` : '—'; }
function problemMessage(error: unknown): string { return toDomainApiError(error).problem.title; }
</script>

<template>
  <div class="page domain-page inventory-page">
    <section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          库存与现场事实
        </p>
        <h1>库存</h1>
        <p>余额、流水、预留和现场观察各自对应冻结 v2 endpoint；数量保持六位小数字符串，不从客户端推算业务余额。</p>
      </div>
      <div class="page-actions">
        <RouterLink
          v-if="can('inventory.adjust')"
          class="button"
          to="/inventory/operations/new/receipt"
        >
          登记入库
        </RouterLink>
        <RouterLink
          v-if="can('inventory.adjust')"
          class="button button--quiet"
          to="/inventory/observations/new"
        >
          新增观察
        </RouterLink>
      </div>
    </section>
    <div
      class="segment-tabs"
      role="tablist"
      aria-label="库存资源类型"
    >
      <button
        v-for="item in tabs"
        :key="item.key"
        type="button"
        role="tab"
        :aria-selected="tab === item.key"
        :class="{ 'is-active': tab === item.key }"
        @click="selectTab(item.key)"
      >
        {{ item.label }}
      </button>
    </div>
    <section
      class="list-toolbar"
      aria-label="库存列表筛选"
    >
      <label for="inventory-sku">SKU</label>
      <input
        id="inventory-sku"
        class="filter-input"
        :value="skuId ?? ''"
        placeholder="UUID"
        @change="changeQuery({ 'filter[skuId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
      >
      <label
        v-if="tab !== 'observations'"
        for="inventory-location"
      >地点</label>
      <input
        v-if="tab !== 'observations'"
        id="inventory-location"
        class="filter-input"
        :value="locationId ?? ''"
        placeholder="UUID"
        @change="changeQuery({ 'filter[locationId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
      >
      <label
        v-if="tab === 'reservations'"
        for="inventory-status"
      >状态</label>
      <select
        v-if="tab === 'reservations'"
        id="inventory-status"
        :value="status ?? ''"
        @change="changeQuery({ 'filter[status]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          全部状态
        </option><option value="ACTIVE">
          有效
        </option><option value="PARTIALLY_CONSUMED">
          部分消耗
        </option><option value="CONSUMED">
          已消耗
        </option><option value="RELEASED">
          已释放
        </option><option value="EXPIRED">
          已过期
        </option>
      </select>
      <label
        v-if="tab === 'observations'"
        for="inventory-availability"
      >可用性</label>
      <select
        v-if="tab === 'observations'"
        id="inventory-availability"
        :value="availabilityStatus ?? ''"
        @change="changeQuery({ 'filter[availabilityStatus]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          全部
        </option><option value="UNKNOWN">
          未知
        </option><option value="AVAILABLE">
          可用
        </option><option value="OUT_OF_STOCK">
          缺货
        </option>
      </select>
      <button
        v-if="cursor"
        class="button button--quiet button--compact"
        type="button"
        @click="resetCursor"
      >
        回到第一页
      </button>
    </section>
    <p
      v-if="inventoryQuery.error.value"
      class="scope-notice"
      role="status"
    >
      {{ problemMessage(inventoryQuery.error.value) }}
    </p>
    <PageState
      v-if="state !== 'ready' && state !== 'empty'"
      :state="state"
      :heading="copy.heading"
      :message="copy.message"
      :request-id="problemRequestId(inventoryQuery.error.value)"
      action-label="重新加载"
      @action="retry"
    />
    <DataTable
      v-else
      :rows="rows"
      :columns="columns"
      row-key="id"
      :aria-label="`${tab} 列表`"
      :state="state === 'empty' ? 'empty' : 'ready'"
      @retry="retry"
    >
      <template #cell-skuId="{ row }">
        <RouterLink
          v-if="can('sku.read')"
          :to="`/catalog/skus/${row.skuId}`"
        >
          {{ row.skuId }}
        </RouterLink><span v-else>{{ row.skuId }}</span>
      </template>
      <template #cell-onHand="{ row }">
        <QuantityText
          v-if="typeof row.onHand === 'string'"
          :value="asDecimalString(row.onHand)"
          unit="件"
        />
      </template>
      <template #cell-reserved="{ row }">
        <QuantityText
          v-if="typeof row.reserved === 'string'"
          :value="asDecimalString(row.reserved)"
          unit="件"
        />
      </template>
      <template #cell-available="{ row }">
        <QuantityText
          v-if="typeof row.available === 'string'"
          :value="asDecimalString(row.available)"
          unit="件"
        />
      </template>
      <template #cell-quantity="{ row }">
        {{ quantity(row.quantity, row.unit) }}
      </template>
      <template #cell-status="{ row }">
        {{ row.status }}
      </template>
      <template #cell-id="{ row }">
        <RouterLink
          v-if="tab === 'reservations'"
          :to="`/inventory/reservations/${row.id}`"
        >
          {{ row.id }}
        </RouterLink><RouterLink
          v-else-if="tab === 'observations'"
          :to="`/inventory/observations/${row.id}`"
        >
          {{ row.id }}
        </RouterLink><RouterLink
          v-else-if="tab === 'movements'"
          :to="`/inventory/operations/${row.operationId}`"
        >
          {{ row.id }}
        </RouterLink><span v-else>{{ row.id }}</span>
      </template>
      <template #actions="{ row }">
        <RouterLink
          v-if="tab === 'reservations'"
          class="button button--quiet button--compact"
          :to="`/inventory/reservations/${row.id}`"
        >
          查看预留
        </RouterLink><RouterLink
          v-else-if="tab === 'observations'"
          class="button button--quiet button--compact"
          :to="`/inventory/observations/${row.id}`"
        >
          查看观察
        </RouterLink><RouterLink
          v-else-if="tab === 'movements'"
          class="button button--quiet button--compact"
          :to="`/inventory/operations/${row.operationId}`"
        >
          查看操作
        </RouterLink>
      </template>
    </DataTable>
    <nav
      v-if="state === 'ready'"
      class="cursor-pager"
      aria-label="库存列表分页"
    >
      <button
        class="button button--quiet"
        type="button"
        disabled
      >
        上一页
      </button><button
        class="button button--quiet"
        type="button"
        :disabled="!inventoryQuery.data.value?.page.nextCursor"
        @click="nextPage"
      >
        下一页
      </button>
    </nav>
  </div>
</template>
