<script setup lang="ts">
import { requireSessionRuntime, requireDocumentReadApi } from './route-providers';
import { createReadAccessLatch } from './read-access-latch';
import { isRecord } from '../core/is-record';
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  DOCUMENT_READ_API_KEY,
  documentListQueryKey,
  documentPageStateForError,
  documentReadSessionContext,
  type DocumentListQuery,
  type DocumentReadApi,
  type DocumentReadSessionContext,
} from '../core/document-read-api';
import { stableStringify } from '../core/security';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import CursorPager from '../ui/CursorPager.vue';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

const route = useRoute();
const router = useRouter();
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireDocumentReadApi(inject<DocumentReadApi | undefined>(DOCUMENT_READ_API_KEY));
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

type DocumentType = NonNullable<DocumentListQuery['filter[documentType]']>[number];
type DocumentStatus = NonNullable<DocumentListQuery['filter[status]']>[number];
type DocumentSort = NonNullable<DocumentListQuery['sort']>;
interface DocumentFilters {
  readonly documentType?: DocumentType;
  readonly status?: DocumentStatus;
  readonly sort: DocumentSort;
}

const documentTypes: readonly DocumentType[] = ['QT', 'PI', 'SC', 'CI'];
const documentStatuses: readonly DocumentStatus[] = ['DRAFT', 'REVIEW_PENDING', 'APPROVED', 'FINALIZED', 'ISSUED', 'VOIDED'];
const documentSorts: readonly DocumentSort[] = ['-updatedAt,-id', 'updatedAt,id', 'title,id', '-title,-id', 'documentType,id', '-documentType,-id'];
const filters = computed<DocumentFilters>(() => ({
  ...(isAllowedQuery(route.query['filter[documentType]'], documentTypes)
    ? { documentType: route.query['filter[documentType]'] as DocumentType }
    : {}),
  ...(isAllowedQuery(route.query['filter[status]'], documentStatuses)
    ? { status: route.query['filter[status]'] as DocumentStatus }
    : {}),
  sort: isAllowedQuery(route.query.sort, documentSorts) ? route.query.sort as DocumentSort : '-updatedAt,-id',
}));
const cursor = computed(() => typeof route.query['page[after]'] === 'string' ? route.query['page[after]'] : undefined);
const previousCursors = computed(() => cursor.value === undefined ? [] : readCursorHistory(route.query.cursorHistory));
const sessionContext = computed(() => documentReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DocumentReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});
const query = computed<DocumentListQuery>(() => ({
  'page[size]': 20,
  ...(cursor.value === undefined ? {} : { 'page[after]': cursor.value }),
  ...(filters.value.documentType === undefined ? {} : { 'filter[documentType]': [filters.value.documentType] }),
  ...(filters.value.status === undefined ? {} : { 'filter[status]': [filters.value.status] }),
  sort: filters.value.sort,
}));
const querySignature = computed(() => stableStringify(query.value));
const listQueryKey = computed(() => documentListQueryKey(query.value, queryContext.value));
watch(listQueryKey, (nextKey, previousKey) => {
  const previousKeySignature = stableStringify(previousKey);
  const previousRead = observedListQueryKeys.get(previousKeySignature);
  if (previousRead === undefined || stableStringify(nextKey) === previousKeySignature) return;
  observedListQueryKeys.delete(previousKeySignature);
  void sessionRuntime.queryClient.cancelQueries({ queryKey: previousRead.queryKey, exact: true }, { revert: false });
}, { flush: 'sync' });
const documentScopeKey = (context: DocumentReadSessionContext) => stableStringify(context);
const accessLatch = createReadAccessLatch(sessionRuntime, 'documents:list');
const accessRevoked = shallowRef(sessionContext.value !== undefined && accessLatch.isRevoked(documentScopeKey(sessionContext.value)));

