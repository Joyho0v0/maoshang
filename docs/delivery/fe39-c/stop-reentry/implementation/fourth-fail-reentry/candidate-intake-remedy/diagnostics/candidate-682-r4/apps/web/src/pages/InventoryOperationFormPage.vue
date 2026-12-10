<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import { INVENTORY_API_KEY, isV2PendingMutation, requireInventoryApi, resolveV2Mutation, type InventoryOperation, type InventoryReceivablesApi, type V2PendingMutation, type V2ResourceResult } from '../core/inventory-api';
import { toDomainApiError } from '../core/domain-api';
import type { SessionRuntime } from '../core/session-runtime';
import { stableStringify } from '../core/security';
import type { HttpResponse, PendingCommand, SessionSnapshot } from '../core/types';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';

const api = requireInventoryApi(inject(INVENTORY_API_KEY));
const sessionRuntime = inject<SessionRuntime | undefined>('session-runtime', undefined);
const route = useRoute();
const router = useRouter();
const kind = computed<'initial' | 'receipt' | 'adjustment'>(() => route.path.endsWith('initial-receipt') ? 'initial' : route.path.endsWith('adjustment') ? 'adjustment' : 'receipt');
const skuId = ref('');
const locationId = ref('');
const quantity = ref(kind.value === 'adjustment' ? '-1.000000' : '1.000000');
const note = ref('');
const reasonCode = ref<'STOCK_COUNT_CORRECTION' | 'DAMAGE' | 'LOSS' | 'FOUND' | 'DATA_CORRECTION'>('STOCK_COUNT_CORRECTION');
const submitting = ref(false);
const receiptId = ref('');
const submitAttempt = ref(0);
const submitAttempted = ref(false);
const problem = ref<ReturnType<typeof toDomainApiError>['problem']>();
const sessionNotice = ref<string>();
const pendingMutation = ref<V2PendingMutation<InventoryOperation>>();
const lastStableFailureBody = ref<string>();
const formGeneration = ref(0);
const sessionSnapshot = ref<SessionSnapshot | undefined>(sessionRuntime?.snapshot);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positiveQuantityPattern = /^(?=.*[1-9])(?:0|[1-9]\d{0,11})\.\d{6}$/;
const signedQuantityPattern = /^(?=.*[1-9])-?(?:0|[1-9]\d{0,11})\.\d{6}$/;
const locationHelp = '请填写当前身份获准操作的真实地点 UUID。此页不提供完整地点目录，UUID 格式校验不能确认地点存在或权限；无法确认时，请先向有权限成员核实。';
const createOperationByKind = {
  initial: 'createInitialReceiptV2',
  receipt: 'createInventoryReceiptV2',
  adjustment: 'createInventoryAdjustmentV2',
} as const;

const errors = computed(() => [
  ...(uuidPattern.test(skuId.value.trim()) ? [] : [{ field: 'operation-sku', message: '请填写有效的 SKU UUID。' }]),
  ...(locationId.value.trim() === ''
    ? [{ field: 'operation-location', message: '请填写真实地点 UUID。' }]
    : uuidPattern.test(locationId.value.trim())
      ? []
      : [{ field: 'operation-location', message: '地点 UUID 格式不正确，请核对后填写。' }]),
  ...((kind.value === 'adjustment' ? signedQuantityPattern : positiveQuantityPattern).test(quantity.value) ? [] : [{ field: 'operation-quantity', message: kind.value === 'adjustment' ? '调整必须是非零的有符号六位小数字符串。' : '数量必须是正的六位小数字符串。' }]),
  ...(kind.value === 'adjustment' && note.value.trim() ? [] : kind.value === 'adjustment' ? [{ field: 'operation-note', message: '调整必须填写原因说明。' }] : []),
]);
const visibleErrors = computed(() => submitAttempted.value ? errors.value : []);
const authorizationMessage = computed(() => canCreateOperation(sessionSnapshot.value)
  ? undefined
  : '当前授权范围不能执行此库存操作，请确认权限后再操作。');
const visibleAuthorizationMessage = computed(() => authorizationMessage.value);
const locationInvalid = computed(() => submitAttempted.value && errors.value.some((error) => error.field === 'operation-location'));
const notFoundExplanation = computed(() => problem.value?.status === 404 ? '请核对 SKU、地点及当前授权范围后再提交。' : undefined);
const unchangedStableFailure = computed(() => lastStableFailureBody.value !== undefined && lastStableFailureBody.value === stableStringify(requestBody()));
const canSubmit = computed(() => errors.value.length === 0
  && authorizationMessage.value === undefined
  && !submitting.value
  && pendingMutation.value === undefined
  && !unchangedStableFailure.value);
