<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from '../core/inventory-api';
import { toDomainApiError } from '../core/domain-api';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const router = useRouter();
const kind = computed<'initial' | 'receipt' | 'adjustment'>(() => route.path.endsWith('initial-receipt') ? 'initial' : route.path.endsWith('adjustment') ? 'adjustment' : 'receipt');
const skuId = ref('');
const locationId = ref('00000000-0000-4000-8000-000000000601');
const quantity = ref(kind.value === 'adjustment' ? '-1.000000' : '1.000000');
const note = ref('');
const reasonCode = ref<'STOCK_COUNT_CORRECTION' | 'DAMAGE' | 'LOSS' | 'FOUND' | 'DATA_CORRECTION'>('STOCK_COUNT_CORRECTION');
const submitting = ref(false);
const receiptId = ref('');
const submitAttempt = ref(0);
const submitAttempted = ref(false);
const problem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positiveQuantityPattern = /^(?=.*[1-9])(?:0|[1-9]\d{0,11})\.\d{6}$/;
const signedQuantityPattern = /^(?=.*[1-9])-?(?:0|[1-9]\d{0,11})\.\d{6}$/;
const errors = computed(() => [
  ...(uuidPattern.test(skuId.value.trim()) ? [] : [{ field: 'operation-sku', message: '请填写有效的 SKU UUID。' }]),
  ...(uuidPattern.test(locationId.value.trim()) ? [] : [{ field: 'operation-location', message: '请填写有效的地点 UUID。' }]),
  ...((kind.value === 'adjustment' ? signedQuantityPattern : positiveQuantityPattern).test(quantity.value) ? [] : [{ field: 'operation-quantity', message: kind.value === 'adjustment' ? '调整必须是非零的有符号六位小数字符串。' : '数量必须是正的六位小数字符串。' }]),
  ...(kind.value === 'adjustment' && note.value.trim() ? [] : kind.value === 'adjustment' ? [{ field: 'operation-note', message: '调整必须填写原因说明。' }] : []),
]);
const visibleErrors = computed(() => submitAttempted.value ? errors.value : []);
async function submit(): Promise<void> {
  submitAttempted.value = true;
  submitAttempt.value += 1;
  if (errors.value.length > 0 || submitting.value) return;
  submitting.value = true; problem.value = undefined;
  try {
    const result = kind.value === 'initial'
      ? await api.createInitialReceipt({ action: 'INITIAL_RECEIPT', lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantity: quantity.value }] })
      : kind.value === 'receipt'
        ? await api.createReceipt({ action: 'RECEIPT', lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantity: quantity.value }] })
        : await api.createAdjustment({ action: 'ADJUSTMENT', reasonCode: reasonCode.value, note: note.value.trim(), lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantityDelta: quantity.value }] });
    const resolved = await resolveV2Mutation(result);
    if (api.capabilities?.includes('inventory.read') !== false) await router.push(`/inventory/operations/${resolved.data.id}`);
    else receiptId.value = resolved.data.id;
  } catch (error) { problem.value = toDomainApiError(error).problem; } finally { submitting.value = false; }
}
</script>

<template>
  <div class="page form-page">
    <RouterLink
      class="back-link"
      to="/inventory?tab=balances"
    >
      ← 返回库存
    </RouterLink><p class="eyebrow">
      库存操作
    </p><h1>{{ kind === 'initial' ? '初始入库' : kind === 'receipt' ? '常规入库' : '库存调整' }}</h1><p class="form-intro">
      操作请求使用冻结 v2 schema；数量保持六位小数字符串，提交成功后只接受服务端返回的 operation。
    </p><p
      v-if="receiptId"
      class="success-notice"
      role="status"
      aria-live="polite"
    >
      操作已创建。资源 ID：<code>{{ receiptId }}</code>。当前身份没有库存读取权限，请保留该回执并让具备读取权限的成员查看详情。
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
      <label for="operation-sku">SKU UUID</label><input
        id="operation-sku"
        v-model="skuId"
        name="skuId"
        autocomplete="off"
      ><label for="operation-location">地点 UUID</label><input
        id="operation-location"
        v-model="locationId"
        name="locationId"
        autocomplete="off"
      ><label for="operation-quantity">{{ kind === 'adjustment' ? '调整数量（有符号）' : '数量（正数）' }}</label><input
        id="operation-quantity"
        v-model="quantity"
        name="quantity"
        autocomplete="off"
        inputmode="decimal"
      ><template v-if="kind === 'adjustment'">
        <label for="operation-reason">调整原因</label><select
          id="operation-reason"
          v-model="reasonCode"
          name="reasonCode"
          autocomplete="off"
        >
          <option value="STOCK_COUNT_CORRECTION">
            盘点修正
          </option><option value="DAMAGE">
            损坏
          </option><option value="LOSS">
            损失
          </option><option value="FOUND">
            盘盈
          </option><option value="DATA_CORRECTION">
            数据修正
          </option>
        </select><label for="operation-note">说明</label><textarea
          id="operation-note"
          v-model="note"
          name="note"
          autocomplete="off"
        />
      </template><div class="form-actions">
        <button
          class="button"
          type="submit"
          :disabled="submitting"
        >
          {{ submitting ? '提交中…' : '提交操作' }}
        </button><RouterLink
          class="button button--quiet"
          to="/inventory?tab=balances"
        >
          取消
        </RouterLink>
      </div>
    </form>
  </div>
</template>
