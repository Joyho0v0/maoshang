<script setup lang="ts">
import { computed } from 'vue'
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/types'

import ProblemSummary from './ProblemSummary.vue'
import type { ProblemDetails } from '../core/types'

type TaskComment = components['schemas']['TaskCommentV2']

const props = withDefaults(defineProps<{
  readable?: boolean
  comments?: TaskComment[]
  loading?: boolean
  fetchingNextPage?: boolean
  hasNextPage?: boolean
  readNotice?: string
  problem?: ProblemDetails | undefined
  canRetryRead?: boolean
  canResetCursor?: boolean
  draft?: string
  showComposer?: boolean
  canPublish?: boolean
  confirmPublish?: boolean
  publishing?: boolean
  canRecover?: boolean
  canRetryDetail?: boolean
  refreshingDetail?: boolean
  attachmentFileIds?: string
  canDetachAttachments?: boolean
  detachTarget?: { readonly commentId: string; readonly fileId: string } | undefined
  detachReason?: string
  confirmDetach?: boolean
  detachingAttachment?: boolean
  canRecoverDetach?: boolean
  attachmentNotice?: string
  attachmentProblem?: ProblemDetails | undefined
  downloadingFileId?: string
  notice?: string
  commandProblem?: ProblemDetails | undefined
}>(), {
  readable: false,
  comments: () => [],
  loading: false,
  fetchingNextPage: false,
  hasNextPage: false,
  readNotice: '',
  problem: undefined,
  canRetryRead: false,
  canResetCursor: false,
  draft: '',
  showComposer: false,
  canPublish: false,
  confirmPublish: false,
  publishing: false,
  canRecover: false,
  canRetryDetail: false,
  refreshingDetail: false,
  attachmentFileIds: '',
  canDetachAttachments: false,
  detachTarget: undefined,
  detachReason: '',
  confirmDetach: false,
  detachingAttachment: false,
  canRecoverDetach: false,
  attachmentNotice: '',
  attachmentProblem: undefined,
  downloadingFileId: '',
  notice: '',
  commandProblem: undefined,
})
const visibleComments = computed(() => props.comments ?? [])
const draftText = computed(() => props.draft ?? '')

const emit = defineEmits<{
  loadMore: []
  retryRead: []
  resetCursor: []
  updateDraft: [value: string]
  publish: []
  recover: []
  retryDetail: []
  updateAttachmentFileIds: [value: string]
  beginDetachAttachment: [commentId: string, fileId: string]
  updateDetachReason: [value: string]
  detachAttachment: []
  recoverDetach: []
  downloadAttachment: [fileId: string]
}>()

function updateDraft(event: globalThis.Event): void {
  if (!(event.target instanceof globalThis.HTMLTextAreaElement)) return
  emit('updateDraft', event.target.value)
}

function updateAttachmentFileIds(event: globalThis.Event): void {
  if (!(event.target instanceof globalThis.HTMLTextAreaElement)) return
  emit('updateAttachmentFileIds', event.target.value)
}

function updateDetachReason(event: globalThis.Event): void {
  if (!(event.target instanceof globalThis.HTMLInputElement)) return
  emit('updateDetachReason', event.target.value)
}
</script>

