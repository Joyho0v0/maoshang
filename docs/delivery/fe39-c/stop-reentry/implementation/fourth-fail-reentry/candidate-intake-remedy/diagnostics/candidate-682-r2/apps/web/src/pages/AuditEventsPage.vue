<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';

import { AUDIT_API_KEY, type AuditApi, type AuditEvent, type AuditListOptions, type AuditResourceType } from '../core/audit-api';
import { pageStateForError, toDomainApiError, type DomainPageState } from '../core/domain-api';
import { formatDateTime } from '../core/formatters';
import CursorPager from '../ui/CursorPager.vue';
import DataTable from '../ui/DataTable.vue';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import PageState from '../ui/PageState.vue';
import { formErrorId } from '../ui/form-error';

const api = requireAuditApi(inject(AUDIT_API_KEY));
const route = useRoute();
const router = useRouter();
const cursorHistory = ref<Array<string | undefined>>([]);

const actionInput = ref(routeValues(route.query['filter[action]']).join(', '));
const actorInput = ref(routeValues(route.query['filter[actorUserId]']).join(', '));
const resourceTypeInput = ref(routeValues(route.query['filter[resourceType]']).join(', '));
const pageSizeInput = ref(pageSizeDraft(route.query['page[size]']));
type HtmlInputElement = InstanceType<typeof globalThis.HTMLInputElement>;
const pageSizeElement = ref<HtmlInputElement>();
const pageSizeDraftError = ref<string>();
const filterQueryKey = computed(() => [
  routeValues(route.query['filter[actorUserId]']).join('\u0000'),
  routeValues(route.query['filter[action]']).join('\u0000'),
  routeValues(route.query['filter[resourceType]']).join('\u0000'),
].join('\u0001'));

watch(filterQueryKey, () => {
  actorInput.value = routeValues(route.query['filter[actorUserId]']).join(', ');
  actionInput.value = routeValues(route.query['filter[action]']).join(', ');
  resourceTypeInput.value = routeValues(route.query['filter[resourceType]']).join(', ');
  cursorHistory.value = [];
});

const pageSizeQueryKey = computed(() => queryValueKey(route.query['page[size]']));
watch(pageSizeQueryKey, () => {
  pageSizeInput.value = pageSizeDraft(route.query['page[size]']);
  pageSizeDraftError.value = undefined;
});

const pageSizeValidation = computed(() => validatePageSizeQuery(route.query['page[size]']));
const pageSizeError = computed(() => pageSizeValidation.value.kind === 'invalid'
  ? pageSizeValidation.value.message
  : pageSizeDraftError.value);

const options = computed<AuditListOptions>(() => {
  const cursor = routeString(route.query.cursor);
  const size = pageSizeValidation.value.kind === 'valid' ? pageSizeValidation.value.value : undefined;
  const sort = routeString(route.query.sort);
  const actorUserId = routeValues(route.query['filter[actorUserId]']);
  const action = routeValues(route.query['filter[action]']);
  const resourceType = routeValues(route.query['filter[resourceType]']) as AuditResourceType[];
  return {
    ...(cursor === undefined ? {} : { cursor }),
    ...(size === undefined ? {} : { pageSize: size }),
    ...(sort === undefined ? {} : { sort }),
    ...(actorUserId.length === 0 ? {} : { actorUserId }),
    ...(action.length === 0 ? {} : { action }),
    ...(resourceType.length === 0 ? {} : { resourceType }),
  };
});

const auditQuery = useQuery({
  queryKey: computed(() => ['v1', 'audit', options.value]),
  queryFn: () => api.listAuditEvents(options.value),
  enabled: computed(() => pageSizeValidation.value.kind !== 'invalid'),
  retry: false,
});

const errorState = computed(() => auditQuery.error.value === null || auditQuery.error.value === undefined
  ? undefined
  : pageStateForError(auditQuery.error.value));
