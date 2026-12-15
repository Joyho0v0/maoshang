<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';

import {
  ADMIN_API_KEY,
  adminReadPageStateForError,
  adminReadQueryKey,
  adminReadSessionContext,
  sameAdminReadContext,
  type AdminApi,
} from '../core/admin-api';
import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime', undefined));
const api = requireAdminApi(inject<AdminApi | undefined>(ADMIN_API_KEY, undefined));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(unsubscribeSession);

const context = computed(() => adminReadSessionContext(sessionSnapshot.value, 'organization.tree.read'));
const treeQuery = useQuery({
  queryKey: computed(() => adminReadQueryKey('getCurrentOrganizationTreeV2', context.value)),
  enabled: computed(() => context.value !== undefined),
  queryFn: async () => {
    const requestedContext = context.value;
    if (requestedContext === undefined) throw new SessionEpochChangedError();
    const data = await api.getCurrentOrganizationTree(requestedContext);
    if (!sameAdminReadContext(requestedContext, context.value)) throw new SessionEpochChangedError();
    return { context: requestedContext, data };
  },
});

const tree = computed(() => {
  const result = treeQuery.data.value;
  return result !== undefined && sameAdminReadContext(result.context, context.value) ? result.data : undefined;
});
const state = computed<DomainPageState>(() => {
  if (context.value === undefined) return 'forbidden';
  if (treeQuery.isPending.value) return 'loading';
  if (treeQuery.error.value !== null) return adminReadPageStateForError(treeQuery.error.value);
  if (tree.value === undefined) return 'loading';
  return tree.value.nodes.length === 0 ? 'empty' : 'ready';
});
const requestId = computed(() => treeQuery.error.value === null
  ? ''
  : toDomainApiError(treeQuery.error.value).problem.requestId ?? '');

function stateKind(value: DomainPageState): PageStateKind {
  return value === 'ready' ? 'empty' : value;
}

function stateCopy(value: DomainPageState): { heading: string; message: string } {
  switch (value) {
    case 'loading': return { heading: '正在读取组织', message: '正在按当前授权范围读取组织树。' };
    case 'empty': return { heading: '当前范围没有可显示的组织', message: '当前授权范围内没有可展示的组织节点。' };
    case 'forbidden': return { heading: '当前身份无权查看组织', message: '组织树需要独立的组织读取权限。' };
    case 'offline': return { heading: '组织服务暂时不可用', message: '连接恢复后可以重新读取组织树。' };
    case 'error': return { heading: '组织读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' };
    case 'ready': return { heading: '', message: '' };
  }
}

function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

function requireAdminApi(value: AdminApi | undefined): AdminApi {
  if (value === undefined) throw new Error('Admin read API provider is missing.');
  return value;
}
</script>

<template>
  <section class="page domain-page">
    <header class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          组织与身份
        </p>
        <h1>组织结构</h1>
        <p>仅展示服务端按当前授权范围返回的节点。</p>
      </div>
      <span class="stage-badge">只读视图</span>
    </header>

    <PageState
      v-if="state !== 'ready'"
      :state="stateKind(state)"
      :heading="stateCopy(state).heading"
      :message="stateCopy(state).message"
      :request-id="requestId"
      :action-label="state === 'error' || state === 'offline' ? '重新读取' : ''"
      @action="treeQuery.refetch()"
    />
    <ol
      v-else-if="tree !== undefined"
      class="detail-card"
      aria-label="授权范围内的组织节点"
    >
      <li
        v-for="node in tree.nodes"
        :key="node.id"
        class="organization-tree__node"
        :style="{ paddingInlineStart: `${Math.min(node.depth, 8) * 1.25}rem` }"
      >
        <span class="organization-tree__name">{{ node.name }}</span>
        <span class="organization-tree__status">{{ node.status === 'ACTIVE' ? '启用' : '停用' }}</span>
      </li>
    </ol>
  </section>
</template>