const draftLocked = computed(() => submitting.value || pendingMutation.value !== undefined);

function isScopeGrant(value: unknown): value is { resourceType: string; scopeType: string } {
  return typeof value === 'object' && value !== null
    && typeof (value as { resourceType?: unknown }).resourceType === 'string'
    && typeof (value as { scopeType?: unknown }).scopeType === 'string';
}

function canCreateOperation(snapshot: SessionSnapshot | undefined): boolean {
  if (snapshot?.status !== 'authenticated' || snapshot.identity?.capabilities.includes('inventory.adjust') !== true) return false;
  const grants = snapshot.identity.scopeSummary.grants;
  if (!Array.isArray(grants)) return false;
  const inventoryGrant = grants.find((grant) => isRecord(grant) && grant.resourceType === 'INVENTORY');
  const selectedGrant = inventoryGrant ?? grants.find((grant) => isRecord(grant) && grant.resourceType === 'ORGANIZATION');
  return isScopeGrant(selectedGrant) && selectedGrant.scopeType === 'ALL_ORG';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function requestBody(): Record<string, unknown> {
  return kind.value === 'initial'
    ? { action: 'INITIAL_RECEIPT', lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantity: quantity.value }] }
    : kind.value === 'receipt'
      ? { action: 'RECEIPT', lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantity: quantity.value }] }
      : { action: 'ADJUSTMENT', reasonCode: reasonCode.value, note: note.value.trim(), lines: [{ skuId: skuId.value.trim(), locationId: locationId.value.trim(), quantityDelta: quantity.value }] };
}

function currentOperationId(): string {
  return createOperationByKind[kind.value];
}

function currentRuntimeCommand(): PendingCommand | undefined {
  const epoch = sessionSnapshot.value?.epoch;
  if (sessionRuntime === undefined || epoch === undefined) return undefined;
  return sessionRuntime.pendingCommands.list()
    .filter((command) => command.sessionEpoch === epoch
      && command.operationId === currentOperationId()
      && command.status !== 'succeeded'
      && command.status !== 'cancelled')
    .sort((left, right) => right.createdAt - left.createdAt)[0];
}

function applyStoredBody(command: PendingCommand): void {
  if (command.canonicalBody === undefined) return;
  try {
    const body = JSON.parse(command.canonicalBody) as {
      reasonCode?: typeof reasonCode.value;
      note?: string;
      lines?: Array<{ skuId?: string; locationId?: string; quantity?: string; quantityDelta?: string }>;
    };
    const line = body.lines?.[0];
    if (line?.skuId !== undefined) skuId.value = line.skuId;
    if (line?.locationId !== undefined) locationId.value = line.locationId;
    if (kind.value === 'adjustment') {
      if (line?.quantityDelta !== undefined) quantity.value = line.quantityDelta;
      if (body.reasonCode !== undefined) reasonCode.value = body.reasonCode;
      if (body.note !== undefined) note.value = body.note;
    } else if (line?.quantity !== undefined) {
      quantity.value = line.quantity;
    }
  } catch {
    // A malformed local snapshot is not trusted as form data; the runtime
    // remains the source of truth and the normal validation stays fail-closed.
  }
}

function resourceFromRuntimeResponse(response: HttpResponse<unknown>): V2ResourceResult<InventoryOperation> {
  const etag = response.headers.ETag ?? response.headers.etag;
  const requestId = response.headers['X-Request-ID'] ?? response.headers['X-Request-Id'];
  return {
    kind: 'resource',
    data: response.data as InventoryOperation,
    ...(etag === undefined ? {} : { etag }),
    ...(requestId === undefined ? {} : { requestId }),
  };
}

