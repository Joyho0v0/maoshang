<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import { applyStage9MutationEffects } from '../core/stage9-cache';
import {
  TASK_READ_API_KEY,
  taskPageStateForError,
  taskReadQueryKey,
  taskReadSessionContext,
  type TaskReadApi,
  type TaskReadSessionContext,
  type TaskV2,
} from '../core/task-read-api';
import {
  pendingTaskStartFromRuntime,
  TASK_START_API_KEY,
  type TaskStartApi,
  type TaskStartPendingResult,
  type TaskStartResult,
} from '../core/task-start-api';
import {
  isStrongTaskEtag,
  pendingTaskCompleteFromRuntime,
  TASK_COMPLETE_API_KEY,
  type TaskCompleteApi,
  type TaskCompletePendingResult,
  type TaskCompleteResult,
} from '../core/task-complete-api';
import { PendingCommandFailedError, SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import type { ProblemDetails } from '../core/types';
import TaskDetailPage from './TaskDetailPage.vue';

const route = useRoute();
const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '');
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const startApi = inject<TaskStartApi | undefined>(TASK_START_API_KEY);
const completeApi = inject<TaskCompleteApi | undefined>(TASK_COMPLETE_API_KEY);
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
let active = true;
let startGeneration = 0;
let completeGeneration = 0;
let observedSessionContext = taskReadSessionContext(sessionSnapshot.value);
const starting = shallowRef(false);
const pendingStart = shallowRef<TaskStartPendingResult | undefined>();
const startNote = shallowRef('');
const startProblem = shallowRef<ProblemDetails>();
const startNotice = shallowRef('');
const needsFreshConfirmation = shallowRef(false);
const awaitingFreshDetail = shallowRef(false);
const refreshingStartDetail = shallowRef(false);
let freshDetailFetchStarted = false;
const completing = shallowRef(false);
const pendingComplete = shallowRef<TaskCompletePendingResult | undefined>();
const completeNote = shallowRef('');
const completeProblem = shallowRef<ProblemDetails>();
const completeNotice = shallowRef('');
const needsFreshCompleteConfirmation = shallowRef(false);
const awaitingFreshCompleteDetail = shallowRef(false);
const completedReceiptNeedsAuthoritativeDetail = shallowRef(false);
const refreshingCompleteDetail = shallowRef(false);
let freshCompleteDetailFetchStarted = false;
const activityRefreshVersion = shallowRef(0);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  const nextContext = taskReadSessionContext(snapshot);
  sessionSnapshot.value = snapshot;
  if (sameReadContext(observedSessionContext, nextContext)) return;
  observedSessionContext = nextContext;
  resetStartState();
  resetCompleteState();
});
onUnmounted(() => {
  active = false;
  startGeneration += 1;
  completeGeneration += 1;
  unsubscribeSession();
});

pendingStart.value = findPendingStart(taskId.value);
pendingComplete.value = findPendingComplete(taskId.value);
watch(taskId, () => {
  resetStartState();
  resetCompleteState();
});
const sessionContext = computed(() => taskReadSessionContext(sessionSnapshot.value));
const queryContext = computed<TaskReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