const state = computed<DomainPageState>(() => {
  if (auditQuery.isPending.value) return 'loading';
  if (errorState.value !== undefined) return errorState.value;
  return auditQuery.data.value?.data.length === 0 ? 'empty' : 'ready';
});
const validationErrors = computed(() => {
  const violations = auditQuery.error.value === undefined || auditQuery.error.value === null
    ? undefined
    : toDomainApiError(auditQuery.error.value).problem.violations;
  return (violations ?? []).filter((violation) => violation.code === 'INVALID_UUID' || violation.code === 'INVALID_ENUM' || violation.code === 'INVALID_RANGE');
});
const validationFormErrors = computed(() => [
  ...(pageSizeError.value !== undefined
    ? [{ field: 'audit-page-size', message: pageSizeError.value }]
    : []),
  ...validationErrors.value.map((violation) => ({
    field: auditFieldId(violation.field),
    message: violation.message,
  })),
]);
const hasFilters = computed(() => [
  routeValues(route.query['filter[actorUserId]']),
  routeValues(route.query['filter[action]']),
  routeValues(route.query['filter[resourceType]']),
].some((values) => values.length > 0));
const stateCopy = computed(() => {
  if (state.value === 'empty') {
    return hasFilters.value
      ? { heading: '没有匹配的审计事件', message: '换一个筛选条件，或回到当前授权范围的完整事件流。' }
      : { heading: '当前范围暂无审计事件', message: '服务端没有返回可见的审计记录。' };
  }
  if (pageSizeError.value !== undefined) return { heading: '筛选条件无法应用', message: pageSizeError.value };
  if (validationErrors.value.length > 0) return { heading: '筛选条件无法应用', message: '请修正标记的筛选字段后重试。' };
  if (state.value === 'forbidden') return { heading: '当前访问被拒绝', message: '本次访问被拒绝，页面不会通过旁路请求补齐事件。' };
  if (state.value === 'offline') return { heading: '审计服务暂时不可用', message: '请确认网络连接后重试。fixture 成功不会被当作真实联调。' };
  if (state.value === 'error') return { heading: toDomainApiError(auditQuery.error.value).problem.title, message: '服务端没有完成这次读取，请保留请求编号并重试。' };
  return { heading: '正在读取审计事件', message: '正在同步当前授权范围的脱敏事件流。' };
});
const requestId = computed(() => auditQuery.error.value === undefined || auditQuery.error.value === null
  ? ''
  : toDomainApiError(auditQuery.error.value).problem.requestId ?? '');
const rows = computed<readonly Record<string, unknown>[]>(() => (auditQuery.data.value?.data ?? []) as readonly Record<string, unknown>[]);
const nextCursor = computed(() => auditQuery.data.value?.page.nextCursor ?? '');
const columns = [
  { key: 'createdAt', label: '发生时间' },
  { key: 'action', label: '动作' },
  { key: 'resourceType', label: '资源类型' },
  { key: 'resourceId', label: '资源 ID' },
  { key: 'actorUserId', label: '操作者' },
];
const actionLabel = computed(() => (state.value === 'error' || state.value === 'offline')
  && pageSizeValidation.value.kind !== 'invalid'
  && validationErrors.value.length === 0
  ? '重新加载'
  : '');

function applyFilters(): void {
  const nextPageSize = parsePageSizeDraft(pageSizeInput.value);
  if (nextPageSize.kind === 'invalid') {
    pageSizeDraftError.value = nextPageSize.message;
    void nextTick(() => pageSizeElement.value?.focus());
    return;
  }
  pageSizeDraftError.value = undefined;
  cursorHistory.value = [];
  void replaceQuery({
    cursor: undefined,
    'page[size]': nextPageSize.kind === 'valid' ? String(nextPageSize.value) : undefined,
    'filter[actorUserId]': csvValues(actorInput.value),
    'filter[action]': csvValues(actionInput.value),
    'filter[resourceType]': csvValues(resourceTypeInput.value),
  });
}

function resetToFirstPage(): void {
  cursorHistory.value = [];
  void replaceQuery({ cursor: undefined });
}

function changeSort(value: string): void {
  cursorHistory.value = [];
  void replaceQuery({ sort: value.length > 0 ? value : undefined, cursor: undefined });
}

