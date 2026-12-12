<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types'

type TaskDependency = components['schemas']['TaskDependencyV2']
type VisibleDependency = Extract<TaskDependency, { visibility: 'VISIBLE' }>

defineProps<{
  dependencies: TaskDependency[]
}>()

const statusLabels: Record<VisibleDependency['status'], string> = {
  TODO: '待处理',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
}
</script>

<template>
  <section aria-label="前置任务">
    <p v-if="dependencies.length === 0">
      暂无前置任务
    </p>
    <ul v-else>
      <li
        v-for="(dependency, index) in dependencies"
        :key="index"
      >
        <template v-if="dependency.visibility === 'VISIBLE'">
          <span>{{ dependency.title }}</span>
          <span>{{ statusLabels[dependency.status] }}</span>
        </template>
        <span v-else>不可见的前置任务</span>
        <span>{{ dependency.blocking ? '阻塞中' : '不阻塞' }}</span>
      </li>
    </ul>
  </section>
</template>
