import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { TASK_READ_API_KEY, taskReadQueryKey, taskReadSessionContext, type TaskReadApi } from '../core/task-read-api';
import { taskDetailFixture, taskActivityFixture } from '../core/task-read-fixtures';
import type { SessionRuntime } from '../core/session-runtime';
import TaskDetailRoute from './TaskDetailRoute.vue';

function createSessionRuntime(queryClient: QueryClient): SessionRuntime {
  const runtime = {
    queryClient,
    snapshot: {
      status: 'authenticated' as const,
      epoch: 1,
      identity: {
        userId: 'user-1',
        organizationId: 'org-1',
        capabilities: ['task.read'],
        scopeSummary: {},
        authzVersion: 1,
        serverSessionEpoch: 1,
      },
    },
    subscribe: () => () => undefined,
    pendingCommands: { list: () => [] },
  };
  return runtime as unknown as SessionRuntime;
}

describe('TaskDetailRoute', () => {
  it('removes cached task, dependency, and activity data after the read is forbidden', async () => {
    const api: TaskReadApi = {
      listTasks: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
      getTask: vi.fn()
        .mockResolvedValueOnce(taskDetailFixture)
        .mockRejectedValueOnce(new DomainApiError({
          problem: { type: 'about:blank', title: 'Forbidden', status: 403, code: 'FORBIDDEN' },
        })),
      listTaskActivity: vi.fn().mockResolvedValue(taskActivityFixture),
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const runtime = createSessionRuntime(queryClient);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
    });
    await router.push(`/tasks/${taskDetailFixture.id}`);
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    const context = taskReadSessionContext(runtime.snapshot);
    if (context === undefined) throw new Error('Test session must be authenticated.');
    await queryClient.invalidateQueries({
      queryKey: taskReadQueryKey('tasks:detail', taskDetailFixture.id, context),
      exact: true,
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前身份无权访问'));

    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('仅本地任务活动');
    expect(api.getTask).toHaveBeenCalledTimes(2);
  });

  it('keeps task details while clearing only activity after activity access is forbidden', async () => {
    const api: TaskReadApi = {
      listTasks: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
      getTask: vi.fn().mockResolvedValue(taskDetailFixture),
      listTaskActivity: vi.fn().mockRejectedValue(new DomainApiError({
        problem: { type: 'about:blank', title: 'Forbidden', status: 403, code: 'FORBIDDEN' },
      })),
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const runtime = createSessionRuntime(queryClient);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
    });
    await router.push(`/tasks/${taskDetailFixture.id}`);
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('无权读取任务活动'));

    expect(wrapper.text()).toContain(taskDetailFixture.title);
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).not.toContain('仅本地任务活动');
    await flushPromises();
  });

  it('renders the hidden empty state for an unknown task without fixture content', async () => {
    const api: TaskReadApi = {
      listTasks: vi.fn().mockResolvedValue({ data: [], page: { nextCursor: null, hasNext: false } }),
      getTask: vi.fn().mockRejectedValue(new DomainApiError({
        problem: {
          type: 'urn:autoflow:problem:resource-not-found',
          title: 'Resource not found',
          status: 404,
          code: 'RESOURCE_NOT_FOUND',
          retryable: false,
        },
      })),
      listTaskActivity: vi.fn().mockResolvedValue(taskActivityFixture),
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const runtime = createSessionRuntime(queryClient);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
    });
    await router.push('/tasks/00000000-0000-4000-8000-000000000999');
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('任务不可见'));

    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('仅本地任务活动');
    expect(api.listTaskActivity).not.toHaveBeenCalled();
  });
});
