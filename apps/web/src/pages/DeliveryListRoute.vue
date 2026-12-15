<script setup lang="ts">
import { useCursorHistory } from './use-cursor-history';
import { requireSessionRuntime, requireDeliveryReadApi } from './route-providers';
import { createReadAccessLatch } from './read-access-latch';
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  deliveryListQueryKey,
  deliveryPageStateForError,
  deliveryReadSessionContext,
  type DeliveryListQuery,
  type DeliveryPageV2,
  type DeliveryReadApi,
  type DeliveryReadSessionContext,
} from '../core/delivery-read-api';
import { stableStringify } from '../core/security';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import CursorPager from '../ui/CursorPager.vue';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireDeliveryReadApi(inject<DeliveryReadApi | undefined>(DELIVERY_READ_API_KEY));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => { sessionSnapshot.value = snapshot; });
let routeActive = true;
const observedListQueryKeys = new Map<string, { queryKey: readonly unknown[]; token: object }>();
onUnmounted(() => {
  routeActive = false;
  unsubscribeSession();
  for (const { queryKey } of observedListQueryKeys.values()) {
    void sessionRuntime.queryClient.cancelQueries({ queryKey, exact: true }, { revert: false });
  }
  observedListQueryKeys.clear();
});

type DeliveryStatus = NonNullable<DeliveryListQuery['filter[status]']>[number];
type DeliveryMilestone = NonNullable<DeliveryListQuery['filter[milestone]']>[number];
type DeliverySort = NonNullable<DeliveryListQuery['sort']>;
type DeliveryFilters = { status?: DeliveryStatus; milestone?: DeliveryMilestone; sort: DeliverySort };
const statuses: readonly DeliveryStatus[] = ['PLANNED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'];
const milestones: readonly DeliveryMilestone[] = ['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED'];
const sorts: readonly DeliverySort[] = ['-updatedAt,-id', 'updatedAt,id', 'plannedAt,id', '-plannedAt,-id', 'status,id'];
const filters = shallowRef<DeliveryFilters>({ sort: '-updatedAt,-id' });
const { cursor, hasPrevious, advance, previous: previousPage, reset: resetCursors } = useCursorHistory();
const sessionContext = computed(() => deliveryReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DeliveryReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});
const query = computed<DeliveryListQuery>(() => ({
  'page[size]': 20,
  ...(cursor.value === undefined ? {} : { 'page[after]': cursor.value }),
  ...(filters.value.status === undefined ? {} : { 'filter[status]': [filters.value.status] }),
  ...(filters.value.milestone === undefined ? {} : { 'filter[milestone]': [filters.value.milestone] }),
  sort: filters.value.sort,
}));
const querySignature = computed(() => stableStringify(query.value));
const listQueryKey = computed(() => deliveryListQueryKey(query.value, queryContext.value));
watch(listQueryKey, (nextKey, previousKey) => {
  const previousKeySignature = stableStringify(previousKey);
  const previousRead = observedListQueryKeys.get(previousKeySignature);
  if (previousRead === undefined || stableStringify(nextKey) === previousKeySignature) return;
  observedListQueryKeys.delete(previousKeySignature);
  void sessionRuntime.queryClient.cancelQueries({ queryKey: previousRead.queryKey, exact: true }, { revert: false });
}, { flush: 'sync' });
const deliveryScopeKey = (context: DeliveryReadSessionContext) => stableStringify(context);
const accessLatch = createReadAccessLatch(sessionRuntime, 'deliveries:list');
const accessRevoked = shallowRef(sessionContext.value !== undefined && accessLatch.isRevoked(deliveryScopeKey(sessionContext.value)));

