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
const problem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const errors = computed(() => [
  ...(skuId.value.trim() ? [] : [{ field: 'operation-sku', message: '请填写 SKU UUID。' }]),
  ...(locationId.value.trim() ? [] : [{ field: 'operation-location', message: '请填写地点 UUID。' }]),
  ...(/^-?(?:0|[1-9]\d*)\.\d{6}$/.test(quantity.value) && quantity.value !== '0.000000' && quantity.value !== '-0.000000' ? [] : [{ field: 'operation-quantity', message: '数量必须是非零的六位小数字符串。' }]),
  ...(kind.value === 'adjustment' && note.value.trim() ? [] : kind.value === 'adjustment' ? [{ field: 'operation-note', message: '调整必须填写原因说明。' }] : []),
]);
async function submit(): Promise<void> {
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
    else await router.push({ path: '/inventory', query: { receipt: resolved.data.id } });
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
    </p><ProblemSummary
      v-if="problem"
      :problem="problem"
    /><FormErrorSummary :errors="errors" /><form
      class="domain-form"
      @submit.prevent="submit"
    >
      <label for="operation-sku">SKU UUID</label><input
        id="operation-sku"
        v-model="skuId"
      ><label for="operation-location">地点 UUID</label><input
        id="operation-location"
        v-model="locationId"
      ><label for="operation-quantity">{{ kind === 'adjustment' ? '调整数量（有符号）' : '数量（正数）' }}</label><input
        id="operation-quantity"
        v-model="quantity"
        inputmode="decimal"
      ><template v-if="kind === 'adjustment'">
        <label for="operation-reason">调整原因</label><select
          id="operation-reason"
          v-model="reasonCode"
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
