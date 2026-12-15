<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types'
import type { components as commentComponents } from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/types'

import type { DomainPageState } from '../core/domain-api'
import PageState, { type PageStateKind } from '../ui/PageState.vue'
import ProblemSummary from '../ui/ProblemSummary.vue'
import TaskActivityFeed from '../ui/TaskActivityFeed.vue'
import TaskCommentsPanel from '../ui/TaskCommentsPanel.vue'
import TaskDependencyList from '../ui/TaskDependencyList.vue'
import type { ProblemDetails } from '../core/types'

type TaskV2 = components['schemas']['TaskV2']
type TaskSummary = Pick<TaskV2, 'title' | 'status' | 'progress' | 'priority' | 'description' | 'dueAt' | 'taskType'>
  & Partial<Pick<TaskV2, 'assignee'>>
type TaskDependency = components['schemas']['TaskDependencyV2']
type ActivityItem = components['schemas']['ActivityItemV2']
type AssigneeCandidate = { readonly id: string; readonly label: string }
type DependencyCandidate = { readonly id: string; readonly label: string }
type TaskUpdateRequest = components['schemas']['TaskUpdateRequestV2']
type TaskComment = commentComponents['schemas']['TaskCommentV2']
type TaskUpdateField = keyof TaskUpdateRequest
const UNASSIGNED_ASSIGNEE = '__unassigned__'

