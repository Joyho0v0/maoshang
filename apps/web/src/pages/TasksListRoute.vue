<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRouter } from 'vue-router';

import { taskPageStateForError, taskReadQueryKey, taskReadSessionContext, TASK_READ_API_KEY, type TaskListQuery, type TaskReadApi } from '../core/task-read-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import type { DomainPageState } from '../core/domain-api';
import TasksListPage from './TasksListPage.vue';

const router = useRouter();
const runtime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const snapshot = shallowRef(runtime.snapshot);
const unsubscribe = runtime.subscribe((value) => { snapshot.value = value; });
onUnmounted(unsubscribe);

type TaskSort = NonNullable<TaskListQuery['sort']>;
const filters = shallowRef<{ status?: string; dueBucket?: string; sort: TaskSort }>({ sort: 'dueAt,id' });
const sort = computed(() => filters.value.sort ?? 'dueAt,id');
const cursor = shallowRef<string | undefined>();
const previousCursors = shallowRef<(string | undefined)[]>([]);
const context = computed(() => taskReadSessionContext(snapshot.value));
const query = computed<TaskListQuery>(() => ({
  'page[size]': 20,
  ...(cursor.value === undefined ? {} : { 'page[after]': cursor.value }),
  ...(filters.value.status === undefined ? {} : { 'filter[status]': [filters.value.status as 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'] }),
  ...(filters.value.dueBucket === undefined ? {} : { 'filter[dueBucket]': [filters.value.dueBucket as 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'NO_DUE'] }),
  sort: sort.value,
}));
const contextKey = computed(() => context.value ?? {
  sessionEpoch: snapshot.value.epoch, scopeFingerprint: 'unauthenticated', authzVersion: 0,
});
const taskQuery = useQuery({
  queryKey: computed(() => taskReadQueryKey('tasks:list', undefined, contextKey.value, { query: query.value })),
  enabled: computed(() => context.value !== undefined),
  queryFn: async () => {
    const requestedContext = context.value;
    if (requestedContext === undefined || !isCurrent(requestedContext)) throw new SessionEpochChangedError();
    const data = await api.listTasks(query.value);
    if (!isCurrent(requestedContext)) throw new SessionEpochChangedError();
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
  return result !== undefined && current !== undefined
    && result.sessionEpoch === current.sessionEpoch
    && result.scopeFingerprint === current.scopeFingerprint
    && result.authzVersion === current.authzVersion
    ? result.data : undefined;
});
const state = computed<DomainPageState>(() => {
  if (context.value === undefined) return 'forbidden';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return currentPage.value === undefined ? 'empty' : 'ready';
});

function changeFilters(value: { status?: string; dueBucket?: string; sort: TaskSort }) {
  cursor.value = undefined;
  previousCursors.value = [];
  filters.value = value;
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
function openTask(taskId: string) { void router.push({ name: 'task-detail', params: { taskId } }); }
function isCurrent(expected: NonNullable<typeof context.value>) {
  const current = taskReadSessionContext(runtime.snapshot);
  return current !== undefined && current.sessionEpoch === expected.sessionEpoch
    && current.scopeFingerprint === expected.scopeFingerprint && current.authzVersion === expected.authzVersion;
}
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
    @open-task="openTask"
  />
</template>
