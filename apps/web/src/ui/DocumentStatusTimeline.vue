<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

type ActivityItem = components['schemas']['ActivityItemV2'];
type PickEach<T, K extends keyof T> = T extends unknown ? Pick<T, K> : never;
type ActivityActor = PickEach<ActivityItem['actor'], 'visibility' | 'label'>;
type DocumentActivityItem = Pick<ActivityItem, 'id' | 'action' | 'reason' | 'note' | 'occurredAt'> & {
  actor: ActivityActor;
};

defineProps<{ activities: readonly DocumentActivityItem[] }>();
</script>

<template>
  <section aria-labelledby="document-status-timeline-heading">
    <h2 id="document-status-timeline-heading">
      文档活动
    </h2>
    <p v-if="activities.length === 0">
      暂无活动记录
    </p>
    <ol v-else>
      <li
        v-for="activity in activities"
        :key="activity.id"
      >
        <h3>{{ activity.action }}</h3>
        <p>操作人：{{ activity.actor.visibility === 'REDACTED' ? '不可见的操作人' : activity.actor.label }}</p>
        <p v-if="activity.reason">
          原因：{{ activity.reason }}
        </p>
        <p v-if="activity.note">
          备注：{{ activity.note }}
        </p>
        <time :datetime="activity.occurredAt">{{ activity.occurredAt }}</time>
      </li>
    </ol>
  </section>
</template>
