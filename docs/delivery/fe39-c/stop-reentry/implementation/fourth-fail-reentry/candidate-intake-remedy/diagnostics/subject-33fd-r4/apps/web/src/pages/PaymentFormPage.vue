<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation, type PaymentCreateRequest } from '../core/inventory-api';
import { toDomainApiError } from '../core/domain-api';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const router = useRouter();
const orderId = ref('00000000-0000-4000-8000-000000000401');
const paymentType = ref<PaymentCreateRequest['paymentType']>('DEPOSIT');
const amount = ref('1200.0000');
const currency = ref('CNY');
const method = ref<PaymentCreateRequest['method']>('BANK_TRANSFER');
const submitting = ref(false);
const receiptId = ref('');
const submitAttempt = ref(0);
const submitAttempted = ref(false);
const problem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const amountPattern = /^(?=.*[1-9])(?:0|[1-9]\d{0,14})\.\d{4}$/;
const errors = computed(() => [
  ...(uuidPattern.test(orderId.value.trim()) ? [] : [{ field: 'payment-order', message: '请填写有效的订单 UUID。' }]),
  ...(amountPattern.test(amount.value) ? [] : [{ field: 'payment-amount', message: '金额必须是正的 numeric(19,4) 四位小数字符串。' }]),
  ...(/^[A-Z]{3}$/.test(currency.value.trim()) ? [] : [{ field: 'payment-currency', message: '币种必须是三个大写字母。' }]),
]);
const visibleErrors = computed(() => submitAttempted.value ? errors.value : []);
async function submit(): Promise<void> {
  submitAttempted.value = true;
  submitAttempt.value += 1;
  if (errors.value.length > 0 || submitting.value) return;
  submitting.value = true; problem.value = undefined;
  try {
    const result = await api.createPayment({ orderId: orderId.value.trim(), paymentType: paymentType.value, amount: amount.value, currency: currency.value.trim(), method: method.value });
    const resolved = await resolveV2Mutation(result);
    if (api.capabilities?.includes('payment.read') !== false) await router.push(`/payments/${resolved.data.id}`);
    else receiptId.value = resolved.data.id;
  } catch (error) { problem.value = toDomainApiError(error).problem; } finally { submitting.value = false; }
}
</script>

<template>
  <div class="page form-page">
    <RouterLink
      class="back-link"
      to="/payments"
    >
      ← 返回收款
    </RouterLink><p class="eyebrow">
      应收与收款
    </p><h1>新建收款</h1><p class="form-intro">
      金额以 canonical numeric(19,4) 字符串提交，不在浏览器中经过 number 运算。
    </p><p
      v-if="receiptId"
      class="success-notice"
      role="status"
      aria-live="polite"
    >
      收款已创建。资源 ID：<code>{{ receiptId }}</code>。当前身份没有收款读取权限，请保留该回执并让具备读取权限的成员查看详情。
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
      <label for="payment-order">订单 UUID</label><input
        id="payment-order"
        v-model="orderId"
        name="orderId"
        autocomplete="off"
      ><label for="payment-type">收款类型</label><select
        id="payment-type"
        v-model="paymentType"
        name="paymentType"
        autocomplete="off"
      >
        <option value="DEPOSIT">
          定金
        </option><option value="BALANCE">
          尾款
        </option><option value="REFUND">
          退款
        </option>
      </select><label for="payment-amount">金额</label><input
        id="payment-amount"
        v-model="amount"
        name="amount"
        autocomplete="off"
        inputmode="decimal"
      ><label for="payment-currency">币种</label><input
        id="payment-currency"
        v-model="currency"
        name="currency"
        autocomplete="off"
      ><label for="payment-method">方式</label><select
        id="payment-method"
        v-model="method"
        name="method"
        autocomplete="off"
      >
        <option value="BANK_TRANSFER">
          银行转账
        </option><option value="CASH">
          现金
        </option><option value="CARD">
          银行卡
        </option><option value="OTHER">
          其他
        </option>
      </select><div class="form-actions">
        <button
          class="button"
          type="submit"
          :disabled="submitting"
        >
          {{ submitting ? '提交中…' : '保存收款' }}
        </button><RouterLink
          class="button button--quiet"
          to="/payments"
        >
          取消
        </RouterLink>
      </div>
    </form>
  </div>
</template>
