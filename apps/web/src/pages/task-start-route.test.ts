import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { adminReadQueryKey, adminReadSessionContext, createAdminApi, ADMIN_API_KEY } from '../core/admin-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskReadApi, taskReadQueryKey, taskReadSessionContext, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import { createTaskCompleteApi, TASK_COMPLETE_API_KEY } from '../core/task-complete-api';
import { createTaskCancelApi, TASK_CANCEL_API_KEY } from '../core/task-cancel-api';
import { createTaskReopenApi, TASK_REOPEN_API_KEY } from '../core/task-reopen-api';
import { createTaskReassignApi, TASK_REASSIGN_API_KEY } from '../core/task-reassign-api';
import { createTaskStartApi, TASK_START_API_KEY } from '../core/task-start-api';
import type { ContractAdapter, HttpResponse, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

const taskId = taskDetailFixture.id;

function identity(organizationId: string, capabilities = ['task.read', 'task.start'], authzVersion = 1): SessionIdentity {
  return {
    userId: `user-${organizationId}`,
    organizationId,
    capabilities,
    scopeSummary: { organizationId, groupIds: [`group-${organizationId}`] },
    authzVersion,
    serverSessionEpoch: authzVersion,
  };
}

function userFor(value: SessionIdentity): SessionUser {
  return { id: value.userId, organizationId: value.organizationId, displayName: value.userId };
}

function todoTask(options: {
  readonly version?: number;
  readonly resourceCapability?: boolean;
  readonly transition?: boolean;
  readonly status?: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  readonly noteRequired?: boolean;
  readonly reasonRequired?: boolean;
  readonly evidenceRequired?: boolean;
} = {}) {
  const resourceCapabilities = options.resourceCapability === false ? [] : ['task.start'];
  const allowedTransitions = options.transition === false ? [] : [{
    action: 'START' as const,
    operationId: 'startTaskV2' as const,
    targetStatus: 'IN_PROGRESS' as const,
    requirements: {
      reason: options.reasonRequired ?? false,
      note: options.noteRequired ?? false,
      evidence: options.evidenceRequired ?? false,
    },
  }];
  return {
    ...taskDetailFixture,
    status: options.status ?? 'TODO',
    progress: options.status === 'IN_PROGRESS' ? 1 : 0,
    version: options.version ?? 1,
    capabilities: resourceCapabilities,
    allowedTransitions,
  };
}

function completableTask(options: {
  readonly version?: number;
  readonly resourceCapability?: boolean;
  readonly transition?: boolean;
  readonly status?: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  readonly completionMode?: 'MANUAL_ACTION' | 'SOURCE_EVENT';
  readonly noteRequired?: boolean;
  readonly reasonRequired?: boolean;
  readonly evidenceRequired?: boolean;
} = {}) {
  const transitionAllowed = options.transition ?? options.status !== 'COMPLETED';
  const allowedTransitions = !transitionAllowed ? [] : [{
    action: 'COMPLETE' as const,
    operationId: 'completeTaskV2' as const,
    targetStatus: 'COMPLETED' as const,
    requirements: {
      reason: options.reasonRequired ?? false,
      note: options.noteRequired ?? false,
      evidence: options.evidenceRequired ?? false,
    },
  }];
  return {
    ...taskDetailFixture,
    status: options.status ?? 'IN_PROGRESS',
    completionMode: options.completionMode ?? 'MANUAL_ACTION',
    progress: options.status === 'COMPLETED' ? 100 : 25,
    version: options.version ?? 2,
    capabilities: options.resourceCapability === false ? [] : ['task.complete'],
    allowedTransitions,
  };
}

function cancellableTask(options: {
  readonly version?: number;
  readonly resourceCapability?: boolean;
  readonly transition?: boolean;
  readonly status?: 'TODO' | 'IN_PROGRESS' | 'CANCELLED';
  readonly reasonRequired?: boolean;
  readonly noteRequired?: boolean;
  readonly evidenceRequired?: boolean;
} = {}) {
  const transitionAllowed = options.transition ?? options.status !== 'CANCELLED';
  const allowedTransitions = !transitionAllowed ? [] : [{
    action: 'CANCEL' as const,
    operationId: 'cancelTaskV2' as const,
    targetStatus: 'CANCELLED' as const,
    requirements: {
      reason: options.reasonRequired ?? true,
      note: options.noteRequired ?? false,
      evidence: options.evidenceRequired ?? false,
    },
  }];
  return {
    ...taskDetailFixture,
    status: options.status ?? 'IN_PROGRESS',
    progress: 25,
    version: options.version ?? 2,
    capabilities: options.resourceCapability === false ? [] : ['task.cancel'],
    allowedTransitions,
  };
}

function reopenableTask(options: {
  readonly version?: number;
  readonly resourceCapability?: boolean;
  readonly transition?: boolean;
  readonly status?: 'COMPLETED' | 'CANCELLED' | 'TODO' | 'IN_PROGRESS';
} = {}) {
  const allowedTransitions = options.transition === false ? [] : [{
    action: 'REOPEN' as const,
    operationId: 'reopenTaskV2' as const,
    targetStatus: 'TODO' as const,
    requirements: { reason: true, note: false, evidence: false },
  }];
  return {
    ...taskDetailFixture,
    title: '等待重开的已完成任务',
    status: options.status ?? 'COMPLETED',
    version: options.version ?? 4,
    capabilities: options.resourceCapability === false ? [] : ['task.reopen'],
    allowedTransitions,
  };
}

function reassignableTask(options: {
  readonly version?: number;
  readonly status?: 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  readonly assignee?: { readonly visibility: 'VISIBLE'; readonly id: string; readonly label: string } | null;
  readonly resourceCapability?: boolean;
} = {}) {
  return {
    ...taskDetailFixture,
    status: options.status ?? taskDetailFixture.status,
    assignee: options.assignee ?? null,
    version: options.version ?? 1,
    capabilities: options.resourceCapability === false ? [] : ['task.reassign'],
    readonlyFields: taskDetailFixture.readonlyFields,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

function buttonWithText(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text().trim() === text);
  if (button === undefined) throw new Error(`Missing button: ${text}`);
  return button;
}

function parsedRequestBody(body: unknown): unknown {
  return typeof body === 'string' ? JSON.parse(body) as unknown : body;
}

async function mountTaskRoute(
  request: ContractAdapter['request'],
  options: { readonly capabilities?: string[] } = {},
) {
  const currentIdentity = identity('org-a', options.capabilities);
  const user = userFor(currentIdentity);
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: currentIdentity, csrfToken: 'csrf-v1' }),
    login: async () => ({ user, identity: currentIdentity, csrfToken: 'csrf-v1' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-v1' }),
    rotateCsrfV2: async () => ({ csrfToken: 'csrf-v2' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.queryClient.setDefaultOptions({ queries: { retry: false } });
  runtime.observeIdentity(currentIdentity, user);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/tasks/:taskId', component: TaskDetailRoute },
      { path: '/elsewhere', component: { template: '<div>Elsewhere</div>' } },
    ],
  });
  await router.push(`/tasks/${taskId}`);
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: {
        'session-runtime': runtime,
        [TASK_READ_API_KEY]: createTaskReadApi(runtime),
        [TASK_COMPLETE_API_KEY]: createTaskCompleteApi(runtime),
        [TASK_CANCEL_API_KEY]: createTaskCancelApi(runtime),
        [TASK_REOPEN_API_KEY]: createTaskReopenApi(runtime),
        [TASK_REASSIGN_API_KEY]: createTaskReassignApi(runtime),
        [TASK_START_API_KEY]: createTaskStartApi(runtime),
        [ADMIN_API_KEY]: createAdminApi(runtime),
      },
    },
  });
  return { wrapper, router, runtime };
}

