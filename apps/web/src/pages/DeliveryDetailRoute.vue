<script setup lang="ts">
import { useCursorHistory } from './use-cursor-history';
import { requireSessionRuntime, requireDeliveryReadApi } from './route-providers';
import { isRecord } from '../core/is-record';
import { computed, inject, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RouterLink, useRoute } from 'vue-router';

import { toDomainApiError, type DomainPageState } from '../core/domain-api';
import { applyStage9MutationEffects } from '../core/stage9-cache';
import {
  DELIVERY_READ_API_KEY,
  deliveryActivityQueryKey,
  deliveryActivityReadContext,
  deliveryPageStateForError,
  deliveryReadQueryKey,
  deliveryReadSessionContext,
  orderDeliveryQueryKey,
  type DeliveryActivityPageV2,
  type DeliveryActivityQuery,
  type DeliveryReadApi,
  type DeliveryReadSessionContext,
  type DeliveryV2,
} from '../core/delivery-read-api';
import {
  DELIVERY_PLAN_API_KEY,
  isStrongDeliveryEtag,
  pendingDeliveryPlanFromRuntime,
  type DeliveryPlanApi,
  type DeliveryPlanPendingResult,
  type DeliveryPlanResult,
} from '../core/delivery-plan-api';
import { deliveryPlanDraftFromDelivery, deliveryPlanDraftProblem, deliveryPlanPatchFor, firstPendingPlanMilestone, isDeliveryPlanEditable, type DeliveryPlanDraft, type DeliveryPlanField } from './delivery-plan-draft';
import {
  PendingCommandFailedError,
  PendingCommandRecoveryContextChangedError,
  SessionEpochChangedError,
  type SessionRuntime,
} from '../core/session-runtime';
import type { ProblemDetails } from '../core/types';
import { emptyWhenReady } from './domain-page-helpers';
import PageState from '../ui/PageState.vue';

const route = useRoute();
const sessionRuntime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireDeliveryReadApi(inject<DeliveryReadApi | undefined>(DELIVERY_READ_API_KEY));
const planApi = inject<DeliveryPlanApi | undefined>(DELIVERY_PLAN_API_KEY);
const sessionSnapshot = shallowRef(sessionRuntime.snapshot);
const planProjectionIsolated = shallowRef(false);
const planRefreshBarrierPrefix = ['v2', 'deliveries', 'plan-refresh-barrier'] as const;
const planLifecyclePrefix = ['v2', 'deliveries', 'plan-lifecycle'] as const;
sessionRuntime.queryClient.setQueryDefaults(planRefreshBarrierPrefix, { gcTime: Infinity });
sessionRuntime.queryClient.setQueryDefaults(planLifecyclePrefix, { gcTime: Infinity });
const unsubscribeSession = sessionRuntime.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(unsubscribeSession);

const lookupKind = computed(() => typeof route.params.orderId === 'string' ? 'order' as const : 'delivery' as const);
const lookupId = computed(() => {
  const param = lookupKind.value === 'order' ? route.params.orderId : route.params.deliveryId;
  return typeof param === 'string' ? param : '';
});
const sessionContext = computed(() => deliveryReadSessionContext(sessionSnapshot.value));
const queryContext = computed<DeliveryReadSessionContext>(() => sessionContext.value ?? {
  sessionEpoch: sessionSnapshot.value.epoch,
  scopeFingerprint: 'unauthenticated',
  authzVersion: 0,
});

interface ScopedDelivery extends DeliveryReadSessionContext {
  readonly lookupKind: 'order' | 'delivery';
  readonly lookupId: string;
  readonly data: DeliveryV2;
  readonly etag?: string;
  readonly planDetailReadSequence: number;
}

const deliveryQuery = useQuery({
  queryKey: computed(() => lookupKind.value === 'order'
    ? orderDeliveryQueryKey(lookupId.value, queryContext.value)
    : deliveryReadQueryKey(lookupId.value, queryContext.value)),
  queryFn: ({ queryKey }) => readForQueryKey(queryKey),
  enabled: computed(() => lookupId.value.length > 0 && sessionContext.value !== undefined && !planProjectionIsolated.value),
  retry: false,
});

const deliveryForCurrentSession = computed(() => currentSessionData(deliveryQuery.data.value));
interface DeliveryPlanRefreshBarrier extends DeliveryReadSessionContext {
  readonly deliveryId: string;
  readonly afterReadSequence: number;
}

interface DeliveryPlanLifecycleRecord extends DeliveryReadSessionContext {
  readonly deliveryId: string;
  readonly commandId?: string;
  readonly state: 'pending' | 'refresh-required';
  readonly afterReadSequence: number;
}

const planLifecycleRecord = shallowRef(readDeliveryPlanLifecycle(lookupId.value, sessionContext.value));
const planRefreshBarrier = shallowRef<DeliveryPlanRefreshBarrier | undefined>(
  readPlanRefreshBarrier(lookupId.value, sessionContext.value)
    ?? (planLifecycleRecord.value?.state === 'refresh-required'
      ? { ...planLifecycleRecord.value, afterReadSequence: planLifecycleRecord.value.afterReadSequence ?? 0 }
      : undefined),
);
const awaitingFreshPlanDetail = shallowRef(planRefreshBarrier.value !== undefined);
const state = computed<DomainPageState>(() => {
  if (lookupId.value.length === 0) return 'empty';
  if (sessionContext.value === undefined) return 'forbidden';
  if (deliveryQuery.isPending.value) return 'loading';
  if (awaitingFreshPlanDetail.value && deliveryForCurrentSession.value !== undefined) {
    const failureStatus = deliveryQuery.error.value === null
      ? undefined
      : toDomainApiError(deliveryQuery.error.value).problem.status;
    if (failureStatus !== 403 && failureStatus !== 404) return 'ready';
  }
  if (deliveryQuery.error.value !== null) return deliveryPageStateForError(deliveryQuery.error.value);
  return deliveryForCurrentSession.value === undefined ? 'empty' : 'ready';
});
const delivery = computed(() => state.value === 'ready' ? deliveryForCurrentSession.value?.data ?? null : null);
const deliveryEtag = computed(() => deliveryForCurrentSession.value?.etag);
const activityContext = computed(() => delivery.value === null
  ? undefined
  : deliveryActivityReadContext(sessionSnapshot.value, delivery.value));
const { cursors: activityCursors, cursor: activityCursor, advance: advanceActivity, previous: previousActivities, reset: resetActivityCursors } = useCursorHistory();
const activityPages = shallowRef<ReadonlyMap<string, DeliveryActivityPageV2>>(new Map());
const activityCacheGeneration = shallowRef(0);
const activityProjectionIsolated = shallowRef(false);
const activityIsolationError = shallowRef<ReturnType<typeof toDomainApiError> | null>(null);
const activityRequest = computed<DeliveryActivityQuery>(() => ({
  'page[size]': 20,
  ...(activityCursor.value === undefined ? {} : { 'page[after]': activityCursor.value }),
  sort: '-occurredAt,-id',
}));

interface ScopedActivityPage extends DeliveryReadSessionContext {
  readonly deliveryId: string;
  readonly cursor: string | undefined;
  readonly generation: number;
  readonly planDetailReadSequence: number;
  readonly planDetailEtag?: string;
  readonly data: DeliveryActivityPageV2;
}

class SupersededPlanActivityReadError extends Error {
  constructor() {
    super('Delivery activity read belongs to a superseded plan detail.');
    this.name = 'SupersededPlanActivityReadError';
  }
}

const planConflictPending = shallowRef(false);
const planConflictRead = shallowRef<{
  readonly expected: DeliveryReadSessionContext;
  readonly deliveryId: string;
  readonly generation: number;
  readonly afterReadSequence: number;
}>();

const activityQuery = useQuery({
  queryKey: computed(() => [
    ...deliveryActivityQueryKey(delivery.value?.id ?? '', activityRequest.value, queryContext.value),
    activityCacheGeneration.value,
  ]),
  enabled: computed(() => delivery.value !== null && activityContext.value !== undefined && !activityProjectionIsolated.value),
  retry: false,
  queryFn: ({ queryKey }) => readActivityForQueryKey(queryKey),
});

watch(() => activityQuery.data.value, (page) => {
  if (activityProjectionIsolated.value || page === undefined || !isCurrentActivityPage(page)) return;
  const pages = new Map(activityPages.value);
  pages.set(cursorKey(page.cursor), page.data);
  activityPages.value = pages;
  if (planConflictPending.value) completePendingPlanConflict();
}, { immediate: true });

const currentActivityPage = computed(() => {
  if (activityProjectionIsolated.value) return undefined;
  const page = activityQuery.data.value;
  return page !== undefined && isCurrentActivityPage(page) ? page : undefined;
});
const activities = computed(() => activityContext.value === undefined || activityProjectionIsolated.value
  ? []
  : activityCursors.value.flatMap((cursor) => activityPages.value.get(cursorKey(cursor))?.data ?? []));
const nextActivityCursor = computed(() => currentActivityPage.value?.data?.page.hasNext === true
  ? currentActivityPage.value.data.page.nextCursor ?? ''
  : '');
const activityError = computed(() => activityQuery.error.value === null
  || activityQuery.error.value instanceof SupersededPlanActivityReadError
  ? null
  : toDomainApiError(activityQuery.error.value));