withDefaults(defineProps<{
  state: DomainPageState
  task: TaskSummary | null
  dependencies: TaskDependency[]
  activities: ActivityItem[]
  comments?: TaskComment[]
  commentsReadable?: boolean
  commentsLoading?: boolean
  commentsFetchingNextPage?: boolean
  commentsHasNextPage?: boolean
  commentsReadNotice?: string
  commentsProblem?: ProblemDetails | undefined
  canRetryComments?: boolean
  canResetCommentCursor?: boolean
  commentDraft?: string
  showCommentComposer?: boolean
  canPublishComment?: boolean
  confirmPublishComment?: boolean
  publishingComment?: boolean
  canRecoverComment?: boolean
  canRetryCommentDetail?: boolean
  refreshingCommentDetail?: boolean
  commentAttachmentFileIds?: string
  canDetachCommentAttachments?: boolean
  detachCommentAttachmentTarget?: { readonly commentId: string; readonly fileId: string } | undefined
  detachCommentAttachmentReason?: string
  confirmDetachCommentAttachment?: boolean
  detachingCommentAttachment?: boolean
  canRecoverCommentAttachmentDetach?: boolean
  commentAttachmentNotice?: string
  commentAttachmentProblem?: ProblemDetails | undefined
  downloadingCommentAttachmentFileId?: string
  commentNotice?: string
  commentProblem?: ProblemDetails | undefined
  activityState?: DomainPageState
  canRetryActivity?: boolean
  refreshingActivity?: boolean
  showStartAction?: boolean
  showCompleteAction?: boolean
  showCancelAction?: boolean
  showReopenAction?: boolean
  showReassignAction?: boolean
  showUpdateAction?: boolean
  showDependencyAddAction?: boolean
  showDependencyRemoveAction?: boolean
  startEnabled?: boolean
  completeEnabled?: boolean
  cancelEnabled?: boolean
  reopenEnabled?: boolean
  reassignEnabled?: boolean
  updateEnabled?: boolean
  dependencyAddEnabled?: boolean
  dependencyRemoveEnabled?: boolean
  confirmStart?: boolean
  confirmComplete?: boolean
  confirmCancel?: boolean
  confirmReopen?: boolean
  confirmReassign?: boolean
  confirmUpdate?: boolean
  confirmDependencyAdd?: boolean
  confirmDependencyRemove?: boolean
  canRecoverStart?: boolean
  canRecoverComplete?: boolean
  canRecoverCancel?: boolean
  canRecoverReopen?: boolean
  canRetryStartDetail?: boolean
  canRetryCompleteDetail?: boolean
  canRetryCancelDetail?: boolean
  canRetryReopenDetail?: boolean
  canRecoverReassign?: boolean
  canRetryReassignDetail?: boolean
  canRecoverUpdate?: boolean
  canRetryUpdateDetail?: boolean
  canRecoverDependency?: boolean
  canRetryDependencyDetail?: boolean
  refreshingStartDetail?: boolean
  refreshingCompleteDetail?: boolean
  refreshingCancelDetail?: boolean
  refreshingReopenDetail?: boolean
  refreshingReassignDetail?: boolean
  refreshingUpdateDetail?: boolean
  refreshingDependencyDetail?: boolean
  starting?: boolean
  completing?: boolean
  cancelling?: boolean
  reopening?: boolean
  reassigning?: boolean
  updating?: boolean
  changingDependency?: boolean
  editingUpdate?: boolean
  dependencyCandidates?: DependencyCandidate[]
  dependencyCandidatesHasNext?: boolean
  loadingDependencyCandidates?: boolean
  dependencyAddTarget?: string
  dependencyRemoveTarget?: { readonly id: string; readonly label: string } | undefined
  dependencyRemoveReason?: string
  updateFields?: TaskUpdateField[]
  startNoteRequired?: boolean
  completeNoteRequired?: boolean
  startNote?: string
  completeNote?: string
  cancelReason?: string
  reopenReason?: string
  reassignAssignee?: string
  reassignCandidates?: AssigneeCandidate[]
  reassignReason?: string
  updateTitle?: string
  updateDescription?: string
  updatePriority?: TaskUpdateRequest['priority'] | ''
  updateDueAt?: string
  updateProgress?: string
  startProblem?: ProblemDetails | undefined
  completeProblem?: ProblemDetails | undefined
  cancelProblem?: ProblemDetails | undefined
  reopenProblem?: ProblemDetails | undefined
  reassignProblem?: ProblemDetails | undefined
  updateProblem?: ProblemDetails | undefined
  dependencyProblem?: ProblemDetails | undefined
  startNotice?: string
  completeNotice?: string
  cancelNotice?: string
  reopenNotice?: string
  reassignNotice?: string
  reassignCandidateNotice?: string
  updateNotice?: string
  dependencyNotice?: string
  dependencyCandidatesNotice?: string
}>(), {
  activityState: 'ready',
  showStartAction: false,
  showCompleteAction: false,
  showCancelAction: false,
  showReopenAction: false,
  showReassignAction: false,
  showUpdateAction: false,
  showDependencyAddAction: false,
  showDependencyRemoveAction: false,
  startEnabled: false,
  completeEnabled: false,
  cancelEnabled: false,
  reopenEnabled: false,
  reassignEnabled: false,
  updateEnabled: false,
  dependencyAddEnabled: false,
  dependencyRemoveEnabled: false,
  confirmStart: false,
  confirmComplete: false,
  confirmCancel: false,
  confirmReopen: false,
  confirmReassign: false,
  confirmUpdate: false,
  confirmDependencyAdd: false,
  confirmDependencyRemove: false,
  canRecoverStart: false,
  canRecoverComplete: false,
  canRecoverCancel: false,
  canRecoverReopen: false,
  canRetryStartDetail: false,
  canRetryCompleteDetail: false,
  canRetryCancelDetail: false,
  canRetryReopenDetail: false,
  canRecoverReassign: false,
  canRetryReassignDetail: false,
  canRecoverUpdate: false,
  canRetryUpdateDetail: false,
  canRecoverDependency: false,
  canRetryDependencyDetail: false,
  refreshingStartDetail: false,
  refreshingCompleteDetail: false,
  refreshingCancelDetail: false,
  refreshingReopenDetail: false,
  refreshingReassignDetail: false,
  refreshingUpdateDetail: false,
  refreshingDependencyDetail: false,
  starting: false,
  completing: false,
  cancelling: false,
  reopening: false,
  reassigning: false,
  updating: false,
  changingDependency: false,
  editingUpdate: false,
  dependencyCandidates: () => [],
  dependencyCandidatesHasNext: false,
  loadingDependencyCandidates: false,
  dependencyAddTarget: '',
  dependencyRemoveTarget: undefined,
  dependencyRemoveReason: '',
  updateFields: () => [],
  startNoteRequired: false,
  completeNoteRequired: false,
  startNote: '',
  completeNote: '',
  cancelReason: '',
  reopenReason: '',
  reassignAssignee: '',
  reassignCandidates: () => [],
  reassignReason: '',
  updateTitle: '',
  updateDescription: '',
  updatePriority: '',
  updateDueAt: '',
  updateProgress: '',
  startProblem: undefined,
  completeProblem: undefined,
  cancelProblem: undefined,
  reopenProblem: undefined,
  reassignProblem: undefined,
  updateProblem: undefined,
  dependencyProblem: undefined,
  startNotice: '',
  completeNotice: '',
  cancelNotice: '',
  reopenNotice: '',
  reassignNotice: '',
  reassignCandidateNotice: '',
  updateNotice: '',
  dependencyNotice: '',
  dependencyCandidatesNotice: '',
  comments: () => [],
  commentsReadable: false,
  commentsLoading: false,
  commentsFetchingNextPage: false,
  commentsHasNextPage: false,
  commentsReadNotice: '',
  commentsProblem: undefined,
  canRetryComments: false,
  canResetCommentCursor: false,
  commentDraft: '',
  showCommentComposer: false,
  canPublishComment: false,
  confirmPublishComment: false,
  publishingComment: false,
  canRecoverComment: false,
  canRetryCommentDetail: false,
  refreshingCommentDetail: false,
  commentAttachmentFileIds: '',
  canDetachCommentAttachments: false,
  detachCommentAttachmentTarget: undefined,
  detachCommentAttachmentReason: '',
  confirmDetachCommentAttachment: false,
  detachingCommentAttachment: false,
  canRecoverCommentAttachmentDetach: false,
  commentAttachmentNotice: '',
  commentAttachmentProblem: undefined,
  downloadingCommentAttachmentFileId: '',
  commentNotice: '',
  commentProblem: undefined,
  canRetryActivity: false,
  refreshingActivity: false,
})

