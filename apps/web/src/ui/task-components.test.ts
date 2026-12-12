import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TaskActivityFeed from './TaskActivityFeed.vue'
import TaskDependencyList from './TaskDependencyList.vue'

describe('TaskDependencyList', () => {
  it('renders visible dependency fields and preserves the supplied order', () => {
    const wrapper = mount(TaskDependencyList, {
      props: {
        dependencies: [
          { visibility: 'VISIBLE', taskId: 'task-visible-1', title: 'First', status: 'IN_PROGRESS', blocking: true },
          { visibility: 'VISIBLE', taskId: 'task-visible-2', title: 'Second', status: 'COMPLETED', blocking: false },
        ],
      },
    })

    expect(wrapper.find('ul').exists()).toBe(true)
    expect(wrapper.text()).toContain('First')
    expect(wrapper.text()).toContain('进行中')
    expect(wrapper.text()).toContain('阻塞中')
    expect(wrapper.text().indexOf('First')).toBeLessThan(wrapper.text().indexOf('Second'))
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('redacts hidden fields and never infers completion from redaction', () => {
    const redactedWithUntrustedHiddenFields = {
      visibility: 'REDACTED' as const,
      blocking: true,
      taskId: 'hidden-task-id-7f9d',
      title: 'hidden-title-never-render',
      status: 'COMPLETED' as const,
    }

    const wrapper = mount(TaskDependencyList, {
      props: {
        dependencies: [
          { visibility: 'VISIBLE', taskId: 'visible-1', title: 'Visible Alpha', status: 'TODO', blocking: true },
          redactedWithUntrustedHiddenFields,
          { visibility: 'VISIBLE', taskId: 'visible-2', title: 'Visible Omega', status: 'CANCELLED', blocking: true },
        ],
      },
    })

    const rows = wrapper.findAll('li')
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.findAll('span').map((span) => span.text()))).toEqual([
      ['Visible Alpha', '待处理', '阻塞中'],
      ['不可见的前置任务', '阻塞中'],
      ['Visible Omega', '已取消', '阻塞中'],
    ])
    expect(wrapper.text()).not.toContain('已完成')
    expect(wrapper.html()).not.toContain('hidden-task-id-7f9d')
    expect(wrapper.html()).not.toContain('hidden-title-never-render')
    expect(wrapper.html()).not.toContain('taskId')
    expect(wrapper.find('a, button, input').exists()).toBe(false)
  })

  it('shows an empty state and renders the complete 100 item collection', () => {
    const empty = mount(TaskDependencyList, { props: { dependencies: [] } })
    expect(empty.text()).toContain('暂无前置任务')

    const dependencies = Array.from({ length: 100 }, (_, index) => ({
      visibility: 'VISIBLE' as const,
      taskId: `task-${index}`,
      title: `Task ${index}`,
      status: 'TODO' as const,
      blocking: false,
    }))
    const wrapper = mount(TaskDependencyList, { props: { dependencies } })
    expect(wrapper.findAll('li')).toHaveLength(100)
    expect(wrapper.text()).toContain('Task 99')
  })
})

describe('TaskActivityFeed', () => {
  it('renders ordered activity as escaped text without exposing request IDs', () => {
    const wrapper = mount(TaskActivityFeed, {
      props: {
        activities: [
          {
            id: 'activity-1', action: 'TASK_CREATED',
            actor: { visibility: 'VISIBLE', id: 'actor-id', label: '<b>Ada</b>' },
            reason: '<strong>reason-marker</strong>', note: '<img src=x>note-marker', occurredAt: '2026-12-10T09:00:00Z', requestId: 'request-secret-1',
          },
          {
            id: 'activity-2', action: 'TASK_UPDATED',
            actor: { visibility: 'REDACTED', id: null, label: null },
            reason: 'second-reason-marker', note: 'second-note-marker', occurredAt: '2026-12-10T07:00:00Z', requestId: 'request-secret-2',
          },
          {
            id: 'activity-3', action: 'TASK_COMPLETED',
            actor: { visibility: 'VISIBLE', id: 'actor-id-3', label: 'Lin' },
            reason: 'third-reason-marker', note: 'third-note-marker', occurredAt: '2026-12-10T11:00:00Z', requestId: 'request-secret-3',
          },
        ],
      },
    })

    expect(wrapper.find('ol').exists()).toBe(true)
    const rows = wrapper.findAll('li')
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.find('time').text())).toEqual([
      '2026-12-10T09:00:00Z',
      '2026-12-10T07:00:00Z',
      '2026-12-10T11:00:00Z',
    ])
    expect(rows.map((row) => row.find('time').attributes('datetime'))).toEqual([
      '2026-12-10T09:00:00Z',
      '2026-12-10T07:00:00Z',
      '2026-12-10T11:00:00Z',
    ])
    expect(rows.map((row) => row.findAll('span')[0]?.text() ?? '')).toEqual([
      'TASK_CREATED',
      'TASK_UPDATED',
      'TASK_COMPLETED',
    ])
    expect(wrapper.text()).toContain('<b>Ada</b>')
    expect(wrapper.text()).toContain('<strong>reason-marker</strong>')
    expect(wrapper.text()).toContain('<img src=x>note-marker')
    expect(wrapper.text()).toContain('second-reason-marker')
    expect(wrapper.text()).toContain('second-note-marker')
    expect(wrapper.text()).toContain('third-reason-marker')
    expect(wrapper.text()).toContain('third-note-marker')
    expect(wrapper.find('b, strong').exists()).toBe(false)
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('已隐藏')
    expect(wrapper.html()).not.toContain('request-secret')
    expect(wrapper.html()).not.toContain('actor-id')
    expect(wrapper.html()).not.toContain('actor-id-3')
  })

  it('shows an empty state without inventing activity', () => {
    const wrapper = mount(TaskActivityFeed, { props: { activities: [] } })
    expect(wrapper.text()).toContain('暂无活动记录')
    expect(wrapper.findAll('li')).toHaveLength(0)
  })
})