const taskQuery = useQuery({
  queryKey: computed(() => taskReadQueryKey('tasks:detail', taskId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey('tasks:detail', queryKey, async (id) => {
    const response = api.getTaskWithMetadata === undefined
      ? { data: await api.getTask(id), headers: {} }
      : await api.getTaskWithMetadata(id);
    return { task: response.data, etag: headerValue(response.headers, 'ETag') };
  }),
  enabled: computed(() => taskId.value.length > 0 && sessionContext.value !== undefined),
});

const activityQuery = useQuery({
  queryKey: computed(() => [
    ...taskReadQueryKey('tasks:activity', taskId.value, queryContext.value),
    activityRefreshVersion.value,
  ]),
  queryFn: ({ queryKey }) => readForQueryKey('tasks:activity', queryKey, api.listTaskActivity),
  enabled: computed(() => taskId.value.length > 0
    && currentSessionData(taskQuery.data.value) !== undefined
    && taskQuery.error.value === null),
});

const taskForCurrentSession = computed(() => currentSessionData(taskQuery.data.value));
const activityForCurrentSession = computed(() => currentSessionData(activityQuery.data.value));

watch(() => taskQuery.isFetching.value, (isFetching) => {
  if (awaitingFreshDetail.value) {
    if (isFetching) {
      freshDetailFetchStarted = true;
    } else if (freshDetailFetchStarted) {
      freshDetailFetchStarted = false;
      allowFreshConfirmation();
    }
  } else {
    freshDetailFetchStarted = false;
  }
  if (awaitingFreshCompleteDetail.value) {
    if (isFetching) {
      freshCompleteDetailFetchStarted = true;
    } else if (freshCompleteDetailFetchStarted) {
      freshCompleteDetailFetchStarted = false;
      allowFreshCompleteConfirmation();
    }
  } else {
    freshCompleteDetailFetchStarted = false;
  }
}, { flush: 'sync' });

const state = computed<DomainPageState>(() => {
  if (taskId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return taskForCurrentSession.value === undefined ? 'empty' : 'ready';
});

const task = computed(() => state.value === 'ready' ? taskForCurrentSession.value?.data.task ?? null : null);
const taskEtag = computed(() => taskForCurrentSession.value?.data.etag);
const dependencies = computed(() => task.value?.dependencies ?? []);
const activities = computed(() => activityQuery.error.value === null ? activityForCurrentSession.value?.data.data ?? [] : []);

const startTransition = computed(() => task.value?.allowedTransitions.find((transition) => transition.action === 'START'
  && transition.operationId === 'startTaskV2'
  && transition.targetStatus === 'IN_PROGRESS'));
const taskCanStart = computed(() => {
  const currentTask = task.value;
  return currentTask !== null
    && currentTask.status === 'TODO'
    && currentTask.capabilities.includes('task.start')
    && startTransition.value !== undefined
    && !startTransition.value.requirements.reason
    && !startTransition.value.requirements.evidence;
});
const startNoteRequired = computed(() => startTransition.value?.requirements.note === true);
const hasStartPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.start') === true);
const startActionAvailable = computed(() => startApi !== undefined
  && hasStartPermission.value
  && taskCanStart.value
  && typeof taskEtag.value === 'string'
  && taskEtag.value.length > 0
  && pendingStart.value === undefined
  && !awaitingFreshDetail.value);
const canStart = computed(() => startActionAvailable.value
  && !starting.value
  && (!startNoteRequired.value || startNote.value.trim().length > 0));
const canConfirmStart = computed(() => canStart.value && needsFreshConfirmation.value);
const canStartNormally = computed(() => canStart.value && !needsFreshConfirmation.value);
const showConfirmStart = computed(() => startActionAvailable.value && needsFreshConfirmation.value);
const canRecoverStart = computed(() => startApi !== undefined
  && hasStartPermission.value
  && pendingStart.value !== undefined
  && !starting.value);
const canRetryStartDetail = computed(() => awaitingFreshDetail.value
  && !refreshingStartDetail.value
  && !taskQuery.isFetching.value);

const completeTransition = computed(() => task.value?.allowedTransitions.find((transition) => transition.action === 'COMPLETE'
  && transition.operationId === 'completeTaskV2'
  && transition.targetStatus === 'COMPLETED'));
const taskCanComplete = computed(() => {
  const currentTask = task.value;
  return currentTask !== null
    && currentTask.completionMode === 'MANUAL_ACTION'
    && currentTask.capabilities.includes('task.complete')
    && completeTransition.value !== undefined
    && !completeTransition.value.requirements.reason
    && !completeTransition.value.requirements.evidence;
});
const completeNoteRequired = computed(() => completeTransition.value?.requirements.note === true);
const hasCompletePermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.complete') === true);
const completeActionAvailable = computed(() => completeApi !== undefined
  && hasCompletePermission.value
  && taskCanComplete.value
  && isStrongTaskEtag(taskEtag.value)
  && pendingComplete.value === undefined
  && !awaitingFreshCompleteDetail.value);
const canComplete = computed(() => completeActionAvailable.value
  && !completing.value
  && (!completeNoteRequired.value || completeNote.value.trim().length > 0));
const canConfirmComplete = computed(() => canComplete.value && needsFreshCompleteConfirmation.value);
const canCompleteNormally = computed(() => canComplete.value && !needsFreshCompleteConfirmation.value);
const showConfirmComplete = computed(() => completeActionAvailable.value && needsFreshCompleteConfirmation.value);
const canRecoverComplete = computed(() => completeApi !== undefined
  && hasCompletePermission.value
  && pendingComplete.value !== undefined
  && !completing.value);
const canRetryCompleteDetail = computed(() => awaitingFreshCompleteDetail.value
  && !refreshingCompleteDetail.value
  && !taskQuery.isFetching.value);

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

interface TaskDetailData {
  readonly task: TaskV2;
  readonly etag?: string | undefined;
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

function sameReadContext(
  left: TaskReadSessionContext | undefined,
  right: TaskReadSessionContext | undefined,
): boolean {
  return left === undefined
    ? right === undefined
    : right !== undefined
      && left.sessionEpoch === right.sessionEpoch
      && left.scopeFingerprint === right.scopeFingerprint
      && left.authzVersion === right.authzVersion;
}

function resetStartState(): void {
  startGeneration += 1;
  starting.value = false;
  pendingStart.value = findPendingStart(taskId.value);
  startNote.value = '';
  startProblem.value = undefined;
  startNotice.value = '';
  needsFreshConfirmation.value = false;
  awaitingFreshDetail.value = false;
  freshDetailFetchStarted = false;
  refreshingStartDetail.value = false;
}

function resetCompleteState(): void {
  completeGeneration += 1;
  completing.value = false;
  pendingComplete.value = findPendingComplete(taskId.value);
  completeNote.value = '';
  completeProblem.value = undefined;
  completeNotice.value = '';
  needsFreshCompleteConfirmation.value = false;
  awaitingFreshCompleteDetail.value = false;
  completedReceiptNeedsAuthoritativeDetail.value = false;
  freshCompleteDetailFetchStarted = false;
  refreshingCompleteDetail.value = false;
}

function findPendingStart(currentTaskId: string): TaskStartPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'startTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/start`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskStartFromRuntime(command, sessionRuntime, currentTaskId);
}

function findPendingComplete(currentTaskId: string): TaskCompletePendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'completeTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/complete`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskCompleteFromRuntime(command, sessionRuntime, currentTaskId);
}

function isCurrentStart(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === startGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

function isCurrentComplete(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === completeGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

async function startTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  if (!canStart.value || startApi === undefined || expected === undefined || currentEtag === undefined) return;
  const generation = startGeneration;
  starting.value = true;
  startProblem.value = undefined;
  startNotice.value = '';
  needsFreshConfirmation.value = false;
  awaitingFreshDetail.value = false;
  freshDetailFetchStarted = false;
  try {
    const note = startNote.value.trim();
    const result = await startApi.startTask(currentTaskId, currentEtag, note.length > 0 ? note : undefined);
    await applyStartResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentStart(expected, currentTaskId, generation)) return;
    await handleStartFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentStart(expected, currentTaskId, generation)) starting.value = false;
  }
}

async function completeTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  if (!canComplete.value || completeApi === undefined || expected === undefined || !isStrongTaskEtag(currentEtag)) return;
  const generation = completeGeneration;
  completing.value = true;
  completeProblem.value = undefined;
  completeNotice.value = '';
  needsFreshCompleteConfirmation.value = false;
  awaitingFreshCompleteDetail.value = false;
  freshCompleteDetailFetchStarted = false;
  try {
    const note = completeNote.value.trim();
    const result = await completeApi.completeTask(currentTaskId, currentEtag, note.length > 0 ? { note } : {});
    await applyCompleteResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    await handleCompleteFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentComplete(expected, currentTaskId, generation)) completing.value = false;
  }
}

