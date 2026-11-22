<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, type V2ListOptions } from '../core/inventory-api';
import { paymentListQueryKey } from '../core/v2-cache';
import { asDecimalString } from '../core/formatters';
import { routeString, listState, pageStateMessage, problemRequestId } from './domain-page-helpers';
import DataTable from '../ui/DataTable.vue';
import MoneyText from '../ui/MoneyText.vue';
import PageState from '../ui/PageState.vue';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const router = useRouter();
const status = computed(() => routeString(route.query['filter[status]']));
const paymentType = computed(() => routeString(route.query['filter[paymentType]']));
const orderId = computed(() => routeString(route.query['filter[orderId]']));
const cursor = computed(() => routeString(route.query.cursor));
const sort = computed(() => routeString(route.query.sort));
const pageSize = computed(() => routeString(route.query['page[size]']) ?? '20');
const cursorHistory = ref<Array<string | undefined>>([]);
const options = computed<V2ListOptions>(() => ({ ...(status.value ? { status: status.value } : {}), ...(paymentType.value ? { paymentType: paymentType.value } : {}), ...(orderId.value ? { orderId: orderId.value } : {}), ...(sort.value ? { sort: sort.value } : {}), ...(cursor.value ? { cursor: cursor.value } : {}), pageSize: Number(pageSize.value) }));
const query = useQuery({ queryKey: computed(() => paymentListQueryKey(options.value)), queryFn: () => api.listPayments(options.value) });
const state = computed(() => listState(query.isPending.value, query.data.value?.data.length, query.error.value));
const copy = computed(() => pageStateMessage(state.value));
const rows = computed(() => (query.data.value?.data ?? []) as readonly Record<string, unknown>[]);
const columns = [
  { key: 'id', label: '收款 ID' }, { key: 'orderId', label: '订单' }, { key: 'paymentType', label: '类型' }, { key: 'amount', label: '金额' }, { key: 'status', label: '状态' },
] as const;
function can(capability: string): boolean { return api.capabilities === undefined || api.capabilities.includes(capability); }
function replaceQuery(values: Record<string, string | undefined>, preserveCursorHistory = false): void {
  if (!preserveCursorHistory && values.cursor === undefined) cursorHistory.value = [];
  void router.replace({ path: '/payments', query: Object.fromEntries(Object.entries({ ...(status.value ? { 'filter[status]': status.value } : {}), ...(paymentType.value ? { 'filter[paymentType]': paymentType.value } : {}), ...(orderId.value ? { 'filter[orderId]': orderId.value } : {}), ...(sort.value ? { sort: sort.value } : {}), ...(pageSize.value !== '20' ? { 'page[size]': pageSize.value } : {}), ...values }).filter(([, value]) => value !== undefined && value !== '')) });
}
function nextPage(): void { const next = query.data.value?.page.nextCursor; if (next) { cursorHistory.value.push(cursor.value); replaceQuery({ cursor: next }, true); } }
function previousPage(): void { if (cursorHistory.value.length === 0) return; replaceQuery({ cursor: cursorHistory.value.pop() }, true); }
function retry(): void { void query.refetch(); }
function decimal(value: string): ReturnType<typeof asDecimalString> { return asDecimalString(value); }
</script>

<template>
  <div class="page domain-page payments-page">
    <section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          应收与收款
        </p><h1>收款</h1><p>收款详情保留支付类型、金额字符串、凭证引用和审核历史；审核动作遵循提交人与审核人的职责分离。</p>
      </div><RouterLink
        v-if="can('payment.create')"
        class="button"
        to="/payments/new"
      >
        新建收款
      </RouterLink>
    </section><section
      class="list-toolbar"
      aria-label="收款筛选"
    >
      <label for="payment-status">状态</label><select
        id="payment-status"
        :value="status ?? ''"
        @change="replaceQuery({ 'filter[status]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          全部状态
        </option><option value="PENDING">
          待处理
        </option><option value="PENDING_REVIEW">
          待审核
        </option><option value="APPROVED">
          已通过
        </option><option value="REJECTED">
          已驳回
        </option><option value="REVERSED">
          已冲销
        </option>
      </select><label for="payment-type">类型</label><select
        id="payment-type"
        :value="paymentType ?? ''"
        @change="replaceQuery({ 'filter[paymentType]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          全部类型
        </option><option value="DEPOSIT">
          定金
        </option><option value="BALANCE">
          尾款
        </option><option value="REFUND">
          退款
        </option>
      </select><label for="payment-order">订单 UUID</label><input
        id="payment-order"
        class="filter-input"
        :value="orderId ?? ''"
        @change="replaceQuery({ 'filter[orderId]': ($event.target as HTMLInputElement).value, cursor: undefined })"
      ><label for="payment-sort">排序</label><select
        id="payment-sort"
        :value="sort ?? ''"
        @change="replaceQuery({ sort: ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="">
          默认
        </option><option value="-updatedAt,-id">
          最新更新
        </option><option value="updatedAt,id">
          最早更新
        </option>
      </select><label for="payment-page-size">每页</label><select
        id="payment-page-size"
        :value="pageSize"
        @change="replaceQuery({ 'page[size]': ($event.target as HTMLSelectElement).value, cursor: undefined })"
      >
        <option value="20">
          20
        </option><option value="50">
          50
        </option><option value="100">
          100
        </option>
      </select>
    </section><PageState
      v-if="state !== 'ready' && state !== 'empty'"
      :state="state"
      :heading="copy.heading"
      :message="copy.message"
      :request-id="problemRequestId(query.error.value)"
      action-label="重新加载"
      @action="retry"
    /><DataTable
      v-else
      :rows="rows"
      :columns="columns"
      row-key="id"
      aria-label="收款列表"
      :state="state === 'empty' ? 'empty' : 'ready'"
      @retry="retry"
    >
      <template #cell-id="{ row }">
        <RouterLink :to="`/payments/${row.id}`">
          {{ row.id }}
        </RouterLink>
      </template><template #cell-orderId="{ row }">
        <RouterLink
          v-if="can('order.read')"
          :to="`/orders/${row.orderId}`"
        >
          {{ row.orderId }}
        </RouterLink><span v-else>{{ row.orderId }}</span>
      </template><template #cell-amount="{ row }">
        <MoneyText
          v-if="typeof row.amount === 'string'"
          :value="decimal(row.amount)"
          :currency="String(row.currency)"
        />
      </template><template #actions="{ row }">
        <RouterLink
          class="button button--quiet button--compact"
          :to="`/payments/${row.id}`"
        >
          查看详情
        </RouterLink>
      </template>
    </DataTable><nav
      v-if="state === 'ready'"
      class="cursor-pager"
      aria-label="收款分页"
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
        :disabled="!query.data.value?.page.nextCursor"
        @click="nextPage"
      >
        下一页
      </button>
    </nav>
  </div>
</template>
