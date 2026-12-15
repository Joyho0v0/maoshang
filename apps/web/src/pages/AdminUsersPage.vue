<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';

import {
  ADMIN_API_KEY,
  adminReadPageStateForError,
  adminReadQueryKey,
  adminReadSessionContext,
  sameAdminReadContext,
  type AdminApi,
  type AdminReadSessionContext,
  type GrantableAccessCatalogV2,
  type IdentityUserPageV2,
  type OrganizationUsersQuery,
} from '../core/admin-api';
import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import DataTable, { type TableColumn } from '../ui/DataTable.vue';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime', undefined));
const api = requireAdminApi(inject<AdminApi | undefined>(ADMIN_API_KEY, undefined));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(unsubscribeSession);

const listContext = computed(() => adminReadSessionContext(sessionSnapshot.value, 'user.list'));
const catalogContext = computed(() => adminReadSessionContext(sessionSnapshot.value, 'access.grantable.read'));
const search = ref('');
const cursors = ref<Array<string | undefined>>([undefined]);
const cursorIndex = ref(0);
const pageIndicator = ref<{ focus: () => void } | null>(null);
const after = computed(() => cursors.value[cursorIndex.value]);
const listQueryInput = computed<OrganizationUsersQuery>(() => ({
  ...(after.value === undefined ? {} : { after: after.value }),
  ...(search.value.trim() === '' ? {} : { search: search.value.trim() }),
}));

watch(() => [
  listContext.value?.sessionEpoch,
  listContext.value?.organizationId,
  listContext.value?.userId,
  listContext.value?.scopeFingerprint,
  listContext.value?.authzVersion,
  search.value.trim(),
], () => {
  cursors.value = [undefined];
  cursorIndex.value = 0;
}, { flush: 'sync' });

const usersQuery = useQuery({
  queryKey: computed(() => adminReadQueryKey('listOrganizationUsersV2', listContext.value, listQueryInput.value)),
  enabled: computed(() => listContext.value !== undefined),
  queryFn: async () => {
    const requestedContext = listContext.value;
    if (requestedContext === undefined) throw new SessionEpochChangedError();
    const data = await api.listOrganizationUsers(requestedContext, listQueryInput.value);
    if (!sameAdminReadContext(requestedContext, listContext.value)) throw new SessionEpochChangedError();
    return { context: requestedContext, data };
  },
});

const catalogQuery = useQuery({
  queryKey: computed(() => adminReadQueryKey('getGrantableAccessCatalogV2', catalogContext.value)),
  enabled: computed(() => catalogContext.value !== undefined),
  queryFn: async () => {
    const requestedContext = catalogContext.value;
    if (requestedContext === undefined) throw new SessionEpochChangedError();
    const data = await api.getGrantableAccessCatalog(requestedContext);
    if (!sameAdminReadContext(requestedContext, catalogContext.value)) throw new SessionEpochChangedError();
    return { context: requestedContext, data };
  },
});

const userPage = computed(() => {
  const result = usersQuery.data.value;
  return result !== undefined && sameAdminReadContext(result.context, listContext.value) ? result.data : undefined;
});
const catalog = computed(() => {
  const result = catalogQuery.data.value;
  return result !== undefined && sameAdminReadContext(result.context, catalogContext.value) ? result.data : undefined;
});
const catalogSections = computed(() => catalog.value === undefined ? [] : [
  { key: 'roles', label: '角色', items: catalog.value.roles },
  { key: 'groups', label: '用户组', items: catalog.value.groups },
  { key: 'dataScopes', label: '数据范围', items: catalog.value.dataScopes },
]);
const usersState = computed<DomainPageState>(() => stateForQuery(listContext.value, usersQuery.isPending.value, usersQuery.error.value, userPage.value?.data.length));
const catalogState = computed<DomainPageState>(() => {
  if (catalogContext.value === undefined) return 'forbidden';
  return stateForQuery(catalogContext.value, catalogQuery.isPending.value, catalogQuery.error.value, catalogItemCount(catalog.value));
});
const usersRequestId = computed(() => usersQuery.error.value === null
  ? ''
  : toDomainApiError(usersQuery.error.value).problem.requestId ?? '');
