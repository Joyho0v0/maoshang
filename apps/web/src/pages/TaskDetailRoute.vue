<script lang="ts">
interface ReassignSessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
}

interface ReassignSessionRouteStateEntry {
  readonly sessionEpoch: number;
  readonly state: ReassignSessionRouteState;
}

const reassignSessionRouteStates = new WeakMap<object, Map<string, ReassignSessionRouteStateEntry>>();
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  ADMIN_API_KEY,
  adminReadQueryKey,
  adminReadSessionContext,
  sameAdminReadContext,
  type AdminApi,
} from '../core/admin-api';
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
import {
  pendingTaskCancelFromRuntime,
  TASK_CANCEL_API_KEY,
  type TaskCancelApi,
  type TaskCancelPendingResult,
  type TaskCancelResult,
} from '../core/task-cancel-api';
import {
  pendingTaskReopenFromRuntime,
  TASK_REOPEN_API_KEY,
  type TaskReopenApi,
  type TaskReopenPendingResult,
  type TaskReopenResult,
} from '../core/task-reopen-api';
import {
  pendingTaskReassignFromRuntime,
  TASK_REASSIGN_API_KEY,
  type TaskReassignApi,
  type TaskReassignPendingResult,
  type TaskReassignResult,
} from '../core/task-reassign-api';
import { PendingCommandFailedError, SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import type { ProblemDetails } from '../core/types';
import TaskDetailPage from './TaskDetailPage.vue';

const route = useRoute();
const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '');
const UNASSIGNED_ASSIGNEE = '__unassigned__';
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskReadApi(inject<TaskReadApi | undefined>(TASK_READ_API_KEY));
const startApi = inject<TaskStartApi | undefined>(TASK_START_API_KEY);
const completeApi = inject<TaskCompleteApi | undefined>(TASK_COMPLETE_API_KEY);
const cancelApi = inject<TaskCancelApi | undefined>(TASK_CANCEL_API_KEY);
const reopenApi = inject<TaskReopenApi | undefined>(TASK_REOPEN_API_KEY);
const reassignApi = inject<TaskReassignApi | undefined>(TASK_REASSIGN_API_KEY);
const adminApi = inject<AdminApi | undefined>(ADMIN_API_KEY);
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
let active = true;
let startGeneration = 0;
let completeGeneration = 0;
let cancelGeneration = 0;
let reopenGeneration = 0;
let reassignGeneration = 0;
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
const cancelling = shallowRef(false);
const pendingCancel = shallowRef<TaskCancelPendingResult | undefined>();
const cancelReason = shallowRef('');
const cancelProblem = shallowRef<ProblemDetails>();
const cancelNotice = shallowRef('');
const needsCancelConfirmation = shallowRef(false);
const cancelConfirmationContext = shallowRef<{ readonly taskId: string; readonly etag: string }>();
const awaitingFreshCancelDetail = shallowRef(false);
const cancelReceiptNeedsAuthoritativeDetail = shallowRef(false);
const refreshingCancelDetail = shallowRef(false);
const cancelDetailUnreadable = shallowRef(false);
let freshCancelDetailFetchStarted = false;
const reopening = shallowRef(false);
const pendingReopen = shallowRef<TaskReopenPendingResult | undefined>();
const reopenReason = shallowRef('');
const reopenProblem = shallowRef<ProblemDetails>();
const reopenNotice = shallowRef('');
const needsReopenConfirmation = shallowRef(false);
const reopenConfirmationContext = shallowRef<{ readonly taskId: string; readonly etag: string }>();
const awaitingFreshReopenDetail = shallowRef(false);
const reopenReceiptNeedsAuthoritativeDetail = shallowRef(false);
const refreshingReopenDetail = shallowRef(false);
const reopenDetailUnreadable = shallowRef(false);
let freshReopenDetailFetchStarted = false;
let freshReopenDetailDataUpdateCount = 0;
const reassigning = shallowRef(false);
const pendingReassign = shallowRef<TaskReassignPendingResult | undefined>();
const reassignAssignee = shallowRef('');
const reassignReason = shallowRef('');
const reassignProblem = shallowRef<ProblemDetails>();
const reassignNotice = shallowRef('');
const needsReassignConfirmation = shallowRef(false);
const reassignConfirmationContext = shallowRef<{
  readonly taskId: string;
  readonly etag: string;
  readonly assigneeUserId: string;
  readonly reason: string;
  readonly context: TaskReadSessionContext;
}>();
const awaitingFreshReassignDetail = shallowRef(false);
const reassignReceiptNeedsAuthoritativeDetail = shallowRef(false);
const refreshingReassignDetail = shallowRef(false);
const reassignDetailUnreadable = shallowRef(false);
const reassignCommandDenied = shallowRef(false);
const reassignResultUnknown = shallowRef(false);
let freshReassignDetailFetchStarted = false;
let freshReassignDetailDataUpdateCount = 0;
const activityRefreshVersion = shallowRef(0);
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  const nextContext = taskReadSessionContext(snapshot);
  sessionSnapshot.value = snapshot;
  if (sameReadContext(observedSessionContext, nextContext)) return;
  observedSessionContext = nextContext;
  resetStartState();
  resetCompleteState();
  resetCancelState();
  resetReopenState();
  resetReassignState();
});
onUnmounted(() => {
  active = false;
  startGeneration += 1;
  completeGeneration += 1;
  cancelGeneration += 1;
  reopenGeneration += 1;
  reassignGeneration += 1;
  unsubscribeSession();
});

pendingStart.value = findPendingStart(taskId.value);
pendingComplete.value = findPendingComplete(taskId.value);
pendingCancel.value = findPendingCancel(taskId.value);
pendingReopen.value = findPendingReopen(taskId.value);
resetReassignState();
watch(taskId, () => {
  resetStartState();
  resetCompleteState();
  resetCancelState();
  resetReopenState();
  resetReassignState();
});
const sessionContext = computed(() => taskReadSessionContext(sessionSnapshot.value));
const queryContext = computed<TaskReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});
const taskDetailQueryKey = computed(() => taskReadQueryKey('tasks:detail', taskId.value, queryContext.value));

const taskQuery = useQuery({
  queryKey: taskDetailQueryKey,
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
    && taskQuery.error.value === null
    && !cancelDetailUnreadable.value
    && !reopenDetailUnreadable.value
    && !reassignDetailUnreadable.value),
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
  if (awaitingFreshCancelDetail.value) {
    if (isFetching) {
      freshCancelDetailFetchStarted = true;
    } else if (freshCancelDetailFetchStarted) {
      freshCancelDetailFetchStarted = false;
      allowFreshCancelConfirmation(cancelReceiptNeedsAuthoritativeDetail.value);
    }
  } else {
    freshCancelDetailFetchStarted = false;
  }
  if (isFetching) {
    freshReopenDetailFetchStarted = true;
    freshReopenDetailDataUpdateCount = sessionRuntime.queryClient.getQueryState(taskDetailQueryKey.value)?.dataUpdateCount ?? 0;
  } else if (freshReopenDetailFetchStarted) {
    freshReopenDetailFetchStarted = false;
    const fetchedDataUpdateCount = sessionRuntime.queryClient.getQueryState(taskDetailQueryKey.value)?.dataUpdateCount ?? 0;
    const completedSuccessfully = fetchedDataUpdateCount > freshReopenDetailDataUpdateCount;
    freshReopenDetailDataUpdateCount = fetchedDataUpdateCount;
    if (completedSuccessfully && taskQuery.error.value === null && currentSessionData(taskQuery.data.value) !== undefined) {
      if (awaitingFreshReopenDetail.value) {
        allowFreshReopenConfirmation(reopenReceiptNeedsAuthoritativeDetail.value);
      } else if (reopenDetailUnreadable.value) {
        reopenDetailUnreadable.value = false;
        if (reopenProblem.value?.status === 403 || reopenProblem.value?.status === 404) {
          reopenProblem.value = undefined;
        }
      }
    }
  }
  if (isFetching) {
    freshReassignDetailFetchStarted = true;
    freshReassignDetailDataUpdateCount = sessionRuntime.queryClient.getQueryState(taskDetailQueryKey.value)?.dataUpdateCount ?? 0;
  } else if (freshReassignDetailFetchStarted) {
    freshReassignDetailFetchStarted = false;
    const fetchedDataUpdateCount = sessionRuntime.queryClient.getQueryState(taskDetailQueryKey.value)?.dataUpdateCount ?? 0;
    const completedSuccessfully = fetchedDataUpdateCount > freshReassignDetailDataUpdateCount;
    freshReassignDetailDataUpdateCount = fetchedDataUpdateCount;
    if (completedSuccessfully && taskQuery.error.value === null && currentSessionData(taskQuery.data.value) !== undefined) {
      const wasUnreadable = reassignDetailUnreadable.value;
      reassignDetailUnreadable.value = false;
      if (wasUnreadable) {
        const context = sessionContext.value;
        if (context !== undefined) saveReassignSessionRouteState(taskId.value, context, { detailIsolated: false });
      }
      if (awaitingFreshReassignDetail.value) {
        allowFreshReassignDetail();
      } else if (wasUnreadable) {
        reassignProblem.value = undefined;
        reassignNotice.value = reassignResultUnknown.value
          ? '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交。'
          : reassignCommandDenied.value
            ? '改派操作被拒绝；改派操作不可用，已停用本会话中的改派入口。'
            : '任务详情已重新读取，当前权限范围内的数据已恢复。';
        activityRefreshVersion.value += 1;
      }
    }
  }
}, { flush: 'sync' });