const deliveryQuery = useQuery({
  queryKey: listQueryKey,
  enabled: computed(() => sessionContext.value !== undefined),
  queryFn: async () => {
    const requestedContext = sessionContext.value;
    if (requestedContext === undefined || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    const scope = deliveryScopeKey(requestedContext);
    const accessAttempt = accessLatch.begin(scope);
    const requestedQuery = { ...query.value };
    const requestedSignature = stableStringify(requestedQuery);
    const requestQueryKey = deliveryListQueryKey(requestedQuery, requestedContext);
    const requestKey = stableStringify(requestQueryKey);
    const requestToken = {};
    observedListQueryKeys.set(requestKey, { queryKey: requestQueryKey, token: requestToken });
    const isCurrentAttempt = () => routeActive
      && isCurrentSession(requestedContext)
      && querySignature.value === requestedSignature
      && accessLatch.isCurrent(scope, accessAttempt);
    accessRevoked.value = true;
    try {
      let data: Awaited<ReturnType<DeliveryReadApi['listDeliveries']>>;
      try {
        data = await api.listDeliveries(requestedQuery);
      } catch (error) {
        if (isCurrentAttempt()) {
          const status = toDomainApiError(error).problem.status;
          if (status === 403 || status === 404) accessLatch.revoke(scope, accessAttempt);
        }
        throw error;
      }
      if (!isCurrentAttempt()) throw new SessionEpochChangedError();
      accessLatch.restore(scope, accessAttempt);
      accessRevoked.value = accessLatch.isRevoked(scope);
      return { data, ...requestedContext, querySignature: requestedSignature };
    } finally {
      if (observedListQueryKeys.get(requestKey)?.token === requestToken) observedListQueryKeys.delete(requestKey);
    }
  },
});

watch(() => [sessionContext.value?.sessionEpoch, sessionContext.value?.scopeFingerprint, sessionContext.value?.authzVersion], () => {
  resetCursors();
}, { flush: 'sync' });

const currentPage = computed(() => {
  const result = deliveryQuery.data.value;
  const current = sessionContext.value;
  return !accessRevoked.value && current !== undefined && result !== undefined
    && result.sessionEpoch === current.sessionEpoch
    && result.scopeFingerprint === current.scopeFingerprint
    && result.authzVersion === current.authzVersion
    && result.querySignature === querySignature.value
    ? result : undefined;
});
const state = computed<DomainPageState>(() => {
  if (sessionContext.value === undefined) return 'forbidden';
  if (deliveryQuery.isPending.value) return 'loading';
  if (deliveryQuery.error.value !== null) return deliveryPageStateForError(deliveryQuery.error.value);
  return currentPage.value === undefined ? 'loading' : 'ready';
});
const invalidCursor = computed(() => {
  if (deliveryQuery.error.value === null) return false;
  const problem = toDomainApiError(deliveryQuery.error.value).problem;
  const validationMeta = problem.meta;
  if (validationMeta?.kind !== 'VALIDATION' || !Array.isArray(validationMeta.violations)) return false;
  return problem.status === 400
    && problem.code === 'VALIDATION_FAILED'
    && validationMeta.violations.some((violation) => {
      if (typeof violation !== 'object' || violation === null || Array.isArray(violation)) return false;
      const value = violation as Record<string, unknown>;
      return value.field === 'page[after]' && value.code === 'INVALID_CURSOR';
    });
});
const requestId = computed(() => deliveryQuery.error.value === null
  ? ''
  : toDomainApiError(deliveryQuery.error.value).problem.requestId ?? '');
const deliveryRows = computed(() => state.value === 'ready' ? currentPage.value?.data.data ?? [] : []);
const hasNext = computed(() => currentPage.value?.data.page.hasNext === true && currentPage.value.data.page.nextCursor !== null);

const stateCopy: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载交付', message: '正在读取当前身份可访问的交付。' },
  empty: { heading: '没有可显示的交付', message: '当前筛选下没有交付，请调整筛选条件。' },
  error: { heading: '交付读取失败', message: '暂时无法读取交付列表，请稍后重试。' },
  forbidden: { heading: '当前身份无权访问', message: '服务端没有授予交付读取权限。' },
  offline: { heading: '交付服务暂时不可用', message: '连接恢复后可以重新读取交付。' },
};

function changeFilters(value: DeliveryFilters) {
  resetCursors();
  filters.value = { ...value };
}

function updateFilter(key: 'status' | 'milestone' | 'sort', event: globalThis.Event) {
  const value = (event.target as globalThis.HTMLSelectElement).value;
  const next: DeliveryFilters = { ...filters.value };
  if (key === 'status') {
    if (value === '') delete next.status;
    else next.status = value as DeliveryStatus;
  } else if (key === 'milestone') {
    if (value === '') delete next.milestone;
    else next.milestone = value as DeliveryMilestone;
  } else if (sorts.includes(value as DeliverySort)) {
    next.sort = value as DeliverySort;
  }
  changeFilters(next);
}