function nextPage(): void {
  const next = auditQuery.data.value?.page.nextCursor;
  if (next === null || next === undefined || next.length === 0) return;
  cursorHistory.value = [...cursorHistory.value, routeString(route.query.cursor)].slice(-8);
  void replaceQuery({ cursor: next });
}

function previousPage(): void {
  if (cursorHistory.value.length === 0) return;
  const previous = cursorHistory.value.pop();
  void replaceQuery({ cursor: previous });
}

function retry(): void {
  void auditQuery.refetch();
}

async function replaceQuery(changes: Record<string, string | readonly string[] | undefined>): Promise<void> {
  const allowed = new Set(['cursor', 'page[size]', 'sort', 'filter[actorUserId]', 'filter[action]', 'filter[resourceType]']);
  const query: LocationQueryRaw = {};
  for (const key of allowed) {
    const value = key in changes ? changes[key] : route.query[key];
    if (Array.isArray(value)) {
      const items = value.filter((item): item is string => typeof item === 'string' && item.length > 0);
      if (items.length > 0) query[key] = items;
    } else if (typeof value === 'string' && value.length > 0) {
      query[key] = value;
    }
  }
  await router.replace({ path: '/admin/audit', query });
}

function routeString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function routeValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
  const scalar = routeString(value);
  return scalar === undefined ? [] : [scalar];
}

type PageSizeSelection =
  | { readonly kind: 'omitted' }
  | { readonly kind: 'valid'; readonly value: number }
  | { readonly kind: 'invalid'; readonly message: string };

function validatePageSizeQuery(value: unknown): PageSizeSelection {
  if (value === undefined) return { kind: 'omitted' };
  if (Array.isArray(value)) return { kind: 'invalid', message: '每页数量必须是 1 到 100 的整数，且只能提供一次。' };
  if (typeof value !== 'string') return { kind: 'invalid', message: '每页数量必须是 1 到 100 的整数。' };
  return parsePageSizeText(value);
}

function parsePageSizeDraft(value: string): PageSizeSelection {
  return value.length === 0 ? { kind: 'omitted' } : parsePageSizeText(value);
}

function parsePageSizeText(value: string): PageSizeSelection {
  if (!/^[0-9]+$/.test(value)) return { kind: 'invalid', message: '每页数量必须是 1 到 100 的整数。' };
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 100
    ? { kind: 'valid', value: parsed }
    : { kind: 'invalid', message: '每页数量必须是 1 到 100 的整数。' };
}

function pageSizeDraft(value: unknown): string {
  if (value === undefined) return '20';
  if (Array.isArray(value)) return value.map((item) => String(item)).join(', ');
  return typeof value === 'string' ? value : '';
}

function queryValueKey(value: unknown): string {
  if (Array.isArray(value)) return `array:${value.map((item) => String(item)).join('\u0000')}`;
  return `${typeof value}:${String(value)}`;
}

function csvValues(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
}

function requireAuditApi(value: AuditApi | undefined): AuditApi {
  if (value === undefined) throw new Error('Audit API provider is missing.');
  return value;
}

function displayDate(row: AuditEvent): string {
  return formatDateTime(row.createdAt);
}

function typedRow(row: Record<string, unknown>): AuditEvent {
  return row as AuditEvent;
}

function auditFieldId(field: string): string {
  return field === 'filter[actorUserId]'
    ? 'audit-actor-filter'
    : field === 'filter[resourceType]'
      ? 'audit-resource-filter'
      : field === 'page[size]'
        ? 'audit-page-size'
        : 'audit-action-filter';
}

function hasValidationError(field: string): boolean {
  return validationFormErrors.value.some((error) => error.field === field);
}
</script>

