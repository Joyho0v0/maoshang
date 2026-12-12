<script setup lang="ts">
import { computed, inject, onUnmounted, reactive, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRouter, type RouteLocationRaw } from 'vue-router';

import { pageStateForError, toDomainApiError, type DomainPageState } from '../core/domain-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import {
  type WorkbenchSessionContext,
  type WorkbenchSummaryV2,
  type WorkspaceApi,
} from '../core/workspace-api';
import PageState from '../ui/PageState.vue';

const isDevelopmentBuild = import.meta.env.DEV;
const api = import.meta.env.DEV
  ? inject<WorkspaceApi | undefined>('workspace-api', undefined)
  : undefined;
const workbench = import.meta.env.DEV && api !== undefined ? createWorkspaceState(api) : undefined;

function createWorkspaceState(api: WorkspaceApi) {
  const workspaceApiModule = shallowRef<typeof import('../core/workspace-api')>();
  void import('../core/workspace-api').then((module) => {
    workspaceApiModule.value = module;
  });
  const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
  const router = useRouter();
  const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
  const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
    sessionSnapshot.value = snapshot;
  });
  onUnmounted(unsubscribeSession);

  const sessionContext = computed(() => workspaceApiModule.value?.workbenchSessionContext(sessionSnapshot.value));
  const canRead = computed(() => sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('workbench.read') === true);
  const summaryOptions = {} as const;

  const summaryQuery = useQuery({
    queryKey: computed(() => workspaceApiModule.value?.workspaceSummaryQueryKey(sessionContext.value, summaryOptions)
      ?? ['v2', 'workbench', 'summary', 'disabled']),
    queryFn: ({ queryKey }) => readForQueryKey(queryKey),
    enabled: computed(() => canRead.value
      && sessionContext.value !== undefined
      && workspaceApiModule.value !== undefined),
    retry: false,
  });

  const currentSummary = computed(() => {
    const result = summaryQuery.data.value;
    const context = sessionContext.value;
    return canRead.value
      && result !== undefined
      && context !== undefined
      && matchesContext(result, context)
      ? result.data
      : undefined;
  });

  const state = computed<DomainPageState>(() => {
    if (!canRead.value) return 'forbidden';
    if (summaryQuery.isPending.value) return 'loading';
    if (summaryQuery.error.value !== null) return pageStateForError(summaryQuery.error.value);
    return currentSummary.value === undefined ? 'empty' : 'ready';
  });

  const stateCopy = computed(() => {
    if (!canRead.value) {
      return {
        heading: '当前身份无权读取工作台摘要',
        message: '工作台只展示服务端按当前身份授权的摘要。此身份不会发起摘要请求。',
      };
    }
    if (state.value === 'loading') {
      return { heading: '正在同步工作台摘要', message: '正在读取当前身份的一次原子摘要。' };
    }
    if (state.value === 'offline') {
      return { heading: '工作台服务暂不可用', message: '授权摘要未能完整返回；本页不会显示部分模块结果。' };
    }
    if (state.value === 'forbidden') {
      return { heading: '工作台摘要访问被拒绝', message: '本次请求被拒绝，页面不会改用其他接口补齐数据。' };
    }
    if (state.value === 'error') {
      return { heading: '摘要读取失败', message: '授权摘要未能完整返回；请保留请求编号并重试。' };
    }
    if (state.value === 'empty') {
      return { heading: '当前范围没有可显示的摘要', message: '服务端尚未提供当前开发模式的工作台摘要。' };
    }
    return { heading: '当前授权范围暂无可显示模块', message: '服务端未返回任何已授权的摘要分区。' };
  });

  const requestId = computed(() => {
    const error = summaryQuery.error.value;
    return error === null ? '' : toDomainApiError(error).problem.requestId ?? '';
  });

  interface WorkbenchCardView {
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly target: RouteLocationRaw | undefined;
    readonly kind: 'document' | 'delivery' | 'task';
  }

  interface WorkbenchBucketView {
    readonly key: string;
    readonly label: string;
    readonly count: number;
    readonly items: readonly WorkbenchCardView[];
  }

  const documentBuckets = computed<readonly WorkbenchBucketView[]>(() => {
    const section = currentSummary.value?.documents;
    if (section === undefined) return [];
    return [
      makeBucketView('reviewPending', '待审核', section.reviewPending.count, section.reviewPending.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${item.type} · ${item.status}`,
        kind: 'document' as const,
        target: targetFor('document', item.id),
      }))),
      makeBucketView('renderFailed', '渲染异常', section.renderFailed.count, section.renderFailed.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${item.type} · ${item.status}`,
        kind: 'document' as const,
        target: targetFor('document', item.id),
      }))),
      makeBucketView('recentlyIssued', '最近签发', section.recentlyIssued.count, section.recentlyIssued.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${item.type} · ${item.status}`,
        kind: 'document' as const,
        target: targetFor('document', item.id),
      }))),
    ];
  });

  const deliveryBuckets = computed<readonly WorkbenchBucketView[]>(() => {
    const section = currentSummary.value?.deliveries;
    if (section === undefined) return [];
    return [
      makeBucketView('blocked', '受阻交付', section.blocked.count, section.blocked.items.map((item) => ({
        id: item.id,
        title: milestoneLabel(item.milestone),
        description: item.status,
        kind: 'delivery' as const,
        target: targetFor('delivery', item.id),
      }))),
      makeBucketView('milestonesDue', '即将到期', section.milestonesDue.count, section.milestonesDue.items.map((item) => ({
        id: item.id,
        title: milestoneLabel(item.milestone),
        description: item.status,
        kind: 'delivery' as const,
        target: targetFor('delivery', item.id),
      }))),
      makeBucketView('openExceptions', '未解决异常', section.openExceptions.count, section.openExceptions.items.map((item) => ({
        id: item.id,
        title: milestoneLabel(item.milestone),
        description: item.status,
        kind: 'delivery' as const,
        target: targetFor('delivery', item.id),
      }))),
    ];
  });

  const taskBuckets = computed<readonly WorkbenchBucketView[]>(() => {
    const section = currentSummary.value?.tasks;
    if (section === undefined) return [];
    return [
      makeBucketView('today', '今日待办', section.today.count, section.today.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${priorityLabel(item.priority)} · ${item.status}`,
        kind: 'task' as const,
        target: targetFor('task', item.id),
      }))),
      makeBucketView('upcoming', '即将开始', section.upcoming.count, section.upcoming.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${priorityLabel(item.priority)} · ${item.status}`,
        kind: 'task' as const,
        target: targetFor('task', item.id),
      }))),
      makeBucketView('overdue', '已逾期', section.overdue.count, section.overdue.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${priorityLabel(item.priority)} · ${item.status}`,
        kind: 'task' as const,
        target: targetFor('task', item.id),
      }))),
      makeBucketView('unassigned', '未分配', section.unassigned.count, section.unassigned.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${priorityLabel(item.priority)} · ${item.status}`,
        kind: 'task' as const,
        target: targetFor('task', item.id),
      }))),
    ];
  });

  function makeBucketView(key: string, label: string, count: number, items: readonly WorkbenchCardView[]): WorkbenchBucketView {
    return { key, label, count, items };
  }

  function targetFor(kind: WorkbenchCardView['kind'], id: string): RouteLocationRaw | undefined {
    if (kind === 'task') {
      if (import.meta.env.DEV && router.hasRoute('task-detail')) {
        return { name: 'task-detail', params: { taskId: id } };
      }
      return undefined;
    }
    const target = {
      document: { name: 'document-detail', parameter: 'documentId' },
      delivery: { name: 'delivery-detail', parameter: 'deliveryId' },
    }[kind];
    return router.hasRoute(target.name)
      ? { name: target.name, params: { [target.parameter]: id } }
      : undefined;
  }

  function milestoneLabel(value: string): string {
    return ({
      FOB_COMPLETED: 'FOB 已完成',
      SHIPPED: '已发运',
      ARRIVED_PORT: '已到港',
      RECEIVED: '已签收',
    } as Record<string, string>)[value] ?? value;
  }

  function priorityLabel(value: string): string {
    return ({ LOW: '低优先级', MEDIUM: '普通优先级', HIGH: '高优先级', URGENT: '紧急' } as Record<string, string>)[value] ?? value;
  }

  function scopeLabel(scope: WorkbenchSummaryV2['appliedScope']): string {
    return ({ OWN: '本人范围', GROUP_SET: '授权组范围', ALL_ORG: '组织范围' })[scope];
  }

  function retry(): void {
    void summaryQuery.refetch();
  }

  interface ScopedSummary extends WorkbenchSessionContext {
    readonly data: WorkbenchSummaryV2;
  }

  async function readForQueryKey(queryKey: readonly unknown[]): Promise<ScopedSummary> {
    const requestContext = queryKey[queryKey.length - 1];
    if (!isRecord(requestContext)
      || typeof requestContext.sessionEpoch !== 'number'
      || typeof requestContext.scopeFingerprint !== 'string'
      || typeof requestContext.authzVersion !== 'number') {
      throw new SessionEpochChangedError();
    }
    const context: WorkbenchSessionContext = {
      sessionEpoch: requestContext.sessionEpoch,
      scopeFingerprint: requestContext.scopeFingerprint,
      authzVersion: requestContext.authzVersion,
    };
    if (!isCurrentSession(context)) throw new SessionEpochChangedError();
    const options = {
      ...(typeof requestContext.asOf === 'string' ? { asOf: requestContext.asOf } : {}),
      ...(typeof requestContext.timeZone === 'string' ? { timeZone: requestContext.timeZone } : {}),
    };
    const data = await api.getWorkbenchSummaryV2(options);
    if (!isCurrentSession(context)) throw new SessionEpochChangedError();
    return { ...context, data };
  }

  function isCurrentSession(context: WorkbenchSessionContext): boolean {
    const snapshot = sessionRuntime.snapshot;
    const current = workspaceApiModule.value?.workbenchSessionContext(snapshot);
    return snapshot.status === 'authenticated'
      && snapshot.identity?.capabilities.includes('workbench.read') === true
      && current !== undefined
      && matchesContext(context, current);
  }

  function matchesContext(left: WorkbenchSessionContext, right: WorkbenchSessionContext): boolean {
    return left.sessionEpoch === right.sessionEpoch
      && left.scopeFingerprint === right.scopeFingerprint
      && left.authzVersion === right.authzVersion;
  }

  function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
    if (value === undefined) throw new Error('Session runtime provider is missing.');
    return value;
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  return reactive({
    state,
    stateCopy,
    requestId,
    currentSummary,
    documentBuckets,
    deliveryBuckets,
    taskBuckets,
    scopeLabel,
    retry,
  });
}
</script>

<template>
  <div
    v-if="!isDevelopmentBuild || workbench === undefined"
    class="page page--workspace"
  >
    <section class="page-intro">
      <div>
        <p class="eyebrow">
          今天的业务脉搏
        </p>
        <h1>工作台骨架已就绪</h1>
        <p>这里将承接订单漏斗、回款提醒和客户跟进。本阶段先把安全边界和可替换的接口入口准备好。</p>
      </div>
      <span class="stage-badge">前端并行层</span>
    </section>
    <PageState
      state="empty"
      heading="还没有接入业务数据"
      message="真实契约冻结后，工作台会从同一个适配器读取客户、订单和待办。当前 fixture 只用于验证壳的状态表现。"
    />
  </div>

  <div
    v-else
    class="page page--workspace"
  >
    <section class="page-intro workspace-intro">
      <div>
        <p class="eyebrow">
          今天的业务脉搏
        </p>
        <h1>工作台</h1>
        <p>摘要来自同一次服务端快照，并严格遵循当前身份的授权范围。</p>
      </div>
      <span class="stage-badge">原子摘要</span>
    </section>

    <PageState
      v-if="workbench.state !== 'ready'"
      :state="workbench.state === 'ready' ? 'empty' : workbench.state"
      :heading="workbench.stateCopy.heading"
      :message="workbench.stateCopy.message"
      :request-id="workbench.requestId"
      :action-label="workbench.state === 'error' || workbench.state === 'offline' ? '重新加载' : ''"
      @action="workbench.retry"
    />

    <template v-else-if="workbench.currentSummary">
      <p
        class="workbench-as-of"
        data-testid="summary-as-of"
      >
        统计时间 <time :datetime="workbench.currentSummary.asOf">{{ workbench.currentSummary.asOf }}</time>
        <span>· {{ workbench.currentSummary.timeZone }}</span>
        <span>· {{ workbench.scopeLabel(workbench.currentSummary.appliedScope) }}</span>
      </p>

      <p
        v-if="!workbench.currentSummary.documents && !workbench.currentSummary.deliveries && !workbench.currentSummary.tasks"
        class="workbench-empty"
        role="status"
      >
        当前授权范围暂无可显示模块。
      </p>

      <section
        v-if="workbench.currentSummary.documents"
        class="workbench-section"
        data-testid="section-documents"
        aria-labelledby="documents-heading"
      >
        <div class="workbench-section__heading">
          <div>
            <p class="eyebrow">
              文件与审批
            </p>
            <h2 id="documents-heading">
              单证
            </h2>
          </div>
        </div>
        <div class="workbench-buckets">
          <article
            v-for="bucket in workbench.documentBuckets"
            :key="bucket.key"
            class="workbench-bucket"
          >
            <div class="workbench-bucket__heading">
              <h3>{{ bucket.label }}</h3>
              <span :data-testid="`bucket-count-documents-${bucket.key}`">{{ bucket.count }}</span>
            </div>
            <p
              v-if="bucket.items.length === 0"
              class="workbench-bucket__empty"
            >
              暂无待处理项目
            </p>
            <ul
              v-else
              class="workbench-cards"
            >
              <li
                v-for="item in bucket.items"
                :key="item.id"
                class="workbench-card"
              >
                <RouterLink
                  v-if="item.target"
                  :to="item.target"
                  class="workbench-card__title"
                >
                  {{ item.title }}
                </RouterLink>
                <span
                  v-else
                  class="workbench-card__title"
                >{{ item.title }}</span>
                <span class="workbench-card__description">{{ item.description }}</span>
              </li>
            </ul>
          </article>
        </div>
      </section>

      <section
        v-if="workbench.currentSummary.deliveries"
        class="workbench-section"
        data-testid="section-deliveries"
        aria-labelledby="deliveries-heading"
      >
        <div class="workbench-section__heading">
          <div>
            <p class="eyebrow">
              交付跟进
            </p>
            <h2 id="deliveries-heading">
              交付
            </h2>
          </div>
        </div>
        <div class="workbench-buckets">
          <article
            v-for="bucket in workbench.deliveryBuckets"
            :key="bucket.key"
            class="workbench-bucket"
          >
            <div class="workbench-bucket__heading">
              <h3>{{ bucket.label }}</h3>
              <span :data-testid="`bucket-count-deliveries-${bucket.key}`">{{ bucket.count }}</span>
            </div>
            <p
              v-if="bucket.items.length === 0"
              class="workbench-bucket__empty"
            >
              暂无待处理项目
            </p>
            <ul
              v-else
              class="workbench-cards"
            >
              <li
                v-for="item in bucket.items"
                :key="item.id"
                class="workbench-card"
              >
                <RouterLink
                  v-if="item.target"
                  :to="item.target"
                  class="workbench-card__title"
                >
                  {{ item.title }}
                </RouterLink>
                <span
                  v-else
                  class="workbench-card__title"
                >{{ item.title }}</span>
                <span class="workbench-card__description">{{ item.description }}</span>
              </li>
            </ul>
          </article>
        </div>
      </section>

      <section
        v-if="workbench.currentSummary.tasks"
        class="workbench-section"
        data-testid="section-tasks"
        aria-labelledby="tasks-heading"
      >
        <div class="workbench-section__heading">
          <div>
            <p class="eyebrow">
              协同与跟进
            </p>
            <h2 id="tasks-heading">
              任务
            </h2>
          </div>
        </div>
        <div class="workbench-buckets">
          <article
            v-for="bucket in workbench.taskBuckets"
            :key="bucket.key"
            class="workbench-bucket"
          >
            <div class="workbench-bucket__heading">
              <h3>{{ bucket.label }}</h3>
              <span :data-testid="`bucket-count-${bucket.key}`">{{ bucket.count }}</span>
            </div>
            <p
              v-if="bucket.items.length === 0"
              class="workbench-bucket__empty"
            >
              暂无待处理项目
            </p>
            <ul
              v-else
              class="workbench-cards"
            >
              <li
                v-for="item in bucket.items"
                :key="item.id"
                class="workbench-card"
              >
                <RouterLink
                  v-if="item.target"
                  :to="item.target"
                  class="workbench-card__title"
                  :data-testid="item.kind === 'task' ? 'task-card' : undefined"
                >
                  {{ item.title }}
                </RouterLink>
                <span
                  v-else
                  class="workbench-card__title"
                >{{ item.title }}</span>
                <span class="workbench-card__description">{{ item.description }}</span>
              </li>
            </ul>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.workspace-intro { margin-bottom: 1.6rem; }
.workbench-as-of { display: flex; flex-wrap: wrap; gap: 0.45rem; margin: 0 0 1.5rem; color: var(--ink-muted); font-size: 0.88rem; }
.workbench-empty { border: 1px dashed var(--line); border-radius: 1rem; padding: 1.2rem; color: var(--ink-muted); }
.workbench-section { margin: 2rem 0 2.6rem; }
.workbench-section__heading { display: flex; align-items: end; justify-content: space-between; margin-bottom: 1rem; }
.workbench-section__heading h2 { margin: 0.3rem 0 0; }
.workbench-buckets { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.8rem; }
.workbench-section[data-testid='section-tasks'] .workbench-buckets { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.workbench-bucket { min-width: 0; border: 1px solid var(--line); border-radius: 0.9rem; background: var(--surface-raised, #fff); padding: 1rem; }
.workbench-bucket__heading { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.workbench-bucket__heading h3 { margin: 0; font-size: 0.94rem; }
.workbench-bucket__heading span { color: var(--accent-strong, #8b5b2d); font-size: 1.25rem; font-weight: 800; }
.workbench-bucket__empty { margin: 1.1rem 0 0; color: var(--ink-muted); font-size: 0.86rem; }
.workbench-cards { display: grid; gap: 0.7rem; margin: 1rem 0 0; padding: 0; list-style: none; }
.workbench-card { display: grid; gap: 0.3rem; min-width: 0; }
.workbench-card__title { overflow-wrap: anywhere; color: var(--ink); font-weight: 700; text-decoration-color: var(--line-strong); text-underline-offset: 0.2em; }
.workbench-card__description { color: var(--ink-muted); font-size: 0.78rem; }
@media (max-width: 900px) {
  .workbench-buckets,
  .workbench-section[data-testid='section-tasks'] .workbench-buckets { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .workbench-buckets,
  .workbench-section[data-testid='section-tasks'] .workbench-buckets { grid-template-columns: minmax(0, 1fr); }
}
</style>