const activityDisplayError = computed(() => activityIsolationError.value ?? activityError.value);
const invalidActivityCursor = computed(() => {
  const problem = activityDisplayError.value?.problem;
  const validationMeta = problem?.meta;
  if (problem?.status !== 400 || problem.code !== 'VALIDATION_FAILED'
    || !isRecord(validationMeta) || validationMeta.kind !== 'VALIDATION'
    || !Array.isArray(validationMeta.violations)) return false;
  return validationMeta.violations.some((violation) => isRecord(violation)
    && violation.field === 'page[after]' && violation.code === 'INVALID_CURSOR');
});

watch(() => activityError.value, (error) => {
  if (activityProjectionIsolated.value || error === null
    || (error.problem.status !== 403 && error.problem.status !== 404)) return;
  isolateActivityProjection(error);
}, { flush: 'sync' });

watch([
  () => lookupKind.value,
  () => lookupId.value,
  () => sessionContext.value?.sessionEpoch,
  () => sessionContext.value?.scopeFingerprint,
  () => sessionContext.value?.authzVersion,
  () => activityContext.value !== undefined,
], () => {
  resetActivityCursors();
  activityPages.value = new Map();
  activityProjectionIsolated.value = false;
  activityIsolationError.value = null;
}, { flush: 'sync' });

const requestId = computed(() => deliveryQuery.error.value === null
  ? ''
  : toDomainApiError(deliveryQuery.error.value).problem.requestId ?? '');

interface DeliveryPlanConfirmation {
  readonly deliveryId: string;
  readonly milestoneCode: DeliveryV2['milestones'][number]['code'];
  readonly etag: string;
  readonly patch: NonNullable<ReturnType<typeof deliveryPlanPatchFor>>;
  readonly context: DeliveryReadSessionContext;
}

const planEditing = shallowRef(false);
const planDraftBaseline = shallowRef<DeliveryPlanDraft>();
const planDraft = ref<DeliveryPlanDraft>({ plannedAt: '', location: '', note: '' });
const planConfirmation = shallowRef<DeliveryPlanConfirmation>();
const pendingPlan = shallowRef<DeliveryPlanPendingResult>();
const planProblem = shallowRef<ProblemDetails>();
const planNotice = shallowRef(planRefreshBarrier.value === undefined ? '' : '计划已保存，最新详情尚未确认；读取成功前不能再次编辑。');
const savingPlan = shallowRef(false);
const recoveringPlan = shallowRef(false);
const refreshingPlanDetail = shallowRef(false);
const planReceiptConfirmed = shallowRef(planRefreshBarrier.value !== undefined);
const planGeneration = shallowRef(0);
const planReadRetryState = shallowRef<DomainPageState>();
const planRebasedConfirmation = shallowRef(false);
const planConflictMilestoneCode = shallowRef<DeliveryV2['milestones'][number]['code']>();
let controlledPlanDetailReadDepth = 0;

const hasDeliveryUpdatePermission = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('delivery.update') === true);
const firstPendingMilestone = computed(() => delivery.value === null ? undefined : firstPendingPlanMilestone(delivery.value));
const planActionAvailable = computed(() => lookupKind.value === 'delivery'
  && planApi !== undefined
  && hasDeliveryUpdatePermission.value
  && delivery.value !== null
  && isDeliveryPlanEditable(delivery.value)
  && firstPendingMilestone.value !== undefined
  && isStrongDeliveryEtag(deliveryEtag.value)
  && planRefreshBarrier.value === undefined
  && !deliveryQuery.isFetching.value
  && pendingPlan.value === undefined
  && !awaitingFreshPlanDetail.value
  && !refreshingPlanDetail.value
  && !savingPlan.value
  && !recoveringPlan.value
  && !planProjectionIsolated.value);
const planEditedFields = computed(() => {
  const baseline = planDraftBaseline.value;
  if (baseline === undefined) return new Set<DeliveryPlanField>();
  return new Set((['plannedAt', 'location', 'note'] as const)
    .filter((field) => planDraft.value[field] !== baseline[field]));
});
const planPatch = computed(() => delivery.value === null || !planEditing.value
  ? undefined
  : deliveryPlanPatchFor(delivery.value, planEditedFields.value, planDraft.value));
const planDraftProblem = computed(() => delivery.value === null || !planEditing.value
  ? undefined
  : deliveryPlanDraftProblem(delivery.value, planEditedFields.value, planDraft.value));
const canSavePlan = computed(() => planActionAvailable.value
  && planEditing.value
  && planPatch.value !== undefined
  && planDraftProblem.value === undefined
  && !savingPlan.value);
const canRecoverPlan = computed(() => pendingPlan.value !== undefined
  && hasDeliveryUpdatePermission.value
  && !recoveringPlan.value);
const planPageState = computed(() => {
  if (!planProjectionIsolated.value) return state.value;
  if (refreshingPlanDetail.value) return 'loading';
  return planReadRetryState.value ?? 'error';
});
const timezoneLabel = Intl.DateTimeFormat().resolvedOptions().timeZone || '本地时区';
const planProjectionSignature = computed(() => {
  const scoped = deliveryForCurrentSession.value;
  if (lookupKind.value !== 'delivery' || scoped === undefined) return undefined;
  const current = scoped.data;
  const pending = firstPendingPlanMilestone(current);
  return JSON.stringify({
    deliveryId: current.id,
    sessionEpoch: scoped.sessionEpoch,
    scopeFingerprint: scoped.scopeFingerprint,
    authzVersion: scoped.authzVersion,
    etag: scoped.etag,
    version: current.version,
    status: current.status,
    capabilities: [...current.capabilities].sort(),
    pending: pending === undefined ? null : {
      code: pending.code,
      status: pending.status,
      plannedAt: pending.plannedAt,
      location: pending.location,
      note: pending.note,
    },
  });
});

const successfulPlanDetailReadSequence = shallowRef(0);
const acceptedPlanDetailReadSequence = shallowRef(0);
const unsubscribePlanQueryCache = sessionRuntime.queryClient.getQueryCache().subscribe((event) => {
  const current = sessionContext.value;
  const lifecycleKey = deliveryPlanLifecycleQueryKey(lookupKind.value === 'delivery' ? lookupId.value : '', current);
  if (JSON.stringify(event.query.queryKey) === JSON.stringify(lifecycleKey)) {
    planLifecycleRecord.value = sessionRuntime.queryClient.getQueryData<DeliveryPlanLifecycleRecord>(lifecycleKey);
  }
  if (event.type !== 'updated' || event.action.type !== 'success' || lookupKind.value !== 'delivery'
    || JSON.stringify(event.query.queryKey) !== JSON.stringify(deliveryReadQueryKey(lookupId.value, queryContext.value))) return;
  const read = event.query.state.data;
  if (read !== undefined && isScopedDelivery(read) && read.data.id === lookupId.value
    && sameDeliveryReadContext(read, queryContext.value)) {
    successfulPlanDetailReadSequence.value = Math.max(
      successfulPlanDetailReadSequence.value,
      read.planDetailReadSequence,
    );
  }
});
onUnmounted(unsubscribePlanQueryCache);

watch(planLifecycleRecord, (record) => {
  restorePlanLifecycle(record);
}, { immediate: true });

watch(successfulPlanDetailReadSequence, async (sequence) => {
  if (sequence <= acceptedPlanDetailReadSequence.value) return;
  await nextTick();
  if (sequence <= acceptedPlanDetailReadSequence.value) return;
  const latest = currentSessionData(deliveryQuery.data.value);
  if (latest !== undefined && latest.planDetailReadSequence === sequence && deliveryQuery.error.value === null) {
    await acceptFreshPlanDetailRead(latest, latest.planDetailReadSequence);
  }
}, { flush: 'post' });

watch([
  () => lookupKind.value,
  () => lookupId.value,
  () => sessionContext.value?.sessionEpoch,
  () => sessionContext.value?.scopeFingerprint,
  () => sessionContext.value?.authzVersion,
], () => {
  planGeneration.value += 1;
  clearDeliveryPlanState();
  const current = sessionContext.value;
  successfulPlanDetailReadSequence.value = 0;
  acceptedPlanDetailReadSequence.value = 0;
  const barrier = lookupKind.value === 'delivery'
    ? readPlanRefreshBarrier(lookupId.value, current)
    : undefined;
  planRefreshBarrier.value = barrier;
  planLifecycleRecord.value = readDeliveryPlanLifecycle(lookupId.value, current);
  if (barrier !== undefined) {
    awaitingFreshPlanDetail.value = true;
    planReceiptConfirmed.value = true;
    planNotice.value = '计划已保存，最新详情尚未确认；读取成功前不能再次编辑。';
  }
  restorePlanLifecycle(planLifecycleRecord.value);
}, { flush: 'sync', immediate: true });

watch(() => deliveryForCurrentSession.value, (scopedDelivery) => {
  if (scopedDelivery === undefined || lookupKind.value !== 'delivery') return;
  const current = sessionContext.value;
  if (current === undefined) return;
  if (planProjectionIsolated.value) {
    planProjectionIsolated.value = false;
    planReadRetryState.value = undefined;
  }
}, { immediate: true });

watch(planProjectionSignature, (signature, previous) => {
  if (signature === undefined || previous === undefined || signature === previous || controlledPlanDetailReadDepth > 0) return;
  if (planRefreshBarrier.value !== undefined || planConflictPending.value) return;
  planGeneration.value += 1;
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planDraft.value = { plannedAt: '', location: '', note: '' };
  planConfirmation.value = undefined;
  const hadReceipt = planReceiptConfirmed.value;
  planProblem.value = undefined;
  planNotice.value = hadReceipt
    ? '计划已保存；交付详情或权限已更新，请检查当前详情后重新编辑。'
    : '交付详情或权限已更新；旧计划草稿已清除，请检查当前详情后重新编辑。';
  savingPlan.value = false;
  recoveringPlan.value = false;
  awaitingFreshPlanDetail.value = false;
  planConflictPending.value = false;
  planRebasedConfirmation.value = false;
  planConflictMilestoneCode.value = undefined;
  planConflictRead.value = undefined;
}, { flush: 'sync' });