async function recoverStart(): Promise<void> {
  const pending = pendingStart.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || starting.value) return;
  const generation = startGeneration;
  starting.value = true;
  startProblem.value = undefined;
  startNotice.value = '';
  try {
    const result = await pending.recover();
    await applyStartResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentStart(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingStart.value = undefined;
    await handleStartFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentStart(expected, currentTaskId, generation)) starting.value = false;
  }
}

async function recoverComplete(): Promise<void> {
  const pending = pendingComplete.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || completing.value) return;
  const generation = completeGeneration;
  completing.value = true;
  completeProblem.value = undefined;
  completeNotice.value = '';
  try {
    const result = await pending.recover();
    await applyCompleteResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingComplete.value = undefined;
    await handleCompleteFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentComplete(expected, currentTaskId, generation)) completing.value = false;
  }
}

async function retryStartDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshDetail.value || expected === undefined || refreshingStartDetail.value || taskQuery.isFetching.value) return;
  const generation = startGeneration;
  refreshingStartDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentStart(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      startProblem.value = toDomainApiError(refreshed.error).problem;
      startNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交开始命令。';
      return;
    }
    allowFreshConfirmation();
  } catch (error) {
    if (!isCurrentStart(expected, currentTaskId, generation)) return;
    startProblem.value = toDomainApiError(error).problem;
    startNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交开始命令。';
  } finally {
    if (isCurrentStart(expected, currentTaskId, generation)) refreshingStartDetail.value = false;
  }
}

