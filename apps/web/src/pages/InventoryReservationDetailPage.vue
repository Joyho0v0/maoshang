<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from '../core/inventory-api';
import { invalidateV2Queries, reservationMutationInvalidations, reservationQueryKey } from '../core/v2-cache';
import { isConflictError, toDomainApiError } from '../core/domain-api';
import { asDecimalString } from '../core/formatters';
import ConflictDialog from '../ui/ConflictDialog.vue';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import PageState from '../ui/PageState.vue';
import QuantityText from '../ui/QuantityText.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from './domain-page-helpers';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const queryClient = useQueryClient();
const reservationId = computed(() => String(route.params.reservationId));
const reservationQuery = useQuery({ queryKey: computed(() => reservationQueryKey(reservationId.value)), queryFn: () => api.getReservation(reservationId.value) });
const action = ref<'RELEASE' | 'ISSUE'>('RELEASE');
const reasonCode = ref<'USER_RELEASE' | 'DATA_CORRECTION'>('USER_RELEASE');
const note = ref('');
const selected = ref<Record<string, boolean>>({});
const lineQuantities = ref<Record<string, string>>({});
const pending = ref(false);
const success = ref('');
const conflictOpen = ref(false);
const state = computed(() => listState(reservationQuery.isPending.value, reservationQuery.data.value ? 1 : undefined, reservationQuery.error.value));
const copy = computed(() => pageStateMessage(state.value));
const reservation = computed(() => reservationQuery.data.value?.data);
const etag = computed(() => reservationQuery.data.value?.etag ?? '');
const executableLines = computed(() => (reservation.value?.lines ?? []).filter((line) => /^\d+(?:\.\d+)?$/.test(String(line.activeQuantity)) && String(line.activeQuantity) !== '0.000000'));
const selectedLines = computed(() => executableLines.value
  .filter((line) => selected.value[line.id] === true)
  .map((line) => ({ reservationLineId: line.id, quantity: lineQuantities.value[line.id] || asDecimalString(line.activeQuantity) }))
  .filter((line) => /^(?=.*[1-9])(?:0|[1-9]\d{0,11})\.\d{6}$/.test(line.quantity)));
const actionAllowed = computed(() => reservation.value?.status === 'ACTIVE' || reservation.value?.status === 'PARTIALLY_CONSUMED');
const errors = computed(() => reservationQuery.error.value ? toDomainApiError(reservationQuery.error.value).problem : undefined);
const mutationProblem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const submitAttempt = ref(0);
const submitAttempted = ref(false);
const validationErrors = computed(() => {
  const next: Array<{ field: string; message: string }> = [];
  const selectedExecutableLines = executableLines.value.filter((line) => selected.value[line.id] === true);
  if (selectedExecutableLines.length === 0) next.push({ field: 'reservation-action', message: '至少选择一条可执行预留行。' });
  for (const line of selectedExecutableLines) {
    const value = lineQuantities.value[line.id] ?? '';
    const field = `reservation-quantity-${line.id}`;
    if (!/^(?=.*[1-9])(?:0|[1-9]\d{0,11})\.\d{6}$/.test(value)) {
      next.push({ field, message: `${line.skuId} 的数量必须是正的六位小数字符串。` });
      continue;
    }
    const requested = quantityUnits(value);
    const active = quantityUnits(String(line.activeQuantity));
    if (requested === undefined || active === undefined || requested > active) {
      next.push({ field, message: `${line.skuId} 的数量不能超过当前可执行数量。` });
    }
  }
  return next;
});
const visibleValidationErrors = computed(() => submitAttempted.value ? validationErrors.value : []);

watch(reservation, (value) => {
  if (value === undefined) return;
  const nextSelected: Record<string, boolean> = {};
  const nextQuantities: Record<string, string> = {};
  for (const line of value.lines) {
    const executable = executableLines.value.some((candidate) => candidate.id === line.id);
    nextSelected[line.id] = executable;
    nextQuantities[line.id] = asDecimalString(line.activeQuantity);
  }
  selected.value = nextSelected;
  lineQuantities.value = nextQuantities;
}, { immediate: true });

