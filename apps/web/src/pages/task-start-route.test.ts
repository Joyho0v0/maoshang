import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskReadApi, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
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
  readonly status?: 'TODO' | 'IN_PROGRESS';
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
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
        [TASK_START_API_KEY]: createTaskStartApi(runtime),
      },
    },
  });
  return { wrapper, router, runtime };
}

describe('TaskDetailRoute start action', () => {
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
    const startButton = wrapper.get('button[aria-label="start-task"]');
    await startButton.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));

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
          data: todoTask({ status: requests.some((item) => item.operationId === 'getCommandStatusV2') ? 'IN_PROGRESS' : 'TODO' }),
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

    await vi.waitFor(() => expect(wrapper.find('button[aria-label="start-task"]').exists()).toBe(true));
    await wrapper.get('button[aria-label="start-task"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.find('button[aria-label="recover-task-start"]').exists()).toBe(true));
    await wrapper.get('button[aria-label="recover-task-start"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));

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
    const button = wrapper.get('button[aria-label="start-task"]');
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
    expect(wrapper.find('button[aria-label="start-task"]').exists()).toBe(false);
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

    await vi.waitFor(() => expect(wrapper.find('button[aria-label="start-task"]').exists()).toBe(true));
    await wrapper.get('button[aria-label="start-task"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('确认开始任务'));
    expect(starts).toHaveLength(1);
    expect(detailReads).toBe(2);

    await wrapper.get('button[aria-label="start-task"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('IN_PROGRESS'));
    expect(starts.map((request) => request.etag)).toEqual(['"v1"', '"v2"']);
    expect(starts[0]?.idempotencyKey).not.toBe(starts[1]?.idempotencyKey);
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

    await vi.waitFor(() => expect(wrapper.find('button[aria-label="start-task"]').exists()).toBe(true));
    await wrapper.get('button[aria-label="start-task"]').trigger('click');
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
});
