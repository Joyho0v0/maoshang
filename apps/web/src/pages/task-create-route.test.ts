import { flushPromises, mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { ADMIN_API_KEY, type AdminApi } from '../core/admin-api';
import { TASK_CREATE_API_KEY, type TaskCreateApi, type TaskCreateResourceResult } from '../core/task-create-api';
import { SessionRuntime } from '../core/session-runtime';
import type { PendingCommand, SessionSnapshot, SucceededReceipt } from '../core/types';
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
  getCurrentOrganizationTree?: AdminApi['getCurrentOrganizationTree'];
  pendingCommands?: PendingCommand[];
}) {
  const runtime = {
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
        [TASK_CREATE_API_KEY]: { createTask } satisfies TaskCreateApi,
        [ADMIN_API_KEY]: adminApi,
      },
    },
  });
  await flushPromises();
  return { wrapper, router, queryClient, createTask, adminApi };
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
});