function can(capability: string): boolean { return api.capabilities === undefined || api.capabilities.includes(capability); }
function retry(): void { void reservationQuery.refetch(); }
async function submit(): Promise<void> {
  submitAttempted.value = true;
  submitAttempt.value += 1;
  if (!etag.value || pending.value || !actionAllowed.value || validationErrors.value.length > 0) return;
  pending.value = true;
  success.value = '';
  mutationProblem.value = undefined;
  try {
    const result = action.value === 'RELEASE'
      ? await api.releaseReservation(reservationId.value, { action: 'RELEASE', reasonCode: reasonCode.value, note: note.value || '按选中行释放', lines: selectedLines.value }, etag.value)
      : await api.issueReservation(reservationId.value, { action: 'ISSUE', lines: selectedLines.value }, etag.value);
    const resolved = await resolveV2Mutation(result);
    success.value = `操作已完成，最新预留状态：${resolved.data.reservation.status}`;
    await invalidateV2Queries(queryClient, reservationMutationInvalidations({
      reservationId: resolved.data.reservation.id,
      operationId: resolved.data.operation.id,
      orderId: resolved.data.reservation.orderId,
      paymentId: resolved.data.reservation.paymentId,
    }));
    await reservationQuery.refetch();
  } catch (error) {
    mutationProblem.value = toDomainApiError(error).problem;
    if (isConflictError(error)) conflictOpen.value = true;
  } finally { pending.value = false; }
}
async function refreshAndClose(): Promise<void> { conflictOpen.value = false; await reservationQuery.refetch(); }
function quantityUnits(value: string): bigint | undefined {
  if (!/^\d+\.\d{6}$/.test(value)) return undefined;
  try { return BigInt(value.replace('.', '')); } catch { return undefined; }
}
</script>