function pendingFromRuntimeCommand(command: PendingCommand): V2PendingMutation<InventoryOperation> {
  if (sessionRuntime === undefined) throw new Error('Session runtime is required to recover this command.');
  const runtime = sessionRuntime;
  const state: V2PendingMutation<InventoryOperation>['state'] = command.state === 'result-unknown'
    ? 'RESULT_UNKNOWN'
    : command.state === 'recovery-required'
      ? 'RECOVERY_REQUIRED'
      : 'IN_PROGRESS';
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: command.operationId ?? currentOperationId(),
    idempotencyKey: command.idempotencyKey,
    ...(command.canonicalBody === undefined ? {} : { canonicalBody: command.canonicalBody }),
    ...(command.etag === undefined ? {} : { etag: command.etag }),
    state,
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id);
      if (response.status === 202) {
        const current = runtime.pendingCommands.get(command.id);
        if (current === undefined) throw new Error('The pending v2 command disappeared during recovery.');
        return pendingFromRuntimeCommand(current);
      }
      return resourceFromRuntimeResponse(response);
    },
  };
}

function restoreRuntimeCommand(): void {
  const command = currentRuntimeCommand();
  if (command === undefined) return;
  applyStoredBody(command);
  if (command.status === 'failed' && command.state === 'failed-stable') {
    if (command.problem?.code === 'RECOVERY_WINDOW_EXPIRED') {
      problem.value = command.problem === undefined ? undefined : safeProblem(command.problem);
      pendingMutation.value = pendingFromRuntimeCommand(command);
      return;
    }
    pendingMutation.value = undefined;
    lastStableFailureBody.value = command.canonicalBody;
    problem.value = command.problem === undefined ? undefined : safeProblem(command.problem);
    return;
  }
  pendingMutation.value = pendingFromRuntimeCommand(command);
}

function applyRuntimeFailure(commandId: string | undefined, fallback: unknown, bodyFingerprint: string): boolean {
  const command = commandId === undefined ? currentRuntimeCommand() : sessionRuntime?.pendingCommands.get(commandId);
  if (command?.status !== 'failed' || command.state !== 'failed-stable') return false;
  if (command.problem?.code === 'RECOVERY_WINDOW_EXPIRED') {
    problem.value = safeProblem(command.problem);
    return true;
  }
  pendingMutation.value = undefined;
  lastStableFailureBody.value = command.canonicalBody ?? bodyFingerprint;
  problem.value = safeProblem(command.problem ?? fallback);
  return true;
}

function resetDraft(message?: string): void {
  formGeneration.value += 1;
  submitting.value = false;
  skuId.value = '';
  locationId.value = '';
  quantity.value = kind.value === 'adjustment' ? '-1.000000' : '1.000000';
  note.value = '';
  reasonCode.value = 'STOCK_COUNT_CORRECTION';
  receiptId.value = '';
  problem.value = undefined;
  sessionNotice.value = message;
  pendingMutation.value = undefined;
  lastStableFailureBody.value = undefined;
  submitAttempted.value = false;
}

function sessionFingerprint(snapshot: SessionSnapshot | undefined): string {
  return JSON.stringify({
    epoch: snapshot?.epoch,
    status: snapshot?.status,
    userId: snapshot?.identity?.userId,
    capabilities: snapshot?.identity?.capabilities,
    scopeSummary: snapshot?.identity?.scopeSummary,
  });
}

let previousSessionFingerprint = sessionFingerprint(sessionSnapshot.value);
const unsubscribeSession = sessionRuntime?.subscribe((snapshot) => {
  const fingerprint = sessionFingerprint(snapshot);
  const changed = fingerprint !== previousSessionFingerprint;
  previousSessionFingerprint = fingerprint;
  sessionSnapshot.value = snapshot;
  if (changed) resetDraft('身份或授权范围已变化，请重新填写。');
});
let active = true;
onBeforeUnmount(() => {
  active = false;
  formGeneration.value += 1;
  unsubscribeSession?.();
});
watch(kind, () => {
  resetDraft();
  restoreRuntimeCommand();
});
restoreRuntimeCommand();

function safeProblem(error: unknown): ReturnType<typeof toDomainApiError>['problem'] {
  const normalized = toDomainApiError(error).problem;
  if (normalized.status !== 404) return normalized;
  const safe = { ...normalized, title: '资源不存在或不可见' };
  delete safe.detail;
  delete safe.meta;
  return safe;
}

async function showResolved(result: V2ResourceResult<InventoryOperation>, generation: number): Promise<void> {
  if (!active || generation !== formGeneration.value) return;
  pendingMutation.value = undefined;
  if (sessionSnapshot.value?.identity?.capabilities.includes('inventory.read') === true) await router.push(`/inventory/operations/${result.data.id}`);
  else receiptId.value = result.data.id;
}