const catalogRequestId = computed(() => catalogQuery.error.value === null
  ? ''
  : toDomainApiError(catalogQuery.error.value).problem.requestId ?? '');

const columns: readonly TableColumn[] = [
  { key: 'displayName', label: '姓名' },
  { key: 'email', label: '邮箱' },
  { key: 'status', label: '状态' },
  { key: 'roles', label: '角色' },
  { key: 'groups', label: '用户组' },
  { key: 'dataScopes', label: '数据范围' },
];
const rows = computed<readonly Record<string, unknown>[]>(() => (userPage.value?.data ?? []).map((user) => ({
  id: user.id,
  displayName: user.displayName,
  email: user.email,
  status: userStatusLabel(user.status),
  roles: visibleReferenceLabels(user.roles),
  groups: visibleReferenceLabels(user.groups),
  dataScopes: user.dataScopes.map(dataScopeLabel).join('、') || '—',
})));
const canGoNext = computed(() => userPage.value?.page.hasNext === true && userPage.value.page.nextCursor !== null);
const canGoPrevious = computed(() => cursorIndex.value > 0);

function nextPage(): void {
  const nextCursor = userPage.value?.page.nextCursor;
  if (nextCursor === undefined || nextCursor === null) return;
  const nextHistoryIndex = cursorIndex.value + 1;
  if (cursors.value[nextHistoryIndex] === nextCursor) {
    cursorIndex.value += 1;
  } else {
    cursors.value = [...cursors.value.slice(0, nextHistoryIndex), nextCursor];
    cursorIndex.value = nextHistoryIndex;
  }
  focusPageIndicator();
}

function previousPage(): void {
  if (cursorIndex.value > 0) {
    cursorIndex.value -= 1;
    focusPageIndicator();
  }
}

function focusPageIndicator(): void {
  void nextTick(() => pageIndicator.value?.focus());
}

function stateForQuery(
  context: AdminReadSessionContext | undefined,
  pending: boolean,
  error: unknown,
  itemCount: number | undefined,
): DomainPageState {
  if (context === undefined) return 'forbidden';
  if (pending) return 'loading';
  if (error !== null) return adminReadPageStateForError(error);
  if (itemCount === undefined) return 'loading';
  return itemCount === 0 ? 'empty' : 'ready';
}

function catalogItemCount(value: GrantableAccessCatalogV2 | undefined): number | undefined {
  return value === undefined ? undefined : value.roles.length + value.groups.length + value.dataScopes.length;
}

function pageStateKind(value: DomainPageState): PageStateKind {
  return value === 'ready' ? 'empty' : value;
}

function stateCopy(value: DomainPageState, subject: 'users' | 'catalog'): { heading: string; message: string } {
  const copy: Record<DomainPageState, { heading: string; message: string }> = subject === 'users' ? {
    loading: { heading: '正在读取用户', message: '正在按当前组织和授权范围读取用户列表。' },
    empty: { heading: '当前范围没有可显示的用户', message: '当前授权范围内没有可展示的用户。' },
    forbidden: { heading: '当前身份无权查看用户', message: '用户列表需要独立的 user.list 权限。' },
    offline: { heading: '用户服务暂时不可用', message: '连接恢复后可以重新读取用户列表。' },
    error: { heading: '用户读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' },
    ready: { heading: '', message: '' },
  } : {
    loading: { heading: '正在读取可授予目录', message: '正在读取服务端返回的角色、用户组和数据范围。' },
    empty: { heading: '当前范围没有可授予项', message: '服务端没有返回可显示的目录项。' },
    forbidden: { heading: '未授予目录读取权限', message: '可授予目录需要独立的 access.grantable.read 权限。' },
    offline: { heading: '目录服务暂时不可用', message: '连接恢复后可以重新读取可授予目录。' },
    error: { heading: '目录读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' },
    ready: { heading: '', message: '' },
  };
  return copy[value];
}

function userStatusLabel(value: IdentityUserPageV2['data'][number]['status']): string {
  return ({ ACTIVE: '启用', DISABLED: '停用', INVITED: '待接受' })[value];
}

function visibleReferenceLabels(values: IdentityUserPageV2['data'][number]['roles']): string {
  const labels = values.map((value) => value.visibility === 'VISIBLE' ? value.label : '已隐藏');
  return labels.join('、') || '—';
}

