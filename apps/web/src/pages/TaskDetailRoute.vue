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

interface UpdateSessionRouteState {
  readonly commandDenied: boolean;
  readonly detailIsolated: boolean;
}

interface UpdateSessionRouteStateEntry {
  readonly sessionEpoch: number;
  readonly state: UpdateSessionRouteState;
}

const updateSessionRouteStates = new WeakMap<object, Map<string, UpdateSessionRouteStateEntry>>();

interface DependencySessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
  readonly candidateGeneration: number;
  readonly visibleDependencyIds: readonly string[];
}

interface DependencySessionRouteStateEntry {
  readonly sessionEpoch: number;
  readonly state: DependencySessionRouteState;
}

const dependencySessionRouteStates = new WeakMap<object, Map<string, DependencySessionRouteStateEntry>>();

interface CommentSessionRouteState {
  readonly commandDenied: boolean;
  readonly resultUnknown: boolean;
  readonly detailIsolated: boolean;
  readonly receiptConfirmed: boolean;
  readonly commentsIsolated: boolean;
  readonly lateResult?: unknown;
  readonly lateDetachResult?: unknown;
  readonly detachReceiptConfirmed?: boolean;
}

interface CommentSessionRouteStateEntry {
  readonly sessionEpoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
  readonly state: CommentSessionRouteState;
}

const commentSessionRouteStates = new WeakMap<object, Map<string, CommentSessionRouteStateEntry>>();

function commentLateResultSignalKey(
  taskId: string,
  sessionEpoch: number,
  scopeFingerprint: string,
  authzVersion: number,
): readonly unknown[] {
  return ['tasks:comment-late-result', taskId, sessionEpoch, scopeFingerprint, authzVersion];
}
</script>

<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, shallowRef, watch } from 'vue';
import { useInfiniteQuery, useQuery } from '@tanstack/vue-query';
import { useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import {
  ADMIN_API_KEY,
  adminReadQueryKey,
  adminReadSessionContext,
  sameAdminReadContext,
  type AdminApi,
} from '../core/admin-api';
import { applyStage9MutationEffects, stage9QueryKey } from '../core/stage9-cache';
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
import {
  pendingTaskUpdateFromRuntime,
  TASK_UPDATE_API_KEY,
  type TaskUpdateApi,
  type TaskUpdatePendingResult,
  type TaskUpdateRequest,
  type TaskUpdateResult,
} from '../core/task-update-api';
import {
  pendingTaskDependencyFromRuntime,
  TASK_DEPENDENCY_API_KEY,
  type TaskDependencyApi,
  type TaskDependencyPendingResult,
  type TaskDependencyResult,
} from '../core/task-dependency-api';
import {
  pendingTaskCommentFromRuntime,
  pendingTaskCommentDetachFromRuntime,
  TASK_COMMENT_API_KEY,
  type TaskCommentApi,
  type TaskCommentDetachPendingResult,
  type TaskCommentDetachResult,
  type TaskCommentPendingResult,
  type TaskCommentPageV2,
  type TaskCommentResult,
  type TaskCommentV2,
} from '../core/task-comment-api';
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
const updateApi = inject<TaskUpdateApi | undefined>(TASK_UPDATE_API_KEY);
const dependencyApi = inject<TaskDependencyApi | undefined>(TASK_DEPENDENCY_API_KEY);
const commentApi = inject<TaskCommentApi | undefined>(TASK_COMMENT_API_KEY);
const adminApi = inject<AdminApi | undefined>(ADMIN_API_KEY);
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
let active = true;
let startGeneration = 0;
let completeGeneration = 0;
let cancelGeneration = 0;
let reopenGeneration = 0;
let reassignGeneration = 0;
let updateGeneration = 0;
let dependencyGeneration = 0;
let commentGeneration = 0;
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
const updating = shallowRef(false);
const pendingUpdate = shallowRef<TaskUpdatePendingResult | undefined>();
const updateEditing = shallowRef(false);
const updateTitle = shallowRef('');
const updateDescription = shallowRef('');
const updatePriority = shallowRef<NonNullable<TaskUpdateRequest['priority']> | ''>('');
const updateDueAt = shallowRef('');
const updateProgress = shallowRef('');
const editedUpdateFields = shallowRef<ReadonlySet<keyof TaskUpdateRequest>>(new Set());
const updateDraftBaseline = shallowRef<TaskUpdateDraft>();
const updateProblem = shallowRef<ProblemDetails>();
const updateNotice = shallowRef('');
const changingDependency = shallowRef(false);
const pendingDependency = shallowRef<TaskDependencyPendingResult | undefined>();
const dependencyAddTarget = shallowRef('');
const dependencyRemoveTarget = shallowRef<{ readonly id: string; readonly label: string }>();
const dependencyRemoveReason = shallowRef('');
const dependencyProblem = shallowRef<ProblemDetails>();
const dependencyNotice = shallowRef('');
const dependencyCandidateGeneration = shallowRef(0);
const needsDependencyAddConfirmation = shallowRef(false);
const needsDependencyRemoveConfirmation = shallowRef(false);
const dependencyConfirmationContext = shallowRef<{
  readonly operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2';
  readonly taskId: string;
  readonly dependsOnTaskId: string;
  readonly etag: string;
  readonly reason: string;
  readonly context: TaskReadSessionContext;
}>();
const awaitingFreshDependencyDetail = shallowRef(false);
const dependencyRefreshNeedsConfirmation = shallowRef(false);
const dependencyReceiptConfirmed = shallowRef(false);
const refreshingDependencyDetail = shallowRef(false);
const dependencyDetailUnreadable = shallowRef(false);
const dependencyCommandDenied = shallowRef(false);
const dependencyResultUnknown = shallowRef(false);
const pendingComment = shallowRef<TaskCommentPendingResult | undefined>();
const pendingCommentDetach = shallowRef<TaskCommentDetachPendingResult | undefined>();
const commentDraft = shallowRef('');
const commentAttachmentFileIdsDraft = shallowRef('');
const commentProblem = shallowRef<ProblemDetails>();
const commentNotice = shallowRef('');
const commentReadNotice = shallowRef('');
const commentReadProblem = shallowRef<ProblemDetails>();
const commentNeedsConfirmation = shallowRef(false);
const commentConfirmationContext = shallowRef<{
  readonly taskId: string;
  readonly etag: string;
  readonly body: string;
  readonly fileIds: readonly string[];
  readonly context: TaskReadSessionContext;
}>();
const publishingComment = shallowRef(false);
const awaitingFreshCommentDetail = shallowRef(false);
const refreshingCommentDetail = shallowRef(false);
const commentDetailUnreadable = shallowRef(false);
const commentCommandDenied = shallowRef(false);
const commentResultUnknown = shallowRef(false);
const commentReceiptConfirmed = shallowRef(false);
const commentDetachReceiptConfirmed = shallowRef(false);
const commentListUnreadable = shallowRef(false);
const commentAttachmentProjectionRefreshPending = shallowRef(false);
const hiddenCommentAttachmentFileIds = shallowRef<ReadonlySet<string>>(new Set());
const commentCursorResetPending = shallowRef(false);
const commentRouteGeneration = shallowRef(0);
const commentProjectionGeneration = shallowRef(0);
const commentRefreshVersion = shallowRef(0);
const commentRefreshReadState = shallowRef<{
  readonly taskId: string;
  readonly context: TaskReadSessionContext;
  readonly purpose: 'publish' | 'detach';
  commentsRead?: boolean;
  activityRead?: boolean;
}>();
const refreshingTaskActivity = shallowRef(false);
const detachCommentAttachmentTarget = shallowRef<{ readonly commentId: string; readonly fileId: string }>();
const detachCommentAttachmentReason = shallowRef('');
const confirmDetachCommentAttachment = shallowRef(false);
const detachCommentAttachmentConfirmationContext = shallowRef<{
  readonly taskId: string;
  readonly commentId: string;
  readonly fileId: string;
  readonly etag: string;
  readonly reason: string;
  readonly context: TaskReadSessionContext;
}>();
const detachingCommentAttachment = shallowRef(false);
const commentAttachmentProblem = shallowRef<ProblemDetails>();
const commentAttachmentNotice = shallowRef('');
const downloadingCommentAttachmentFileId = shallowRef('');
const commentReadWaiterCancels = new Set<() => void>();
const commentReadAttemptVersions = { comments: 0, activity: 0 };
const needsUpdateConfirmation = shallowRef(false);
const updateConfirmationContext = shallowRef<{
  readonly taskId: string;
  readonly etag: string;
  readonly patch: TaskUpdateRequest;
  readonly context: TaskReadSessionContext;
}>();
const awaitingFreshUpdateDetail = shallowRef(false);
const updateReceiptConfirmed = shallowRef(false);
const refreshingUpdateDetail = shallowRef(false);
const updateDetailUnreadable = shallowRef(false);
const updateCommandDenied = shallowRef(false);
const activityRefreshVersion = shallowRef(0);

type TaskUpdateDraft = {
  title: string;
  description: string;
  priority: NonNullable<TaskUpdateRequest['priority']> | '';
  dueAt: string;
  progress: string;
};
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
  resetUpdateState();
  resetDependencyState();
  resetCommentState();
});
onUnmounted(() => {
  active = false;
  startGeneration += 1;
  completeGeneration += 1;
  cancelGeneration += 1;
  reopenGeneration += 1;
  reassignGeneration += 1;
  updateGeneration += 1;
  commentGeneration += 1;
  cancelCommentReadWaiters();
  unsubscribeReassignDetailSuccess();
  unsubscribeUpdateDetailSuccess();
  unsubscribeDependencyDetailSuccess();
  unsubscribeCommentDetailSuccess();
  unsubscribeCurrentTaskCommentsSuccess();
  unsubscribeLateCommentResult();
  unsubscribeSession();
});

pendingStart.value = findPendingStart(taskId.value);
pendingComplete.value = findPendingComplete(taskId.value);
pendingCancel.value = findPendingCancel(taskId.value);
pendingReopen.value = findPendingReopen(taskId.value);
resetReassignState();
resetUpdateState();
resetDependencyState();
resetCommentState();
watch(taskId, () => {
  resetStartState();
  resetCompleteState();
  resetCancelState();
  resetReopenState();
  resetReassignState();
  resetUpdateState();
  resetDependencyState();
  resetCommentState();
  consumeLateCommentResult();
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
const taskListReadPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true);

const unsubscribeReassignDetailSuccess = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual === true) return;
  const currentQuery = sessionRuntime.queryClient.getQueryCache().find({ queryKey: taskDetailQueryKey.value, exact: true });
  if (event.query !== currentQuery) return;
  const latestDetail = currentSessionData(event.query.state.data as ScopedRead<TaskDetailData> | undefined);
  if (latestDetail === undefined || !isCurrentSession(latestDetail)) return;
  if (!reassignDetailUnreadable.value && !awaitingFreshReassignDetail.value
    && !reassignReceiptNeedsAuthoritativeDetail.value) return;
  allowFreshReassignDetail();
});
const unsubscribeUpdateDetailSuccess = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual === true) return;
  const currentQuery = sessionRuntime.queryClient.getQueryCache().find({ queryKey: taskDetailQueryKey.value, exact: true });
  if (event.query !== currentQuery) return;
  const latestDetail = currentSessionData(event.query.state.data as ScopedRead<TaskDetailData> | undefined);
  if (latestDetail === undefined || !isCurrentSession(latestDetail)) return;
  if (!updateDetailUnreadable.value && !awaitingFreshUpdateDetail.value) return;
  allowFreshUpdateDetail(false);
});

const unsubscribeCommentDetailSuccess = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success') return;
  const currentQuery = sessionRuntime.queryClient.getQueryCache().find({ queryKey: taskDetailQueryKey.value, exact: true });
  if (event.query !== currentQuery) return;
  const latestDetail = currentSessionData(event.query.state.data as ScopedRead<TaskDetailData> | undefined);
  if (latestDetail === undefined || !isCurrentSession(latestDetail)) return;
  if (!commentDetailUnreadable.value && !awaitingFreshCommentDetail.value) return;
  allowFreshCommentDetail();
});

const activityQueryEnabled = computed(() => taskId.value.length > 0
  && currentSessionData(taskQuery.data.value) !== undefined
  && taskQuery.error.value === null
  && !cancelDetailUnreadable.value
  && !reopenDetailUnreadable.value
  && !reassignDetailUnreadable.value
  && !updateDetailUnreadable.value
  && !dependencyDetailUnreadable.value
  && !commentDetailUnreadable.value);

const activityQuery = useQuery({
  queryKey: computed(() => [
    ...taskReadQueryKey('tasks:activity', taskId.value, queryContext.value),
    activityRefreshVersion.value,
  ]),
  queryFn: ({ queryKey }) => readForQueryKey('tasks:activity', queryKey, api.listTaskActivity),
  enabled: activityQueryEnabled,
});

const taskForCurrentSession = computed(() => currentSessionData(taskQuery.data.value));
const activityForCurrentSession = computed(() => currentSessionData(activityQuery.data.value));
const taskCommentPermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.comment') === true);
const taskCommentTaskCapability = computed(() => taskForCurrentSession.value?.data.task.capabilities.includes('task.comment') === true);
const taskCommentDetachTaskCapability = computed(() => taskForCurrentSession.value?.data.task.capabilities.includes('task.detachCommentAttachment') === true);
const commentAttachmentFileIds = computed(() => commentAttachmentFileIdsDraft.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean));
const commentAttachmentFileIdsValid = computed(() => commentAttachmentFileIds.value.length <= 20
  && new Set(commentAttachmentFileIds.value).size === commentAttachmentFileIds.value.length
  && commentAttachmentFileIds.value.every((value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)));
