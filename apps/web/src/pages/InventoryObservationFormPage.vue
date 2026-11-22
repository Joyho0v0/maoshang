<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation, type InventoryObservationCreateRequest } from '../core/inventory-api';
import { toDomainApiError } from '../core/domain-api';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const router = useRouter();
const skuId = ref('');
const availabilityStatus = ref<InventoryObservationCreateRequest['availabilityStatus']>('AVAILABLE');
const note = ref('');
const observedAt = ref(new Date().toISOString().slice(0, 16));
const submitting = ref(false);
const receiptId = ref('');
const submitAttempt = ref(0);
const submitAttempted = ref(false);
const problem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const errors = computed(() => [
  ...(uuidPattern.test(skuId.value.trim()) ? [] : [{ field: 'observation-sku', message: '请填写有效的 SKU UUID。' }]),
  ...(note.value.trim() ? [] : [{ field: 'observation-note', message: '请填写现场备注。' }]),
  ...(Number.isFinite(Date.parse(observedAt.value)) ? [] : [{ field: 'observation-time', message: '请填写有效的观察时间。' }]),
]);
const visibleErrors = computed(() => submitAttempted.value ? errors.value : []);
async function submit(): Promise<void> {
  submitAttempted.value = true;
  submitAttempt.value += 1;
  if (errors.value.length > 0 || submitting.value) return;
  submitting.value = true; problem.value = undefined;
  try {
    const result = await api.createObservation({ skuId: skuId.value.trim(), availabilityStatus: availabilityStatus.value, note: note.value.trim(), observedAt: new Date(observedAt.value).toISOString() });
    const resolved = await resolveV2Mutation(result);
    if (api.capabilities?.includes('inventory.read') !== false) await router.push(`/inventory/observations/${resolved.data.id}`);
    else receiptId.value = resolved.data.id;
  } catch (error) { problem.value = toDomainApiError(error).problem; } finally { submitting.value = false; }
}
</script>

<template>
  <div class="page form-page">
    <RouterLink
      class="back-link"
      to="/inventory?tab=observations"
    >
      ← 返回库存
    </RouterLink><p class="eyebrow">
      库存观察
    </p><h1>新增观察</h1><p class="form-intro">
      记录现场看到的可用性，不把观察直接当作库存余额或流水。
    </p><p
      v-if="receiptId"
      class="success-notice"
      role="status"
      aria-live="polite"
    >
      观察已创建。资源 ID：<code>{{ receiptId }}</code>。当前身份没有库存读取权限，请保留该回执并让具备读取权限的成员查看详情。
    </p><ProblemSummary
      v-if="problem"
      :problem="problem"
    /><FormErrorSummary
      :errors="visibleErrors"
      :focus-token="submitAttempt"
    /><form
      class="domain-form"
      @submit.prevent="submit"
    >
      <label for="observation-sku">SKU UUID</label><input
        id="observation-sku"
        v-model="skuId"
        name="skuId"
        autocomplete="off"
      ><label for="observation-status">可用状态</label><select
        id="observation-status"
        v-model="availabilityStatus"
        name="availabilityStatus"
        autocomplete="off"
      >
        <option value="UNKNOWN">
          未知
        </option><option value="AVAILABLE">
          可用
        </option><option value="OUT_OF_STOCK">
          缺货
        </option>
      </select><label for="observation-note">现场备注</label><textarea
        id="observation-note"
        v-model="note"
        name="note"
        autocomplete="off"
      /><label for="observation-time">观察时间</label><input
        id="observation-time"
        v-model="observedAt"
        type="datetime-local"
        name="observedAt"
        autocomplete="off"
      ><div class="form-actions">
        <button
          class="button"
          type="submit"
          :disabled="submitting"
        >
          {{ submitting ? '保存中…' : '保存观察' }}
        </button><RouterLink
          class="button button--quiet"
          to="/inventory?tab=observations"
        >
          取消
        </RouterLink>
      </div>
    </form>
  </div>
</template>
