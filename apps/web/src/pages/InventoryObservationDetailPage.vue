<script setup lang="ts">
import { computed, inject } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi } from '../core/inventory-api';
import { formatDateTime } from '../core/formatters';
import PageState from '../ui/PageState.vue';
import { listState, pageStateMessage, problemRequestId } from './domain-page-helpers';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const id = computed(() => String(route.params.observationId));
const query = useQuery({ queryKey: computed(() => ['v2', 'inventory', 'observation', id.value]), queryFn: () => api.getObservation(id.value) });
const state = computed(() => listState(query.isPending.value, query.data.value ? 1 : undefined, query.error.value));
const copy = computed(() => pageStateMessage(state.value));
</script>

<template>
  <div class="page domain-page detail-page">
    <RouterLink
      class="back-link"
      to="/inventory?tab=observations"
    >
      ← 返回观察
    </RouterLink><section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          库存观察
        </p><h1>观察详情</h1><p>观察记录是现场事实，详情只展示服务端返回的原始字段。</p>
      </div>
    </section><PageState
      v-if="state !== 'ready'"
      :state="state"
      :heading="copy.heading"
      :message="copy.message"
      :request-id="problemRequestId(query.error.value)"
      action-label="重新加载"
      @action="query.refetch"
    /><template v-else-if="query.data.value">
      <article class="detail-card">
        <h2>观察信息</h2><dl><div><dt>ID</dt><dd>{{ query.data.value.data.id }}</dd></div><div><dt>SKU</dt><dd>{{ query.data.value.data.skuId }}</dd></div><div><dt>状态</dt><dd>{{ query.data.value.data.availabilityStatus }}</dd></div><div><dt>备注</dt><dd>{{ query.data.value.data.note }}</dd></div><div><dt>观察时间</dt><dd>{{ formatDateTime(query.data.value.data.observedAt) }}</dd></div><div><dt>记录人</dt><dd>{{ query.data.value.data.observedBy }}</dd></div></dl>
      </article>
    </template>
  </div>
</template>