const documentsQuery = useQuery({
  queryKey: listQueryKey,
  enabled: computed(() => sessionContext.value !== undefined),
  queryFn: async () => {
    const requestedContext = sessionContext.value;
    if (requestedContext === undefined || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    const scope = documentScopeKey(requestedContext);
    const accessAttempt = accessLatch.begin(scope);
    const requestedQuery = { ...query.value };
    const requestedSignature = stableStringify(requestedQuery);
    const requestQueryKey = documentListQueryKey(requestedQuery, requestedContext);
    const requestKey = stableStringify(requestQueryKey);
    const requestToken = {};
    observedListQueryKeys.set(requestKey, { queryKey: requestQueryKey, token: requestToken });
    const isCurrentAttempt = () => routeActive
      && isCurrentSession(requestedContext)
      && querySignature.value === requestedSignature
      && accessLatch.isCurrent(scope, accessAttempt);
    accessRevoked.value = true;
    try {
      let data: Awaited<ReturnType<DocumentReadApi['listDocuments']>>;
      try {
        data = await api.listDocuments(requestedQuery);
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
  if (cursor.value !== undefined) void replaceListQuery({ ...filters.value, resetCursor: true });
}, { flush: 'sync' });

const currentPage = computed(() => {
  const result = documentsQuery.data.value;
  const current = sessionContext.value;
  return !accessRevoked.value && current !== undefined && result !== undefined
    && result.sessionEpoch === current.sessionEpoch
    && result.scopeFingerprint === current.scopeFingerprint
    && result.authzVersion === current.authzVersion
    && result.querySignature === querySignature.value
    ? result
    : undefined;
});
const state = computed<DomainPageState>(() => {
  if (sessionContext.value === undefined) return 'forbidden';
  if (documentsQuery.isPending.value) return 'loading';
  if (documentsQuery.error.value !== null) return documentPageStateForError(documentsQuery.error.value);
  return currentPage.value === undefined ? 'loading' : 'ready';
});
const invalidCursor = computed(() => {
  if (documentsQuery.error.value === null) return false;
  const problem = toDomainApiError(documentsQuery.error.value).problem;
  const meta = problem.meta;
  if (problem.status !== 400 || problem.code !== 'VALIDATION_FAILED' || meta?.kind !== 'VALIDATION' || !Array.isArray(meta.violations)) return false;
  return meta.violations.some((violation) => isRecord(violation)
    && ((violation.field === 'page[after]' && violation.code === 'INVALID_CURSOR')
      || (violation.field === 'cursor' && violation.code === 'INVALID')));
});
const requestId = computed(() => documentsQuery.error.value === null
  ? ''
  : toDomainApiError(documentsQuery.error.value).problem.requestId ?? '');
const rows = computed(() => state.value === 'ready' ? currentPage.value?.data.data ?? [] : []);
const nextCursor = computed(() => {
  const page = currentPage.value?.data.page;
  return page?.hasNext === true ? page.nextCursor ?? '' : '';
});

const stateCopy: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载文档', message: '正在读取当前身份可访问的文档。' },
  empty: { heading: '没有可显示的文档', message: '当前筛选下没有文档，请调整筛选条件。' },
  error: { heading: '文档读取失败', message: '暂时无法读取文档列表，请稍后重试。' },
  forbidden: { heading: '当前身份无权访问', message: '服务端没有授予文档读取权限。' },
  offline: { heading: '文档服务暂时不可用', message: '连接恢复后可以重新读取文档。' },
};

function changeFilters(value: DocumentFilters): void {
  void replaceListQuery({ ...value, resetCursor: true });
}

function updateFilter(key: 'documentType' | 'status' | 'sort', event: globalThis.Event): void {
  const value = (event.target as globalThis.HTMLSelectElement).value;
  const next: DocumentFilters = { ...filters.value };
  if (key === 'documentType') {
    if (isAllowedQuery(value, documentTypes)) (next as { documentType?: DocumentType }).documentType = value;
    else delete (next as { documentType?: DocumentType }).documentType;
  } else if (key === 'status') {
    if (isAllowedQuery(value, documentStatuses)) (next as { status?: DocumentStatus }).status = value;
    else delete (next as { status?: DocumentStatus }).status;
  } else if (isAllowedQuery(value, documentSorts)) {
    (next as { sort: DocumentSort }).sort = value;
  }
  changeFilters(next);
}

function nextPage(): void {
  if (nextCursor.value.length === 0) return;
  const history = [...previousCursors.value, cursor.value].slice(-8);
  void router.push({
    name: 'documents',
    query: {
      ...route.query,
      'page[after]': nextCursor.value,
      cursorHistory: history.map((value) => value ?? ''),
    },
  });
}

function previousPage(): void {
  if (previousCursors.value.length === 0) return;
  const history = [...previousCursors.value];
  const previous = history.pop();
  const query = { ...route.query };
  if (previous === undefined) delete query['page[after]'];
  else query['page[after]'] = previous;
  if (history.length === 0) delete query.cursorHistory;
  else query.cursorHistory = history.map((value) => value ?? '');
  void router.push({ name: 'documents', query });
}

function returnToFirstPage(): void {
  const query = { ...route.query };
  delete query['page[after]'];
  delete query.cursorHistory;
  void router.replace({ name: 'documents', query });
}

function retryPage(): void {
  void documentsQuery.refetch();
}

async function replaceListQuery(value: DocumentFilters & { resetCursor?: boolean }): Promise<void> {
  const query: Record<string, string | string[]> = { ...route.query } as Record<string, string | string[]>;
  if (value.documentType === undefined) delete query['filter[documentType]'];
  else query['filter[documentType]'] = value.documentType;
  if (value.status === undefined) delete query['filter[status]'];
  else query['filter[status]'] = value.status;
  query.sort = value.sort;
  if (value.resetCursor === true) {
    delete query['page[after]'];
    delete query.cursorHistory;
  }
  await router.replace({ name: 'documents', query });
}

function readCursorHistory(value: unknown): (string | undefined)[] {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  if (values.length > 8 || values.some((item) => typeof item !== 'string' || item.length > 512)) return [];
  return values.map((item) => typeof item === 'string' && item.length > 0 ? item : undefined);
}

function isCurrentSession(context: DocumentReadSessionContext): boolean {
  const current = documentReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined
    && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint
    && current.authzVersion === context.authzVersion;
}

function documentTypeLabel(value: DocumentType): string {
  return ({ QT: '报价单', PI: '形式发票', SC: '销售合同', CI: '商业发票' })[value];
}

function documentStatusLabel(value: DocumentStatus): string {
  return ({ DRAFT: '草稿', REVIEW_PENDING: '待审批', APPROVED: '已批准', FINALIZED: '已定稿', ISSUED: '已签发', VOIDED: '已作废' })[value];
}

function pageStateKind(value: DomainPageState): PageStateKind {
  return value === 'ready' ? 'loading' : value;
}

function isAllowedQuery<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && allowed.includes(value as T);
}



</script>

<template>
  <div class="page domain-page documents-list-page">
    <header class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          文档管理
        </p>
        <h1>文档</h1>
        <p>仅显示当前身份在服务端获权范围内的文档。</p>
      </div>
    </header>

    <section
      class="documents-list-filters"
      aria-label="文档筛选"
    >
      <label>类型
        <select
          aria-label="按文档类型筛选"
          :value="filters.documentType ?? ''"
          @change="updateFilter('documentType', $event)"
        >
          <option value="">全部类型</option>
          <option
            v-for="type in documentTypes"
            :key="type"
            :value="type"
          >{{ documentTypeLabel(type) }}</option>
        </select>
      </label>
      <label>状态
        <select
          aria-label="按文档状态筛选"
          :value="filters.status ?? ''"
          @change="updateFilter('status', $event)"
        >
          <option value="">全部状态</option>
          <option
            v-for="status in documentStatuses"
            :key="status"
            :value="status"
          >{{ documentStatusLabel(status) }}</option>
        </select>
      </label>
      <label>排序
        <select
          aria-label="文档排序"
          :value="filters.sort"
          @change="updateFilter('sort', $event)"
        >
          <option value="-updatedAt,-id">最近更新</option>
          <option value="updatedAt,id">最早更新</option>
          <option value="title,id">标题 A-Z</option>
          <option value="-title,-id">标题 Z-A</option>
          <option value="documentType,id">按类型</option>
          <option value="-documentType,-id">按类型倒序</option>
        </select>
      </label>
    </section>

    <section
      v-if="invalidCursor"
      class="documents-list-invalid-cursor"
      role="alert"
      aria-labelledby="documents-invalid-cursor-heading"
    >
      <h2 id="documents-invalid-cursor-heading">
        分页标记已失效
      </h2>
      <p>当前分页无法继续读取。保留筛选和排序后，可以返回文档列表首页重新加载。</p>
      <button
        type="button"
        aria-label="返回文档列表首页"
        @click="returnToFirstPage"
      >
        返回列表首页
      </button>
    </section>

    <template v-else-if="state !== 'ready'">
      <PageState
        :state="pageStateKind(state)"
        :heading="stateCopy[state].heading"
        :message="stateCopy[state].message"
        :request-id="requestId"
        :heading-level="2"
      />
      <button
        v-if="state === 'error' || state === 'offline'"
        type="button"
        aria-label="重试文档列表"
        @click="retryPage"
      >
        重试
      </button>
      <CursorPager
        v-if="previousCursors.length > 0"
        previous-cursor="previous"
        @previous="previousPage"
      />
    </template>

    <template v-else>
      <p
        v-if="rows.length === 0"
        role="status"
      >
        当前筛选下没有文档。
      </p>
      <ul
        v-else
        class="documents-list"
        aria-label="文档列表"
      >
        <li
          v-for="document in rows"
          :key="document.id"
          class="documents-list__item"
        >
          <RouterLink
            class="documents-list__open"
            :to="{ name: 'document-detail', params: { documentId: document.id }, query: { returnTo: route.fullPath } }"
            :aria-label="`查看文档：${document.title}`"
          >
            <span class="documents-list__title">{{ document.title }}</span>
            <span class="documents-list__meta">{{ documentTypeLabel(document.documentType) }} · {{ documentStatusLabel(document.status) }}</span>
            <span class="documents-list__number">编号：{{ document.number ?? '未编号' }}</span>
          </RouterLink>
        </li>
      </ul>
      <CursorPager
        :next-cursor="nextCursor"
        :previous-cursor="previousCursors.length > 0 ? 'previous' : ''"
        @next="nextPage"
        @previous="previousPage"
      />
    </template>
  </div>
</template>

<style scoped>
.documents-list-page h1,
.documents-list-page p {
  margin-top: 0;
}

.documents-list-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1.25rem;
}

.documents-list-filters label {
  display: grid;
  gap: 0.35rem;
  color: var(--color-text-muted, #596579);
  font-size: 0.875rem;
}

.documents-list-filters select {
  min-width: 11rem;
}

.documents-list {
  display: grid;
  gap: 0.75rem;
  padding: 0;
  list-style: none;
}

.documents-list__item {
  border: 1px solid var(--color-border, #dbe2ea);
  border-radius: 0.75rem;
  background: var(--color-surface, #fff);
}

.documents-list__open {
  display: grid;
  gap: 0.35rem;
  padding: 1rem;
  color: inherit;
  text-decoration: none;
}

.documents-list__open:focus-visible {
  outline: 3px solid var(--color-focus, #1769aa);
  outline-offset: 2px;
}

.documents-list__title {
  font-weight: 650;
}

.documents-list__meta,
.documents-list__number {
  color: var(--color-text-muted, #596579);
  font-size: 0.875rem;
}
</style>