const taskCommentQueryKey = computed(() => [
  ...stage9QueryKey('tasks:comments', {
    operation: 'listTaskCommentsV2',
    resourceId: taskId.value,
    pageSize: 20,
    sort: '-createdAt,-id',
    scopeFingerprint: queryContext.value.scopeFingerprint,
    authzVersion: queryContext.value.authzVersion,
  }),
  queryContext.value.sessionEpoch,
  commentRouteGeneration.value,
  commentRefreshVersion.value,
]);
const taskCommentsQuery = useInfiniteQuery({
  queryKey: taskCommentQueryKey,
  initialPageParam: null as string | null,
  enabled: computed(() => commentApi !== undefined
    && taskListReadPermission.value
    && taskForCurrentSession.value !== undefined
    && taskQuery.error.value === null
    && !awaitingFreshCommentDetail.value
    && !commentDetailUnreadable.value),
  queryFn: async ({ pageParam }) => {
    const requestedTaskId = taskId.value;
    const requestedContext = sessionContext.value;
    const generation = commentGeneration;
    const routeGeneration = commentRouteGeneration.value;
    const projectionGeneration = commentProjectionGeneration.value;
    if (commentApi === undefined || !taskListReadPermission.value || requestedContext === undefined
      || !isCurrentSession(requestedContext) || awaitingFreshCommentDetail.value || commentDetailUnreadable.value) {
      throw new SessionEpochChangedError();
    }
    let data: TaskCommentPageV2;
    try {
      data = await commentApi.listTaskComments(requestedTaskId, {
        ...(pageParam === null ? {} : { cursor: pageParam }),
      });
    } catch (error) {
      if (!isCurrentComment(requestedContext, requestedTaskId, generation)
        || routeGeneration !== commentRouteGeneration.value
        || awaitingFreshCommentDetail.value
        || commentDetailUnreadable.value
        || projectionGeneration !== commentProjectionGeneration.value) {
        throw new SessionEpochChangedError();
      }
      throw error;
    }
    if (!isCurrentComment(requestedContext, requestedTaskId, generation)
      || awaitingFreshCommentDetail.value
      || commentDetailUnreadable.value
      || projectionGeneration !== commentProjectionGeneration.value) {
      throw new SessionEpochChangedError();
    }
    return {
      taskId: requestedTaskId,
      generation: routeGeneration,
      projectionGeneration,
      data,
      ...requestedContext,
    };
  },
  getNextPageParam: (lastPage) => lastPage.data.page.hasNext
    ? lastPage.data.page.nextCursor ?? undefined
    : undefined,
});
type TaskCommentPages = NonNullable<typeof taskCommentsQuery.data.value>['pages'];
function acceptCurrentTaskCommentRead(
  currentTaskId: string,
  expectedContext: TaskReadSessionContext,
  generation: number,
  routeGeneration: number,
  pages: TaskCommentPages | undefined,
): boolean {
  const currentContext = sessionContext.value;
  if (pages === undefined || pages.length === 0
    || !isCurrentComment(expectedContext, currentTaskId, generation)
    || currentTaskId !== taskId.value
    || routeGeneration !== commentRouteGeneration.value
    || awaitingFreshCommentDetail.value
    || !sameReadContext(expectedContext, currentContext)
    || pages.some((page) => page.taskId !== currentTaskId
      || page.generation !== routeGeneration
      || page.projectionGeneration !== commentProjectionGeneration.value
      || page.sessionEpoch !== expectedContext.sessionEpoch
      || page.scopeFingerprint !== expectedContext.scopeFingerprint
      || page.authzVersion !== expectedContext.authzVersion)) return false;

  const projectedAttachmentIds = new Set(pages.flatMap((page) => page.data.data.flatMap((comment) =>
    comment.attachments.map((attachment) => attachment.fileId))));
  if (hiddenCommentAttachmentFileIds.value.size > 0) {
    hiddenCommentAttachmentFileIds.value = new Set([...hiddenCommentAttachmentFileIds.value]
      .filter((fileId) => !projectedAttachmentIds.has(fileId)));
  }

  if (commentListUnreadable.value) {
    commentListUnreadable.value = false;
    saveCommentSessionRouteState(currentTaskId, expectedContext, { commentsIsolated: false });
  }
  if (commentAttachmentProjectionRefreshPending.value) {
    commentAttachmentProjectionRefreshPending.value = false;
    const target = detachCommentAttachmentTarget.value;
    const targetIsProjected = target !== undefined && pages.some((page) => page.data.data.some((comment) =>
      comment.id === target.commentId
        && comment.attachments.some((attachment) => attachment.fileId === target.fileId)));
    const detachCapabilityAvailable = taskForCurrentSession.value?.data.task.capabilities
      .includes('task.detachCommentAttachment') === true;
    if (!targetIsProjected || !detachCapabilityAvailable) {
      detachCommentAttachmentTarget.value = undefined;
      detachCommentAttachmentReason.value = '';
      confirmDetachCommentAttachment.value = false;
      detachCommentAttachmentConfirmationContext.value = undefined;
      commentAttachmentNotice.value = !detachCapabilityAvailable
        ? '任务已撤销附件解绑权限，已清除解绑草稿。'
        : '附件已不在当前评论投影中，已清除解绑草稿。';
    }
  }
  return true;
}
const unsubscribeCurrentTaskCommentsSuccess = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual === true
    || event.query.state.fetchMeta?.fetchMore !== undefined) return;
  const queryCache = sessionRuntime.queryClient.getQueryCache();
  const currentQuery = queryCache.find({ queryKey: taskCommentQueryKey.value, exact: true });
  if (event.query !== currentQuery) return;
  const expectedContext = sessionContext.value;
  const data = event.query.state.data as NonNullable<typeof taskCommentsQuery.data.value> | undefined;
  if (expectedContext === undefined || data === undefined) return;
  const accepted = acceptCurrentTaskCommentRead(
    taskId.value,
    expectedContext,
    commentGeneration,
    commentRouteGeneration.value,
    data.pages,
  );
  if (!accepted) return;
  commentReadProblem.value = undefined;
  commentReadNotice.value = '';
});
const unsubscribeLateCommentResult = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success') return;
  const context = sessionContext.value;
  if (context === undefined) return;
  const expectedQuery = sessionRuntime.queryClient.getQueryCache().find({
    queryKey: commentLateResultSignalKey(taskId.value, context.sessionEpoch, context.scopeFingerprint, context.authzVersion),
    exact: true,
  });
  if (event.query !== expectedQuery) return;
  consumeLateCommentResult();
});
consumeLateCommentResult();
const commentsReadable = computed(() => state.value === 'ready' && !commentDetailUnreadable.value);
const taskComments = computed<TaskCommentV2[]>(() => {
  if (!commentsReadable.value || commentListUnreadable.value || taskCommentsQuery.data.value === undefined) return [];
  const context = sessionContext.value;
  if (context === undefined) return [];
  const pages = taskCommentsQuery.data.value.pages;
  if (pages.some((page) => page.taskId !== taskId.value
    || page.generation !== commentRouteGeneration.value
    || page.projectionGeneration !== commentProjectionGeneration.value
    || page.sessionEpoch !== context.sessionEpoch
    || page.scopeFingerprint !== context.scopeFingerprint
    || page.authzVersion !== context.authzVersion)) return [];
  const unique = new Map<string, TaskCommentV2>();
  for (const page of pages) for (const item of page.data.data) unique.set(item.id, item);
  return [...unique.values()].map((comment) => {
    const attachments = comment.attachments.filter((attachment) => !hiddenCommentAttachmentFileIds.value.has(attachment.fileId));
    return attachments.length === comment.attachments.length ? comment : { ...comment, attachments };
  });
});
const taskCommentsHasNextPage = computed(() => taskCommentsQuery.hasNextPage.value);
const taskCommentsLoading = computed(() => taskCommentsQuery.isPending.value || taskCommentsQuery.isFetching.value);
const taskCommentsFetchingNextPage = computed(() => taskCommentsQuery.isFetchingNextPage.value);
const canRetryTaskComments = computed(() => (taskCommentsQuery.isError.value || commentListUnreadable.value)
  && !taskCommentCursorInvalid.value
  && !awaitingFreshCommentDetail.value
  && commentsReadable.value
  && !taskCommentsQuery.isFetching.value);
const canRetryTaskActivity = computed(() => activityQuery.isError.value && !activityQuery.isFetching.value);
const showCommentComposer = computed(() => commentsReadable.value
  && !commentListUnreadable.value
  && taskCommentPermission.value
  && taskCommentTaskCapability.value
  && !commentCommandDenied.value
  && !commentResultUnknown.value
  && pendingComment.value === undefined
  && !commentDetailUnreadable.value);
const canPublishTaskComment = computed(() => showCommentComposer.value
  && commentApi !== undefined
  && isStrongTaskEtag(taskEtag.value)
  && commentDraft.value.trim().length > 0
  && [...commentDraft.value].length <= 10_000
  && commentAttachmentFileIdsValid.value
  && !awaitingFreshCommentDetail.value
  && !publishingComment.value);
const canRecoverTaskComment = computed(() => pendingComment.value !== undefined
  && taskCommentPermission.value
  && !publishingComment.value);
const canDetachTaskCommentAttachments = computed(() => state.value === 'ready'
  && commentsReadable.value
  && taskCommentPermission.value
  && taskCommentTaskCapability.value
  && taskCommentDetachTaskCapability.value
  && isStrongTaskEtag(taskEtag.value)
  && !commentDetailUnreadable.value
  && !awaitingFreshCommentDetail.value
  && !commentAttachmentProjectionRefreshPending.value
  && pendingCommentDetach.value === undefined
  && !detachingCommentAttachment.value);
const canRecoverTaskCommentAttachmentDetach = computed(() => pendingCommentDetach.value !== undefined
  && taskCommentPermission.value
  && !detachingCommentAttachment.value);
const canRetryCommentDetail = computed(() => awaitingFreshCommentDetail.value
  && !refreshingCommentDetail.value
  && !taskQuery.isFetching.value);
const taskCommentCursorInvalid = computed(() => taskCommentsQuery.isFetchNextPageError.value
  && toDomainApiError(taskCommentsQuery.error.value).problem.status === 400);
watch(() => [taskCommentsQuery.error.value, taskCommentsQuery.isFetchNextPageError.value] as const, ([error, isNextPageError]) => {
  if (error === null || error === undefined) return;
  if (error instanceof SessionEpochChangedError) return;
  const problem = toDomainApiError(error).problem;
  if (problem.status === 400 && isNextPageError) {
    commentCursorResetPending.value = true;
    commentReadProblem.value = undefined;
    commentReadNotice.value = '评论游标已失效，请重新加载最新评论。';
    return;
  }
  commentReadProblem.value = problem;
  if (problem.status === 404) void isolateCommentDetail('评论读取时任务已不可见。');
  if (problem.status === 403) {
    commentListUnreadable.value = true;
    commentNeedsConfirmation.value = false;
    commentConfirmationContext.value = undefined;
    detachCommentAttachmentTarget.value = undefined;
    detachCommentAttachmentReason.value = '';
    confirmDetachCommentAttachment.value = false;
    detachCommentAttachmentConfirmationContext.value = undefined;
    saveCommentSessionRouteState(taskId.value, queryContext.value, { commentsIsolated: true });
  }
}, { flush: 'sync' });
watch(() => [taskCommentPermission.value, taskCommentTaskCapability.value], ([sessionAllowed, taskAllowed]) => {
  if (sessionAllowed && taskAllowed) return;
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  if (!taskAllowed && taskForCurrentSession.value !== undefined) commentDraft.value = '';
}, { flush: 'sync' });
watch(() => [taskCommentPermission.value, taskCommentDetachTaskCapability.value, taskForCurrentSession.value?.data.etag] as const,
  ([sessionAllowed, detachAllowed, etag], previous) => {
    if (!sessionAllowed || !detachAllowed || !isStrongTaskEtag(etag)) {
      detachCommentAttachmentTarget.value = undefined;
      detachCommentAttachmentReason.value = '';
      confirmDetachCommentAttachment.value = false;
      detachCommentAttachmentConfirmationContext.value = undefined;
      return;
    }
    if (previous !== undefined && previous[2] !== etag && detachCommentAttachmentTarget.value !== undefined) {
      confirmDetachCommentAttachment.value = false;
      detachCommentAttachmentConfirmationContext.value = undefined;
      commentAttachmentNotice.value = '任务版本已变化；请检查原附件和原因后重新确认。';
    }
  }, { flush: 'sync' });
const dependencyBasePermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.dependency') === true);
const dependencyAddPermission = dependencyBasePermission;
const dependencyRemovePermission = dependencyBasePermission;

const unsubscribeDependencyDetailSuccess = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual === true) return;
  const currentQuery = sessionRuntime.queryClient.getQueryCache().find({ queryKey: taskDetailQueryKey.value, exact: true });
  if (event.query !== currentQuery) return;
  const latestDetail = currentSessionData(event.query.state.data as ScopedRead<TaskDetailData> | undefined);
  if (latestDetail === undefined || !isCurrentSession(latestDetail)) return;
  const context = sessionContext.value;
  if (context !== undefined) {
    observeDependencyDetailProjection(latestDetail.taskId, context, latestDetail.data.task);
  }
  if (!dependencyDetailUnreadable.value && !awaitingFreshDependencyDetail.value) {
    reconcileDependencyRemoveDraft(latestDetail.data.task);
    return;
  }
  allowFreshDependencyDetail(dependencyRefreshNeedsConfirmation.value);
});

watch(() => taskForCurrentSession.value?.data.task, (latestTask) => {
  if (updateEditing.value && !updateDetailUnreadable.value && latestTask !== undefined) {
    rebaseTaskUpdateDraft(latestTask);
  }
}, { flush: 'sync' });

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
  if (updating.value || pendingUpdate.value !== undefined || awaitingFreshUpdateDetail.value || updateReceiptConfirmed.value) {
    updateDetailUnreadable.value = true;
    if (!updateCommandDenied.value) awaitingFreshUpdateDetail.value = true;
  }
  if (changingDependency.value || pendingDependency.value !== undefined
    || awaitingFreshDependencyDetail.value || dependencyReceiptConfirmed.value || dependencyResultUnknown.value) {
    const wasDependencyUnreadable = dependencyDetailUnreadable.value;
    dependencyDetailUnreadable.value = true;
    awaitingFreshDependencyDetail.value = true;
    const context = sessionContext.value;
    if (context !== undefined) saveDependencySessionRouteState(taskId.value, context, { detailIsolated: true });
    if (!wasDependencyUnreadable) activityRefreshVersion.value += 1;
  }
  if (!wasUnreadable) activityRefreshVersion.value += 1;
}, { flush: 'sync' });

