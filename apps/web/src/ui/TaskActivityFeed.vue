<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types'

type ActivityItem = components['schemas']['ActivityItemV2']

defineProps<{
  activities: ActivityItem[]
}>()
</script>

<template>
  <section aria-label="任务活动">
    <p v-if="activities.length === 0">
      暂无活动记录
    </p>
    <ol v-else>
      <li
        v-for="activity in activities"
        :key="activity.id"
      >
        <time :datetime="activity.occurredAt">{{ activity.occurredAt }}</time>
        <span>{{ activity.action }}</span>
        <span>{{ activity.actor.visibility === 'VISIBLE' ? activity.actor.label : '已隐藏' }}</span>
        <p v-if="activity.reason">
          原因：{{ activity.reason }}
        </p>
        <p v-if="activity.note">
          {{ activity.note }}
        </p>
      </li>
    </ol>
  </section>
</template>
