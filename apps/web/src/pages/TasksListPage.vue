<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';
import type { DomainPageState } from '../core/domain-api';
import type { TaskListQuery } from '../core/task-read-api';
import CursorPager from '../ui/CursorPager.vue';
import PageState from '../ui/PageState.vue';

type TaskListItem = components['schemas']['TaskPageV2']['data'][number];
type TaskSort = NonNullable<TaskListQuery['sort']>;
type TaskPreset = '' | 'mine' | 'team' | 'system' | 'completed';
type TaskStatus = NonNullable<TaskListQuery['filter[status]']>[number];
type TaskDueBucket = NonNullable<TaskListQuery['filter[dueBucket]']>[number];
type TaskFilters = { preset: TaskPreset; status?: TaskStatus; dueBucket?: TaskDueBucket; sort: TaskSort };
const props = defineProps<{
  state: DomainPageState;
  tasks: readonly TaskListItem[];
  filters: TaskFilters;
  urlWarning: string;
  hasNext: boolean;
  hasPrevious: boolean;
  canCreateTask?: boolean;
}>();
const emit = defineEmits<{
  'update:filters': [value: TaskFilters];
  retry: [];
  next: [];
  previous: [];
  'open-task': [taskId: string];
  'create-task': [];
}>();

const stateContent: Record<Exclude<DomainPageState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载任务', message: '正在读取当前身份可访问的任务。' },
  empty: { heading: '没有可显示的任务', message: '调整筛选条件，或稍后再查看。' },
  error: { heading: '任务读取失败', message: '暂时无法读取任务列表，请稍后重试。' },
  forbidden: { heading: '当前身份无权访问', message: '服务端没有授予任务读取权限。' },
  offline: { heading: '任务服务暂时不可用', message: '连接恢复后可以重新读取任务。' },
};
function update(key: 'status' | 'dueBucket' | 'sort', event: globalThis.Event) {
  const value = (event.target as globalThis.HTMLSelectElement).value;
  const next = { ...props.filters };
  if (key === 'status' || key === 'dueBucket') {
    if (value && key === 'status') next.status = value as TaskStatus;
    else if (value) next.dueBucket = value as TaskDueBucket;
    else delete next[key];
  } else {
    next.sort = value as TaskSort;
  }
  emit('update:filters', next);
}
</script>

