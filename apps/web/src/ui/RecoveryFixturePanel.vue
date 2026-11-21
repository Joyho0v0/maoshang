<script setup lang="ts">
import { ref } from 'vue';

import {
  runRecoveryFixture,
  type RecoveryFixtureEvidence,
  type RecoveryFixtureScenario,
} from '../core/recovery-fixtures';

const scenario = ref<RecoveryFixtureScenario>(502);
const evidence = ref<RecoveryFixtureEvidence>();
const running = ref(false);
const errorMessage = ref<string>();

async function runScenario(): Promise<void> {
  running.value = true;
  errorMessage.value = undefined;
  evidence.value = undefined;
  try {
    evidence.value = await runRecoveryFixture(scenario.value);
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Fixture failed.';
  } finally {
    running.value = false;
  }
}
</script>

<template>
  <section
    class="ui-harness-page__recovery"
    aria-labelledby="recovery-fixture-title"
  >
    <div class="page-intro">
      <div>
        <p class="eyebrow">
          本地 fixture / Mock 证据
        </p>
        <h2 id="recovery-fixture-title">
          结果未知与 session epoch 隔离
        </h2>
        <p>
          通过生产 generated contract adapter 驱动本地 stub；不会连接真实 API、数据库或生产边界。
        </p>
      </div>
    </div>
    <label for="recovery-scenario">场景</label>
    <select
      id="recovery-scenario"
      v-model="scenario"
      data-testid="recovery-scenario"
    >
      <option :value="502">
        502 result-unknown → status recovery
      </option>
      <option :value="503">
        503 result-unknown → status recovery
      </option>
      <option value="session-epoch">
        session A → session B epoch isolation
      </option>
      <option value="reservation-issue">
        reservation ISSUE terminal recovery
      </option>
      <option value="reservation-release">
        reservation RELEASE terminal recovery
      </option>
    </select>
    <button
      class="button"
      type="button"
      data-testid="run-recovery-fixture"
      :disabled="running"
      @click="runScenario"
    >
      {{ running ? '运行中…' : '运行 fixture' }}
    </button>
    <p
      v-if="errorMessage"
      class="state-panel state-panel--error"
      data-testid="recovery-fixture-error"
      role="alert"
    >
      {{ errorMessage }}
    </p>
    <pre
      v-if="evidence"
      class="ui-harness-page__evidence"
      data-testid="recovery-fixture-evidence"
    >{{ JSON.stringify(evidence, null, 2) }}</pre>
    <p
      v-else
      class="table-state"
      data-testid="recovery-fixture-empty"
    >
      尚未运行 fixture。
    </p>
  </section>
</template>