const state = computed<DomainPageState>(() => {
  if (taskId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if ((reopenDetailUnreadable.value || reassignDetailUnreadable.value || updateDetailUnreadable.value || dependencyDetailUnreadable.value || commentDetailUnreadable.value)
    && taskQuery.error.value === null) return 'loading';
  if (taskQuery.isPending.value) return 'loading';
  if (taskQuery.error.value !== null) return taskPageStateForError(taskQuery.error.value);
  return taskForCurrentSession.value === undefined ? 'empty' : 'ready';
});

const task = computed(() => state.value === 'ready' ? taskForCurrentSession.value?.data.task ?? null : null);
const taskEtag = computed(() => taskForCurrentSession.value?.data.etag);
const hasTaskCapability = (capabilities: readonly string[], capability: string) => capabilities.includes(capability);
const dependencyTaskCanAdd = computed(() => task.value !== null
  && hasTaskCapability(task.value.capabilities, 'task.addDependency'));
const dependencyTaskCanRemove = computed(() => task.value !== null
  && hasTaskCapability(task.value.capabilities, 'task.removeDependency'));
const dependencyListQuery = { 'page[size]': 100 } as const;
const dependencyListContext = computed(() => queryContext.value);
const dependencyCandidatesQuery = useInfiniteQuery({
  queryKey: computed(() => [
    ...taskReadQueryKey('tasks:list', undefined, dependencyListContext.value, { query: dependencyListQuery }),
    'dependency-candidates',
    taskId.value,
    dependencyCandidateGeneration.value,
  ]),
  initialPageParam: null as string | null,
  enabled: computed(() => dependencyApi !== undefined
    && taskListReadPermission.value
    && dependencyAddPermission.value
    && dependencyTaskCanAdd.value
    && isStrongTaskEtag(taskEtag.value)
    && !dependencyDetailUnreadable.value
    && !dependencyCommandDenied.value
    && !dependencyResultUnknown.value),
  queryFn: async ({ pageParam, queryKey, signal }) => {
    const requestedCandidateGeneration = queryKey[queryKey.length - 1];
    const requestedTaskId = queryKey[queryKey.length - 2];
    if (typeof requestedCandidateGeneration !== 'number') throw new Error('Missing dependency candidate generation.');
    if (typeof requestedTaskId !== 'string') throw new Error('Missing dependency candidate task.');
    const requestedContext = dependencyListContext.value;
    if (signal.aborted || requestedTaskId !== taskId.value || requestedTaskId !== task.value?.id
      || requestedCandidateGeneration !== dependencyCandidateGeneration.value
      || !taskListReadPermission.value || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    const data = await api.listTasks({
      ...dependencyListQuery,
      ...(pageParam === null ? {} : { 'page[after]': pageParam }),
    });
    if (signal.aborted || requestedTaskId !== taskId.value || requestedTaskId !== task.value?.id
      || requestedCandidateGeneration !== dependencyCandidateGeneration.value
      || !taskListReadPermission.value || !isCurrentSession(requestedContext)) throw new SessionEpochChangedError();
    return { data, ...requestedContext, taskId: requestedTaskId, candidateGeneration: requestedCandidateGeneration };
  },
  getNextPageParam: (lastPage) => lastPage.data.page.hasNext
    ? lastPage.data.page.nextCursor ?? undefined
    : undefined,
});
const dependencyCandidates = computed(() => {
  const result = dependencyCandidatesQuery.data.value;
  const current = dependencyListContext.value;
  const currentTask = task.value;
  if (!taskListReadPermission.value || !dependencyAddPermission.value || result === undefined || currentTask === null
    || taskId.value !== currentTask.id
    || result.pages.length === 0
    || result.pages.some((page) => page.taskId !== currentTask.id
      || page.candidateGeneration !== dependencyCandidateGeneration.value)
    || result.pages.some((page) => page.sessionEpoch !== current.sessionEpoch
      || page.scopeFingerprint !== current.scopeFingerprint
      || page.authzVersion !== current.authzVersion)) return [];
  const existingIds = new Set(currentTask.dependencies
    .filter((dependency): dependency is Extract<typeof dependency, { visibility: 'VISIBLE' }> => dependency.visibility === 'VISIBLE')
    .map((dependency) => dependency.taskId));
  return result.pages.flatMap((page) => page.data.data)
    .filter((candidate) => candidate.id !== currentTask.id && !existingIds.has(candidate.id))
    .map((candidate) => ({ id: candidate.id, label: candidate.title }));
});
const dependencyCandidatePagesCurrent = computed(() => {
  const pages = dependencyCandidatesQuery.data.value?.pages;
  const current = dependencyListContext.value;
  return pages !== undefined && pages.length > 0
    && pages.every((page) => page.taskId === taskId.value
      && page.candidateGeneration === dependencyCandidateGeneration.value
      && page.sessionEpoch === current.sessionEpoch
      && page.scopeFingerprint === current.scopeFingerprint
      && page.authzVersion === current.authzVersion);
});
const dependencyCandidatesHasNext = computed(() => dependencyCandidatePagesCurrent.value
  && dependencyCandidatesQuery.hasNextPage.value);
const loadingDependencyCandidates = computed(() => dependencyCandidatePagesCurrent.value
  && dependencyCandidatesQuery.isFetchingNextPage.value);
const dependencyBaseActionAvailable = computed(() => dependencyApi !== undefined
  && dependencyBasePermission.value
  && isStrongTaskEtag(taskEtag.value)
  && pendingDependency.value === undefined
  && !changingDependency.value
  && !awaitingFreshDependencyDetail.value
  && !dependencyDetailUnreadable.value
  && !dependencyCommandDenied.value
  && !dependencyResultUnknown.value);
const showDependencyAddAction = computed(() => dependencyBaseActionAvailable.value
  && taskListReadPermission.value
  && dependencyAddPermission.value
  && dependencyTaskCanAdd.value);
const showDependencyRemoveAction = computed(() => dependencyBaseActionAvailable.value
  && dependencyRemovePermission.value
  && dependencyTaskCanRemove.value);
const dependencyAddEnabled = computed(() => showDependencyAddAction.value
  && dependencyCandidates.value.some((candidate) => candidate.id === dependencyAddTarget.value)
  && !dependencies.value.some((dependency) => dependency.visibility === 'VISIBLE'
    && dependency.taskId === dependencyAddTarget.value));
const dependencyRemoveEnabled = computed(() => showDependencyRemoveAction.value
  && dependencyRemoveTarget.value !== undefined
  && dependencies.value.some((dependency) => dependency.visibility === 'VISIBLE'
    && dependency.taskId === dependencyRemoveTarget.value?.id)
  && dependencyRemoveReason.value.trim().length > 0
  && dependencyRemoveReason.value.trim().length <= 2048);
const showConfirmDependencyAdd = computed(() => showDependencyAddAction.value && needsDependencyAddConfirmation.value);
const showConfirmDependencyRemove = computed(() => showDependencyRemoveAction.value && needsDependencyRemoveConfirmation.value);
const canRecoverDependency = computed(() => dependencyApi !== undefined
  && pendingDependency.value !== undefined
  && dependencyBasePermission.value
  && !changingDependency.value);
const canRetryDependencyDetail = computed(() => awaitingFreshDependencyDetail.value
  && !refreshingDependencyDetail.value
  && !taskQuery.isFetching.value);
const dependencyCandidateNotice = computed(() => {
  if (!showDependencyAddAction.value) return '';
  if (dependencyCandidatesQuery.isError.value) return '候选任务读取失败，请稍后重试。';
  if (!dependencyCandidatePagesCurrent.value) return '正在按当前权限刷新候选任务。';
  if (dependencyCandidatesQuery.isSuccess.value && !dependencyCandidatesHasNext.value
    && dependencyCandidates.value.length === 0) return '没有可添加的现权任务。';
  return '';
});

function loadMoreDependencyCandidates(): void {
  if (!showDependencyAddAction.value || !dependencyCandidatesHasNext.value || loadingDependencyCandidates.value) return;
  void dependencyCandidatesQuery.fetchNextPage();
}
const hasUpdatePermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.update') === true);
const taskUpdateFields = computed(() => {
  const currentTask = task.value ?? (updateEditing.value && !updateDetailUnreadable.value
    ? taskForCurrentSession.value?.data.task ?? null
    : null);
  if (currentTask === null) return [] as (keyof TaskUpdateRequest)[];
  const readonlyFields = new Set(currentTask.readonlyFields);
  return (['title', 'description', 'priority', 'dueAt', 'progress'] as const)
    .filter((field) => !readonlyFields.has(field));
});
const taskCanUpdate = computed(() => task.value !== null
  && task.value.capabilities.includes('task.update'));
const updateActionAvailable = computed(() => updateApi !== undefined
  && hasUpdatePermission.value
  && taskCanUpdate.value
  && taskUpdateFields.value.length > 0
  && isStrongTaskEtag(taskEtag.value)
  && pendingUpdate.value === undefined
  && !awaitingFreshUpdateDetail.value
  && !updateDetailUnreadable.value
  && !updateCommandDenied.value);
const taskUpdatePatch = computed(() => buildTaskUpdatePatch());
const canSaveTaskUpdate = computed(() => updateActionAvailable.value
  && updateEditing.value
  && taskUpdatePatch.value !== undefined
  && !updating.value);
const canRecoverUpdate = computed(() => updateApi !== undefined
  && hasUpdatePermission.value
  && pendingUpdate.value !== undefined
  && !updating.value);
const canRetryUpdateDetail = computed(() => awaitingFreshUpdateDetail.value
  && !refreshingUpdateDetail.value
  && !taskQuery.isFetching.value);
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
  const updateConfirmation = updateConfirmationContext.value;
  if (needsUpdateConfirmation.value && updateConfirmation !== undefined
    && !(error === null
      && updateConfirmation.taskId === currentTaskId
      && updateConfirmation.etag === currentEtag
      && sameReadContext(updateConfirmation.context, sessionContext.value)
      && JSON.stringify(updateConfirmation.patch) === JSON.stringify(taskUpdatePatch.value))) {
    needsUpdateConfirmation.value = false;
    updateConfirmationContext.value = undefined;
    updateNotice.value = '任务详情或会话已更新，请检查变更后重新确认保存。';
  }
  const dependencyConfirmation = dependencyConfirmationContext.value;
  if ((needsDependencyAddConfirmation.value || needsDependencyRemoveConfirmation.value)
    && dependencyConfirmation !== undefined
    && !(error === null
      && dependencyConfirmation.taskId === currentTaskId
      && dependencyConfirmation.etag === currentEtag
      && dependencyConfirmation.dependsOnTaskId === (dependencyConfirmation.operationId === 'addTaskDependencyV2'
        ? dependencyAddTarget.value
        : dependencyRemoveTarget.value?.id)
      && dependencyConfirmation.reason === (dependencyConfirmation.operationId === 'removeTaskDependencyV2'
        ? dependencyRemoveReason.value.trim()
        : '')
      && sameReadContext(dependencyConfirmation.context, sessionContext.value))) {
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
    dependencyNotice.value = '任务详情或会话已更新，请检查最新依赖后重新确认。';
  }
}, { flush: 'sync' });
const dependencies = computed(() => task.value?.dependencies ?? []);
const activities = computed(() => !cancelDetailUnreadable.value && activityQuery.error.value === null
  && !reopenDetailUnreadable.value
  && !reassignDetailUnreadable.value
  && !updateDetailUnreadable.value
  && !dependencyDetailUnreadable.value
  && !commentDetailUnreadable.value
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
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  pendingReassign.value = findPendingReassign(taskId.value);
  if (context === undefined) return;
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

function resetUpdateState(): void {
  updateGeneration += 1;
  updating.value = false;
  pendingUpdate.value = findPendingUpdate(taskId.value);
  updateEditing.value = false;
  updateTitle.value = '';
  updateDescription.value = '';
  updatePriority.value = '';
  updateDueAt.value = '';
  updateProgress.value = '';
  editedUpdateFields.value = new Set();
  updateDraftBaseline.value = undefined;
  updateProblem.value = undefined;
  updateNotice.value = '';
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  awaitingFreshUpdateDetail.value = false;
  updateReceiptConfirmed.value = false;
  refreshingUpdateDetail.value = false;
  updateDetailUnreadable.value = false;
  updateCommandDenied.value = false;

  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (context !== undefined) {
    const saved = updateSessionRouteState(taskId.value, context);
    updateCommandDenied.value = saved.commandDenied;
    updateDetailUnreadable.value = saved.detailIsolated;
    awaitingFreshUpdateDetail.value = saved.detailIsolated;
  }
  if (pendingUpdate.value !== undefined) {
    updateNotice.value = pendingUpdate.value.state === 'RESULT_UNKNOWN'
      ? '保存结果尚未确认，请查询原命令状态。'
      : '保存命令已受理，请查询原命令状态。';
  }
}

function resetDependencyState(): void {
  dependencyGeneration += 1;
  changingDependency.value = false;
  pendingDependency.value = findPendingDependency(taskId.value);
  dependencyAddTarget.value = pendingDependency.value?.operationId === 'addTaskDependencyV2'
    ? pendingDependency.value.dependsOnTaskId
    : '';
  dependencyRemoveTarget.value = undefined;
  dependencyRemoveReason.value = '';
  dependencyProblem.value = undefined;
  dependencyNotice.value = '';
  needsDependencyAddConfirmation.value = false;
  needsDependencyRemoveConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
  awaitingFreshDependencyDetail.value = false;
  dependencyRefreshNeedsConfirmation.value = false;
  dependencyReceiptConfirmed.value = false;
  refreshingDependencyDetail.value = false;
  dependencyDetailUnreadable.value = false;
  dependencyCommandDenied.value = false;
  dependencyResultUnknown.value = false;
  dependencyCandidateGeneration.value = 0;

  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (context === undefined) return;
  const saved = dependencySessionRouteState(taskId.value, context);
  dependencyCandidateGeneration.value = saved.candidateGeneration;
  dependencyCommandDenied.value = saved.commandDenied;
  dependencyResultUnknown.value = saved.resultUnknown || pendingDependency.value?.state === 'RESULT_UNKNOWN';
  dependencyDetailUnreadable.value = saved.detailIsolated;
  awaitingFreshDependencyDetail.value = saved.detailIsolated;
  if (dependencyResultUnknown.value) {
    saveDependencySessionRouteState(taskId.value, context, { resultUnknown: true });
    dependencyNotice.value = '无法确认依赖变更结果。原命令键和本会话恢复关联已保留；请勿重新提交。';
  } else if (pendingDependency.value !== undefined) {
    dependencyNotice.value = '依赖变更命令已受理，请查询原命令状态。';
  } else if (dependencyCommandDenied.value) {
    dependencyNotice.value = '依赖变更操作被拒绝，已停用本会话中的依赖写入口。';
  }
}

function resetCommentState(): void {
  cancelCommentReadWaiters();
  commentGeneration += 1;
  commentRouteGeneration.value += 1;
  commentReadAttemptVersions.comments += 1;
  commentReadAttemptVersions.activity += 1;
  publishingComment.value = false;
  pendingComment.value = findPendingComment(taskId.value);
  pendingCommentDetach.value = findPendingCommentDetach(taskId.value);
  commentDraft.value = '';
  commentAttachmentFileIdsDraft.value = '';
  commentProblem.value = undefined;
  commentNotice.value = '';
  commentReadNotice.value = '';
  commentReadProblem.value = undefined;
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  awaitingFreshCommentDetail.value = false;
  refreshingCommentDetail.value = false;
  commentDetailUnreadable.value = false;
  commentCommandDenied.value = false;
  commentResultUnknown.value = false;
  commentReceiptConfirmed.value = false;
  commentDetachReceiptConfirmed.value = false;
  commentListUnreadable.value = false;
  commentAttachmentProjectionRefreshPending.value = false;
  hiddenCommentAttachmentFileIds.value = new Set();
  commentCursorResetPending.value = false;
  commentRefreshReadState.value = undefined;
  refreshingTaskActivity.value = false;
  detachCommentAttachmentTarget.value = undefined;
  detachCommentAttachmentReason.value = '';
  confirmDetachCommentAttachment.value = false;
  detachCommentAttachmentConfirmationContext.value = undefined;
  detachingCommentAttachment.value = false;
  commentAttachmentProblem.value = undefined;
  commentAttachmentNotice.value = '';
  downloadingCommentAttachmentFileId.value = '';

  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (context === undefined) return;
  const saved = commentSessionRouteState(taskId.value, context);
  commentCommandDenied.value = saved.commandDenied;
  commentResultUnknown.value = saved.resultUnknown || pendingComment.value?.state === 'RESULT_UNKNOWN';
  commentDetailUnreadable.value = saved.detailIsolated;
  awaitingFreshCommentDetail.value = saved.detailIsolated;
  commentReceiptConfirmed.value = saved.receiptConfirmed;
  commentDetachReceiptConfirmed.value = saved.detachReceiptConfirmed === true;
  commentListUnreadable.value = saved.commentsIsolated;
  if (commentResultUnknown.value) {
    commentNotice.value = '无法确认评论发布结果。原命令键和本会话恢复关联已保留；请勿重新提交。';
  } else if (pendingComment.value !== undefined) {
    commentNotice.value = '评论发布命令已受理，请查询原命令状态。';
  } else if (commentCommandDenied.value) {
    commentNotice.value = '评论发布被拒绝，已停用本会话中的评论写入口。';
  } else if (commentReceiptConfirmed.value) {
    commentNotice.value = '评论发布已确认。';
  }
  if (commentDetachReceiptConfirmed.value) commentAttachmentNotice.value = '附件关联已解除，正在刷新当前任务与评论。';
}

function commentSessionRouteStateKey(currentTaskId: string): string {
  return JSON.stringify(['tasks:comment-route-state', currentTaskId]);
}

function commentSessionRouteState(currentTaskId: string, context: TaskReadSessionContext): CommentSessionRouteState {
  const states = commentSessionRouteStateStore();
  for (const [key, entry] of states) {
    if (entry.sessionEpoch !== context.sessionEpoch
      || entry.scopeFingerprint !== context.scopeFingerprint
      || entry.authzVersion !== context.authzVersion) states.delete(key);
  }
  const entry = states.get(commentSessionRouteStateKey(currentTaskId));
  return entry?.sessionEpoch === context.sessionEpoch
    && entry.scopeFingerprint === context.scopeFingerprint
    && entry.authzVersion === context.authzVersion
    ? entry.state
    : {
        commandDenied: false,
        resultUnknown: false,
        detailIsolated: false,
        receiptConfirmed: false,
        commentsIsolated: false,
        detachReceiptConfirmed: false,
      };
}

function saveCommentSessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
  patch: Partial<CommentSessionRouteState>,
): void {
  if (!isCurrentSession(context)) return;
  const states = commentSessionRouteStateStore();
  const key = commentSessionRouteStateKey(currentTaskId);
  states.set(key, {
    sessionEpoch: context.sessionEpoch,
    scopeFingerprint: context.scopeFingerprint,
    authzVersion: context.authzVersion,
    state: { ...commentSessionRouteState(currentTaskId, context), ...patch },
  });
}

function retainLateCommentResult(
  result: TaskCommentResult,
  currentTaskId: string,
  context: TaskReadSessionContext,
): void {
  if (result.kind === 'pending' || !isCurrentSession(context)) return;
  saveCommentSessionRouteState(currentTaskId, context, { lateResult: result });
  sessionRuntime.queryClient.setQueryData(
    commentLateResultSignalKey(currentTaskId, context.sessionEpoch, context.scopeFingerprint, context.authzVersion),
    { emittedAt: Date.now() },
  );
}

function retainLateCommentDetachResult(
  result: TaskCommentDetachResult,
  currentTaskId: string,
  context: TaskReadSessionContext,
): void {
  if (result.kind === 'pending' || !isCurrentSession(context)) return;
  saveCommentSessionRouteState(currentTaskId, context, { lateDetachResult: result });
  sessionRuntime.queryClient.setQueryData(
    commentLateResultSignalKey(currentTaskId, context.sessionEpoch, context.scopeFingerprint, context.authzVersion),
    { emittedAt: Date.now() },
  );
}

function consumeLateCommentResult(): void {
  const context = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!active || context === undefined || !isCurrentSession(context)) return;
  const saved = commentSessionRouteState(currentTaskId, context);
  const result = saved.lateResult as TaskCommentResult | undefined;
  const detachResult = saved.lateDetachResult as TaskCommentDetachResult | undefined;
  if (result === undefined && detachResult === undefined) return;
  saveCommentSessionRouteState(currentTaskId, context, { lateResult: undefined, lateDetachResult: undefined });
  sessionRuntime.queryClient.removeQueries({
    queryKey: commentLateResultSignalKey(currentTaskId, context.sessionEpoch, context.scopeFingerprint, context.authzVersion),
    exact: true,
  });
  if (result !== undefined) void applyTaskCommentResult(result, context, currentTaskId, commentGeneration);
  if (detachResult !== undefined) void applyTaskCommentDetachResult(detachResult, context, currentTaskId, commentGeneration);
}

function commentSessionRouteStateStore(): Map<string, CommentSessionRouteStateEntry> {
  let states = commentSessionRouteStates.get(sessionRuntime.queryClient);
  if (states === undefined) {
    states = new Map();
    commentSessionRouteStates.set(sessionRuntime.queryClient, states);
  }
  return states;
}

function dependencySessionRouteStateKey(currentTaskId: string): string {
  return JSON.stringify(['tasks:dependency-route-state', currentTaskId]);
}

function dependencySessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
): DependencySessionRouteState {
  const states = dependencySessionRouteStateStore();
  for (const [key, entry] of states) {
    if (entry.sessionEpoch !== context.sessionEpoch) states.delete(key);
  }
  const entry = states.get(dependencySessionRouteStateKey(currentTaskId));
  return entry?.sessionEpoch === context.sessionEpoch
    ? entry.state
    : {
      commandDenied: false,
      resultUnknown: false,
      detailIsolated: false,
      candidateGeneration: 0,
      visibleDependencyIds: [],
    };
}

function saveDependencySessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
  patch: Partial<DependencySessionRouteState>,
): void {
  if (!isCurrentSession(context)) return;
  const states = dependencySessionRouteStateStore();
  const key = dependencySessionRouteStateKey(currentTaskId);
  const previous = dependencySessionRouteState(currentTaskId, context);
  states.set(key, { sessionEpoch: context.sessionEpoch, state: { ...previous, ...patch } });
}