watch(() => taskQuery.error.value, (error) => {
  if (error === null) return;
  const status = toDomainApiError(error).problem.status;
  if (status !== 403 && status !== 404) return;
  const wasUnreadable = reopenDetailUnreadable.value;
  reopenDetailUnreadable.value = true;
  if (reassigning.value || pendingReassign.value !== undefined
    || awaitingFreshReassignDetail.value || reassignReceiptNeedsAuthoritativeDetail.value
    || reassignResultUnknown.value) {
    reassignDetailUnreadable.value = true;
    const context = sessionContext.value;
    if (context !== undefined) saveReassignSessionRouteState(taskId.value, context, { detailIsolated: true });
  }
  if (!wasUnreadable) activityRefreshVersion.value += 1;
}, { flush: 'sync' });

watch(() => taskQuery.data.value, (data) => {
  if (!reassignDetailUnreadable.value || taskQuery.error.value !== null || currentSessionData(data) === undefined) return;
  const updateCount = sessionRuntime.queryClient.getQueryState(taskDetailQueryKey.value)?.dataUpdateCount ?? 0;
  if (updateCount <= freshReassignDetailDataUpdateCount) return;
  freshReassignDetailDataUpdateCount = updateCount;
  const wasWaiting = awaitingFreshReassignDetail.value || reassignDetailUnreadable.value;
  reassignDetailUnreadable.value = false;
  const context = sessionContext.value;
  if (context === undefined) return;
  saveReassignSessionRouteState(taskId.value, context, { detailIsolated: false });
  if (awaitingFreshReassignDetail.value) {
    allowFreshReassignDetail();
    return;
  }
  reassignProblem.value = undefined;
  reassignNotice.value = reassignResultUnknown.value
    ? '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交。'
    : reassignCommandDenied.value
      ? '改派操作被拒绝；改派操作不可用，已停用本会话中的改派入口。'
      : '任务详情已重新读取，当前权限范围内的数据已恢复。';
  if (wasWaiting) activityRefreshVersion.value += 1;
}, { flush: 'sync' });