function nextPage() {
  const next = currentPage.value?.data.page;
  if (next?.hasNext && next.nextCursor !== null) {
    advance(next.nextCursor);
  }
}


function retryPage() { void deliveryQuery.refetch(); }

function returnToFirstPage() {
  resetCursors();
}

function isCurrentSession(expected: DeliveryReadSessionContext): boolean {
  const current = deliveryReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined
    && current.sessionEpoch === expected.sessionEpoch
    && current.scopeFingerprint === expected.scopeFingerprint
    && current.authzVersion === expected.authzVersion;
}

function statusLabel(status: DeliveryStatus): string {
  return ({ PLANNED: '计划中', IN_PROGRESS: '进行中', BLOCKED: '受阻', COMPLETED: '已完成', CANCELLED: '已取消' })[status];
}

function milestoneLabel(milestone: DeliveryMilestone): string {
  return ({ FOB_COMPLETED: 'FOB 完成', SHIPPED: '已发运', ARRIVED_PORT: '抵达港口', RECEIVED: '已签收' })[milestone];
}

function ownerLabel(delivery: DeliveryPageV2['data'][number]): string {
  if (delivery.owner?.visibility === 'VISIBLE') return delivery.owner.label;
  if (delivery.owner?.visibility === 'REDACTED' || delivery.ownerGroup.visibility === 'REDACTED') return '已隐藏';
  return '未分配';
}

function evidenceSummary(delivery: DeliveryPageV2['data'][number]): string {
  const count = delivery.evidence.length;
  const available = delivery.evidence.filter(({ file }) => file.status === 'AVAILABLE').length;
  if (count === 0) return '无证据';
  return available === count ? `证据 ${count} 项 · 可用` : `证据 ${count} 项 · ${available} 项可用`;
}

function plannedDate(delivery: DeliveryPageV2['data'][number]): string {
  const value = delivery.milestones.find(({ code }) => code === delivery.currentMilestone)?.plannedAt;
  if (value === null || value === undefined) return '未设置';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')} UTC`;
}

function pageStateKind(value: DomainPageState): PageStateKind {
  if (value === 'empty') return 'empty';
  if (value === 'forbidden') return 'forbidden';
  if (value === 'offline') return 'offline';
  if (value === 'error') return 'error';
  if (value === 'ready') return 'loading';
  return value;
}


</script>