async function retryCompleteDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshCompleteDetail.value || expected === undefined || refreshingCompleteDetail.value || taskQuery.isFetching.value) return;
  const generation = completeGeneration;
  const previous = currentSessionData(taskQuery.data.value);
  const completedReceiptWasAwaiting = completedReceiptNeedsAuthoritativeDetail.value;
  refreshingCompleteDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      if (!completedReceiptNeedsAuthoritativeDetail.value) {
        restoreTaskDetail(taskReadQueryKey('tasks:detail', currentTaskId, expected), expected, currentTaskId, previous);
      }
      completeProblem.value = toDomainApiError(refreshed.error).problem;
      completeNotice.value = completedReceiptNeedsAuthoritativeDetail.value
        ? '完成命令已确认，最新任务详情读取失败；刷新成功前不会再次提交完成命令。'
        : '最新任务详情读取失败，刷新成功前不会再次提交完成命令。';
      return;
    }
    allowFreshCompleteConfirmation(completedReceiptWasAwaiting);
  } catch (error) {
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    if (!completedReceiptNeedsAuthoritativeDetail.value) {
      restoreTaskDetail(taskReadQueryKey('tasks:detail', currentTaskId, expected), expected, currentTaskId, previous);
    }
    completeProblem.value = toDomainApiError(error).problem;
    completeNotice.value = completedReceiptNeedsAuthoritativeDetail.value
      ? '完成命令已确认，最新任务详情读取失败；刷新成功前不会再次提交完成命令。'
      : '最新任务详情读取失败，刷新成功前不会再次提交完成命令。';
  } finally {
    if (isCurrentComplete(expected, currentTaskId, generation)) refreshingCompleteDetail.value = false;
  }
}

