import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import { taskDetailFixture } from '../core/task-read-fixtures';
import TasksListPage from './TasksListPage.vue';

describe('TasksListPage', () => {
  it('offers manual task creation only when task.create is available', async () => {
    const wrapper = mount(TasksListPage, {
      props: {
        state: 'ready', tasks: [], filters: { preset: '', sort: 'dueAt,id' }, urlWarning: '',
        hasNext: false, hasPrevious: false, canCreateTask: true,
      },
    });

    await wrapper.get('[aria-label="新建任务"]').trigger('click');
    expect(wrapper.emitted('create-task')).toHaveLength(1);
    await wrapper.setProps({ canCreateTask: false });
    expect(wrapper.find('[aria-label="新建任务"]').exists()).toBe(false);
  });

  it('shows server page results and emits detail navigation for the selected task', async () => {
    const wrapper = mount(TasksListPage, {
      props: {
        state: 'ready', tasks: [taskDetailFixture], filters: { preset: '', sort: 'dueAt,id' }, urlWarning: '',
        hasNext: true, hasPrevious: false,
      },
    });

    expect(wrapper.text()).toContain(taskDetailFixture.title);
    expect(wrapper.get('[aria-label="按状态筛选"]').element.tagName).toBe('SELECT');
    await wrapper.get('.tasks-list__open').trigger('click');
    expect(wrapper.emitted('open-task')).toEqual([[taskDetailFixture.id]]);
    await wrapper.get('[aria-label="下一页"]').trigger('click');
    expect(wrapper.emitted('next')).toHaveLength(1);
  });

  it('clears task rows when access is unavailable', () => {
    const wrapper = mount(TasksListPage, {
      props: {
        state: 'forbidden', tasks: [taskDetailFixture], filters: { preset: '', sort: 'dueAt,id' }, urlWarning: '',
        hasNext: false, hasPrevious: false,
      },
    });
    expect(wrapper.text()).toContain('当前身份无权访问');
    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
  });

  it('offers retry and a return path after a cursor page fails', async () => {
    const retry = vi.fn();
    const wrapper = mount(TasksListPage, {
      props: {
        state: 'error', tasks: [], filters: { preset: '', sort: 'dueAt,id' }, urlWarning: '',
        hasNext: false, hasPrevious: true,
      },
      attrs: { onRetry: retry },
    });

    expect(wrapper.text()).not.toContain(taskDetailFixture.title);
    expect(wrapper.get('[aria-label="上一页"]').attributes('disabled')).toBeUndefined();
    await wrapper.get('[aria-label="重试任务列表"]').trigger('click');
    expect(retry).toHaveBeenCalledOnce();
    await wrapper.get('[aria-label="上一页"]').trigger('click');
    expect(wrapper.emitted('previous')).toHaveLength(1);
  });
});