const state = computed<DomainPageState>(() => {
  if (taskId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if ((reopenDetailUnreadable.value || reassignDetailUnreadable.value) && taskQuery.error.value === null) return 'loading';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return taskForCurrentSession.value === undefined ? 'empty' : 'ready';
});

const task = computed(() => state.value === 'ready' ? taskForCurrentSession.value?.data.task ?? null : null);
const taskEtag = computed(() => taskForCurrentSession.value?.data.etag);
const hasReassignPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.reassign') === true);
const taskCanReassign = computed(() => task.value !== null
  && task.value.status !== 'COMPLETED'
  && task.value.status !== 'CANCELLED'
  && task.value.capabilities.includes('task.reassign')
);
const assigneeListContext = computed(() => adminReadSessionContext(sessionSnapshot.value, 'user.list'));
const assigneeCandidatesQuery = useQuery({
  queryKey: computed(() => adminReadQueryKey('listOrganizationUsersV2', assigneeListContext.value)),
  enabled: computed(() => adminApi !== undefined
    && reassignApi !== undefined
    && hasReassignPermission.value
    && assigneeListContext.value !== undefined
    && taskCanReassign.value
    && isStrongTaskEtag(taskEtag.value)),
  queryFn: async () => {
    const requestedContext = assigneeListContext.value;
    if (adminApi === undefined || requestedContext === undefined) throw new SessionEpochChangedError();
    const data = await adminApi.listOrganizationUsers(requestedContext);
    if (!sameAdminReadContext(requestedContext, assigneeListContext.value)) throw new SessionEpochChangedError();
    return { context: requestedContext, data };
  },
});
const assigneeCandidates = computed(() => {
  if (assigneeCandidatesQuery.isError.value) return [];
  const result = assigneeCandidatesQuery.data.value;
  const context = assigneeListContext.value;
  return result !== undefined
    && sameAdminReadContext(result.context, context)
    ? result.data.data.filter((user) => user.status === 'ACTIVE' && user.organizationId === context?.organizationId)
    : [];
});
watch(() => assigneeCandidatesQuery.isError.value, (isError) => {
  if (!isError) return;
  const confirmation = reassignConfirmationContext.value;
  if (reassignAssignee.value !== UNASSIGNED_ASSIGNEE) reassignAssignee.value = '';
  if (confirmation?.assigneeUserId !== UNASSIGNED_ASSIGNEE) {
    needsReassignConfirmation.value = false;
    reassignConfirmationContext.value = undefined;
  }
  reassignNotice.value = reassignResultUnknown.value
    ? '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交。'
    : '负责人名单读取失败，已清除旧负责人选择；只能取消分配或稍后重试。';
}, { flush: 'sync' });
const assigneeCandidateOptions = computed(() => assigneeCandidates.value.map((candidate) => ({
  id: candidate.id,
  label: candidate.displayName,
})));
const reassignCandidateNotice = computed(() => {
  if (reassignResultUnknown.value) return '';
  if (!taskCanReassign.value) return '';
  if (assigneeListContext.value === undefined) return '当前身份无权读取负责人名单，只能取消分配。';
  if (assigneeCandidatesQuery.isError.value) return '负责人名单读取失败，只能取消分配或稍后重试。';
  if (assigneeCandidatesQuery.isSuccess.value && assigneeCandidates.value.length === 0) return '当前没有可选负责人，只能取消分配。';
  return '';
});
const reassignActionAvailable = computed(() => reassignApi !== undefined
  && hasReassignPermission.value
  && taskCanReassign.value
  && isStrongTaskEtag(taskEtag.value)
  && pendingReassign.value === undefined
  && !awaitingFreshReassignDetail.value
  && !reassignResultUnknown.value
  && !reassignReceiptNeedsAuthoritativeDetail.value
  && !reassignCommandDenied.value);
const canReassignFromForm = computed(() => reassignActionAvailable.value
  && reassignReason.value.trim().length > 0
  && reassignReason.value.trim().length <= 2048
  && (reassignAssignee.value === UNASSIGNED_ASSIGNEE
    || assigneeCandidates.value.some((candidate) => candidate.id === reassignAssignee.value)));
const canReassign = computed(() => canReassignFromForm.value && !reassigning.value);
const showConfirmReassign = computed(() => reassignActionAvailable.value && needsReassignConfirmation.value);
const canRecoverReassign = computed(() => reassignApi !== undefined
  && hasReassignPermission.value
  && pendingReassign.value !== undefined
  && !reassigning.value);
const canRetryReassignDetail = computed(() => awaitingFreshReassignDetail.value
  && !refreshingReassignDetail.value
  && !taskQuery.isFetching.value);
watch(() => [taskId.value, taskEtag.value, taskQuery.error.value] as const, ([currentTaskId, currentEtag, error]) => {
  const confirmation = cancelConfirmationContext.value;
  if (needsCancelConfirmation.value && confirmation !== undefined
    && !(error === null && confirmation.taskId === currentTaskId && confirmation.etag === currentEtag)) {
    needsCancelConfirmation.value = false;
    cancelConfirmationContext.value = undefined;
    cancelNotice.value = '任务详情已更新，请检查最新信息后重新确认取消。';
  }
  const reopenConfirmation = reopenConfirmationContext.value;
  if (needsReopenConfirmation.value && reopenConfirmation !== undefined
    && !(error === null && reopenConfirmation.taskId === currentTaskId && reopenConfirmation.etag === currentEtag)) {
    needsReopenConfirmation.value = false;
    reopenConfirmationContext.value = undefined;
    reopenNotice.value = '任务详情已更新，请检查最新信息后重新确认重开。';
  }
  const reassignConfirmation = reassignConfirmationContext.value;
  if (needsReassignConfirmation.value && reassignConfirmation !== undefined
    && !(error === null
      && reassignConfirmation.taskId === currentTaskId
      && reassignConfirmation.etag === currentEtag
      && sameReadContext(reassignConfirmation.context, sessionContext.value))) {
    needsReassignConfirmation.value = false;
    reassignConfirmationContext.value = undefined;
    reassignNotice.value = '任务详情或会话已更新，请检查最新信息后重新确认改派。';
  }
}, { flush: 'sync' });
const dependencies = computed(() => task.value?.dependencies ?? []);
const activities = computed(() => !cancelDetailUnreadable.value && activityQuery.error.value === null
  && !reopenDetailUnreadable.value
  && !reassignDetailUnreadable.value
  ? activityForCurrentSession.value?.data.data ?? []
  : []);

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

const cancelTransition = computed(() => task.value?.allowedTransitions.find((transition) => transition.action === 'CANCEL'
  && transition.operationId === 'cancelTaskV2'
  && transition.targetStatus === 'CANCELLED'));
const taskCanCancel = computed(() => task.value !== null
  && task.value.capabilities.includes('task.cancel')
  && cancelTransition.value !== undefined
  && !cancelTransition.value.requirements.note
  && !cancelTransition.value.requirements.evidence);
const hasCancelPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.cancel') === true);
const cancelActionAvailable = computed(() => cancelApi !== undefined
  && hasCancelPermission.value
  && taskCanCancel.value
  && isStrongTaskEtag(taskEtag.value)
  && pendingCancel.value === undefined
  && !awaitingFreshCancelDetail.value
  && !cancelReceiptNeedsAuthoritativeDetail.value);
const canCancel = computed(() => cancelActionAvailable.value
  && !cancelling.value
  && cancelReason.value.trim().length > 0
  && cancelReason.value.trim().length <= 2048);
const showConfirmCancel = computed(() => cancelActionAvailable.value && needsCancelConfirmation.value);
const canRecoverCancel = computed(() => cancelApi !== undefined
  && hasCancelPermission.value
  && pendingCancel.value !== undefined
  && !cancelling.value);
const canRetryCancelDetail = computed(() => awaitingFreshCancelDetail.value
  && !refreshingCancelDetail.value
  && !taskQuery.isFetching.value);

const reopenTransition = computed(() => task.value?.allowedTransitions.find((transition) => transition.action === 'REOPEN'
  && transition.operationId === 'reopenTaskV2'
  && transition.targetStatus === 'TODO'));
const taskCanReopen = computed(() => task.value !== null
  && task.value.capabilities.includes('task.reopen')
  && reopenTransition.value !== undefined
  && !reopenTransition.value.requirements.note
  && !reopenTransition.value.requirements.evidence);
const hasReopenPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.reopen') === true);
const reopenActionAvailable = computed(() => reopenApi !== undefined
  && hasReopenPermission.value
  && taskCanReopen.value
  && isStrongTaskEtag(taskEtag.value)
  && pendingReopen.value === undefined
  && !awaitingFreshReopenDetail.value
  && !reopenReceiptNeedsAuthoritativeDetail.value);
const canReopen = computed(() => reopenActionAvailable.value
  && !reopening.value
  && reopenReason.value.trim().length > 0
  && reopenReason.value.trim().length <= 2048);
const showConfirmReopen = computed(() => reopenActionAvailable.value && needsReopenConfirmation.value);
const canRecoverReopen = computed(() => reopenApi !== undefined
  && hasReopenPermission.value
  && pendingReopen.value !== undefined
  && !reopening.value);
const canRetryReopenDetail = computed(() => awaitingFreshReopenDetail.value
  && !refreshingReopenDetail.value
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

function resetCancelState(): void {
  cancelGeneration += 1;
  cancelling.value = false;
  pendingCancel.value = findPendingCancel(taskId.value);
  cancelReason.value = '';
  cancelProblem.value = undefined;
  cancelNotice.value = '';
  needsCancelConfirmation.value = false;
  cancelConfirmationContext.value = undefined;
  awaitingFreshCancelDetail.value = false;
  cancelReceiptNeedsAuthoritativeDetail.value = false;
  cancelDetailUnreadable.value = false;
  freshCancelDetailFetchStarted = false;
  refreshingCancelDetail.value = false;
}

function resetReopenState(): void {
  reopenGeneration += 1;
  reopening.value = false;
  pendingReopen.value = findPendingReopen(taskId.value);
  reopenReason.value = '';
  reopenProblem.value = undefined;
  reopenNotice.value = '';
  needsReopenConfirmation.value = false;
  reopenConfirmationContext.value = undefined;
  awaitingFreshReopenDetail.value = false;
  reopenReceiptNeedsAuthoritativeDetail.value = false;
  refreshingReopenDetail.value = false;
  reopenDetailUnreadable.value = false;
  freshReopenDetailFetchStarted = false;
  freshReopenDetailDataUpdateCount = 0;
}

function resetReassignState(): void {
  reassignGeneration += 1;
  reassigning.value = false;
  pendingReassign.value = findPendingReassign(taskId.value);
  reassignAssignee.value = '';
  reassignReason.value = '';
  reassignProblem.value = undefined;
  reassignNotice.value = '';
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
  awaitingFreshReassignDetail.value = false;
  reassignReceiptNeedsAuthoritativeDetail.value = false;
  refreshingReassignDetail.value = false;
  reassignDetailUnreadable.value = false;
  reassignCommandDenied.value = false;
  reassignResultUnknown.value = false;
  freshReassignDetailFetchStarted = false;
  freshReassignDetailDataUpdateCount = 0;
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  pendingReassign.value = findPendingReassign(taskId.value);
  if (context === undefined) return;
  freshReassignDetailDataUpdateCount = sessionRuntime.queryClient.getQueryState(
    taskReadQueryKey('tasks:detail', taskId.value, context),
  )?.dataUpdateCount ?? 0;
  const saved = reassignSessionRouteState(taskId.value, context);
  reassignCommandDenied.value = saved.commandDenied;
  reassignResultUnknown.value = saved.resultUnknown || pendingReassign.value?.state === 'RESULT_UNKNOWN';
  reassignDetailUnreadable.value = saved.detailIsolated;
  awaitingFreshReassignDetail.value = saved.detailIsolated;
  if (reassignResultUnknown.value) {
    saveReassignSessionRouteState(taskId.value, context, { resultUnknown: true });
    reassignNotice.value = '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交。';
  } else if (reassignCommandDenied.value) {
    reassignNotice.value = '改派操作被拒绝；改派操作不可用，已停用本会话中的改派入口。';
  }
}

function reassignSessionRouteStateKey(currentTaskId: string): string {
  return JSON.stringify(['tasks:reassign-route-state', currentTaskId]);
}

function reassignSessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
): ReassignSessionRouteState {
  const states = reassignSessionRouteStateStore();
  for (const [key, entry] of states) {
    if (entry.sessionEpoch !== context.sessionEpoch) states.delete(key);
  }
  const entry = states.get(reassignSessionRouteStateKey(currentTaskId));
  return entry?.sessionEpoch === context.sessionEpoch
    ? entry.state
    : { commandDenied: false, resultUnknown: false, detailIsolated: false };
}

function saveReassignSessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
  patch: Partial<ReassignSessionRouteState>,
): void {
  if (!isCurrentSession(context)) return;
  const states = reassignSessionRouteStateStore();
  const key = reassignSessionRouteStateKey(currentTaskId);
  const previous = reassignSessionRouteState(currentTaskId, context);
  states.set(key, { sessionEpoch: context.sessionEpoch, state: { ...previous, ...patch } });
}

