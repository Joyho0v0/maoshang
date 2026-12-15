import { flushPromises, mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { ADMIN_API_KEY, type AdminApi } from '../core/admin-api';
import { createTaskCreateApi, TASK_CREATE_API_KEY, type TaskCreateApi, type TaskCreatePendingResult, type TaskCreateResourceResult } from '../core/task-create-api';
import { SessionRuntime } from '../core/session-runtime';
import type { ApiRequest, ContractAdapter, HttpResponse, PendingCommand, SessionSnapshot, SucceededReceipt } from '../core/types';
import TaskCreateRoute from './TaskCreateRoute.vue';

const taskId = '00000000-0000-4000-8000-000000000512';
const groupId = '00000000-0000-4000-8000-000000000201';
const groups = { nodes: [{ id: groupId, name: '华东组', parentId: null, path: [groupId], depth: 0, status: 'ACTIVE' as const, capabilities: [] }] };

function snapshot(capabilities: string[]): SessionSnapshot {
  return {
    status: 'authenticated', epoch: 4,
    identity: {
      userId: 'user-1', organizationId: 'org-1', capabilities,
      scopeSummary: { groupIds: [groupId] }, authzVersion: 3, serverSessionEpoch: 8,
    },
  };
}

function taskResult(): TaskCreateResourceResult {
  return {
    kind: 'resource',
    data: {
      id: taskId, organizationId: 'org-1', origin: 'MANUAL', taskType: 'FOLLOW_UP', source: null,
      title: '联系客户确认装运时间', description: null, status: 'TODO', priority: 'HIGH', progress: 0,
      completionMode: 'MANUAL_ACTION', assignee: null,
      ownerGroup: { visibility: 'VISIBLE', id: groupId, label: '华东组' }, dueAt: null, timeZone: 'Asia/Shanghai',
      dependencies: [], commentsCount: 0, capabilities: [], allowedTransitions: [], readonlyFields: [],
      audit: {
        createdBy: { visibility: 'REDACTED', id: null, label: null }, createdAt: '2026-12-13T00:00:00Z',
        updatedBy: { visibility: 'REDACTED', id: null, label: null }, updatedAt: '2026-12-13T00:00:00Z',
      }, version: 1,
    },
    requestId: 'request-1',
  };
}

async function mountRoute(options: {
  capabilities?: string[];
  createTask?: TaskCreateApi['createTask'];
  runtime?: SessionRuntime;
  taskCreateApi?: TaskCreateApi;
  getCurrentOrganizationTree?: AdminApi['getCurrentOrganizationTree'];
  pendingCommands?: PendingCommand[];
}) {
  const runtime = options.runtime ?? {
    snapshot: snapshot(options.capabilities ?? ['task.create', 'task.read', 'organization.tree.read']),
    subscribe: () => () => undefined,
    pendingCommands: { list: () => options.pendingCommands ?? [] },
  } as unknown as SessionRuntime;
  const createTask = options.createTask ?? vi.fn().mockResolvedValue(taskResult());
  const adminApi = {
    getCurrentOrganizationTree: options.getCurrentOrganizationTree ?? vi.fn().mockResolvedValue(groups),
  } as unknown as AdminApi;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/tasks/new', name: 'task-create', component: TaskCreateRoute },
      { path: '/tasks/:taskId', name: 'task-detail', component: { template: '<p>Task detail route</p>' } },
      { path: '/tasks', name: 'tasks', component: { template: '<p>Tasks list route</p>' } },
    ],
  });
  await router.push('/tasks/new');
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient }]],
      provide: {
        'session-runtime': runtime,
        [TASK_CREATE_API_KEY]: options.taskCreateApi ?? { createTask } satisfies TaskCreateApi,
        [ADMIN_API_KEY]: adminApi,
      },
    },
  });
  await flushPromises();
  return { wrapper, router, queryClient, createTask, adminApi };
}

type RequestHandler = (request: ApiRequest, signal?: AbortSignal) => Promise<HttpResponse<unknown>>;

function createTaskRuntime(requestHandler: RequestHandler, capabilities = ['task.create']): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: false }),
    login: async () => { throw new Error('not used'); },
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'v1-token' }),
    rotateCsrfV2: async () => ({ csrfToken: 'v2-token' }),
    request: requestHandler,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity({
    userId: 'user-1', organizationId: 'org-1', capabilities,
    scopeSummary: {}, authzVersion: 3, serverSessionEpoch: 8,
  });
  return runtime;
}

