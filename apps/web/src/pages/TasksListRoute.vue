<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute, useRouter } from 'vue-router';

import { taskPageStateForError, taskReadQueryKey, taskReadSessionContext, TASK_READ_API_KEY, type TaskListQuery, type TaskReadApi } from '../core/task-read-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import type { DomainPageState } from '../core/domain-api';
import TasksListPage from './TasksListPage.vue';

const router = useRouter();
const route = useRoute();
const runtime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const snapshot = shallowRef(runtime.snapshot);
const unsubscribe = runtime.subscribe((value) => { snapshot.value = value; });
onUnmounted(unsubscribe);

type TaskSort = NonNullable<TaskListQuery['sort']>;
type TaskPreset = '' | 'mine' | 'team' | 'system' | 'completed';
const sorts: readonly TaskSort[] = ['dueAt,id', '-dueAt,-id', '-updatedAt,-id', 'updatedAt,id', '-priority,-id', 'priority,id'];
const statuses = ['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
const dueBuckets = ['OVERDUE', 'TODAY', 'UPCOMING', 'NO_DUE'] as const;
const presets: readonly TaskPreset[] = ['', 'mine', 'team', 'system', 'completed'];
type TaskStatus = typeof statuses[number];
type TaskDueBucket = typeof dueBuckets[number];
type TaskFilters = { preset: TaskPreset; status?: TaskStatus; dueBucket?: TaskDueBucket; sort: TaskSort };
const initialUrlState = parseUrlFilters(route.query);
const filters = shallowRef<TaskFilters>(initialUrlState.filters);
const urlWarning = shallowRef(formatUrlWarnings(initialUrlState.warnings));
const sort = computed(() => filters.value.sort ?? 'dueAt,id');
const cursor = shallowRef<string | undefined>();
const previousCursors = shallowRef<(string | undefined)[]>([]);
const context = computed(() => taskReadSessionContext(snapshot.value));
const canReadTasks = computed(() => snapshot.value.status === 'authenticated'
  && snapshot.value.identity?.capabilities.includes('task.read') === true);
const canCreateTask = computed(() => import.meta.env.DEV
  && import.meta.env.VITE_STAGE9_MODE === 'api'
  && snapshot.value.status === 'authenticated'
  && snapshot.value.identity?.capabilities.includes('task.create') === true);
const query = computed<TaskListQuery>(() => ({
  'page[size]': 20,
  ...(cursor.value === undefined ? {} : { 'page[after]': cursor.value }),
  ...(filters.value.preset === 'mine' && snapshot.value.identity?.userId ? { 'filter[assigneeId]': snapshot.value.identity.userId } : {}),
  ...(filters.value.preset === 'system' ? { 'filter[origin]': ['SYSTEM'] as const } : {}),
  ...(filters.value.preset === 'completed' ? { 'filter[status]': ['COMPLETED'] as const }
    : filters.value.status !== undefined ? { 'filter[status]': [filters.value.status] } : {}),
  ...(filters.value.dueBucket === undefined ? {} : { 'filter[dueBucket]': [filters.value.dueBucket as 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'NO_DUE'] }),
  sort: sort.value,
}));
const contextKey = computed(() => context.value ?? {
  sessionEpoch: snapshot.value.epoch, scopeFingerprint: 'unauthenticated', authzVersion: 0,
});
const taskQuery = useQuery({
  queryKey: computed(() => taskReadQueryKey('tasks:list', undefined, contextKey.value, { query: query.value })),
  enabled: computed(() => context.value !== undefined && canReadTasks.value),
  queryFn: async () => {
    const requestedContext = context.value;
    if (requestedContext === undefined || !canReadTasks.value || !isCurrent(requestedContext)) throw new SessionEpochChangedError();
    const data = await api.listTasks(query.value);
    if (!canReadTasks.value || !isCurrent(requestedContext)) throw new SessionEpochChangedError();
    return { data, ...requestedContext };
  },
});

watch(() => [context.value?.sessionEpoch, context.value?.scopeFingerprint, context.value?.authzVersion], () => {
  cursor.value = undefined;
  previousCursors.value = [];
}, { flush: 'sync' });

const currentPage = computed(() => {
  const result = taskQuery.data.value;
  const current = context.value;
  return canReadTasks.value && result !== undefined && current !== undefined
    && result.sessionEpoch === current.sessionEpoch
    && result.scopeFingerprint === current.scopeFingerprint
    && result.authzVersion === current.authzVersion
    ? result.data : undefined;
});
const state = computed<DomainPageState>(() => {
  if (context.value === undefined || !canReadTasks.value) return 'forbidden';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return currentPage.value === undefined ? 'empty' : 'ready';
});

function changeFilters(value: TaskFilters) {
  cursor.value = undefined;
  previousCursors.value = [];
  const next = { ...value };
  if (value.preset !== filters.value.preset) {
    if (value.preset === 'completed') next.status = 'COMPLETED';
    else if (filters.value.preset === 'completed') delete next.status;
  } else if (filters.value.preset === 'completed' && value.status !== filters.value.status) {
    next.preset = '';
  }
  filters.value = next;
  urlWarning.value = '';
  syncUrl();
}
function nextPage() {
  const next = currentPage.value?.page.nextCursor;
  if (next) {
    previousCursors.value = [...previousCursors.value, cursor.value];
    cursor.value = next;
  }
}
function previousPage() {
  if (previousCursors.value.length === 0) return;
  cursor.value = previousCursors.value.at(-1);
  previousCursors.value = previousCursors.value.slice(0, -1);
}
function retryPage() { void taskQuery.refetch(); }
function openTask(taskId: string) { void router.push({ name: 'task-detail', params: { taskId }, query: route.query }); }
function createTask() { void router.push({ name: 'task-create', query: route.query }); }
function isCurrent(expected: NonNullable<typeof context.value>) {
  if (!canReadTasks.value) return false;
  const current = taskReadSessionContext(runtime.snapshot);
  return current !== undefined && current.sessionEpoch === expected.sessionEpoch
    && current.scopeFingerprint === expected.scopeFingerprint && current.authzVersion === expected.authzVersion;
}
function parseUrlFilters(query: typeof route.query): { filters: TaskFilters; warnings: string[] } {
  const warnings = new Set<string>();
  const allowedKeys = new Set(['preset', 'status', 'dueBucket', 'sort']);
  for (const key of Object.keys(query)) {
    if (!allowedKeys.has(key)) warnings.add(`未知参数：${key}`);
  }
  const readSingle = (key: 'preset' | 'status' | 'dueBucket' | 'sort', label: string) => {
    const rawValue = query[key];
    if (rawValue === undefined) return undefined;
    if (typeof rawValue !== 'string') {
      warnings.add(`${label}（重复或无效）`);
      return undefined;
    }
    return rawValue;
  };
  const rawPreset = readSingle('preset', '预设');
  const rawStatus = readSingle('status', '状态');
  const rawDueBucket = readSingle('dueBucket', '截止时间');
  const rawSort = readSingle('sort', '排序');
  const preset = rawPreset !== undefined && presets.includes(rawPreset as TaskPreset)
    ? rawPreset as TaskPreset : '';
  const status = rawStatus !== undefined && statuses.includes(rawStatus as TaskStatus)
    ? rawStatus as TaskStatus : undefined;
  const dueBucket = rawDueBucket !== undefined && dueBuckets.includes(rawDueBucket as TaskDueBucket)
    ? rawDueBucket as TaskDueBucket : undefined;
  const sort = rawSort !== undefined && sorts.includes(rawSort as TaskSort)
    ? rawSort as TaskSort : 'dueAt,id';
  if (rawPreset !== undefined && preset === '') warnings.add('预设（无效）');
  if (rawStatus !== undefined && status === undefined && typeof rawStatus === 'string') warnings.add('状态（无效）');
  if (rawDueBucket !== undefined && dueBucket === undefined && typeof rawDueBucket === 'string') warnings.add('截止时间（无效）');
  if (rawSort !== undefined && sort === 'dueAt,id' && rawSort !== 'dueAt,id') warnings.add('排序（无效）');
  if (preset === 'completed' && status !== undefined && status !== 'COMPLETED') warnings.add('状态（与已完成预设冲突）');
  return {
    filters: {
      preset,
      ...(preset === 'completed' ? { status: 'COMPLETED' as const } : status === undefined ? {} : { status }),
      ...(dueBucket === undefined ? {} : { dueBucket }),
      sort,
    },
    warnings: [...warnings],
  };
}
function restoreUrl() {
  const parsed = parseUrlFilters(route.query);
  filters.value = parsed.filters;
  urlWarning.value = formatUrlWarnings(parsed.warnings);
  cursor.value = undefined;
  previousCursors.value = [];
}
function formatUrlWarnings(warnings: readonly string[]) {
  return warnings.length === 0 ? '' : `已忽略无效、重复或未知的 URL 筛选参数：${warnings.join('、')}。`;
}
function syncUrl() {
  const queryParams = {
    ...(filters.value.preset ? { preset: filters.value.preset } : {}),
    ...(filters.value.status ? { status: filters.value.status } : {}),
    ...(filters.value.dueBucket ? { dueBucket: filters.value.dueBucket } : {}),
    ...(filters.value.sort !== 'dueAt,id' ? { sort: filters.value.sort } : {}),
  };
  void router.replace({ name: route.name ?? undefined, params: route.params, query: queryParams });
}
watch(() => route.query, restoreUrl, { flush: 'sync' });
function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}
function requireTaskReadApi(value: TaskReadApi | undefined): TaskReadApi {
  if (value === undefined) throw new Error('Task read API provider is missing.');
  return value;
}
</script>

<template>
  <TasksListPage
    :state="state"
    :tasks="currentPage?.data ?? []"
    :filters="filters"
    :url-warning="urlWarning"
    :has-next="currentPage?.page.hasNext ?? false"
    :has-previous="previousCursors.length > 0"
    :can-create-task="canCreateTask"
    @update:filters="changeFilters"
    @next="nextPage"
    @previous="previousPage"
    @retry="retryPage"
    @open-task="openTask"
    @create-task="createTask"
  />
</template>
