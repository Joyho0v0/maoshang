<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation, type InventoryReceivablesApi, type PaymentReviewRequest } from '../core/inventory-api';
import { invalidateV2Queries, paymentMutationInvalidations, paymentQueryKey } from '../core/v2-cache';
import { isConflictError, toDomainApiError } from '../core/domain-api';
import { asDecimalString } from '../core/formatters';
import ConflictDialog from '../ui/ConflictDialog.vue';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import MoneyText from '../ui/MoneyText.vue';
import PageState from '../ui/PageState.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from './domain-page-helpers';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const queryClient = useQueryClient();
const id = computed(() => String(route.params.paymentId));
const query = useQuery({ queryKey: computed(() => paymentQueryKey(id.value)), queryFn: () => api.getPayment(id.value) });
const action = ref<'APPROVE' | 'REJECT'>('APPROVE');
const proofFileId = ref('');
const reviewNote = ref('');
const rejectReason = ref('');
const reverseReason = ref('');
const pending = ref(false);
const conflict = ref(false);
const mutationProblem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const success = ref('');
const proofAttempt = ref(0);
const proofAttempted = ref(false);
const payment = computed(() => query.data.value?.data);
const etag = computed(() => query.data.value?.etag ?? '');
const state = computed(() => listState(query.isPending.value, payment.value ? 1 : undefined, query.error.value));
const copy = computed(() => pageStateMessage(state.value));
const canCreate = computed(() => api.capabilities === undefined || api.capabilities.includes('payment.create'));
const canReview = computed(() => api.capabilities === undefined || api.capabilities.includes('payment.review'));
const isSubmitter = computed(() => payment.value?.submittedBy !== null && payment.value?.submittedBy === api.userId);
const canAttachProof = computed(() => payment.value?.status === 'PENDING' && canCreate.value);
const canSubmitReview = computed(() => payment.value?.status === 'PENDING' && canCreate.value);
const canReviewPayment = computed(() => payment.value?.status === 'PENDING_REVIEW' && canReview.value && !isSubmitter.value);
const canReversePayment = computed(() => payment.value?.status === 'APPROVED' && canReview.value);
const proofErrors = computed(() => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(proofFileId.value.trim())
  ? []
  : [{ field: 'proof-file', message: '请填写有效的 File UUID。' }]);
function can(capability: string): boolean { return api.capabilities === undefined || api.capabilities.includes(capability); }
async function run(command: () => ReturnType<InventoryReceivablesApi['createPayment']>, message: string): Promise<void> {
  if (!etag.value || pending.value) return;
  pending.value = true; mutationProblem.value = undefined; success.value = '';
  try {
    const resolved = await resolveV2Mutation(await command());
    success.value = message;
    await invalidateV2Queries(queryClient, paymentMutationInvalidations({ paymentId: resolved.data.id, orderId: resolved.data.orderId }));
    await query.refetch();
  } catch (error) { mutationProblem.value = toDomainApiError(error).problem; if (isConflictError(error)) conflict.value = true; } finally { pending.value = false; }
}
function attachProof(): Promise<void> {
  proofAttempted.value = true;
  proofAttempt.value += 1;
  if (proofErrors.value.length > 0) return Promise.resolve();
  return run(() => api.attachPaymentProof(id.value, { action: 'ATTACH_PROOF', fileId: proofFileId.value.trim() }, etag.value), '凭证引用已附加。');
}
function submitReview(): Promise<void> { return run(() => api.submitPaymentReview(id.value, { action: 'SUBMIT_REVIEW' }, etag.value), '收款已送审。'); }
function review(): Promise<void> {
  const input: PaymentReviewRequest = action.value === 'APPROVE'
    ? { action: 'APPROVE', ...(reviewNote.value ? { note: reviewNote.value } : {}) }
    : { action: 'REJECT', reason: rejectReason.value };
  return run(() => api.reviewPayment(id.value, input, etag.value), action.value === 'APPROVE' ? '收款已审核通过。' : '收款已驳回。');
}
function reverse(): Promise<void> { return run(() => api.reversePayment(id.value, { action: 'REVERSE', reason: reverseReason.value }, etag.value), '收款已冲销。'); }
</script>