<template>
  <div class="page domain-page tasks-list-page">
    <header class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          工作台
        </p>
        <h1>任务</h1>
        <p>仅显示当前身份在服务端获权范围内的任务。</p>
      </div>
      <button
        v-if="canCreateTask"
        class="button button--primary"
        type="button"
        aria-label="新建任务"
        @click="emit('create-task')"
      >
        新建任务
      </button>
    </header>

    <p
      v-if="urlWarning"
      class="tasks-list-url-warning"
      role="alert"
    >
      {{ urlWarning }}
    </p>

    <section
      aria-label="任务筛选"
      class="tasks-list-filters"
    >
      <label>预设
        <select
          aria-label="任务范围预设"
          :value="filters.preset"
          @change="emit('update:filters', { ...filters, preset: ($event.target as HTMLSelectElement).value as TaskPreset })"
        >
          <option value="">全部（服务端授权范围）</option>
          <option value="mine">我的任务</option>
          <option value="team">团队任务</option>
          <option value="system">系统任务</option>
          <option value="completed">已完成</option>
        </select>
      </label>
      <label>状态
        <select
          aria-label="按状态筛选"
          :value="filters.preset === 'completed' ? 'COMPLETED' : (filters.status ?? '')"
          @change="update('status', $event)"
        >
          <option value="">全部状态</option>
          <option value="TODO">待处理</option>
          <option value="IN_PROGRESS">进行中</option>
          <option value="COMPLETED">已完成</option>
          <option value="CANCELLED">已取消</option>
        </select>
      </label>
      <label>截止时间
        <select
          aria-label="按截止时间筛选"
          :value="filters.dueBucket ?? ''"
          @change="update('dueBucket', $event)"
        >
          <option value="">全部</option>
          <option value="OVERDUE">已逾期</option>
          <option value="TODAY">今天</option>
          <option value="UPCOMING">即将到期</option>
          <option value="NO_DUE">无截止时间</option>
        </select>
      </label>
      <label>排序
        <select
          aria-label="任务排序"
          :value="filters.sort"
          @change="update('sort', $event)"
        >
          <option value="dueAt,id">截止时间（早到晚）</option>
          <option value="-dueAt,-id">截止时间（晚到早）</option>
          <option value="-updatedAt,-id">最近更新</option>
          <option value="updatedAt,id">最早更新</option>
          <option value="-priority,-id">优先级（高到低）</option>
          <option value="priority,id">优先级（低到高）</option>
        </select>
      </label>
    </section>

    <PageState
      v-if="state !== 'ready'"
      :state="state"
      :heading="stateContent[state].heading"
      :message="stateContent[state].message"
      :heading-level="2"
    />
    <div
      v-if="state !== 'ready' && state !== 'forbidden'"
      class="tasks-list-recovery"
    >
      <button
        type="button"
        aria-label="重试任务列表"
        @click="emit('retry')"
      >
        重试
      </button>
      <button
        v-if="hasPrevious"
        type="button"
        aria-label="上一页"
        @click="emit('previous')"
      >
        返回已访问页
      </button>
    </div>
    <template v-if="state === 'ready'">
      <p
        v-if="tasks.length === 0"
        role="status"
      >
        当前筛选下没有任务。
      </p>
      <ul
        v-else
        class="tasks-list"
        aria-label="任务列表"
      >
        <li
          v-for="task in tasks"
          :key="task.id"
          class="tasks-list__item"
        >
          <button
            class="tasks-list__open"
            type="button"
            @click="emit('open-task', task.id)"
          >
            <span class="tasks-list__title">{{ task.title }}</span>
            <span>{{ task.status }} · {{ task.priority }}</span>
          </button>
          <p>
            {{ task.taskType }}<template v-if="task.dueAt">
              · 截止 <time :datetime="task.dueAt">{{ task.dueAt }}</time>
            </template>
          </p>
          <div class="task-progress">
            <span>进度</span><span>{{ task.progress }}%</span>
            <div
              class="task-progress__track"
              role="progressbar"
              :aria-label="`${task.title}进度`"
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
        </li>
      </ul>
      <CursorPager
        :next-cursor="hasNext ? 'available' : ''"
        :previous-cursor="hasPrevious ? 'available' : ''"
        @next="emit('next')"
        @previous="emit('previous')"
      />
    </template>
  </div>
</template>

<style scoped>
.tasks-list-filters { display: flex; flex-wrap: wrap; gap: 1rem; margin-block: 1.5rem; }
.tasks-list-url-warning { margin-block: 1rem; color: var(--color-danger, #9b1c1c); }
.tasks-list-recovery { display: flex; gap: 0.75rem; margin-top: 1rem; }
.tasks-list-filters label { display: grid; gap: 0.35rem; }
.tasks-list { display: grid; gap: 0.75rem; padding: 0; list-style: none; }
.tasks-list__item { padding: 1rem; border: 1px solid var(--color-border, #d8dee8); border-radius: 0.75rem; }
.tasks-list__open { display: flex; justify-content: space-between; gap: 1rem; width: 100%; padding: 0; border: 0; color: inherit; background: transparent; text-align: left; cursor: pointer; }
.tasks-list__open:focus-visible { outline: 3px solid var(--color-accent, #356ae6); outline-offset: 3px; }
.tasks-list__title { font-weight: 700; }
.tasks-list__item p { margin-block: 0.5rem; }
@media (max-width: 40rem) { .tasks-list-page { padding-inline: 1rem; } .tasks-list__open { flex-direction: column; } }
</style>
