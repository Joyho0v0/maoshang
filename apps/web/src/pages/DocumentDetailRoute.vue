<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  DOCUMENT_READ_API_KEY,
  documentActivityQueryKey,
  documentActivityReadContext,
  documentPageStateForError,
  documentReadQueryKey,
  documentReadSessionContext,
  documentVersionsQueryKey,
  type DocumentActivityPageV2,
  type DocumentActivityQuery,
  type DocumentReadApi,
  type DocumentReadSessionContext,
  type DocumentVersionPageV2,
  type DocumentVersionQuery,
} from '../core/document-read-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import PageState, { type PageStateKind } from '../ui/PageState.vue';
import DocumentDetailPage from './DocumentDetailPage.vue';

const route = useRoute();
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireDocumentReadApi(inject<DocumentReadApi | undefined>(DOCUMENT_READ_API_KEY));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => { sessionSnapshot.value = snapshot; });
onUnmounted(unsubscribeSession);

const documentId = computed(() => typeof route.params.documentId === 'string' ? route.params.documentId : '');
const sessionContext = computed(() => documentReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DocumentReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

interface ScopedDocument extends DocumentReadSessionContext {
  readonly documentId: string;
  readonly data: Awaited<ReturnType<DocumentReadApi['getDocument']>>;
}

const documentQuery = useQuery({
  queryKey: computed(() => documentReadQueryKey(documentId.value, queryContext.value)),
  enabled: computed(() => documentId.value.length > 0 && sessionContext.value !== undefined),
  retry: false,
  queryFn: async () => {
    const requestedId = documentId.value;
    const requestedContext = sessionContext.value;
    if (requestedId.length === 0 || requestedContext === undefined || !isCurrentSession(requestedContext)) {
      throw new SessionEpochChangedError();
    }
    const data = await api.getDocument(requestedId);
    if (documentId.value !== requestedId || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    return { documentId: requestedId, data, ...requestedContext } satisfies ScopedDocument;
  },
});

const documentForCurrentScope = computed(() => {
  const result = documentQuery.data.value;
  const context = sessionContext.value;
  return result !== undefined && context !== undefined
    && result.documentId === documentId.value
    && result.sessionEpoch === context.sessionEpoch
    && result.scopeFingerprint === context.scopeFingerprint
    && result.authzVersion === context.authzVersion
    ? result
    : undefined;
});
const activityContext = computed(() => {
  const document = documentForCurrentScope.value;
  return document === undefined ? undefined : documentActivityReadContext(sessionSnapshot.value, document.data);
});

const versionCursors = shallowRef<(string | undefined)[]>([undefined]);
const versionPages = shallowRef<ReadonlyMap<string, DocumentVersionPageV2>>(new Map());
const versionCursor = computed(() => versionCursors.value.at(-1));
const versionQuery = computed<DocumentVersionQuery>(() => ({
  'page[size]': 20,
  ...(versionCursor.value === undefined ? {} : { 'page[after]': versionCursor.value }),
  sort: '-versionNo,-id',
}));
const versionQueryKey = computed(() => documentVersionsQueryKey(documentId.value, versionQuery.value, queryContext.value));
interface ScopedVersionPage extends DocumentReadSessionContext {
  readonly documentId: string;
  readonly cursor: string | undefined;
  readonly data: DocumentVersionPageV2;
}
const versionsQuery = useQuery({
  queryKey: versionQueryKey,
  enabled: computed(() => documentForCurrentScope.value !== undefined && sessionContext.value !== undefined),
  retry: false,
  queryFn: async () => {
    const requestedId = documentId.value;
    const requestedCursor = versionCursor.value;
    const requestedContext = sessionContext.value;
    const requestedDocument = documentForCurrentScope.value;
    if (requestedContext === undefined || requestedDocument === undefined || requestedDocument.documentId !== requestedId
      || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    const data = await api.listDocumentVersions(requestedId, versionQuery.value);
    if (documentId.value !== requestedId || versionCursor.value !== requestedCursor || !isCurrentSession(requestedContext)) {
      throw new SessionEpochChangedError();
    }
    return { documentId: requestedId, cursor: requestedCursor, data, ...requestedContext } satisfies ScopedVersionPage;
  },
});

watch(() => versionsQuery.data.value, (result) => {
  if (result === undefined || !isCurrentVersionPage(result)) return;
  const next = new Map(versionPages.value);
  next.set(cursorKey(result.cursor), result.data);
  versionPages.value = next;
}, { immediate: true });

const currentVersionPage = computed(() => {
  const result = versionsQuery.data.value;
  return result !== undefined && isCurrentVersionPage(result) ? result : undefined;
});
const versions = computed(() => versionCursors.value.flatMap((value) => versionPages.value.get(cursorKey(value))?.data ?? []));
const versionNextCursor = computed(() => {
  const page = currentVersionPage.value?.data.page;
  return page?.hasNext === true ? page.nextCursor ?? '' : '';
});

const activityCursors = shallowRef<(string | undefined)[]>([undefined]);
const activityPages = shallowRef<ReadonlyMap<string, DocumentActivityPageV2>>(new Map());
const activityCursor = computed(() => activityCursors.value.at(-1));
const activityQuery = computed<DocumentActivityQuery>(() => ({
  'page[size]': 20,
  ...(activityCursor.value === undefined ? {} : { 'page[after]': activityCursor.value }),
  sort: '-occurredAt,-id',
}));
interface ScopedActivityPage extends DocumentReadSessionContext {
  readonly documentId: string;
  readonly cursor: string | undefined;
  readonly data: DocumentActivityPageV2;
}
const activitiesQuery = useQuery({
  queryKey: computed(() => documentActivityQueryKey(documentId.value, activityQuery.value, queryContext.value)),
  enabled: computed(() => documentForCurrentScope.value !== undefined && activityContext.value !== undefined),
  retry: false,
  queryFn: async () => {
    const requestedId = documentId.value;
    const requestedCursor = activityCursor.value;
    const requestedContext = activityContext.value;
    const requestedDocument = documentForCurrentScope.value;
    if (requestedContext === undefined || requestedDocument === undefined || requestedDocument.documentId !== requestedId
      || !isCurrentActivitySession(requestedContext, requestedId)) throw new SessionEpochChangedError();
    const data = await api.listDocumentActivity(requestedDocument.data, activityQuery.value);
    if (documentId.value !== requestedId || activityCursor.value !== requestedCursor
      || !isCurrentActivitySession(requestedContext, requestedId)) {
      throw new SessionEpochChangedError();
    }
    return { documentId: requestedId, cursor: requestedCursor, data, ...requestedContext } satisfies ScopedActivityPage;
  },
});

watch(() => activitiesQuery.data.value, (result) => {
  if (result === undefined || !isCurrentActivityPage(result)) return;
  const next = new Map(activityPages.value);
  next.set(cursorKey(result.cursor), result.data);
  activityPages.value = next;
}, { immediate: true });

const currentActivityPage = computed(() => {
  const result = activitiesQuery.data.value;
  return result !== undefined && isCurrentActivityPage(result) ? result : undefined;
});
const activities = computed(() => activityContext.value === undefined
  ? []
  : activityCursors.value.flatMap((value) => activityPages.value.get(cursorKey(value))?.data ?? []));
const activityNextCursor = computed(() => {
  const page = currentActivityPage.value?.data.page;
  return page?.hasNext === true ? page.nextCursor ?? '' : '';
});

watch([
  () => documentId.value,
  () => sessionContext.value?.sessionEpoch,
  () => sessionContext.value?.scopeFingerprint,
  () => sessionContext.value?.authzVersion,
], () => {
  versionCursors.value = [undefined];
  activityCursors.value = [undefined];
  versionPages.value = new Map();
  activityPages.value = new Map();
}, { flush: 'sync' });

watch(() => activityContext.value !== undefined, () => {
  activityCursors.value = [undefined];
  activityPages.value = new Map();
}, { flush: 'sync' });

const state = computed<DomainPageState>(() => {
  if (documentId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (documentQuery.isPending.value) return 'loading';
  if (documentQuery.error.value !== null) return documentPageStateForError(documentQuery.error.value);
  if (documentForCurrentScope.value === undefined) return 'loading';
  if (versionsQuery.error.value !== null) return documentPageStateForError(versionsQuery.error.value);
  if (activityContext.value !== undefined && activitiesQuery.error.value !== null) return documentPageStateForError(activitiesQuery.error.value);
  if (currentVersionPage.value === undefined && versionPages.value.size === 0) return 'loading';
  if (activityContext.value !== undefined && currentActivityPage.value === undefined && activityPages.value.size === 0) return 'loading';
  return 'ready';
});

const failedRead = computed(() => {
  if (documentQuery.error.value !== null) return 'document' as const;
  if (versionsQuery.error.value !== null) return 'versions' as const;
  if (activityContext.value !== undefined && activitiesQuery.error.value !== null) return 'activity' as const;
  return undefined;
});
const failedError = computed(() => failedRead.value === 'document' ? documentQuery.error.value
  : failedRead.value === 'versions' ? versionsQuery.error.value
    : failedRead.value === 'activity' ? activitiesQuery.error.value
      : null);
const requestId = computed(() => failedError.value === null || failedError.value === undefined
  ? ''
  : toDomainApiError(failedError.value).problem.requestId ?? '');
const invalidVersionCursor = computed(() => failedRead.value === 'versions' && isInvalidCursorError(versionsQuery.error.value));
const invalidActivityCursor = computed(() => failedRead.value === 'activity' && isInvalidCursorError(activitiesQuery.error.value));
const stateCopy: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载文档', message: '正在读取文档详情及其获权的只读记录。' },
  empty: { heading: '找不到文档', message: '该文档可能已被移除。' },
  error: { heading: '文档读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' },
  forbidden: { heading: '当前身份无权访问', message: '服务端没有授予文档读取权限。' },
  offline: { heading: '文档服务暂时不可用', message: '连接恢复后可以重新读取文档。' },
};

function nextVersions(): void {
  if (versionNextCursor.value.length > 0) versionCursors.value = [...versionCursors.value, versionNextCursor.value];
}

function previousVersions(): void {
  if (versionCursors.value.length > 1) versionCursors.value = versionCursors.value.slice(0, -1);
}

function returnToFirstVersionPage(): void {
  versionCursors.value = [undefined];
}

function nextActivities(): void {
  if (activityNextCursor.value.length > 0) activityCursors.value = [...activityCursors.value, activityNextCursor.value];
}

function previousActivities(): void {
  if (activityCursors.value.length > 1) activityCursors.value = activityCursors.value.slice(0, -1);
}

function returnToFirstActivityPage(): void {
  activityCursors.value = [undefined];
}

function retryRead(): void {
  if (failedRead.value === 'document') void documentQuery.refetch();
  else if (failedRead.value === 'versions') void versionsQuery.refetch();
  else if (failedRead.value === 'activity') void activitiesQuery.refetch();
}

function isCurrentVersionPage(value: ScopedVersionPage): boolean {
  const context = sessionContext.value;
  return context !== undefined && value.documentId === documentId.value && value.cursor === versionCursor.value
    && value.sessionEpoch === context.sessionEpoch && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion;
}

function isCurrentActivityPage(value: ScopedActivityPage): boolean {
  const context = activityContext.value;
  return context !== undefined && value.documentId === documentId.value && value.cursor === activityCursor.value
    && value.sessionEpoch === context.sessionEpoch && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion;
}

function isCurrentSession(context: DocumentReadSessionContext): boolean {
  const current = documentReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint && current.authzVersion === context.authzVersion;
}

function isCurrentActivitySession(context: DocumentReadSessionContext, requestedDocumentId: string): boolean {
  const document = documentForCurrentScope.value;
  if (document === undefined || document.documentId !== requestedDocumentId
    || document.sessionEpoch !== context.sessionEpoch
    || document.scopeFingerprint !== context.scopeFingerprint
    || document.authzVersion !== context.authzVersion) return false;
  const current = documentActivityReadContext(sessionRuntime.snapshot, document.data);
  return current !== undefined && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint && current.authzVersion === context.authzVersion;
}

function isInvalidCursorError(error: unknown): boolean {
  if (error === null || error === undefined) return false;
  const problem = toDomainApiError(error).problem;
  const meta = problem.meta;
  return problem.status === 400 && problem.code === 'VALIDATION_FAILED' && meta?.kind === 'VALIDATION'
    && Array.isArray(meta.violations) && meta.violations.some((violation) => isRecord(violation)
      && violation.field === 'page[after]' && violation.code === 'INVALID_CURSOR');
}

function cursorKey(value: string | undefined): string {
  return value ?? '';
}

function returnTo(): string {
  const value = route.query.returnTo;
  return typeof value === 'string' && value.startsWith('/documents') && !value.startsWith('//')
    ? value
    : '/documents';
}

function pageStateKind(value: DomainPageState): PageStateKind {
  return value === 'ready' ? 'empty' : value;
}

function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

function requireDocumentReadApi(value: DocumentReadApi | undefined): DocumentReadApi {
  if (value === undefined) throw new Error('Document read API provider is missing.');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
</script>

<template>
  <div class="page domain-page document-detail-route">
    <RouterLink
      class="document-detail-back"
      :to="returnTo()"
    >
      返回文档列表
    </RouterLink>

    <section
      v-if="state !== 'ready'"
      class="document-detail-state"
    >
      <div
        v-if="invalidVersionCursor || invalidActivityCursor"
        class="document-detail-invalid-cursor"
        role="alert"
      >
        <h1>分页标记已失效</h1>
        <p>当前只读记录分页无法继续读取，请回到该分组首页后重试。</p>
        <button
          v-if="invalidVersionCursor"
          type="button"
          aria-label="返回历史版本首页"
          @click="returnToFirstVersionPage"
        >
          返回历史版本首页
        </button>
        <button
          v-else
          type="button"
          aria-label="返回文档活动首页"
          @click="returnToFirstActivityPage"
        >
          返回活动首页
        </button>
      </div>
      <template v-else>
        <PageState
          :state="pageStateKind(state)"
          :heading="stateCopy[state].heading"
          :message="stateCopy[state].message"
          :request-id="requestId"
          :heading-level="1"
        />
        <button
          v-if="failedRead !== undefined && state !== 'forbidden'"
          type="button"
          aria-label="重试文档读取"
          @click="retryRead"
        >
          重试
        </button>
      </template>
    </section>

    <template v-else-if="documentForCurrentScope">
      <DocumentDetailPage
        :state="'ready'"
        :document="documentForCurrentScope.data"
        :versions="versions"
        :activities="activities"
        :show-activities="activityContext !== undefined"
      />
      <nav
        class="document-child-pager"
        aria-label="文档版本分页"
      >
        <button
          type="button"
          aria-label="上一页历史版本"
          :disabled="versionCursors.length <= 1"
          @click="previousVersions"
        >
          上一页
        </button>
        <button
          type="button"
          aria-label="下一页历史版本"
          :disabled="versionNextCursor.length === 0"
          @click="nextVersions"
        >
          下一页
        </button>
      </nav>
      <nav
        v-if="activityContext !== undefined"
        class="document-child-pager"
        aria-label="文档活动分页"
      >
        <button
          type="button"
          aria-label="上一页文档活动"
          :disabled="activityCursors.length <= 1"
          @click="previousActivities"
        >
          上一页
        </button>
        <button
          type="button"
          aria-label="下一页文档活动"
          :disabled="activityNextCursor.length === 0"
          @click="nextActivities"
        >
          下一页
        </button>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.document-detail-back {
  display: inline-flex;
  margin-bottom: 1rem;
}

.document-child-pager {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0.5rem 0 1rem;
}
</style>
