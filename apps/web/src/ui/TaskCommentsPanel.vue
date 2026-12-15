<script setup lang="ts">
import { computed } from 'vue'
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types'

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
}>()

function updateDraft(event: globalThis.Event): void {
  if (!(event.target instanceof globalThis.HTMLTextAreaElement)) return
  emit('updateDraft', event.target.value)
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
    </template>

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
</style>