function successfulCommandStatus(resourceId = taskId): HttpResponse<unknown> {
  return {
    status: 200,
    data: {
      commandId: '00000000-0000-4000-8000-000000000511', operationId: 'createTaskV2', state: 'SUCCEEDED',
      startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 201,
      resource: { resourceType: 'TASK', resourceId, href: `/api/v2/tasks/${resourceId}` }, resultHref: null, problem: null,
    },
    headers: {},
  };
}

describe('TaskCreateRoute', () => {
  it('creates a manual task with the selected authorized group and opens its detail', async () => {
    const createTask = vi.fn().mockResolvedValue(taskResult());
    const { wrapper, router, queryClient, adminApi } = await mountRoute({ createTask });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    await router.replace('/tasks/new?status=TODO&sort=-priority,-id');
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('  联系客户确认装运时间  ');
    await wrapper.get('#task-priority').setValue('HIGH');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(adminApi.getCurrentOrganizationTree).toHaveBeenCalledOnce();
    expect(createTask).toHaveBeenCalledWith({
      taskType: 'FOLLOW_UP', title: '联系客户确认装运时间', priority: 'HIGH', ownerGroupId: groupId,
      completionMode: 'MANUAL_ACTION',
    });
    expect(router.currentRoute.value.fullPath).toBe(`/tasks/${taskId}?status=TODO&sort=-priority,-id`);
    wrapper.unmount();
    queryClient.clear();
  });

  it('keeps the successful receipt visible when task.read is absent', async () => {
    const { wrapper, router, queryClient } = await mountRoute({ capabilities: ['task.create', 'organization.tree.read'] });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('联系客户确认装运时间');
    await wrapper.get('#task-priority').setValue('MEDIUM');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('任务已创建');
    expect(wrapper.text()).toContain(taskId);
    expect(router.currentRoute.value.fullPath).toBe('/tasks/new');
    wrapper.unmount();
    queryClient.clear();
  });

  it('explains a hydration receipt without misreporting the user permission', async () => {
    const receipt: SucceededReceipt = {
      kind: 'succeeded-receipt', operationId: 'createTaskV2', resourceType: 'TASK',
      resourceId: taskId, resultHref: null, hydration: 'refresh-required',
    };
    const { wrapper, queryClient } = await mountRoute({
      createTask: vi.fn().mockResolvedValue(receipt),
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('联系客户确认装运时间');
    await wrapper.get('#task-priority').setValue('MEDIUM');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('任务已创建');
    expect(wrapper.text()).toContain('详情暂时无法读取');
    expect(wrapper.text()).not.toContain('没有任务读取权限');
    wrapper.unmount();
    queryClient.clear();
  });

  it('uses a UUID field without organization tree lookup permission and blocks malformed group ids', async () => {
    const createTask = vi.fn().mockResolvedValue(taskResult());
    const getCurrentOrganizationTree = vi.fn();
    const { wrapper, router, queryClient } = await mountRoute({
      capabilities: ['task.create'], createTask, getCurrentOrganizationTree,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    expect(getCurrentOrganizationTree).not.toHaveBeenCalled();
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('联系客户确认装运时间');
    await wrapper.get('#task-priority').setValue('MEDIUM');
    await wrapper.get('#task-owner-group').setValue('not-a-group-id');
    await wrapper.get('form').trigger('submit');

    expect(wrapper.get('[role="alert"]').text()).toContain('有效的负责组 UUID');
    expect(createTask).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe('/tasks/new');
    wrapper.unmount();
    queryClient.clear();
  });

  it('validates taskType against the frozen request format before sending', async () => {
    const createTask = vi.fn();
    const { wrapper, queryClient } = await mountRoute({ createTask });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    await wrapper.get('#task-type').setValue('follow up');
    await wrapper.get('#task-title').setValue('联系客户确认装运时间');
    await wrapper.get('#task-priority').setValue('MEDIUM');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');

    expect(wrapper.get('[role="alert"]').text()).toContain('大写字母、数字或下划线');
    expect(createTask).not.toHaveBeenCalled();
    wrapper.unmount();
    queryClient.clear();
  });

  it('prevents a second submit while a command is pending and blocks unchanged stable failures', async () => {
    let rejectCreate: ((error: unknown) => void) | undefined;
    const createTask = vi.fn<TaskCreateApi['createTask']>(() => new Promise((_resolve, reject) => { rejectCreate = reject; }));
    const { wrapper, queryClient } = await mountRoute({ createTask });
    await vi.waitFor(() => expect(wrapper.text()).toContain('创建任务'));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('联系客户确认装运时间');
    await wrapper.get('#task-priority').setValue('MEDIUM');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await wrapper.get('form').trigger('submit');
    expect(createTask).toHaveBeenCalledOnce();

    rejectCreate?.({ type: 'about:blank', title: '字段错误', status: 400, code: 'VALIDATION_FAILED' });
    await flushPromises();
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    await wrapper.get('#task-title').setValue('联系客户确认发运日期');
    await flushPromises();
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
    queryClient.clear();
  });

  it('restores an in-flight create command after the route is reopened', async () => {
    const createTask = vi.fn();
    const pending: PendingCommand = {
      id: 'command-previous', idempotencyKey: 'stable-idempotency-key', sessionEpoch: 4,
      status: 'in-flight', state: 'result-unknown', operationId: 'createTaskV2',
      apiVersion: 'v2', method: 'POST', href: '/api/v2/tasks', createdAt: 1,
      canonicalBody: '{"taskType":"FOLLOW_UP","title":"原任务","priority":"MEDIUM","ownerGroupId":"00000000-0000-4000-8000-000000000201","completionMode":"MANUAL_ACTION"}',
    };
    const { wrapper, queryClient } = await mountRoute({ createTask, pendingCommands: [pending] });
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true));

    expect(wrapper.text()).toContain('等待创建结果');
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined();
    await wrapper.get('form').trigger('submit');
    expect(createTask).not.toHaveBeenCalled();
    wrapper.unmount();
    queryClient.clear();
  });

  it('keeps a write-only recovery receipt without requesting the new task detail', async () => {
    const requests: ApiRequest[] = [];
    const runtime = createTaskRuntime(async (request) => {
      requests.push(request);
      if (request.operationId === 'createTaskV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') return successfulCommandStatus();
      throw new Error(`Unexpected operation ${request.operationId}`);
    });
    const { wrapper, router, queryClient } = await mountRoute({
      runtime, taskCreateApi: createTaskCreateApi(runtime),
    });
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('仅创建权任务');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    await wrapper.get('button[type="button"].button--quiet').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('任务已创建');
    expect(router.currentRoute.value.fullPath).toBe('/tasks/new');
    expect(requests.map((request) => request.operationId)).toEqual(['createTaskV2', 'getCommandStatusV2']);
    expect(requests[0]?.idempotencyKey).toBeTruthy();
    expect(requests[1]?.idempotencyKey).toBe(requests[0]?.idempotencyKey);
    wrapper.unmount();
    queryClient.clear();
  });

  it('unlocks a stable failed recovery and creates a new command only after the form changes', async () => {
    const requests: ApiRequest[] = [];
    let createCount = 0;
    let statusCount = 0;
    const runtime = createTaskRuntime(async (request) => {
      requests.push(request);
      if (request.operationId === 'createTaskV2') {
        createCount += 1;
        return createCount === 1
          ? { status: 202, data: {}, headers: {} }
          : { status: 201, data: taskResult().data, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        statusCount += 1;
        if (statusCount === 1) {
          throw { type: 'about:blank', title: '依赖暂不可用', status: 503, code: 'DEPENDENCY_UNAVAILABLE' };
        }
        return {
          status: 200,
          data: {
            commandId: '00000000-0000-4000-8000-000000000511', operationId: 'createTaskV2', state: 'FAILED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z', expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 400,
            resource: null, resultHref: null,
            problem: { type: 'about:blank', title: '字段无效', status: 400, code: 'VALIDATION_FAILED' },
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });
    const { wrapper, queryClient } = await mountRoute({
      runtime, taskCreateApi: createTaskCreateApi(runtime),
    });
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('原始标题');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    await wrapper.get('button.button--quiet').trigger('click');
    await flushPromises();
    expect((wrapper.get('#task-title').element as HTMLInputElement).disabled).toBe(true);
    expect(requests.filter((request) => request.operationId === 'createTaskV2')).toHaveLength(1);
    expect(requests.filter((request) => request.operationId === 'getCommandStatusV2')[0]?.idempotencyKey)
      .toBe(requests.find((request) => request.operationId === 'createTaskV2')?.idempotencyKey);

    await wrapper.get('button.button--quiet').trigger('click');
    await flushPromises();

    expect((wrapper.get('#task-title').element as HTMLInputElement).value).toBe('原始标题');
    expect((wrapper.get('#task-title').element as HTMLInputElement).disabled).toBe(false);
    expect(wrapper.get('button[type="submit"]').element.hasAttribute('disabled')).toBe(true);
    expect(requests.filter((request) => request.operationId === 'createTaskV2')).toHaveLength(1);

    await wrapper.get('#task-title').setValue('修正后的标题');
    await flushPromises();
    expect(wrapper.get('button[type="submit"]').element.hasAttribute('disabled')).toBe(false);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    const createRequests = requests.filter((request) => request.operationId === 'createTaskV2');
    const statusRequests = requests.filter((request) => request.operationId === 'getCommandStatusV2');
    expect(createRequests).toHaveLength(2);
    expect(statusRequests).toHaveLength(2);
    expect(statusRequests.every((request) => request.idempotencyKey === createRequests[0]?.idempotencyKey)).toBe(true);
    expect(createRequests[1]?.idempotencyKey).not.toBe(createRequests[0]?.idempotencyKey);
    expect(JSON.parse(String(createRequests[1]?.body))).toMatchObject({ title: '修正后的标题' });
    wrapper.unmount();
    queryClient.clear();
  });

  it('clears the draft on a session switch and ignores a late create response', async () => {
    let resolveCreate: ((result: TaskCreatePendingResult) => void) | undefined;
    const runtime = createTaskRuntime(async () => { throw new Error('The delayed create API is used for this state race.'); });
    const latePending: TaskCreatePendingResult = {
      kind: 'pending', commandId: 'late-command', operationId: 'createTaskV2', idempotencyKey: 'late-key', state: 'IN_PROGRESS',
      recover: async () => latePending,
    };
    const { wrapper, queryClient } = await mountRoute({
      runtime,
      taskCreateApi: {
        createTask: () => new Promise((resolve) => { resolveCreate = resolve; }),
      },
    });
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('旧会话标题');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(resolveCreate).toBeTypeOf('function'));

    runtime.observeIdentity({
      userId: 'user-2', organizationId: 'org-2', capabilities: ['task.create'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await flushPromises();
    expect((wrapper.get('#task-title').element as HTMLInputElement).value).toBe('');
    expect(wrapper.text()).not.toContain('旧会话标题');
    resolveCreate?.(latePending);
    await flushPromises();

    expect((wrapper.get('#task-title').element as HTMLInputElement).value).toBe('');
    expect(wrapper.text()).not.toContain('任务已创建');
    expect(wrapper.text()).not.toContain('等待创建结果');
    expect(runtime.pendingCommands.list()).toEqual([]);
    wrapper.unmount();
    queryClient.clear();
  });

  it('clears prior problems and receipts when the session context changes', async () => {
    const receipt: SucceededReceipt = {
      kind: 'succeeded-receipt', operationId: 'createTaskV2', resourceType: 'TASK',
      resourceId: taskId, resultHref: null, hydration: 'refresh-required',
    };
    const createTask = vi.fn<TaskCreateApi['createTask']>()
      .mockRejectedValueOnce({ type: 'about:blank', title: '当前组不可见', status: 403, code: 'PERMISSION_DENIED' })
      .mockResolvedValueOnce(receipt);
    const runtime = createTaskRuntime(async () => { throw new Error('The mocked create API is used for this state reset.'); });
    const { wrapper, queryClient } = await mountRoute({
      runtime, taskCreateApi: { createTask },
    });
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true));
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('旧身份草稿');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('当前组不可见');

    runtime.observeIdentity({
      userId: 'user-2', organizationId: 'org-2', capabilities: ['task.create'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await flushPromises();
    expect((wrapper.get('#task-title').element as HTMLInputElement).value).toBe('');
    expect(wrapper.text()).not.toContain('当前组不可见');
    await wrapper.get('#task-type').setValue('FOLLOW_UP');
    await wrapper.get('#task-title').setValue('新身份任务');
    await wrapper.get('#task-owner-group').setValue(groupId);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain(`编号 ${taskId}`);

    runtime.observeIdentity({
      userId: 'user-3', organizationId: 'org-3', capabilities: ['task.create'],
      scopeSummary: {}, authzVersion: 1, serverSessionEpoch: 1,
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('任务已创建');
    expect((wrapper.get('#task-title').element as HTMLInputElement).value).toBe('');
    wrapper.unmount();
    queryClient.clear();
  });
});
