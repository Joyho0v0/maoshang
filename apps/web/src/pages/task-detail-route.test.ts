import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { TASK_READ_API_KEY, type TaskReadApi } from '../core/task-read-api';
import { taskDetailFixture, taskActivityFixture } from '../core/task-read-fixtures';
import TaskDetailRoute from './TaskDetailRoute.vue';

describe('TaskDetailRoute', () => {
  it('removes cached task, dependency, and activity data after the read is forbidden', async () => {
    const api: TaskReadApi = {
      getTask: vi.fn()
        .mockResolvedValueOnce(taskDetailFixture)
        .mockRejectedValueOnce(new DomainApiError({
          problem: { type: 'about:blank', title: 'Forbidden', status: 403, code: 'FORBIDDEN' },
        })),
      listTaskActivity: vi.fn().mockResolvedValue(taskActivityFixture),
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
    });
    await router.push(`/tasks/${taskDetailFixture.id}`);
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    await queryClient.invalidateQueries({ queryKey: ['task-detail', taskDetailFixture.id], exact: true });
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前身份无权访问'));

    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    expect(wrapper.text()).not.toContain('可见的前置任务');
    expect(wrapper.text()).not.toContain('仅本地任务活动');
    expect(api.getTask).toHaveBeenCalledTimes(2);
  });

  it('keeps task details while clearing only activity after activity access is forbidden', async () => {
    const api: TaskReadApi = {
      getTask: vi.fn().mockResolvedValue(taskDetailFixture),
      listTaskActivity: vi.fn().mockRejectedValue(new DomainApiError({
        problem: { type: 'about:blank', title: 'Forbidden', status: 403, code: 'FORBIDDEN' },
      })),
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
    });
    await router.push(`/tasks/${taskDetailFixture.id}`);
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('无权读取任务活动'));

    expect(wrapper.text()).toContain(taskDetailFixture.title);
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).not.toContain('仅本地任务活动');
    await flushPromises();
  });
});
