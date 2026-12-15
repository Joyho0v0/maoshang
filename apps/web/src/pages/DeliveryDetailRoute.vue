<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  deliveryActivityQueryKey,
  deliveryActivityReadContext,
  deliveryPageStateForError,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  orderDeliveryQueryKey,
  type DeliveryActivityPageV2,
  type DeliveryActivityQuery,
  type DeliveryReadApi,
  type DeliveryReadSessionContext,
  type DeliveryV2,
} from '../core/delivery-read-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

const route = useRoute();
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireDeliveryReadApi(inject<DeliveryReadApi | undefined>(DELIVERY_READ_API_KEY));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(unsubscribeSession);

const lookupKind = computed(() => typeof route.params.orderId === 'string' ? 'order' as const : 'delivery' as const);
const lookupId = computed(() => {
  const param = lookupKind.value === 'order' ? route.params.orderId : route.params.deliveryId;
  return typeof param === 'string' ? param : '';
});
const sessionContext = computed(() => deliveryReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DeliveryReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

interface ScopedDelivery extends DeliveryReadSessionContext {
  readonly lookupKind: 'order' | 'delivery';
  readonly lookupId: string;
  readonly data: DeliveryV2;
}

const deliveryQuery = useQuery({
  queryKey: computed(() => lookupKind.value === 'order'
    ? orderDeliveryQueryKey(lookupId.value, queryContext.value)
    : deliveryReadQueryKey(lookupId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey(queryKey),
  enabled: computed(() => lookupId.value.length > 0 && sessionContext.value !== undefined),
  retry: false,
});

const deliveryForCurrentSession = computed(() => currentSessionData(deliveryQuery.data.value));
const state = computed<DomainPageState>(() => {
  if (lookupId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (deliveryQuery.isPending.value) return 'loading';
  if (deliveryQuery.error.value !== null) return deliveryPageStateForError(deliveryQuery.error.value);
  return deliveryForCurrentSession.value === undefined ? 'empty' : 'ready';
});
const delivery = computed(() => state.value === 'ready' ? deliveryForCurrentSession.value?.data ?? null : null);
const activityContext = computed(() => delivery.value === null
  ? undefined
  : deliveryActivityReadContext(sessionSnapshot.value, delivery.value));
const activityCursors = shallowRef<(string | undefined)[]>([undefined]);
const activityPages = shallowRef<ReadonlyMap<string, DeliveryActivityPageV2>>(new Map());
const activityCacheGeneration = shallowRef(0);
const activityProjectionIsolated = shallowRef(false);
const activityIsolationError = shallowRef<ReturnType<typeof toDomainApiError> | null>(null);
const activityCursor = computed(() => activityCursors.value.at(-1));
const activityRequest = computed<DeliveryActivityQuery>(() => ({
  'page[size]': 20,
  ...(activityCursor.value === undefined ? {} : { 'page[after]': activityCursor.value }),
  sort: '-occurredAt,-id',
}));

interface ScopedActivityPage extends DeliveryReadSessionContext {
  readonly deliveryId: string;
  readonly cursor: string | undefined;
  readonly data: DeliveryActivityPageV2;
}

const activityQuery = useQuery({
  queryKey: computed(() => [
    ...deliveryActivityQueryKey(delivery.value?.id ?? '', activityRequest.value, queryContext.value),
    activityCacheGeneration.value,
  ]),
  enabled: computed(() => delivery.value !== null && activityContext.value !== undefined && !activityProjectionIsolated.value),
  retry: false,
  queryFn: ({ queryKey }) => readActivityForQueryKey(queryKey),
});

watch(() => activityQuery.data.value, (page) => {
  if (activityProjectionIsolated.value || page === undefined || !isCurrentActivityPage(page)) return;
  const pages = new Map(activityPages.value);
  pages.set(cursorKey(page.cursor), page.data);
  activityPages.value = pages;
}, { immediate: true });

const currentActivityPage = computed(() => {
  if (activityProjectionIsolated.value) return undefined;
  const page = activityQuery.data.value;
  return page !== undefined && isCurrentActivityPage(page) ? page : undefined;
});
const activities = computed(() => activityContext.value === undefined || activityProjectionIsolated.value
  ? []
  : activityCursors.value.flatMap((cursor) => activityPages.value.get(cursorKey(cursor))?.data ?? []));
const nextActivityCursor = computed(() => currentActivityPage.value?.data.page.hasNext === true
  ? currentActivityPage.value.data.page.nextCursor ?? ''
  : '');
const activityError = computed(() => activityQuery.error.value === null
  ? null
  : toDomainApiError(activityQuery.error.value));
const activityDisplayError = computed(() => activityIsolationError.value ?? activityError.value);
const invalidActivityCursor = computed(() => {
  const problem = activityDisplayError.value?.problem;
  const validationMeta = problem?.meta;
  if (problem?.status !== 400 || problem.code !== 'VALIDATION_FAILED'
    || !isRecord(validationMeta) || validationMeta.kind !== 'VALIDATION'
    || !Array.isArray(validationMeta.violations)) return false;
  return validationMeta.violations.some((violation) => isRecord(violation)
    && violation.field === 'page[after]' && violation.code === 'INVALID_CURSOR');
});

watch(() => activityError.value, (error) => {
  if (activityProjectionIsolated.value || error === null
    || (error.problem.status !== 403 && error.problem.status !== 404)) return;
  isolateActivityProjection(error);
}, { flush: 'sync' });

watch([
  () => lookupKind.value,
  () => lookupId.value,
  () => sessionContext.value?.sessionEpoch,
  () => sessionContext.value?.scopeFingerprint,
  () => sessionContext.value?.authzVersion,
  () => activityContext.value !== undefined,
], () => {
  activityCursors.value = [undefined];
  activityPages.value = new Map();
  activityProjectionIsolated.value = false;
  activityIsolationError.value = null;
}, { flush: 'sync' });

const requestId = computed(() => deliveryQuery.error.value === null
  ? ''
  : toDomainApiError(deliveryQuery.error.value).problem.requestId ?? '');

async function readForQueryKey(queryKey: readonly unknown[]): Promise<ScopedDelivery> {
  const isOrderLookup = queryKey[2] === 'delivery';
  const identity = isOrderLookup ? queryKey[3] : queryKey[4];
  const requestedId = isOrderLookup && isRecord(identity) ? identity.orderId : isOrderLookup ? undefined : queryKey[3];
  const epochIndex = isOrderLookup ? 4 : 5;
  const requestedContext = isRecord(identity)
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[epochIndex] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[epochIndex] as number,
    }
    : undefined;
  const requestedKind = isOrderLookup ? 'order' : 'delivery';
  if (typeof requestedId !== 'string' || requestedContext === undefined
    || !isCurrentSession(requestedContext) || lookupKind.value !== requestedKind || lookupId.value !== requestedId) {
    throw new SessionEpochChangedError();
  }
  const data = requestedKind === 'order' ? await api.getOrderDelivery(requestedId) : await api.getDelivery(requestedId);
  if (!isCurrentSession(requestedContext) || lookupKind.value !== requestedKind || lookupId.value !== requestedId) {
    throw new SessionEpochChangedError();
  }
  return { lookupKind: requestedKind, lookupId: requestedId, data, ...requestedContext };
}

async function readActivityForQueryKey(queryKey: readonly unknown[]): Promise<ScopedActivityPage> {
  const identity = isRecord(queryKey[3]) ? queryKey[3] : undefined;
  const requestedId = identity?.resourceId;
  const requestedCursor = identity !== undefined && typeof identity.cursor === 'string' ? identity.cursor : undefined;
  const requestedContext = identity !== undefined
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[4] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[4] as number,
    }
    : undefined;
  const resource = delivery.value;
  if (typeof requestedId !== 'string' || requestedContext === undefined || resource === null
    || resource.id !== requestedId || activityCursor.value !== requestedCursor
    || !isCurrentActivitySession(requestedContext, requestedId)) throw new SessionEpochChangedError();
  const query: DeliveryActivityQuery = {
    'page[size]': typeof identity?.pageSize === 'number' ? identity.pageSize : 20,
    ...(requestedCursor === undefined ? {} : { 'page[after]': requestedCursor }),
    sort: typeof identity?.sort === 'string' ? identity.sort as NonNullable<DeliveryActivityQuery['sort']> : '-occurredAt,-id',
  };
  const data = await api.listDeliveryActivity(resource, query);
  if (activityCursor.value !== requestedCursor || !isCurrentActivitySession(requestedContext, requestedId)) {
    throw new SessionEpochChangedError();
  }
  return { deliveryId: requestedId, cursor: requestedCursor, data, ...requestedContext };
}

function currentSessionData(value: ScopedDelivery | undefined): ScopedDelivery | undefined {
  const context = sessionContext.value;
  return value !== undefined
    && context !== undefined
    && value.lookupKind === lookupKind.value
    && value.lookupId === lookupId.value
    && value.sessionEpoch === context.sessionEpoch
    && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion
    ? value
    : undefined;
}

function isCurrentSession(context: DeliveryReadSessionContext): boolean {
  const current = deliveryReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined
    && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint
    && current.authzVersion === context.authzVersion;
}

function isCurrentActivitySession(context: DeliveryReadSessionContext, requestedDeliveryId: string): boolean {
  const scopedDelivery = deliveryForCurrentSession.value;
  if (scopedDelivery === undefined || scopedDelivery.data.id !== requestedDeliveryId
    || scopedDelivery.sessionEpoch !== context.sessionEpoch
    || scopedDelivery.scopeFingerprint !== context.scopeFingerprint
    || scopedDelivery.authzVersion !== context.authzVersion) return false;
  const current = deliveryActivityReadContext(sessionRuntime.snapshot, scopedDelivery.data);
  return current !== undefined && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint && current.authzVersion === context.authzVersion;
}

function isCurrentActivityPage(value: ScopedActivityPage): boolean {
  const context = activityContext.value;
  return context !== undefined && value.deliveryId === delivery.value?.id && value.cursor === activityCursor.value
    && value.sessionEpoch === context.sessionEpoch && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion;
}

function nextActivities(): void {
  if (nextActivityCursor.value.length > 0) activityCursors.value = [...activityCursors.value, nextActivityCursor.value];
}

function previousActivities(): void {
  if (activityCursors.value.length > 1) activityCursors.value = activityCursors.value.slice(0, -1);
}

function retryActivities(): void {
  if (activityProjectionIsolated.value || invalidActivityCursor.value) {
    restartActivityReadFromFirstPage();
    return;
  }
  void activityQuery.refetch();
}

function isolateActivityProjection(error: ReturnType<typeof toDomainApiError>): void {
  const deliveryId = delivery.value?.id;
  activityProjectionIsolated.value = true;
  activityIsolationError.value = error;
  activityCursors.value = [undefined];
  activityPages.value = new Map();
  activityCacheGeneration.value += 1;
  if (deliveryId !== undefined) removeActivityQueryCache(deliveryId);
}

function restartActivityReadFromFirstPage(): void {
  const deliveryId = delivery.value?.id;
  activityProjectionIsolated.value = true;
  activityCursors.value = [undefined];
  activityPages.value = new Map();
  activityCacheGeneration.value += 1;
  if (deliveryId !== undefined) removeActivityQueryCache(deliveryId);
  activityIsolationError.value = null;
  activityProjectionIsolated.value = false;
}

function removeActivityQueryCache(deliveryId: string): void {
  sessionRuntime.queryClient.removeQueries({
    predicate: ({ queryKey }) => {
      const identity = isRecord(queryKey[3]) ? queryKey[3] : undefined;
      return queryKey[0] === 'v2' && queryKey[1] === 'deliveries' && queryKey[2] === 'activity'
        && identity?.resourceId === deliveryId;
    },
  });
}

function cursorKey(cursor: string | undefined): string {
  return cursor ?? '__first__';
}

function pageStateKind(value: DomainPageState): PageStateKind {
  return value === 'ready' ? 'empty' : value;
}

function pageStateCopy(value: DomainPageState): { heading: string; message: string } {
  switch (value) {
    case 'loading': return { heading: '正在加载交付', message: '正在读取交付详情。' };
    case 'empty': return { heading: '交付不可见', message: '当前授权范围内没有可展示的交付。' };
    case 'forbidden': return { heading: '当前身份无权访问', message: '服务端没有授予这项交付的读取权限。' };
    case 'offline': return { heading: '交付服务暂时不可用', message: '连接恢复后可以重新读取交付详情。' };
    case 'error': return { heading: '交付读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' };
    case 'ready': return { heading: '', message: '' };
  }
}

function statusLabel(value: DeliveryV2['status']): string {
  return ({
    PLANNED: '计划中',
    IN_PROGRESS: '进行中',
    BLOCKED: '受阻',
    COMPLETED: '已完成',
    CANCELLED: '已取消',
  })[value];
}

function milestoneLabel(value: DeliveryV2['currentMilestone']): string {
  return ({
    FOB_COMPLETED: 'FOB 已完成',
    SHIPPED: '已发运',
    ARRIVED_PORT: '已抵达港口',
    RECEIVED: '已签收',
  })[value];
}

function milestoneStatusLabel(value: DeliveryV2['milestones'][number]['status']): string {
  return ({ PENDING: '待完成', COMPLETED: '已完成', SKIPPED: '已跳过' })[value];
}

function referenceLabel(value: { readonly visibility: 'VISIBLE' | 'REDACTED'; readonly label?: string | null } | null): string {
  if (value === null) return '未分配';
  return value.visibility === 'VISIBLE' ? value.label ?? '未命名' : '已隐藏';
}

function timestamp(value: string | null): string {
  if (value === null) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')} UTC`;
}

function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

function requireDeliveryReadApi(value: DeliveryReadApi | undefined): DeliveryReadApi {
  if (value === undefined) throw new Error('Delivery read API provider is missing.');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
</script>

<template>
  <div class="page domain-page detail-page delivery-detail-page">
    <PageState
      v-if="state !== 'ready' || !delivery"
      :state="pageStateKind(state)"
      :heading="pageStateCopy(state).heading"
      :message="pageStateCopy(state).message"
      :request-id="requestId"
      :heading-level="1"
    />
    <template v-else>
      <header class="page-intro domain-page__intro">
        <div>
          <p class="eyebrow">
            交付详情
          </p>
          <h1>{{ delivery.order.visibility === 'VISIBLE' ? delivery.order.label : '交付计划' }}</h1>
        </div>
        <RouterLink
          v-if="lookupKind === 'order' && delivery.order.visibility === 'VISIBLE'"
          class="button button--quiet"
          :to="`/orders/${lookupId}`"
        >
          返回订单详情
        </RouterLink>
      </header>

      <section
        class="detail-card"
        aria-labelledby="delivery-summary-heading"
      >
        <h2 id="delivery-summary-heading">
          交付摘要
        </h2>
        <dl>
          <div><dt>状态</dt><dd>{{ statusLabel(delivery.status) }}</dd></div>
          <div><dt>当前里程碑</dt><dd>{{ milestoneLabel(delivery.currentMilestone) }}</dd></div>
          <div><dt>订单</dt><dd>{{ referenceLabel(delivery.order) }}</dd></div>
          <div><dt>负责人</dt><dd>{{ referenceLabel(delivery.owner) }}</dd></div>
          <div><dt>负责组</dt><dd>{{ referenceLabel(delivery.ownerGroup) }}</dd></div>
        </dl>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-milestones-heading"
      >
        <h2 id="delivery-milestones-heading">
          里程碑
        </h2>
        <ol class="delivery-milestones">
          <li
            v-for="milestone in delivery.milestones"
            :key="milestone.code"
          >
            <h3>{{ milestoneLabel(milestone.code) }}</h3>
            <p>{{ milestoneStatusLabel(milestone.status) }}</p>
            <dl>
              <div>
                <dt>计划时间</dt><dd>
                  <time
                    v-if="milestone.plannedAt"
                    :datetime="milestone.plannedAt"
                  >{{ timestamp(milestone.plannedAt) }}</time><span v-else>—</span>
                </dd>
              </div>
              <div>
                <dt>实际时间</dt><dd>
                  <time
                    v-if="milestone.actualAt"
                    :datetime="milestone.actualAt"
                  >{{ timestamp(milestone.actualAt) }}</time><span v-else>—</span>
                </dd>
              </div>
              <div v-if="milestone.location">
                <dt>地点</dt><dd>{{ milestone.location }}</dd>
              </div>
              <div v-if="milestone.note">
                <dt>说明</dt><dd>{{ milestone.note }}</dd>
              </div>
            </dl>
          </li>
        </ol>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-exceptions-heading"
      >
        <h2 id="delivery-exceptions-heading">
          未解决异常
        </h2>
        <ul v-if="delivery.openExceptions.length > 0">
          <li
            v-for="exception in delivery.openExceptions"
            :key="exception.id"
          >
            <strong>{{ exception.severity }} · {{ exception.summary }}</strong>
            <p v-if="exception.details">
              {{ exception.details }}
            </p>
          </li>
        </ul>
        <p v-else>
          当前没有未解决异常。
        </p>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-evidence-heading"
      >
        <h2 id="delivery-evidence-heading">
          附件引用
        </h2>
        <p>{{ delivery.evidence.length === 0 ? '暂无附件。' : `已关联 ${delivery.evidence.length} 项附件引用。` }}</p>
      </section>

      <section
        v-if="activityContext !== undefined"
        class="detail-card"
        aria-labelledby="delivery-activity-heading"
      >
        <h2 id="delivery-activity-heading">
          交付活动
        </h2>
        <div
          v-if="activityDisplayError"
          class="inline-error"
          role="alert"
        >
          <strong>交付活动读取失败</strong>
          <p>
            {{ activityDisplayError.problem.title }}
          </p>
          <p v-if="activityDisplayError.problem.requestId">
            请求编号：{{ activityDisplayError.problem.requestId }}
          </p>
          <button
            class="button button--quiet"
            type="button"
            :aria-label="invalidActivityCursor ? '重新从第一页读取交付活动' : '重试读取交付活动'"
            @click="retryActivities"
          >
            {{ invalidActivityCursor ? '重新从第一页读取交付活动' : '重试读取交付活动' }}
          </button>
        </div>
        <p
          v-else-if="activityQuery.isPending.value && currentActivityPage === undefined"
          aria-live="polite"
        >
          正在读取交付活动…
        </p>
        <p v-else-if="activities.length === 0">
          暂无交付活动。
        </p>
        <ol
          v-else
          class="delivery-activity-list"
        >
          <li
            v-for="activity in activities"
            :key="activity.id"
          >
            <p>
              <strong>{{ activity.action }}</strong> · {{ activity.actor.visibility === 'VISIBLE' ? activity.actor.label ?? '未命名' : '已隐藏' }}
            </p>
            <p v-if="activity.note">
              {{ activity.note }}
            </p>
            <p v-if="activity.reason">
              原因：{{ activity.reason }}
            </p>
            <time :datetime="activity.occurredAt">{{ timestamp(activity.occurredAt) }}</time>
          </li>
        </ol>
        <nav
          class="delivery-activity-pager"
          aria-label="交付活动分页"
        >
          <button
            type="button"
            aria-label="上一页交付活动"
            :disabled="activityCursors.length <= 1 || activityQuery.isFetching.value"
            @click="previousActivities"
          >
            上一页
          </button>
          <button
            type="button"
            aria-label="下一页交付活动"
            :disabled="nextActivityCursor.length === 0 || activityQuery.isFetching.value"
            @click="nextActivities"
          >
            下一页
          </button>
        </nav>
      </section>
    </template>
  </div>
</template>

<style scoped>
.delivery-detail-page h1,
.delivery-milestones li {
  min-width: 0;
  overflow-wrap: anywhere;
}

.delivery-milestones {
  display: grid;
  gap: 1rem;
  padding-inline-start: 1.25rem;
}

.delivery-activity-list {
  display: grid;
  gap: 0.75rem;
  padding-inline-start: 1.25rem;
}

.delivery-activity-pager {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.delivery-milestones li {
  padding-inline-start: 0.5rem;
}

@media (max-width: 40rem) {
  .delivery-detail-page {
    padding-inline: 1rem;
  }
}
</style>