async function applyStartResult(
  result: TaskStartResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentStart(expected, currentTaskId, generation)) return;
  startProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingStart.value = result;
    startNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '开始结果尚未确认，请查询原命令状态。'
      : '开始命令已受理，正在等待服务端结果。';
    return;
  }

  pendingStart.value = undefined;
  startNote.value = '';
  needsFreshConfirmation.value = false;
  awaitingFreshDetail.value = false;
  freshDetailFetchStarted = false;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentStart(expected, currentTaskId, generation)) return;
  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  startNotice.value = result.kind === 'resource'
    ? `开始命令已确认，任务当前状态为 ${result.data.status}。`
    : canReadTaskDetail ? '开始命令已确认，正在刷新任务信息。' : '开始命令已确认。';
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'startTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
  });
  if (!isCurrentStart(expected, currentTaskId, generation)) return;

  if (result.kind === 'resource') {
    const cachedTask = sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey);
    const currentCachedTask = currentSessionData(cachedTask);
    const keepCachedTask = currentCachedTask !== undefined
      && currentCachedTask.data.task.version > result.data.version
    const taskToKeep = keepCachedTask ? currentCachedTask.data.task : result.data;
    const refreshedTask: ScopedRead<TaskDetailData> = keepCachedTask
      ? currentCachedTask
      : {
        taskId: currentTaskId,
        data: {
          task: result.data,
          ...(result.etag === undefined ? {} : { etag: result.etag }),
        },
        ...expected,
      };
    // Restore query success after cancelling a stale read; TanStack Query marks
    // the cancellation as an error even when the cached detail is newer.
    sessionRuntime.queryClient.setQueryData(detailKey, refreshedTask);
    startNotice.value = `开始命令已确认，任务当前状态为 ${taskToKeep.status}。`;
  } else if (canReadTaskDetail) {
    try {
      const refreshed = await taskQuery.refetch();
      if (!isCurrentStart(expected, currentTaskId, generation)) return;
      const hydratedTask = currentSessionData(taskQuery.data.value);
      if (refreshed.isError || hydratedTask === undefined) {
        startNotice.value = '开始命令已确认，任务详情暂时无法读取。';
      } else {
        startNotice.value = `开始命令已确认，任务当前状态为 ${hydratedTask.data.task.status}。`;
      }
    } catch {
      if (!isCurrentStart(expected, currentTaskId, generation)) return;
      startNotice.value = '开始命令已确认，任务详情暂时无法读取。';
    }
  }
  try {
    await activityQuery.refetch();
  } catch {
    // Activity refresh failure does not change the server-confirmed command result.
  }
}