describe('TaskDetailRoute task actions', () => {
  it('reopens an authorized task after collecting a reason and explicit confirmation', async () => {
    const reopenRequests: Array<{ etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: reopenableTask(), headers: { ETag: '"v4"' } }
          : { status: 200, data: reopenableTask({ status: 'TODO', version: 6, transition: false }), headers: { ETag: '"v6"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'reopenTaskV2') {
        reopenRequests.push(request);
        return {
          status: 200,
          data: reopenableTask({ status: 'TODO', version: 5, transition: false }),
          headers: { ETag: '"v5"', 'X-Request-ID': 'reopen-request-1' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('重开任务'));
    const reason = wrapper.find('textarea[aria-label="重开原因"]');
    expect(reason.exists()).toBe(true);
    expect(buttonWithText(wrapper, '重开任务').attributes('disabled')).toBeDefined();
    await reason.setValue('  经复核后重新处理  ');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    expect(reopenRequests).toHaveLength(0);
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('TODO'));
    await vi.waitFor(() => expect(detailReads).toBeGreaterThan(1));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(1));

    expect(reopenRequests).toHaveLength(1);
    expect(reopenRequests[0]).toMatchObject({ etag: '"v4"', idempotencyKey: expect.any(String) });
    expect(JSON.parse(reopenRequests[0]?.body as string)).toEqual({ reason: '经复核后重新处理' });
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.findAll('button').some((button) => button.text().includes('重开任务'))).toBe(false);
  });

  it.each([403, 404])('keeps stale detail hidden through a failed retry after a reopen receipt and %s', async (status) => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return {
            status: 200,
            data: { ...reopenableTask(), title: '不可继续显示的旧重开详情' },
            headers: { ETag: '"v4"' },
          };
        }
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
            title: status === 403 ? 'Task access denied' : 'Task not found',
            status,
            code: status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND',
            requestId: `reopen-read-${status}`,
            retryable: false,
          } });
        }
        if (detailReads === 3) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable',
            title: 'Task service temporarily unavailable',
            status: 503,
            code: 'DEPENDENCY_UNAVAILABLE',
            requestId: `reopen-retry-${status}`,
            retryable: true,
          } });
        }
        return {
          status: 200,
          data: {
            ...reopenableTask({ status: 'TODO', version: 7, transition: false }),
            title: '恢复后的新重开详情',
            dependencies: [],
          },
          headers: { ETag: '"v7"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({
              ...activity,
              note: activityReads === 1 ? '不可继续显示的旧重开活动' : '恢复后的新重开活动',
            })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'reopenTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'reopen-unreadable-command', operationId: 'reopenTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('不可继续显示的旧重开详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('不可继续显示的旧重开活动'));
    await wrapper.find('textarea[aria-label="重开原因"]').setValue('复核后重新开启');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询重开结果'));
    await buttonWithText(wrapper, '查询重开结果').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见'));
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.text()).toContain('重试读取最新详情');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '重开任务')).toBe(false);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(detailReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    await vi.waitFor(() => expect(wrapper.findAll('button').some((button) => button.text() === '重试读取最新详情')).toBe(true));
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '重开任务')).toBe(false);

    const activityReadsBeforeSuccess = activityReads;
    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('恢复后的新重开详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('恢复后的新重开活动'));
    expect(wrapper.text()).toContain('TODO');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开详情');
    expect(wrapper.text()).not.toContain('不可继续显示的旧重开活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '重开任务')).toBe(false);
    expect(detailReads).toBe(4);
    expect(activityReads).toBeGreaterThan(activityReadsBeforeSuccess);
    const reopenPosts = requests.filter((request) => request.operationId === 'reopenTaskV2');
    const commandStatusReads = requests.filter((request) => request.operationId === 'getCommandStatusV2');
    expect(reopenPosts).toHaveLength(1);
    expect(commandStatusReads).toHaveLength(1);
    expect(commandStatusReads[0]?.idempotencyKey).toBe(reopenPosts[0]?.idempotencyKey);
  });

  it.each([403, 404])('keeps a revoked reopen detail hidden when the pending command later succeeds (%s)', async (status) => {
    const reopenResponse = deferred<HttpResponse<unknown>>();
    let signalReopenStarted!: () => void;
    const reopenStarted = new Promise<void>((resolve) => { signalReopenStarted = resolve; });
    const requests: Array<{ operationId?: string }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return {
            status: 200,
            data: { ...reopenableTask(), title: '应隐藏的旧重开详情' },
            headers: { ETag: '"v4"' },
          };
        }
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
            title: status === 403 ? 'Task access denied' : 'Task not found',
            status,
            code: status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND',
            requestId: `reopen-pending-read-${status}`,
            retryable: false,
          } });
        }
        if (detailReads === 3) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable',
            title: 'Task service temporarily unavailable',
            status: 503,
            code: 'DEPENDENCY_UNAVAILABLE',
            requestId: `reopen-late-receipt-retry-${status}`,
            retryable: true,
          } });
        }
        return {
          status: 200,
          data: {
            ...reopenableTask({ status: 'TODO', version: 8, transition: false }),
            title: '授权恢复后的权威重开详情',
            dependencies: [],
          },
          headers: { ETag: '"v8"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({
              ...activity,
              note: activityReads === 1 ? '应隐藏的旧重开活动' : '授权恢复后的权威重开活动',
            })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'reopenTaskV2') {
        signalReopenStarted();
        return reopenResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('应隐藏的旧重开详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('应隐藏的旧重开活动'));
    await wrapper.find('textarea[aria-label="重开原因"]').setValue('复核后重新开启');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await reopenStarted;

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.invalidateQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskId, context),
      exact: true,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见'));
    expect(wrapper.text()).not.toContain('应隐藏的旧重开详情');
    expect(wrapper.text()).not.toContain('应隐藏的旧重开活动');

    reopenResponse.resolve({
      status: 200,
      data: { ...reopenableTask({ status: 'TODO', version: 5, transition: false }), title: '不得回显的重开回执详情' },
      headers: { ETag: '"v5"' },
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.text()).toContain('重试读取最新详情');
    expect(wrapper.text()).not.toContain('不得回显的重开回执详情');
    expect(wrapper.text()).not.toContain('应隐藏的旧重开详情');
    expect(wrapper.text()).not.toContain('应隐藏的旧重开活动');
    expect(wrapper.text()).not.toContain('状态TODO');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.findAll('button').some((button) => button.text() === '重开任务')).toBe(false);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('授权恢复后的权威重开详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('授权恢复后的权威重开活动'));
    expect(wrapper.text()).toContain('TODO');
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.findAll('button').some((button) => button.text() === '重开任务')).toBe(false);
    expect(detailReads).toBe(4);
    expect(requests.filter((request) => request.operationId === 'reopenTaskV2')).toHaveLength(1);
    expect(activityReads).toBeGreaterThan(1);
  });

  it('clears the reopen unreadable state after an ordinary successful detail refetch', async () => {
    const requests: Array<{ operationId?: string }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return { status: 200, data: reopenableTask(), headers: { ETag: '"v4"' } };
        }
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:forbidden',
            title: 'Task access denied',
            status: 403,
            code: 'FORBIDDEN',
            requestId: 'reopen-normal-refetch-denied',
            retryable: false,
          } });
        }
        return {
          status: 200,
          data: {
            ...reopenableTask({ status: 'TODO', version: 6, transition: false }),
            title: '普通重读恢复的 v6 详情',
          },
          headers: { ETag: '"v6"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({
              ...activity,
              note: activityReads === 1 ? '重开前活动' : '普通重读恢复后的活动',
            })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'reopenTaskV2') {
        return {
          status: 200,
          data: { ...reopenableTask({ status: 'TODO', version: 5, transition: false }), title: '重开回执' },
          headers: { ETag: '"v5"' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('等待重开的已完成任务'));
    await wrapper.find('textarea[aria-label="重开原因"]').setValue('复核后重新开启');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前身份无权访问'));
    expect(wrapper.text()).toContain('重开命令已确认');
    expect(wrapper.text()).not.toContain('等待重开的已完成任务');

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.invalidateQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskId, context),
      exact: true,
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('普通重读恢复的 v6 详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('普通重读恢复后的活动'));
    expect(wrapper.text()).not.toContain('当前身份无权访问');
    expect(wrapper.text()).toContain('重开命令已确认，任务当前状态为 TODO。');
    expect(detailReads).toBe(3);
    expect(requests.filter((request) => request.operationId === 'reopenTaskV2')).toHaveLength(1);
    expect(activityReads).toBeGreaterThan(1);
  });

  it('discards a late reopen result after the session epoch changes', async () => {
    const reopenResponse = deferred<HttpResponse<unknown>>();
    let signalReopenStarted!: () => void;
    const reopenStarted = new Promise<void>((resolve) => { signalReopenStarted = resolve; });
    let detailReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: { ...reopenableTask(), title: detailReads === 1 ? '旧会话任务详情' : '新会话任务详情' },
          headers: { ETag: '"v4"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'reopenTaskV2') {
        signalReopenStarted();
        return reopenResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧会话任务详情'));
    await wrapper.find('textarea[aria-label="重开原因"]').setValue('复核后重新开启');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await reopenStarted;

    const nextIdentity = identity('org-b', ['task.read', 'task.reopen'], 2);
    runtime.observeIdentity(nextIdentity, userFor(nextIdentity));
    await vi.waitFor(() => expect(wrapper.text()).toContain('新会话任务详情'));
    reopenResponse.resolve({
      status: 200,
      data: { ...reopenableTask({ status: 'TODO', version: 5, transition: false }), title: '旧会话重开回执' },
      headers: { ETag: '"v5"' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('新会话任务详情');
    expect(wrapper.text()).not.toContain('旧会话重开回执');
    expect(wrapper.text()).not.toContain('重开命令已确认');
  });

  it.each([
    { label: 'functional permission is missing', capabilities: ['task.read', 'task.reopen'], resourceCapability: false, transition: true, etag: '"v4"' },
    { label: 'session permission is missing', capabilities: ['task.read'], resourceCapability: true, transition: true, etag: '"v4"' },
    { label: 'server transition is absent', capabilities: ['task.read', 'task.reopen'], resourceCapability: true, transition: false, etag: '"v4"' },
    { label: 'strong ETag is absent', capabilities: ['task.read', 'task.reopen'], resourceCapability: true, transition: true, etag: undefined },
  ])('does not show or dispatch reopen when $label', async ({ capabilities, resourceCapability, transition, etag }) => {
    const reopenRequests: unknown[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: reopenableTask({ resourceCapability, transition }), headers: etag === undefined ? {} : { ETag: etag } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'reopenTaskV2') reopenRequests.push(request);
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities });

    await vi.waitFor(() => expect(wrapper.text()).toContain('等待重开的已完成任务'));
    expect(wrapper.text()).not.toContain('重开任务');
    expect(reopenRequests).toHaveLength(0);
  });

  it('requires a fresh explicit confirmation and ETag after a reopen precondition failure', async () => {
    const reopenRequests: Array<{ etag?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: reopenableTask(), headers: { ETag: '"v4"' } };
        if (detailReads === 2) return { status: 200, data: reopenableTask({ version: 5 }), headers: { ETag: '"v5"' } };
        return { status: 200, data: reopenableTask({ status: 'TODO', version: 7, transition: false }), headers: { ETag: '"v7"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'reopenTaskV2') {
        reopenRequests.push(request);
        if (reopenRequests.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', requestId: 'reopen-412', retryable: false,
          } });
        }
        return { status: 200, data: reopenableTask({ status: 'TODO', version: 6, transition: false }), headers: { ETag: '"v6"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('重开任务'));
    await wrapper.find('textarea[aria-label="重开原因"]').setValue('复核通过');
    await buttonWithText(wrapper, '重开任务').trigger('click');
    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('请检查最新状态后再确认重开'));
    expect(reopenRequests).toHaveLength(1);
    expect(reopenRequests[0]?.etag).toBe('"v4"');

    await buttonWithText(wrapper, '确认重开任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('TODO'));
    expect(reopenRequests).toHaveLength(2);
    expect(reopenRequests.map((request) => request.etag)).toEqual(['"v4"', '"v5"']);
    expect(reopenRequests[0]?.idempotencyKey).not.toBe(reopenRequests[1]?.idempotencyKey);
  });

  it('shows reopen only when the current identity and resource allow the signed transition', async () => {
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: reopenableTask(), headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reopen'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('重开任务'));
    expect(wrapper.text()).toContain('等待重开的已完成任务');
  });

  it('requires explicit confirmation and a reason before cancelling with the current strong ETag', async () => {
    const cancellations: Array<{ etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let activityReads = 0;
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: cancellableTask(), headers: { ETag: '"v2"' } }
          : { status: 200, data: cancellableTask({ version: 4, status: 'CANCELLED' }), headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'cancelTaskV2') {
        cancellations.push(request);
        return {
          status: 200,
          data: cancellableTask({ version: 3, status: 'CANCELLED' }),
          headers: { ETag: '"v3"' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    const reason = wrapper.find('textarea[aria-label="取消原因"]');
    expect(reason.exists()).toBe(true);
    const initialButton = buttonWithText(wrapper, '取消任务');
    expect(initialButton.attributes('disabled')).toBeDefined();
    expect(cancellations).toHaveLength(0);

    await reason.setValue('  用户申请取消  ');
    expect(buttonWithText(wrapper, '取消任务').attributes('disabled')).toBeUndefined();
    await buttonWithText(wrapper, '取消任务').trigger('click');
    expect(cancellations).toHaveLength(0);
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('CANCELLED'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(1));

    expect(cancellations).toHaveLength(1);
    expect(cancellations[0]).toMatchObject({ etag: '"v2"', idempotencyKey: expect.any(String) });
    expect(JSON.parse(cancellations[0]?.body as string)).toEqual({ reason: '用户申请取消' });
    expect(wrapper.text()).toContain('取消命令已确认');
    expect(wrapper.findAll('button').some((button) => button.text().includes('取消任务'))).toBe(false);
  });

  it('refetches authoritative detail and activity after a direct cancellation DTO', async () => {
    let detailReads = 0;
    let activityReads = 0;
    const cancellations: Array<{ etag?: string; idempotencyKey?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: cancellableTask(), headers: { ETag: '"v2"' } }
          : {
            status: 200,
            data: { ...cancellableTask({ status: 'CANCELLED', version: 4 }), title: '取消后的权威详情' },
            headers: { ETag: '"v4"' },
          };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({ ...activity, note: `活动读取 ${activityReads}` })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'cancelTaskV2') {
        cancellations.push(request);
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(activityReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('取消后的权威详情'));
    expect(wrapper.text()).toContain('CANCELLED');
    expect(wrapper.text()).toContain('活动读取 2');
    expect(cancellations).toHaveLength(1);
  });

  it.each([403, 404])('preserves the recovered cancellation receipt and hides stale data after detail %s', async (status) => {
    let detailReads = 0;
    const requests: Array<{ operationId?: string }> = [];
    const priorActivity = {
      ...taskActivityFixture,
      data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '不可继续显示的旧活动' })),
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads > 1) {
          throw new DomainApiError({ problem: {
            type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
            title: status === 403 ? 'Task access denied' : 'Task not found',
            status,
            code: status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND',
            requestId: `cancel-read-${status}`,
            retryable: false,
          } });
        }
        return {
          status: 200,
          data: { ...cancellableTask(), title: '不得继续展示的旧任务标题' },
          headers: { ETag: '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: priorActivity, headers: {} };
      if (request.operationId === 'cancelTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'cancel-read-command', operationId: 'cancelTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('不可继续显示的旧活动'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询取消结果'));
    await buttonWithText(wrapper, '查询取消结果').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消命令已确认'));
    expect(wrapper.text()).toContain('最新任务详情读取失败');
    expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见');
    expect(wrapper.text()).not.toContain('不得继续展示的旧任务标题');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('不可继续显示的旧活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '取消任务')).toBe(false);
    expect(requests.filter((request) => request.operationId === 'cancelTaskV2')).toHaveLength(1);
    expect(detailReads).toBe(2);
  });

  it.each([403, 404])('keeps detail unreadable through a transient retry after %s until new detail succeeds', async (status) => {
    let detailReads = 0;
    let activityReads = 0;
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return {
            status: 200,
            data: { ...cancellableTask(), title: '拒绝前的旧任务详情' },
            headers: { ETag: '"v2"' },
          };
        }
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
            title: status === 403 ? 'Task access denied' : 'Task not found',
            status,
            code: status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND',
            requestId: `cancel-unreadable-${status}`,
            retryable: false,
          } });
        }
        if (detailReads === 3) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable',
            title: 'Task service temporarily unavailable',
            status: 503,
            code: 'DEPENDENCY_UNAVAILABLE',
            requestId: `cancel-unreadable-retry-${status}`,
            retryable: true,
          } });
        }
        return {
          status: 200,
          data: {
            ...cancellableTask({ status: 'CANCELLED', version: 4 }),
            title: '恢复后的新任务详情',
            dependencies: [],
          },
          headers: { ETag: '"v4"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({
              ...activity,
              note: activityReads === 1 ? '拒绝前的旧活动' : '恢复后的新活动',
            })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'cancelTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'cancel-unreadable-command', operationId: 'cancelTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('拒绝前的旧任务详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('拒绝前的旧活动'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询取消结果'));
    await buttonWithText(wrapper, '查询取消结果').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见'));
    expect(wrapper.text()).toContain('取消命令已确认');
    expect(wrapper.text()).toContain('重试读取最新详情');
    expect(wrapper.text()).not.toContain('拒绝前的旧任务详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('拒绝前的旧活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '取消任务')).toBe(false);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(detailReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('重试读取最新详情'));
    expect(wrapper.text()).toContain('取消命令已确认');
    expect(wrapper.text()).not.toContain('拒绝前的旧任务详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('拒绝前的旧活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '取消任务')).toBe(false);

    const activityReadsBeforeSuccess = activityReads;
    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('恢复后的新任务详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('恢复后的新活动'));
    expect(wrapper.text()).toContain('CANCELLED');
    expect(wrapper.text()).not.toContain('拒绝前的旧任务详情');
    expect(wrapper.text()).not.toContain('拒绝前的旧活动');
    expect(wrapper.findAll('button').some((button) => button.text() === '取消任务')).toBe(false);
    expect(detailReads).toBe(4);
    expect(activityReads).toBeGreaterThan(activityReadsBeforeSuccess);
    const cancelPosts = requests.filter((request) => request.operationId === 'cancelTaskV2');
    const commandStatusReads = requests.filter((request) => request.operationId === 'getCommandStatusV2');
    expect(cancelPosts).toHaveLength(1);
    expect(commandStatusReads).toHaveLength(1);
    expect(commandStatusReads[0]?.idempotencyKey).toBe(cancelPosts[0]?.idempotencyKey);
  });

  it.each([403, 404])('does not restore old detail when a manual cancellation reread returns %s', async (status) => {
    let detailReads = 0;
    const requests: Array<{ operationId?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task temporarily unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: 'cancel-read-retry-503', retryable: true,
          } });
        }
        if (detailReads === 3) {
          throw new DomainApiError({ problem: {
            type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
            title: status === 403 ? 'Task access denied' : 'Task not found',
            status,
            code: status === 403 ? 'FORBIDDEN' : 'RESOURCE_NOT_FOUND',
            requestId: `cancel-retry-${status}`,
            retryable: false,
          } });
        }
        return detailReads === 1
          ? { status: 200, data: { ...cancellableTask(), title: '旧任务标题' }, headers: { ETag: '"v2"' } }
          : { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 3 }), headers: { ETag: '"v3"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        return {
          status: 200,
          data: {
            ...taskActivityFixture,
            data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '旧任务活动' })),
          },
          headers: {},
        };
      }
      if (request.operationId === 'cancelTaskV2') {
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    expect(detailReads).toBe(2);
    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见'));
    expect(wrapper.text()).not.toContain('旧任务标题');
    expect(wrapper.text()).not.toContain('旧任务活动');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.findAll('button').some((button) => button.text() === '取消任务')).toBe(false);
    expect(requests.filter((request) => request.operationId === 'cancelTaskV2')).toHaveLength(1);
  });

  it('invalidates a cancellation confirmation when the detail ETag changes', async () => {
    let detailReads = 0;
    const cancellations: Array<{ etag?: string; idempotencyKey?: string }> = [];
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: cancellableTask({ version: 2 }), headers: { ETag: '"v2"' } };
        if (detailReads === 2) return { status: 200, data: cancellableTask({ version: 3 }), headers: { ETag: '"v3"' } };
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 5 }), headers: { ETag: '"v5"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') {
        cancellations.push(request);
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    expect(cancellations).toHaveLength(0);

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.invalidateQueries({ queryKey: taskReadQueryKey('tasks:detail', taskId, context), exact: true });
    await vi.waitFor(() => expect(buttonWithText(wrapper, '取消任务').exists()).toBe(true));
    expect(cancellations).toHaveLength(0);

    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('CANCELLED'));
    expect(cancellations).toHaveLength(1);
    expect(cancellations[0]?.etag).toBe('"v3"');
  });

  it.each([
    { label: 'missing functional permission', capabilities: ['task.read'], task: cancellableTask(), etag: '"v2"' },
    { label: 'missing resource capability', capabilities: ['task.read', 'task.cancel'], task: cancellableTask({ resourceCapability: false }), etag: '"v2"' },
    { label: 'missing allowed transition', capabilities: ['task.read', 'task.cancel'], task: cancellableTask({ transition: false }), etag: '"v2"' },
    { label: 'missing ETag', capabilities: ['task.read', 'task.cancel'], task: cancellableTask(), etag: undefined },
    { label: 'missing strong ETag', capabilities: ['task.read', 'task.cancel'], task: cancellableTask(), etag: 'W/"v2"' },
    { label: 'unsupported transition input', capabilities: ['task.read', 'task.cancel'], task: cancellableTask({ evidenceRequired: true }), etag: '"v2"' },
    { label: 'unsupported transition note', capabilities: ['task.read', 'task.cancel'], task: cancellableTask({ noteRequired: true }), etag: '"v2"' },
  ])('does not expose cancellation when $label', async ({ capabilities, task, etag }) => {
    const requests: string[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request.operationId ?? '');
      if (request.operationId === 'getTaskV2') return { status: 200, data: task, headers: etag === undefined ? {} : { ETag: etag } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities });

    await vi.waitFor(() => expect(wrapper.text()).toContain(task.title));
    expect(wrapper.findAll('button').some((button) => button.text().includes('取消任务'))).toBe(false);
    expect(requests).not.toContain('cancelTaskV2');
  });

  it.each([409, 412])('refreshes after a %s and waits for explicit confirmation with the refreshed ETag', async (conflictStatus) => {
    const cancellations: Array<{ etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: cancellableTask({
            version: detailReads === 1 ? 2 : detailReads === 2 ? 3 : 5,
            status: detailReads > 2 ? 'CANCELLED' : 'IN_PROGRESS',
          }),
          headers: { ETag: detailReads === 1 ? '"v2"' : detailReads === 2 ? '"v3"' : '"v5"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') {
        cancellations.push(request);
        if (cancellations.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: conflictStatus,
            code: conflictStatus === 412 ? 'PRECONDITION_FAILED' : 'STATE_CONFLICT', requestId: `cancel-${conflictStatus}`, retryable: false,
          } });
        }
        return { status: 200, data: cancellableTask({ version: 4, status: 'CANCELLED' }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('任务重复');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    expect(cancellations).toHaveLength(0);
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认取消任务'));
    expect(cancellations).toHaveLength(1);
    expect(detailReads).toBe(2);

    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('CANCELLED'));
    expect(cancellations).toHaveLength(2);
    expect(cancellations.map((request) => request.etag)).toEqual(['"v2"', '"v3"']);
    expect(cancellations.map((request) => JSON.parse(request.body as string))).toEqual([
      { reason: '任务重复' }, { reason: '任务重复' },
    ]);
    expect(cancellations[0]?.idempotencyKey).not.toBe(cancellations[1]?.idempotencyKey);
  });

  it('does not resubmit after a conflict refresh failure and requires confirmation after retry', async () => {
    const cancellations: Array<{ etag?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task service unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: 'cancel-detail-503', retryable: true,
          } });
        }
        if (detailReads > 3) {
          return { status: 200, data: cancellableTask({ version: 5, status: 'CANCELLED' }), headers: { ETag: '"v5"' } };
        }
        return {
          status: 200,
          data: cancellableTask({ version: detailReads === 1 ? 2 : 3 }),
          headers: { ETag: detailReads === 1 ? '"v2"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') {
        cancellations.push(request);
        if (cancellations.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: 409,
            code: 'STATE_CONFLICT', requestId: 'cancel-409', retryable: false,
          } });
        }
        return { status: 200, data: cancellableTask({ version: 4, status: 'CANCELLED' }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('任务重复');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    expect(cancellations).toHaveLength(1);
    expect(wrapper.findAll('button').some((button) => button.text().includes('确认取消任务'))).toBe(false);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认取消任务'));
    expect(cancellations).toHaveLength(1);
    expect((wrapper.find('textarea[aria-label="取消原因"]').element as HTMLTextAreaElement).value).toBe('任务重复');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('CANCELLED'));
    expect(cancellations).toHaveLength(2);
    expect(cancellations.map((request) => request.etag)).toEqual(['"v2"', '"v3"']);
    expect(cancellations[0]?.idempotencyKey).not.toBe(cancellations[1]?.idempotencyKey);
  });

  it('recovers an accepted cancellation by querying the original key without a second POST', async () => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: cancellableTask(), headers: { ETag: '"v2"' } }
          : { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'cancel-command', operationId: 'cancelTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询取消结果'));
    const originalCommandKey = requests.find((request) => request.operationId === 'cancelTaskV2')?.idempotencyKey;
    await buttonWithText(wrapper, '查询取消结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('取消命令已确认'));

    expect(requests.filter((request) => request.operationId === 'cancelTaskV2')).toHaveLength(1);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.idempotencyKey).toBe(originalCommandKey);
    expect(wrapper.text()).toContain('CANCELLED');
    expect(wrapper.findAll('button').some((button) => button.text().includes('取消任务'))).toBe(false);
    expect(detailReads).toBe(2);
  });

  it('refreshes activity after cancellation and ignores an earlier activity response', async () => {
    const firstActivityRead = deferred<HttpResponse<unknown>>();
    let activityReads = 0;
    const beforeCancel = {
      ...taskActivityFixture,
      data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '取消前活动' })),
    };
    const afterCancel = {
      ...taskActivityFixture,
      data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '取消后活动' })),
    };
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: cancellableTask(), headers: { ETag: '"v2"' } }
          : { status: 200, data: cancellableTask({ version: 3, status: 'CANCELLED' }), headers: { ETag: '"v3"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return activityReads === 1
          ? firstActivityRead.promise
          : { status: 200, data: afterCancel, headers: {} };
      }
      if (request.operationId === 'cancelTaskV2') {
        return { status: 200, data: cancellableTask({ version: 3, status: 'CANCELLED' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    await vi.waitFor(() => expect(activityReads).toBe(1));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(activityReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('取消后活动'));

    firstActivityRead.resolve({ status: 200, data: beforeCancel, headers: {} });
    await flushPromises();
    expect(wrapper.text()).toContain('取消后活动');
    expect(wrapper.text()).not.toContain('取消前活动');
    expect(wrapper.text()).toContain('CANCELLED');
  });

  it('keeps the server cancellation DTO and ETag when an older detail read finishes later', async () => {
    const olderDetail = deferred<HttpResponse<unknown>>();
    let detailReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: cancellableTask(), headers: { ETag: '"v2"' } };
        if (detailReads === 2) return olderDetail.promise;
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') {
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    const detailKey = taskReadQueryKey('tasks:detail', taskId, context);
    const inFlightRead = runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await vi.waitFor(() => expect(detailReads).toBe(2));

    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('CANCELLED'));
    olderDetail.resolve({ status: 200, data: cancellableTask({ version: 3 }), headers: { ETag: '"v3"' } });
    await inFlightRead;
    await flushPromises();

    expect(wrapper.text()).toContain('CANCELLED');
    expect(wrapper.findAll('button').some((button) => button.text().includes('取消任务'))).toBe(false);
    expect(runtime.queryClient.getQueryData(detailKey)).toMatchObject({
      data: { task: { status: 'CANCELLED', version: 4 }, etag: '"v4"' },
    });
  });

  it('keeps the latest readable detail visible while cancelling an older in-flight detail read', async () => {
    const olderDetail = deferred<HttpResponse<unknown>>();
    const afterCancelDetail = deferred<HttpResponse<unknown>>();
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: { ...cancellableTask(), title: '初始详情 v1' }, headers: { ETag: '"v1"' } };
        if (detailReads === 2) return { status: 200, data: { ...cancellableTask({ version: 3 }), title: '最新详情 v3' }, headers: { ETag: '"v3"' } };
        if (detailReads === 3) return olderDetail.promise;
        return afterCancelDetail.promise;
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'cancelTaskV2') {
        return { status: 200, data: cancellableTask({ status: 'CANCELLED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('取消任务'));
    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    const detailKey = taskReadQueryKey('tasks:detail', taskId, context);
    await runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新详情 v3'));

    const inFlightRead = runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await vi.waitFor(() => expect(detailReads).toBe(3));
    const activityReadsBeforeCancel = activityReads;
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('重复任务');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBe(4));
    expect(wrapper.text()).toContain('取消命令已确认');
    expect(wrapper.text()).toContain('CANCELLED');
    expect(wrapper.text()).not.toContain('连接中断');
    expect(runtime.queryClient.getQueryData(detailKey)).toMatchObject({
      data: { task: { status: 'CANCELLED', version: 4 }, etag: '"v4"' },
    });

    afterCancelDetail.resolve({
      status: 200,
      data: { ...cancellableTask({ status: 'CANCELLED', version: 5 }), title: '取消后权威详情 v5' },
      headers: { ETag: '"v5"' },
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('取消后权威详情 v5'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(activityReadsBeforeCancel));
    olderDetail.resolve({ status: 200, data: { ...cancellableTask({ version: 2 }), title: '迟到的旧详情 v2' }, headers: { ETag: '"v2"' } });
    await inFlightRead;
    await flushPromises();

    expect(wrapper.text()).toContain('取消后权威详情 v5');
    expect(wrapper.text()).not.toContain('迟到的旧详情 v2');
    expect(wrapper.text()).toContain('CANCELLED');
    expect(runtime.queryClient.getQueryData(detailKey)).toMatchObject({
      data: { task: { status: 'CANCELLED', version: 5 }, etag: '"v5"' },
    });
  });

  it('discards a late cancellation result and reason when the session epoch changes', async () => {
    const cancelResponse = deferred<HttpResponse<unknown>>();
    let signalCancelStarted!: () => void;
    const cancelStarted = new Promise<void>((resolve) => { signalCancelStarted = resolve; });
    let detailReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const data = detailReads === 1
          ? { ...cancellableTask(), title: '旧会话任务' }
          : { ...cancellableTask({ version: 3 }), title: '新会话任务' };
        return { status: 200, data, headers: { ETag: detailReads === 1 ? '"v2"' : '"v3"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'cancelTaskV2') {
        signalCancelStarted();
        return cancelResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.cancel'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧会话任务'));
    await wrapper.find('textarea[aria-label="取消原因"]').setValue('旧账号提交');
    await buttonWithText(wrapper, '取消任务').trigger('click');
    await buttonWithText(wrapper, '确认取消任务').trigger('click');
    await cancelStarted;

    const nextIdentity = identity('org-b', ['task.read', 'task.cancel'], 2);
    runtime.observeIdentity(nextIdentity, userFor(nextIdentity));
    await vi.waitFor(() => expect(wrapper.text()).toContain('新会话任务'));
    cancelResponse.resolve({
      status: 200,
      data: cancellableTask({ status: 'CANCELLED', version: 4 }),
      headers: { ETag: '"v4"' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('新会话任务');
    expect(wrapper.text()).not.toContain('取消命令已确认');
    expect((wrapper.find('textarea[aria-label="取消原因"]').element as HTMLTextAreaElement).value).toBe('');
  });

  it('starts an authorized TODO task once with its ETag and shows the server status', async () => {
    const requests: Array<{ operationId?: string; etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: todoTask(), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'startTaskV2') {
        return {
          status: 200,
          data: todoTask({ version: 2, status: 'IN_PROGRESS' }),
          headers: { ETag: '"v2"', 'X-Request-ID': 'start-request' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    const startButton = buttonWithText(wrapper, '开始任务');
    await startButton.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(startButton.attributes('aria-label')).toBeUndefined();

    const starts = requests.filter((request) => request.operationId === 'startTaskV2');
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ etag: '"v1"', idempotencyKey: expect.any(String) });
    expect(activityReads).toBe(2);
  });

  it('recovers an accepted start by querying the original command key and never reposts it', async () => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        return {
          status: 200,
          data: todoTask({ status: requests.some((item) => item.operationId === 'getCommandStatusV2') ? 'COMPLETED' : 'TODO' }),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'command-accepted', operationId: 'startTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询开始结果'));
    const recoveryButton = buttonWithText(wrapper, '查询开始结果');
    expect(recoveryButton.attributes('aria-label')).toBeUndefined();
    await recoveryButton.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('COMPLETED'));
    expect(wrapper.text()).toContain('开始命令已确认，任务当前状态为 COMPLETED。');
    expect(wrapper.text()).not.toContain('查询开始结果');

    const start = requests.find((request) => request.operationId === 'startTaskV2');
    const status = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(requests.filter((request) => request.operationId === 'startTaskV2')).toHaveLength(1);
    expect(status?.idempotencyKey).toBe(start?.idempotencyKey);
    expect(requests.some((request) => request.operationId === 'getTaskV2')).toBe(true);
  });

  it('collects a note when the transition requires one before dispatching startTaskV2', async () => {
    let startRequest: { body?: unknown } | undefined;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: todoTask({ noteRequired: true }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') {
        startRequest = request;
        return {
          status: 200,
          data: todoTask({ version: 2, status: 'IN_PROGRESS' }),
          headers: { ETag: '"v2"' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('textarea[aria-label="开始说明"]').exists()).toBe(true));
    const button = buttonWithText(wrapper, '开始任务');
    expect(button.attributes('disabled')).toBeDefined();
    expect(startRequest).toBeUndefined();
    await wrapper.get('textarea[aria-label="开始说明"]').setValue('已核对前置条件');
    expect(button.attributes('disabled')).toBeUndefined();
    await button.trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(JSON.parse(startRequest?.body as string)).toEqual({ note: '已核对前置条件' });
  });

  it.each([
    { label: 'missing functional permission', capabilities: ['task.read'], resourceCapability: true, transition: true, status: 'TODO' as const, etag: true },
    { label: 'missing resource capability', capabilities: ['task.read', 'task.start'], resourceCapability: false, transition: true, status: 'TODO' as const, etag: true },
    { label: 'transition is not allowed', capabilities: ['task.read', 'task.start'], resourceCapability: true, transition: false, status: 'TODO' as const, etag: true },
    { label: 'transition requires an unsupported reason', capabilities: ['task.read', 'task.start'], resourceCapability: true, transition: true, status: 'TODO' as const, etag: true, reasonRequired: true },
    { label: 'task is no longer TODO', capabilities: ['task.read', 'task.start'], resourceCapability: true, transition: true, status: 'IN_PROGRESS' as const, etag: true },
    { label: 'detail has no ETag', capabilities: ['task.read', 'task.start'], resourceCapability: true, transition: true, status: 'TODO' as const, etag: false },
  ])('does not show or dispatch start when $label', async ({ capabilities, resourceCapability, transition, status, etag, reasonRequired }) => {
    const starts: unknown[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return {
          status: 200,
          data: todoTask({
            resourceCapability,
            transition,
            status,
            ...(reasonRequired === undefined ? {} : { reasonRequired }),
          }),
          headers: etag ? { ETag: '"v1"' } : {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') starts.push(request);
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    expect(wrapper.findAll('button').some((button) => button.text().includes('开始任务'))).toBe(false);
    expect(starts).toHaveLength(0);
  });

  it.each([409, 412])('refreshes after a %i and waits for explicit confirmation before using the new ETag', async (conflictStatus) => {
    const starts: Array<{ etag?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: todoTask({ version: detailReads === 1 ? 1 : 2 }),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') {
        starts.push(request);
        if (starts.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: conflictStatus,
            code: conflictStatus === 412 ? 'PRECONDITION_FAILED' : 'STATE_CONFLICT', requestId: `request-${conflictStatus}`, retryable: false,
          } });
        }
        return {
          status: 200,
          data: todoTask({ version: 3, status: 'IN_PROGRESS' }),
          headers: { ETag: '"v3"' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认开始任务'));
    expect(starts).toHaveLength(1);
    expect(detailReads).toBe(2);

    await buttonWithText(wrapper, '确认开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(starts.map((request) => request.etag)).toEqual(['"v1"', '"v2"']);
    expect(starts[0]?.idempotencyKey).not.toBe(starts[1]?.idempotencyKey);
  });

  it('keeps the successful command receipt visible when recovery hydration and the detail refresh fail', async () => {
    let detailReads = 0;
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads > 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task service unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: `detail-${detailReads}`, retryable: true,
          } });
        }
        return { status: 200, data: todoTask(), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'command-hydration-failed', operationId: 'startTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询开始结果'));
    await buttonWithText(wrapper, '查询开始结果').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始命令已确认'));
    expect(wrapper.text()).toContain('任务详情暂时无法读取');
    expect(wrapper.text()).not.toContain('查询开始结果');
    expect(requests.filter((request) => request.operationId === 'startTaskV2')).toHaveLength(1);
  });

  it('lets a successful same-page refetch restore explicit confirmation after a failed conflict refresh', async () => {
    let detailReads = 0;
    const starts: Array<{ etag?: string; idempotencyKey?: string }> = [];
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task service unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: 'conflict-refresh', retryable: true,
          } });
        }
        return {
          status: 200,
          data: todoTask({ version: detailReads > 2 ? 2 : 1 }),
          headers: { ETag: detailReads > 2 ? '"v2"' : '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') {
        starts.push(request);
        if (starts.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: 412,
            code: 'PRECONDITION_FAILED', requestId: 'start-conflict', retryable: false,
          } });
        }
        return { status: 200, data: todoTask({ version: 3, status: 'IN_PROGRESS' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    expect(buttonWithText(wrapper, '重试读取最新详情').exists()).toBe(true);
    expect(starts).toHaveLength(1);

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.refetchQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskId, context),
      exact: true,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认开始任务'));
    expect(wrapper.text()).not.toContain('最新任务详情读取失败');
    expect(starts).toHaveLength(1);

    await buttonWithText(wrapper, '确认开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(starts.map((request) => request.etag)).toEqual(['"v1"', '"v2"']);
    expect(starts[0]?.idempotencyKey).not.toBe(starts[1]?.idempotencyKey);
  });

  it('provides a retry button after a failed conflict refresh without dispatching another start', async () => {
    let detailReads = 0;
    const starts: Array<{ etag?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task service unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: 'first-refresh', retryable: true,
          } });
        }
        return {
          status: 200,
          data: todoTask({ version: detailReads > 2 ? 2 : 1 }),
          headers: { ETag: detailReads > 2 ? '"v2"' : '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') {
        starts.push(request);
        if (starts.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: 409,
            code: 'STATE_CONFLICT', requestId: 'retry-conflict', retryable: false,
          } });
        }
        return { status: 200, data: todoTask({ version: 3, status: 'IN_PROGRESS' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认开始任务'));
    expect(starts).toHaveLength(1);
    await buttonWithText(wrapper, '确认开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(starts.map((request) => request.etag)).toEqual(['"v1"', '"v2"']);
  });

  it('ignores a pre-start detail response that arrives after the authoritative start response', async () => {
    const lateDetail = deferred<HttpResponse<unknown>>();
    let detailReads = 0;
    let signalLateReadStarted!: () => void;
    const lateReadStarted = new Promise<void>((resolve) => { signalLateReadStarted = resolve; });
    let activityReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          signalLateReadStarted();
          return lateDetail.promise;
        }
        return { status: 200, data: todoTask({ version: 1 }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'startTaskV2') {
        return { status: 200, data: todoTask({ version: 2, status: 'IN_PROGRESS' }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(0));
    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    const lateRead = runtime.queryClient.invalidateQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskId, context),
      exact: true,
    });
    await lateReadStarted;
    await flushPromises();
    const activityReadsBeforeStart = activityReads;
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(activityReads).toBeGreaterThan(activityReadsBeforeStart);

    lateDetail.resolve({ status: 200, data: todoTask({ version: 1 }), headers: { ETag: '"v1"' } });
    await lateRead;
    await flushPromises();

    expect(wrapper.text()).toContain('IN_PROGRESS');
    expect(wrapper.findAll('button').some((button) => button.text().includes('开始任务'))).toBe(false);
  });

  it('keeps the newer displayed detail when a confirmed start cancels an older in-flight read', async () => {
    const startResponse = deferred<HttpResponse<unknown>>();
    const olderDetailResponse = deferred<HttpResponse<unknown>>();
    let detailReads = 0;
    let signalStartRequestStarted!: () => void;
    let signalOlderReadStarted!: () => void;
    const startRequestStarted = new Promise<void>((resolve) => { signalStartRequestStarted = resolve; });
    const olderReadStarted = new Promise<void>((resolve) => { signalOlderReadStarted = resolve; });
    let activityReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: todoTask({ version: 1 }), headers: { ETag: '"v1"' } };
        if (detailReads === 2) {
          return {
            status: 200,
            data: { ...todoTask({ version: 3, status: 'COMPLETED' }), title: 'Completed task v3' },
            headers: { ETag: '"v3"' },
          };
        }
        if (detailReads === 3) {
          signalOlderReadStarted();
          return olderDetailResponse.promise;
        }
        throw new Error(`Unexpected task detail read: ${detailReads}`);
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'startTaskV2') {
        signalStartRequestStarted();
        return startResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(0));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await startRequestStarted;

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    const detailKey = taskReadQueryKey('tasks:detail', taskId, context);
    const newerRead = runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await newerRead;
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Completed task v3');
      expect(wrapper.text()).toContain('COMPLETED');
    });

    const activityReadsBeforeStartConfirmation = activityReads;
    const olderRead = runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await olderReadStarted;
    startResponse.resolve({
      status: 200,
      data: todoTask({ version: 2, status: 'IN_PROGRESS' }),
      headers: { ETag: '"v2"' },
    });
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(activityReadsBeforeStartConfirmation));

    expect(wrapper.text()).toContain('开始命令已确认，任务当前状态为 COMPLETED。');
    expect(wrapper.text()).toContain('Completed task v3');
    expect(wrapper.text()).toContain('COMPLETED');
    expect(wrapper.text()).not.toContain('任务服务暂时不可用');
    expect(wrapper.findAll('button').some((button) => button.text().includes('开始任务'))).toBe(false);

    const cachedDetail = runtime.queryClient.getQueryData(detailKey) as {
      readonly data: { readonly task: { readonly version: number }; readonly etag?: string };
    } | undefined;
    expect(cachedDetail?.data.task.version).toBe(3);
    expect(cachedDetail?.data.etag).toBe('"v3"');

    await olderRead;
    olderDetailResponse.resolve({ status: 200, data: todoTask({ version: 1 }), headers: { ETag: '"v1"' } });
    await flushPromises();
    expect(wrapper.text()).toContain('Completed task v3');
    expect(wrapper.text()).toContain('COMPLETED');
    expect(runtime.queryClient.getQueryData(detailKey)).toMatchObject({ data: { task: { version: 3 }, etag: '"v3"' } });
    expect(wrapper.findAll('button').some((button) => button.text().includes('开始任务'))).toBe(false);
  });

  it('discards a late start response after the session epoch changes', async () => {
    const startResponse = deferred<HttpResponse<unknown>>();
    let startRequestStarted!: () => void;
    const started = new Promise<void>((resolve) => { startRequestStarted = resolve; });
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: todoTask(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'startTaskV2') {
        startRequestStarted();
        return startResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('开始任务'));
    await buttonWithText(wrapper, '开始任务').trigger('click');
    await started;
    runtime.observeIdentity(identity('org-b', ['task.read', 'task.start'], 2));
    startResponse.resolve({
      status: 200,
      data: { ...todoTask({ version: 2, status: 'IN_PROGRESS' }), title: 'stale session task' },
      headers: { ETag: '"v2"' },
    });
    await flushPromises();

    expect(wrapper.text()).not.toContain('stale session task');
    expect(wrapper.text()).not.toContain('任务状态已更新为 IN_PROGRESS');
  });

  it('completes an authorized task once with its ETag and renders the server COMPLETED result', async () => {
    const requests: Array<{ operationId?: string; etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'completeTaskV2') {
        return {
          status: 200,
          data: completableTask({ version: 3, status: 'COMPLETED' }),
          headers: { ETag: '"v3"', 'X-Request-ID': 'complete-request' },
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(0));
    expect(wrapper.find('textarea[aria-label="完成说明"]').exists()).toBe(true);
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('COMPLETED');
      expect(wrapper.text()).toContain('完成命令已确认，任务当前状态为 COMPLETED。');
    });

    const completions = requests.filter((request) => request.operationId === 'completeTaskV2');
    expect(completions).toHaveLength(1);
    expect(completions[0]).toMatchObject({ etag: '"v2"', idempotencyKey: expect.any(String) });
    expect(JSON.parse(completions[0]?.body as string)).toEqual({});
    expect(activityReads).toBe(2);
    expect(wrapper.findAll('button').some((button) => button.text().includes('完成任务'))).toBe(false);
  });

  it.each([
    { label: 'missing functional permission', capabilities: ['task.read'], task: {}, etag: true },
    { label: 'missing resource capability', capabilities: ['task.read', 'task.complete'], task: { resourceCapability: false }, etag: true },
    { label: 'missing allowed transition', capabilities: ['task.read', 'task.complete'], task: { transition: false }, etag: true },
    { label: 'source event completion mode', capabilities: ['task.read', 'task.complete'], task: { completionMode: 'SOURCE_EVENT' as const }, etag: true },
    { label: 'unsupported reason requirement', capabilities: ['task.read', 'task.complete'], task: { reasonRequired: true }, etag: true },
    { label: 'unsupported evidence requirement', capabilities: ['task.read', 'task.complete'], task: { evidenceRequired: true }, etag: true },
    { label: 'missing strong ETag', capabilities: ['task.read', 'task.complete'], task: {}, etag: false },
  ])('does not show or dispatch completion when $label', async ({ capabilities, task, etag }) => {
    const completions: unknown[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return {
          status: 200,
          data: completableTask(task),
          headers: etag ? { ETag: '"v2"' } : {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') completions.push(request);
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    expect(wrapper.findAll('button').some((button) => button.text().includes('完成任务'))).toBe(false);
    expect(completions).toHaveLength(0);
  });

  it('collects the transition note from the contract and trims it before the single POST', async () => {
    const completionRequests: Array<{ etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: completableTask({ noteRequired: true }), headers: { ETag: '"v2"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') {
        completionRequests.push(request);
        return { status: 200, data: completableTask({ version: 3, status: 'COMPLETED' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    const button = buttonWithText(wrapper, '完成任务');
    expect(button.attributes('disabled')).toBeDefined();
    expect(completionRequests).toHaveLength(0);
    await wrapper.find('textarea[aria-label="完成说明"]').setValue('  已完成验收  ');
    expect(button.attributes('disabled')).toBeUndefined();
    await button.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('完成命令已确认'));

    expect(completionRequests).toHaveLength(1);
    expect(completionRequests[0]).toMatchObject({ etag: '"v2"', idempotencyKey: expect.any(String) });
    expect(JSON.parse(completionRequests[0]?.body as string)).toEqual({ note: '已完成验收' });
  });

  it('accepts an optional completion note and normalizes it before the POST', async () => {
    const completions: Array<{ body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') {
        completions.push(request);
        return { status: 200, data: completableTask({ version: 3, status: 'COMPLETED' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    const note = wrapper.find('textarea[aria-label="完成说明"]');
    expect(note.exists()).toBe(true);
    expect(note.attributes('required')).toBeUndefined();
    await note.setValue('  可选说明  ');
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('完成命令已确认'));

    expect(completions).toHaveLength(1);
    expect(JSON.parse(completions[0]?.body as string)).toEqual({ note: '可选说明' });
  });

  it.each([409, 412])('requires fresh detail and an explicit new-key confirmation after completion %i', async (conflictStatus) => {
    const completions: Array<{ etag?: string; idempotencyKey?: string; body?: unknown }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: completableTask({ version: detailReads === 1 ? 2 : 3, noteRequired: true }),
          headers: { ETag: detailReads === 1 ? '"v2"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') {
        completions.push(request);
        if (completions.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: conflictStatus,
            code: conflictStatus === 412 ? 'PRECONDITION_FAILED' : 'STATE_CONFLICT',
            requestId: `complete-${conflictStatus}`, retryable: false,
          } });
        }
        return { status: 200, data: completableTask({ version: 4, status: 'COMPLETED' }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await wrapper.find('textarea[aria-label="完成说明"]').setValue('核验完成');
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认完成任务'));
    expect(completions).toHaveLength(1);
    expect(detailReads).toBe(2);

    await buttonWithText(wrapper, '确认完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('COMPLETED'));
    expect(completions.map((request) => request.etag)).toEqual(['"v2"', '"v3"']);
    expect(completions.map((request) => JSON.parse(request.body as string))).toEqual([
      { note: '核验完成' }, { note: '核验完成' },
    ]);
    expect(completions[0]?.idempotencyKey).not.toBe(completions[1]?.idempotencyKey);
  });

  it('keeps the completion receipt and waits for a retry when conflict detail refresh fails', async () => {
    const completions: Array<{ etag?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Task service unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', requestId: 'complete-detail-503', retryable: true,
          } });
        }
        return {
          status: 200,
          data: completableTask({ version: detailReads === 1 ? 2 : 3 }),
          headers: { ETag: detailReads === 1 ? '"v2"' : '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') {
        completions.push(request);
        if (completions.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:version-conflict', title: 'Task state conflict', status: 412,
            code: 'PRECONDITION_FAILED', requestId: 'complete-412', retryable: false,
          } });
        }
        return { status: 200, data: completableTask({ version: 4, status: 'COMPLETED' }), headers: { ETag: '"v4"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('最新任务详情读取失败'));
    expect(wrapper.text()).toContain(taskDetailFixture.title);
    expect(wrapper.findAll('button').some((button) => button.text().includes('确认完成任务'))).toBe(false);
    expect(completions).toHaveLength(1);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认完成任务'));
    expect(completions).toHaveLength(1);
    await buttonWithText(wrapper, '确认完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('COMPLETED'));
    expect(completions.map((request) => request.etag)).toEqual(['"v2"', '"v3"']);
    expect(completions[0]?.idempotencyKey).not.toBe(completions[1]?.idempotencyKey);
  });

  it('recovers an accepted completion by the original command key without another POST', async () => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return detailReads === 1
          ? { status: 200, data: completableTask(), headers: { ETag: '"v2"' } }
          : { status: 200, data: completableTask({ status: 'COMPLETED', version: 4 }), headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'complete-command', operationId: 'completeTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询完成结果'));
    const posted = requests.find((request) => request.operationId === 'completeTaskV2');
    expect(posted?.idempotencyKey).toEqual(expect.any(String));

    await buttonWithText(wrapper, '查询完成结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('COMPLETED'));
    expect(requests.filter((request) => request.operationId === 'completeTaskV2')).toHaveLength(1);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.idempotencyKey).toBe(posted?.idempotencyKey);
  });

  it.each([403, 404, 503])('keeps a recovered completion terminal when its detail reread returns %i', async (status) => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
        if (status === 503 && detailReads === 4) {
          return { status: 200, data: completableTask({ status: 'COMPLETED', version: 4 }), headers: { ETag: '"v4"' } };
        }
        const code = status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : 'DEPENDENCY_UNAVAILABLE';
        throw new DomainApiError({ problem: {
          type: `urn:autoflow:problem:${code.toLowerCase().replaceAll('_', '-')}`,
          title: `Task detail ${status}`,
          status,
          code,
          requestId: `complete-detail-${status}`,
          retryable: status === 503,
        } });
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'complete-command', operationId: 'completeTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询完成结果'));
    const originalCommandKey = requests.find((request) => request.operationId === 'completeTaskV2')?.idempotencyKey;
    await buttonWithText(wrapper, '查询完成结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('完成命令已确认'));

    expect(requests.filter((request) => request.operationId === 'completeTaskV2')).toHaveLength(1);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.idempotencyKey).toBe(originalCommandKey);
    expect(wrapper.findAll('button').some((button) => button.text().includes('完成任务'))).toBe(false);
    if (status === 403) expect(wrapper.text()).toContain('当前身份无权访问');
    if (status === 404) expect(wrapper.text()).toContain('任务不可见');
    if (status === 503) {
      expect(wrapper.text()).toContain('任务服务暂时不可用');
      await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
      await vi.waitFor(() => expect(wrapper.text()).toContain('COMPLETED'));
      expect(wrapper.text()).toContain('完成命令已确认，任务当前状态为 COMPLETED。');
      expect(wrapper.findAll('button').some((button) => button.text().includes('完成任务'))).toBe(false);
    }
    expect(detailReads).toBeGreaterThanOrEqual(3);
  });

  it('starts a fresh activity read after completion and discards the pre-completion response', async () => {
    const firstActivityRead = deferred<HttpResponse<unknown>>();
    let activityReads = 0;
    const beforeCompletion = {
      ...taskActivityFixture,
      data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '完成前活动' })),
    };
    const afterCompletion = {
      ...taskActivityFixture,
      data: taskActivityFixture.data.map((activity) => ({ ...activity, note: '完成后活动' })),
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return activityReads === 1
          ? firstActivityRead.promise
          : { status: 200, data: afterCompletion, headers: {} };
      }
      if (request.operationId === 'completeTaskV2') {
        return { status: 200, data: completableTask({ version: 3, status: 'COMPLETED' }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await vi.waitFor(() => expect(activityReads).toBe(1));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('完成命令已确认'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThanOrEqual(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('完成后活动'));

    firstActivityRead.resolve({ status: 200, data: beforeCompletion, headers: {} });
    await flushPromises();
    expect(wrapper.text()).toContain('完成后活动');
    expect(wrapper.text()).not.toContain('完成前活动');
  });

  it('discards a late completion response after the session epoch changes', async () => {
    const completionResponse = deferred<HttpResponse<unknown>>();
    let completeRequestStarted!: () => void;
    const started = new Promise<void>((resolve) => { completeRequestStarted = resolve; });
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'completeTaskV2') {
        completeRequestStarted();
        return completionResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await started;
    runtime.observeIdentity(identity('org-b', ['task.read', 'task.complete'], 2));
    completionResponse.resolve({
      status: 200,
      data: { ...completableTask({ version: 3, status: 'COMPLETED' }), title: 'stale session completion' },
      headers: { ETag: '"v3"' },
    });
    await flushPromises();

    expect(wrapper.text()).not.toContain('stale session completion');
    expect(wrapper.text()).not.toContain('完成命令已确认');
  });

  it('keeps a newer completed detail and ETag when an older completion response arrives later', async () => {
    const completionResponse = deferred<HttpResponse<unknown>>();
    let detailReads = 0;
    let activityReads = 0;
    let completeRequestStarted!: () => void;
    const started = new Promise<void>((resolve) => { completeRequestStarted = resolve; });
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: completableTask(), headers: { ETag: '"v2"' } };
        if (detailReads === 2) {
          return {
            status: 200,
            data: { ...completableTask({ version: 4, status: 'COMPLETED' }), title: 'Current task v4' },
            headers: { ETag: '"v4"' },
          };
        }
        throw new Error(`Unexpected detail read: ${detailReads}`);
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'completeTaskV2') {
        completeRequestStarted();
        return completionResponse.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.complete'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('完成任务'));
    await buttonWithText(wrapper, '完成任务').trigger('click');
    await started;
    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    const detailKey = taskReadQueryKey('tasks:detail', taskId, context);
    await runtime.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Current task v4'));
    const activityReadsBeforeResponse = activityReads;

    completionResponse.resolve({
      status: 200,
      data: { ...completableTask({ version: 3, status: 'COMPLETED' }), title: 'Older completion response v3' },
      headers: { ETag: '"v3"' },
    });
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(activityReadsBeforeResponse));

    expect(wrapper.text()).toContain('Current task v4');
    expect(wrapper.text()).not.toContain('Older completion response v3');
    expect(wrapper.findAll('button').some((button) => button.text().includes('完成任务'))).toBe(false);
    expect(runtime.queryClient.getQueryData(detailKey)).toMatchObject({
      data: { task: { version: 4, title: 'Current task v4' }, etag: '"v4"' },
    });
  });

  it('offers reassign only for a task whose current projection grants task.reassign and allows assignee changes', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000944';
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return {
          status: 200,
          data: reassignableTask(),
          headers: { ETag: '"v1"' },
        };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '接手成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派任务'));
    expect(reassignableTask().readonlyFields).toContain('assignee');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(true);
    await vi.waitFor(() => expect(wrapper.text()).toContain('接手成员'));
  });

  it('reassigns once after explicit confirmation, then shows the authoritative assignee and refreshes activity', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000945';
    const reassignRequests: Array<{ etag: string | undefined; body: unknown; idempotencyKey: string | undefined }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const task = detailReads === 1
          ? reassignableTask()
          : reassignableTask({
            version: 2,
            assignee: { visibility: 'VISIBLE', id: assigneeId, label: '接手成员' },
          });
        return { status: 200, data: task, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '接手成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests.push({ etag: request.etag, body: request.body, idempotencyKey: request.idempotencyKey });
        return { status: 200, data: reassignableTask({ version: 2 }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('接手成员'));
    const activityReadsBeforeMutation = activityReads;
    const selector = wrapper.find('select[aria-label="改派负责人"]');
    await selector.setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue(' transfer  after review ');
    const reassignButton = () => buttonWithText(wrapper, '改派任务');
    expect(reassignButton().element).toHaveProperty('disabled', false);
    await reassignButton().trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认改派任务'));
    await buttonWithText(wrapper, '确认改派任务').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(activityReadsBeforeMutation));
    expect(reassignRequests).toHaveLength(1);
    expect(reassignRequests[0]).toMatchObject({ etag: '"v1"', idempotencyKey: expect.any(String) });
    expect(parsedRequestBody(reassignRequests[0]?.body)).toEqual({
      assigneeUserId: assigneeId,
      reason: 'transfer  after review',
    });
    expect(detailReads).toBeGreaterThanOrEqual(2);
    expect(wrapper.text()).toContain('负责人');
    expect(wrapper.text()).toContain('接手成员');
    expect(wrapper.text()).not.toContain('确认改派任务');
  });

  it('allows explicit unassignment without requesting a user list when user.list is absent', async () => {
    const reassignRequests: Array<{ body?: unknown }> = [];
    let userListReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: reassignableTask(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        userListReads += 1;
        throw new Error('user.list must not be requested');
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests.push({ body: request.body });
        return { status: 200, data: reassignableTask(), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派任务'));
    expect(wrapper.text()).toContain('只能取消分配');
    const selector = wrapper.find('select[aria-label="改派负责人"]');
    await selector.setValue('__unassigned__');
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('remove assignment');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认改派任务'));
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));

    expect(userListReads).toBe(0);
    expect(reassignRequests).toHaveLength(1);
    expect(parsedRequestBody(reassignRequests[0]?.body)).toEqual({ assigneeUserId: null, reason: 'remove assignment' });
  });

  it('does not offer or dispatch reassignment without session/resource write gates, for a terminal task, or without a strong ETag', async () => {
    const cases: Array<{
      readonly name: string;
      readonly sessionCapabilities: string[];
      readonly task: ReturnType<typeof reassignableTask>;
      readonly etag: string | undefined;
    }> = [
      { name: 'session capability', sessionCapabilities: ['task.read', 'user.list'], task: reassignableTask(), etag: '"v1"' },
      { name: 'resource capability', sessionCapabilities: ['task.read', 'task.reassign', 'user.list'], task: reassignableTask({ resourceCapability: false }), etag: '"v1"' },
      { name: 'terminal task', sessionCapabilities: ['task.read', 'task.reassign', 'user.list'], task: reassignableTask({ status: 'COMPLETED' }), etag: '"v1"' },
      { name: 'strong ETag', sessionCapabilities: ['task.read', 'task.reassign', 'user.list'], task: reassignableTask(), etag: undefined },
    ];

    for (const testCase of cases) {
      let reassignRequests = 0;
      let userListReads = 0;
      const { wrapper } = await mountTaskRoute(async (request) => {
        if (request.operationId === 'getTaskV2') return { status: 200, data: testCase.task, headers: testCase.etag === undefined ? {} : { ETag: testCase.etag } };
        if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
        if (request.operationId === 'listOrganizationUsersV2') {
          userListReads += 1;
          return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
        }
        if (request.operationId === 'reassignTaskV2') {
          reassignRequests += 1;
          throw new Error(`${testCase.name} must prevent reassignment`);
        }
        throw new Error(`Unexpected operation: ${request.operationId}`);
      }, { capabilities: [...testCase.sessionCapabilities] });

      await flushPromises();
      expect(wrapper.text(), testCase.name).not.toContain('改派任务');
      expect(userListReads, testCase.name).toBe(0);
      expect(reassignRequests, testCase.name).toBe(0);
      wrapper.unmount();
    }
  });

  it('requires a selected authorized target and nonblank reason before opening reassignment confirmation', async () => {
    let reassignRequests = 0;
    const assigneeId = '00000000-0000-4000-8000-000000000947';
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: reassignableTask(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '可选成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests += 1;
        throw new Error('Invalid reassignment input must not be dispatched');
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('可选成员'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    const reason = wrapper.find('textarea[aria-label="改派原因"]');
    await reason.setValue('   ');
    expect(buttonWithText(wrapper, '改派任务').element).toHaveProperty('disabled', true);
    expect(reassignRequests).toBe(0);
    await reason.setValue('valid reason');
    expect(buttonWithText(wrapper, '改派任务').element).toHaveProperty('disabled', false);
    expect(reassignRequests).toBe(0);
  });

  it('invalidates an open reassignment confirmation when the current detail ETag changes', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000950';
    const reassignRequests: Array<{ etag: string | undefined }> = [];
    let detailReads = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const detail = detailReads === 1 ? reassignableTask({ version: 1 }) : reassignableTask({ version: 2 });
        return { status: 200, data: detail, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '版本确认成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests.push({ etag: request.headers?.['If-Match'] });
        return { status: 200, data: reassignableTask({ version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('版本确认成员'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('confirm after fresh version');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    expect(wrapper.text()).toContain('请核对负责人和原因后确认改派');

    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.invalidateQueries({ queryKey: taskReadQueryKey('tasks:detail', taskId, context), exact: true });
    await vi.waitFor(() => expect(detailReads).toBeGreaterThan(1));
    expect(wrapper.text()).toContain('任务详情或会话已更新，请检查最新信息后重新确认改派。');
    expect(wrapper.text()).not.toContain('确认改派任务');
    expect(reassignRequests).toHaveLength(0);

    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    expect(reassignRequests).toEqual([{ etag: '"v2"' }]);
  });

  it('refreshes after 409/412 and requires explicit confirmation with a new ETag and idempotency key', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000948';
    const reassignRequests: Array<{ etag: string | undefined; idempotencyKey: string | undefined }> = [];
    let detailReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: reassignableTask({ version: detailReads }), headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '冲突后接手成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests.push({ etag: request.headers?.['If-Match'], idempotencyKey: request.headers?.['Idempotency-Key'] });
        if (reassignRequests.length === 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:version-conflict', title: 'Task version changed', status: 412,
          code: 'PRECONDITION_FAILED', requestId: 'reassign-412', retryable: false,
        } });
        return { status: 200, data: reassignableTask({ version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('冲突后接手成员'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('refresh then confirm');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('请核对负责人和原因后重新确认改派'));

    expect(reassignRequests).toHaveLength(1);
    expect(reassignRequests[0]?.etag).toBe('"v1"');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    expect(reassignRequests).toHaveLength(2);
    expect(reassignRequests[1]?.etag).toBe('"v2"');
    expect(reassignRequests[1]?.idempotencyKey).not.toBe(reassignRequests[0]?.idempotencyKey);
  });

  it('clears stale assignee choices and confirmation after the user list becomes unreadable, while preserving unassignment', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000951';
    let userListReads = 0;
    const reassignRequests: unknown[] = [];
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: reassignableTask(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        userListReads += 1;
        if (userListReads > 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'User list access denied', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-user-list-revoked', retryable: false,
        } });
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '旧负责人选项', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests.push(request.body);
        return { status: 200, data: reassignableTask({ version: 2 }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('旧负责人选项'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('revoke stale target');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    expect(wrapper.text()).toContain('确认改派任务');

    const listContext = adminReadSessionContext(runtime.snapshot, 'user.list');
    if (listContext === undefined) throw new Error('Expected an authorized user-list context.');
    await runtime.queryClient.invalidateQueries({
      queryKey: adminReadQueryKey('listOrganizationUsersV2', listContext),
      exact: true,
    });
    await vi.waitFor(() => expect(userListReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('负责人名单读取失败'));

    expect(wrapper.text()).not.toContain('旧负责人选项');
    expect(wrapper.text()).not.toContain('确认改派任务');
    expect(buttonWithText(wrapper, '改派任务').element).toHaveProperty('disabled', true);
    expect(reassignRequests).toHaveLength(0);

    await wrapper.find('select[aria-label="改派负责人"]').setValue('__unassigned__');
    expect(buttonWithText(wrapper, '改派任务').element).toHaveProperty('disabled', false);
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    expect(parsedRequestBody(reassignRequests[0])).toEqual({ assigneeUserId: null, reason: 'revoke stale target' });
  });

  it.each([403, 404])('isolates stale task data after a direct reassignment 404 and detail read %s until a current-session read succeeds', async (readStatus) => {
    const assigneeId = '00000000-0000-4000-8000-000000000952';
    let detailReads = 0;
    let activityReads = 0;
    let reassignPosts = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: { ...reassignableTask(), title: '改派前私有详情' }, headers: { ETag: '"v1"' } };
        if (detailReads === 2) throw new DomainApiError({ problem: {
          type: readStatus === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
          title: readStatus === 403 ? 'Task access denied' : 'Task not found', status: readStatus,
          code: readStatus === 403 ? 'FORBIDDEN' : 'NOT_FOUND', requestId: 'reassign-refresh-hidden', retryable: false,
        } });
        return { status: 200, data: { ...reassignableTask({ version: 3 }), title: '重新读取的当前详情' }, headers: { ETag: '"v3"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: { ...taskActivityFixture, data: taskActivityFixture.data.map((item) => ({ ...item, note: activityReads === 1 ? '旧改派活动' : '重新读取的活动' })) }, headers: {} };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '改派目标', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Task not found', status: 404,
          code: 'NOT_FOUND', requestId: 'reassign-command-hidden', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派前私有详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('旧改派活动'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('resource hidden');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('重试读取最新详情'));
    expect(wrapper.text()).not.toContain('改派前私有详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('旧改派活动');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(reassignPosts).toBe(1);

    await buttonWithText(wrapper, '重试读取最新详情').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('重新读取的当前详情'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('重新读取的活动'));
    expect(wrapper.text()).not.toContain('改派前私有详情');
    expect(reassignPosts).toBe(1);
    expect(detailReads).toBe(3);
  });

  it('disables reassignment after a direct command 403 and rechecks the task under current permissions', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000953';
    let detailReads = 0;
    let reassignPosts = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: { ...reassignableTask({ version: detailReads }), title: '当前仍可读详情' }, headers: { ETag: `"v${detailReads}"` } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        return { status: 200, data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '拒绝前选项', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'Reassignment forbidden', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-command-forbidden', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('拒绝前选项'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('denied command');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBeGreaterThan(1));
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前仍可读详情'));
    expect(wrapper.text()).not.toContain('改派前选项');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('改派操作不可用');
    expect(reassignPosts).toBe(1);
  });

  it('keeps old task data hidden after a 202 reassignment status read is denied, then recovers the same command', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000954';
    let detailReads = 0;
    let statusReads = 0;
    let reassignPosts = 0;
    const requests: Array<{ operationId?: string; idempotencyKey?: string }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: { ...reassignableTask(), title: '恢复前旧改派详情' }, headers: { ETag: '"v1"' } };
        if (detailReads === 2) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'Task access denied', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-recovery-detail-denied', retryable: false,
        } });
        return { status: 200, data: { ...reassignableTask({ version: 4 }), title: '恢复后的改派详情' }, headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        return { status: 200, data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '待改派成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusReads += 1;
        if (statusReads === 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'Command status access denied', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-status-denied', retryable: false,
        } });
        return { status: 200, data: {
          commandId: 'reassign-command', operationId: 'reassignTaskV2', state: 'SUCCEEDED',
          startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
          expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
          resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
          resultHref: null, problem: null,
        }, headers: {} };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('待改派成员'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('recover after status denial');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    const postedKey = requests.find((request) => request.operationId === 'reassignTaskV2')?.idempotencyKey;
    await buttonWithText(wrapper, '查询改派结果').trigger('click');

    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    expect(wrapper.text()).not.toContain('恢复前旧改派详情');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(reassignPosts).toBe(1);

    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('恢复后的改派详情'));
    expect(reassignPosts).toBe(1);
    expect(statusReads).toBe(2);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.idempotencyKey).toBe(postedKey);
  });

  it('keeps the original recovery key and hides stale data when a 202 reassignment status returns the OWN-hidden 404', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000955';
    const requests: Array<{ operationId?: string; idempotencyKey?: string; headers?: Record<string, string> }> = [];
    let detailReads = 0;
    let reassignPosts = 0;
    let statusReads = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: { ...reassignableTask(), title: '改派前 OWN 详情' }, headers: { ETag: '"v1"' } };
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Task not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: 'reassign-own-hidden-after-202', retryable: false,
        } });
      }
      if (request.operationId === 'listTaskActivityV2') {
        return { status: 200, data: { ...taskActivityFixture, data: taskActivityFixture.data.map((item) => ({ ...item, note: '改派前 OWN 活动' })) }, headers: {} };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return { status: 200, data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '转出目标', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusReads += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Command result not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: 'reassign-command-own-hidden', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('转出目标'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派前 OWN 活动'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('transfer outside current OWN scope');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    const post = requests.find((request) => request.operationId === 'reassignTaskV2');
    expect(post?.idempotencyKey).toEqual(expect.any(String));
    await buttonWithText(wrapper, '查询改派结果').trigger('click');

    await vi.waitFor(() => expect(statusReads).toBe(1));
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认改派结果'));
    expect(wrapper.text()).not.toContain('改派前 OWN 详情');
    expect(wrapper.text()).not.toContain('改派前 OWN 活动');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(reassignPosts).toBe(1);
    expect(requests.filter((request) => request.operationId === 'reassignTaskV2')).toHaveLength(1);
    const statusRequest = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(statusRequest?.idempotencyKey).toBe(post?.idempotencyKey);
    expect(statusRequest?.headers?.['X-Command-Operation']).toBe('reassignTaskV2');
  });

  it('keeps a direct reassignment 403 denial disabled after leaving and returning to the task in the same session', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000956';
    let detailReads = 0;
    let reassignPosts = 0;
    const { wrapper, router, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: { ...reassignableTask({ version: detailReads }), title: `同会话详情 v${detailReads}` },
          headers: { ETag: `"v${detailReads}"` },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        const organizationId = request.href.includes('/organizations/org-b/users') ? 'org-b' : 'org-a';
        return {
          status: 200,
          data: { data: [{ id: assigneeId, organizationId, email: null, displayName: '改派目标', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'Reassignment denied', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-denial-survives-navigation', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });
    const originalEpoch = runtime.snapshot.epoch;
    runtime.queryClient.setDefaultOptions({ queries: { retry: false, gcTime: 1 } });

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派目标'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('confirm denied action remains disabled');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(detailReads).toBe(2));
    expect(wrapper.text()).toContain('同会话详情 v2');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);

    await router.push('/elsewhere');
    await flushPromises();
    expect(wrapper.text()).toContain('Elsewhere');
    await new Promise((resolve) => setTimeout(resolve, 10));
    const routeStateQueries = runtime.queryClient.getQueryCache().findAll({ queryKey: ['session-runtime'] })
      .filter((query) => typeof query.queryKey[1] === 'string'
        && query.queryKey[1].includes('tasks:reassign-route-state'));
    expect(routeStateQueries).toHaveLength(0);
    await router.push(`/tasks/${taskId}`);
    await vi.waitFor(() => expect(detailReads).toBe(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('同会话详情 v3'));

    expect(runtime.snapshot.epoch).toBe(originalEpoch);
    expect(wrapper.text()).toContain('改派操作被拒绝');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((button) => button.text().trim() === '改派任务')).toBe(false);
    expect(reassignPosts).toBe(1);

    const nextIdentity = identity('org-b', ['task.read', 'task.reassign', 'user.list'], 2);
    runtime.observeIdentity(nextIdentity, userFor(nextIdentity));
    await vi.waitFor(() => expect(detailReads).toBe(4));
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派目标'));
    expect(runtime.snapshot.epoch).not.toBe(originalEpoch);
    expect(buttonWithText(wrapper, '改派任务').exists()).toBe(true);
    expect(reassignPosts).toBe(1);
  });

  it('keeps an OWN-hidden reassignment isolated through a same-session remount until the authorized detail read succeeds', async () => {
    const detailRetry = deferred<HttpResponse<unknown>>();
    const assigneeId = '00000000-0000-4000-8000-000000000958';
    const priorDetail = {
      ...reassignableTask(),
      title: '改派前隔离详情',
      dependencies: [{
        visibility: 'VISIBLE' as const,
        taskId: '00000000-0000-4000-8000-000000000960',
        title: '旧依赖',
        status: 'TODO' as const,
        blocking: true,
      }],
    };
    const requests: Array<{ operationId?: string; idempotencyKey?: string; headers?: Record<string, string> }> = [];
    let detailReads = 0;
    let activityReads = 0;
    let reassignPosts = 0;
    let statusReads = 0;
    const { wrapper, router, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return { status: 200, data: priorDetail, headers: { ETag: '"v1"' } };
        }
        if (detailReads === 2 || detailReads === 3) return detailRetry.promise;
        return { status: 200, data: { ...reassignableTask({ version: 4 }), title: '当前权限新详情', dependencies: [] }, headers: { ETag: '"v4"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: { ...taskActivityFixture, data: taskActivityFixture.data.map((item) => ({ ...item, note: `现权活动 ${activityReads}` })) }, headers: {} };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return { status: 200, data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '改派目标', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusReads += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Command result not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: `reassign-isolation-status-${statusReads}`, retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派目标'));
    const readContext = taskReadSessionContext(runtime.snapshot);
    expect(readContext).toBeDefined();
    const detailKey = taskReadQueryKey('tasks:detail', taskId, readContext!);
    const cachedDetailBeforeRecovery = runtime.queryClient.getQueryData(detailKey);
    expect(cachedDetailBeforeRecovery).toBeDefined();
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('transfer ownership');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认改派结果'));

    await router.push('/elsewhere');
    await flushPromises();
    await router.push(`/tasks/${taskId}`);
    await flushPromises();
    expect(wrapper.text()).toContain('无法确认改派结果');
    expect(wrapper.text()).not.toContain('改派前隔离详情');
    expect(wrapper.text()).not.toContain('旧依赖');
    expect(wrapper.text()).not.toContain('现权活动');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((button) => button.text().trim() === '改派任务')).toBe(false);
    expect(activityReads).toBe(1);

    detailRetry.resolve({
      status: 200,
      data: priorDetail,
      headers: { ETag: '"v1"' },
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('改派前隔离详情'));
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(1));
    await vi.waitFor(() => expect(wrapper.text()).toContain(`现权活动 ${activityReads}`));
    expect(wrapper.text()).toContain('无法确认改派结果');
    expect(wrapper.text()).toContain('旧依赖');
    expect(reassignPosts).toBe(1);
    expect(statusReads).toBe(1);
    expect(requests.filter((request) => request.operationId === 'reassignTaskV2')).toHaveLength(1);
    const post = requests.find((request) => request.operationId === 'reassignTaskV2');
    const statusRequest = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(statusRequest?.idempotencyKey).toBe(post?.idempotencyKey);
    expect(statusRequest?.headers?.['X-Command-Operation']).toBe('reassignTaskV2');
    expect(runtime.queryClient.getQueryData(detailKey)).toBe(cachedDetailBeforeRecovery);
  });

  it('keeps the unknown reassignment result and original-key recovery available when the assignee list is denied', async () => {
    const requests: Array<{ operationId?: string; idempotencyKey?: string; headers?: Record<string, string> }> = [];
    const assigneeId = '00000000-0000-4000-8000-000000000959';
    let detailReads = 0;
    let candidateReads = 0;
    let statusReads = 0;
    let reassignPosts = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: { ...reassignableTask({ version: detailReads }), title: `现权详情 v${detailReads}` }, headers: { ETag: `"v${detailReads}"` } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        candidateReads += 1;
        if (candidateReads > 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:forbidden', title: 'Users access denied', status: 403,
          code: 'FORBIDDEN', requestId: 'reassign-users-denied-after-unknown', retryable: false,
        } });
        return { status: 200, data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '原负责人名单', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusReads += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Command result not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: `reassign-list-status-${statusReads}`, retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('原负责人名单'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('transfer outside own scope');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    const originalPost = requests.find((request) => request.operationId === 'reassignTaskV2');
    expect(originalPost?.idempotencyKey).toEqual(expect.any(String));
    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认改派结果'));
    await vi.waitFor(() => expect(detailReads).toBeGreaterThan(1));
    await vi.waitFor(() => expect(wrapper.text()).toContain(`现权详情 v${detailReads}`));

    await vi.waitFor(() => expect(candidateReads).toBeGreaterThan(1));
    expect(wrapper.text()).toContain('无法确认改派结果');
    expect(wrapper.text()).not.toContain('负责人名单读取失败');
    expect(buttonWithText(wrapper, '查询改派结果').exists()).toBe(true);
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);

    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(statusReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认改派结果'));
    const statusRequests = requests.filter((request) => request.operationId === 'getCommandStatusV2');
    expect(statusRequests).toHaveLength(2);
    expect(statusRequests.every((request) => request.idempotencyKey === originalPost?.idempotencyKey)).toBe(true);
    expect(statusRequests.every((request) => request.headers?.['X-Command-Operation'] === 'reassignTaskV2')).toBe(true);
    expect(reassignPosts).toBe(1);
  });

  it('retains an OWN-hidden 202 recovery association and notice across same-session navigation and detail refreshes', async () => {
    const assigneeId = '00000000-0000-4000-8000-000000000957';
    const requests: Array<{ operationId?: string; idempotencyKey?: string; headers?: Record<string, string> }> = [];
    let detailReads = 0;
    let activityReads = 0;
    let reassignPosts = 0;
    let statusReads = 0;
    const { wrapper, router, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: { ...reassignableTask(), title: '改派前私有详情' }, headers: { ETag: '"v1"' } };
        if (detailReads === 2) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Task not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: 'reassign-detail-hidden-after-status-404', retryable: false,
        } });
        return {
          status: 200,
          data: { ...reassignableTask({ version: detailReads + 2 }), title: `当前权限恢复详情 v${detailReads}` },
          headers: { ETag: `"v${detailReads + 2}"` },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: { ...taskActivityFixture, data: taskActivityFixture.data.map((item) => ({ ...item, note: `当前权限活动 ${activityReads}` })) },
          headers: {},
        };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: { data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: 'OWN 转出目标', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }], page: { nextCursor: null, hasNext: false } },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignPosts += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusReads += 1;
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:resource-not-found', title: 'Command result not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: `reassign-status-hidden-${statusReads}`, retryable: false,
        } });
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });
    const originalEpoch = runtime.snapshot.epoch;

    await vi.waitFor(() => expect(wrapper.text()).toContain('OWN 转出目标'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('transfer out of OWN scope');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('查询改派结果'));
    const post = requests.find((request) => request.operationId === 'reassignTaskV2');
    expect(post?.idempotencyKey).toEqual(expect.any(String));
    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('无法确认改派结果'));
    await vi.waitFor(() => expect(detailReads).toBe(2));
    expect(wrapper.text()).not.toContain('改派前私有详情');
    expect(wrapper.text()).not.toContain('当前权限活动 1');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);

    const readContext = taskReadSessionContext(runtime.snapshot);
    if (readContext === undefined) throw new Error('Expected an authenticated task read context.');
    await runtime.queryClient.refetchQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskId, readContext),
      exact: true,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前权限恢复详情 v3'));
    expect(wrapper.text()).toContain('无法确认改派结果');
    await vi.waitFor(() => expect(activityReads).toBeGreaterThan(1));
    await vi.waitFor(() => expect(wrapper.text()).toContain(`当前权限活动 ${activityReads}`));

    await router.push('/elsewhere');
    await flushPromises();
    await router.push(`/tasks/${taskId}`);
    await vi.waitFor(() => expect(detailReads).toBe(4));
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前权限恢复详情 v4'));
    expect(wrapper.text()).toContain('无法确认改派结果');
    expect(wrapper.find('select[aria-label="改派负责人"]').exists()).toBe(false);
    expect(buttonWithText(wrapper, '查询改派结果').exists()).toBe(true);

    await buttonWithText(wrapper, '查询改派结果').trigger('click');
    await vi.waitFor(() => expect(statusReads).toBe(2));
    await vi.waitFor(() => expect(detailReads).toBe(5));
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前权限恢复详情 v5'));
    expect(wrapper.text()).toContain('无法确认改派结果');
    expect(runtime.snapshot.epoch).toBe(originalEpoch);
    expect(reassignPosts).toBe(1);
    const statusRequests = requests.filter((request) => request.operationId === 'getCommandStatusV2');
    expect(statusRequests).toHaveLength(2);
    expect(statusRequests.every((request) => request.idempotencyKey === post?.idempotencyKey)).toBe(true);
    expect(statusRequests.every((request) => request.headers?.['X-Command-Operation'] === 'reassignTaskV2')).toBe(true);
    expect(requests.filter((request) => request.operationId === 'reassignTaskV2')).toHaveLength(1);

    const nextIdentity = identity('org-b', ['task.read', 'task.reassign', 'user.list'], 2);
    runtime.observeIdentity(nextIdentity, userFor(nextIdentity));
    await vi.waitFor(() => expect(detailReads).toBe(6));
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前权限恢复详情 v6'));
    expect(runtime.snapshot.epoch).not.toBe(originalEpoch);
    expect(wrapper.text()).not.toContain('无法确认改派结果');
    expect(wrapper.findAll('button').some((button) => button.text().trim() === '查询改派结果')).toBe(false);
    expect(reassignPosts).toBe(1);
  });

  it.each([403, 404])('keeps the command receipt while hiding old task data after reassignment read %s', async (status) => {
    let detailReads = 0;
    let reassignRequests = 0;
    const assigneeId = '00000000-0000-4000-8000-000000000946';
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads > 1) throw new DomainApiError({ problem: {
          type: status === 403 ? 'urn:autoflow:problem:forbidden' : 'urn:autoflow:problem:resource-not-found',
          title: status === 403 ? 'Task access denied' : 'Task not found', status,
          code: status === 403 ? 'FORBIDDEN' : 'NOT_FOUND', requestId: 'reassign-own-hidden', retryable: false,
        } });
        return { status: 200, data: reassignableTask(), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listOrganizationUsersV2') {
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId: 'org-a', email: null, displayName: '新负责人', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'reassignTaskV2') {
        reassignRequests += 1;
        return { status: 200, data: reassignableTask({ version: 2 }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('新负责人'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('move outside own scope');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认改派任务'));
    await buttonWithText(wrapper, '确认改派任务').trigger('click');

    await vi.waitFor(() => expect(wrapper.text()).toContain('改派命令已确认'));
    await vi.waitFor(() => expect(wrapper.text()).toContain(status === 403 ? '当前身份无权访问' : '任务不可见'));
    expect(wrapper.text()).not.toContain('Fixture-only task detail');
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('任务活动');
    expect(wrapper.text()).toContain('重试读取最新详情');
    expect(reassignRequests).toBe(1);
  });

  it('does not restore a late reassignment response into a newer session', async () => {
    const response = deferred<HttpResponse<unknown>>();
    const assigneeId = '00000000-0000-4000-8000-000000000949';
    let detailReads = 0;
    let reassignRequestStarted!: () => void;
    const reassignStarted = new Promise<void>((resolve) => { reassignRequestStarted = resolve; });
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const detail = detailReads === 1
          ? { ...reassignableTask(), title: 'Old session task' }
          : { ...reassignableTask({ version: 9 }), title: 'New session task' };
        return { status: 200, data: detail, headers: { ETag: detailReads === 1 ? '"v1"' : '"v9"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listOrganizationUsersV2') {
        const organizationId = request.href.includes('/organizations/org-b/users') ? 'org-b' : 'org-a';
        return {
          status: 200,
          data: {
            data: [{ id: assigneeId, organizationId, email: null, displayName: '会话测试成员', status: 'ACTIVE', roles: [], groups: [], dataScopes: ['OWN'], capabilities: [], updatedAt: '2026-12-14T00:00:00Z' }],
            page: { nextCursor: null, hasNext: false },
          },
          headers: {},
        };
      }
      if (request.operationId === 'reassignTaskV2') {
        reassignRequestStarted();
        return response.promise;
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    }, { capabilities: ['task.read', 'task.reassign', 'user.list'] });

    await vi.waitFor(() => expect(wrapper.text()).toContain('会话测试成员'));
    await wrapper.find('select[aria-label="改派负责人"]').setValue(assigneeId);
    await wrapper.find('textarea[aria-label="改派原因"]').setValue('old session request');
    await buttonWithText(wrapper, '改派任务').trigger('click');
    await buttonWithText(wrapper, '确认改派任务').trigger('click');
    await reassignStarted;
    runtime.observeIdentity(identity('org-b', ['task.read', 'task.reassign', 'user.list'], 2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('New session task'));
    response.resolve({
      status: 200,
      data: { ...reassignableTask({ version: 2 }), title: 'Stale old session receipt detail' },
      headers: { ETag: '"v2"' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('New session task');
    expect(wrapper.text()).not.toContain('Stale old session receipt detail');
    expect(wrapper.text()).not.toContain('改派命令已确认');
    expect(detailReads).toBeGreaterThanOrEqual(2);
  });
});
