<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRoute, useRouter } from 'vue-router';

import {
  ADMIN_API_KEY,
  adminReadQueryKey,
  adminReadSessionContext,
  sameAdminReadContext,
  type AdminApi,
} from '../core/admin-api';
import { toDomainApiError } from '../core/domain-api';
import {
  pendingTaskCreateFromRuntime,
  TASK_CREATE_API_KEY,
  type TaskCreateApi,
  type TaskCreatePendingResult,
  type TaskCreateRequest,
  type TaskCreateResult,
} from '../core/task-create-api';
import { PendingCommandFailedError, SessionEpochChangedError, type SessionRuntime } from '../core/session-runtime';
import { stableStringify } from '../core/security';
import type { ProblemDetails, SessionSnapshot, SucceededReceipt } from '../core/types';
import FormErrorSummary from '../ui/FormErrorSummary.vue';
import ProblemSummary from '../ui/ProblemSummary.vue';

const route = useRoute();
const router = useRouter();
const runtime = requireSessionRuntime(inject<SessionRuntime | undefined>('session-runtime'));
const api = requireTaskCreateApi(inject<TaskCreateApi | undefined>(TASK_CREATE_API_KEY));
const adminApi = requireAdminApi(inject<AdminApi | undefined>(ADMIN_API_KEY));
const sessionSnapshot = shallowRef(runtime.snapshot);
let active = true;
let formGeneration = 0;

const taskType = shallowRef('FOLLOW_UP');
const title = shallowRef('');
const priority = shallowRef<TaskCreateRequest['priority']>('MEDIUM');
const ownerGroupId = shallowRef('');
const attempted = shallowRef(false);
const submitting = shallowRef(false);
const retainedCreateCommand = runtime.pendingCommands.list()
  .filter((command) => command.operationId === 'createTaskV2'
    && command.sessionEpoch === sessionSnapshot.value.epoch
    && command.status === 'in-flight')
  .sort((left, right) => right.createdAt - left.createdAt)[0];
const pendingMutation = shallowRef<TaskCreatePendingResult | undefined>(retainedCreateCommand === undefined
  ? undefined
  : pendingTaskCreateFromRuntime(retainedCreateCommand, runtime));
const problem = shallowRef<ProblemDetails>();
const receipt = shallowRef<SucceededReceipt>();
const createdTaskId = shallowRef('');
const lastStableFailureBody = shallowRef('');
const focusToken = shallowRef(0);
let observedSessionContext = sessionContext(sessionSnapshot.value);
const unsubscribe = runtime.subscribe((snapshot) => {
  const nextContext = sessionContext(snapshot);
  sessionSnapshot.value = snapshot;
  if (nextContext === observedSessionContext) return;
  observedSessionContext = nextContext;
  formGeneration += 1;
  taskType.value = 'FOLLOW_UP';
  title.value = '';
  priority.value = 'MEDIUM';
  ownerGroupId.value = '';
  attempted.value = false;
  submitting.value = false;
  pendingMutation.value = undefined;
  problem.value = undefined;
  receipt.value = undefined;
  createdTaskId.value = '';
  lastStableFailureBody.value = '';
  focusToken.value = 0;
});
onBeforeUnmount(() => {
  active = false;
  formGeneration += 1;
  unsubscribe();
});
const taskTypePattern = /^[A-Z][A-Z0-9_]{0,63}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const canCreateTask = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.create') === true);
const canReadTask = computed(() => sessionSnapshot.value.status === 'authenticated'
  && sessionSnapshot.value.identity?.capabilities.includes('task.read') === true);
