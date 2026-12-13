import { flushPromises, mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { TASK_READ_API_KEY, type TaskReadApi } from '../core/task-read-api';
import { taskDetailFixture } from '../core/task-read-fixtures';
import type { SessionRuntime } from '../core/session-runtime';
import TasksListRoute from './TasksListRoute.vue';

describe('TasksListRoute', () => {
  it('sends filters and opaque cursor, then navigates to the selected detail', async () => {
    const listTasks = vi.fn()
      .mockResolvedValueOnce({ data: [taskDetailFixture], page: { nextCursor: 'opaque-next', hasNext: true } })
      .mockResolvedValue({ data: [taskDetailFixture], page: { nextCursor: null, hasNext: false } });
    const api: TaskReadApi = {
      listTasks,
      getTask: vi.fn(),
      listTaskActivity: vi.fn(),
    };
    const runtime = {
      snapshot: {
        status: 'authenticated' as const,
        epoch: 4,
        identity: {
          userId: 'user-1', organizationId: 'org-1', capabilities: ['task.read'],
          scopeSummary: { groups: ['group-1'] }, authzVersion: 2, serverSessionEpoch: 4,
        },
      },
      subscribe: () => () => undefined,
    } as unknown as SessionRuntime;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/tasks', component: TasksListRoute },
        { path: '/tasks/:taskId', name: 'task-detail', component: { template: '<p>详情路由</p>' } },
      ],
    });
    await router.push('/tasks');
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    expect(listTasks).toHaveBeenCalledWith({ 'page[size]': 20, sort: 'dueAt,id' });
    await wrapper.get('[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(listTasks).toHaveBeenCalledTimes(2));
    expect(listTasks).toHaveBeenLastCalledWith({ 'page[size]': 20, 'page[after]': 'opaque-next', sort: 'dueAt,id' });

    await wrapper.get('[aria-label="按状态筛选"]').setValue('TODO');
    await vi.waitFor(() => expect(listTasks).toHaveBeenCalledTimes(3));
    expect(listTasks).toHaveBeenLastCalledWith({ 'page[size]': 20, 'filter[status]': ['TODO'], sort: 'dueAt,id' });
    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    await wrapper.get('.tasks-list__open').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe(`/tasks/${taskDetailFixture.id}`);
    wrapper.unmount();
    queryClient.clear();
  });
});