function observeDependencyDetailProjection(
  currentTaskId: string,
  context: TaskReadSessionContext,
  currentTask: TaskV2,
): void {
  const saved = dependencySessionRouteState(currentTaskId, context);
  const visibleDependencyIds = currentTask.dependencies
    .filter((dependency): dependency is Extract<typeof dependency, { visibility: 'VISIBLE' }> => dependency.visibility === 'VISIBLE')
    .map((dependency) => dependency.taskId);
  const currentVisibleIds = new Set(visibleDependencyIds);
  const lostVisibleDependency = saved.visibleDependencyIds.some((dependencyId) => !currentVisibleIds.has(dependencyId));
  const candidateGeneration = saved.candidateGeneration + (lostVisibleDependency ? 1 : 0);
  saveDependencySessionRouteState(currentTaskId, context, {
    candidateGeneration,
    visibleDependencyIds,
  });
  dependencyCandidateGeneration.value = candidateGeneration;

  if (!lostVisibleDependency) return;
  dependencyAddTarget.value = '';
  needsDependencyAddConfirmation.value = false;
  if (dependencyConfirmationContext.value?.operationId === 'addTaskDependencyV2') {
    dependencyConfirmationContext.value = undefined;
  }
}

function dependencySessionRouteStateStore(): Map<string, DependencySessionRouteStateEntry> {
  let states = dependencySessionRouteStates.get(sessionRuntime.queryClient);
  if (states === undefined) {
    states = new Map();
    dependencySessionRouteStates.set(sessionRuntime.queryClient, states);
  }
  return states;
}

function updateSessionRouteStateKey(currentTaskId: string): string {
  return JSON.stringify(['tasks:update-route-state', currentTaskId]);
}

function updateSessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
): UpdateSessionRouteState {
  const states = updateSessionRouteStateStore();
  for (const [key, entry] of states) {
    if (entry.sessionEpoch !== context.sessionEpoch) states.delete(key);
  }
  const entry = states.get(updateSessionRouteStateKey(currentTaskId));
  return entry?.sessionEpoch === context.sessionEpoch
    ? entry.state
    : { commandDenied: false, detailIsolated: false };
}

function saveUpdateSessionRouteState(
  currentTaskId: string,
  context: TaskReadSessionContext,
  patch: Partial<UpdateSessionRouteState>,
): void {
  if (!isCurrentSession(context)) return;
  const states = updateSessionRouteStateStore();
  const key = updateSessionRouteStateKey(currentTaskId);
  const previous = updateSessionRouteState(currentTaskId, context);
  states.set(key, { sessionEpoch: context.sessionEpoch, state: { ...previous, ...patch } });
}

function updateSessionRouteStateStore(): Map<string, UpdateSessionRouteStateEntry> {
  let states = updateSessionRouteStates.get(sessionRuntime.queryClient);
  if (states === undefined) {
    states = new Map();
    updateSessionRouteStates.set(sessionRuntime.queryClient, states);
  }
  return states;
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

function findPendingUpdate(currentTaskId: string): TaskUpdatePendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'updateTaskV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === `/api/v2/tasks/${encodeURIComponent(currentTaskId)}`)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskUpdateFromRuntime(command, sessionRuntime, currentTaskId);
}

function findPendingDependency(currentTaskId: string): TaskDependencyPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const baseHref = `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/dependencies`;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.status === 'in-flight'
      && item.sessionEpoch === context.sessionEpoch
      && (item.operationId === 'addTaskDependencyV2' && item.href === baseHref
        || item.operationId === 'removeTaskDependencyV2' && item.href?.startsWith(`${baseHref}/`) === true))
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  if (command === undefined || command.operationId === undefined || command.href === undefined) return undefined;
  let dependsOnTaskId: string | undefined;
  if (command.operationId === 'addTaskDependencyV2') {
    try {
      const body: unknown = command.canonicalBody === undefined ? undefined : JSON.parse(command.canonicalBody);
      if (isRecord(body) && typeof body.dependsOnTaskId === 'string') dependsOnTaskId = body.dependsOnTaskId;
    } catch {
      return undefined;
    }
  } else {
    try {
      dependsOnTaskId = decodeURIComponent(command.href.slice(`${baseHref}/`.length));
    } catch {
      return undefined;
    }
  }
  if (dependsOnTaskId === undefined) return undefined;
  return pendingTaskDependencyFromRuntime(command, sessionRuntime, currentTaskId, dependsOnTaskId);
}

function findPendingComment(currentTaskId: string): TaskCommentPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const href = `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/comments`;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'createTaskCommentV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.href === href)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  return command === undefined ? undefined : pendingTaskCommentFromRuntime(command, sessionRuntime, currentTaskId);
}

function findPendingCommentDetach(currentTaskId: string): TaskCommentDetachPendingResult | undefined {
  const context = taskReadSessionContext(sessionRuntime.snapshot);
  if (currentTaskId.length === 0 || context === undefined) return undefined;
  const prefix = `/api/v2/tasks/${encodeURIComponent(currentTaskId)}/comments/`;
  const command = sessionRuntime.pendingCommands.list()
    .filter((item) => item.operationId === 'detachTaskCommentAttachmentV2'
      && item.sessionEpoch === context.sessionEpoch
      && item.status === 'in-flight'
      && item.method === 'DELETE'
      && item.href?.startsWith(prefix) === true)
    .sort((left, right) => right.createdAt - left.createdAt)[0];
  if (command === undefined) return undefined;
  const href = command.href;
  if (href === undefined) return undefined;
  const match = href.match(/^\/api\/v2\/tasks\/[^/]+\/comments\/([^/]+)\/attachments\/([^/]+)$/);
  if (match === null) return undefined;
  try {
    return pendingTaskCommentDetachFromRuntime(
      command,
      sessionRuntime,
      currentTaskId,
      decodeURIComponent(match[1] ?? ''),
      decodeURIComponent(match[2] ?? ''),
    );
  } catch {
    return undefined;
  }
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

function isCurrentUpdate(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === updateGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

function isCurrentDependency(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === dependencyGeneration
    && expectedTaskId === taskId.value
    && isCurrentSession(expected);
}

function isCurrentComment(expected: TaskReadSessionContext, expectedTaskId: string, generation: number): boolean {
  return active
    && generation === commentGeneration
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

function editTask(): void {
  const currentTask = task.value;
  if (!updateActionAvailable.value || currentTask === null) return;
  const baseline = taskUpdateDraftFromTask(currentTask);
  updateDraftBaseline.value = baseline;
  updateTitle.value = baseline.title;
  updateDescription.value = baseline.description;
  updatePriority.value = baseline.priority;
  updateDueAt.value = baseline.dueAt;
  updateProgress.value = baseline.progress;
  editedUpdateFields.value = new Set();
  updateProblem.value = undefined;
  updateNotice.value = '';
  updateReceiptConfirmed.value = false;
  updateEditing.value = true;
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
}

function cancelTaskUpdate(): void {
  if (updating.value) return;
  updateEditing.value = false;
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  editedUpdateFields.value = new Set();
  updateDraftBaseline.value = undefined;
  updateProblem.value = undefined;
  updateNotice.value = '';
}

function setUpdateTitle(value: string): void {
  updateTitle.value = value;
  markUpdateFieldEdited('title', value);
}

function setUpdateDescription(value: string): void {
  updateDescription.value = value;
  markUpdateFieldEdited('description', value);
}

function setUpdatePriority(value: string): void {
  updatePriority.value = value as NonNullable<TaskUpdateRequest['priority']> | '';
  markUpdateFieldEdited('priority', updatePriority.value);
}

function setUpdateDueAt(value: string): void {
  updateDueAt.value = value;
  markUpdateFieldEdited('dueAt', value);
}

function setUpdateProgress(value: string): void {
  updateProgress.value = value;
  markUpdateFieldEdited('progress', value);
}

function markUpdateFieldEdited(field: keyof TaskUpdateRequest, value: string): void {
  const baseline = updateDraftBaseline.value;
  if (baseline === undefined) return;
  const edited = new Set(editedUpdateFields.value);
  if (isUpdateDraftFieldChanged(field, value, baseline)) edited.add(field);
  else edited.delete(field);
  editedUpdateFields.value = edited;
  invalidateUpdateConfirmation();
}

function invalidateUpdateConfirmation(): void {
  if (!needsUpdateConfirmation.value) return;
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  updateNotice.value = '变更字段已修改，请重新检查后确认保存。';
}

function buildTaskUpdatePatch(): TaskUpdateRequest | undefined {
  const currentTask = task.value;
  if (currentTask === null || updateFieldsFor(currentTask).length === 0) return undefined;
  const editable = new Set(updateFieldsFor(currentTask));
  const edited = editedUpdateFields.value;
  const patch: Partial<TaskUpdateRequest> = {};

  if (editable.has('title') && edited.has('title')) {
    const title = updateTitle.value.trim();
    if (title.length === 0 || title.length > 256) return undefined;
    if (title !== currentTask.title) patch.title = title;
  }
  if (editable.has('description') && edited.has('description')) {
    const description = updateDescription.value.trim();
    if (description.length > 4096) return undefined;
    const nextDescription = description.length === 0 ? null : description;
    if (nextDescription !== currentTask.description) patch.description = nextDescription;
  }
  if (editable.has('priority') && edited.has('priority')) {
    const priority = updatePriority.value;
    if (priority !== 'LOW' && priority !== 'MEDIUM' && priority !== 'HIGH' && priority !== 'URGENT') return undefined;
    if (priority !== currentTask.priority) patch.priority = priority;
  }
  if (editable.has('dueAt') && edited.has('dueAt')) {
    const dueAt = updateDueAt.value.trim().length === 0 ? null : parseLocalDateTime(updateDueAt.value);
    if (dueAt === undefined) return undefined;
    if (!sameOptionalInstant(dueAt, currentTask.dueAt)) patch.dueAt = dueAt;
  }
  if (editable.has('progress') && edited.has('progress')) {
    if (!/^(0|[1-9]\d?)$/.test(updateProgress.value)) return undefined;
    const progress = Number(updateProgress.value);
    if (!Number.isInteger(progress) || progress < 0 || progress > 99) return undefined;
    if (progress !== currentTask.progress) patch.progress = progress;
  }
  return Object.keys(patch).length === 0 ? undefined : patch as TaskUpdateRequest;
}

function updateFieldsFor(currentTask: TaskV2): (keyof TaskUpdateRequest)[] {
  const readonlyFields = new Set(currentTask.readonlyFields);
  return (['title', 'description', 'priority', 'dueAt', 'progress'] as const)
    .filter((field) => !readonlyFields.has(field));
}

function formatLocalDateTime(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function parseLocalDateTime(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

function sameOptionalInstant(left: string | null, right: string | null | undefined): boolean {
  if (left === null || right === null || right === undefined) return left === (right ?? null);
  return Date.parse(left) === Date.parse(right);
}

function rebaseTaskUpdateDraft(currentTask: TaskV2): void {
  if (currentTask.id !== taskId.value) return;
  const editable = new Set(updateFieldsFor(currentTask));
  const previouslyEdited = editedUpdateFields.value;
  const latestBaseline = taskUpdateDraftFromTask(currentTask);
  const draft: TaskUpdateDraft = {
    title: previouslyEdited.has('title') && editable.has('title') ? updateTitle.value : latestBaseline.title,
    description: previouslyEdited.has('description') && editable.has('description')
      ? updateDescription.value
      : latestBaseline.description,
    priority: previouslyEdited.has('priority') && editable.has('priority')
      ? updatePriority.value
      : latestBaseline.priority,
    dueAt: previouslyEdited.has('dueAt') && editable.has('dueAt') ? updateDueAt.value : latestBaseline.dueAt,
    progress: previouslyEdited.has('progress') && editable.has('progress')
      ? updateProgress.value
      : latestBaseline.progress,
  };

  updateDraftBaseline.value = latestBaseline;
  updateTitle.value = draft.title;
  updateDescription.value = draft.description;
  updatePriority.value = draft.priority;
  updateDueAt.value = draft.dueAt;
  updateProgress.value = draft.progress;

  const edited = new Set<keyof TaskUpdateRequest>();
  for (const field of ['title', 'description', 'priority', 'dueAt', 'progress'] as const) {
    if (editable.has(field) && isUpdateDraftFieldChanged(field, draft[field], latestBaseline)) edited.add(field);
  }
  editedUpdateFields.value = edited;
}

function taskUpdateDraftFromTask(currentTask: TaskV2): TaskUpdateDraft {
  return {
    title: currentTask.title,
    description: currentTask.description ?? '',
    priority: currentTask.priority,
    dueAt: formatLocalDateTime(currentTask.dueAt),
    progress: String(currentTask.progress),
  };
}

function normalizeTaskDescriptionDraft(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

function isUpdateDraftFieldChanged(
  field: keyof TaskUpdateRequest,
  value: string,
  baseline: TaskUpdateDraft,
): boolean {
  switch (field) {
    case 'title': return value.trim() !== baseline.title.trim();
    case 'description': return normalizeTaskDescriptionDraft(value) !== normalizeTaskDescriptionDraft(baseline.description);
    case 'priority': return value !== baseline.priority;
    case 'dueAt': return value !== baseline.dueAt;
    case 'progress': return value !== baseline.progress;
  }
}

async function updateTask(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const currentEtag = taskEtag.value;
  const patch = taskUpdatePatch.value;
  if (!canSaveTaskUpdate.value || updateApi === undefined || expected === undefined || !isStrongTaskEtag(currentEtag) || patch === undefined) return;

  if (!needsUpdateConfirmation.value) {
    updateConfirmationContext.value = { taskId: currentTaskId, etag: currentEtag, patch, context: expected };
    needsUpdateConfirmation.value = true;
    updateNotice.value = '请核对变更字段后确认保存。';
    return;
  }
  const confirmation = updateConfirmationContext.value;
  if (confirmation === undefined
    || confirmation.taskId !== currentTaskId
    || confirmation.etag !== currentEtag
    || JSON.stringify(confirmation.patch) !== JSON.stringify(patch)
    || !sameReadContext(confirmation.context, expected)) {
    needsUpdateConfirmation.value = false;
    updateConfirmationContext.value = undefined;
    updateNotice.value = '任务、会话或变更字段已变化，请检查最新信息并重新确认保存。';
    return;
  }

  const generation = updateGeneration;
  updating.value = true;
  updateReceiptConfirmed.value = false;
  updateProblem.value = undefined;
  updateNotice.value = '';
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  try {
    const result = await updateApi.updateTask(currentTaskId, confirmation.etag, confirmation.patch);
    await applyTaskUpdateResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    await handleTaskUpdateFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentUpdate(expected, currentTaskId, generation)) updating.value = false;
  }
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

async function recoverUpdate(): Promise<void> {
  const pending = pendingUpdate.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || updating.value) return;
  const generation = updateGeneration;
  updating.value = true;
  updateProblem.value = undefined;
  updateNotice.value = '';
  try {
    const result = await pending.recover();
    await applyTaskUpdateResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingUpdate.value = undefined;
    await handleTaskUpdateFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentUpdate(expected, currentTaskId, generation)) updating.value = false;
  }
}

function updateDependencyAddTarget(value: string): void {
  dependencyAddTarget.value = value;
  needsDependencyAddConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
}

function beginRemoveDependency(targetTaskId: string, title: string): void {
  const visible = dependencies.value.some((dependency) => dependency.visibility === 'VISIBLE'
    && dependency.taskId === targetTaskId);
  if (!showDependencyRemoveAction.value || !visible) return;
  dependencyRemoveTarget.value = { id: targetTaskId, label: title };
  dependencyRemoveReason.value = '';
  needsDependencyRemoveConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
  dependencyProblem.value = undefined;
  dependencyNotice.value = '';
}

function updateDependencyRemoveReason(value: string): void {
  dependencyRemoveReason.value = value;
  needsDependencyRemoveConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
}

function cancelDependencyChange(): void {
  if (changingDependency.value) return;
  dependencyRemoveTarget.value = undefined;
  dependencyRemoveReason.value = '';
  needsDependencyAddConfirmation.value = false;
  needsDependencyRemoveConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
  dependencyProblem.value = undefined;
  dependencyNotice.value = '';
}

async function addTaskDependency(): Promise<void> {
  await changeTaskDependency('addTaskDependencyV2');
}

async function removeTaskDependency(): Promise<void> {
  await changeTaskDependency('removeTaskDependencyV2');
}

async function changeTaskDependency(operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2'): Promise<void> {
  const apiClient = dependencyApi;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const etag = taskEtag.value;
  const targetTaskId = operationId === 'addTaskDependencyV2'
    ? dependencyAddTarget.value
    : dependencyRemoveTarget.value?.id;
  const reason = operationId === 'removeTaskDependencyV2' ? dependencyRemoveReason.value.trim() : '';
  const operationEnabled = operationId === 'addTaskDependencyV2'
    ? dependencyAddEnabled.value
    : dependencyRemoveEnabled.value;
  if (apiClient === undefined || expected === undefined || targetTaskId === undefined
    || !operationEnabled || !isStrongTaskEtag(etag)) return;

  const requiresConfirmation = operationId === 'addTaskDependencyV2'
    ? needsDependencyAddConfirmation.value
    : needsDependencyRemoveConfirmation.value;
  const confirmation = dependencyConfirmationContext.value;
  if (!requiresConfirmation) {
    dependencyConfirmationContext.value = {
      operationId,
      taskId: currentTaskId,
      dependsOnTaskId: targetTaskId,
      etag,
      reason,
      context: expected,
    };
    needsDependencyAddConfirmation.value = operationId === 'addTaskDependencyV2';
    needsDependencyRemoveConfirmation.value = operationId === 'removeTaskDependencyV2';
    dependencyNotice.value = operationId === 'addTaskDependencyV2'
      ? '请确认添加所选前置任务。'
      : '请确认移除该前置任务及填写的原因。';
    dependencyProblem.value = undefined;
    return;
  }
  if (confirmation === undefined
    || confirmation.operationId !== operationId
    || confirmation.taskId !== currentTaskId
    || confirmation.dependsOnTaskId !== targetTaskId
    || confirmation.etag !== etag
    || confirmation.reason !== reason
    || !sameReadContext(confirmation.context, expected)) {
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
    dependencyNotice.value = '任务详情、目标或会话已变化，请检查后重新确认。';
    return;
  }

  const generation = dependencyGeneration;
  changingDependency.value = true;
  dependencyProblem.value = undefined;
  dependencyNotice.value = '';
  needsDependencyAddConfirmation.value = false;
  needsDependencyRemoveConfirmation.value = false;
  try {
    const result = operationId === 'addTaskDependencyV2'
      ? await apiClient.addTaskDependency(currentTaskId, etag, targetTaskId)
      : await apiClient.removeTaskDependency(currentTaskId, targetTaskId, etag, { reason });
    await applyDependencyResult(result, operationId, targetTaskId, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    await handleDependencyFailure(error, operationId, expected, currentTaskId, generation, 'submit');
  } finally {
    if (isCurrentDependency(expected, currentTaskId, generation)) changingDependency.value = false;
  }
}

async function recoverDependency(): Promise<void> {
  const pending = pendingDependency.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || changingDependency.value) return;
  const generation = dependencyGeneration;
  changingDependency.value = true;
  dependencyProblem.value = undefined;
  dependencyNotice.value = dependencyResultUnknown.value
    ? '无法确认依赖变更结果，正在用原命令键查询。'
    : '正在查询原依赖变更命令。';
  try {
    const result = await pending.recover();
    await applyDependencyResult(result, pending.operationId, pending.dependsOnTaskId, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) {
      pendingDependency.value = undefined;
      dependencyResultUnknown.value = false;
      saveDependencySessionRouteState(currentTaskId, expected, { resultUnknown: false });
    }
    await handleDependencyFailure(error, pending.operationId, expected, currentTaskId, generation, 'recovery');
  } finally {
    if (isCurrentDependency(expected, currentTaskId, generation)) changingDependency.value = false;
  }
}

async function retryDependencyDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (expected === undefined || !awaitingFreshDependencyDetail.value
    || refreshingDependencyDetail.value || taskQuery.isFetching.value) return;
  const generation = dependencyGeneration;
  refreshingDependencyDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleDependencyDetailReadFailure(refreshed.error, expected, currentTaskId);
      dependencyProblem.value = toDomainApiError(refreshed.error).problem;
      dependencyNotice.value = dependencyResultUnknown.value
        ? '无法确认依赖变更结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
        : dependencyReceiptConfirmed.value
          ? '依赖变更已确认，详情读取失败；成功重试前保留成功回执。'
          : '最新任务详情读取失败；成功重试前不会提交依赖变更。';
      return;
    }
    allowFreshDependencyDetail(dependencyRefreshNeedsConfirmation.value);
  } catch (error) {
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    handleDependencyDetailReadFailure(error, expected, currentTaskId);
    dependencyProblem.value = toDomainApiError(error).problem;
    dependencyNotice.value = dependencyResultUnknown.value
      ? '无法确认依赖变更结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
      : dependencyReceiptConfirmed.value
        ? '依赖变更已确认，详情读取失败；成功重试前保留成功回执。'
        : '最新任务详情读取失败；成功重试前不会提交依赖变更。';
  } finally {
    if (isCurrentDependency(expected, currentTaskId, generation)) refreshingDependencyDetail.value = false;
  }
}

function updateCommentDraft(value: string): void {
  commentDraft.value = value;
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  if (!commentReceiptConfirmed.value && pendingComment.value === undefined) {
    commentProblem.value = undefined;
    commentNotice.value = '';
  }
}

function updateCommentAttachmentFileIds(value: string): void {
  commentAttachmentFileIdsDraft.value = value;
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  if (!commentReceiptConfirmed.value && pendingComment.value === undefined) commentNotice.value = '';
}

function beginDetachCommentAttachment(commentId: string, fileId: string): void {
  if (!canDetachTaskCommentAttachments.value || !isVisibleCommentAttachment(commentId, fileId)) return;
  detachCommentAttachmentTarget.value = { commentId, fileId };
  detachCommentAttachmentReason.value = '';
  confirmDetachCommentAttachment.value = false;
  detachCommentAttachmentConfirmationContext.value = undefined;
  commentAttachmentProblem.value = undefined;
  commentAttachmentNotice.value = '请填写解除原因并检查附件后继续。';
}

function updateDetachCommentAttachmentReason(value: string): void {
  detachCommentAttachmentReason.value = value;
  confirmDetachCommentAttachment.value = false;
  detachCommentAttachmentConfirmationContext.value = undefined;
}

function isVisibleCommentAttachment(commentId: string, fileId: string): boolean {
  return taskComments.value.some((comment) => comment.id === commentId
    && comment.attachments.some((attachment) => attachment.fileId === fileId));
}

async function detachTaskCommentAttachment(): Promise<void> {
  const apiClient = commentApi;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const etag = taskEtag.value;
  const target = detachCommentAttachmentTarget.value;
  const reason = detachCommentAttachmentReason.value.trim();
  if (!canDetachTaskCommentAttachments.value || apiClient === undefined || expected === undefined
    || target === undefined || !isStrongTaskEtag(etag) || reason.length === 0
    || !isVisibleCommentAttachment(target.commentId, target.fileId)) return;

  if (!confirmDetachCommentAttachment.value) {
    detachCommentAttachmentConfirmationContext.value = {
      taskId: currentTaskId, commentId: target.commentId, fileId: target.fileId, etag, reason, context: expected,
    };
    confirmDetachCommentAttachment.value = true;
    commentAttachmentNotice.value = '请再次确认解除该附件关联。';
    commentAttachmentProblem.value = undefined;
    return;
  }

  const confirmation = detachCommentAttachmentConfirmationContext.value;
  if (confirmation === undefined || confirmation.taskId !== currentTaskId
    || confirmation.commentId !== target.commentId || confirmation.fileId !== target.fileId
    || confirmation.etag !== etag || confirmation.reason !== reason
    || !sameReadContext(confirmation.context, expected)
    || !taskCommentPermission.value || !taskCommentDetachTaskCapability.value
    || !isVisibleCommentAttachment(target.commentId, target.fileId)) {
    confirmDetachCommentAttachment.value = false;
    detachCommentAttachmentConfirmationContext.value = undefined;
    commentAttachmentNotice.value = '任务、会话、附件或版本已变化，请重新检查并确认。';
    return;
  }

  const generation = commentGeneration;
  detachingCommentAttachment.value = true;
  commentRefreshReadState.value = undefined;
  commentReceiptConfirmed.value = false;
  commentDetachReceiptConfirmed.value = false;
  saveCommentSessionRouteState(currentTaskId, expected, { receiptConfirmed: false, detachReceiptConfirmed: false });
  confirmDetachCommentAttachment.value = false;
  detachCommentAttachmentConfirmationContext.value = undefined;
  commentAttachmentProblem.value = undefined;
  commentAttachmentNotice.value = '';
  try {
    const result = await apiClient.detachTaskCommentAttachment(currentTaskId, target.commentId, target.fileId, etag, reason);
    if (!isCurrentComment(expected, currentTaskId, generation)) {
      retainLateCommentDetachResult(result, currentTaskId, expected);
      return;
    }
    await applyTaskCommentDetachResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    await handleTaskCommentDetachFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) detachingCommentAttachment.value = false;
  }
}