<template>
  <div class="page domain-page audit-page">
    <section class="page-intro domain-page__intro audit-page__intro">
      <div>
        <p class="eyebrow">
          可追溯的业务现场
        </p>
        <h1>审计事件</h1>
        <p>只读呈现当前授权范围内的 v1 脱敏事件；筛选和游标由服务端决定，不在浏览器拼接业务事实。</p>
      </div>
      <div class="stage-badge">
        v1 / audit.read
      </div>
    </section>

    <form
      class="audit-filter-bar"
      role="search"
      aria-label="审计事件筛选"
      @submit.prevent="applyFilters"
    >
      <div class="audit-filter-field">
        <label for="audit-actor-filter">操作者 UUID</label>
        <input
          id="audit-actor-filter"
          v-model="actorInput"
          name="filter[actorUserId]"
          inputmode="text"
          placeholder="多个值用逗号分隔"
          :aria-invalid="hasValidationError('audit-actor-filter') ? 'true' : undefined"
          :aria-describedby="hasValidationError('audit-actor-filter') ? formErrorId('audit-actor-filter') : undefined"
        >
      </div>
      <div class="audit-filter-field">
        <label for="audit-action-filter">动作</label>
        <input
          id="audit-action-filter"
          v-model="actionInput"
          name="filter[action]"
          placeholder="例如 SESSION_LOGIN"
          :aria-invalid="hasValidationError('audit-action-filter') ? 'true' : undefined"
          :aria-describedby="hasValidationError('audit-action-filter') ? formErrorId('audit-action-filter') : undefined"
        >
      </div>
      <div class="audit-filter-field">
        <label for="audit-resource-filter">资源类型</label>
        <input
          id="audit-resource-filter"
          v-model="resourceTypeInput"
          name="filter[resourceType]"
          placeholder="例如 ORDER, TASK"
          :aria-invalid="hasValidationError('audit-resource-filter') ? 'true' : undefined"
          :aria-describedby="hasValidationError('audit-resource-filter') ? formErrorId('audit-resource-filter') : undefined"
        >
      </div>
      <div class="audit-filter-field">
        <label for="audit-sort">排序</label>
        <select
          id="audit-sort"
          :value="routeString(route.query.sort) ?? '-updatedAt,-id'"
          @change="changeSort(($event.target as HTMLSelectElement).value)"
        >
          <option value="-updatedAt,-id">
            最近更新
          </option>
          <option value="updatedAt,id">
            最早更新
          </option>
        </select>
      </div>
      <div class="audit-filter-field">
        <label for="audit-page-size">每页</label>
        <input
          id="audit-page-size"
          ref="pageSizeElement"
          v-model="pageSizeInput"
          name="page[size]"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :aria-invalid="hasValidationError('audit-page-size') ? 'true' : undefined"
          :aria-describedby="hasValidationError('audit-page-size') ? formErrorId('audit-page-size') : undefined"
        >
      </div>
      <div class="audit-filter-actions">
        <button
          class="button button--compact"
          type="submit"
        >
          应用筛选
        </button>
        <button
          v-if="route.query.cursor"
          class="button button--quiet button--compact"
          type="button"
          @click="resetToFirstPage"
        >
          回到第一页
        </button>
      </div>
    </form>

    <FormErrorSummary :errors="validationFormErrors" />

    <PageState
      v-if="pageSizeError !== undefined"
      state="error"
      heading="筛选条件无法应用"
      :message="pageSizeError"
      :request-id="''"
      action-label=""
    />
    <PageState
      v-else-if="state !== 'ready'"
      :state="state"
      :heading="stateCopy.heading"
      :message="stateCopy.message"
      :request-id="requestId"
      :action-label="actionLabel"
      @action="retry"
    />
    <template v-else>
      <DataTable
        :rows="rows"
        :columns="columns"
        row-key="id"
        aria-label="审计事件列表"
        state="ready"
      >
        <template #cell-createdAt="{ row }">
          <time :datetime="typedRow(row).createdAt">{{ displayDate(typedRow(row)) }}</time>
        </template>
        <template #cell-action="{ value }">
          <span class="audit-action">{{ value }}</span>
        </template>
      </DataTable>
      <CursorPager
        :next-cursor="nextCursor"
        :previous-cursor="cursorHistory.length > 0 ? 'history' : ''"
        @next="nextPage"
        @previous="previousPage"
      />
    </template>
  </div>
</template>