watch(() => deliveryQuery.error.value, (error) => {
  if (error === null || lookupKind.value !== 'delivery') return;
  const problem = toDomainApiError(error).problem;
  if (problem.status !== 403 && problem.status !== 404) return;
  const current = sessionContext.value;
  const deliveryId = lookupId.value;
  planGeneration.value += 1;
  planProjectionIsolated.value = true;
  if (current !== undefined) {
    removePlanRefreshBarrier(deliveryId, current);
    settlePlanLifecycle(deliveryId, current);
  }
  planRefreshBarrier.value = undefined;
  if (current !== undefined && deliveryId !== undefined) discardPlanProjectionCaches(deliveryId, current);
  planReadRetryState.value = problem.status === 403 ? 'forbidden' : 'empty';
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planDraft.value = { plannedAt: '', location: '', note: '' };
  planConfirmation.value = undefined;
  planProblem.value = problem;
  planNotice.value = '当前详情已失权或不可见，旧计划编辑上下文已清除。';
  savingPlan.value = false;
  recoveringPlan.value = false;
  awaitingFreshPlanDetail.value = false;
  refreshingPlanDetail.value = false;
  planConflictPending.value = false;
  planRebasedConfirmation.value = false;
  planConflictMilestoneCode.value = undefined;
  planConflictRead.value = undefined;
}, { flush: 'sync' });

onUnmounted(() => { planGeneration.value += 1; });

function clearDeliveryPlanState(): void {
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planDraft.value = { plannedAt: '', location: '', note: '' };
  planConfirmation.value = undefined;
  pendingPlan.value = undefined;
  planProblem.value = undefined;
  planNotice.value = '';
  savingPlan.value = false;
  recoveringPlan.value = false;
  awaitingFreshPlanDetail.value = false;
  refreshingPlanDetail.value = false;
  planReceiptConfirmed.value = false;
  planProjectionIsolated.value = false;
  planReadRetryState.value = undefined;
  planConflictPending.value = false;
  planRebasedConfirmation.value = false;
  planConflictMilestoneCode.value = undefined;
  planConflictRead.value = undefined;
}

function beginPlanEdit(): void {
  const current = delivery.value;
  if (!planActionAvailable.value || current === null) return;
  planDraftBaseline.value = deliveryPlanDraftFromDelivery(current);
  planDraft.value = { ...planDraftBaseline.value };
  planEditing.value = true;
  planConfirmation.value = undefined;
  planRebasedConfirmation.value = false;
  planProblem.value = undefined;
  planNotice.value = '';
}

function cancelPlanEdit(): void {
  if (savingPlan.value || pendingPlan.value !== undefined || awaitingFreshPlanDetail.value) return;
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planConfirmation.value = undefined;
  planProblem.value = undefined;
  planNotice.value = '';
}

function invalidatePlanConfirmation(): void {
  planConfirmation.value = undefined;
  planRebasedConfirmation.value = false;
}

function requestPlanConfirmation(): void {
  const current = delivery.value;
  const context = sessionContext.value;
  const milestone = firstPendingMilestone.value;
  const patch = planPatch.value;
  const etag = deliveryEtag.value;
  if (!canSavePlan.value || current === null || context === undefined || milestone === undefined || patch === undefined
    || !isStrongDeliveryEtag(etag)) return;
  planConfirmation.value = { deliveryId: current.id, milestoneCode: milestone.code, etag, patch, context };
  planRebasedConfirmation.value = false;
  planProblem.value = undefined;
  planNotice.value = '请核对本次计划变更后确认保存。';
}

async function confirmPlanSave(): Promise<void> {
  const current = delivery.value;
  const expected = sessionContext.value;
  const confirmation = planConfirmation.value;
  const generation = planGeneration.value;
  const dispatchProjection = planProjectionSignature.value;
  if (current === null || expected === undefined || confirmation === undefined || planApi === undefined) return;
  if (!canSavePlan.value
    || confirmation.deliveryId !== current.id
    || confirmation.milestoneCode !== firstPendingMilestone.value?.code
    || confirmation.etag !== deliveryEtag.value
    || JSON.stringify(confirmation.patch) !== JSON.stringify(planPatch.value)
    || !sameDeliveryReadContext(confirmation.context, expected)) {
    planConfirmation.value = undefined;
    planNotice.value = '交付、会话、版本或计划字段已变化，请检查最新详情后重新确认。';
    return;
  }

  savingPlan.value = true;
  planReceiptConfirmed.value = false;
  planProblem.value = undefined;
  planConfirmation.value = undefined;
  planNotice.value = '正在保存计划…';
  const priorCommandIds = new Set(sessionRuntime.pendingCommands.list().map((command) => command.id));
  let dispatchedCommandId: string | undefined;
  try {
    const updateResult = planApi.updateDelivery(current, confirmation.etag, confirmation.patch);
    dispatchedCommandId = findNewPlanCommandId(current.id, expected, priorCommandIds);
    if (dispatchedCommandId !== undefined) {
      writePlanLifecycle(current.id, expected, 'pending', dispatchedCommandId);
    }
    const result = await updateResult;
    const commandId = result.kind === 'pending'
      ? result.commandId
      : dispatchedCommandId ?? findNewPlanCommandId(current.id, expected, priorCommandIds);
    if (canPersistPlanResult(expected, current.id, dispatchProjection)) {
      persistPlanResult(result, expected, current.id, commandId);
    }
    if (!isCurrentPlan(expected, current.id, generation)) return;
    await applyDeliveryPlanResult(result, expected, current.id, generation, commandId);
  } catch (error) {
    if (!isCurrentPlan(expected, current.id, generation)) return;
    await handleDeliveryPlanFailure(error, expected, current.id, generation, dispatchedCommandId);
  } finally {
    if (isCurrentPlan(expected, current.id, generation)) savingPlan.value = false;
  }
}

async function recoverPlan(): Promise<void> {
  const pending = pendingPlan.value;
  const expected = sessionContext.value;
  const currentId = delivery.value?.id;
  const generation = planGeneration.value;
  const projection = planProjectionSignature.value;
  if (!canRecoverPlan.value || pending === undefined || expected === undefined || currentId === undefined) return;
  recoveringPlan.value = true;
  planProblem.value = undefined;
  planNotice.value = '正在查询原计划命令状态…';
  try {
    const result = await pending.recover({
      shouldReplay: () => isCurrentPlan(expected, currentId, generation)
        && planProjectionSignature.value === projection
        && delivery.value?.id === currentId
        && !planProjectionIsolated.value
        && !awaitingFreshPlanDetail.value,
    });
    if (canPersistPlanResult(expected, currentId, projection)) {
      persistPlanResult(result, expected, currentId, pending.commandId);
    }
    if (!isCurrentPlan(expected, currentId, generation)) return;
    await applyDeliveryPlanResult(result, expected, currentId, generation, pending.commandId);
  } catch (error) {
    if (!isCurrentPlan(expected, currentId, generation)) return;
    if (error instanceof PendingCommandRecoveryContextChangedError) {
      planProblem.value = undefined;
      planNotice.value = '页面或详情权限已变化；原命令保持待确认，请在当前详情中重新查询。';
      return;
    }
    if (error instanceof PendingCommandFailedError) pendingPlan.value = undefined;
    await handleDeliveryPlanFailure(error, expected, currentId, generation);
  } finally {
    if (isCurrentPlan(expected, currentId, generation)) recoveringPlan.value = false;
  }
}

async function applyDeliveryPlanResult(
  result: DeliveryPlanResult,
  expected: DeliveryReadSessionContext,
  currentDeliveryId: string,
  generation: number,
  commandId?: string,
): Promise<void> {
  if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
  planProblem.value = undefined;
  if (result.kind === 'pending') {
    pendingPlan.value = result;
    planEditing.value = false;
    planConfirmation.value = undefined;
    planNotice.value = result.state === 'RESULT_UNKNOWN'
      ? '计划保存结果尚未确认；请查询原命令状态，不要再次提交。'
      : '计划保存命令已受理；请查询原命令状态。';
    return;
  }

  pendingPlan.value = undefined;
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planConfirmation.value = undefined;
  storePlanRefreshBarrier(currentDeliveryId, expected, commandId);
  awaitingFreshPlanDetail.value = true;
  planReceiptConfirmed.value = true;
  planNotice.value = '计划更新已确认，正在刷新当前详情和活动。';
  await applyStage9MutationEffects(sessionRuntime.queryClient, {
    operationId: 'updateDeliveryV2',
    sessionEpoch: expected.sessionEpoch,
    currentEpoch: () => sessionRuntime.snapshot.epoch,
    scopeFingerprint: expected.scopeFingerprint,
    authzVersion: expected.authzVersion,
    resourceId: currentDeliveryId,
  });
  if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;

  const [detailResult, activityResult] = await Promise.all([
    refetchPlanDetail(),
    activityContext.value === undefined ? Promise.resolve(undefined) : activityQuery.refetch(),
  ]);
  if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
  if (detailResult.isError) {
    const problem = toDomainApiError(detailResult.error).problem;
    if (problem.status === 403 || problem.status === 404) {
      await isolateDeliveryPlanProjection(detailResult.error, expected, currentDeliveryId, generation);
      return;
    }
    planProblem.value = problem;
    awaitingFreshPlanDetail.value = true;
    planNotice.value = '计划已保存，但最新详情读取失败；详情刷新成功前不会再次编辑。';
    return;
  }
  const refreshed = currentSessionData(detailResult.data);
  if (refreshed === undefined || refreshed.data.id !== currentDeliveryId) return;
  await acceptFreshPlanDetailRead(refreshed, refreshed.planDetailReadSequence);
  if (!isCurrentPlan(expected, currentDeliveryId, generation) || planRefreshBarrier.value !== undefined) return;
  if (activityResult?.isError) {
    planProblem.value = toDomainApiError(activityResult.error).problem;
    planNotice.value = '计划已保存，详情已刷新；活动读取失败，请在活动区重试。';
    return;
  }
  planProblem.value = undefined;
  planNotice.value = '计划已保存，详情和活动已重新读取。';
}