function reassignSessionRouteStateStore(): Map<string, ReassignSessionRouteStateEntry> {
  let states = reassignSessionRouteStates.get(sessionRuntime.queryClient);
  if (states === undefined) {
    states = new Map();
    reassignSessionRouteStates.set(sessionRuntime.queryClient, states);
  }
  return states;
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

function findPendingCancel(currentTaskId: string): TaskCancelPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'cancelTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/cancel`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskCancelFromRuntime(command, sessionRuntime, currentTaskId);
}

function findPendingReopen(currentTaskId: string): TaskReopenPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'reopenTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/reopen`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskReopenFromRuntime(command, sessionRuntime, currentTaskId);
}

function findPendingReassign(currentTaskId: string): TaskReassignPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'reassignTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/reassign`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskReassignFromRuntime(command, sessionRuntime, currentTaskId);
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

function isCurrentCancel(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === cancelGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

function isCurrentReopen(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === reopenGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

function isCurrentReassign(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === reassignGeneration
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

function updateCancelReason(value: string): void {
  cancelReason.value = value;
  needsCancelConfirmation.value = false;
  cancelConfirmationContext.value = undefined;
}

async function cancelTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  if (!cancelActionAvailable.value || cancelApi === undefined || expected === undefined
    || !isStrongTaskEtag(currentEtag) || cancelReason.value.trim().length === 0
    || cancelReason.value.trim().length > 2048) return;
  if (!needsCancelConfirmation.value) {
    cancelConfirmationContext.value = { taskId: currentTaskId, etag: currentEtag };
    needsCancelConfirmation.value = true;
    cancelNotice.value = '请确认取消此任务。';
    return;
  }
  const confirmation = cancelConfirmationContext.value;
  if (confirmation === undefined || confirmation.taskId !== currentTaskId || confirmation.etag !== currentEtag) {
    needsCancelConfirmation.value = false;
    cancelConfirmationContext.value = undefined;
    cancelNotice.value = '任务详情版本已变化，请检查最新信息并重新确认取消。';
    return;
  }

  const generation = cancelGeneration;
  cancelling.value = true;
  cancelProblem.value = undefined;
  cancelNotice.value = '';
  needsCancelConfirmation.value = false;
  cancelConfirmationContext.value = undefined;
  awaitingFreshCancelDetail.value = false;
  freshCancelDetailFetchStarted = false;
  try {
    const result = await cancelApi.cancelTask(currentTaskId, confirmation.etag, { reason: cancelReason.value.trim() });
    await applyCancelResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentCancel(expected, currentTaskId, generation)) return;
    await handleCancelFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentCancel(expected, currentTaskId, generation)) cancelling.value = false;
  }
}

function updateReopenReason(value: string): void {
  reopenReason.value = value;
  needsReopenConfirmation.value = false;
  reopenConfirmationContext.value = undefined;
}

function updateReassignAssignee(value: string): void {
  reassignAssignee.value = value;
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
}

function updateReassignReason(value: string): void {
  reassignReason.value = value;
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
}

async function reassignTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  if (!canReassign.value || reassignApi === undefined || expected === undefined || !isStrongTaskEtag(currentEtag)) return;
  if (!needsReassignConfirmation.value) {
    reassignConfirmationContext.value = {
      taskId: currentTaskId,
      etag: currentEtag,
      assigneeUserId: reassignAssignee.value,
      reason: reassignReason.value.trim(),
      context: expected,
    };
    needsReassignConfirmation.value = true;
    reassignNotice.value = '请核对负责人和原因后确认改派。';
    return;
  }
  const confirmation = reassignConfirmationContext.value;
  if (confirmation === undefined
    || confirmation.taskId !== currentTaskId
    || confirmation.etag !== currentEtag
    || confirmation.assigneeUserId !== reassignAssignee.value
    || confirmation.reason !== reassignReason.value.trim()
    || !sameReadContext(confirmation.context, expected)) {
    needsReassignConfirmation.value = false;
    reassignConfirmationContext.value = undefined;
    reassignNotice.value = '任务、会话或负责人信息已变化，请检查后重新确认改派。';
    return;
  }

  const generation = reassignGeneration;
  reassigning.value = true;
  reassignProblem.value = undefined;
  reassignNotice.value = '';
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
  try {
    const result = await reassignApi.reassignTask(currentTaskId, confirmation.etag, {
      assigneeUserId: confirmation.assigneeUserId === UNASSIGNED_ASSIGNEE ? null : confirmation.assigneeUserId,
      reason: confirmation.reason,
    });
    await applyReassignResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    await handleReassignFailure(error, expected, currentTaskId, generation, 'submit');
  } finally {
    if (isCurrentReassign(expected, currentTaskId, generation)) reassigning.value = false;
  }
}

async function reopenTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  if (!reopenActionAvailable.value || reopenApi === undefined || expected === undefined
    || !isStrongTaskEtag(currentEtag) || reopenReason.value.trim().length === 0
    || reopenReason.value.trim().length > 2048) return;
  if (!needsReopenConfirmation.value) {
    reopenConfirmationContext.value = { taskId: currentTaskId, etag: currentEtag };
    needsReopenConfirmation.value = true;
    reopenNotice.value = '请确认重开此任务。';
    return;
  }
  const confirmation = reopenConfirmationContext.value;
  if (confirmation === undefined || confirmation.taskId !== currentTaskId || confirmation.etag !== currentEtag) {
    needsReopenConfirmation.value = false;
    reopenConfirmationContext.value = undefined;
    reopenNotice.value = '任务详情版本已变化，请检查最新信息并重新确认重开。';
    return;
  }

  const generation = reopenGeneration;
  reopening.value = true;
  reopenProblem.value = undefined;
  reopenNotice.value = '';
  needsReopenConfirmation.value = false;
  reopenConfirmationContext.value = undefined;
  awaitingFreshReopenDetail.value = false;
  try {
    const result = await reopenApi.reopenTask(currentTaskId, confirmation.etag, { reason: reopenReason.value.trim() });
    await applyReopenResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    await handleReopenFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentReopen(expected, currentTaskId, generation)) reopening.value = false;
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

async function recoverCancel(): Promise<void> {
  const pending = pendingCancel.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || cancelling.value) return;
  const generation = cancelGeneration;
  cancelling.value = true;
  cancelProblem.value = undefined;
  cancelNotice.value = '';
  try {
    const result = await pending.recover();
    await applyCancelResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentCancel(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingCancel.value = undefined;
    await handleCancelFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentCancel(expected, currentTaskId, generation)) cancelling.value = false;
  }
}

async function recoverReopen(): Promise<void> {
  const pending = pendingReopen.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || reopening.value) return;
  const generation = reopenGeneration;
  reopening.value = true;
  reopenProblem.value = undefined;
  reopenNotice.value = '';
  try {
    const result = await pending.recover();
    await applyReopenResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingReopen.value = undefined;
    await handleReopenFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentReopen(expected, currentTaskId, generation)) reopening.value = false;
  }
}