const emit = defineEmits<{
  start: []
  complete: []
  cancel: []
  reopen: []
  reassign: []
  editUpdate: []
  cancelUpdate: []
  update: []
  addDependency: []
  loadMoreDependencyCandidates: []
  beginRemoveDependency: [taskId: string, title: string]
  removeDependency: []
  cancelDependencyChange: []
  recoverDependency: []
  retryDependencyDetail: []
  recoverStart: []
  recoverComplete: []
  recoverCancel: []
  recoverReopen: []
  recoverReassign: []
  retryStartDetail: []
  retryCompleteDetail: []
  retryCancelDetail: []
  retryReopenDetail: []
  retryReassignDetail: []
  recoverUpdate: []
  retryUpdateDetail: []
  updateStartNote: [value: string]
  updateCompleteNote: [value: string]
  updateCancelReason: [value: string]
  updateReopenReason: [value: string]
  updateReassignAssignee: [value: string]
  updateReassignReason: [value: string]
  updateTitleValue: [value: string]
  updateDescriptionValue: [value: string]
  updatePriorityValue: [value: string]
  updateDueAtValue: [value: string]
  updateProgressValue: [value: string]
  updateDependencyAddTarget: [value: string]
  updateDependencyRemoveReason: [value: string]
  loadMoreComments: []
  retryComments: []
  resetCommentCursor: []
  updateCommentDraft: [value: string]
  publishComment: []
  recoverComment: []
  retryCommentDetail: []
  updateCommentAttachmentFileIds: [value: string]
  beginDetachCommentAttachment: [commentId: string, fileId: string]
  updateDetachCommentAttachmentReason: [value: string]
  detachCommentAttachment: []
  recoverCommentAttachmentDetach: []
  downloadCommentAttachment: [fileId: string]
  retryActivity: []
}>()

function updateStartNote(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateStartNote', target.value)
}

function updateCompleteNote(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateCompleteNote', target.value)
}

function updateCancelReason(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateCancelReason', target.value)
}

function updateReopenReason(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateReopenReason', target.value)
}

function updateReassignAssignee(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateReassignAssignee', target.value)
}

function updateReassignReason(event: unknown): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emit('updateReassignReason', target.value)
}

function updateTextValue(event: unknown, emitValue: (value: string) => void): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target
  if (typeof target !== 'object' || target === null || !('value' in target) || typeof target.value !== 'string') return
  emitValue(target.value)
}

const stateCopy: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载任务', message: '正在读取任务详情。' },
  empty: { heading: '任务不可见', message: '当前范围内没有可展示的任务。' },
  error: { heading: '任务读取失败', message: '暂时无法读取任务详情，请稍后重试。' },
  forbidden: { heading: '当前身份无权访问', message: '服务端没有授予这项任务的读取权限。' },
  offline: { heading: '任务服务暂时不可用', message: '连接恢复后可以重新读取任务详情。' },
}

const activityStateCopy: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载任务活动', message: '正在读取此任务的活动记录。' },
  empty: { heading: '暂无任务活动', message: '当前任务没有可展示的活动记录。' },
  error: { heading: '活动记录读取失败', message: '暂时无法读取此任务的活动记录，请稍后重试。' },
  forbidden: { heading: '无权读取任务活动', message: '服务端没有授予任务活动的读取权限。' },
  offline: { heading: '任务活动服务暂时不可用', message: '连接恢复后可以重新读取任务活动。' },
}

function pageStateKind(state: DomainPageState | undefined): PageStateKind {
  return state === 'ready' || state === undefined ? 'empty' : state
}

function stateMessage(state: DomainPageState | undefined) {
  return stateCopy[state === 'ready' || state === undefined ? 'empty' : state]
}

function activityMessage(state: DomainPageState | undefined) {
  return activityStateCopy[state === 'ready' || state === undefined ? 'empty' : state]
}
</script>