async function handleDeliveryPlanFailure(
  error: unknown,
  expected: DeliveryReadSessionContext,
  currentDeliveryId: string,
  generation: number,
  commandId?: string,
): Promise<void> {
  const problem = error instanceof PendingCommandFailedError ? error.problem : toDomainApiError(error).problem;
  if (problem.status === 409 || problem.status === 412) {
    if (commandId !== undefined && sessionRuntime.pendingCommands.get(commandId)?.status === 'failed') {
      settlePlanLifecycle(currentDeliveryId, expected);
      planLifecycleRecord.value = undefined;
      pendingPlan.value = undefined;
    }
    planConflictPending.value = true;
    planConflictMilestoneCode.value = firstPendingMilestone.value?.code;
    planConflictRead.value = {
      expected,
      deliveryId: currentDeliveryId,
      generation,
      afterReadSequence: readPlanDetailReadSequence(currentDeliveryId, expected),
    };
    awaitingFreshPlanDetail.value = true;
    planConfirmation.value = undefined;
    planProblem.value = undefined;
    planNotice.value = '计划版本已变化，已停止本次保存；正在刷新详情以供重新确认。';
    await isolatePlanActivityProjection(currentDeliveryId);
    if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
    await refreshPlanDetail(expected, currentDeliveryId, generation);
    return;
  }
  if (problem.status === 403 || problem.status === 404) {
    if (commandId !== undefined) settlePlanLifecycle(currentDeliveryId, expected);
    await isolateDeliveryPlanProjection(error, expected, currentDeliveryId, generation);
    return;
  }
  planProblem.value = problem;
  planNotice.value = '计划保存未确认；请检查错误后重试或查询原命令状态。';
}

async function refreshPlanDetail(
  expected: DeliveryReadSessionContext,
  currentDeliveryId: string,
  generation: number,
): Promise<void> {
  if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
  refreshingPlanDetail.value = true;
  try {
    const result = await refetchPlanDetail();
    if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
    if (result.isError) {
      planProblem.value = toDomainApiError(result.error).problem;
      if (planProblem.value.status === 403 || planProblem.value.status === 404) {
        planProjectionIsolated.value = true;
        removePlanRefreshBarrier(currentDeliveryId, expected);
        settlePlanLifecycle(currentDeliveryId, expected);
        planRefreshBarrier.value = undefined;
        await discardPlanProjectionCaches(currentDeliveryId, expected);
        if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
        planReadRetryState.value = planProblem.value.status === 403 ? 'forbidden' : 'empty';
        planEditing.value = false;
        planDraftBaseline.value = undefined;
        planDraft.value = { plannedAt: '', location: '', note: '' };
        planConfirmation.value = undefined;
        planConflictPending.value = false;
        planRebasedConfirmation.value = false;
        planConflictMilestoneCode.value = undefined;
        planConflictRead.value = undefined;
        planNotice.value = '当前详情已失权或不可见，旧计划编辑上下文已清除。';
        return;
      }
      awaitingFreshPlanDetail.value = true;
      planNotice.value = planReceiptConfirmed.value
        ? '计划已保存，但最新详情读取失败；确认读取前不会再次提交。'
        : '最新详情读取失败；读取成功前不会再次提交计划。';
      return;
    }
    const latest = currentSessionData(result.data);
    if (latest === undefined || latest.data.id !== currentDeliveryId) return;
    await acceptFreshPlanDetailRead(latest, latest.planDetailReadSequence);
  } catch (error) {
    if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
    const current = toDomainApiError(error);
    planProblem.value = current.problem;
    if (current.problem.status === 403 || current.problem.status === 404) {
      planProjectionIsolated.value = true;
      removePlanRefreshBarrier(currentDeliveryId, expected);
      settlePlanLifecycle(currentDeliveryId, expected);
      planRefreshBarrier.value = undefined;
      await discardPlanProjectionCaches(currentDeliveryId, expected);
      if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
      planReadRetryState.value = current.problem.status === 403 ? 'forbidden' : 'empty';
      planEditing.value = false;
      planDraftBaseline.value = undefined;
      planDraft.value = { plannedAt: '', location: '', note: '' };
      planConfirmation.value = undefined;
      planConflictPending.value = false;
      planRebasedConfirmation.value = false;
      planConflictMilestoneCode.value = undefined;
      planConflictRead.value = undefined;
      planNotice.value = '当前详情已失权或不可见，旧计划编辑上下文已清除。';
      return;
    }
    awaitingFreshPlanDetail.value = true;
    planNotice.value = planReceiptConfirmed.value
      ? '计划已保存，但最新详情读取失败；确认读取前不会再次提交。'
      : '最新详情读取失败；读取成功前不会再次提交计划。';
  } finally {
    if (isCurrentPlan(expected, currentDeliveryId, generation)) refreshingPlanDetail.value = false;
  }
}

async function refetchPlanDetail() {
  controlledPlanDetailReadDepth += 1;
  try {
    return await deliveryQuery.refetch();
  } finally {
    controlledPlanDetailReadDepth -= 1;
  }
}

async function acceptFreshPlanDetailRead(latest: ScopedDelivery, readSequence: number): Promise<void> {
  const expected = sessionContext.value;
  const currentDeliveryId = lookupId.value;
  const generation = planGeneration.value;
  const shouldAnnounceFreshRead = planProjectionIsolated.value || awaitingFreshPlanDetail.value;
  if (expected === undefined || latest.lookupKind !== 'delivery' || latest.data.id !== currentDeliveryId
    || !sameDeliveryReadContext(latest, expected) || deliveryQuery.error.value !== null
    || latest.planDetailReadSequence !== readSequence
    || !isCurrentPlan(expected, currentDeliveryId, generation)) return;
  if (readSequence <= acceptedPlanDetailReadSequence.value) return;
  if (planConflictPending.value && planConflictRead.value !== undefined
    && readSequence <= planConflictRead.value.afterReadSequence) return;
  const barrier = planRefreshBarrier.value;
  if (barrier !== undefined && barrier.deliveryId === currentDeliveryId
    && sameDeliveryReadContext(barrier, expected) && readSequence <= barrier.afterReadSequence) return;
  acceptedPlanDetailReadSequence.value = readSequence;
  planProblem.value = undefined;

  if (planConflictPending.value) {
    if (!isStrongDeliveryEtag(latest.etag)) {
      awaitingFreshPlanDetail.value = true;
      planNotice.value = '详情已读取，但缺少强版本标记；补齐当前详情前不能重新确认计划。';
      return;
    }
    await nextTick();
    if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
    const currentDetail = deliveryForCurrentSession.value;
    if (currentDetail?.planDetailReadSequence !== readSequence || currentDetail.etag !== latest.etag) return;
    const activityFresh = await refreshPlanActivity(
      expected,
      currentDeliveryId,
      generation,
      readSequence,
      latest.etag,
    );
    const detailAfterActivity = deliveryForCurrentSession.value;
    if (!isCurrentPlan(expected, currentDeliveryId, generation)
      || detailAfterActivity?.planDetailReadSequence !== readSequence
      || detailAfterActivity.etag !== latest.etag) return;
    if (!activityFresh) {
      awaitingFreshPlanDetail.value = true;
      planNotice.value = '详情已刷新；活动读取完成前不能重新确认计划，请重试读取活动。';
      return;
    }
    completePendingPlanConflict();
    return;
  }

  if (barrier !== undefined && barrier.deliveryId === currentDeliveryId
    && sameDeliveryReadContext(barrier, expected)) {
    if (!isStrongDeliveryEtag(latest.etag)) {
      awaitingFreshPlanDetail.value = true;
      planNotice.value = '计划已保存，但最新详情没有强版本标记；读取到强版本前不能再次编辑。';
      return;
    }
    settlePlanLifecycle(currentDeliveryId, expected);
    removePlanRefreshBarrier(currentDeliveryId, expected);
    planRefreshBarrier.value = undefined;
    pendingPlan.value = undefined;
    planEditing.value = false;
    planDraftBaseline.value = undefined;
    planDraft.value = { plannedAt: '', location: '', note: '' };
    planConfirmation.value = undefined;
    savingPlan.value = false;
    recoveringPlan.value = false;
    refreshingPlanDetail.value = false;
    awaitingFreshPlanDetail.value = false;
    planProjectionIsolated.value = false;
    planReadRetryState.value = undefined;
    planReceiptConfirmed.value = true;
    planRebasedConfirmation.value = false;
    planConflictMilestoneCode.value = undefined;
    planConflictRead.value = undefined;
    planNotice.value = '计划已保存，最新详情已读取。';
    return;
  }

  acceptedPlanDetailReadSequence.value = readSequence;
  planProjectionIsolated.value = false;
  planReadRetryState.value = undefined;
  awaitingFreshPlanDetail.value = false;
  if (shouldAnnounceFreshRead) {
    planNotice.value = planReceiptConfirmed.value
      ? '计划已保存，最新详情已读取。'
      : '已按当前权限重新读取交付详情。';
  }
}

