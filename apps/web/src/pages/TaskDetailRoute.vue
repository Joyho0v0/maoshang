<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import type { DomainPageState } from '../core/domain-api';
import {
  TASK_READ_API_KEY,
  taskPageStateForError,
  taskReadQueryKey,
  taskReadSessionContext,
  type TaskReadApi,
  type TaskReadSessionContext,
} from '../core/task-read-api';
import { SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import TaskDetailPage from './TaskDetailPage.vue';

const route = useRoute();
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(unsubscribeSession);

const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '');
const sessionContext = computed(() => taskReadSessionContext(sessionSnapshot.value));
const queryContext = computed<TaskReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

const taskQuery = useQuery({
  queryKey: computed(() => taskReadQueryKey('tasks:detail', taskId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey('tasks:detail', queryKey, api.getTask),
  enabled: computed(() => taskId.value.length > 0 && sessionContext.value !== undefined),
});

const activityQuery = useQuery({
  queryKey: computed(() => taskReadQueryKey('tasks:activity', taskId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey('tasks:activity', queryKey, api.listTaskActivity),
  enabled: computed(() => taskId.value.length > 0
    && currentSessionData(taskQuery.data.value) !== undefined
    && taskQuery.error.value === null),
});

const taskForCurrentSession = computed(() => currentSessionData(taskQuery.data.value));
const activityForCurrentSession = computed(() => currentSessionData(activityQuery.data.value));

const state = computed<DomainPageState>(() => {
  if (taskId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return taskForCurrentSession.value === undefined ? 'empty' : 'ready';
});

const task = computed(() => state.value === 'ready' ? taskForCurrentSession.value?.data ?? null : null);
const dependencies = computed(() => task.value?.dependencies ?? []);
const activities = computed(() => activityQuery.error.value === null ? activityForCurrentSession.value?.data.data ?? [] : []);

const activityState = computed<DomainPageState>(() => {
  if (state.value !== 'ready') return state.value;
  if (activityQuery.isPending.value) return 'loading';
  if (activityQuery.error.value !== null) return taskPageStateForError(activityQuery.error.value);
  return activityForCurrentSession.value === undefined ? 'empty' : 'ready';
});

interface ScopedRead<T> extends TaskReadSessionContext {
  readonly taskId: string;
  readonly data: T;
}

async function readForQueryKey<T>(
  family: 'tasks:detail' | 'tasks:activity',
  queryKey: readonly unknown[],
  read: (id: string) => Promise<T>,
): Promise<ScopedRead<T>> {
  const identityIndex = family === 'tasks:detail' ? 4 : 3;
  const epochIndex = family === 'tasks:detail' ? 5 : 4;
  const identity = queryKey[identityIndex];
  const requestedTaskId = family === 'tasks:detail'
    ? queryKey[3]
    : isRecord(identity) ? identity.resourceId : undefined;
  const requestedContext = isRecord(identity)
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[epochIndex] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[epochIndex] as number,
    }
    : undefined;
  if (typeof requestedTaskId !== 'string' || requestedContext === undefined || !isCurrentSession(requestedContext)) {
    throw new SessionEpochChangedError();
  }
  const data = await read(requestedTaskId);
  if (!isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
  return { taskId: requestedTaskId, data, ...requestedContext };
}

function currentSessionData<T>(value: ScopedRead<T> | undefined): ScopedRead<T> | undefined {
  const context = sessionContext.value;
  return value !== undefined
    && context !== undefined
    && value.taskId === taskId.value
    && value.sessionEpoch === context.sessionEpoch
    && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion
    ? value
    : undefined;
}

function isCurrentSession(context: TaskReadSessionContext): boolean {
  const current = taskReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined
    && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint
    && current.authzVersion === context.authzVersion;
}

function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

function requireTaskReadApi(value: TaskReadApi | undefined): TaskReadApi {
  if (value === undefined) throw new Error('Task read API provider is missing.');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
