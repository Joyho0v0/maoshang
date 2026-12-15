import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types'
import TaskDetailPage from './TaskDetailPage.vue'

type TaskSummary = Pick<components['schemas']['TaskV2'], 'title' | 'status' | 'progress' | 'priority' | 'description' | 'dueAt' | 'taskType'>
type ActivityItem = components['schemas']['ActivityItemV2']

const task: TaskSummary = {
  title: 'Prepare shipment documents',
  status: 'IN_PROGRESS',
  progress: 37,
  priority: 'HIGH',
  description: 'Prepare the shipping packet.',
  dueAt: '2026-12-20T00:00:00Z',
  taskType: 'DOCUMENT_PREPARATION',
}

const dependencies = [
  { visibility: 'VISIBLE', taskId: 'task-0', title: 'Confirm order', status: 'COMPLETED', blocking: false },
  { visibility: 'REDACTED', blocking: true },
] as const

const activities: ActivityItem[] = [
  {
    id: 'activity-1',
    action: 'TASK_STARTED',
    actor: { visibility: 'VISIBLE', id: 'actor-1', label: 'Lin' },
    reason: null,
    note: 'Started work',
    occurredAt: '2026-12-10T09:00:00Z',
    requestId: 'request-secret-1',
  },
]

describe('TaskDetailPage', () => {
  it('shows the authoritative task summary, ordered dependencies, and activity', () => {
    const wrapper = mount(TaskDetailPage, {
      props: { state: 'ready', task, dependencies: [...dependencies], activities },
    })

    expect(wrapper.get('h1').text()).toBe('Prepare shipment documents')
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('37')
    expect(wrapper.text()).toContain('IN_PROGRESS')
    expect(wrapper.text()).toContain('Confirm order')
    expect(wrapper.text()).toContain('不可见的前置任务')
    expect(wrapper.text()).toContain('Started work')
    expect(wrapper.html()).not.toContain('request-secret-1')
    expect(wrapper.find('a, button, input').exists()).toBe(false)
  })

  it('delegates empty dependency and activity collections to their child empty states', () => {
    const wrapper = mount(TaskDetailPage, {
      props: { state: 'ready', task, dependencies: [], activities: [] },
    })

    expect(wrapper.text()).toContain('暂无前置任务')
    expect(wrapper.text()).toContain('暂无活动记录')
  })

  it.each([
    ['empty', '任务不可见'],
    ['forbidden', '当前身份无权访问'],
    ['error', '任务读取失败'],
  ] as const)('clears previously displayed data when page state alone changes to %s', async (state, heading) => {
    const wrapper = mount(TaskDetailPage, {
      props: { state: 'ready', task, dependencies: [...dependencies], activities },
    })

    await wrapper.setProps({ state })

    expect(wrapper.text()).toContain(heading)
    expect(wrapper.text()).not.toContain('Prepare shipment documents')
    expect(wrapper.text()).not.toContain('Confirm order')
    expect(wrapper.text()).not.toContain('Started work')
  })

  it.each([
    ['forbidden', '无权读取任务活动'],
    ['error', '活动记录读取失败'],
  ] as const)('clears only activity and identifies the activity read %s state', async (activityState, heading) => {
    const wrapper = mount(TaskDetailPage, {
      props: { state: 'ready', task, dependencies: [...dependencies], activities, activityState: 'ready' },
    })

    await wrapper.setProps({ activityState })

    expect(wrapper.text()).toContain('Prepare shipment documents')
    expect(wrapper.text()).toContain(heading)
    expect(wrapper.text()).toContain('Confirm order')
    expect(wrapper.text()).not.toContain('Started work')
  })

  it.each(['ready', 'loading', 'empty', 'forbidden', 'error', 'offline'] as const)(
    'uses one host main landmark and exactly one page heading for %s state', (state) => {
      const wrapper = mount(TaskDetailPage, {
        props: { state, task, dependencies: [...dependencies], activities },
      })
      const hostMain = document.createElement('main')
      hostMain.id = 'main-content'
      hostMain.appendChild(wrapper.element)

      expect(hostMain.querySelectorAll('main')).toHaveLength(0)
      expect(hostMain.querySelectorAll('h1')).toHaveLength(1)
    },
  )
})