function rebasePlanForConflict(latest: ScopedDelivery, expected: DeliveryReadSessionContext): void {
  const current = latest.data;
  if (firstPendingPlanMilestone(current)?.code !== planConflictMilestoneCode.value) {
    planEditing.value = false;
    planDraftBaseline.value = undefined;
    planConfirmation.value = undefined;
    planConflictMilestoneCode.value = undefined;
    planNotice.value = '待办里程碑已变化，已清除旧计划草稿；请重新检查当前详情。';
    return;
  }
  if (!hasDeliveryUpdatePermission.value || !isDeliveryPlanEditable(current)
    || !current.capabilities.includes('delivery.update') || !isStrongDeliveryEtag(latest.etag)) {
    planEditing.value = false;
    planDraftBaseline.value = undefined;
    planConfirmation.value = undefined;
    planNotice.value = '最新详情不再允许编辑该计划，已清除旧编辑草稿。';
    return;
  }
  const priorEdited = planEditedFields.value;
  const nextBaseline = deliveryPlanDraftFromDelivery(current);
  const rebased: DeliveryPlanDraft = {
    plannedAt: priorEdited.has('plannedAt') ? planDraft.value.plannedAt : nextBaseline.plannedAt,
    location: priorEdited.has('location') ? planDraft.value.location : nextBaseline.location,
    note: priorEdited.has('note') ? planDraft.value.note : nextBaseline.note,
  };
  planDraftBaseline.value = nextBaseline;
  planDraft.value = rebased;
  planEditing.value = true;
  const patch = deliveryPlanPatchFor(current, priorEdited, rebased);
  if (patch === undefined) {
    planNotice.value = '最新详情中的计划已与草稿一致；请检查当前值后重新编辑。';
    planEditing.value = false;
    planDraftBaseline.value = undefined;
    return;
  }
  planConfirmation.value = {
    deliveryId: current.id,
    milestoneCode: firstPendingPlanMilestone(current)?.code as DeliveryV2['milestones'][number]['code'],
    etag: latest.etag,
    patch,
    context: expected,
  };
  planRebasedConfirmation.value = true;
  planNotice.value = '详情已刷新。请核对最新计划后，使用新版本显式确认保存。';
}

async function refreshPlanActivity(
  expected: DeliveryReadSessionContext,
  currentDeliveryId: string,
  generation: number,
  detailReadSequence: number,
  detailEtag: string | undefined,
): Promise<boolean> {
  if (activityContext.value === undefined) {
    activityProjectionIsolated.value = false;
    activityIsolationError.value = null;
    return true;
  }
  activityProjectionIsolated.value = false;
  activityIsolationError.value = null;
  activityCacheGeneration.value += 1;
  const result = await activityQuery.refetch();
  const currentDetail = deliveryForCurrentSession.value;
  if (!isCurrentPlan(expected, currentDeliveryId, generation)
    || currentDetail?.planDetailReadSequence !== detailReadSequence
    || currentDetail.etag !== detailEtag
    || result.isError || result.data === undefined) return false;
  return isCurrentActivityPage(result.data);
}

function completePendingPlanConflict(): void {
  const conflict = planConflictRead.value;
  if (conflict === undefined || !isCurrentPlan(conflict.expected, conflict.deliveryId, conflict.generation)) return;
  const latest = deliveryForCurrentSession.value;
  const currentActivity = activityQuery.data.value;
  if (latest === undefined || latest.data.id !== conflict.deliveryId
    || latest.planDetailReadSequence <= conflict.afterReadSequence
    || !isStrongDeliveryEtag(latest.etag)
    || deliveryQuery.error.value !== null
    || (activityContext.value !== undefined
      && (currentActivity === undefined || !isCurrentActivityPage(currentActivity)))) return;
  awaitingFreshPlanDetail.value = false;
  rebasePlanForConflict(latest, conflict.expected);
  planConflictPending.value = false;
  planConflictRead.value = undefined;
}

async function isolateDeliveryPlanProjection(
  error: unknown,
  expected: DeliveryReadSessionContext,
  currentDeliveryId: string,
  generation: number,
): Promise<void> {
  planProjectionIsolated.value = true;
  removePlanRefreshBarrier(currentDeliveryId, expected);
  settlePlanLifecycle(currentDeliveryId, expected);
  planRefreshBarrier.value = undefined;
  planReadRetryState.value = undefined;
  planProblem.value = toDomainApiError(error).problem;
  planEditing.value = false;
  planDraftBaseline.value = undefined;
  planConfirmation.value = undefined;
  planConflictPending.value = false;
  planRebasedConfirmation.value = false;
  planConflictMilestoneCode.value = undefined;
  planNotice.value = '写入权限或资源可见性已变化，正在清除旧投影并重读当前详情。';
  await discardPlanProjectionCaches(currentDeliveryId, expected);
  if (!isCurrentPlan(expected, currentDeliveryId, generation)) return;
  await refreshPlanDetail(expected, currentDeliveryId, generation);
  if (!isCurrentPlan(expected, currentDeliveryId, generation) || !planProjectionIsolated.value) return;
  const status = planProblem.value?.status;
  planReadRetryState.value = status === 403 ? 'forbidden' : status === 404 ? 'empty' : status === 503 ? 'offline' : 'error';
}

async function discardPlanProjectionCaches(
  currentDeliveryId: string,
  expected: DeliveryReadSessionContext,
): Promise<void> {
  const detailKey = deliveryReadQueryKey(currentDeliveryId, expected);
  const cancelDetail = sessionRuntime.queryClient.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false });
  sessionRuntime.queryClient.removeQueries({ queryKey: detailKey, exact: true });
  await isolatePlanActivityProjection(currentDeliveryId);
  await cancelDetail;
}

async function isolatePlanActivityProjection(currentDeliveryId: string): Promise<void> {
  activityProjectionIsolated.value = true;
  activityIsolationError.value = null;
  resetActivityCursors();
  activityPages.value = new Map();
  activityCacheGeneration.value += 1;
  const predicate = ({ queryKey }: { queryKey: readonly unknown[] }) => isActivityQueryForDelivery(queryKey, currentDeliveryId);
  const cancelActivity = sessionRuntime.queryClient.cancelQueries({ predicate }, { revert: false });
  removeActivityQueryCache(currentDeliveryId);
  await cancelActivity;
}

async function retryPlanDetail(): Promise<void> {
  const expected = sessionContext.value;
  const currentDeliveryId = lookupKind.value === 'delivery' ? lookupId.value : undefined;
  if (expected === undefined || currentDeliveryId === undefined || refreshingPlanDetail.value) return;
  await refreshPlanDetail(expected, currentDeliveryId, planGeneration.value);
  if (planProjectionIsolated.value) {
    const status = planProblem.value?.status;
    planReadRetryState.value = status === 403 ? 'forbidden' : status === 404 ? 'empty' : status === 503 ? 'offline' : 'error';
  }
}

function isCurrentPlan(expected: DeliveryReadSessionContext, currentDeliveryId: string, generation: number): boolean {
  const current = sessionContext.value;
  return planGeneration.value === generation
    && lookupKind.value === 'delivery'
    && lookupId.value === currentDeliveryId
    && current !== undefined
    && sameDeliveryReadContext(current, expected);
}

function sameDeliveryReadContext(left: DeliveryReadSessionContext, right: DeliveryReadSessionContext): boolean {
  return left.sessionEpoch === right.sessionEpoch
    && left.scopeFingerprint === right.scopeFingerprint
    && left.authzVersion === right.authzVersion;
}

async function readForQueryKey(queryKey: readonly unknown[]): Promise<ScopedDelivery> {
  const isOrderLookup = queryKey[2] === 'delivery';
  const identity = isOrderLookup ? queryKey[3] : queryKey[4];
  const requestedId = isOrderLookup && isRecord(identity) ? identity.orderId : isOrderLookup ? undefined : queryKey[3];
  const epochIndex = isOrderLookup ? 4 : 5;
  const requestedContext = isRecord(identity)
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[epochIndex] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[epochIndex] as number,
    }
    : undefined;
  const requestedKind = isOrderLookup ? 'order' : 'delivery';
  if (typeof requestedId !== 'string' || requestedContext === undefined
    || !isCurrentSession(requestedContext) || lookupKind.value !== requestedKind || lookupId.value !== requestedId) {
    throw new SessionEpochChangedError();
  }
  const planDetailReadSequence = requestedKind === 'delivery'
    ? incrementPlanDetailReadSequence(requestedId, requestedContext)
    : 0;
  const readResult = requestedKind === 'order' || api.getDeliveryWithEtag === undefined
    ? { data: requestedKind === 'order' ? await api.getOrderDelivery(requestedId) : await api.getDelivery(requestedId) }
    : await api.getDeliveryWithEtag(requestedId);
  if (!isCurrentSession(requestedContext) || lookupKind.value !== requestedKind || lookupId.value !== requestedId) {
    throw new SessionEpochChangedError();
  }
  return {
    lookupKind: requestedKind,
    lookupId: requestedId,
    data: readResult.data,
    ...(readResult.etag === undefined ? {} : { etag: readResult.etag }),
    planDetailReadSequence,
    ...requestedContext,
  };
}