const treeContext = computed(() => adminReadSessionContext(sessionSnapshot.value, 'organization.tree.read'));
const treeQuery = useQuery({
  queryKey: computed(() => adminReadQueryKey('getCurrentOrganizationTreeV2', treeContext.value)),
  enabled: computed(() => canCreateTask.value && treeContext.value !== undefined),
  queryFn: async () => {
    const requestedContext = treeContext.value;
    if (requestedContext === undefined) throw new SessionEpochChangedError();
    const data = await adminApi.getCurrentOrganizationTree(requestedContext);
    if (!sameAdminReadContext(requestedContext, adminReadSessionContext(runtime.snapshot, 'organization.tree.read'))) {
      throw new SessionEpochChangedError();
    }
    return { context: requestedContext, data };
  },
});
const organizationTree = computed(() => {
  const result = treeQuery.data.value;
  return result !== undefined && sameAdminReadContext(result.context, treeContext.value) ? result.data : undefined;
});
const activeGroups = computed(() => (organizationTree.value?.nodes ?? [])
  .filter((node) => node.status === 'ACTIVE')
  .map((node) => ({ id: node.id, name: node.name })));
const lookupGroup = computed(() => treeContext.value !== undefined);
const body = computed<TaskCreateRequest>(() => ({
  taskType: taskType.value.trim(),
  title: title.value.trim(),
  priority: priority.value,
  ownerGroupId: ownerGroupId.value.trim(),
  completionMode: 'MANUAL_ACTION',
}));
const bodyFingerprint = computed(() => stableStringify(body.value));
const errors = computed(() => {
  const result: Array<{ field: string; message: string }> = [];
  if (body.value.taskType.length === 0) result.push({ field: 'task-type', message: '请填写任务类型。' });
  else if (!taskTypePattern.test(body.value.taskType)) {
    result.push({ field: 'task-type', message: '任务类型须为 1–64 位大写字母、数字或下划线，并以字母开头。' });
  }
  if (body.value.title.length === 0) result.push({ field: 'task-title', message: '请填写任务标题。' });
  if (body.value.ownerGroupId.length === 0) {
    result.push({ field: 'task-owner-group', message: '请选择或填写负责组。' });
  } else if (!uuidPattern.test(body.value.ownerGroupId)) {
    result.push({ field: 'task-owner-group', message: '请填写有效的负责组 UUID。' });
  } else if (lookupGroup.value && !activeGroups.value.some((group) => group.id === body.value.ownerGroupId)) {
    result.push({ field: 'task-owner-group', message: '请选择当前授权组织树中的有效负责组。' });
  }
  return result;
});
const visibleErrors = computed(() => attempted.value ? errors.value : []);
const treeError = computed(() => treeQuery.error.value === null ? undefined : toDomainApiError(treeQuery.error.value).problem);
const treeLoading = computed(() => lookupGroup.value && treeQuery.isPending.value);
const treeUnavailable = computed(() => lookupGroup.value && treeQuery.isError.value);
const unchangedStableFailure = computed(() => lastStableFailureBody.value !== ''
  && lastStableFailureBody.value === bodyFingerprint.value);
const canSubmit = computed(() => canCreateTask.value
  && errors.value.length === 0
  && !treeLoading.value
  && !treeUnavailable.value
  && !submitting.value
  && pendingMutation.value === undefined
  && receipt.value === undefined
  && !unchangedStableFailure.value);

function openTask(taskId: string): void {
  void router.push({ name: 'task-detail', params: { taskId }, query: route.query });
}

function isCurrentSession(expected: SessionSnapshot): boolean {
  const current = runtime.snapshot;
  return current.status === 'authenticated'
    && current.identity?.capabilities.includes('task.create') === true
    && expected.status === 'authenticated'
    && expected.epoch === current.epoch
    && expected.identity?.organizationId === current.identity.organizationId
    && expected.identity?.authzVersion === current.identity.authzVersion;
}

async function applySuccess(result: TaskCreateResult, generation: number, expected: SessionSnapshot): Promise<void> {
  if (!active || generation !== formGeneration || !isCurrentSession(expected)) return;
  submitting.value = false;
  pendingMutation.value = undefined;
  if (result.kind === 'pending') {
    pendingMutation.value = result;
    return;
  }
  if (result.kind === 'succeeded-receipt') {
    receipt.value = result;
    createdTaskId.value = result.resourceId ?? '';
    return;
  }
  if (canReadTask.value) {
    openTask(result.data.id);
    return;
  }
  createdTaskId.value = result.data.id;
  receipt.value = {
    kind: 'succeeded-receipt',
    operationId: 'createTaskV2',
    resourceType: 'TASK',
    resourceId: result.data.id,
    resultHref: null,
    hydration: 'refresh-required',
  };
}

