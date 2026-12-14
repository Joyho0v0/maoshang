import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskDependencyApi, TASK_DEPENDENCY_API_KEY } from '../core/task-dependency-api';
import { createTaskReadApi, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import type { ApiRequest, ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

const taskId = taskDetailFixture.id;
const candidateId = '00000000-0000-4000-8000-000000000908';

function identity(capabilities: string[]): SessionIdentity {
  return {
    userId: 'user-1', organizationId: 'org-1', capabilities,
    scopeSummary: { groupIds: ['group-1'] }, authzVersion: 1, serverSessionEpoch: 1,
  };
}

function taskWithDependencyCapabilities(dependencies = taskDetailFixture.dependencies) {
  return {
    ...taskDetailFixture,
    dependencies,
    capabilities: ['task.dependency', 'task.addDependency', 'task.removeDependency'],
    readonlyFields: [],
  };
}

async function mountTaskRoute(
  request: ContractAdapter['request'],
  sessionCapabilities = ['task.read', 'task.dependency', 'task.addDependency', 'task.removeDependency'],
) {
  const currentIdentity = identity(sessionCapabilities);
  const user: SessionUser = { id: currentIdentity.userId, organizationId: currentIdentity.organizationId, displayName: 'User 1' };
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: currentIdentity, csrfToken: 'csrf-token-123456789' }),
    login: async () => ({ user, identity: currentIdentity, csrfToken: 'csrf-token-123456789' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf-token-123456789' }),
    rotateCsrfV2: async () => ({ csrfToken: 'csrf-token-123456789' }),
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
        [TASK_DEPENDENCY_API_KEY]: createTaskDependencyApi(runtime),
      },
    },
  });
  await flushPromises();
  return { wrapper, runtime };
}

function button(wrapper: ReturnType<typeof mount>, label: string) {
  const found = wrapper.findAll('button').find((candidate) => candidate.text().trim() === label);
  if (found === undefined) throw new Error(`Missing button: ${label}`);
  return found;
}