async function readActivityForQueryKey(queryKey: readonly unknown[]): Promise<ScopedActivityPage> {
  const identity = isRecord(queryKey[3]) ? queryKey[3] : undefined;
  const requestedId = identity?.resourceId;
  const requestedCursor = identity !== undefined && typeof identity.cursor === 'string' ? identity.cursor : undefined;
  const requestedContext = identity !== undefined
    && typeof identity.scopeFingerprint === 'string'
    && typeof identity.authzVersion === 'number'
    && typeof queryKey[4] === 'number'
    ? {
      scopeFingerprint: identity.scopeFingerprint,
      authzVersion: identity.authzVersion,
      sessionEpoch: queryKey[4] as number,
    }
    : undefined;
  const requestedGeneration = typeof queryKey[5] === 'number' ? queryKey[5] : -1;
  const requestedDuringPlanConflict = planConflictPending.value;
  const scopedDelivery = deliveryForCurrentSession.value;
  const resource = delivery.value;
  if (typeof requestedId !== 'string' || requestedContext === undefined || resource === null
    || scopedDelivery === undefined
    || resource.id !== requestedId || activityCursor.value !== requestedCursor
    || requestedGeneration !== activityCacheGeneration.value
    || !isCurrentActivitySession(requestedContext, requestedId)) throw new SessionEpochChangedError();
  const query: DeliveryActivityQuery = {
    'page[size]': typeof identity?.pageSize === 'number' ? identity.pageSize : 20,
    ...(requestedCursor === undefined ? {} : { 'page[after]': requestedCursor }),
    sort: typeof identity?.sort === 'string' ? identity.sort as NonNullable<DeliveryActivityQuery['sort']> : '-occurredAt,-id',
  };
  try {
    const data = await api.listDeliveryActivity(resource, query);
    if (!isCurrentActivityRead(
      requestedContext,
      requestedId,
      requestedCursor,
      requestedGeneration,
      scopedDelivery,
      requestedDuringPlanConflict,
    )) throw new SupersededPlanActivityReadError();
    return {
      deliveryId: requestedId,
      cursor: requestedCursor,
      data,
      generation: requestedGeneration,
      planDetailReadSequence: scopedDelivery.planDetailReadSequence,
      ...(scopedDelivery.etag === undefined ? {} : { planDetailEtag: scopedDelivery.etag }),
      ...requestedContext,
    };
  } catch (error) {
    if (!isCurrentActivityRead(
      requestedContext,
      requestedId,
      requestedCursor,
      requestedGeneration,
      scopedDelivery,
      requestedDuringPlanConflict,
    )) throw new SupersededPlanActivityReadError();
    throw error;
  }
}

function isCurrentActivityRead(
  context: DeliveryReadSessionContext,
  deliveryId: string,
  cursor: string | undefined,
  generation: number,
  requestedDelivery: ScopedDelivery,
  requestedDuringPlanConflict: boolean,
): boolean {
  const currentDeliveryRead = deliveryForCurrentSession.value;
  if (activityCursor.value !== cursor || generation !== activityCacheGeneration.value
    || !isCurrentActivitySession(context, deliveryId)) return false;
  if (!requestedDuringPlanConflict && !planConflictPending.value) return true;
  return currentDeliveryRead?.planDetailReadSequence === requestedDelivery.planDetailReadSequence
    && currentDeliveryRead.etag === requestedDelivery.etag;
}

function currentSessionData(value: ScopedDelivery | undefined): ScopedDelivery | undefined {
  const context = sessionContext.value;
  return value !== undefined
    && context !== undefined
    && value.lookupKind === lookupKind.value
    && value.lookupId === lookupId.value
    && value.sessionEpoch === context.sessionEpoch
    && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion
    ? value
    : undefined;
}

function isScopedDelivery(value: unknown): value is ScopedDelivery {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Partial<ScopedDelivery>;
  return (candidate.lookupKind === 'delivery' || candidate.lookupKind === 'order')
    && typeof candidate.lookupId === 'string'
    && typeof candidate.data === 'object' && candidate.data !== null
    && typeof candidate.data.id === 'string'
    && typeof candidate.planDetailReadSequence === 'number'
    && typeof candidate.sessionEpoch === 'number'
    && typeof candidate.scopeFingerprint === 'string'
    && typeof candidate.authzVersion === 'number';
}

function deliveryPlanRefreshBarrierQueryKey(
  deliveryId: string,
  context: DeliveryReadSessionContext,
): readonly unknown[] {
  return [
    ...planRefreshBarrierPrefix,
    deliveryId,
    context.scopeFingerprint,
    context.authzVersion,
    context.sessionEpoch,
  ];
}

function deliveryPlanLifecycleQueryKey(
  deliveryId: string,
  context: DeliveryReadSessionContext | undefined,
): readonly unknown[] {
  if (context === undefined) return [...planLifecyclePrefix, deliveryId, 'unauthenticated'];
  return [
    ...planLifecyclePrefix,
    deliveryId,
    context.scopeFingerprint,
    context.authzVersion,
    context.sessionEpoch,
  ];
}

function planDetailReadSequenceQueryKey(
  deliveryId: string,
  context: DeliveryReadSessionContext,
): readonly unknown[] {
  return [
    ...planLifecyclePrefix,
    'detail-read-sequence',
    deliveryId,
    context.scopeFingerprint,
    context.authzVersion,
    context.sessionEpoch,
  ];
}

function readPlanDetailReadSequence(deliveryId: string, context: DeliveryReadSessionContext | undefined): number {
  if (deliveryId.length === 0 || context === undefined) return 0;
  return sessionRuntime.queryClient.getQueryData<number>(planDetailReadSequenceQueryKey(deliveryId, context)) ?? 0;
}

function incrementPlanDetailReadSequence(deliveryId: string, context: DeliveryReadSessionContext): number {
  const sequence = readPlanDetailReadSequence(deliveryId, context) + 1;
  sessionRuntime.queryClient.setQueryData(planDetailReadSequenceQueryKey(deliveryId, context), sequence);
  return sequence;
}

function readDeliveryPlanLifecycle(
  deliveryId: string,
  context: DeliveryReadSessionContext | undefined,
): DeliveryPlanLifecycleRecord | undefined {
  if (deliveryId.length === 0 || context === undefined) return undefined;
  return sessionRuntime.queryClient.getQueryData<DeliveryPlanLifecycleRecord>(
    deliveryPlanLifecycleQueryKey(deliveryId, context),
  );
}

function writePlanLifecycle(
  deliveryId: string,
  context: DeliveryReadSessionContext,
  state: DeliveryPlanLifecycleRecord['state'],
  commandId?: string,
  afterReadSequence = readPlanDetailReadSequence(deliveryId, context),
): void {
  if (!isCurrentSession(context)) return;
  const record: DeliveryPlanLifecycleRecord = {
    deliveryId,
    ...context,
    state,
    ...(commandId === undefined ? {} : { commandId }),
    afterReadSequence,
  };
  sessionRuntime.queryClient.setQueryData(deliveryPlanLifecycleQueryKey(deliveryId, context), record);
}

function persistPlanResult(
  result: DeliveryPlanResult,
  context: DeliveryReadSessionContext,
  deliveryId: string,
  commandId?: string,
): void {
  if (!isCurrentSession(context)) return;
  const resultCommandId = result.kind === 'pending' ? result.commandId : commandId;
  if (result.kind === 'pending') {
    writePlanLifecycle(deliveryId, context, 'pending', resultCommandId);
    return;
  }
  storePlanRefreshBarrier(deliveryId, context, resultCommandId);
}

function restorePlanLifecycle(record: DeliveryPlanLifecycleRecord | undefined): void {
  const current = sessionContext.value;
  if (record === undefined || current === undefined || lookupKind.value !== 'delivery'
    || lookupId.value !== record.deliveryId || !sameDeliveryReadContext(record, current)
    || !isCurrentSession(record)) return;
  if (record.state === 'refresh-required') {
    const barrier: DeliveryPlanRefreshBarrier = {
      deliveryId: record.deliveryId,
      ...current,
      afterReadSequence: record.afterReadSequence,
    };
    planRefreshBarrier.value = barrier;
    awaitingFreshPlanDetail.value = true;
    planReceiptConfirmed.value = true;
    pendingPlan.value = undefined;
    planEditing.value = false;
    planConfirmation.value = undefined;
    if (!planNotice.value.includes('正在刷新当前详情')) {
      planNotice.value = '计划更新已确认，最新详情尚未确认；读取成功前不能再次编辑。';
    }
    return;
  }
  const command = record.commandId === undefined ? undefined : sessionRuntime.pendingCommands.get(record.commandId);
  if (command === undefined || command.sessionEpoch !== current.sessionEpoch) return;
  if (command.status === 'succeeded') {
    writePlanLifecycle(record.deliveryId, current, 'refresh-required', command.id, record.afterReadSequence);
    return;
  }
  if (command.status === 'failed' || command.status === 'cancelled') {
    pendingPlan.value = undefined;
    planLifecycleRecord.value = undefined;
    settlePlanLifecycle(record.deliveryId, current);
    return;
  }
  try {
    pendingPlan.value = pendingDeliveryPlanFromRuntime(command, sessionRuntime, record.deliveryId);
    planEditing.value = false;
    planConfirmation.value = undefined;
    planNotice.value = '存在尚未确认的计划更新；请查询原命令状态，不要重复提交。';
  } catch {
    pendingPlan.value = undefined;
  }
}

function canPersistPlanResult(
  expected: DeliveryReadSessionContext,
  deliveryId: string,
  dispatchedProjection: string | undefined,
): boolean {
  if (!isCurrentSession(expected)) return false;
  if (lookupKind.value !== 'delivery' || lookupId.value !== deliveryId) return true;
  const currentProjection = planProjectionSignature.value;
  return currentProjection === undefined || currentProjection === dispatchedProjection;
}