async function recoverTaskCommentAttachmentDetach(): Promise<void> {
  const pending = pendingCommentDetach.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || detachingCommentAttachment.value
    || !taskCommentPermission.value) return;
  const generation = commentGeneration;
  detachingCommentAttachment.value = true;
  commentAttachmentProblem.value = undefined;
  commentAttachmentNotice.value = '正在用原命令键查询附件解绑结果。';
  try {
    const result = await pending.recover();
    if (!isCurrentComment(expected, currentTaskId, generation)) {
      retainLateCommentDetachResult(result, currentTaskId, expected);
      return;
    }
    await applyTaskCommentDetachResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) pendingCommentDetach.value = undefined;
    await handleTaskCommentDetachFailure(error, expected, currentTaskId, generation);
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) detachingCommentAttachment.value = false;
  }
}

async function applyTaskCommentDetachResult(
  result: TaskCommentDetachResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  if (result.kind === 'pending') {
    pendingCommentDetach.value = result;
    commentAttachmentNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '无法确认附件解绑结果。原命令键已保留，请查询原命令状态；请勿再次解绑。'
      : '附件解绑命令已受理，请查询原命令状态。';
    return;
  }

  pendingCommentDetach.value = undefined;
  commentReceiptConfirmed.value = false;
  commentDetachReceiptConfirmed.value = true;
  commentDetailUnreadable.value = true;
  awaitingFreshCommentDetail.value = true;
  detachCommentAttachmentTarget.value = undefined;
  detachCommentAttachmentReason.value = '';
  confirmDetachCommentAttachment.value = false;
  detachCommentAttachmentConfirmationContext.value = undefined;
  commentAttachmentNotice.value = '附件关联已解除，正在刷新任务详情、评论和活动。';
  saveCommentSessionRouteState(currentTaskId, expected, {
    detailIsolated: true,
    receiptConfirmed: false,
    detachReceiptConfirmed: true,
  });
  if (result.kind === 'resource' && isStrongTaskEtag(result.etag)) {
    applyDetachedCommentAuthority(result.data, result.etag, currentTaskId, expected);
  }
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'detachTaskCommentAttachmentV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
  });
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  await refreshCommentDetail(expected, currentTaskId, generation);
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  if (taskQuery.error.value !== null) {
    commentAttachmentNotice.value = '附件关联已解除；任务详情读取失败，成功重试后继续刷新评论与活动。';
  }
}

function applyDetachedCommentAuthority(
  comment: TaskCommentV2,
  etag: string,
  currentTaskId: string,
  expected: TaskReadSessionContext,
): void {
  const detailKey = taskDetailQueryKey.value;
  sessionRuntime.queryClient.setQueryData<ScopedRead<TaskDetailData>>(detailKey, (cached) => {
    const current = currentSessionData(cached);
    if (current === undefined || current.taskId !== currentTaskId || comment.version < current.data.task.version) return cached;
    return {
      ...current,
      data: { ...current.data, etag, task: { ...current.data.task, version: comment.version } },
      ...expected,
    };
  });
}

async function handleTaskCommentDetachFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  const problem = error instanceof PendingCommandFailedError ? error.problem : toDomainApiError(error).problem;
  commentAttachmentProblem.value = problem;
  if (problem.status === 409 || problem.status === 412) {
    commentProjectionGeneration.value += 1;
    confirmDetachCommentAttachment.value = false;
    detachCommentAttachmentConfirmationContext.value = undefined;
    commentAttachmentNotice.value = '任务版本已变化；正在刷新详情。检查后请显式重新确认原附件和原因。';
    commentAttachmentProjectionRefreshPending.value = true;
    commentListUnreadable.value = true;
    awaitingFreshCommentDetail.value = true;
    await refreshCommentDetail(expected, currentTaskId, generation);
    return;
  }
  if (problem.status === 404) {
    detachCommentAttachmentTarget.value = undefined;
    detachCommentAttachmentReason.value = '';
    confirmDetachCommentAttachment.value = false;
    detachCommentAttachmentConfirmationContext.value = undefined;
    await isolateCommentDetail('附件当前不可见，已隐藏旧评论和附件。');
    commentAttachmentNotice.value = '附件当前不可见，已清除解绑草稿。';
    return;
  }
  if (problem.status === 403) {
    detachCommentAttachmentTarget.value = undefined;
    detachCommentAttachmentReason.value = '';
    confirmDetachCommentAttachment.value = false;
    detachCommentAttachmentConfirmationContext.value = undefined;
    commentAttachmentNotice.value = '附件解绑未获授权；当前评论读取权限仍由服务端单独判断。';
    return;
  }
  commentAttachmentNotice.value = problem.title || '附件解绑失败，请检查后重试。';
}

async function downloadTaskCommentAttachment(fileId: string): Promise<void> {
  const apiClient = commentApi;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (apiClient === undefined || expected === undefined || !commentsReadable.value
    || !taskComments.value.some((comment) => comment.attachments.some((attachment) => attachment.fileId === fileId
      && attachment.status === 'AVAILABLE'))
    || downloadingCommentAttachmentFileId.value !== '') return;
  const generation = commentGeneration;
  downloadingCommentAttachmentFileId.value = fileId;
  commentAttachmentProblem.value = undefined;
  commentAttachmentNotice.value = '';
  try {
    const response = await apiClient.downloadTaskCommentAttachment(fileId);
    if (!isCurrentAvailableCommentAttachment(expected, currentTaskId, generation, fileId)) return;
    const blob = await response.blob();
    if (!isCurrentAvailableCommentAttachment(expected, currentTaskId, generation, fileId)) return;
    const url = globalThis.URL.createObjectURL(blob);
    if (!isCurrentAvailableCommentAttachment(expected, currentTaskId, generation, fileId)) {
      globalThis.URL.revokeObjectURL(url);
      return;
    }
    const link = globalThis.document.createElement('a');
    link.href = url;
    link.download = `task-comment-${fileId}`;
    link.click();
    globalThis.window.setTimeout(() => globalThis.URL.revokeObjectURL(url), 0);
    if (isCurrentAvailableCommentAttachment(expected, currentTaskId, generation, fileId)) {
      commentAttachmentNotice.value = '附件下载已开始。';
    }
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    const problem = toDomainApiError(error).problem;
    commentAttachmentProblem.value = problem;
    if (problem.status === 404 && problem.code === 'RESOURCE_NOT_FOUND') {
      hiddenCommentAttachmentFileIds.value = new Set([...hiddenCommentAttachmentFileIds.value, fileId]);
      commentAttachmentNotice.value = '附件当前不可见，已隐藏旧附件并重新读取评论。';
      commentReadProblem.value = undefined;
      commentRefreshVersion.value += 1;
    } else {
      commentAttachmentNotice.value = '附件下载失败；请刷新评论后重试。';
    }
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) downloadingCommentAttachmentFileId.value = '';
  }
}

function isCurrentAvailableCommentAttachment(
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  fileId: string,
): boolean {
  return isCurrentComment(expected, currentTaskId, generation)
    && commentsReadable.value
    && !hiddenCommentAttachmentFileIds.value.has(fileId)
    && taskComments.value.some((comment) => comment.attachments.some((attachment) => attachment.fileId === fileId
      && attachment.status === 'AVAILABLE'));
}

function loadMoreTaskComments(): void {
  if (!commentsReadable.value || !taskCommentsHasNextPage.value || taskCommentsQuery.isFetchingNextPage.value) return;
  void taskCommentsQuery.fetchNextPage();
}

type CommentReadKind = 'comments' | 'activity';

function beginCommentRead(kind: CommentReadKind): number {
  commentReadAttemptVersions[kind] += 1;
  return commentReadAttemptVersions[kind];
}

function isLatestCommentRead(kind: CommentReadKind, attempt: number): boolean {
  return commentReadAttemptVersions[kind] === attempt;
}