function dataScopeLabel(value: IdentityUserPageV2['data'][number]['dataScopes'][number]): string {
  return ({ OWN: '本人', GROUP_SET: '授权用户组', ALL_ORG: '全组织' })[value];
}

function grantableLabel(value: boolean, denialReason: string | null): string {
  if (value) return '允许';
  return `拒绝 · ${({
    OUTSIDE_ACTOR_SCOPE: '超出当前范围',
    SYSTEM_MANAGED: '系统管理项',
    INACTIVE: '已停用',
  } as Record<string, string>)[denialReason ?? ''] ?? '不可授予'}`;
}

function retryUsers(): void {
  void usersQuery.refetch();
}

function retryCatalog(): void {
  void catalogQuery.refetch();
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
        <h1>用户管理</h1>
        <p>列表和可授予目录分别按各自的读取权限展示。</p>
      </div>
      <span class="stage-badge">只读视图</span>
    </header>

    <section
      class="detail-card order-lines-card"
      aria-labelledby="admin-users-heading"
    >
      <header class="list-toolbar">
        <div>
          <p class="eyebrow">
            组织成员
          </p>
          <h2 id="admin-users-heading">
            用户列表
          </h2>
        </div>
        <label class="list-toolbar">
          <span>搜索用户</span>
          <input
            v-model="search"
            class="filter-input"
            type="search"
            placeholder="姓名或登录名"
            autocomplete="off"
          >
        </label>
      </header>

      <PageState
        v-if="usersState !== 'ready'"
        :state="pageStateKind(usersState)"
        :heading="stateCopy(usersState, 'users').heading"
        :message="stateCopy(usersState, 'users').message"
        :request-id="usersRequestId"
        :action-label="usersState === 'error' || usersState === 'offline' ? '重新读取' : ''"
        @action="retryUsers"
      />
      <DataTable
        v-else
        :rows="rows"
        :columns="columns"
        row-key="id"
        aria-label="组织用户只读列表"
      />
      <nav
        v-if="listContext !== undefined"
        class="list-toolbar"
        aria-label="用户列表分页"
      >
        <button
          class="button button--quiet button--compact"
          type="button"
          :disabled="!canGoPrevious"
          @click="previousPage"
        >
          上一页
        </button>
        <span
          ref="pageIndicator"
          tabindex="-1"
          aria-live="polite"
        >第 {{ cursorIndex + 1 }} 页</span>
        <button
          class="button button--quiet button--compact"
          type="button"
          :disabled="!canGoNext"
          @click="nextPage"
        >
          下一页
        </button>
      </nav>
    </section>

    <section
      class="detail-card"
      aria-labelledby="grantable-catalog-heading"
    >
      <header>
        <div>
          <p class="eyebrow">
            只读授权参考
          </p>
          <h2 id="grantable-catalog-heading">
            可授予目录
          </h2>
        </div>
      </header>
      <p
        v-if="catalogContext === undefined"
        class="scope-notice"
        role="status"
      >
        {{ stateCopy('forbidden', 'catalog').message }}
      </p>
      <PageState
        v-else-if="catalogState !== 'ready'"
        :state="pageStateKind(catalogState)"
        :heading="stateCopy(catalogState, 'catalog').heading"
        :message="stateCopy(catalogState, 'catalog').message"
        :request-id="catalogRequestId"
        :action-label="catalogState === 'error' || catalogState === 'offline' ? '重新读取' : ''"
        @action="retryCatalog"
      />
      <div v-else-if="catalog !== undefined">
        <section
          v-for="section in catalogSections"
          :key="section.key"
          :aria-labelledby="`grantable-${section.key}`"
        >
          <h3 :id="`grantable-${section.key}`">
            {{ section.label }}
          </h3>
          <ul v-if="section.items.length > 0">
            <li
              v-for="item in section.items"
              :key="item.id"
            >
              <span>{{ item.label }}</span>
              <span :class="item.grantable ? 'success-notice' : 'inline-error'">
                {{ grantableLabel(item.grantable, item.denialReason) }}
              </span>
            </li>
          </ul>
          <p
            v-else
            class="muted-copy"
          >
            当前范围没有可显示的项目。
          </p>
        </section>
      </div>
    </section>
  </section>
</template>