async function recoverPending(): Promise<void> {
  const pending = pendingMutation.value;
  if (pending === undefined || submitting.value) return;
  const generation = formGeneration;
  const expected = sessionSnapshot.value;
  submitting.value = true;
  problem.value = undefined;
  try {
    const result = await pending.recover();
    await applySuccess(result, generation, expected);
  } catch (error) {
    if (!active || generation !== formGeneration || !isCurrentSession(expected)) return;
    if (error instanceof PendingCommandFailedError) {
      pendingMutation.value = undefined;
      lastStableFailureBody.value = pending.canonicalBody ?? bodyFingerprint.value;
    }
    problem.value = safeProblem(error);
  } finally {
    if (active && generation === formGeneration) submitting.value = false;
  }
}

async function submit(): Promise<void> {
  attempted.value = true;
  focusToken.value += 1;
  if (!canSubmit.value) return;
  const generation = formGeneration;
  const expected = sessionSnapshot.value;
  submitting.value = true;
  problem.value = undefined;
  pendingMutation.value = undefined;
  try {
    const result = await api.createTask(body.value);
    await applySuccess(result, generation, expected);
  } catch (error) {
    if (!active || generation !== formGeneration || !isCurrentSession(expected)) return;
    problem.value = safeProblem(error);
    const command = runtime.pendingCommands.list()
      .filter((item) => item.operationId === 'createTaskV2' && item.sessionEpoch === expected.epoch)
      .sort((left, right) => right.createdAt - left.createdAt)[0];
    if (command?.status === 'in-flight'
      && (command.state === 'result-unknown' || command.state === 'querying-status')) {
      pendingMutation.value = pendingTaskCreateFromRuntime(command, runtime);
      return;
    }
    if (safeProblem(error).status >= 400) lastStableFailureBody.value = bodyFingerprint.value;
  } finally {
    if (active && generation === formGeneration) submitting.value = false;
  }
}

function safeProblem(error: unknown): ProblemDetails {
  const normalized = toDomainApiError(error).problem;
  if (normalized.status !== 404) return normalized;
  const safe = { ...normalized, title: '负责组不存在或不可见' };
  delete safe.detail;
  delete safe.meta;
  return safe;
}

function sessionContext(snapshot: SessionSnapshot): string {
  return stableStringify({ status: snapshot.status, epoch: snapshot.epoch, identity: snapshot.identity ?? null });
}

function goBack(): void {
  void router.push({ name: 'tasks', query: route.query });
}

function requireSessionRuntime(value: SessionRuntime | undefined): SessionRuntime {
  if (value === undefined) throw new Error('Session runtime provider is missing.');
  return value;
}

function requireTaskCreateApi(value: TaskCreateApi | undefined): TaskCreateApi {
  if (value === undefined) throw new Error('Task create API provider is missing.');
  return value;
}

function requireAdminApi(value: AdminApi | undefined): AdminApi {
  if (value === undefined) throw new Error('Admin API provider is missing.');
  return value;
}
</script>

