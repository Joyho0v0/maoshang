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
    expect(router.currentRoute.value.fullPath).toBe(`/tasks/${taskDetailFixture.id}?status=TODO`);
    wrapper.unmount();
    queryClient.clear();
  });

  it('does not request or retain tasks after task.read is revoked', async () => {
    let currentSnapshot = {
      status: 'authenticated' as const,
      epoch: 4,
      identity: {
        userId: 'user-1', organizationId: 'org-1', capabilities: ['task.read'] as string[],
        scopeSummary: { groups: ['group-1'] }, authzVersion: 2, serverSessionEpoch: 4,
      },
    };
    let notify: ((snapshot: typeof currentSnapshot) => void) | undefined;
    const runtime = {
      get snapshot() { return currentSnapshot; },
      subscribe: (listener: typeof notify) => { notify = listener; return () => undefined; },
    } as unknown as SessionRuntime;
    const listTasks = vi.fn().mockResolvedValue({
      data: [taskDetailFixture], page: { nextCursor: null, hasNext: false },
    });
    const api: TaskReadApi = { listTasks, getTask: vi.fn(), listTaskActivity: vi.fn() };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/tasks', component: TasksListRoute }],
    });
    await router.push('/tasks');
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    currentSnapshot = { ...currentSnapshot, identity: { ...currentSnapshot.identity, capabilities: [] } };
    notify?.(currentSnapshot);
    await flushPromises();
    expect(listTasks).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('当前身份无权访问');
    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    wrapper.unmount();
    queryClient.clear();
  });

  it('does not issue a list request on a direct route without task.read', async () => {
    const listTasks = vi.fn();
    const runtime = {
      snapshot: {
        status: 'authenticated' as const,
        epoch: 4,
        identity: {
          userId: 'user-1', organizationId: 'org-1', capabilities: [],
          scopeSummary: { groups: ['group-1'] }, authzVersion: 3, serverSessionEpoch: 4,
        },
      },
      subscribe: () => () => undefined,
    } as unknown as SessionRuntime;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/tasks', component: TasksListRoute }] });
    await router.push('/tasks');
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: {
          'session-runtime': runtime,
          [TASK_READ_API_KEY]: { listTasks, getTask: vi.fn(), listTaskActivity: vi.fn() } satisfies TaskReadApi,
        },
      },
    });

    await flushPromises();
    expect(listTasks).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('当前身份无权访问');
    wrapper.unmount();
    queryClient.clear();
  });

  it('recovers from a failed opaque cursor page by retrying or returning to the visited page', async () => {
    const listTasks = vi.fn()
      .mockResolvedValueOnce({ data: [taskDetailFixture], page: { nextCursor: 'opaque-next', hasNext: true } })
      .mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }))
      .mockResolvedValue({ data: [taskDetailFixture], page: { nextCursor: null, hasNext: false } });
    const api: TaskReadApi = { listTasks, getTask: vi.fn(), listTaskActivity: vi.fn() };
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
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/tasks', component: TasksListRoute }] });
    await router.push('/tasks');
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    await wrapper.get('[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.find('[aria-label="重试任务列表"]').exists()).toBe(true));
    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    await wrapper.get('[aria-label="重试任务列表"]').trigger('click');
    await vi.waitFor(() => expect(listTasks).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    wrapper.unmount();
    queryClient.clear();
  });

  it('returns to the prior page after the server rejects an invalid cursor', async () => {
    const listTasks = vi.fn()
      .mockResolvedValueOnce({ data: [taskDetailFixture], page: { nextCursor: 'expired-cursor', hasNext: true } })
      .mockRejectedValueOnce(Object.assign(new Error('invalid cursor'), { status: 400 }));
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
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/tasks', component: TasksListRoute }] });
    await router.push('/tasks');
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: {
          'session-runtime': runtime,
          [TASK_READ_API_KEY]: { listTasks, getTask: vi.fn(), listTaskActivity: vi.fn() } satisfies TaskReadApi,
        },
      },
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    await wrapper.get('[aria-label="下一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.find('[aria-label="重试任务列表"]').exists()).toBe(true));
    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    await wrapper.get('[aria-label="上一页"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    expect(listTasks).toHaveBeenCalledTimes(3);
    expect(listTasks).toHaveBeenLastCalledWith({ 'page[size]': 20, sort: 'dueAt,id' });
    wrapper.unmount();
    queryClient.clear();
  });

  it.each([
    ['mine', { 'filter[assigneeId]': 'user-1' }],
    ['team', {}],
    ['system', { 'filter[origin]': ['SYSTEM'] }],
    ['completed', { 'filter[status]': ['COMPLETED'] }],
  ])('maps the %s URL preset to the frozen server filters', async (preset, expectedFilters) => {
    const listTasks = vi.fn().mockResolvedValue({
      data: [taskDetailFixture], page: { nextCursor: null, hasNext: false },
    });
    const api: TaskReadApi = { listTasks, getTask: vi.fn(), listTaskActivity: vi.fn() };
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
      routes: [{ path: '/tasks', component: TasksListRoute }],
    });
    await router.push(`/tasks?preset=${preset}&sort=-updatedAt%2C-id`);
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });

    await vi.waitFor(() => expect(listTasks).toHaveBeenCalledOnce());
    expect(listTasks).toHaveBeenCalledWith({
      'page[size]': 20, ...expectedFilters, sort: '-updatedAt,-id',
    });
    expect((wrapper.get('[aria-label="任务排序"]').element as HTMLSelectElement).value).toBe('-updatedAt,-id');
    wrapper.unmount();
    queryClient.clear();
  });
});
