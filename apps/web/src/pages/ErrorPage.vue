<script setup lang="ts">
import { inject, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import type { SessionRuntime } from '../core/session-runtime';
import PageState from '../ui/PageState.vue';

const sessionRuntime = inject<SessionRuntime>('session-runtime');
const route = sessionRuntime === undefined ? undefined : useRoute();
const router = sessionRuntime === undefined ? undefined : useRouter();
const state = ref<'error' | 'loading'>('error');

async function retry(): Promise<void> {
  state.value = 'loading';
  if (sessionRuntime === undefined) return;
  const snapshot = await sessionRuntime.bootstrap();
  if (snapshot.status === 'authenticated' || snapshot.status === 'anonymous') {
    const returnTo = typeof route?.query.returnTo === 'string' ? route.query.returnTo : '/workspace';
    if (router !== undefined) await router.replace(returnTo);
  } else {
    state.value = 'error';
  }
}
</script>

<template>
  <div class="page page--state">
    <PageState
      v-if="state === 'error'"
      state="error"
      heading="同步暂时没有完成"
      message="请求边界已安全收口。等正式契约接入后，这里会提供可重试的错误详情。"
      action-label="重新加载"
      :heading-level="1"
      @action="retry"
    />
    <PageState
      v-else
      state="loading"
      heading="正在重新加载状态"
      message="重试动作已开始；真实适配器接入后，这里会继续显示请求结果。"
      :heading-level="1"
    />
  </div>
</template>