async function applyCompleteResult(
  result: TaskCompleteResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentComplete(expected, currentTaskId, generation)) return;
  completeProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingComplete.value = result;
    completeNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '完成结果尚未确认，请查询原命令状态。'
      : '完成命令已受理，正在等待服务端结果。';
    return;
  }

  pendingComplete.value = undefined;
  completeNote.value = '';
  needsFreshCompleteConfirmation.value = false;
  awaitingFreshCompleteDetail.value = false;
  completedReceiptNeedsAuthoritativeDetail.value = false;
  freshCompleteDetailFetchStarted = false;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentComplete(expected, currentTaskId, generation)) return;
  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  if (result.kind === 'succeeded-receipt' && canReadTaskDetail) {
    completedReceiptNeedsAuthoritativeDetail.value = true;
    awaitingFreshCompleteDetail.value = true;
  }
  completeNotice.value = result.kind === 'resource'
    ? `完成命令已确认，任务当前状态为 ${result.data.status}。`
    : canReadTaskDetail ? '完成命令已确认，正在刷新任务信息。' : '完成命令已确认。';
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'completeTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
    dependentTaskIds: { kind: 'unknown' },
  });
  if (!isCurrentComplete(expected, currentTaskId, generation)) return;

  if (result.kind === 'resource') {
    const cachedTask = sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey);
    const currentCachedTask = currentSessionData(cachedTask);
    const keepCachedTask = currentCachedTask !== undefined
      && currentCachedTask.data.task.version > result.data.version;
    const taskToKeep = keepCachedTask ? currentCachedTask.data.task : result.data;
    const refreshedTask: ScopedRead<TaskDetailData> = keepCachedTask
      ? currentCachedTask
      : {
        taskId: currentTaskId,
        data: {
          task: result.data,
          ...(result.etag === undefined ? {} : { etag: result.etag }),
        },
        ...expected,
      };
    sessionRuntime.queryClient.setQueryData(detailKey, refreshedTask);
    completeNotice.value = `完成命令已确认，任务当前状态为 ${taskToKeep.status}。`;
  } else if (canReadTaskDetail) {
    try {
      const refreshed = await taskQuery.refetch();
      if (!isCurrentComplete(expected, currentTaskId, generation)) return;
      const hydratedTask = currentSessionData(taskQuery.data.value);
      if (refreshed.isError || hydratedTask === undefined) {
        completedReceiptNeedsAuthoritativeDetail.value = true;
        awaitingFreshCompleteDetail.value = true;
        completeNotice.value = '完成命令已确认，任务详情暂时无法读取；刷新成功前不会再次提交完成命令。';
      } else {
        completeNotice.value = `完成命令已确认，任务当前状态为 ${hydratedTask.data.task.status}。`;
      }
    } catch {
      if (!isCurrentComplete(expected, currentTaskId, generation)) return;
      completedReceiptNeedsAuthoritativeDetail.value = true;
      awaitingFreshCompleteDetail.value = true;
      completeNotice.value = '完成命令已确认，任务详情暂时无法读取；刷新成功前不会再次提交完成命令。';
    }
  }
  if (canReadTaskDetail) {
    const previousActivityKey = [
      ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
      activityRefreshVersion.value,
    ];
    await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    activityRefreshVersion.value += 1;
  }
}

async function handleCompleteFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status !== 409 && problem.status !== 412) {
    completeProblem.value = problem;
    completeNotice.value = '';
    return;
  }

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previouslyDisplayed = currentSessionData(taskQuery.data.value);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentComplete(expected, currentTaskId, generation)) return;
  restoreTaskDetail(detailKey, expected, currentTaskId, previouslyDisplayed);
  pendingComplete.value = undefined;
  completeProblem.value = undefined;
  needsFreshCompleteConfirmation.value = true;
  awaitingFreshCompleteDetail.value = true;
  freshCompleteDetailFetchStarted = false;
  completeNotice.value = '任务信息已变化，已停止本次完成操作。正在刷新详情；检查最新状态后可再次确认。';
  refreshingCompleteDetail.value = true;
  let refreshed: Awaited<ReturnType<typeof taskQuery.refetch>> | undefined;
  try {
    refreshed = await taskQuery.refetch();
  } catch (refreshError) {
    if (!isCurrentComplete(expected, currentTaskId, generation)) return;
    restoreTaskDetail(detailKey, expected, currentTaskId, previouslyDisplayed);
    completeProblem.value = toDomainApiError(refreshError).problem;
    completeNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交完成命令。';
    return;
  } finally {
    if (isCurrentComplete(expected, currentTaskId, generation)) refreshingCompleteDetail.value = false;
  }
  if (!isCurrentComplete(expected, currentTaskId, generation)) return;
  if (refreshed?.isError) {
    restoreTaskDetail(detailKey, expected, currentTaskId, previouslyDisplayed);
    awaitingFreshCompleteDetail.value = true;
    completeProblem.value = toDomainApiError(refreshed.error).problem;
    completeNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交完成命令。';
    return;
  }
  allowFreshCompleteConfirmation();
}