<template>
  <div class="page domain-page delivery-list-page">
    <header class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          履约管理
        </p>
        <h1>交付</h1>
        <p>仅显示当前身份在服务端获权范围内的交付。</p>
      </div>
    </header>

    <section
      class="delivery-list-filters"
      aria-label="交付筛选"
    >
      <label>状态
        <select
          aria-label="按交付状态筛选"
          :value="filters.status ?? ''"
          @change="updateFilter('status', $event)"
        >
          <option value="">全部状态</option>
          <option
            v-for="status in statuses"
            :key="status"
            :value="status"
          >{{ statusLabel(status) }}</option>
        </select>
      </label>
      <label>当前里程碑
        <select
          aria-label="按里程碑筛选"
          :value="filters.milestone ?? ''"
          @change="updateFilter('milestone', $event)"
        >
          <option value="">全部里程碑</option>
          <option
            v-for="milestone in milestones"
            :key="milestone"
            :value="milestone"
          >{{ milestoneLabel(milestone) }}</option>
        </select>
      </label>
      <label>排序
        <select
          aria-label="交付排序"
          :value="filters.sort"
          @change="updateFilter('sort', $event)"
        >
          <option value="-updatedAt,-id">最近更新</option>
          <option value="updatedAt,id">最早更新</option>
          <option value="plannedAt,id">计划时间（早到晚）</option>
          <option value="-plannedAt,-id">计划时间（晚到早）</option>
          <option value="status,id">状态</option>
        </select>
      </label>
    </section>

    <PageState
      v-if="state !== 'ready' && !invalidCursor"
      :state="pageStateKind(state)"
      :heading="stateCopy[state].heading"
      :message="stateCopy[state].message"
      :request-id="requestId"
      :heading-level="2"
    />

    <section
      v-else-if="invalidCursor"
      class="delivery-list-invalid-cursor"
      role="alert"
      aria-labelledby="delivery-list-invalid-cursor-heading"
    >
      <h2 id="delivery-list-invalid-cursor-heading">
        分页标记已失效
      </h2>
      <p>当前分页无法继续读取。保留筛选和排序后，可以返回列表首页重新加载。</p>
      <button
        type="button"
        aria-label="返回交付列表首页"
        @click="returnToFirstPage"
      >
        返回列表首页
      </button>
    </section>

    <div
      v-if="state !== 'ready' && state !== 'forbidden' && !invalidCursor"
      class="delivery-list-recovery"
    >
      <button
        type="button"
        aria-label="重试交付列表"
        @click="retryPage"
      >
        重试
      </button>
      <button
        v-if="hasPrevious"
        type="button"
        aria-label="返回已访问交付页"
        @click="previousPage"
      >
        返回已访问页
      </button>
    </div>

    <template v-if="state === 'ready'">
      <p
        v-if="deliveryRows.length === 0"
        role="status"
      >
        当前筛选下没有交付。
      </p>
      <ul
        v-else
        class="delivery-list"
        aria-label="交付列表"
      >
        <li
          v-for="delivery in deliveryRows"
          :key="delivery.id"
          class="delivery-list__item"
        >
          <RouterLink
            class="delivery-list__open"
            :to="{ name: 'delivery-detail', params: { deliveryId: delivery.id } }"
            :aria-label="`查看交付：${delivery.order.visibility === 'VISIBLE' ? delivery.order.label : '交付计划'}`"
          >
            <span class="delivery-list__title">{{ delivery.order.visibility === 'VISIBLE' ? delivery.order.label : '交付计划' }}</span>
            <span class="delivery-list__status">{{ statusLabel(delivery.status) }} · {{ milestoneLabel(delivery.currentMilestone) }}</span>
            <span class="delivery-list__meta">负责人：{{ ownerLabel(delivery) }} · 计划：{{ plannedDate(delivery) }}</span>
            <span class="delivery-list__evidence">{{ evidenceSummary(delivery) }}</span>
          </RouterLink>
        </li>
      </ul>
      <CursorPager
        :next-cursor="hasNext ? currentPage?.data.page.nextCursor ?? '' : ''"
        :previous-cursor="hasPrevious ? 'previous' : ''"
        @next="nextPage"
        @previous="previousPage"
      />
    </template>

    <CursorPager
      v-else-if="state !== 'forbidden' && !invalidCursor && hasPrevious"
      :previous-cursor="'previous'"
      @previous="previousPage"
    />
  </div>
</template>

<style scoped>
.delivery-list-page h1,
.delivery-list-page p {
  margin-top: 0;
}

.delivery-list-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1.25rem;
}

.delivery-list-filters label {
  display: grid;
  gap: 0.35rem;
  color: var(--color-text-muted, #596579);
  font-size: 0.875rem;
}

.delivery-list-filters select {
  min-width: 11rem;
  min-height: 2.5rem;
  border: 1px solid var(--color-border, #d2d9e2);
  border-radius: 0.5rem;
  padding: 0.4rem 0.65rem;
  color: var(--color-text, #182235);
  background: var(--color-surface, #fff);
  font: inherit;
}

.delivery-list {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.delivery-list__item {
  border: 1px solid var(--color-border, #d2d9e2);
  border-radius: 0.8rem;
  background: var(--color-surface, #fff);
}

.delivery-list__open {
  display: grid;
  gap: 0.45rem;
  padding: 1rem 1.1rem;
  color: inherit;
  text-decoration: none;
}

.delivery-list__open:hover,
.delivery-list__open:focus-visible {
  outline: 2px solid var(--color-focus, #3456d1);
  outline-offset: 2px;
}

.delivery-list__title {
  font-weight: 700;
}

.delivery-list__meta,
.delivery-list__evidence {
  color: var(--color-text-muted, #596579);
  font-size: 0.9rem;
}

.delivery-list-recovery {
  display: flex;
  gap: 0.75rem;
  margin-top: 1rem;
}

@media (max-width: 40rem) {
  .delivery-list-filters,
  .delivery-list-filters label,
  .delivery-list-filters select {
    width: 100%;
  }
}
</style>