async function recoverReassign(): Promise<void> {
  const pending = pendingReassign.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || reassigning.value) return;
  const generation = reassignGeneration;
  reassigning.value = true;
  reassignProblem.value = undefined;
  reassignNotice.value = '';
  try {
    const result = await pending.recover();
    await applyReassignResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) {
      pendingReassign.value = undefined;
      reassignResultUnknown.value = false;
      saveReassignSessionRouteState(currentTaskId, expected, { resultUnknown: false });
    }
    await handleReassignFailure(error, expected, currentTaskId, generation, 'recovery');
  } finally {
    if (isCurrentReassign(expected, currentTaskId, generation)) reassigning.value = false;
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

async function retryCancelDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshCancelDetail.value || expected === undefined || refreshingCancelDetail.value || taskQuery.isFetching.value) return;
  const generation = cancelGeneration;
  const previous = currentSessionData(taskQuery.data.value);
  const isConfirmedReceipt = cancelReceiptNeedsAuthoritativeDetail.value;
  refreshingCancelDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentCancel(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleCancelDetailReadFailure(
        refreshed.error,
        taskReadQueryKey('tasks:detail', currentTaskId, expected),
        expected,
        currentTaskId,
        previous,
      );
      cancelProblem.value = toDomainApiError(refreshed.error).problem;
      cancelNotice.value = cancelReceiptNeedsAuthoritativeDetail.value
        ? '取消命令已确认，最新任务详情读取失败；刷新成功前不会再次提交取消命令。'
        : '最新任务详情读取失败，刷新成功前不会再次提交取消命令。';
      return;
    }
    allowFreshCancelConfirmation(isConfirmedReceipt);
  } catch (error) {
    if (!isCurrentCancel(expected, currentTaskId, generation)) return;
    handleCancelDetailReadFailure(
      error,
      taskReadQueryKey('tasks:detail', currentTaskId, expected),
      expected,
      currentTaskId,
      previous,
    );
    cancelProblem.value = toDomainApiError(error).problem;
    cancelNotice.value = cancelReceiptNeedsAuthoritativeDetail.value
      ? '取消命令已确认，最新任务详情读取失败；刷新成功前不会再次提交取消命令。'
      : '最新任务详情读取失败，刷新成功前不会再次提交取消命令。';
  } finally {
    if (isCurrentCancel(expected, currentTaskId, generation)) refreshingCancelDetail.value = false;
  }
}

async function retryReopenDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshReopenDetail.value || expected === undefined || refreshingReopenDetail.value || taskQuery.isFetching.value) return;
  const generation = reopenGeneration;
  const previous = currentSessionData(taskQuery.data.value);
  const isConfirmedReceipt = reopenReceiptNeedsAuthoritativeDetail.value;
  refreshingReopenDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleReopenDetailReadFailure(
        refreshed.error,
        taskReadQueryKey('tasks:detail', currentTaskId, expected),
        expected,
        currentTaskId,
        previous,
      );
      reopenProblem.value = toDomainApiError(refreshed.error).problem;
      reopenNotice.value = reopenReceiptNeedsAuthoritativeDetail.value
        ? '重开命令已确认，最新任务详情读取失败；刷新成功前不会再次提交重开命令。'
        : '最新任务详情读取失败，刷新成功前不会再次提交重开命令。';
      return;
    }
    allowFreshReopenConfirmation(isConfirmedReceipt);
  } catch (error) {
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    handleReopenDetailReadFailure(
      error,
      taskReadQueryKey('tasks:detail', currentTaskId, expected),
      expected,
      currentTaskId,
      previous,
    );
    reopenProblem.value = toDomainApiError(error).problem;
    reopenNotice.value = reopenReceiptNeedsAuthoritativeDetail.value
      ? '重开命令已确认，最新任务详情读取失败；刷新成功前不会再次提交重开命令。'
      : '最新任务详情读取失败，刷新成功前不会再次提交重开命令。';
  } finally {
    if (isCurrentReopen(expected, currentTaskId, generation)) refreshingReopenDetail.value = false;
  }
}

async function retryReassignDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshReassignDetail.value || expected === undefined || refreshingReassignDetail.value || taskQuery.isFetching.value) return;
  const generation = reassignGeneration;
  refreshingReassignDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleReassignDetailReadFailure(refreshed.error);
      reassignProblem.value = toDomainApiError(refreshed.error).problem;
      reassignNotice.value = reassignReceiptNeedsAuthoritativeDetail.value
        ? '改派命令已确认，当前身份无法读取最新详情；成功重试前会继续隐藏旧数据。'
        : '最新任务详情读取失败；成功重试前不会再次提交改派命令。';
      return;
    }
    allowFreshReassignDetail();
  } catch (error) {
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    handleReassignDetailReadFailure(error);
    reassignProblem.value = toDomainApiError(error).problem;
    reassignNotice.value = reassignReceiptNeedsAuthoritativeDetail.value
      ? '改派命令已确认，当前身份无法读取最新详情；成功重试前会继续隐藏旧数据。'
      : '最新任务详情读取失败；成功重试前不会再次提交改派命令。';
  } finally {
    if (isCurrentReassign(expected, currentTaskId, generation)) refreshingReassignDetail.value = false;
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

async function applyCancelResult(
  result: TaskCancelResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  cancelProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingCancel.value = result;
    cancelNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '取消结果尚未确认，请查询原命令状态。'
      : '取消命令已受理，正在等待服务端结果。';
    return;
  }

  pendingCancel.value = undefined;
  cancelReason.value = '';
  needsCancelConfirmation.value = false;
  cancelConfirmationContext.value = undefined;
  awaitingFreshCancelDetail.value = false;
  freshCancelDetailFetchStarted = false;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previous = currentSessionData(taskQuery.data.value);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  const cachedTask = currentSessionData(sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey));
  const detailToRestore = result.kind === 'resource'
    ? cachedTask !== undefined && cachedTask.data.task.version > result.data.version
      ? cachedTask
      : {
        taskId: currentTaskId,
        data: { task: result.data, ...(result.etag === undefined ? {} : { etag: result.etag }) },
        ...expected,
      }
    : cachedTask ?? previous;
  if (detailToRestore !== undefined) sessionRuntime.queryClient.setQueryData(detailKey, detailToRestore);

  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  const requiresAuthoritativeDetail = result.kind === 'succeeded-receipt' || canReadTaskDetail;
  cancelReceiptNeedsAuthoritativeDetail.value = requiresAuthoritativeDetail;
  if (canReadTaskDetail) {
    awaitingFreshCancelDetail.value = true;
    cancelNotice.value = '取消命令已确认，正在刷新任务信息。';
  } else if (result.kind === 'succeeded-receipt') {
    cancelNotice.value = '取消命令已确认。';
  } else {
    cancelReceiptNeedsAuthoritativeDetail.value = false;
    cancelNotice.value = `取消命令已确认，任务当前状态为 ${result.data.status}。`;
  }

  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'cancelTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
    dependentTaskIds: { kind: 'unknown' },
  });
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  if (detailToRestore !== undefined) sessionRuntime.queryClient.setQueryData(detailKey, detailToRestore);

  if (canReadTaskDetail) {
    const wasAwaitingReceipt = cancelReceiptNeedsAuthoritativeDetail.value;
    const detailAfterMutation = result.kind === 'resource' ? detailToRestore : previous;
    refreshingCancelDetail.value = true;
    try {
      const refreshed = await taskQuery.refetch();
      if (!isCurrentCancel(expected, currentTaskId, generation)) return;
      if (refreshed.isError) {
        handleCancelDetailReadFailure(
          refreshed.error,
          detailKey,
          expected,
          currentTaskId,
          detailAfterMutation,
        );
        cancelProblem.value = toDomainApiError(refreshed.error).problem;
        cancelNotice.value = '取消命令已确认，最新任务详情读取失败；刷新成功前不会再次提交取消命令。';
      } else {
        allowFreshCancelConfirmation(wasAwaitingReceipt);
      }
    } catch (error) {
      if (!isCurrentCancel(expected, currentTaskId, generation)) return;
      handleCancelDetailReadFailure(error, detailKey, expected, currentTaskId, detailAfterMutation);
      cancelProblem.value = toDomainApiError(error).problem;
      cancelNotice.value = '取消命令已确认，最新任务详情读取失败；刷新成功前不会再次提交取消命令。';
    } finally {
      if (isCurrentCancel(expected, currentTaskId, generation)) refreshingCancelDetail.value = false;
    }
  }

  const previousActivityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value,
  ];
  await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  activityRefreshVersion.value += 1;
}

