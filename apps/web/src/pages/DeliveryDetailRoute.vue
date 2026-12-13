<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  DELIVERY_READ_API_KEY,
  deliveryPageStateForError,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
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

const deliveryId = computed(() => typeof route.params.deliveryId === 'string' ? route.params.deliveryId : '');
const sessionContext = computed(() => deliveryReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DeliveryReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

const deliveryQuery = useQuery({
  queryKey: computed(() => deliveryReadQueryKey(deliveryId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey(queryKey, api.getDelivery),
  enabled: computed(() => deliveryId.value.length > 0 && sessionContext.value !== undefined),
});

const deliveryForCurrentSession = computed(() => currentSessionData(deliveryQuery.data.value));
const state = computed<DomainPageState>(() => {
  if (deliveryId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (deliveryQuery.isPending.value) return 'loading';
  if (deliveryQuery.error.value !== null) return deliveryPageStateForError(deliveryQuery.error.value);
  return deliveryForCurrentSession.value === undefined ? 'empty' : 'ready';
});
const delivery = computed(() => state.value === 'ready' ? deliveryForCurrentSession.value?.data ?? null : null);
const requestId = computed(() => deliveryQuery.error.value === null
  ? ''
  : toDomainApiError(deliveryQuery.error.value).problem.requestId ?? '');

interface ScopedDelivery extends DeliveryReadSessionContext {
  readonly deliveryId: string;
  readonly data: DeliveryV2;
}

async function readForQueryKey(
  queryKey: readonly unknown[],
  read: (id: string) => Promise<DeliveryV2>,
): Promise<ScopedDelivery> {
  const identity = queryKey[4];
  const requestedDeliveryId = queryKey[3];
  const requestedContext = isRecord(identity)
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[5] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[5] as number,
    }
    : undefined;
  if (typeof requestedDeliveryId !== 'string' || requestedContext === undefined || !isCurrentSession(requestedContext)) {
    throw new SessionEpochChangedError();
  }
  const data = await read(requestedDeliveryId);
  if (!isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
  return { deliveryId: requestedDeliveryId, data, ...requestedContext };
}

function currentSessionData(value: ScopedDelivery | undefined): ScopedDelivery | undefined {
  const context = sessionContext.value;
  return value !== undefined
    && context !== undefined
    && value.deliveryId === deliveryId.value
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

.delivery-milestones li {
  padding-inline-start: 0.5rem;
}

@media (max-width: 40rem) {
  .delivery-detail-page {
    padding-inline: 1rem;
  }
}
</style>
