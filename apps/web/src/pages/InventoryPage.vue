<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, type InventoryBalancePage, type InventoryMovementPage, type InventoryObservationPage, type InventoryReservationPage, type V2ListOptions } from '../core/inventory-api';
import { inventoryListQueryKey, type InventoryListTab } from '../core/v2-cache';
import { toDomainApiError } from '../core/domain-api';
import { asDecimalString } from '../core/formatters';
import { formatDateTime } from '../core/formatters';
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
const belowThreshold = computed(() => routeString(route.query['filter[belowThreshold]']));
const movementOperationId = computed(() => routeString(route.query['filter[operationId]']));
const movementReservationId = computed(() => routeString(route.query['filter[reservationId]']));
const movementType = computed(() => routeString(route.query['filter[movementType]']));
const reservationOrderId = computed(() => routeString(route.query['filter[orderId]']));
const reservationPaymentId = computed(() => routeString(route.query['filter[paymentId]']));
const cursor = computed(() => routeString(route.query.cursor));
const sort = computed(() => routeString(route.query.sort));
const pageSize = computed(() => routeString(route.query['page[size]']) ?? '20');
const cursorHistory = ref<Array<string | undefined>>([]);
const options = computed<V2ListOptions>(() => ({
  ...(skuId.value ? { skuId: skuId.value } : {}),
  ...(tab.value !== 'observations' && locationId.value ? { locationId: locationId.value } : {}),
  ...(tab.value === 'balances' && belowThreshold.value ? { belowThreshold: belowThreshold.value } : {}),
  ...(tab.value === 'reservations' && status.value ? { status: status.value } : {}),
  ...(tab.value === 'reservations' && reservationOrderId.value ? { orderId: reservationOrderId.value } : {}),
  ...(tab.value === 'reservations' && reservationPaymentId.value ? { paymentId: reservationPaymentId.value } : {}),
  ...(tab.value === 'movements' && movementOperationId.value ? { operationId: movementOperationId.value } : {}),
  ...(tab.value === 'movements' && movementReservationId.value ? { reservationId: movementReservationId.value } : {}),
  ...(tab.value === 'movements' && movementType.value ? { movementType: movementType.value } : {}),
  ...(tab.value === 'observations' && availabilityStatus.value ? { availabilityStatus: availabilityStatus.value } : {}),
  ...(sort.value ? { sort: sort.value } : {}),
  ...(cursor.value ? { cursor: cursor.value } : {}),
  pageSize: Number(pageSize.value),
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
function changeQuery(values: Record<string, string | undefined>, preserveCursorHistory = false): void {
  const emptyUncommittedFilter = Object.entries(values).some(([key, value]) => key.startsWith('filter[') && value === '' && route.query[key] === undefined);
  if (emptyUncommittedFilter) return;
  if (!preserveCursorHistory && values.cursor === undefined) cursorHistory.value = [];
  const activeTab = routeString(route.query.tab) ?? 'balances';
  const allowedFilters = activeTab === 'balances'
    ? ['filter[skuId]', 'filter[locationId]', 'filter[belowThreshold]']
    : activeTab === 'movements'
      ? ['filter[skuId]', 'filter[locationId]', 'filter[operationId]', 'filter[reservationId]', 'filter[movementType]']
      : activeTab === 'reservations'
        ? ['filter[skuId]', 'filter[locationId]', 'filter[status]', 'filter[orderId]', 'filter[paymentId]']
        : ['filter[skuId]', 'filter[availabilityStatus]'];
  const allowed = new Set(['tab', 'sort', 'cursor', 'page[size]', ...allowedFilters]);
  const next = Object.fromEntries(Object.entries({ ...route.query, tab: activeTab, ...values })
    .filter(([key, value]) => allowed.has(key) && typeof value === 'string' && value.length > 0));
  void router.replace({ path: '/inventory', query: next });
}
function selectTab(next: InventoryListTab): void {
  cursorHistory.value = [];
  void router.replace({ path: '/inventory', query: { tab: next } });
}
function retry(): void { void inventoryQuery.refetch(); }
function nextPage(): void { const next = inventoryQuery.data.value?.page.nextCursor; if (next) { cursorHistory.value.push(cursor.value); changeQuery({ cursor: next }, true); } }
function previousPage(): void { if (cursorHistory.value.length === 0) return; const previous = cursorHistory.value.pop(); changeQuery({ cursor: previous }, true); }
function resetCursor(): void { cursorHistory.value = []; if (cursor.value) changeQuery({ cursor: undefined }); }
function onTabKeydown(event: globalThis.KeyboardEvent): void {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const index = tabs.findIndex((item) => item.key === tab.value);
  const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  const next = tabs[nextIndex];
  if (next === undefined) return;
  void router.replace({ path: '/inventory', query: { tab: next.key } }).then(() => globalThis.document.getElementById(`inventory-tab-${next.key}`)?.focus());
}
function quantity(value: unknown, unit: unknown = '件'): string { return typeof value === 'string' ? `${asDecimalString(value)} ${String(unit)}` : '—'; }
function problemMessage(error: unknown): string { return toDomainApiError(error).problem.title; }
const sortOptions = computed(() => tab.value === 'movements'
  ? [{ value: '-occurredAt,-id', label: '最新发生' }, { value: 'occurredAt,id', label: '最早发生' }]
  : tab.value === 'observations'
    ? [{ value: '-observedAt,-id', label: '最新观察' }, { value: 'observedAt,id', label: '最早观察' }]
    : [{ value: '-updatedAt,-id', label: '最新更新' }, { value: 'updatedAt,id', label: '最早更新' }]);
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
      @keydown="onTabKeydown"
    >
      <button
        v-for="item in tabs"
        :id="`inventory-tab-${item.key}`"
        :key="item.key"
        type="button"
        role="tab"
        :aria-selected="tab === item.key"
        :aria-controls="`inventory-panel-${item.key}`"
        :tabindex="tab === item.key ? 0 : -1"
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
        v-if="tab === 'balances'"
        for="inventory-below-threshold"
      >低于阈值</label>
      <select
        v-if="tab === 'balances'"
        id="inventory-below-threshold"
        :value="belowThreshold ?? ''"
        @change="changeQuery({ 'filter[belowThreshold]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          全部
        </option><option value="true">
          是
        </option><option value="false">
          否
        </option>
      </select>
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
      <template v-if="tab === 'movements'">
        <label for="inventory-operation-filter">操作 UUID</label><input
          id="inventory-operation-filter"
          :value="movementOperationId ?? ''"
          @change="changeQuery({ 'filter[operationId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
        >
        <label for="inventory-reservation-filter">预留 UUID</label><input
          id="inventory-reservation-filter"
          :value="movementReservationId ?? ''"
          @change="changeQuery({ 'filter[reservationId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
        >
        <label for="inventory-movement-type">流水类型</label><select
          id="inventory-movement-type"
          :value="movementType ?? ''"
          @change="changeQuery({ 'filter[movementType]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
        >
          <option value="">
            全部
          </option><option value="RECEIPT">
            入库
          </option><option value="ISSUE">
            出库
          </option><option value="ADJUSTMENT">
            调整
          </option><option value="RESERVATION">
            预留
          </option><option value="RELEASE">
            释放
          </option><option value="REVERSAL">
            冲销
          </option>
        </select>
      </template>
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
      <template v-if="tab === 'reservations'">
        <label for="inventory-order-filter">订单 UUID</label><input
          id="inventory-order-filter"
          :value="reservationOrderId ?? ''"
          @change="changeQuery({ 'filter[orderId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
        >
        <label for="inventory-payment-filter">收款 UUID</label><input
          id="inventory-payment-filter"
          :value="reservationPaymentId ?? ''"
          @change="changeQuery({ 'filter[paymentId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
        >
      </template>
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
      <label for="inventory-sort">排序</label>
      <select
        id="inventory-sort"
        :value="sort ?? ''"
        @change="changeQuery({ sort: ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          默认
        </option><option
          v-for="option in sortOptions"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
      <label for="inventory-page-size">每页</label>
      <select
        id="inventory-page-size"
        :value="pageSize"
        @change="changeQuery({ 'page[size]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="20">
          20
        </option><option value="50">
          50
        </option><option value="100">
          100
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
    <section
      v-for="item in tabs"
      :id="`inventory-panel-${item.key}`"
      :key="item.key"
      role="tabpanel"
      :aria-labelledby="`inventory-tab-${item.key}`"
      :hidden="tab !== item.key"
      tabindex="0"
    >
      <template v-if="tab === item.key">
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
          <template #cell-occurredAt="{ row }">
            {{ typeof row.occurredAt === 'string' ? formatDateTime(row.occurredAt) : '—' }}
          </template>
          <template #cell-updatedAt="{ row }">
            {{ typeof row.updatedAt === 'string' ? formatDateTime(row.updatedAt) : '—' }}
          </template>
          <template #cell-observedAt="{ row }">
            {{ typeof row.observedAt === 'string' ? formatDateTime(row.observedAt) : '—' }}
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
      </template>
    </section>
    <nav
      v-if="state === 'ready'"
      class="cursor-pager"
      aria-label="库存列表分页"
    >
      <button
        class="button button--quiet"
        type="button"
        :disabled="cursor === undefined || cursorHistory.length === 0"
        @click="previousPage"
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