function findNewPlanCommandId(
  deliveryId: string,
  context: DeliveryReadSessionContext,
  previousIds: ReadonlySet<string>,
): string | undefined {
  return sessionRuntime.pendingCommands.list()
    .filter((candidate) => !previousIds.has(candidate.id)
      && candidate.sessionEpoch === context.sessionEpoch
      && candidate.operationId === 'updateDeliveryV2'
      && candidate.method === 'PATCH'
      && candidate.href === `/api/v2/deliveries/${encodeURIComponent(deliveryId)}`)
    .sort((left, right) => right.createdAt - left.createdAt)[0]?.id;
}

function settlePlanLifecycle(
  deliveryId: string,
  context: DeliveryReadSessionContext,
): void {
  sessionRuntime.queryClient.removeQueries({
    queryKey: deliveryPlanLifecycleQueryKey(deliveryId, context),
    exact: true,
  });
}

function readPlanRefreshBarrier(
  deliveryId: string,
  context: DeliveryReadSessionContext | undefined,
): DeliveryPlanRefreshBarrier | undefined {
  if (deliveryId.length === 0 || context === undefined) return undefined;
  return sessionRuntime.queryClient.getQueryData<DeliveryPlanRefreshBarrier>(
    deliveryPlanRefreshBarrierQueryKey(deliveryId, context),
  );
}

function storePlanRefreshBarrier(deliveryId: string, context: DeliveryReadSessionContext, commandId?: string): void {
  const afterReadSequence = readPlanDetailReadSequence(deliveryId, context);
  const barrier: DeliveryPlanRefreshBarrier = {
    deliveryId,
    ...context,
    afterReadSequence,
  };
  sessionRuntime.queryClient.setQueryData(deliveryPlanRefreshBarrierQueryKey(deliveryId, context), barrier);
  writePlanLifecycle(deliveryId, context, 'refresh-required', commandId, afterReadSequence);
  planRefreshBarrier.value = barrier;
}

function removePlanRefreshBarrier(deliveryId: string, context: DeliveryReadSessionContext): void {
  sessionRuntime.queryClient.removeQueries({
    queryKey: deliveryPlanRefreshBarrierQueryKey(deliveryId, context),
    exact: true,
  });
}

function isCurrentSession(context: DeliveryReadSessionContext): boolean {
  const current = deliveryReadSessionContext(sessionRuntime.snapshot);
  return current !== undefined
    && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint
    && current.authzVersion === context.authzVersion;
}

function isCurrentActivitySession(context: DeliveryReadSessionContext, requestedDeliveryId: string): boolean {
  const scopedDelivery = deliveryForCurrentSession.value;
  if (scopedDelivery === undefined || scopedDelivery.data.id !== requestedDeliveryId
    || scopedDelivery.sessionEpoch !== context.sessionEpoch
    || scopedDelivery.scopeFingerprint !== context.scopeFingerprint
    || scopedDelivery.authzVersion !== context.authzVersion) return false;
  const current = deliveryActivityReadContext(sessionRuntime.snapshot, scopedDelivery.data);
  return current !== undefined && current.sessionEpoch === context.sessionEpoch
    && current.scopeFingerprint === context.scopeFingerprint && current.authzVersion === context.authzVersion;
}

function isCurrentActivityPage(value: ScopedActivityPage): boolean {
  const context = activityContext.value;
  const detail = deliveryForCurrentSession.value;
  return context !== undefined && value.deliveryId === delivery.value?.id && value.cursor === activityCursor.value
    && value.generation === activityCacheGeneration.value
    && (!planConflictPending.value || (detail !== undefined
      && value.planDetailReadSequence === detail.planDetailReadSequence
      && value.planDetailEtag === detail.etag))
    && value.sessionEpoch === context.sessionEpoch && value.scopeFingerprint === context.scopeFingerprint
    && value.authzVersion === context.authzVersion;
}

function nextActivities(): void {
  if (nextActivityCursor.value.length > 0) advanceActivity(nextActivityCursor.value);
}


async function retryActivities(): Promise<void> {
  if (activityProjectionIsolated.value || invalidActivityCursor.value) {
    restartActivityReadFromFirstPage();
  }
  const result = await activityQuery.refetch();
  if (planConflictPending.value && !result.isError && result.data !== undefined && isCurrentActivityPage(result.data)) {
    completePendingPlanConflict();
  }
}

function isolateActivityProjection(error: ReturnType<typeof toDomainApiError>): void {
  const deliveryId = delivery.value?.id;
  activityProjectionIsolated.value = true;
  activityIsolationError.value = error;
  resetActivityCursors();
  activityPages.value = new Map();
  activityCacheGeneration.value += 1;
  if (deliveryId !== undefined) removeActivityQueryCache(deliveryId);
}

function restartActivityReadFromFirstPage(): void {
  const deliveryId = delivery.value?.id;
  activityProjectionIsolated.value = true;
  resetActivityCursors();
  activityPages.value = new Map();
  activityCacheGeneration.value += 1;
  if (deliveryId !== undefined) removeActivityQueryCache(deliveryId);
  activityIsolationError.value = null;
  activityProjectionIsolated.value = false;
}

function removeActivityQueryCache(deliveryId: string): void {
  sessionRuntime.queryClient.removeQueries({
    predicate: ({ queryKey }) => isActivityQueryForDelivery(queryKey, deliveryId),
  });
}

function isActivityQueryForDelivery(queryKey: readonly unknown[], deliveryId: string): boolean {
  const identity = isRecord(queryKey[3]) ? queryKey[3] : undefined;
  return queryKey[0] === 'v2' && queryKey[1] === 'deliveries' && queryKey[2] === 'activity'
    && identity?.resourceId === deliveryId;
}

function cursorKey(cursor: string | undefined): string {
  return cursor ?? '__first__';
}


function pageStateCopy(value: DomainPageState): { heading: string; message: string } {
  switch (value) {
    case 'loading': return { heading: '正在加载交付', message: '正在读取交付详情。' };
    case 'empty': return { heading: '交付不可见', message: '当前授权范围内没有可展示的交付。' };
    case 'forbidden': return { heading: '当前身份无权访问', message: '服务端没有授予这项交付的读取权限。' };
    case 'offline': return { heading: '交付服务暂时不可用', message: '连接恢复后可以重新读取交付详情。' };
    case 'error': return { heading: '交付读取失败', message: '服务端没有完成这次读取，请保留请求编号并重试。' };
    case 'ready': return { heading: '', message: '' };
  }
}

function statusLabel(value: DeliveryV2['status']): string {
  return ({
    PLANNED: '计划中',
    IN_PROGRESS: '进行中',
    BLOCKED: '受阻',
    COMPLETED: '已完成',
    CANCELLED: '已取消',
  })[value];
}

function milestoneLabel(value: DeliveryV2['currentMilestone']): string {
  return ({
    FOB_COMPLETED: 'FOB 已完成',
    SHIPPED: '已发运',
    ARRIVED_PORT: '已抵达港口',
    RECEIVED: '已签收',
  })[value];
}

function milestoneStatusLabel(value: DeliveryV2['milestones'][number]['status']): string {
  return ({ PENDING: '待完成', COMPLETED: '已完成', SKIPPED: '已跳过' })[value];
}

function referenceLabel(value: { readonly visibility: 'VISIBLE' | 'REDACTED'; readonly label?: string | null } | null): string {
  if (value === null) return '未分配';
  return value.visibility === 'VISIBLE' ? value.label ?? '未命名' : '已隐藏';
}

function timestamp(value: string | null): string {
  if (value === null) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')} UTC`;
}



</script>