function allowFreshCompleteConfirmation(preserveCompletedReceipt = false): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  awaitingFreshCompleteDetail.value = false;
  freshCompleteDetailFetchStarted = false;
  completeProblem.value = undefined;
  if (completedReceiptNeedsAuthoritativeDetail.value || preserveCompletedReceipt) {
    completedReceiptNeedsAuthoritativeDetail.value = false;
    completeNotice.value = `完成命令已确认，任务当前状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  completeNotice.value = '任务详情已刷新，请检查最新状态后再确认完成。';
}

function restoreTaskDetail(
  detailKey: readonly unknown[],
  expected: TaskReadSessionContext,
  currentTaskId: string,
  detail: ScopedRead<TaskDetailData> | undefined,
): void {
  if (detail !== undefined
    && detail.taskId === currentTaskId
    && detail.sessionEpoch === expected.sessionEpoch
    && detail.scopeFingerprint === expected.scopeFingerprint
    && detail.authzVersion === expected.authzVersion) {
    sessionRuntime.queryClient.setQueryData(detailKey, detail);
  }
}

async function handleStartFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status !== 409 && problem.status !== 412) {
    startProblem.value = problem;
    startNotice.value = '';
    return;
  }

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentStart(expected, currentTaskId, generation)) return;
  pendingStart.value = undefined;
  startProblem.value = undefined;
  needsFreshConfirmation.value = true;
  awaitingFreshDetail.value = true;
  freshDetailFetchStarted = false;
  startNotice.value = '任务信息已变化，已停止本次开始操作。正在刷新详情；检查最新状态后可再次确认。';
  refreshingStartDetail.value = true;
  let refreshed: Awaited<ReturnType<typeof taskQuery.refetch>> | undefined;
  try {
    refreshed = await taskQuery.refetch();
  } catch (refreshError) {
    if (!isCurrentStart(expected, currentTaskId, generation)) return;
    startProblem.value = toDomainApiError(refreshError).problem;
    startNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交开始命令。';
    return;
  } finally {
    if (isCurrentStart(expected, currentTaskId, generation)) refreshingStartDetail.value = false;
  }
  if (!isCurrentStart(expected, currentTaskId, generation)) return;
  if (refreshed?.isError) {
    awaitingFreshDetail.value = true;
    startProblem.value = toDomainApiError(refreshed.error).problem;
    startNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交开始命令。';
    return;
  }
  allowFreshConfirmation();
}

function allowFreshConfirmation(): void {
  if (currentSessionData(taskQuery.data.value) === undefined || taskQuery.error.value !== null) return;
  awaitingFreshDetail.value = false;
  freshDetailFetchStarted = false;
  startProblem.value = undefined;
  startNotice.value = '任务详情已刷新，请检查最新状态后再确认开始。';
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

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}
</script>

<template>
  <TaskDetailPage
    :state="state"
    :task="task"
    :dependencies="dependencies"
    :activities="activities"
    :activity-state="activityState"
    :show-start-action="startActionAvailable && !starting"
    :show-complete-action="completeActionAvailable && !completing"
    :start-enabled="canStartNormally || canConfirmStart"
    :complete-enabled="canCompleteNormally || canConfirmComplete"
    :confirm-start="showConfirmStart"
    :confirm-complete="showConfirmComplete"
    :start-note-required="startNoteRequired"
    :complete-note-required="completeNoteRequired"
    :start-note="startNote"
    :complete-note="completeNote"
    :can-recover-start="canRecoverStart"
    :can-recover-complete="canRecoverComplete"
    :starting="starting"
    :completing="completing"
    :start-problem="startProblem"
    :complete-problem="completeProblem"
    :start-notice="startNotice"
    :complete-notice="completeNotice"
    :can-retry-start-detail="canRetryStartDetail"
    :can-retry-complete-detail="canRetryCompleteDetail"
    :refreshing-start-detail="refreshingStartDetail"
    :refreshing-complete-detail="refreshingCompleteDetail"
    @start="startTask"
    @complete="completeTask"
    @update-start-note="startNote = $event"
    @update-complete-note="completeNote = $event"
    @recover-start="recoverStart"
    @recover-complete="recoverComplete"
    @retry-start-detail="retryStartDetail"
    @retry-complete-detail="retryCompleteDetail"
  />
</template>