async function applyReopenResult(
  result: TaskReopenResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentReopen(expected, currentTaskId, generation)) return;
  reopenProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingReopen.value = result;
    reopenNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '重开结果尚未确认，请查询原命令状态。'
      : '重开命令已受理，正在等待服务端结果。';
    return;
  }

  pendingReopen.value = undefined;
  reopenReason.value = '';
  needsReopenConfirmation.value = false;
  reopenConfirmationContext.value = undefined;
  awaitingFreshReopenDetail.value = false;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previous = currentSessionData(taskQuery.data.value);
  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentReopen(expected, currentTaskId, generation)) return;
  const wasDetailUnreadable = reopenDetailUnreadable.value;
  const cachedTask = currentSessionData(sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey));
  const detailToRestore = wasDetailUnreadable ? undefined : result.kind === 'resource'
    ? cachedTask !== undefined && cachedTask.data.task.version > result.data.version
      ? cachedTask
      : {
        taskId: currentTaskId,
        data: { task: result.data, ...(result.etag === undefined ? {} : { etag: result.etag }) },
        ...expected,
      }
    : cachedTask ?? previous;
  if (detailToRestore !== undefined) sessionRuntime.queryClient.setQueryData(detailKey, detailToRestore);

  reopenReceiptNeedsAuthoritativeDetail.value = result.kind === 'succeeded-receipt' || canReadTaskDetail;
  reopenDetailUnreadable.value = wasDetailUnreadable || (result.kind === 'succeeded-receipt' && canReadTaskDetail);
  if (canReadTaskDetail) {
    awaitingFreshReopenDetail.value = true;
    reopenNotice.value = '重开命令已确认，正在刷新任务信息。';
  } else if (result.kind === 'succeeded-receipt') {
    reopenNotice.value = '重开命令已确认。';
  } else {
    reopenReceiptNeedsAuthoritativeDetail.value = false;
    reopenNotice.value = `重开命令已确认，任务当前状态为 ${result.data.status}。`;
  }

  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'reopenTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
    dependentTaskIds: { kind: 'unknown' },
  });
  if (!isCurrentReopen(expected, currentTaskId, generation)) return;
  if (detailToRestore !== undefined) sessionRuntime.queryClient.setQueryData(detailKey, detailToRestore);

  if (canReadTaskDetail) {
    const wasAwaitingReceipt = reopenReceiptNeedsAuthoritativeDetail.value;
    const detailAfterMutation = result.kind === 'resource' ? detailToRestore : previous;
    refreshingReopenDetail.value = true;
    try {
      const refreshed = await taskQuery.refetch();
      if (!isCurrentReopen(expected, currentTaskId, generation)) return;
      if (refreshed.isError) {
        handleReopenDetailReadFailure(refreshed.error, detailKey, expected, currentTaskId, detailAfterMutation);
        reopenProblem.value = toDomainApiError(refreshed.error).problem;
        reopenNotice.value = '重开命令已确认，最新任务详情读取失败；刷新成功前不会再次提交重开命令。';
      } else {
        allowFreshReopenConfirmation(wasAwaitingReceipt);
      }
    } catch (error) {
      if (!isCurrentReopen(expected, currentTaskId, generation)) return;
      handleReopenDetailReadFailure(error, detailKey, expected, currentTaskId, detailAfterMutation);
      reopenProblem.value = toDomainApiError(error).problem;
      reopenNotice.value = '重开命令已确认，最新任务详情读取失败；刷新成功前不会再次提交重开命令。';
    } finally {
      if (isCurrentReopen(expected, currentTaskId, generation)) refreshingReopenDetail.value = false;
    }
  }

  if (canReadTaskDetail) {
    const previousActivityKey = [
      ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
      activityRefreshVersion.value,
    ];
    await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    activityRefreshVersion.value += 1;
  }
}

async function applyReassignResult(
  result: TaskReassignResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  reassignProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingReassign.value = result;
    reassignResultUnknown.value = reassignResultUnknown.value || result.state === 'RESULT_UNKNOWN';
    if (reassignResultUnknown.value) {
      const context = sessionContext.value;
      if (context !== undefined) saveReassignSessionRouteState(currentTaskId, context, { resultUnknown: true });
    }
    reassignNotice.value = reassignResultUnknown.value
      ? '改派结果尚未确认，请查询原命令状态。'
      : '改派命令已受理，正在等待服务端结果。';
    return;
  }

  pendingReassign.value = undefined;
  reassignResultUnknown.value = false;
  saveReassignSessionRouteState(currentTaskId, expected, { resultUnknown: false });
  reassignAssignee.value = '';
  reassignReason.value = '';
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previousActivityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value,
  ];
  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  reassignReceiptNeedsAuthoritativeDetail.value = true;
  awaitingFreshReassignDetail.value = canReadTaskDetail;
  reassignDetailUnreadable.value = canReadTaskDetail;
  reassignNotice.value = result.kind === 'resource'
    ? `改派命令已确认，服务端返回任务状态 ${result.data.status}，正在刷新当前权限范围内的详情。`
    : '改派命令已确认，正在刷新当前权限范围内的详情。';

  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'reassignTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
  });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;

  if (canReadTaskDetail) {
    refreshingReassignDetail.value = true;
    try {
      const refreshed = await taskQuery.refetch();
      if (!isCurrentReassign(expected, currentTaskId, generation)) return;
      if (refreshed.isError) {
        handleReassignDetailReadFailure(refreshed.error);
        reassignProblem.value = toDomainApiError(refreshed.error).problem;
        reassignNotice.value = '改派命令已确认，最新任务详情读取失败；成功重试前会继续隐藏旧数据。';
      } else {
        allowFreshReassignDetail();
      }
    } catch (error) {
      if (!isCurrentReassign(expected, currentTaskId, generation)) return;
      handleReassignDetailReadFailure(error);
      reassignProblem.value = toDomainApiError(error).problem;
      reassignNotice.value = '改派命令已确认，最新任务详情读取失败；成功重试前会继续隐藏旧数据。';
    } finally {
      if (isCurrentReassign(expected, currentTaskId, generation)) refreshingReassignDetail.value = false;
    }
  } else {
    awaitingFreshReassignDetail.value = false;
    reassignDetailUnreadable.value = true;
  }
}

async function handleReopenFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status !== 409 && problem.status !== 412) {
    reopenProblem.value = problem;
    reopenNotice.value = '';
    return;
  }

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previouslyDisplayed = currentSessionData(taskQuery.data.value);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentReopen(expected, currentTaskId, generation)) return;
  if (!reopenDetailUnreadable.value) restoreTaskDetail(detailKey, expected, currentTaskId, previouslyDisplayed);
  pendingReopen.value = undefined;
  reopenProblem.value = undefined;
  needsReopenConfirmation.value = false;
  reopenConfirmationContext.value = undefined;
  awaitingFreshReopenDetail.value = true;
  reopenNotice.value = '任务信息已变化，已停止本次重开操作。正在刷新详情；检查最新状态后可再次确认。';
  refreshingReopenDetail.value = true;
  let refreshed: Awaited<ReturnType<typeof taskQuery.refetch>> | undefined;
  try {
    refreshed = await taskQuery.refetch();
  } catch (refreshError) {
    if (!isCurrentReopen(expected, currentTaskId, generation)) return;
    handleReopenDetailReadFailure(refreshError, detailKey, expected, currentTaskId, previouslyDisplayed);
    reopenProblem.value = toDomainApiError(refreshError).problem;
    reopenNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交重开命令。';
    return;
  } finally {
    if (isCurrentReopen(expected, currentTaskId, generation)) refreshingReopenDetail.value = false;
  }
  if (!isCurrentReopen(expected, currentTaskId, generation)) return;
  if (refreshed?.isError) {
    handleReopenDetailReadFailure(refreshed.error, detailKey, expected, currentTaskId, previouslyDisplayed);
    awaitingFreshReopenDetail.value = true;
    reopenProblem.value = toDomainApiError(refreshed.error).problem;
    reopenNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交重开命令。';
    return;
  }
  allowFreshReopenConfirmation();
}