async function retryTaskComments(): Promise<void> {
  if (!commentsReadable.value || awaitingFreshCommentDetail.value || taskCommentsQuery.isFetching.value) return;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const generation = commentGeneration;
  const routeGeneration = commentRouteGeneration.value;
  const projectionGeneration = commentProjectionGeneration.value;
  if (expected === undefined) return;
  const readAttempt = beginCommentRead('comments');
  commentReadProblem.value = undefined;
  commentReadNotice.value = '';
  try {
    const result = await taskCommentsQuery.refetch();
    if (!isCurrentComment(expected, currentTaskId, generation)
      || routeGeneration !== commentRouteGeneration.value
      || projectionGeneration !== commentProjectionGeneration.value
      || awaitingFreshCommentDetail.value
      || !isLatestCommentRead('comments', readAttempt)) return;
    if (result.isError) {
      commentReadProblem.value = toDomainApiError(result.error).problem;
      if (commentCursorResetPending.value) commentReadNotice.value = '最新评论读取失败，请重试。';
    } else if (commentCursorResetPending.value && result.data !== undefined) {
      commentCursorResetPending.value = false;
      commentReadNotice.value = '已从最新评论重新读取。';
    }
    const currentPages = result.data?.pages ?? [];
    const currentReadAccepted = result.isSuccess && !result.isError
      && acceptCurrentTaskCommentRead(currentTaskId, expected, generation, routeGeneration, currentPages);
    recordCommentRefreshRead('comments', result.isSuccess && !result.isError && currentReadAccepted, readAttempt);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)
      || routeGeneration !== commentRouteGeneration.value
      || projectionGeneration !== commentProjectionGeneration.value
      || awaitingFreshCommentDetail.value
      || !isLatestCommentRead('comments', readAttempt)) return;
    commentReadProblem.value = toDomainApiError(error).problem;
    recordCommentRefreshRead('comments', false, readAttempt);
  }
}

async function resetTaskCommentsCursor(): Promise<void> {
  if (awaitingFreshCommentDetail.value || taskCommentsQuery.isFetching.value) return;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const generation = commentGeneration;
  const routeGeneration = commentRouteGeneration.value;
  const projectionGeneration = commentProjectionGeneration.value;
  if (expected === undefined) return;
  const readAttempt = beginCommentRead('comments');
  commentReadProblem.value = undefined;
  commentReadNotice.value = '正在从最新评论重新读取。';
  try {
    await sessionRuntime.queryClient.resetQueries(
      { queryKey: taskCommentQueryKey.value, exact: true },
      { throwOnError: true },
    );
    if (!isCurrentComment(expected, currentTaskId, generation)
      || routeGeneration !== commentRouteGeneration.value
      || projectionGeneration !== commentProjectionGeneration.value
      || awaitingFreshCommentDetail.value
      || !isLatestCommentRead('comments', readAttempt)) return;
    if (taskCommentsQuery.isError.value || taskCommentsQuery.data.value === undefined) {
      const error = taskCommentsQuery.error.value;
      if (error !== null) throw error;
      throw new Error('The latest task comments were not returned.');
    }
    if (!acceptCurrentTaskCommentRead(
      currentTaskId,
      expected,
      generation,
      routeGeneration,
      taskCommentsQuery.data.value.pages,
    )) throw new SessionEpochChangedError();
    commentReadProblem.value = undefined;
    commentCursorResetPending.value = false;
    commentReadNotice.value = '已从最新评论重新读取。';
    recordCommentRefreshRead('comments', true, readAttempt);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)
      || routeGeneration !== commentRouteGeneration.value
      || projectionGeneration !== commentProjectionGeneration.value
      || awaitingFreshCommentDetail.value
      || !isLatestCommentRead('comments', readAttempt)) return;
    commentReadProblem.value = toDomainApiError(error).problem;
    commentCursorResetPending.value = true;
    commentReadNotice.value = '最新评论读取失败，请重试。';
    recordCommentRefreshRead('comments', false, readAttempt);
  }
}

async function retryTaskActivity(): Promise<void> {
  if (activityQuery.isFetching.value) return;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const generation = commentGeneration;
  if (expected === undefined) return;
  const readAttempt = beginCommentRead('activity');
  refreshingTaskActivity.value = true;
  try {
    const result = await activityQuery.refetch();
    if (!isCurrentComment(expected, currentTaskId, generation) || !isLatestCommentRead('activity', readAttempt)) return;
    recordCommentRefreshRead('activity', result.isSuccess && !result.isError, readAttempt);
  } catch {
    if (isCurrentComment(expected, currentTaskId, generation) && isLatestCommentRead('activity', readAttempt)) {
      recordCommentRefreshRead('activity', false, readAttempt);
    }
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation) && isLatestCommentRead('activity', readAttempt)) {
      refreshingTaskActivity.value = false;
    }
  }
}

function recordCommentRefreshRead(kind: CommentReadKind, succeeded: boolean, attempt = commentReadAttemptVersions[kind]): void {
  if (!isLatestCommentRead(kind, attempt)) return;
  const refresh = commentRefreshReadState.value;
  if (refresh === undefined
    || refresh.taskId !== taskId.value
    || !sameReadContext(refresh.context, sessionContext.value)
    || !isCurrentSession(refresh.context)) return;
  if (kind === 'comments') refresh.commentsRead = succeeded;
  else refresh.activityRead = succeeded;

  if (refresh.commentsRead === true && refresh.activityRead === true) {
    if (refresh.purpose === 'detach' && commentDetachReceiptConfirmed.value) {
      commentAttachmentNotice.value = '附件关联已解除，任务详情、评论和活动已重新读取。';
    } else if (commentReceiptConfirmed.value) {
      commentNotice.value = '评论发布已确认，任务详情、评论和活动已重新读取。';
    }
  } else if ((refresh.commentsRead === false || refresh.activityRead === false)
    && refresh.purpose === 'detach' && commentDetachReceiptConfirmed.value) {
    commentAttachmentNotice.value = '附件关联已解除；评论或活动读取失败，请使用对应重试入口。';
  } else if ((refresh.commentsRead === false || refresh.activityRead === false) && commentReceiptConfirmed.value) {
    commentNotice.value = '评论发布已确认；评论或活动读取失败，请使用对应重试入口。';
  }
}

interface CommentQueryReadWaiter {
  readonly promise: Promise<{ readonly isError: boolean; readonly error: unknown }>;
  readonly cancel: () => void;
}

function waitForQueryRead(queryKey: readonly unknown[]): CommentQueryReadWaiter {
  const queryCache = sessionRuntime.queryClient.getQueryCache();
  const initialQuery = queryCache.find({ queryKey, exact: true });
  const initialDataUpdates = initialQuery?.state.dataUpdateCount ?? 0;
  const initialErrorUpdates = initialQuery?.state.errorUpdateCount ?? 0;

  let complete!: (result: { readonly isError: boolean; readonly error: unknown }) => void;
  let unsubscribe: () => void = () => {};
  let cancelled = false;
  const promise = new Promise<{ readonly isError: boolean; readonly error: unknown }>((resolve) => {
    complete = resolve;
  });
  const cancel = (): void => {
    if (cancelled) return;
    cancelled = true;
    unsubscribe();
    commentReadWaiterCancels.delete(cancel);
    complete({ isError: true, error: new SessionEpochChangedError() });
  };
  commentReadWaiterCancels.add(cancel);

  const finish = (result: { readonly isError: boolean; readonly error: unknown }): void => {
    if (cancelled) return;
    cancelled = true;
    unsubscribe();
    commentReadWaiterCancels.delete(cancel);
    complete(result);
  };
  const completeAfterRefresh = (): void => {
    if (cancelled) return;
    const query = queryCache.find({ queryKey, exact: true });
    if (query === undefined
      || query.state.fetchStatus !== 'idle'
      || (query.state.dataUpdateCount <= initialDataUpdates
        && query.state.errorUpdateCount <= initialErrorUpdates)) return;
    finish({ isError: query.state.status === 'error', error: query.state.error });
  };
  unsubscribe = queryCache.subscribe((event) => {
    if (event.type !== 'updated'
      || (event.action.type !== 'success' && event.action.type !== 'error')) return;
    completeAfterRefresh();
  });
  completeAfterRefresh();

  return { promise, cancel };
}

function cancelCommentReadWaiters(): void {
  for (const cancel of [...commentReadWaiterCancels]) cancel();
}

async function refreshCommentReadsAfterDetail(
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  commentsRead: CommentQueryReadWaiter,
  activityRead: CommentQueryReadWaiter,
  commentsReadAttempt: number,
  activityReadAttempt: number,
): Promise<void> {
  await nextTick();
  if (!isCurrentComment(expected, currentTaskId, generation)) {
    commentsRead.cancel();
    activityRead.cancel();
    return;
  }
  const [commentsResult, activityResult] = await Promise.all([commentsRead.promise, activityRead.promise]);
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  if (isLatestCommentRead('comments', commentsReadAttempt)) {
    if (commentsResult.isError) {
      commentReadProblem.value = toDomainApiError(commentsResult.error).problem;
      commentReadNotice.value = '评论读取失败，请重试。';
      recordCommentRefreshRead('comments', false, commentsReadAttempt);
    } else {
      commentReadProblem.value = undefined;
      commentReadNotice.value = '';
      recordCommentRefreshRead('comments', true, commentsReadAttempt);
    }
  }
  if (isLatestCommentRead('activity', activityReadAttempt)) {
    recordCommentRefreshRead('activity', !activityResult.isError, activityReadAttempt);
  }
}

async function publishTaskComment(): Promise<void> {
  const apiClient = commentApi;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  const etag = taskEtag.value;
  const body = commentDraft.value;
  const fileIds = [...commentAttachmentFileIds.value];
  if (!canPublishTaskComment.value || apiClient === undefined || expected === undefined || !isStrongTaskEtag(etag)) return;

  if (!commentNeedsConfirmation.value) {
    commentConfirmationContext.value = { taskId: currentTaskId, etag, body, fileIds, context: expected };
    commentNeedsConfirmation.value = true;
    commentNotice.value = '请检查评论正文并再次确认发布。';
    commentProblem.value = undefined;
    return;
  }

  const confirmation = commentConfirmationContext.value;
  if (confirmation === undefined
    || confirmation.taskId !== currentTaskId
    || confirmation.etag !== etag
    || confirmation.body !== body
    || confirmation.fileIds.join('\u0000') !== fileIds.join('\u0000')
    || !sameReadContext(confirmation.context, expected)
    || !taskCommentPermission.value
    || !taskCommentTaskCapability.value) {
    commentNeedsConfirmation.value = false;
    commentConfirmationContext.value = undefined;
    commentNotice.value = '任务、会话、正文或版本已变化，请检查后重新确认。';
    return;
  }

  const generation = commentGeneration;
  publishingComment.value = true;
  commentRefreshReadState.value = undefined;
  commentReceiptConfirmed.value = false;
  commentDetachReceiptConfirmed.value = false;
  saveCommentSessionRouteState(currentTaskId, expected, { receiptConfirmed: false, detachReceiptConfirmed: false });
  commentProblem.value = undefined;
  commentNotice.value = '';
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  try {
    const result = await apiClient.createTaskComment(currentTaskId, etag, body, fileIds);
    if (!isCurrentComment(expected, currentTaskId, generation)) {
      retainLateCommentResult(result, currentTaskId, expected);
      return;
    }
    await applyTaskCommentResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) {
      pendingComment.value = undefined;
      commentResultUnknown.value = false;
      saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: false });
    }
    await handleTaskCommentFailure(error, expected, currentTaskId, generation, 'submit');
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) publishingComment.value = false;
  }
}

async function recoverTaskComment(): Promise<void> {
  const pending = pendingComment.value;
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (pending === undefined || expected === undefined || publishingComment.value || !taskCommentPermission.value) return;
  const generation = commentGeneration;
  publishingComment.value = true;
  commentProblem.value = undefined;
  commentNotice.value = '正在用原命令键查询评论发布结果。';
  try {
    const result = await pending.recover();
    if (!isCurrentComment(expected, currentTaskId, generation)) {
      retainLateCommentResult(result, currentTaskId, expected);
      return;
    }
    await applyTaskCommentResult(result, expected, currentTaskId, generation);
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    if (error instanceof PendingCommandFailedError) {
      pendingComment.value = undefined;
      commentResultUnknown.value = false;
      saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: false });
    }
    await handleTaskCommentFailure(error, expected, currentTaskId, generation, 'recovery');
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) publishingComment.value = false;
  }
}

async function retryCommentDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (expected === undefined || !awaitingFreshCommentDetail.value
    || refreshingCommentDetail.value || taskQuery.isFetching.value) return;
  const generation = commentGeneration;
  await refreshCommentDetail(expected, currentTaskId, generation);
}

async function applyTaskCommentResult(
  result: TaskCommentResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  commentProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingComment.value = result;
    commentResultUnknown.value = result.state === 'RESULT_UNKNOWN';
    if (commentResultUnknown.value) {
      saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: true });
      commentNotice.value = '无法确认评论发布结果。原命令键已保留，请查询原命令状态；请勿再次发布。';
    } else {
      commentNotice.value = '评论发布命令已受理，请查询原命令状态。';
    }
    return;
  }

  pendingComment.value = undefined;
  commentResultUnknown.value = false;
  commentReceiptConfirmed.value = true;
  commentDetachReceiptConfirmed.value = false;
  commentDraft.value = '';
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  commentNotice.value = '评论发布已确认，正在刷新任务详情、评论和活动。';
  commentAttachmentFileIdsDraft.value = '';
  commentDetailUnreadable.value = true;
  awaitingFreshCommentDetail.value = true;
  commentReceiptConfirmed.value = true;
  saveCommentSessionRouteState(currentTaskId, expected, {
    detailIsolated: true,
    resultUnknown: false,
    receiptConfirmed: true,
    detachReceiptConfirmed: false,
  });

  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const activityKey = [...taskReadQueryKey('tasks:activity', currentTaskId, expected), activityRefreshVersion.value];
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: activityKey, exact: true }, { revert: false });
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'createTaskCommentV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
  });
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  await refreshCommentDetail(expected, currentTaskId, generation);
}

async function refreshCommentDetail(
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  refreshingCommentDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleCommentDetailReadFailure(refreshed.error, expected, currentTaskId);
      commentProblem.value = toDomainApiError(refreshed.error).problem;
      commentNotice.value = commentReceiptConfirmed.value
        ? '评论发布已确认，最新任务详情读取失败；成功重试前继续隐藏旧数据。'
        : commentResultUnknown.value
          ? '无法确认评论发布结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
          : '最新任务详情读取失败；成功重试前不会提交评论。';
      return;
    }
    allowFreshCommentDetail();
  } catch (error) {
    if (!isCurrentComment(expected, currentTaskId, generation)) return;
    handleCommentDetailReadFailure(error, expected, currentTaskId);
    commentProblem.value = toDomainApiError(error).problem;
    commentNotice.value = commentReceiptConfirmed.value
      ? '评论发布已确认，最新任务详情读取失败；成功重试前继续隐藏旧数据。'
      : commentResultUnknown.value
        ? '无法确认评论发布结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
        : '最新任务详情读取失败；成功重试前不会提交评论。';
  } finally {
    if (isCurrentComment(expected, currentTaskId, generation)) refreshingCommentDetail.value = false;
  }
}

function allowFreshCommentDetail(): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  const wasWaiting = awaitingFreshCommentDetail.value || commentDetailUnreadable.value;
  if (!wasWaiting) return;
  if (commentAttachmentProjectionRefreshPending.value) commentProjectionGeneration.value += 1;
  const nextCommentQueryKey = [...taskCommentQueryKey.value.slice(0, -1), commentRefreshVersion.value + 1];
  const nextActivityQueryKey = [
    ...taskReadQueryKey('tasks:activity', latestDetail.taskId, queryContext.value),
    activityRefreshVersion.value + 1,
  ];
  const commentsReadAttempt = beginCommentRead('comments');
  const activityReadAttempt = beginCommentRead('activity');
  const commentsRead = waitForQueryRead(nextCommentQueryKey);
  const activityRead = waitForQueryRead(nextActivityQueryKey);
  commentDetailUnreadable.value = false;
  awaitingFreshCommentDetail.value = false;
  commentRefreshReadState.value = {
    taskId: latestDetail.taskId,
    context: queryContext.value,
    purpose: commentDetachReceiptConfirmed.value ? 'detach' : 'publish',
  };
  saveCommentSessionRouteState(latestDetail.taskId, queryContext.value, { detailIsolated: false });
  commentProblem.value = undefined;
  commentReadProblem.value = undefined;
  commentRefreshVersion.value += 1;
  activityRefreshVersion.value += 1;
  if (commentResultUnknown.value) {
    commentNotice.value = '无法确认评论发布结果。原命令键和本会话恢复关联已保留；请勿重新发布。';
  } else if (commentReceiptConfirmed.value) {
    commentNotice.value = '评论发布已确认，正在刷新任务详情、评论和活动。';
  } else {
    commentNotice.value = '任务详情已刷新；检查评论草稿后可重新确认发布。';
  }
  void refreshCommentReadsAfterDetail(
    queryContext.value,
    latestDetail.taskId,
    commentGeneration,
    commentsRead,
    activityRead,
    commentsReadAttempt,
    activityReadAttempt,
  );
}

async function isolateCommentDetail(notice: string): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (expected === undefined || !isCurrentSession(expected)) return;
  commentDetailUnreadable.value = true;
  awaitingFreshCommentDetail.value = true;
  commentNeedsConfirmation.value = false;
  commentConfirmationContext.value = undefined;
  commentReadNotice.value = notice;
  saveCommentSessionRouteState(currentTaskId, expected, { detailIsolated: true });
  activityRefreshVersion.value += 1;
  if (refreshingCommentDetail.value) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: taskReadQueryKey('tasks:detail', currentTaskId, expected), exact: true }, { revert: false });
  await sessionRuntime.queryClient.cancelQueries({ queryKey: taskReadQueryKey('tasks:activity', currentTaskId, expected), exact: false }, { revert: false });
  if (!isCurrentSession(expected) || taskId.value !== currentTaskId) return;
  const generation = commentGeneration;
  await refreshCommentDetail(expected, currentTaskId, generation);
}

