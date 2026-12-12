<script setup lang="ts">
import { computed, inject } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import type { DomainPageState } from '../core/domain-api';
import { TASK_READ_API_KEY, taskPageStateForError, type TaskReadApi } from '../core/task-read-api';
import TaskDetailPage from './TaskDetailPage.vue';

const route = useRoute();
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '');

const taskQuery = useQuery({
  queryKey: computed(() => ['task-detail', taskId.value] as const),
  queryFn: () => api.getTask(taskId.value),
  enabled: computed(() => taskId.value.length > 0),
});

const activityQuery = useQuery({
  queryKey: computed(() => ['task-activity', taskId.value] as const),
  queryFn: () => api.listTaskActivity(taskId.value),
  enabled: computed(() => taskId.value.length > 0
    && taskQuery.data.value !== undefined
    && taskQuery.error.value === null),
});

const state = computed<DomainPageState>(() => {
  if (taskId.value.length === 0) return 'empty';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return taskQuery.data.value === undefined ? 'empty' : 'ready';
});

const task = computed(() => state.value === 'ready' ? taskQuery.data.value ?? null : null);
const dependencies = computed(() => task.value?.dependencies ?? []);
const activities = computed(() => activityQuery.error.value === null
  ? activityQuery.data.value?.data ?? []
  : []);

const activityState = computed<DomainPageState>(() => {
  if (state.value !== 'ready') return state.value;
  if (activityQuery.isPending.value) return 'loading';
  if (activityQuery.error.value !== null) return taskPageStateForError(activityQuery.error.value);
  return activityQuery.data.value === undefined ? 'empty' : 'ready';
});

function requireTaskReadApi(value: TaskReadApi | undefined): TaskReadApi {
  if (value === undefined) throw new Error('Task read API provider is missing.');
  return value;
}
</script>

<template>
  <TaskDetailPage
    :state="state"
    :task="task"
    :dependencies="dependencies"
    :activities="activities"
    :activity-state="activityState"
  />
</template>
