<script setup lang="ts">
import { computed } from 'vue';
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import DocumentStatusTimeline from '../ui/DocumentStatusTimeline.vue';
import DocumentVersionList from '../ui/DocumentVersionList.vue';
import PageState, { type PageStateKind } from '../ui/PageState.vue';

type Document = components['schemas']['DocumentV2'];
type Version = components['schemas']['DocumentVersionV2'];
type Activity = components['schemas']['ActivityItemV2'];
type DetailState = PageStateKind | 'ready';

type Props =
  | { state: 'ready'; document: Document; versions: readonly Version[]; activities: readonly Activity[]; showActivities?: boolean }
  | { state: PageStateKind; document: null; versions: readonly Version[]; activities: readonly Activity[]; showActivities?: boolean };

const props = withDefaults(defineProps<Props>(), { showActivities: true });

const displayState = computed(() => props.state === 'ready' && !props.document ? 'error' : props.state);

const stateCopy: Record<Exclude<DetailState, 'ready'>, { heading: string; message: string }> = {
  loading: { heading: '正在加载文档', message: '文档信息加载完成后会显示在这里。' },
  empty: { heading: '找不到文档', message: '该文档可能已被移除。' },
  error: { heading: '文档读取失败', message: '请稍后重试。' },
  forbidden: { heading: '无权查看此文档', message: '请联系管理员确认访问权限。' },
  offline: { heading: '暂时无法连接', message: '恢复连接后请重试。' },
};
</script>

<template>
  <div class="page domain-page detail-page">
    <PageState
      v-if="displayState !== 'ready'"
      :state="displayState"
      :heading="stateCopy[displayState].heading"
      :message="stateCopy[displayState].message"
      :heading-level="1"
    />
    <template v-else-if="document">
      <section
        class="page-intro domain-page__intro"
        aria-labelledby="document-detail-heading"
      >
        <div>
          <p class="eyebrow">
            文档详情
          </p>
          <h1 id="document-detail-heading">
            {{ document.title }}
          </h1>
        </div>
      </section>
      <article
        class="detail-card"
        aria-labelledby="document-summary-heading"
        data-testid="document-summary"
      >
        <h2 id="document-summary-heading">
          文档信息
        </h2>
        <dl>
          <div><dt>文档类型</dt><dd>{{ document.documentType }}</dd></div>
          <div><dt>文档编号</dt><dd>{{ document.number || '未编号' }}</dd></div>
          <div><dt>文档状态</dt><dd>{{ document.status }}</dd></div>
          <div><dt>渲染状态</dt><dd>{{ document.render.status }}</dd></div>
        </dl>
      </article>
      <DocumentVersionList :versions="versions" />
      <DocumentStatusTimeline
        v-if="props.showActivities"
        :activities="activities"
      />
    </template>
  </div>
</template>

<style scoped>
.detail-page :deep(h1),
.detail-page :deep(h3) {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