async function handleReassignFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  source: 'submit' | 'recovery',
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status !== 409 && problem.status !== 412) {
    if (problem.status === 403 || problem.status === 404) {
      if (source === 'submit' && problem.status === 403) {
        reassignCommandDenied.value = true;
        saveReassignSessionRouteState(currentTaskId, expected, { commandDenied: true });
      }
      if (source === 'recovery' && problem.status === 404 && !(error instanceof PendingCommandFailedError)) {
        reassignResultUnknown.value = true;
        saveReassignSessionRouteState(currentTaskId, expected, { resultUnknown: true });
      }
      await refreshReassignAfterAccessFailure(problem, expected, currentTaskId, generation, source);
      return;
    }
    reassignProblem.value = problem;
    reassignNotice.value = '';
    return;
  }

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  pendingReassign.value = undefined;
  reassignDetailUnreadable.value = true;
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
  awaitingFreshReassignDetail.value = true;
  reassignProblem.value = undefined;
  reassignNotice.value = '任务信息已变化，已停止本次改派。正在刷新详情；检查负责人和原因后再确认。';
  refreshingReassignDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleReassignDetailReadFailure(refreshed.error);
      reassignProblem.value = toDomainApiError(refreshed.error).problem;
      reassignNotice.value = '最新任务详情读取失败；成功重试前不会再次提交改派命令。';
      return;
    }
    allowFreshReassignDetail();
  } catch (refreshError) {
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    handleReassignDetailReadFailure(refreshError);
    reassignProblem.value = toDomainApiError(refreshError).problem;
    reassignNotice.value = '最新任务详情读取失败；成功重试前不会再次提交改派命令。';
  } finally {
    if (isCurrentReassign(expected, currentTaskId, generation)) refreshingReassignDetail.value = false;
  }
}

async function refreshReassignAfterAccessFailure(
  problem: ProblemDetails,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  source: 'submit' | 'recovery',
): Promise<void> {
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const activityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value,
  ];
  reassignDetailUnreadable.value = true;
  awaitingFreshReassignDetail.value = true;
  needsReassignConfirmation.value = false;
  reassignConfirmationContext.value = undefined;
  reassignAssignee.value = '';
  saveReassignSessionRouteState(currentTaskId, expected, { detailIsolated: true });
  reassignProblem.value = problem;
  reassignNotice.value = source === 'recovery'
    ? problem.status === 404
      ? '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交，任务详情重新获权前继续隐藏旧数据。'
      : '改派结果查询未获授权；保留原命令键和本会话恢复关联，请在当前权限下重试查询。'
    : problem.status === 403
      ? '改派操作被拒绝，已停用本会话中的改派入口，正在按当前权限重读任务详情。'
      : '改派任务不可见，正在按当前权限重读任务详情。';
  activityRefreshVersion.value += 1;
  refreshingReassignDetail.value = true;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: activityKey, exact: true }, { revert: false });
  if (!isCurrentReassign(expected, currentTaskId, generation)) return;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleReassignDetailReadFailure(refreshed.error);
      reassignProblem.value = toDomainApiError(refreshed.error).problem;
      reassignNotice.value = source === 'recovery' && problem.status === 404
        ? '无法确认改派结果。原命令键已保留，任务详情读取仍失败；请勿重新提交，成功读取前继续隐藏旧数据。'
        : source === 'recovery'
          ? '改派命令结果仍待确认，最新任务详情读取失败；成功重试前会继续隐藏旧数据。'
        : '最新任务详情读取失败；成功重试前会继续隐藏旧数据。';
      return;
    }
    allowFreshReassignDetail();
  } catch (refreshError) {
    if (!isCurrentReassign(expected, currentTaskId, generation)) return;
    handleReassignDetailReadFailure(refreshError);
    reassignProblem.value = toDomainApiError(refreshError).problem;
    reassignNotice.value = source === 'recovery' && problem.status === 404
      ? '无法确认改派结果。原命令键已保留，任务详情读取仍失败；请勿重新提交，成功读取前继续隐藏旧数据。'
      : source === 'recovery'
        ? '改派命令结果仍待确认，最新任务详情读取失败；成功重试前会继续隐藏旧数据。'
      : '最新任务详情读取失败；成功重试前会继续隐藏旧数据。';
  } finally {
    if (isCurrentReassign(expected, currentTaskId, generation)) refreshingReassignDetail.value = false;
  }
}

function allowFreshReassignDetail(): void {
  if (!awaitingFreshReassignDetail.value && !reassignDetailUnreadable.value
    && !reassignReceiptNeedsAuthoritativeDetail.value) return;
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  const wasWaiting = awaitingFreshReassignDetail.value || reassignDetailUnreadable.value;
  const hadReceipt = reassignReceiptNeedsAuthoritativeDetail.value;
  reassignDetailUnreadable.value = false;
  awaitingFreshReassignDetail.value = false;
  reassignReceiptNeedsAuthoritativeDetail.value = false;
  const currentContext = sessionContext.value;
  if (currentContext !== undefined) saveReassignSessionRouteState(latestDetail.taskId, currentContext, { detailIsolated: false });
  reassignProblem.value = undefined;
  if (wasWaiting) activityRefreshVersion.value += 1;
  if (reassignResultUnknown.value) {
    reassignNotice.value = '无法确认改派结果。原命令键和本会话恢复关联已保留；请勿重新提交。';
    return;
  }
  if (hadReceipt) {
    reassignNotice.value = `改派命令已确认，当前任务状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  if (reassignCommandDenied.value) {
    reassignNotice.value = '改派操作被拒绝；改派操作不可用，已停用本会话中的改派入口。';
    return;
  }
  if (!reassignActionAvailable.value || !isStrongTaskEtag(latestDetail.data.etag)) {
    needsReassignConfirmation.value = false;
    reassignConfirmationContext.value = undefined;
    reassignNotice.value = `任务详情已刷新，当前状态为 ${latestDetail.data.task.status}，改派操作不可用。`;
    return;
  }
  if (!canReassignFromForm.value) {
    needsReassignConfirmation.value = false;
    reassignConfirmationContext.value = undefined;
    reassignNotice.value = '任务详情已刷新，请重新选择授权名单中的负责人并检查原因。';
    return;
  }
  const context = sessionContext.value;
  if (context === undefined) return;
  reassignConfirmationContext.value = {
    taskId: latestDetail.taskId,
    etag: latestDetail.data.etag,
    assigneeUserId: reassignAssignee.value,
    reason: reassignReason.value.trim(),
    context,
  };
  needsReassignConfirmation.value = true;
  reassignNotice.value = '任务详情已刷新，请核对负责人和原因后重新确认改派。';
}

function allowFreshReopenConfirmation(preserveReopenReceipt = false): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  reopenDetailUnreadable.value = false;
  awaitingFreshReopenDetail.value = false;
  reopenProblem.value = undefined;
  if (reopenReceiptNeedsAuthoritativeDetail.value || preserveReopenReceipt) {
    reopenReceiptNeedsAuthoritativeDetail.value = false;
    reopenNotice.value = `重开命令已确认，任务当前状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  if (!reopenActionAvailable.value) {
    needsReopenConfirmation.value = false;
    reopenConfirmationContext.value = undefined;
    reopenNotice.value = `任务详情已刷新，当前状态为 ${latestDetail.data.task.status}，重开操作不可用。`;
    return;
  }
  const currentEtag = latestDetail.data.etag;
  if (!isStrongTaskEtag(currentEtag)) {
    needsReopenConfirmation.value = false;
    reopenConfirmationContext.value = undefined;
    reopenNotice.value = '最新任务详情缺少有效版本信息，暂时不能确认重开。';
    return;
  }
  reopenConfirmationContext.value = { taskId: latestDetail.taskId, etag: currentEtag };
  needsReopenConfirmation.value = true;
  reopenNotice.value = '任务详情已刷新，请检查最新状态后再确认重开。';
}

async function handleCancelFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status !== 409 && problem.status !== 412) {
    needsCancelConfirmation.value = false;
    cancelConfirmationContext.value = undefined;
    cancelProblem.value = problem;
    cancelNotice.value = '';
    return;
  }

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previouslyDisplayed = currentSessionData(taskQuery.data.value);
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  restoreTaskDetail(detailKey, expected, currentTaskId, previouslyDisplayed);
  pendingCancel.value = undefined;
  cancelProblem.value = undefined;
  needsCancelConfirmation.value = false;
  cancelConfirmationContext.value = undefined;
  awaitingFreshCancelDetail.value = true;
  freshCancelDetailFetchStarted = false;
  cancelNotice.value = '任务信息已变化，已停止本次取消操作。正在刷新详情；检查最新状态后可再次确认。';
  refreshingCancelDetail.value = true;
  let refreshed: Awaited<ReturnType<typeof taskQuery.refetch>> | undefined;
  try {
    refreshed = await taskQuery.refetch();
  } catch (refreshError) {
    if (!isCurrentCancel(expected, currentTaskId, generation)) return;
    handleCancelDetailReadFailure(refreshError, detailKey, expected, currentTaskId, previouslyDisplayed);
    cancelProblem.value = toDomainApiError(refreshError).problem;
    cancelNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交取消命令。';
    return;
  } finally {
    if (isCurrentCancel(expected, currentTaskId, generation)) refreshingCancelDetail.value = false;
  }
  if (!isCurrentCancel(expected, currentTaskId, generation)) return;
  if (refreshed?.isError) {
    handleCancelDetailReadFailure(refreshed.error, detailKey, expected, currentTaskId, previouslyDisplayed);
    awaitingFreshCancelDetail.value = true;
    cancelProblem.value = toDomainApiError(refreshed.error).problem;
    cancelNotice.value = '最新任务详情读取失败，刷新成功前不会再次提交取消命令。';
    return;
  }
  allowFreshCancelConfirmation();
}