<template>
  <div class="page domain-page detail-page task-detail-page">
    <section
      v-if="showStartAction || canRecoverStart || canRetryStartDetail || starting || startNotice || startProblem"
      class="task-start-action"
      aria-label="开始任务操作"
    >
      <button
        v-if="showStartAction"
        type="button"
        :disabled="starting || !startEnabled"
        @click="emit('start')"
      >
        {{ starting ? '正在开始…' : confirmStart ? '确认开始任务' : '开始任务' }}
      </button>
      <button
        v-else-if="canRecoverStart"
        type="button"
        :disabled="starting"
        @click="emit('recoverStart')"
      >
        {{ starting ? '正在查询结果…' : '查询开始结果' }}
      </button>
      <button
        v-else-if="canRetryStartDetail"
        type="button"
        :disabled="refreshingStartDetail"
        @click="emit('retryStartDetail')"
      >
        {{ refreshingStartDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <label
        v-if="showStartAction && startNoteRequired"
        class="task-start-action__note"
      >
        <span>开始说明</span>
        <textarea
          aria-label="开始说明"
          :value="startNote"
          :disabled="starting"
          required
          rows="2"
          @input="updateStartNote"
        />
      </label>
      <p
        v-if="startNotice"
        role="status"
        aria-live="polite"
      >
        {{ startNotice }}
      </p>
      <p
        v-else-if="starting || refreshingStartDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingStartDetail ? '正在读取最新任务详情…' : canRecoverStart ? '正在查询开始结果…' : '正在提交开始命令…' }}
      </p>
      <ProblemSummary
        v-if="startProblem"
        :problem="startProblem"
      />
    </section>
    <section
      v-if="showCompleteAction || canRecoverComplete || canRetryCompleteDetail || completing || completeNotice || completeProblem"
      class="task-complete-action"
      aria-label="完成任务操作"
    >
      <button
        v-if="showCompleteAction"
        type="button"
        :disabled="completing || !completeEnabled"
        @click="emit('complete')"
      >
        {{ completing ? '正在完成…' : confirmComplete ? '确认完成任务' : '完成任务' }}
      </button>
      <button
        v-else-if="canRecoverComplete"
        type="button"
        :disabled="completing"
        @click="emit('recoverComplete')"
      >
        {{ completing ? '正在查询结果…' : '查询完成结果' }}
      </button>
      <button
        v-else-if="canRetryCompleteDetail"
        type="button"
        :disabled="refreshingCompleteDetail"
        @click="emit('retryCompleteDetail')"
      >
        {{ refreshingCompleteDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <label
        v-if="showCompleteAction"
        class="task-complete-action__note"
      >
        <span>{{ completeNoteRequired ? '完成说明' : '完成说明（可选）' }}</span>
        <textarea
          aria-label="完成说明"
          :value="completeNote"
          :disabled="completing"
          :required="completeNoteRequired"
          maxlength="2048"
          rows="2"
          @input="updateCompleteNote"
        />
      </label>
      <p
        v-if="completeNotice"
        role="status"
        aria-live="polite"
      >
        {{ completeNotice }}
      </p>
      <p
        v-else-if="completing || refreshingCompleteDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingCompleteDetail ? '正在读取最新任务详情…' : canRecoverComplete ? '正在查询完成结果…' : '正在提交完成命令…' }}
      </p>
      <ProblemSummary
        v-if="completeProblem"
        :problem="completeProblem"
      />
    </section>
    <section
      v-if="showCancelAction || canRecoverCancel || canRetryCancelDetail || cancelling || cancelNotice || cancelProblem"
      class="task-cancel-action"
      aria-label="取消任务操作"
    >
      <button
        v-if="showCancelAction"
        type="button"
        :disabled="cancelling || !cancelEnabled"
        @click="emit('cancel')"
      >
        {{ cancelling ? '正在取消…' : confirmCancel ? '确认取消任务' : '取消任务' }}
      </button>
      <button
        v-else-if="canRecoverCancel"
        type="button"
        :disabled="cancelling"
        @click="emit('recoverCancel')"
      >
        {{ cancelling ? '正在查询结果…' : '查询取消结果' }}
      </button>
      <button
        v-else-if="canRetryCancelDetail"
        type="button"
        :disabled="refreshingCancelDetail"
        @click="emit('retryCancelDetail')"
      >
        {{ refreshingCancelDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <label
        v-if="showCancelAction"
        class="task-cancel-action__reason"
      >
        <span>取消原因（必填）</span>
        <textarea
          aria-label="取消原因"
          :value="cancelReason"
          :disabled="cancelling"
          required
          maxlength="2048"
          rows="2"
          @input="updateCancelReason"
        />
      </label>
      <p
        v-if="cancelNotice"
        role="status"
        aria-live="polite"
      >
        {{ cancelNotice }}
      </p>
      <p
        v-else-if="cancelling || refreshingCancelDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingCancelDetail ? '正在读取最新任务详情…' : canRecoverCancel ? '正在查询取消结果…' : '正在提交取消命令…' }}
      </p>
      <ProblemSummary
        v-if="cancelProblem"
        :problem="cancelProblem"
      />
    </section>
    <section
      v-if="showReopenAction || canRecoverReopen || canRetryReopenDetail || reopening || reopenNotice || reopenProblem"
      class="task-reopen-action"
      aria-label="重开任务操作"
    >
      <button
        v-if="showReopenAction"
        type="button"
        :disabled="reopening || !reopenEnabled"
        @click="emit('reopen')"
      >
        {{ reopening ? '正在重开…' : confirmReopen ? '确认重开任务' : '重开任务' }}
      </button>
      <button
        v-else-if="canRecoverReopen"
        type="button"
        :disabled="reopening"
        @click="emit('recoverReopen')"
      >
        {{ reopening ? '正在查询结果…' : '查询重开结果' }}
      </button>
      <button
        v-else-if="canRetryReopenDetail"
        type="button"
        :disabled="refreshingReopenDetail"
        @click="emit('retryReopenDetail')"
      >
        {{ refreshingReopenDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <label
        v-if="showReopenAction"
        class="task-reopen-action__reason"
      >
        <span>重开原因（必填）</span>
        <textarea
          aria-label="重开原因"
          :value="reopenReason"
          :disabled="reopening"
          required
          maxlength="2048"
          rows="2"
          @input="updateReopenReason"
        />
      </label>
      <p
        v-if="reopenNotice"
        role="status"
        aria-live="polite"
      >
        {{ reopenNotice }}
      </p>
      <p
        v-else-if="reopening || refreshingReopenDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingReopenDetail ? '正在读取最新任务详情…' : canRecoverReopen ? '正在查询重开结果…' : '正在提交重开命令…' }}
      </p>
      <ProblemSummary
        v-if="reopenProblem"
        :problem="reopenProblem"
      />
    </section>
    <section
      v-if="showReassignAction || canRecoverReassign || canRetryReassignDetail || reassigning || reassignNotice || reassignProblem"
      class="task-reassign-action"
      aria-label="改派任务操作"
    >
      <template v-if="showReassignAction">
        <label class="task-reassign-action__assignee">
          <span>改派负责人</span>
          <select
            aria-label="改派负责人"
            :value="reassignAssignee"
            :disabled="reassigning"
            @change="updateReassignAssignee"
          >
            <option
              value=""
              disabled
            >
              请选择负责人
            </option>
            <option
              v-for="candidate in reassignCandidates"
              :key="candidate.id"
              :value="candidate.id"
            >
              {{ candidate.label }}
            </option>
            <option :value="UNASSIGNED_ASSIGNEE">
              取消分配
            </option>
          </select>
        </label>
        <p v-if="reassignCandidateNotice">
          {{ reassignCandidateNotice }}
        </p>
        <label class="task-reassign-action__reason">
          <span>改派原因（必填）</span>
          <textarea
            aria-label="改派原因"
            :value="reassignReason"
            :disabled="reassigning"
            required
            maxlength="2048"
            rows="2"
            @input="updateReassignReason"
          />
        </label>
        <button
          type="button"
          :disabled="reassigning || !reassignEnabled"
          @click="emit('reassign')"
        >
          {{ reassigning ? '正在改派…' : confirmReassign ? '确认改派任务' : '改派任务' }}
        </button>
      </template>
      <button
        v-else-if="canRecoverReassign"
        type="button"
        :disabled="reassigning"
        @click="emit('recoverReassign')"
      >
        {{ reassigning ? '正在查询结果…' : '查询改派结果' }}
      </button>
      <button
        v-else-if="canRetryReassignDetail"
        type="button"
        :disabled="refreshingReassignDetail"
        @click="emit('retryReassignDetail')"
      >
        {{ refreshingReassignDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <p
        v-if="reassignNotice"
        role="status"
        aria-live="polite"
      >
        {{ reassignNotice }}
      </p>
      <p
        v-else-if="reassigning || refreshingReassignDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingReassignDetail ? '正在读取最新任务详情…' : canRecoverReassign ? '正在查询改派结果…' : '正在提交改派命令…' }}
      </p>
      <ProblemSummary
        v-if="reassignProblem"
        :problem="reassignProblem"
      />
    </section>
    <section
      v-if="showUpdateAction || editingUpdate || canRecoverUpdate || canRetryUpdateDetail || updating || updateNotice || updateProblem"
      class="task-update-action"
      aria-label="编辑任务"
    >
      <button
        v-if="showUpdateAction && !editingUpdate"
        type="button"
        :disabled="updating"
        @click="emit('editUpdate')"
      >
        编辑任务
      </button>
      <template v-if="editingUpdate">
        <label v-if="updateFields?.includes('title')">
          <span>任务标题</span>
          <input
            aria-label="任务标题"
            :value="updateTitle"
            :disabled="updating"
            required
            maxlength="256"
            @input="updateTextValue($event, (value) => emit('updateTitleValue', value))"
          >
        </label>
        <label v-if="updateFields?.includes('description')">
          <span>任务说明</span>
          <textarea
            aria-label="任务说明"
            :value="updateDescription"
            :disabled="updating"
            maxlength="4096"
            rows="3"
            @input="updateTextValue($event, (value) => emit('updateDescriptionValue', value))"
          />
          <small>留空可清除说明</small>
        </label>
        <label v-if="updateFields?.includes('priority')">
          <span>优先级</span>
          <select
            aria-label="优先级"
            :value="updatePriority"
            :disabled="updating"
            @change="updateTextValue($event, (value) => emit('updatePriorityValue', value))"
          >
            <option value="LOW">低</option>
            <option value="MEDIUM">普通</option>
            <option value="HIGH">高</option>
            <option value="URGENT">紧急</option>
          </select>
        </label>
        <label v-if="updateFields?.includes('dueAt')">
          <span>截止时间</span>
          <input
            aria-label="截止时间"
            type="datetime-local"
            :value="updateDueAt"
            :disabled="updating"
            @input="updateTextValue($event, (value) => emit('updateDueAtValue', value))"
          >
          <small>留空可清除截止时间</small>
        </label>
        <label v-if="updateFields?.includes('progress')">
          <span>进度（0–99）</span>
          <input
            aria-label="任务进度"
            type="number"
            min="0"
            max="99"
            step="1"
            :value="updateProgress"
            :disabled="updating"
            @input="updateTextValue($event, (value) => emit('updateProgressValue', value))"
          >
        </label>
        <button
          type="button"
          :disabled="updating || !updateEnabled"
          @click="emit('update')"
        >
          {{ updating ? '正在保存…' : confirmUpdate ? '确认保存更改' : '保存更改' }}
        </button>
        <button
          v-if="!updating"
          type="button"
          @click="emit('cancelUpdate')"
        >
          取消编辑
        </button>
        <button
          v-if="canRetryUpdateDetail"
          type="button"
          :disabled="refreshingUpdateDetail"
          @click="emit('retryUpdateDetail')"
        >
          {{ refreshingUpdateDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
        </button>
      </template>
      <button
        v-else-if="canRecoverUpdate"
        type="button"
        :disabled="updating"
        @click="emit('recoverUpdate')"
      >
        {{ updating ? '正在查询结果…' : '查询保存结果' }}
      </button>
      <button
        v-else-if="canRetryUpdateDetail"
        type="button"
        :disabled="refreshingUpdateDetail"
        @click="emit('retryUpdateDetail')"
      >
        {{ refreshingUpdateDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <p
        v-if="updateNotice"
        role="status"
        aria-live="polite"
      >
        {{ updateNotice }}
      </p>
      <p
        v-else-if="updating || refreshingUpdateDetail"
        role="status"
        aria-live="polite"
      >
        {{ refreshingUpdateDetail ? '正在读取最新任务详情…' : canRecoverUpdate ? '正在查询保存结果…' : '正在提交更新命令…' }}
      </p>
      <ProblemSummary
        v-if="updateProblem"
        :problem="updateProblem"
      />
    </section>
    <section
      v-if="state !== 'ready' && (canRecoverDependency || canRetryDependencyDetail || dependencyNotice || dependencyProblem)"
      class="task-dependency-action"
      aria-label="任务依赖操作"
    >
      <button
        v-if="canRecoverDependency"
        type="button"
        :disabled="changingDependency"
        @click="emit('recoverDependency')"
      >
        {{ changingDependency ? '正在查询结果…' : '查询依赖变更结果' }}
      </button>
      <button
        v-if="canRetryDependencyDetail"
        type="button"
        :disabled="refreshingDependencyDetail"
        @click="emit('retryDependencyDetail')"
      >
        {{ refreshingDependencyDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
      <p
        v-if="dependencyNotice"
        role="status"
        aria-live="polite"
      >
        {{ dependencyNotice }}
      </p>
      <ProblemSummary
        v-if="dependencyProblem"
        :problem="dependencyProblem"
      />
    </section>
    <TaskCommentsPanel
      v-if="state === 'ready' || canRecoverComment || canRetryCommentDetail || commentNotice || commentProblem"
      :readable="state === 'ready'"
      :comments="comments ?? []"
      :loading="commentsLoading ?? false"
      :fetching-next-page="commentsFetchingNextPage ?? false"
      :has-next-page="commentsHasNextPage ?? false"
      :read-notice="commentsReadNotice ?? ''"
      :problem="commentsProblem"
      :can-retry-read="canRetryComments ?? false"
      :can-reset-cursor="canResetCommentCursor ?? false"
      :draft="commentDraft ?? ''"
      :show-composer="showCommentComposer ?? false"
      :can-publish="canPublishComment ?? false"
      :confirm-publish="confirmPublishComment ?? false"
      :publishing="publishingComment ?? false"
      :can-recover="canRecoverComment ?? false"
      :can-retry-detail="canRetryCommentDetail ?? false"
      :refreshing-detail="refreshingCommentDetail ?? false"
      :attachment-file-ids="commentAttachmentFileIds ?? ''"
      :can-detach-attachments="canDetachCommentAttachments ?? false"
      :detach-target="detachCommentAttachmentTarget"
      :detach-reason="detachCommentAttachmentReason ?? ''"
      :confirm-detach="confirmDetachCommentAttachment ?? false"
      :detaching-attachment="detachingCommentAttachment ?? false"
      :can-recover-detach="canRecoverCommentAttachmentDetach ?? false"
      :attachment-notice="commentAttachmentNotice ?? ''"
      :attachment-problem="commentAttachmentProblem"
      :downloading-file-id="downloadingCommentAttachmentFileId ?? ''"
      :notice="commentNotice ?? ''"
      :command-problem="commentProblem"
      @load-more="emit('loadMoreComments')"
      @retry-read="emit('retryComments')"
      @reset-cursor="emit('resetCommentCursor')"
      @update-draft="(value) => emit('updateCommentDraft', value)"
      @publish="emit('publishComment')"
      @recover="emit('recoverComment')"
      @retry-detail="emit('retryCommentDetail')"
      @update-attachment-file-ids="(value) => emit('updateCommentAttachmentFileIds', value)"
      @begin-detach-attachment="(commentId, fileId) => emit('beginDetachCommentAttachment', commentId, fileId)"
      @update-detach-reason="(value) => emit('updateDetachCommentAttachmentReason', value)"
      @detach-attachment="emit('detachCommentAttachment')"
      @recover-detach="emit('recoverCommentAttachmentDetach')"
      @download-attachment="(fileId) => emit('downloadCommentAttachment', fileId)"
    />
    <PageState
      v-if="state !== 'ready' || !task"
      :state="pageStateKind(state)"
      :heading="stateMessage(state).heading"
      :message="stateMessage(state).message"
      :heading-level="1"
    />
    <template v-else>
      <header class="page-intro domain-page__intro">
        <div>
          <p class="eyebrow">
            任务详情
          </p>
          <h1>{{ task.title }}</h1>
        </div>
      </header>

      <section
        class="detail-card"
        aria-labelledby="task-summary-heading"
      >
        <h2 id="task-summary-heading">
          任务摘要
        </h2>
        <dl>
          <div>
            <dt>状态</dt>
            <dd>{{ task.status }}</dd>
          </div>
          <div>
            <dt>优先级</dt>
            <dd>{{ task.priority }}</dd>
          </div>
          <div>
            <dt>负责人</dt>
            <dd>{{ task.assignee?.visibility === 'VISIBLE' ? task.assignee.label : task.assignee?.visibility === 'REDACTED' ? '受限' : '未分配' }}</dd>
          </div>
          <div>
            <dt>类型</dt>
            <dd>{{ task.taskType }}</dd>
          </div>
          <div v-if="task.description">
            <dt>说明</dt>
            <dd>{{ task.description }}</dd>
          </div>
          <div v-if="task.dueAt">
            <dt>截止时间</dt>
            <dd><time :datetime="task.dueAt">{{ task.dueAt }}</time></dd>
          </div>
        </dl>
        <div class="task-progress">
          <span>进度</span>
          <span>{{ task.progress }}%</span>
          <div
            class="task-progress__track"
            role="progressbar"
            aria-label="任务进度"
            :aria-valuenow="task.progress"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span
              class="task-progress__value"
              :style="{ width: `${task.progress}%` }"
            />
          </div>
        </div>
      </section>

      <section
        class="task-dependencies"
        aria-label="任务依赖操作"
      >
        <TaskDependencyList
          :dependencies="dependencies"
          :can-remove="showDependencyRemoveAction === true && changingDependency !== true"
          :removing-task-id="dependencyRemoveTarget?.id ?? ''"
          @remove="(taskId, title) => emit('beginRemoveDependency', taskId, title)"
        />
        <div v-if="showDependencyAddAction">
          <label>
            <span>候选前置任务</span>
            <select
              aria-label="候选前置任务"
              :value="dependencyAddTarget"
              :disabled="changingDependency === true || (dependencyCandidates?.length ?? 0) === 0"
              @change="updateTextValue($event, (value) => emit('updateDependencyAddTarget', value))"
            >
              <option
                value=""
                disabled
              >请选择前置任务</option>
              <option
                v-for="candidate in dependencyCandidates"
                :key="candidate.id"
                :value="candidate.id"
              >
                {{ candidate.label }}
              </option>
            </select>
          </label>
          <p
            v-if="dependencyCandidatesNotice"
            role="status"
            aria-live="polite"
          >
            {{ dependencyCandidatesNotice }}
          </p>
          <button
            v-if="dependencyCandidatesHasNext"
            type="button"
            :disabled="loadingDependencyCandidates || changingDependency"
            @click="emit('loadMoreDependencyCandidates')"
          >
            {{ loadingDependencyCandidates ? '正在加载候选任务…' : '加载更多候选任务' }}
          </button>
          <button
            type="button"
            :disabled="changingDependency || !dependencyAddEnabled"
            @click="emit('addDependency')"
          >
            {{ changingDependency ? '正在处理依赖…' : confirmDependencyAdd ? '确认添加前置任务' : '添加前置任务' }}
          </button>
        </div>
        <div v-if="dependencyRemoveTarget">
          <p>确认从 {{ dependencyRemoveTarget.label }} 移除前置依赖？</p>
          <label>
            <span>移除原因</span>
            <textarea
              aria-label="移除原因"
              :value="dependencyRemoveReason"
              :disabled="changingDependency"
              maxlength="2048"
              rows="2"
              @input="updateTextValue($event, (value) => emit('updateDependencyRemoveReason', value))"
            />
          </label>
          <button
            type="button"
            :disabled="changingDependency || !dependencyRemoveEnabled"
            @click="emit('removeDependency')"
          >
            {{ changingDependency ? '正在移除依赖…' : confirmDependencyRemove ? '确认移除前置任务' : '移除前置任务' }}
          </button>
          <button
            v-if="!changingDependency"
            type="button"
            @click="emit('cancelDependencyChange')"
          >
            取消
          </button>
        </div>
        <button
          v-if="canRecoverDependency"
          type="button"
          :disabled="changingDependency"
          @click="emit('recoverDependency')"
        >
          {{ changingDependency ? '正在查询结果…' : '查询依赖变更结果' }}
        </button>
        <button
          v-if="canRetryDependencyDetail"
          type="button"
          :disabled="refreshingDependencyDetail"
          @click="emit('retryDependencyDetail')"
        >
          {{ refreshingDependencyDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
        </button>
        <p
          v-if="dependencyNotice"
          role="status"
          aria-live="polite"
        >
          {{ dependencyNotice }}
        </p>
        <ProblemSummary
          v-if="dependencyProblem"
          :problem="dependencyProblem"
        />
      </section>

      <section aria-labelledby="task-activity-heading">
        <h2 id="task-activity-heading">
          活动
        </h2>
        <TaskActivityFeed
          v-if="activityState === 'ready'"
          :activities="activities"
        />
        <PageState
          v-else
          :state="pageStateKind(activityState)"
          :heading="activityMessage(activityState).heading"
          :message="activityMessage(activityState).message"
          :heading-level="3"
        />
        <button
          v-if="canRetryActivity"
          type="button"
          :disabled="refreshingActivity"
          @click="emit('retryActivity')"
        >
          {{ refreshingActivity ? '正在重试活动读取…' : '重试读取活动' }}
        </button>
      </section>
    </template>
  </div>
</template>

<style scoped>
.task-progress {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.5rem 1rem;
  margin-top: 1.25rem;
}

.task-progress__track {
  grid-column: 1 / -1;
  height: 0.5rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--color-border, #d8dee8);
}

.task-progress__value {
  display: block;
  height: 100%;
  background: var(--color-accent, #356ae6);
}

.task-detail-page h1,
.task-detail-page :deep(section[aria-label='前置任务'] li),
.task-detail-page :deep(section[aria-label='任务活动'] li) {
  min-width: 0;
  overflow-wrap: anywhere;
}

.task-detail-page :deep(section[aria-label='前置任务'] li),
.task-detail-page :deep(section[aria-label='任务活动'] li) {
  max-width: 100%;
}

@media (max-width: 40rem) {
  .task-detail-page {
    padding-inline: 1rem;
  }
}
</style>