<template>
  <section
    class="task-comments"
    aria-labelledby="task-comments-heading"
  >
    <h2 id="task-comments-heading">
      评论
    </h2>

    <template v-if="readable">
      <p
        v-if="loading && visibleComments.length === 0"
        role="status"
        aria-live="polite"
      >
        正在读取评论…
      </p>
      <p
        v-else-if="visibleComments.length === 0 && !problem"
        role="status"
      >
        暂无评论。
      </p>
      <p
        v-if="readNotice"
        role="status"
        aria-live="polite"
      >
        {{ readNotice }}
      </p>
      <ol
        v-if="visibleComments.length > 0"
        class="task-comments__list"
      >
        <li
          v-for="comment in visibleComments"
          :key="comment.id"
          class="task-comments__item"
        >
          <p class="task-comments__meta">
            <span>{{ comment.author.visibility === 'VISIBLE' ? comment.author.label : '受限用户' }}</span>
            <time :datetime="comment.createdAt">
              {{ comment.createdAt }}
            </time>
          </p>
          <p class="task-comments__body">
            {{ comment.body }}
          </p>
          <ul
            v-if="comment.attachments.length > 0"
            class="task-comments__attachments"
            aria-label="评论附件"
          >
            <li
              v-for="attachment in comment.attachments"
              :key="attachment.fileId"
            >
              <span>{{ attachment.fileId }} · {{ attachment.status }}</span>
              <button
                v-if="attachment.status === 'AVAILABLE'"
                type="button"
                :disabled="downloadingFileId === attachment.fileId"
                @click="emit('downloadAttachment', attachment.fileId)"
              >
                {{ downloadingFileId === attachment.fileId ? '正在下载…' : '下载附件' }}
              </button>
              <button
                v-if="canDetachAttachments"
                type="button"
                :disabled="detachingAttachment"
                @click="emit('beginDetachAttachment', comment.id, attachment.fileId)"
              >
                解除关联
              </button>
              <form
                v-if="detachTarget?.commentId === comment.id && detachTarget.fileId === attachment.fileId"
                @submit.prevent="emit('detachAttachment')"
              >
                <label>
                  <span>解除原因</span>
                  <input
                    aria-label="解除附件关联原因"
                    :value="detachReason ?? ''"
                    :disabled="detachingAttachment || canRecoverDetach"
                    @input="updateDetachReason"
                  >
                </label>
                <button
                  type="submit"
                  :disabled="detachingAttachment || canRecoverDetach || !detachReason?.trim()"
                >
                  {{ detachingAttachment ? '正在解除…' : confirmDetach ? '确认解除附件关联' : '继续并确认' }}
                </button>
              </form>
            </li>
          </ul>
        </li>
      </ol>
      <button
        v-if="hasNextPage"
        type="button"
        :disabled="fetchingNextPage"
        @click="emit('loadMore')"
      >
        {{ fetchingNextPage ? '正在读取更多评论…' : '加载更多评论' }}
      </button>
      <button
        v-if="canResetCursor"
        type="button"
        :disabled="loading"
        @click="emit('resetCursor')"
      >
        重新加载最新评论
      </button>
      <button
        v-if="canRetryRead"
        type="button"
        :disabled="loading"
        @click="emit('retryRead')"
      >
        {{ loading ? '正在重试…' : '重试读取评论' }}
      </button>
      <ProblemSummary
        v-if="problem"
        :problem="problem"
      />

      <form
        v-if="showComposer"
        class="task-comments__composer"
        @submit.prevent="emit('publish')"
      >
        <label>
          <span>已有文件 ID（每行一个；此处不上传文件）</span>
          <textarea
            aria-label="评论附件文件 ID"
            :value="attachmentFileIds ?? ''"
            :disabled="publishing || canRecover"
            rows="2"
            @input="updateAttachmentFileIds"
          />
        </label>
        <label>
          <span>发表评论</span>
          <textarea
            aria-label="评论正文"
            :value="draftText"
            :disabled="publishing || canRecover"
            rows="4"
            @input="updateDraft"
          />
        </label>
        <p>{{ [...draftText].length }} / 10000 个 Unicode 码点</p>
        <button
          type="submit"
          :disabled="publishing || !canPublish"
        >
          {{ publishing ? '正在发布…' : confirmPublish ? '确认发布评论' : '发布评论' }}
        </button>
      </form>
      <p
        v-if="attachmentNotice"
        role="status"
        aria-live="polite"
      >
        {{ attachmentNotice }}
      </p>
      <ProblemSummary
        v-if="attachmentProblem"
        :problem="attachmentProblem"
      />
    </template>

    <button
      v-if="canRecoverDetach"
      type="button"
      :disabled="detachingAttachment"
      @click="emit('recoverDetach')"
    >
      {{ detachingAttachment ? '正在查询解绑结果…' : '查询附件解绑结果' }}
    </button>

    <button
      v-if="canRecover"
      type="button"
      :disabled="publishing"
      @click="emit('recover')"
    >
      {{ publishing ? '正在查询结果…' : '查询评论发布结果' }}
    </button>
    <template v-if="!readable">
      <button
        v-if="canRetryDetail"
        type="button"
        :disabled="refreshingDetail"
        @click="emit('retryDetail')"
      >
        {{ refreshingDetail ? '正在读取最新详情…' : '重试读取最新详情' }}
      </button>
    </template>

    <p
      v-if="notice"
      role="status"
      aria-live="polite"
    >
      {{ notice }}
    </p>
    <ProblemSummary
      v-if="commandProblem"
      :problem="commandProblem"
    />
  </section>
</template>

<style scoped>
.task-comments__list {
  display: grid;
  gap: 0.75rem;
  padding-left: 1.25rem;
}

.task-comments__item {
  padding: 0.75rem;
  border: 1px solid var(--color-border, #d8dee8);
  border-radius: 0.5rem;
}

.task-comments__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  color: var(--color-muted, #566176);
  font-size: 0.875rem;
}

.task-comments__body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.task-comments__composer {
  display: grid;
  gap: 0.5rem;
  margin-top: 1rem;
}

.task-comments__composer textarea {
  display: block;
  width: 100%;
}

.task-comments__attachments {
  display: grid;
  gap: 0.5rem;
  padding-left: 1rem;
}

.task-comments__attachments li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
</style>