async function recoverPending(): Promise<void> {
  const pending = pendingMutation.value;
  if (pending === undefined || submitting.value) return;
  const generation = formGeneration.value;
  submitting.value = true;
  try {
    const resolved = await resolveV2Mutation(pending);
    await showResolved(resolved, generation);
  } catch (error) {
    if (!active || generation !== formGeneration.value) return;
    if (!applyRuntimeFailure(pending.commandId, error, pending.canonicalBody ?? stableStringify(requestBody()))) {
      problem.value = safeProblem(error);
    }
  } finally {
    if (active && generation === formGeneration.value) submitting.value = false;
  }
}

async function submit(): Promise<void> {
  submitAttempted.value = true;
  submitAttempt.value += 1;
  if (pendingMutation.value === undefined && lastStableFailureBody.value === undefined) restoreRuntimeCommand();
  if (!canSubmit.value) return;
  const body = requestBody();
  const bodyFingerprint = stableStringify(body);
  const generation = formGeneration.value;
  submitting.value = true;
  problem.value = undefined;
  sessionNotice.value = undefined;
  pendingMutation.value = undefined;
  try {
    const result = kind.value === 'initial'
      ? await api.createInitialReceipt(body as Parameters<InventoryReceivablesApi['createInitialReceipt']>[0])
      : kind.value === 'receipt'
        ? await api.createReceipt(body as Parameters<InventoryReceivablesApi['createReceipt']>[0])
        : await api.createAdjustment(body as Parameters<InventoryReceivablesApi['createAdjustment']>[0]);
    if (!active || generation !== formGeneration.value) return;
    if (isV2PendingMutation(result)) pendingMutation.value = result;
    const resolved = await resolveV2Mutation(result);
    await showResolved(resolved, generation);
  } catch (error) {
    if (!active || generation !== formGeneration.value) return;
    const normalized = toDomainApiError(error).problem;
    problem.value = safeProblem(error);
    if (applyRuntimeFailure(pendingMutation.value?.commandId, error, bodyFingerprint)) return;
    if (pendingMutation.value !== undefined && (pendingMutation.value.state === 'RESULT_UNKNOWN' || normalized.status === 502 || normalized.status === 503 || normalized.status === 408)) return;
    pendingMutation.value = undefined;
    if (normalized.status === 404 || normalized.status >= 400) lastStableFailureBody.value = bodyFingerprint;
  } finally {
    if (active && generation === formGeneration.value) submitting.value = false;
  }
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
      v-if="sessionNotice"
      class="session-notice"
      role="status"
      aria-live="polite"
    >
      {{ sessionNotice }}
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
    /><p
      v-if="notFoundExplanation"
      class="problem-safe-explanation"
      role="note"
    >
      {{ notFoundExplanation }}
    </p><p
      v-if="visibleAuthorizationMessage"
      class="authorization-error"
      role="alert"
    >
      {{ visibleAuthorizationMessage }}
    </p><form
      class="domain-form"
      @submit.prevent="submit"
    >
      <label for="operation-sku">SKU UUID</label><input
        id="operation-sku"
        v-model="skuId"
        name="skuId"
        autocomplete="off"
        :disabled="draftLocked"
      ><label for="operation-location">地点 UUID（必填）</label><p
        id="operation-location-help"
        class="field-help"
      >
        {{ locationHelp }}
      </p><input
        id="operation-location"
        v-model="locationId"
        name="locationId"
        autocomplete="off"
        aria-describedby="operation-location-help operation-location-error"
        :aria-invalid="locationInvalid ? 'true' : undefined"
        :disabled="draftLocked"
      ><label for="operation-quantity">{{ kind === 'adjustment' ? '调整数量（有符号）' : '数量（正数）' }}</label><input
        id="operation-quantity"
        v-model="quantity"
        name="quantity"
        autocomplete="off"
        inputmode="decimal"
        :disabled="draftLocked"
      ><template v-if="kind === 'adjustment'">
        <label for="operation-reason">调整原因</label><select
          id="operation-reason"
          v-model="reasonCode"
          name="reasonCode"
          autocomplete="off"
          :disabled="draftLocked"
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
          :disabled="draftLocked"
        />
      </template><div class="form-actions">
        <button
          class="button"
          type="submit"
          :disabled="!canSubmit"
        >
          {{ submitting ? '提交中…' : pendingMutation ? '等待确认结果…' : '提交操作' }}
        </button><button
          v-if="pendingMutation"
          class="button button--quiet"
          type="button"
          :disabled="submitting"
          @click="recoverPending"
        >
          继续确认结果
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