<template>
  <div class="page domain-page detail-page delivery-detail-page">
    <template v-if="planPageState !== 'ready' || !delivery">
      <PageState
        :state="emptyWhenReady(planPageState)"
        :heading="planProjectionIsolated ? (planReadRetryState === 'forbidden' ? '当前身份无权访问' : planReadRetryState === 'empty' ? '交付不可见' : planReadRetryState === 'offline' ? '交付服务暂时不可用' : planReadRetryState === 'error' ? '交付详情读取失败' : '正在重新读取交付') : pageStateCopy(state).heading"
        :message="planProjectionIsolated ? (planNotice || '权限或资源可见性已变化；旧交付详情已清除。') : pageStateCopy(state).message"
        :request-id="planProblem?.requestId ?? requestId"
        :action-label="(planProjectionIsolated || awaitingFreshPlanDetail || pendingPlan) && !refreshingPlanDetail ? '重试读取交付详情' : ''"
        :heading-level="1"
        @action="retryPlanDetail"
      />
      <p
        v-if="planReceiptConfirmed"
        class="inline-success"
        role="status"
      >
        {{ planNotice || '计划已保存，最新详情尚未确认。' }}
      </p>
    </template>
    <template v-else>
      <header class="page-intro domain-page__intro">
        <div>
          <p class="eyebrow">
            交付详情
          </p>
          <h1>{{ delivery.order.visibility === 'VISIBLE' ? delivery.order.label : '交付计划' }}</h1>
        </div>
        <RouterLink
          v-if="lookupKind === 'order' && delivery.order.visibility === 'VISIBLE'"
          class="button button--quiet"
          :to="`/orders/${lookupId}`"
        >
          返回订单详情
        </RouterLink>
      </header>

      <p
        v-if="lookupKind === 'delivery' && planReceiptConfirmed && firstPendingMilestone === undefined && planNotice"
        class="inline-success"
        role="status"
      >
        {{ planNotice }}
      </p>

      <section
        class="detail-card"
        aria-labelledby="delivery-summary-heading"
      >
        <h2 id="delivery-summary-heading">
          交付摘要
        </h2>
        <dl>
          <div><dt>状态</dt><dd>{{ statusLabel(delivery.status) }}</dd></div>
          <div><dt>当前里程碑</dt><dd>{{ milestoneLabel(delivery.currentMilestone) }}</dd></div>
          <div><dt>订单</dt><dd>{{ referenceLabel(delivery.order) }}</dd></div>
          <div><dt>负责人</dt><dd>{{ referenceLabel(delivery.owner) }}</dd></div>
          <div><dt>负责组</dt><dd>{{ referenceLabel(delivery.ownerGroup) }}</dd></div>
        </dl>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-milestones-heading"
      >
        <h2 id="delivery-milestones-heading">
          里程碑
        </h2>
        <ol class="delivery-milestones">
          <li
            v-for="milestone in delivery.milestones"
            :key="milestone.code"
          >
            <h3>{{ milestoneLabel(milestone.code) }}</h3>
            <p>{{ milestoneStatusLabel(milestone.status) }}</p>
            <dl>
              <div>
                <dt>计划时间</dt><dd>
                  <time
                    v-if="milestone.plannedAt"
                    :datetime="milestone.plannedAt"
                  >{{ timestamp(milestone.plannedAt) }}</time><span v-else>—</span>
                </dd>
              </div>
              <div>
                <dt>实际时间</dt><dd>
                  <time
                    v-if="milestone.actualAt"
                    :datetime="milestone.actualAt"
                  >{{ timestamp(milestone.actualAt) }}</time><span v-else>—</span>
                </dd>
              </div>
              <div v-if="milestone.location">
                <dt>地点</dt><dd>{{ milestone.location }}</dd>
              </div>
              <div v-if="milestone.note">
                <dt>说明</dt><dd>{{ milestone.note }}</dd>
              </div>
            </dl>
            <template v-if="lookupKind === 'delivery' && milestone.code === firstPendingMilestone?.code">
              <p
                v-if="planNotice"
                :class="planProblem ? 'inline-error' : 'inline-success'"
                role="status"
              >
                {{ planNotice }}
              </p>
              <button
                v-if="awaitingFreshPlanDetail && !refreshingPlanDetail && !planProjectionIsolated"
                class="button button--quiet"
                type="button"
                @click="retryPlanDetail"
              >
                重试读取最新详情
              </button>
              <div
                v-if="planProblem && !planProjectionIsolated"
                class="inline-error"
                role="alert"
              >
                <strong>计划操作未完成</strong>
                <p>{{ planProblem.title }}</p>
                <p v-if="planProblem.requestId">
                  请求编号：{{ planProblem.requestId }}
                </p>
              </div>
              <div
                v-if="pendingPlan"
                class="delivery-plan-pending"
                role="status"
              >
                <p>存在尚未确认的计划更新；请查询原命令状态，不要重复提交。</p>
                <button
                  class="button button--quiet"
                  type="button"
                  :disabled="!canRecoverPlan"
                  @click="recoverPlan"
                >
                  {{ recoveringPlan ? '正在查询原命令…' : '查询原计划命令状态' }}
                </button>
              </div>
              <button
                v-if="planActionAvailable && !planEditing"
                class="button button--quiet"
                type="button"
                @click="beginPlanEdit"
              >
                编辑计划
              </button>
              <form
                v-if="planEditing"
                class="delivery-plan-editor"
                @submit.prevent="requestPlanConfirmation"
              >
                <label>
                  计划时间（{{ timezoneLabel }}）
                  <input
                    v-model="planDraft.plannedAt"
                    type="datetime-local"
                    @input="invalidatePlanConfirmation"
                  >
                </label>
                <label>
                  地点（最多 256 字）
                  <input
                    v-model="planDraft.location"
                    type="text"
                    maxlength="512"
                    @input="invalidatePlanConfirmation"
                  >
                </label>
                <label>
                  说明（最多 2048 字）
                  <textarea
                    v-model="planDraft.note"
                    maxlength="4096"
                    rows="3"
                    @input="invalidatePlanConfirmation"
                  />
                </label>
                <p
                  v-if="planDraftProblem"
                  class="inline-error"
                  role="alert"
                >
                  {{ planDraftProblem }}
                </p>
                <p
                  v-if="awaitingFreshPlanDetail"
                  aria-live="polite"
                >
                  正在刷新当前详情；刷新成功前不能提交计划。
                </p>
                <button
                  v-if="planConfirmation"
                  class="button button--primary"
                  type="button"
                  :disabled="!canSavePlan || refreshingPlanDetail"
                  @click="confirmPlanSave"
                >
                  {{ savingPlan ? '正在保存…' : planRebasedConfirmation ? '确认使用新版本保存' : '确认保存计划' }}
                </button>
                <button
                  v-else
                  class="button button--primary"
                  type="submit"
                  :disabled="!canSavePlan || refreshingPlanDetail"
                >
                  保存计划
                </button>
                <button
                  class="button button--quiet"
                  type="button"
                  :disabled="savingPlan || awaitingFreshPlanDetail"
                  @click="cancelPlanEdit"
                >
                  取消
                </button>
              </form>
            </template>
          </li>
        </ol>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-exceptions-heading"
      >
        <h2 id="delivery-exceptions-heading">
          未解决异常
        </h2>
        <ul v-if="delivery.openExceptions.length > 0">
          <li
            v-for="exception in delivery.openExceptions"
            :key="exception.id"
          >
            <strong>{{ exception.severity }} · {{ exception.summary }}</strong>
            <p v-if="exception.details">
              {{ exception.details }}
            </p>
          </li>
        </ul>
        <p v-else>
          当前没有未解决异常。
        </p>
      </section>

      <section
        class="detail-card"
        aria-labelledby="delivery-evidence-heading"
      >
        <h2 id="delivery-evidence-heading">
          附件引用
        </h2>
        <p>{{ delivery.evidence.length === 0 ? '暂无附件。' : `已关联 ${delivery.evidence.length} 项附件引用。` }}</p>
      </section>

      <section
        v-if="activityContext !== undefined"
        class="detail-card"
        aria-labelledby="delivery-activity-heading"
      >
        <h2 id="delivery-activity-heading">
          交付活动
        </h2>
        <div
          v-if="activityDisplayError"
          class="inline-error"
          role="alert"
        >
          <strong>交付活动读取失败</strong>
          <p>
            {{ activityDisplayError.problem.title }}
          </p>
          <p v-if="activityDisplayError.problem.requestId">
            请求编号：{{ activityDisplayError.problem.requestId }}
          </p>
          <button
            class="button button--quiet"
            type="button"
            :aria-label="invalidActivityCursor ? '重新从第一页读取交付活动' : '重试读取交付活动'"
            @click="retryActivities"
          >
            {{ invalidActivityCursor ? '重新从第一页读取交付活动' : '重试读取交付活动' }}
          </button>
        </div>
        <p
          v-else-if="currentActivityPage === undefined"
          aria-live="polite"
        >
          {{ planConflictPending ? '等待当前详情对应的活动读取完成…' : '正在读取交付活动…' }}
        </p>
        <p v-else-if="activities.length === 0">
          暂无交付活动。
        </p>
        <ol
          v-else
          class="delivery-activity-list"
        >
          <li
            v-for="activity in activities"
            :key="activity.id"
          >
            <p>
              <strong>{{ activity.action }}</strong> · {{ activity.actor.visibility === 'VISIBLE' ? activity.actor.label ?? '未命名' : '已隐藏' }}
            </p>
            <p v-if="activity.note">
              {{ activity.note }}
            </p>
            <p v-if="activity.reason">
              原因：{{ activity.reason }}
            </p>
            <time :datetime="activity.occurredAt">{{ timestamp(activity.occurredAt) }}</time>
          </li>
        </ol>
        <nav
          class="delivery-activity-pager"
          aria-label="交付活动分页"
        >
          <button
            type="button"
            aria-label="上一页交付活动"
            :disabled="activityCursors.length <= 1 || activityQuery.isFetching.value"
            @click="previousActivities"
          >
            上一页
          </button>
          <button
            type="button"
            aria-label="下一页交付活动"
            :disabled="nextActivityCursor.length === 0 || activityQuery.isFetching.value"
            @click="nextActivities"
          >
            下一页
          </button>
        </nav>
      </section>
    </template>
  </div>
</template>

<style scoped>
.delivery-detail-page h1,
.delivery-milestones li {
  min-width: 0;
  overflow-wrap: anywhere;
}

.delivery-milestones {
  display: grid;
  gap: 1rem;
  padding-inline-start: 1.25rem;
}

.delivery-activity-list {
  display: grid;
  gap: 0.75rem;
  padding-inline-start: 1.25rem;
}

.delivery-activity-pager {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.delivery-milestones li {
  padding-inline-start: 0.5rem;
}

.delivery-plan-editor {
  display: grid;
  gap: 0.75rem;
  max-width: 42rem;
  margin-top: 1rem;
}

.delivery-plan-editor label {
  display: grid;
  gap: 0.35rem;
}

.delivery-plan-editor input,
.delivery-plan-editor textarea {
  width: 100%;
}

.delivery-plan-pending {
  margin-block: 0.75rem;
  padding: 0.75rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

@media (max-width: 40rem) {
  .delivery-detail-page {
    padding-inline: 1rem;
  }
}
</style>