<template>
  <main class="page form-page task-create-page">
    <button
      class="back-link"
      type="button"
      @click="goBack"
    >
      ← 返回任务列表
    </button>
    <p class="eyebrow">
      任务
    </p>
    <h1>创建手工任务</h1>
    <p class="form-intro">
      创建后由负责人按任务要求手动处理。
    </p>

    <p
      v-if="!canCreateTask"
      class="authorization-error"
      role="alert"
    >
      当前身份没有创建任务的权限。
    </p>

    <template v-else>
      <FormErrorSummary
        :errors="visibleErrors"
        :focus-token="focusToken"
      />
      <ProblemSummary
        v-if="problem"
        :problem="problem"
      />

      <p
        v-if="receipt"
        class="task-create-receipt"
        role="status"
      >
        任务已创建<span v-if="createdTaskId">，编号 {{ createdTaskId }}</span>。<template v-if="canReadTask">
          详情暂时无法读取。
        </template><template v-else>
          当前身份没有任务读取权限，因此没有打开详情。
        </template>
      </p>

      <section
        v-if="treeError"
        class="task-create-lookup-error"
        role="alert"
      >
        <h2>无法读取可选负责组</h2>
        <p>请重试组织树读取，或稍后再创建任务。</p>
        <button
          type="button"
          @click="treeQuery.refetch()"
        >
          重试读取负责组
        </button>
      </section>

      <form
        v-if="!receipt"
        class="domain-form task-create-form"
        novalidate
        @submit.prevent="submit"
      >
        <label for="task-type">任务类型</label>
        <input
          id="task-type"
          v-model="taskType"
          name="taskType"
          autocomplete="off"
          required
          maxlength="64"
          pattern="[A-Z][A-Z0-9_]{0,63}"
          :disabled="submitting || pendingMutation !== undefined"
          :aria-invalid="visibleErrors.some((error) => error.field === 'task-type') ? 'true' : 'false'"
        >

        <label for="task-title">任务标题</label>
        <input
          id="task-title"
          v-model="title"
          name="title"
          required
          maxlength="256"
          :disabled="submitting || pendingMutation !== undefined"
          :aria-invalid="visibleErrors.some((error) => error.field === 'task-title') ? 'true' : 'false'"
        >

        <label for="task-priority">优先级</label>
        <select
          id="task-priority"
          v-model="priority"
          name="priority"
          :disabled="submitting || pendingMutation !== undefined"
        >
          <option value="LOW">
            低
          </option>
          <option value="MEDIUM">
            中
          </option>
          <option value="HIGH">
            高
          </option>
          <option value="URGENT">
            紧急
          </option>
        </select>

        <label for="task-owner-group">负责组</label>
        <select
          v-if="lookupGroup"
          id="task-owner-group"
          v-model="ownerGroupId"
          name="ownerGroupId"
          required
          :disabled="treeLoading || treeUnavailable || submitting || pendingMutation !== undefined || activeGroups.length === 0"
          :aria-invalid="visibleErrors.some((error) => error.field === 'task-owner-group') ? 'true' : 'false'"
        >
          <option value="">
            请选择当前授权范围内的组
          </option>
          <option
            v-for="group in activeGroups"
            :key="group.id"
            :value="group.id"
          >
            {{ group.name }}
          </option>
        </select>
        <input
          v-else
          id="task-owner-group"
          v-model="ownerGroupId"
          name="ownerGroupId"
          inputmode="text"
          autocomplete="off"
          placeholder="负责组 UUID"
          required
          :disabled="submitting || pendingMutation !== undefined"
          :aria-invalid="visibleErrors.some((error) => error.field === 'task-owner-group') ? 'true' : 'false'"
        >
        <p
          v-if="!lookupGroup"
          class="field-hint"
        >
          当前身份没有组织树查找权限，请填写已获授权的负责组 UUID；服务端仍会校验该组是否可见。
        </p>
        <p
          v-else-if="!treeLoading && !treeUnavailable && activeGroups.length === 0"
          class="field-hint"
        >
          当前授权范围没有可选的有效负责组。
        </p>

        <button
          class="button button--primary"
          type="submit"
          :disabled="!canSubmit"
        >
          {{ submitting ? '正在创建…' : pendingMutation ? '等待创建结果…' : '创建任务' }}
        </button>
        <button
          v-if="pendingMutation"
          class="button button--quiet"
          type="button"
          :disabled="submitting"
          @click="recoverPending"
        >
          查询创建结果
        </button>
      </form>
    </template>
  </main>
</template>

<style scoped>
.task-create-form { max-width: 42rem; }
.task-create-form input, .task-create-form select { min-height: 2.7rem; border: 1px solid var(--line); padding: 0.55rem 0.7rem; }
.task-create-form label { margin-top: 0.65rem; font-weight: 700; }
.field-hint { margin: 0; color: var(--ink-muted); line-height: 1.5; }
.authorization-error, .task-create-receipt { margin-block: 1rem; }
.task-create-lookup-error { margin-block: 1rem; padding: 1rem; border-left: 4px solid var(--danger); background: var(--paper); }
.task-create-lookup-error h2 { margin-top: 0; }
</style>