function handleCommentDetailReadFailure(error: unknown, expected: TaskReadSessionContext, currentTaskId: string): void {
  const status = toDomainApiError(error).problem.status;
  if (status === 403 || status === 404) {
    commentDetailUnreadable.value = true;
    awaitingFreshCommentDetail.value = true;
    saveCommentSessionRouteState(currentTaskId, expected, { detailIsolated: true });
    commentNeedsConfirmation.value = false;
    commentConfirmationContext.value = undefined;
  }
}

async function handleTaskCommentFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  source: 'submit' | 'recovery',
): Promise<void> {
  if (!isCurrentComment(expected, currentTaskId, generation)) return;
  const problem = error instanceof PendingCommandFailedError ? error.problem : toDomainApiError(error).problem;
  if (problem.status === 409 || problem.status === 412) {
    pendingComment.value = undefined;
    commentResultUnknown.value = false;
    commentNeedsConfirmation.value = false;
    commentConfirmationContext.value = undefined;
    commentProblem.value = problem;
    commentNotice.value = '任务版本已变化，评论草稿已保留；正在刷新详情，刷新后请再次确认发布。';
    saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: false });
    awaitingFreshCommentDetail.value = true;
    await refreshCommentDetail(expected, currentTaskId, generation);
    return;
  }
  commentProblem.value = problem;
  if (problem.status === 403 && source === 'submit') {
    pendingComment.value = undefined;
    commentCommandDenied.value = true;
    commentNeedsConfirmation.value = false;
    commentConfirmationContext.value = undefined;
    saveCommentSessionRouteState(currentTaskId, expected, { commandDenied: true });
    commentNotice.value = '评论发布被拒绝，已停用本会话中的评论写入口。';
    return;
  }
  if (problem.status === 404) {
    commentResultUnknown.value = source === 'recovery' || pendingComment.value !== undefined;
    if (commentResultUnknown.value) {
      saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: true, detailIsolated: true });
      commentNotice.value = '无法确认评论发布结果。原命令键和本会话恢复关联已保留；请勿重新发布。';
    } else {
      commentNotice.value = '当前任务不可见，正在按现有权限重新读取。';
    }
    await isolateCommentDetail(commentNotice.value);
    return;
  }
  if (source === 'recovery') {
    commentResultUnknown.value = true;
    saveCommentSessionRouteState(currentTaskId, expected, { resultUnknown: true });
    commentNotice.value = problem.status === 403
      ? '未获授权查询评论发布结果；原命令键和恢复关联已保留，请稍后重试查询。'
      : '评论发布结果仍待确认；保留原命令键，请勿再次发布。';
    return;
  }
  commentNotice.value = problem.title || '评论未发布，请检查后重试。';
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

async function retryUpdateDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentTaskId = taskId.value;
  if (!awaitingFreshUpdateDetail.value || expected === undefined || refreshingUpdateDetail.value || taskQuery.isFetching.value) return;
  const generation = updateGeneration;
  const requiresReconfirmation = !updateReceiptConfirmed.value;
  const activityWasEnabled = activityQueryEnabled.value;
  refreshingUpdateDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleUpdateDetailReadFailure(refreshed.error, expected, currentTaskId);
      updateProblem.value = toDomainApiError(refreshed.error).problem;
      updateNotice.value = updateReceiptConfirmed.value
        ? '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。'
        : '最新任务详情读取失败；成功重试前不会提交更新命令。';
      return;
    }
    allowFreshUpdateDetail(requiresReconfirmation);
  } catch (error) {
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    handleUpdateDetailReadFailure(error, expected, currentTaskId);
    updateProblem.value = toDomainApiError(error).problem;
    updateNotice.value = updateReceiptConfirmed.value
      ? '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。'
      : '最新任务详情读取失败；成功重试前不会提交更新命令。';
  } finally {
    if (isCurrentUpdate(expected, currentTaskId, generation)) refreshingUpdateDetail.value = false;
  }
  if (updateReceiptConfirmed.value && activityWasEnabled && activityQueryEnabled.value) {
    try {
      await activityQuery.refetch();
    } catch {
      // The confirmed update remains successful when its activity read fails.
    }
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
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

async function applyTaskUpdateResult(
  result: TaskUpdateResult,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
  updateProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingUpdate.value = result;
    updateEditing.value = false;
    updateDraftBaseline.value = undefined;
    needsUpdateConfirmation.value = false;
    updateConfirmationContext.value = undefined;
    updateNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '保存结果尚未确认，请查询原命令状态；请勿再次提交。'
      : '保存命令已受理，请查询原命令状态。';
    return;
  }

  pendingUpdate.value = undefined;
  updateEditing.value = false;
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  updateTitle.value = '';
  updateDescription.value = '';
  updatePriority.value = '';
  updateDueAt.value = '';
  updateProgress.value = '';
  editedUpdateFields.value = new Set();
  updateDraftBaseline.value = undefined;
  updateReceiptConfirmed.value = true;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previousActivityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value,
  ];
  const canReadTaskDetail = sessionSnapshot.value.status === 'authenticated'
    && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true;
  updateNotice.value = result.kind === 'resource'
    ? `更新命令已确认，任务当前状态为 ${result.data.status}。正在刷新详情。`
    : '更新命令已确认，正在刷新任务详情。';
  awaitingFreshUpdateDetail.value = canReadTaskDetail;
  updateDetailUnreadable.value = !canReadTaskDetail || result.kind === 'succeeded-receipt';

  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
  if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'updateTaskV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
  });
  if (!isCurrentUpdate(expected, currentTaskId, generation)) return;

  if (result.kind === 'resource' && !updateDetailUnreadable.value) {
    const cached = currentSessionData(sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey));
    const detailToKeep: ScopedRead<TaskDetailData> = cached !== undefined
      && cached.data.task.version > result.data.version
      ? cached
      : {
        taskId: currentTaskId,
        data: { task: result.data, ...(result.etag === undefined ? {} : { etag: result.etag }) },
        ...expected,
      };
    sessionRuntime.queryClient.setQueryData(detailKey, detailToKeep);
  }

  if (!canReadTaskDetail) {
    updateNotice.value = '更新命令已确认。当前身份没有任务详情读取权限。';
    return;
  }

  refreshingUpdateDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleUpdateDetailReadFailure(refreshed.error, expected, currentTaskId);
      updateProblem.value = toDomainApiError(refreshed.error).problem;
      updateNotice.value = '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。';
      return;
    }
    allowFreshUpdateDetail(false);
  } catch (error) {
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    handleUpdateDetailReadFailure(error, expected, currentTaskId);
    updateProblem.value = toDomainApiError(error).problem;
    updateNotice.value = '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。';
    return;
  } finally {
    if (isCurrentUpdate(expected, currentTaskId, generation)) refreshingUpdateDetail.value = false;
  }

  if (result.kind === 'resource' && activityQueryEnabled.value) {
    try {
      await activityQuery.refetch();
    } catch {
      // The confirmed update remains successful when its activity read fails.
    }
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
  }
}

async function applyDependencyResult(
  result: TaskDependencyResult,
  operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2',
  dependsOnTaskId: string,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;
  dependencyProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingDependency.value = result;
    dependencyResultUnknown.value ||= result.state === 'RESULT_UNKNOWN';
    if (dependencyResultUnknown.value) {
      saveDependencySessionRouteState(currentTaskId, expected, { resultUnknown: true });
    }
    dependencyNotice.value = dependencyResultUnknown.value
      ? '无法确认依赖变更结果。原命令键和本会话恢复关联已保留；请勿重新提交。'
      : '依赖变更命令已受理，请查询原命令状态。';
    return;
  }

  const wasDetailUnreadable = dependencyDetailUnreadable.value;
  pendingDependency.value = undefined;
  dependencyReceiptConfirmed.value = true;
  dependencyResultUnknown.value = false;
  saveDependencySessionRouteState(currentTaskId, expected, { resultUnknown: false });
  needsDependencyAddConfirmation.value = false;
  needsDependencyRemoveConfirmation.value = false;
  dependencyConfirmationContext.value = undefined;
  if (operationId === 'addTaskDependencyV2') dependencyAddTarget.value = '';
  if (operationId === 'removeTaskDependencyV2') {
    dependencyRemoveTarget.value = undefined;
    dependencyRemoveReason.value = '';
  }

  const canReadTaskDetail = taskListReadPermission.value;
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const previousActivityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value,
  ];
  dependencyReceiptConfirmed.value = true;
  dependencyDetailUnreadable.value = wasDetailUnreadable || (result.kind === 'succeeded-receipt' && canReadTaskDetail);
  awaitingFreshDependencyDetail.value = canReadTaskDetail;
  dependencyRefreshNeedsConfirmation.value = false;
  dependencyNotice.value = result.kind === 'resource'
    ? `依赖变更已确认，任务当前状态为 ${result.data.status}。正在刷新详情。`
    : canReadTaskDetail ? '依赖变更已确认，正在刷新任务详情。' : '依赖变更已确认。';

  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: previousActivityKey, exact: true }, { revert: false });
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId,
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentTaskId,
    dependentTaskIds: { kind: 'known', ids: [dependsOnTaskId] },
  });
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;

  if (result.kind === 'resource' && !dependencyDetailUnreadable.value) {
    const cached = currentSessionData(sessionRuntime.queryClient.getQueryData<ScopedRead<TaskDetailData>>(detailKey));
    const detailToKeep: ScopedRead<TaskDetailData> = cached !== undefined
      && cached.data.task.version > result.data.version
      ? cached
      : {
        taskId: currentTaskId,
        data: { task: result.data, ...(result.etag === undefined ? {} : { etag: result.etag }) },
        ...expected,
      };
    sessionRuntime.queryClient.setQueryData(detailKey, detailToKeep);
  }

  if (!canReadTaskDetail) {
    dependencyNotice.value = '依赖变更已确认。当前身份没有任务详情读取权限。';
    return;
  }

  refreshingDependencyDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleDependencyDetailReadFailure(refreshed.error, expected, currentTaskId);
      dependencyProblem.value = toDomainApiError(refreshed.error).problem;
      dependencyNotice.value = '依赖变更已确认，最新任务详情读取失败；成功重试前保留回执。';
      return;
    }
    allowFreshDependencyDetail(false);
  } catch (error) {
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    handleDependencyDetailReadFailure(error, expected, currentTaskId);
    dependencyProblem.value = toDomainApiError(error).problem;
    dependencyNotice.value = '依赖变更已确认，最新任务详情读取失败；成功重试前保留回执。';
  } finally {
    if (isCurrentDependency(expected, currentTaskId, generation)) refreshingDependencyDetail.value = false;
  }
  // A successful query-cache event releases the detail barrier and changes the
  // activity key, which starts exactly one authorized activity read.
}

async function handleDependencyFailure(
  error: unknown,
  operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2',
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  source: 'submit' | 'recovery',
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  dependencyProblem.value = problem;
  if (problem.status === 409 || problem.status === 412) {
    pendingDependency.value = undefined;
    dependencyResultUnknown.value = false;
    saveDependencySessionRouteState(currentTaskId, expected, { resultUnknown: false });
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    awaitingFreshDependencyDetail.value = true;
    dependencyRefreshNeedsConfirmation.value = true;
    dependencyNotice.value = '任务信息已变化，已停止本次依赖变更。正在刷新详情；检查最新依赖后再次确认。';
    await refreshDependencyDetailForCurrentSession(expected, currentTaskId, generation, true);
    return;
  }

  if (problem.status === 403 && source === 'submit') {
    pendingDependency.value = undefined;
    dependencyCommandDenied.value = true;
    saveDependencySessionRouteState(currentTaskId, expected, { commandDenied: true });
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
    dependencyNotice.value = '依赖变更操作被拒绝，已停用本会话中的依赖写入口。';
    return;
  }

  if (problem.status === 404) {
    if (source === 'recovery') {
      dependencyResultUnknown.value = true;
      saveDependencySessionRouteState(currentTaskId, expected, { resultUnknown: true });
    } else {
      pendingDependency.value = undefined;
    }
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
    const wasUnreadable = dependencyDetailUnreadable.value;
    dependencyDetailUnreadable.value = true;
    awaitingFreshDependencyDetail.value = true;
    saveDependencySessionRouteState(currentTaskId, expected, { detailIsolated: true });
    if (!wasUnreadable) activityRefreshVersion.value += 1;
    dependencyNotice.value = source === 'recovery'
      ? '无法确认依赖变更结果。原命令键和本会话恢复关联已保留；请勿重新提交，当前详情、依赖和活动已隔离。'
      : '任务当前不可见，已隔离旧详情、依赖和活动；正在按当前权限重读。';
    await cancelDependencyReads(expected, currentTaskId, generation);
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    await refreshDependencyDetailForCurrentSession(expected, currentTaskId, generation);
    return;
  }

  dependencyNotice.value = problem.title || '依赖变更未完成，请检查后重试。';
  if (problem.status === 403 && source === 'recovery') {
    dependencyNotice.value = '未获授权查询依赖变更结果；原命令键和恢复关联已保留，请稍后重试查询。';
  }
  if (operationId === 'removeTaskDependencyV2' && !dependencyRemoveEnabled.value) {
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
  }
}

async function cancelDependencyReads(expected: TaskReadSessionContext, currentTaskId: string, generation: number): Promise<void> {
  const detailKey = taskReadQueryKey('tasks:detail', currentTaskId, expected);
  const activityKey = [
    ...taskReadQueryKey('tasks:activity', currentTaskId, expected),
    activityRefreshVersion.value - 1,
  ];
  await sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;
  await sessionRuntime.queryClient.cancelQueries({ queryKey: activityKey, exact: true }, { revert: false });
}

async function refreshDependencyDetailForCurrentSession(
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
  requireReconfirmation = false,
): Promise<void> {
  if (!isCurrentDependency(expected, currentTaskId, generation)) return;
  refreshingDependencyDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleDependencyDetailReadFailure(refreshed.error, expected, currentTaskId);
      dependencyProblem.value = toDomainApiError(refreshed.error).problem;
      dependencyNotice.value = dependencyResultUnknown.value
        ? '无法确认依赖变更结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
        : '当前任务详情读取失败，成功重试前继续隐藏旧详情。';
      return;
    }
    allowFreshDependencyDetail(requireReconfirmation);
  } catch (error) {
    if (!isCurrentDependency(expected, currentTaskId, generation)) return;
    handleDependencyDetailReadFailure(error, expected, currentTaskId);
    dependencyProblem.value = toDomainApiError(error).problem;
    dependencyNotice.value = dependencyResultUnknown.value
      ? '无法确认依赖变更结果。原命令键已保留；详情读取失败，成功重试前继续隐藏旧数据。'
      : '当前任务详情读取失败，成功重试前继续隐藏旧详情。';
  } finally {
    if (isCurrentDependency(expected, currentTaskId, generation)) refreshingDependencyDetail.value = false;
  }
}

function handleDependencyDetailReadFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
): void {
  const status = toDomainApiError(error).problem.status;
  if (status !== 403 && status !== 404) return;
  const wasUnreadable = dependencyDetailUnreadable.value;
  dependencyDetailUnreadable.value = true;
  awaitingFreshDependencyDetail.value = true;
  saveDependencySessionRouteState(currentTaskId, expected, { detailIsolated: true });
  if (!wasUnreadable) activityRefreshVersion.value += 1;
}

