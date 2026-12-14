import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskReadApi, taskReadQueryKey, taskReadSessionContext, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import { createTaskCompleteApi, TASK_COMPLETE_API_KEY } from '../core/task-complete-api';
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
    routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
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
        [TASK_START_API_KEY]: createTaskStartApi(runtime),
      },
    },
  });
  return { wrapper, router, runtime };
}

describe('TaskDetailRoute task actions', () => {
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
});
