<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from '../core/inventory-api';
import { invalidateV2Queries, operationMutationInvalidations, operationQueryKey } from '../core/v2-cache';
import { isConflictError, toDomainApiError } from '../core/domain-api';
import ConflictDialog from '../ui/ConflictDialog.vue';
import PageState from '../ui/PageState.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';
import QuantityText from '../ui/QuantityText.vue';
import { asDecimalString } from '../core/formatters';
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from './domain-page-helpers';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const route = useRoute();
const queryClient = useQueryClient();
const id = computed(() => String(route.params.operationId));
const query = useQuery({ queryKey: computed(() => operationQueryKey(id.value)), queryFn: () => api.getOperation(id.value) });
const reason = ref<'DUPLICATE_ENTRY' | 'WRONG_QUANTITY' | 'WRONG_SKU_LOCATION' | 'DATA_CORRECTION'>('DATA_CORRECTION');
const note = ref('');
const pending = ref(false);
const conflict = ref(false);
const success = ref('');
const mutationProblem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const state = computed(() => listState(query.isPending.value, query.data.value ? 1 : undefined, query.error.value));
const copy = computed(() => pageStateMessage(state.value));
const problem = computed(() => query.error.value ? toDomainApiError(query.error.value).problem : undefined);
function can(capability: string): boolean { return api.capabilities === undefined || api.capabilities.includes(capability); }
async function reverse(): Promise<void> {
  const etag = query.data.value?.etag;
  if (!etag || pending.value || !note.value.trim()) return;
  pending.value = true;
  mutationProblem.value = undefined;
  try {
    const resolved = await resolveV2Mutation(await api.reverseOperation(id.value, { action: 'REVERSE', reasonCode: reason.value, note: note.value.trim() }, etag));
    success.value = '冲销已完成。';
    const context = resolved.data.reservationId === null
      ? { operationId: id.value }
      : { operationId: id.value, reservationId: resolved.data.reservationId };
    await invalidateV2Queries(queryClient, operationMutationInvalidations(context));
    await query.refetch();
  } catch (error) {
    mutationProblem.value = toDomainApiError(error).problem;
    if (isConflictError(error)) conflict.value = true;
  } finally { pending.value = false; }
}
</script>

<template>
  <div class="page domain-page detail-page">
    <RouterLink
      class="back-link"
      to="/inventory?tab=movements"
    >
      ← 返回流水
    </RouterLink><section class="page-intro domain-page__intro">
      <div>
        <p class="eyebrow">
          库存操作
        </p><h1>操作详情</h1><p>冲销是带 ETag 的新命令，不会覆盖原操作，也不会在客户端先改余额。</p>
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
      <p
        v-if="success"
        class="success-notice"
        role="status"
      >
        {{ success }}
      </p><ProblemSummary
        v-if="problem"
        :problem="problem"
      /><ProblemSummary
        v-if="mutationProblem"
        :problem="mutationProblem"
      /><article class="detail-card">
        <h2>{{ query.data.value.data.operationType }} · {{ query.data.value.data.status }}</h2><dl><div><dt>ID</dt><dd>{{ query.data.value.data.id }}</dd></div><div><dt>原因</dt><dd>{{ query.data.value.data.reasonCode ?? '—' }}</dd></div><div><dt>备注</dt><dd>{{ query.data.value.data.note ?? '—' }}</dd></div><div><dt>ETag</dt><dd>{{ query.data.value.etag || '缺少版本标识' }}</dd></div></dl>
      </article><section class="table-scroll">
        <table aria-label="操作行">
          <thead><tr><th>SKU</th><th>地点</th><th>数量</th><th>在手变化</th></tr></thead><tbody>
            <tr
              v-for="line in query.data.value.data.lines"
              :key="line.id"
            >
              <td>{{ line.skuId }}</td><td>{{ line.locationId }}</td><td>
                <QuantityText
                  :value="asDecimalString(line.quantity)"
                  :unit="line.unit"
                />
              </td><td>{{ line.onHandDelta }}</td>
            </tr>
          </tbody>
        </table>
      </section><section
        v-if="can('inventory.adjust') && query.data.value.data.status === 'POSTED'"
        class="command-panel"
      >
        <h2>冲销操作</h2><div class="list-toolbar">
          <label for="reverse-reason">原因</label><select
            id="reverse-reason"
            v-model="reason"
            name="reasonCode"
            autocomplete="off"
          >
            <option value="DUPLICATE_ENTRY">
              重复录入
            </option><option value="WRONG_QUANTITY">
              数量错误
            </option><option value="WRONG_SKU_LOCATION">
              SKU/地点错误
            </option><option value="DATA_CORRECTION">
              数据修正
            </option>
          </select><label for="reverse-note">说明</label><input
            id="reverse-note"
            v-model="note"
            name="note"
            autocomplete="off"
          >
        </div><div class="command-actions">
          <button
            class="button"
            type="button"
            :disabled="pending || !query.data.value.etag || !note.trim()"
            @click="reverse"
          >
            {{ pending ? '提交中…' : '冲销操作' }}
          </button><span
            v-if="!query.data.value.etag"
            class="muted-action"
          >缺少 ETag，请刷新后再写入。</span>
        </div>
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