function allowFreshDependencyDetail(requireReconfirmation: boolean): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  const wasWaiting = awaitingFreshDependencyDetail.value || dependencyDetailUnreadable.value;
  if (!wasWaiting) return;
  const hadReceipt = dependencyReceiptConfirmed.value;
  reconcileDependencyRemoveDraft(latestDetail.data.task);
  dependencyDetailUnreadable.value = false;
  awaitingFreshDependencyDetail.value = false;
  dependencyRefreshNeedsConfirmation.value = false;
  dependencyProblem.value = undefined;
  const context = sessionContext.value;
  if (context !== undefined) saveDependencySessionRouteState(latestDetail.taskId, context, { detailIsolated: false });
  if (wasWaiting) activityRefreshVersion.value += 1;

  if (dependencyResultUnknown.value) {
    dependencyNotice.value = '无法确认依赖变更结果。原命令键和本会话恢复关联已保留；请勿重新提交。';
    return;
  }
  if (dependencyCommandDenied.value) {
    dependencyNotice.value = '依赖变更操作被拒绝，已停用本会话中的依赖写入口。';
    return;
  }
  if (hadReceipt) {
    dependencyReceiptConfirmed.value = false;
    dependencyNotice.value = `依赖变更已确认，当前任务状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  if (!requireReconfirmation) {
    dependencyNotice.value = '任务详情已按当前权限刷新。';
    return;
  }

  const intent = dependencyConfirmationContext.value;
  const targetTaskId = intent?.dependsOnTaskId;
  const draftStillMatches = intent !== undefined
    && intent.taskId === latestDetail.taskId
    && sameReadContext(intent.context, context)
    && (intent.operationId === 'addTaskDependencyV2'
      ? dependencyAddTarget.value === intent.dependsOnTaskId
      : dependencyRemoveTarget.value?.id === intent.dependsOnTaskId
        && dependencyRemoveReason.value.trim() === intent.reason);
  const validOperation = intent !== undefined
    && canConfirmDependencyAfterFreshRead(intent.operationId, targetTaskId, latestDetail.data.etag);
  if (intent === undefined || targetTaskId === undefined || !draftStillMatches || !validOperation
    || !isStrongTaskEtag(latestDetail.data.etag) || context === undefined) {
    needsDependencyAddConfirmation.value = false;
    needsDependencyRemoveConfirmation.value = false;
    dependencyConfirmationContext.value = undefined;
    dependencyNotice.value = '任务依赖已更新，原操作条件不再有效；请检查详情后重新选择。';
    return;
  }
  dependencyConfirmationContext.value = {
    operationId: intent.operationId,
    taskId: latestDetail.taskId,
    dependsOnTaskId: targetTaskId,
    etag: latestDetail.data.etag,
    reason: intent.reason,
    context,
  };
  needsDependencyAddConfirmation.value = intent.operationId === 'addTaskDependencyV2';
  needsDependencyRemoveConfirmation.value = intent.operationId === 'removeTaskDependencyV2';
  dependencyNotice.value = '任务详情已刷新，请检查最新依赖和原因后再次确认。';
}

function reconcileDependencyRemoveDraft(currentTask: TaskV2): void {
  const draft = dependencyRemoveTarget.value;
  if (draft === undefined) return;

  const currentDependency = currentTask.dependencies.find((dependency) =>
    dependency.visibility === 'VISIBLE' && dependency.taskId === draft.id);
  const visibleDependency = currentDependency?.visibility === 'VISIBLE' ? currentDependency : undefined;
  const canKeepDraft = dependencyRemovePermission.value
    && hasTaskCapability(currentTask.capabilities, 'task.removeDependency')
    && visibleDependency !== undefined;

  if (!canKeepDraft) {
    dependencyRemoveTarget.value = undefined;
    dependencyRemoveReason.value = '';
    needsDependencyRemoveConfirmation.value = false;
    if (dependencyConfirmationContext.value?.operationId === 'removeTaskDependencyV2') {
      dependencyConfirmationContext.value = undefined;
    }
    return;
  }

  // Always render a retained draft from the latest authorized dependency projection.
  dependencyRemoveTarget.value = { id: visibleDependency.taskId, label: visibleDependency.title };
}

function canConfirmDependencyAfterFreshRead(
  operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2',
  targetTaskId: string | undefined,
  etag: string | undefined,
): boolean {
  if (targetTaskId === undefined || !isStrongTaskEtag(etag)
    || dependencyApi === undefined || !dependencyBasePermission.value
    || dependencyCommandDenied.value || dependencyResultUnknown.value) return false;
  if (operationId === 'addTaskDependencyV2') {
    return taskListReadPermission.value
      && dependencyAddPermission.value
      && dependencyTaskCanAdd.value
      && dependencyCandidates.value.some((candidate) => candidate.id === targetTaskId)
      && !dependencies.value.some((dependency) => dependency.visibility === 'VISIBLE' && dependency.taskId === targetTaskId);
  }
  return dependencyRemovePermission.value
    && dependencyTaskCanRemove.value
    && dependencies.value.some((dependency) => dependency.visibility === 'VISIBLE' && dependency.taskId === targetTaskId)
    && dependencyRemoveReason.value.trim().length > 0
    && dependencyRemoveReason.value.trim().length <= 2048;
}

function handleUpdateDetailReadFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
): void {
  const status = toDomainApiError(error).problem.status;
  if (status === 403 || status === 404) {
    const wasUnreadable = updateDetailUnreadable.value;
    updateDetailUnreadable.value = true;
    awaitingFreshUpdateDetail.value = true;
    saveUpdateSessionRouteState(currentTaskId, expected, { detailIsolated: true });
    if (!wasUnreadable) activityRefreshVersion.value += 1;
  }
}

function allowFreshUpdateDetail(requireReconfirmation: boolean): void {
  const latestDetail = currentSessionData(taskQuery.data.value);
  if (latestDetail === undefined || taskQuery.error.value !== null) return;
  if (updateEditing.value) rebaseTaskUpdateDraft(latestDetail.data.task);
  updateDetailUnreadable.value = false;
  awaitingFreshUpdateDetail.value = false;
  updateProblem.value = undefined;
  saveUpdateSessionRouteState(latestDetail.taskId, latestDetail, { detailIsolated: false });

  if (updateReceiptConfirmed.value) {
    updateNotice.value = `更新命令已确认，当前任务状态为 ${latestDetail.data.task.status}。`;
    return;
  }
  if (updateCommandDenied.value) {
    updateNotice.value = '更新操作被拒绝；已停用本会话中的更新入口。';
    return;
  }
  const patch = taskUpdatePatch.value;
  const etag = latestDetail.data.etag;
  const context = sessionContext.value;
  if (requireReconfirmation && updateEditing.value && patch !== undefined
    && isStrongTaskEtag(etag) && context !== undefined && updateActionAvailable.value) {
    updateConfirmationContext.value = { taskId: latestDetail.taskId, etag, patch, context };
    needsUpdateConfirmation.value = true;
    updateNotice.value = '任务详情已刷新，请检查最新值和变更字段，再确认保存。';
    return;
  }
  needsUpdateConfirmation.value = false;
  updateConfirmationContext.value = undefined;
  updateNotice.value = updateEditing.value
    ? '任务详情已刷新，请检查变更字段后重新保存。'
    : `任务详情已刷新，当前状态为 ${latestDetail.data.task.status}。`;
}

async function handleTaskUpdateFailure(
  error: unknown,
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError
    ? error.problem
    : toDomainApiError(error).problem;
  if (problem.status === 409 || problem.status === 412) {
    pendingUpdate.value = undefined;
    needsUpdateConfirmation.value = false;
    updateConfirmationContext.value = undefined;
    updateProblem.value = undefined;
    awaitingFreshUpdateDetail.value = true;
    updateNotice.value = '任务信息已变化，已停止本次更新。正在刷新详情；检查最新值后再确认保存。';
    await refreshUpdateDetailForConfirmation(expected, currentTaskId, generation);
    return;
  }

  updateProblem.value = problem;
  if (problem.status === 403 || problem.status === 404) {
    needsUpdateConfirmation.value = false;
    updateConfirmationContext.value = undefined;
    if (problem.status === 403) {
      updateCommandDenied.value = true;
      saveUpdateSessionRouteState(currentTaskId, expected, { commandDenied: true });
    } else {
      updateDetailUnreadable.value = true;
      awaitingFreshUpdateDetail.value = true;
      saveUpdateSessionRouteState(currentTaskId, expected, { detailIsolated: true });
      activityRefreshVersion.value += 1;
    }
    updateNotice.value = problem.status === 403
      ? '更新操作被拒绝，已停用本会话中的更新入口。正在重新读取当前权限下的任务详情。'
      : '任务当前不可见，已隐藏旧详情；正在按当前权限重新读取。';
    await sessionRuntime.queryClient.cancelQueries({
      queryKey: taskReadQueryKey('tasks:detail', currentTaskId, expected), exact: true,
    }, { revert: false });
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    if (problem.status === 404) {
      await sessionRuntime.queryClient.cancelQueries({
        queryKey: [...taskReadQueryKey('tasks:activity', currentTaskId, expected), activityRefreshVersion.value - 1], exact: true,
      }, { revert: false });
      if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    }
    await refreshUpdateDetailForConfirmation(expected, currentTaskId, generation);
    return;
  }
  updateNotice.value = '';
}

async function refreshUpdateDetailForConfirmation(
  expected: TaskReadSessionContext,
  currentTaskId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
  refreshingUpdateDetail.value = true;
  try {
    const refreshed = await taskQuery.refetch();
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    if (refreshed.isError) {
      handleUpdateDetailReadFailure(refreshed.error, expected, currentTaskId);
      updateProblem.value = toDomainApiError(refreshed.error).problem;
      updateNotice.value = updateReceiptConfirmed.value
        ? '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。'
        : '最新任务详情读取失败；读取成功前不会提交更新命令。';
      return;
    }
    allowFreshUpdateDetail(true);
  } catch (refreshError) {
    if (!isCurrentUpdate(expected, currentTaskId, generation)) return;
    handleUpdateDetailReadFailure(refreshError, expected, currentTaskId);
    updateProblem.value = toDomainApiError(refreshError).problem;
    updateNotice.value = updateReceiptConfirmed.value
      ? '更新命令已确认，最新任务详情读取失败；成功重试前会继续保留回执。'
      : '最新任务详情读取失败；读取成功前不会提交更新命令。';
  } finally {
    if (isCurrentUpdate(expected, currentTaskId, generation)) refreshingUpdateDetail.value = false;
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
    :comments="taskComments"
    :comments-readable="commentsReadable"
    :comments-loading="taskCommentsLoading"
    :comments-fetching-next-page="taskCommentsFetchingNextPage"
    :comments-has-next-page="taskCommentsHasNextPage"
    :comments-read-notice="commentReadNotice"
    :comments-problem="commentReadProblem"
    :can-retry-comments="canRetryTaskComments"
    :can-reset-comment-cursor="taskCommentCursorInvalid"
    :comment-draft="commentDraft"
    :show-comment-composer="showCommentComposer"
    :can-publish-comment="canPublishTaskComment"
    :confirm-publish-comment="commentNeedsConfirmation"
    :publishing-comment="publishingComment"
    :can-recover-comment="canRecoverTaskComment"
    :can-retry-comment-detail="canRetryCommentDetail"
    :refreshing-comment-detail="refreshingCommentDetail"
    :comment-attachment-file-ids="commentAttachmentFileIdsDraft"
    :can-detach-comment-attachments="canDetachTaskCommentAttachments"
    :detach-comment-attachment-target="detachCommentAttachmentTarget"
    :detach-comment-attachment-reason="detachCommentAttachmentReason"
    :confirm-detach-comment-attachment="confirmDetachCommentAttachment"
    :detaching-comment-attachment="detachingCommentAttachment"
    :can-recover-comment-attachment-detach="canRecoverTaskCommentAttachmentDetach"
    :comment-attachment-notice="commentAttachmentNotice"
    :comment-attachment-problem="commentAttachmentProblem"
    :downloading-comment-attachment-file-id="downloadingCommentAttachmentFileId"
    :comment-notice="commentNotice"
    :comment-problem="commentProblem"
    :activity-state="activityState"
    :can-retry-activity="canRetryTaskActivity"
    :refreshing-activity="refreshingTaskActivity"
    :show-start-action="startActionAvailable && !starting"
    :show-complete-action="completeActionAvailable && !completing"
    :show-cancel-action="cancelActionAvailable && !cancelling"
    :show-reopen-action="reopenActionAvailable && !reopening"
    :show-reassign-action="reassignActionAvailable && !reassigning"
    :show-update-action="updateActionAvailable && !updating"
    :show-dependency-add-action="showDependencyAddAction"
    :show-dependency-remove-action="showDependencyRemoveAction"
    :start-enabled="canStartNormally || canConfirmStart"
    :complete-enabled="canCompleteNormally || canConfirmComplete"
    :cancel-enabled="canCancel"
    :reopen-enabled="canReopen"
    :reassign-enabled="canReassign"
    :update-enabled="canSaveTaskUpdate"
    :dependency-add-enabled="dependencyAddEnabled"
    :dependency-remove-enabled="dependencyRemoveEnabled"
    :confirm-start="showConfirmStart"
    :confirm-complete="showConfirmComplete"
    :confirm-cancel="showConfirmCancel"
    :confirm-reopen="showConfirmReopen"
    :confirm-reassign="showConfirmReassign"
    :confirm-update="needsUpdateConfirmation"
    :confirm-dependency-add="showConfirmDependencyAdd"
    :confirm-dependency-remove="showConfirmDependencyRemove"
    :editing-update="updateEditing"
    :dependency-candidates="dependencyCandidates"
    :dependency-candidates-has-next="dependencyCandidatesHasNext"
    :loading-dependency-candidates="loadingDependencyCandidates"
    :dependency-add-target="dependencyAddTarget"
    :dependency-remove-target="dependencyRemoveTarget"
    :dependency-remove-reason="dependencyRemoveReason"
    :update-fields="taskUpdateFields"
    :start-note-required="startNoteRequired"
    :complete-note-required="completeNoteRequired"
    :start-note="startNote"
    :complete-note="completeNote"
    :cancel-reason="cancelReason"
    :reopen-reason="reopenReason"
    :reassign-assignee="reassignAssignee"
    :reassign-candidates="assigneeCandidateOptions"
    :reassign-reason="reassignReason"
    :update-title="updateTitle"
    :update-description="updateDescription"
    :update-priority="updatePriority"
    :update-due-at="updateDueAt"
    :update-progress="updateProgress"
    :reassign-candidate-notice="reassignCandidateNotice"
    :dependency-candidates-notice="dependencyCandidateNotice"
    :dependency-notice="dependencyNotice"
    :can-recover-start="canRecoverStart"
    :can-recover-complete="canRecoverComplete"
    :can-recover-cancel="canRecoverCancel"
    :can-recover-reopen="canRecoverReopen"
    :can-recover-reassign="canRecoverReassign"
    :can-recover-update="canRecoverUpdate"
    :can-recover-dependency="canRecoverDependency"
    :can-retry-update-detail="canRetryUpdateDetail"
    :can-retry-dependency-detail="canRetryDependencyDetail"
    :starting="starting"
    :completing="completing"
    :cancelling="cancelling"
    :reopening="reopening"
    :reassigning="reassigning"
    :updating="updating"
    :changing-dependency="changingDependency"
    :refreshing-dependency-detail="refreshingDependencyDetail"
    :start-problem="startProblem"
    :complete-problem="completeProblem"
    :cancel-problem="cancelProblem"
    :reopen-problem="reopenProblem"
    :reassign-problem="reassignProblem"
    :update-problem="updateProblem"
    :dependency-problem="dependencyProblem"
    :start-notice="startNotice"
    :complete-notice="completeNotice"
    :cancel-notice="cancelNotice"
    :reopen-notice="reopenNotice"
    :reassign-notice="reassignNotice"
    :update-notice="updateNotice"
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
    :refreshing-update-detail="refreshingUpdateDetail"
    @start="startTask"
    @complete="completeTask"
    @cancel="cancelTask"
    @reopen="reopenTask"
    @reassign="reassignTask"
    @edit-update="editTask"
    @cancel-update="cancelTaskUpdate"
    @update="updateTask"
    @recover-update="recoverUpdate"
    @retry-update-detail="retryUpdateDetail"
    @add-dependency="addTaskDependency"
    @load-more-dependency-candidates="loadMoreDependencyCandidates"
    @begin-remove-dependency="beginRemoveDependency"
    @remove-dependency="removeTaskDependency"
    @cancel-dependency-change="cancelDependencyChange"
    @recover-dependency="recoverDependency"
    @retry-dependency-detail="retryDependencyDetail"
    @load-more-comments="loadMoreTaskComments"
    @retry-comments="retryTaskComments"
    @retry-activity="retryTaskActivity"
    @reset-comment-cursor="resetTaskCommentsCursor"
    @update-comment-draft="updateCommentDraft"
    @publish-comment="publishTaskComment"
    @recover-comment="recoverTaskComment"
    @retry-comment-detail="retryCommentDetail"
    @update-comment-attachment-file-ids="updateCommentAttachmentFileIds"
    @begin-detach-comment-attachment="beginDetachCommentAttachment"
    @update-detach-comment-attachment-reason="updateDetachCommentAttachmentReason"
    @detach-comment-attachment="detachTaskCommentAttachment"
    @recover-comment-attachment-detach="recoverTaskCommentAttachmentDetach"
    @download-comment-attachment="downloadTaskCommentAttachment"
    @update-start-note="startNote = $event"
    @update-complete-note="completeNote = $event"
    @update-cancel-reason="updateCancelReason"
    @update-reopen-reason="updateReopenReason"
    @update-reassign-assignee="updateReassignAssignee"
    @update-reassign-reason="updateReassignReason"
    @update-title-value="setUpdateTitle"
    @update-description-value="setUpdateDescription"
    @update-priority-value="setUpdatePriority"
    @update-due-at-value="setUpdateDueAt"
    @update-progress-value="setUpdateProgress"
    @update-dependency-add-target="updateDependencyAddTarget"
    @update-dependency-remove-reason="updateDependencyRemoveReason"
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
