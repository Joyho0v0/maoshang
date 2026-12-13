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
const filters = shallowRef<TaskFilters>(parseUrlFilters(route.query));
const sort = computed(() => filters.value.sort ?? 'dueAt,id');
const cursor = shallowRef<string | undefined>();
const previousCursors = shallowRef<(string | undefined)[]>([]);
const context = computed(() => taskReadSessionContext(snapshot.value));
const canReadTasks = computed(() => snapshot.value.status === 'authenticated'
  && snapshot.value.identity?.capabilities.includes('task.read') === true);
const query = computed<TaskListQuery>(() => ({
  'page[size]': 20,
  ...(cursor.value === undefined ? {} : { 'page[after]': cursor.value }),
  ...(filters.value.preset === 'mine' && snapshot.value.identity?.userId ? { 'filter[assigneeId]': snapshot.value.identity.userId } : {}),
  ...(filters.value.preset === 'system' ? { 'filter[origin]': ['SYSTEM'] as const } : {}),
  ...(filters.value.status !== undefined ? { 'filter[status]': [filters.value.status] }
    : filters.value.preset === 'completed' ? { 'filter[status]': ['COMPLETED'] as const } : {}),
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
  filters.value = value;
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
function isCurrent(expected: NonNullable<typeof context.value>) {
  if (!canReadTasks.value) return false;
  const current = taskReadSessionContext(runtime.snapshot);
  return current !== undefined && current.sessionEpoch === expected.sessionEpoch
    && current.scopeFingerprint === expected.scopeFingerprint && current.authzVersion === expected.authzVersion;
}
function scalar(value: unknown): string | undefined { return typeof value === 'string' ? value : undefined; }
function parseUrlFilters(query: typeof route.query) {
  const preset = scalar(query.preset);
  const status = scalar(query.status);
  const dueBucket = scalar(query.dueBucket);
  const requestedSort = scalar(query.sort);
  return {
    preset: presets.includes(preset as TaskPreset) ? preset as TaskPreset : '',
    ...(statuses.includes(status as TaskStatus) ? { status: status as TaskStatus } : {}),
    ...(dueBuckets.includes(dueBucket as TaskDueBucket) ? { dueBucket: dueBucket as TaskDueBucket } : {}),
    sort: sorts.includes(requestedSort as TaskSort) ? requestedSort as TaskSort : 'dueAt,id',
  };
}
function restoreUrl() {
  filters.value = parseUrlFilters(route.query);
  cursor.value = undefined;
  previousCursors.value = [];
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
    :has-next="currentPage?.page.hasNext ?? false"
    :has-previous="previousCursors.length > 0"
    @update:filters="changeFilters"
    @next="nextPage"
    @previous="previousPage"
    @retry="retryPage"
    @open-task="openTask"
  />
</template>
