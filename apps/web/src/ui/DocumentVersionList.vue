<script setup lang="ts">
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

type DocumentVersion = components['schemas']['DocumentVersionV2'];
type PickEach<T, K extends keyof T> = T extends unknown ? Pick<T, K> : never;
type VersionCreator = PickEach<DocumentVersion['createdBy'], 'visibility' | 'label'>;
type DocumentVersionListItem = Pick<DocumentVersion, 'id' | 'versionNo' | 'status' | 'title' | 'createdAt'> & {
  createdBy: VersionCreator;
  render: Pick<DocumentVersion['render'], 'status'>;
};

defineProps<{ versions: readonly DocumentVersionListItem[] }>();
</script>

<template>
  <section aria-labelledby="document-version-list-heading">
    <h2 id="document-version-list-heading">
      历史版本
    </h2>
    <p v-if="versions.length === 0">
      暂无历史版本
    </p>
    <ol v-else>
      <li
        v-for="version in versions"
        :key="version.id"
      >
        <h3>版本 {{ version.versionNo }}：{{ version.title }}</h3>
        <p>文档状态：{{ version.status }}</p>
        <p v-if="version.render">
          渲染状态：{{ version.render.status }}
        </p>
        <p v-if="version.createdBy">
          创建人：{{ version.createdBy.visibility === 'REDACTED' ? '不可见的操作人' : version.createdBy.label }}
        </p>
        <time :datetime="version.createdAt">{{ version.createdAt }}</time>
      </li>
    </ol>
  </section>
</template>