function allowFreshCancelConfirmation(preserveCancelReceipt = false): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  cancelDetailUnreadable.value = false;
  awaitingFreshCancelDetail.value = false;
  freshCancelDetailFetchStarted = false;
  cancelProblem.value = undefined;
  if (cancelReceiptNeedsAuthoritativeDetail.value || preserveCancelReceipt) {
    cancelReceiptNeedsAuthoritativeDetail.value = false;
    cancelNotice.value = `取消命令已确认，任务当前状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  if (!cancelActionAvailable.value) {
    needsCancelConfirmation.value = false;
    cancelConfirmationContext.value = undefined;
    cancelNotice.value = `任务详情已刷新，当前状态为 ${latestDetail.data.task.status}，取消操作不可用。`;
    return;
  }
  const currentEtag = latestDetail.data.etag;
  if (!isStrongTaskEtag(currentEtag)) {
    needsCancelConfirmation.value = false;
    cancelConfirmationContext.value = undefined;
    cancelNotice.value = '最新任务详情缺少有效版本信息，暂时不能确认取消。';
    return;
  }
  cancelConfirmationContext.value = { taskId: latestDetail.taskId, etag: currentEtag };
  needsCancelConfirmation.value = true;
  cancelNotice.value = '任务详情已刷新，请检查最新状态后再确认取消。';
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

function handleCancelDetailReadFailure(
  error: unknown,
  detailKey: readonly unknown[],
  expected: TaskReadSessionContext,
  currentTaskId: string,
  fallback: ScopedRead<TaskDetailData> | undefined,
): void {
  const status = toDomainApiError(error).problem.status;
  if (cancelDetailUnreadable.value) return;
  if (status === 403 || status === 404) {
    cancelDetailUnreadable.value = true;
    activityRefreshVersion.value += 1;
    return;
  }
  restoreTaskDetail(detailKey, expected, currentTaskId, fallback);
}

function handleReopenDetailReadFailure(
  error: unknown,
  detailKey: readonly unknown[],
  expected: TaskReadSessionContext,
  currentTaskId: string,
  fallback: ScopedRead<TaskDetailData> | undefined,
): void {
  const status = toDomainApiError(error).problem.status;
  if (reopenDetailUnreadable.value) return;
  if (status === 403 || status === 404) {
    reopenDetailUnreadable.value = true;
    activityRefreshVersion.value += 1;
    return;
  }
  restoreTaskDetail(detailKey, expected, currentTaskId, fallback);
}

function handleReassignDetailReadFailure(error: unknown): void {
  const status = toDomainApiError(error).problem.status;
  const alreadyUnreadable = reassignDetailUnreadable.value;
  reassignDetailUnreadable.value = true;
  const context = sessionContext.value;
  if (context !== undefined) saveReassignSessionRouteState(taskId.value, context, { detailIsolated: true });
  if (!alreadyUnreadable && (status === 403 || status === 404)) activityRefreshVersion.value += 1;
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
    :show-cancel-action="cancelActionAvailable && !cancelling"
    :show-reopen-action="reopenActionAvailable && !reopening"
    :show-reassign-action="reassignActionAvailable && !reassigning"
    :start-enabled="canStartNormally || canConfirmStart"
    :complete-enabled="canCompleteNormally || canConfirmComplete"
    :cancel-enabled="canCancel"
    :reopen-enabled="canReopen"
    :reassign-enabled="canReassign"
    :confirm-start="showConfirmStart"
    :confirm-complete="showConfirmComplete"
    :confirm-cancel="showConfirmCancel"
    :confirm-reopen="showConfirmReopen"
    :confirm-reassign="showConfirmReassign"
    :start-note-required="startNoteRequired"
    :complete-note-required="completeNoteRequired"
    :start-note="startNote"
    :complete-note="completeNote"
    :cancel-reason="cancelReason"
    :reopen-reason="reopenReason"
    :reassign-assignee="reassignAssignee"
    :reassign-candidates="assigneeCandidateOptions"
    :reassign-reason="reassignReason"
    :reassign-candidate-notice="reassignCandidateNotice"
    :can-recover-start="canRecoverStart"
    :can-recover-complete="canRecoverComplete"
    :can-recover-cancel="canRecoverCancel"
    :can-recover-reopen="canRecoverReopen"
    :can-recover-reassign="canRecoverReassign"
    :starting="starting"
    :completing="completing"
    :cancelling="cancelling"
    :reopening="reopening"
    :reassigning="reassigning"
    :start-problem="startProblem"
    :complete-problem="completeProblem"
    :cancel-problem="cancelProblem"
    :reopen-problem="reopenProblem"
    :reassign-problem="reassignProblem"
    :start-notice="startNotice"
    :complete-notice="completeNotice"
    :cancel-notice="cancelNotice"
    :reopen-notice="reopenNotice"
    :reassign-notice="reassignNotice"
    :can-retry-start-detail="canRetryStartDetail"
    :can-retry-complete-detail="canRetryCompleteDetail"
    :can-retry-cancel-detail="canRetryCancelDetail"
    :can-retry-reopen-detail="canRetryReopenDetail"
    :can-retry-reassign-detail="canRetryReassignDetail"
    :refreshing-start-detail="refreshingStartDetail"
    :refreshing-complete-detail="refreshingCompleteDetail"
    :refreshing-cancel-detail="refreshingCancelDetail"
    :refreshing-reopen-detail="refreshingReopenDetail"
    :refreshing-reassign-detail="refreshingReassignDetail"
    @start="startTask"
    @complete="completeTask"
    @cancel="cancelTask"
    @reopen="reopenTask"
    @reassign="reassignTask"
    @update-start-note="startNote = $event"
    @update-complete-note="completeNote = $event"
    @update-cancel-reason="updateCancelReason"
    @update-reopen-reason="updateReopenReason"
    @update-reassign-assignee="updateReassignAssignee"
    @update-reassign-reason="updateReassignReason"
    @recover-start="recoverStart"
    @recover-complete="recoverComplete"
    @recover-cancel="recoverCancel"
    @recover-reopen="recoverReopen"
    @recover-reassign="recoverReassign"
    @retry-start-detail="retryStartDetail"
    @retry-complete-detail="retryCompleteDetail"
    @retry-cancel-detail="retryCancelDetail"
    @retry-reopen-detail="retryReopenDetail"
    @retry-reassign-detail="retryReassignDetail"
  />
</template>