<template>
  <div class="page domain-page detail-page">
    <RouterLink
      class="back-link"
      to="/payments"
    >
      ← 返回收款
    </RouterLink><section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          应收与收款
        </p><h1>收款详情</h1><p>凭证只展示已授权的 fileId 引用；本页面不上传、不浏览文件，也不直接打开 fileHref。</p>
      </div>
    </section><PageState
      v-if="state !== 'ready'"
      :state="state"
      :heading="copy.heading"
      :message="copy.message"
      :request-id="problemRequestId(query.error.value)"
      action-label="重新加载"
      @action="query.refetch"
    /><template v-else-if="payment">
      <p
        v-if="success"
        class="success-notice"
        role="status"
        aria-live="polite"
      >
        {{ success }}
      </p><ProblemSummary
        v-if="mutationProblem"
        :problem="mutationProblem"
      /><section class="detail-grid">
        <article class="detail-card">
          <h2>收款信息</h2><dl>
            <div><dt>ID</dt><dd>{{ payment.id }}</dd></div><div>
              <dt>订单</dt><dd>
                <RouterLink
                  v-if="can('order.read')"
                  :to="`/orders/${payment.orderId}`"
                >
                  {{ payment.orderId }}
                </RouterLink><span v-else>{{ payment.orderId }}</span>
              </dd>
            </div><div><dt>类型</dt><dd>{{ payment.paymentType }}</dd></div><div>
              <dt>金额</dt><dd>
                <MoneyText
                  :value="asDecimalString(payment.amount)"
                  :currency="payment.currency"
                />
              </dd>
            </div><div><dt>状态</dt><dd>{{ payment.status }}</dd></div><div><dt>ETag</dt><dd>{{ etag || '缺少版本标识' }}</dd></div><div><dt>提交人</dt><dd>{{ payment.submittedBy ?? '尚未送审' }}</dd></div>
          </dl>
        </article><article class="detail-card">
          <h2>凭证引用</h2><ul class="history-list">
            <li
              v-for="proof in payment.proofs"
              :key="proof.id"
            >
              {{ proof.fileId }} · 附加人 {{ proof.attachedBy }}
            </li><li v-if="payment.proofs.length === 0">
              暂无凭证引用
            </li>
          </ul>
        </article>
      </section><section
        v-if="canAttachProof || canSubmitReview"
        class="command-panel"
      >
        <h2>提交与凭证</h2><div class="list-toolbar">
          <label for="proof-file">已有 File UUID</label><input
            id="proof-file"
            v-model="proofFileId"
            name="fileId"
            autocomplete="off"
            :aria-describedby="proofAttempted && proofErrors.length > 0 ? 'proof-file-error' : undefined"
          ><button
            class="button button--quiet button--compact"
            type="button"
            :disabled="pending || !etag || !canAttachProof || !proofFileId.trim()"
            @click="attachProof"
          >
            附加凭证引用
          </button><button
            class="button button--quiet button--compact"
            type="button"
            :disabled="pending || !etag || !canSubmitReview"
            @click="submitReview"
          >
            送审
          </button>
        </div><FormErrorSummary
          :errors="proofAttempted ? proofErrors : []"
          :focus-token="proofAttempt"
        />
      </section><section
        v-if="canReviewPayment"
        class="command-panel"
      >
        <h2>审核</h2><p class="muted-copy">
          提交人不能审核自己的收款；当前用户与提交人相同时，本面板会隐藏。
        </p><div class="list-toolbar">
          <label for="review-action">动作</label><select
            id="review-action"
            v-model="action"
            name="action"
            autocomplete="off"
          >
            <option value="APPROVE">
              通过
            </option><option value="REJECT">
              驳回
            </option>
          </select><label
            v-if="action === 'APPROVE'"
            for="review-note"
          >备注</label><input
            v-if="action === 'APPROVE'"
            id="review-note"
            v-model="reviewNote"
            name="note"
            autocomplete="off"
          ><label
            v-if="action === 'REJECT'"
            for="reject-reason"
          >驳回原因</label><input
            v-if="action === 'REJECT'"
            id="reject-reason"
            v-model="rejectReason"
            name="reason"
            autocomplete="off"
          >
        </div><button
          class="button"
          type="button"
          :disabled="pending || !etag || (action === 'REJECT' && !rejectReason.trim())"
          @click="review"
        >
          {{ pending ? '提交中…' : action === 'APPROVE' ? '审核通过' : '驳回收款' }}
        </button>
      </section><p
        v-else-if="canReview && isSubmitter && payment.status === 'PENDING_REVIEW'"
        class="scope-notice"
        role="note"
      >
        当前用户是收款提交人，审核动作已隐藏。
      </p><section
        v-if="canReversePayment"
        class="command-panel"
      >
        <h2>冲销</h2><label for="reverse-payment-reason">冲销原因</label><input
          id="reverse-payment-reason"
          v-model="reverseReason"
          name="reason"
          autocomplete="off"
        ><button
          class="button"
          type="button"
          :disabled="pending || !etag || !reverseReason.trim()"
          @click="reverse"
        >
          冲销收款
        </button>
      </section><ConflictDialog
        :open="conflict"
        :current-version="problemCurrentVersion(mutationProblem)"
        :current-etag="problemCurrentEtag(mutationProblem)"
        :request-id="problemRequestId(mutationProblem)"
        @refresh="conflict = false; query.refetch()"
        @close="conflict = false"
      />
    </template>
  </div>
</template>