<template>
  <div class="page domain-page detail-page">
    <RouterLink
      class="back-link"
      to="/inventory?tab=reservations"
    >
      ← 返回预留
    </RouterLink>
    <section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          库存预留
        </p><h1>预留详情</h1><p>条件写入必须携带最新 ETag；写操作成功后只按服务端返回刷新，不做乐观更新。</p>
      </div>
    </section>
    <PageState
      v-if="state !== 'ready'"
      :state="state"
      :heading="copy.heading"
      :message="copy.message"
      :request-id="problemRequestId(reservationQuery.error.value)"
      action-label="重新加载"
      @action="retry"
    />
    <template v-else-if="reservation">
      <p
        v-if="success"
        class="success-notice"
        role="status"
        aria-live="polite"
      >
        {{ success }}
      </p>
      <ProblemSummary
        v-if="errors && !isConflictError(reservationQuery.error.value)"
        :problem="errors"
      />
      <ProblemSummary
        v-if="mutationProblem"
        :problem="mutationProblem"
      />
      <FormErrorSummary
        :errors="visibleValidationErrors"
        :focus-token="submitAttempt"
      />
      <section class="detail-grid">
        <article class="detail-card">
          <h2>预留信息</h2><dl>
            <div><dt>ID</dt><dd>{{ reservation.id }}</dd></div><div>
              <dt>订单</dt><dd>
                <RouterLink
                  v-if="can('order.read')"
                  :to="`/orders/${reservation.orderId}`"
                >
                  {{ reservation.orderId }}
                </RouterLink><span v-else>{{ reservation.orderId }}</span>
              </dd>
            </div><div>
              <dt>收款</dt><dd>
                <RouterLink
                  v-if="can('payment.read')"
                  :to="`/payments/${reservation.paymentId}`"
                >
                  {{ reservation.paymentId }}
                </RouterLink><span v-else>{{ reservation.paymentId }}</span>
              </dd>
            </div><div><dt>状态</dt><dd>{{ reservation.status }}</dd></div><div><dt>ETag</dt><dd>{{ etag || '缺少版本标识' }}</dd></div>
          </dl>
        </article>
        <article class="detail-card">
          <h2>可执行数量</h2><dl>
            <div
              v-for="line in reservation.lines"
              :key="line.id"
            >
              <dt>{{ line.skuId }}</dt><dd>
                <QuantityText
                  :value="asDecimalString(line.activeQuantity)"
                  :unit="line.unit"
                /> <small>可用</small>
              </dd>
            </div>
          </dl>
        </article>
      </section>
      <section
        v-if="can('inventory.adjust') && actionAllowed"
        class="command-panel"
      >
        <h2>执行预留命令</h2><p class="muted-copy">
          当前身份只有在服务端授予 `inventory.adjust` 且页面捕获 ETag 后才能写入。
        </p><div class="table-scroll">
          <table aria-label="预留可执行行">
            <thead><tr><th>选择</th><th>SKU</th><th>可执行数量</th><th>本次数量</th></tr></thead>
            <tbody>
              <tr
                v-for="line in executableLines"
                :key="line.id"
              >
                <td>
                  <input
                    :id="`reservation-line-${line.id}`"
                    v-model="selected[line.id]"
                    type="checkbox"
                    :aria-label="`选择 ${line.skuId}`"
                  >
                </td>
                <td><label :for="`reservation-line-${line.id}`">{{ line.skuId }}</label></td>
                <td>
                  <QuantityText
                    :value="asDecimalString(line.activeQuantity)"
                    :unit="line.unit"
                  />
                </td>
                <td>
                  <input
                    :id="`reservation-quantity-${line.id}`"
                    v-model="lineQuantities[line.id]"
                    :name="`reservation-quantity-${line.id}`"
                    inputmode="decimal"
                    placeholder="0.000000"
                    aria-label="本次数量"
                    :aria-describedby="validationErrors.some((error) => error.field === `reservation-quantity-${line.id}`) ? `reservation-quantity-${line.id}-error` : undefined"
                  >
                  <p
                    v-if="submitAttempted && validationErrors.some((error) => error.field === `reservation-quantity-${line.id}`)"
                    :id="`reservation-quantity-${line.id}-error`"
                    class="field-error"
                    role="alert"
                  >
                    {{ validationErrors.find((error) => error.field === `reservation-quantity-${line.id}`)?.message }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div><div class="list-toolbar">
          <label for="reservation-action">动作</label><select
            id="reservation-action"
            v-model="action"
            name="action"
            autocomplete="off"
          >
            <option value="RELEASE">
              释放
            </option><option value="ISSUE">
              出库
            </option>
          </select><template v-if="action === 'RELEASE'">
            <label for="reservation-reason">原因</label><select
              id="reservation-reason"
              v-model="reasonCode"
              name="reasonCode"
              autocomplete="off"
            >
              <option value="USER_RELEASE">
                用户释放
              </option><option value="DATA_CORRECTION">
                数据修正
              </option>
            </select><label for="reservation-note">备注</label><input
              id="reservation-note"
              v-model="note"
              name="note"
              autocomplete="off"
            >
          </template>
        </div><div class="command-actions">
          <button
            class="button"
            type="button"
            :disabled="pending || !etag"
            @click="submit"
          >
            {{ pending ? '提交中…' : action === 'RELEASE' ? '释放预留' : '执行出库' }}
          </button><span
            v-if="!etag"
            class="muted-action"
          >缺少 ETag，请刷新后再写入。</span>
        </div>
      </section>
      <ConflictDialog
        :open="conflictOpen"
        :current-version="problemCurrentVersion(mutationProblem)"
        :current-etag="problemCurrentEtag(mutationProblem)"
        :request-id="problemRequestId(mutationProblem)"
        @refresh="refreshAndClose"
        @close="conflictOpen = false"
      />
    </template>
  </div>
</template>