describe('TaskDetailRoute task dependency commands', () => {
  it('adds one authorized current-list candidate after explicit confirmation with the detail ETag', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    let activityReads = 0;
    const candidate = { ...taskDetailFixture, id: candidateId, title: '候选前置任务', dependencies: [] };
    const updated = taskWithDependencyCapabilities([
      { visibility: 'VISIBLE', taskId: candidateId, title: '候选前置任务', status: 'TODO', blocking: true },
    ]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: detailReads === 1 ? taskWithDependencyCapabilities() : updated, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTasksV2') {
        const current = taskWithDependencyCapabilities();
        const alreadyLinked = { ...taskDetailFixture, id: '00000000-0000-4000-8000-000000000904', title: '已关联任务', dependencies: [] };
        return { status: 200, data: { data: [current, alreadyLinked, candidate], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'addTaskDependencyV2') {
        writes.push(request);
        return { status: 200, data: updated, headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').text())
      .toBe('候选前置任务');
    expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000904"]').exists()).toBe(false);
    expect(wrapper.find(`[aria-label="候选前置任务"] option[value="${taskId}"]`).exists()).toBe(false);
    await wrapper.get('[aria-label="候选前置任务"]').setValue(candidateId);
    await button(wrapper, '添加前置任务').trigger('click');
    expect(button(wrapper, '确认添加前置任务').exists()).toBe(true);
    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();

    expect(writes).toHaveLength(1);
    const addBody = typeof writes[0]?.body === 'string' ? JSON.parse(writes[0].body) as unknown : writes[0]?.body;
    expect(writes[0]).toMatchObject({
      operationId: 'addTaskDependencyV2', method: 'POST', etag: '"v1"',
    });
    expect(addBody).toEqual({ dependsOnTaskId: candidateId });
    expect(detailReads).toBeGreaterThanOrEqual(2);
    expect(activityReads).toBeGreaterThanOrEqual(2);
    expect(wrapper.text()).toContain('候选前置任务');
  });

  it('removes only a visible dependency after a nonempty reason and confirmation', async () => {
    const writes: ApiRequest[] = [];
    const initial = taskWithDependencyCapabilities();
    const updated = taskWithDependencyCapabilities([{ visibility: 'REDACTED', blocking: false }]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: initial, headers: { ETag: '"v4"' } };
      if (request.operationId === 'listTasksV2') return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        return { status: 200, data: updated, headers: { ETag: '"v5"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.findAll('button').filter((candidate) => candidate.text().includes('移除前置任务'))).toHaveLength(1);
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('  已不再依赖  ');
    await button(wrapper, '移除前置任务').trigger('click');
    await button(wrapper, '确认移除前置任务').trigger('click');
    await flushPromises();

    expect(writes).toHaveLength(1);
    const removeBody = typeof writes[0]?.body === 'string' ? JSON.parse(writes[0].body) as unknown : writes[0]?.body;
    expect(writes[0]).toMatchObject({
      operationId: 'removeTaskDependencyV2', method: 'DELETE', etag: '"v4"',
    });
    expect(writes[0]?.href).toContain(`/api/v2/tasks/${taskId}/dependencies/00000000-0000-4000-8000-000000000904`);
    expect(removeBody).toEqual({ reason: '已不再依赖' });
    expect(wrapper.text()).toContain('不可见的前置任务');
  });

  it('keeps the dependency controls hidden without task.dependency permission and sends no write', async () => {
    const writes: ApiRequest[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithDependencyCapabilities(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2' || request.operationId === 'removeTaskDependencyV2') writes.push(request);
      if (request.operationId === 'listTasksV2') throw new Error('Unauthorized session should not load dependency candidates.');
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, ['task.read']);

    expect(wrapper.find('[aria-label="候选前置任务"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('移除前置任务'))).toBe(false);
    expect(writes).toHaveLength(0);
  });

  it('refreshes a conflict and requires a new explicit confirmation with the current ETag', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const candidate = { ...taskDetailFixture, id: candidateId, title: '候选前置任务', dependencies: [] };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: taskWithDependencyCapabilities(),
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') {
        return { status: 200, data: { data: [taskWithDependencyCapabilities(), candidate], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2') {
        writes.push(request);
        if (writes.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', requestId: 'dependency-412', retryable: false,
          } });
        }
        return { status: 200, data: taskWithDependencyCapabilities(), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').exists()).toBe(true));
    await wrapper.get('[aria-label="候选前置任务"]').setValue(candidateId);
    await button(wrapper, '添加前置任务').trigger('click');
    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();

    expect(writes).toHaveLength(1);
    expect(writes[0]?.headers?.['If-Match']).toBe('"v1"');
    expect(detailReads).toBe(2);
    expect(button(wrapper, '确认添加前置任务').exists()).toBe(true);

    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();

    expect(writes).toHaveLength(2);
    expect(writes.map((request) => request.headers?.['If-Match'])).toEqual(['"v1"', '"v2"']);
    expect(writes[1]?.idempotencyKey).not.toBe(writes[0]?.idempotencyKey);
    expect(wrapper.text()).toContain('依赖变更已确认');
  });

  it('keeps a hidden 404 recovery isolated until a current detail read succeeds, without another POST', async () => {
    const requests: ApiRequest[] = [];
    let detailReads = 0;
    let activityReads = 0;
    let currentTaskVisible = false;
    const initial = taskWithDependencyCapabilities();
    const current = {
      ...taskWithDependencyCapabilities(),
      title: '当前授权下的新任务详情',
      dependencies: [{ visibility: 'VISIBLE' as const, taskId: candidateId, title: '新前置任务', status: 'TODO' as const, blocking: true }],
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) return { status: 200, data: initial, headers: { ETag: '"v1"' } };
        if (detailReads === 2 && !currentTaskVisible) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:not-found', title: 'Resource not found', status: 404,
            code: 'RESOURCE_NOT_FOUND', requestId: 'dependency-hidden-404', retryable: false,
          } });
        }
        return { status: 200, data: current, headers: { ETag: '"v2"' } };
      }
      if (request.operationId === 'listTasksV2') {
        const candidate = { ...taskDetailFixture, id: candidateId, title: '候选前置任务', dependencies: [] };
        return { status: 200, data: { data: [initial, candidate], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'addTaskDependencyV2') return { status: 202, data: {}, headers: {} };
      if (request.operationId === 'getCommandStatusV2') {
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:not-found', title: 'Resource not found', status: 404,
          code: 'RESOURCE_NOT_FOUND', requestId: 'dependency-status-hidden-404', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').exists()).toBe(true));
    await wrapper.get('[aria-label="候选前置任务"]').setValue(candidateId);
    await button(wrapper, '添加前置任务').trigger('click');
    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();
    expect(button(wrapper, '查询依赖变更结果').exists()).toBe(true);
    await button(wrapper, '查询依赖变更结果').trigger('click');
    await flushPromises();

    expect(requests.filter((request) => request.operationId === 'addTaskDependencyV2')).toHaveLength(1);
    const post = requests.find((request) => request.operationId === 'addTaskDependencyV2');
    const status = requests.find((request) => request.operationId === 'getCommandStatusV2');
    expect(status?.headers?.['X-Command-Operation']).toBe('addTaskDependencyV2');
    expect(status?.idempotencyKey).toBe(post?.idempotencyKey);
    expect(detailReads).toBe(2);
    expect(wrapper.text()).toContain('无法确认依赖变更结果');
    expect(wrapper.text()).not.toContain(initial.title);
    expect(wrapper.text()).not.toContain('不可见的前置任务');
    expect(activityReads).toBe(1);
    expect(wrapper.find('[aria-label="候选前置任务"]').exists()).toBe(false);

    currentTaskVisible = true;
    await button(wrapper, '重试读取最新详情').trigger('click');
    await flushPromises();

    expect(detailReads).toBe(3);
    expect(wrapper.text()).toContain('无法确认依赖变更结果');
    expect(wrapper.text()).toContain('当前授权下的新任务详情');
    expect(wrapper.text()).toContain('新前置任务');
    expect(activityReads).toBe(2);
    expect(requests.filter((request) => request.operationId === 'addTaskDependencyV2')).toHaveLength(1);
  });
});
