import { flushPromises, mount } from '@vue/test-utils';
import { focusManager, VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DomainApiError } from '../core/domain-api';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskDependencyApi, TASK_DEPENDENCY_API_KEY } from '../core/task-dependency-api';
import { createTaskReadApi, TASK_READ_API_KEY, type TaskPageV2, type TaskV2 } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import type { ApiRequest, ContractAdapter, HttpResponse, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

const taskId = taskDetailFixture.id;
const candidateId = '00000000-0000-4000-8000-000000000908';

function identity(capabilities: string[]): SessionIdentity {
  return {
    userId: 'user-1', organizationId: 'org-1', capabilities,
    scopeSummary: { groupIds: ['group-1'] }, authzVersion: 1, serverSessionEpoch: 1,
  };
}

function taskWithDependencyCapabilities(
  dependencies = taskDetailFixture.dependencies,
  capabilities: TaskV2['capabilities'] = ['task.addDependency', 'task.removeDependency'],
): TaskV2 {
  return {
    ...taskDetailFixture,
    dependencies,
    capabilities,
    readonlyFields: [],
  };
}

async function mountTaskRoute(
  request: ContractAdapter['request'],
  sessionCapabilities = ['task.read', 'task.dependency'],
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
  return { wrapper, runtime, router };
}

function button(wrapper: ReturnType<typeof mount>, label: string) {
  const found = wrapper.findAll('button').find((candidate) => candidate.text().trim() === label);
  if (found === undefined) throw new Error(`Missing button: ${label}`);
  return found;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function taskListResponse(
  data: TaskV2[],
  nextCursor: string | null,
  hasNext: boolean,
): HttpResponse<TaskPageV2> {
  return { status: 200, data: { data, page: { nextCursor, hasNext } }, headers: {} };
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

  it('uses the task resource capabilities independently for add and remove', async () => {
    const addOnly = taskWithDependencyCapabilities(taskDetailFixture.dependencies, ['task.addDependency']);
    const { wrapper: addWrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: addOnly, headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTasksV2') return {
        status: 200,
        data: { data: [{ ...taskDetailFixture, id: candidateId, title: '候选任务' }], page: { nextCursor: null, hasNext: false } },
        headers: {},
      };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });
    await vi.waitFor(() => expect(addWrapper.find('[aria-label="候选前置任务"]').exists()).toBe(true));
    expect(addWrapper.findAll('button').some((item) => item.text().includes('移除前置任务'))).toBe(false);

    const removeOnly = taskWithDependencyCapabilities(taskDetailFixture.dependencies, ['task.removeDependency']);
    const { wrapper: removeWrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: removeOnly, headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'listTasksV2') throw new Error('Remove-only resource must not load add candidates.');
      throw new Error(`Unexpected operation ${request.operationId}`);
    });
    await vi.waitFor(() => expect(removeWrapper.findAll('button').some((item) => item.text() === '移除前置任务')).toBe(true));
    expect(removeWrapper.find('[aria-label="候选前置任务"]').exists()).toBe(false);
  });

  it('keeps both dependency writes unavailable without a strong detail ETag', async () => {
    const writes: ApiRequest[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: taskWithDependencyCapabilities(), headers: { ETag: 'W/"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2' || request.operationId === 'removeTaskDependencyV2') writes.push(request);
      if (request.operationId === 'listTasksV2') throw new Error('A weak detail ETag must keep dependency writes disabled.');
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.find('[aria-label="候选前置任务"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((item) => item.text().includes('移除前置任务'))).toBe(false);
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

  it('keeps an add conflict bound to add while a separate remove draft remains open', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const existingDependencyId = '00000000-0000-4000-8000-000000000904';
    const initial = taskWithDependencyCapabilities([{
      visibility: 'VISIBLE', taskId: existingDependencyId, title: '现有前置任务', status: 'TODO', blocking: true,
    }]);
    const candidate = { ...taskDetailFixture, id: candidateId, title: '新前置任务', dependencies: [] };
    const updated = taskWithDependencyCapabilities([
      ...initial.dependencies,
      { visibility: 'VISIBLE', taskId: candidateId, title: '新前置任务', status: 'TODO', blocking: true },
    ]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return { status: 200, data: initial, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTasksV2') return {
        status: 200,
        data: { data: [initial, candidate], page: { nextCursor: null, hasNext: false } },
        headers: {},
      };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2') {
        writes.push(request);
        if (writes.length === 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
          code: 'PRECONDITION_FAILED', requestId: 'add-dependency-412', retryable: false,
        } });
        return { status: 200, data: updated, headers: { ETag: '"v3"' } };
      }
      if (request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        return { status: 200, data: updated, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').exists()).toBe(true));
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('不再依赖');
    await wrapper.get('[aria-label="候选前置任务"]').setValue(candidateId);
    await button(wrapper, '添加前置任务').trigger('click');
    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();

    expect(detailReads).toBe(2);
    expect(writes.filter((request) => request.operationId === 'addTaskDependencyV2')).toHaveLength(1);
    expect(writes.filter((request) => request.operationId === 'removeTaskDependencyV2')).toHaveLength(0);
    expect(button(wrapper, '确认添加前置任务').exists()).toBe(true);
    expect(wrapper.findAll('button').some((item) => item.text() === '确认移除前置任务')).toBe(false);

    await button(wrapper, '确认添加前置任务').trigger('click');
    await flushPromises();

    const addWrites = writes.filter((request) => request.operationId === 'addTaskDependencyV2');
    expect(addWrites.map((request) => request.headers?.['If-Match'])).toEqual(['"v1"', '"v2"']);
    expect(writes.filter((request) => request.operationId === 'removeTaskDependencyV2')).toHaveLength(0);
  });

  it('re-confirms the same remove edge and reason after a precondition refresh', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const initial = taskWithDependencyCapabilities();
    const latestVisibleDependency = taskWithDependencyCapabilities([{
      visibility: 'VISIBLE', taskId: '00000000-0000-4000-8000-000000000904',
      title: '最新可见前置任务', status: 'TODO', blocking: true,
    }]);
    const updated = taskWithDependencyCapabilities([{ visibility: 'REDACTED', blocking: false }]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? initial : latestVisibleDependency,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        if (writes.length === 1) throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
          code: 'PRECONDITION_FAILED', requestId: 'remove-dependency-412', retryable: false,
        } });
        return { status: 200, data: updated, headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('  已完成前置工作  ');
    await button(wrapper, '移除前置任务').trigger('click');
    await button(wrapper, '确认移除前置任务').trigger('click');
    await flushPromises();

    expect(detailReads).toBe(2);
    expect(writes).toHaveLength(1);
    expect(button(wrapper, '确认移除前置任务').exists()).toBe(true);
    expect(wrapper.text()).toContain('确认从 最新可见前置任务 移除前置依赖？');
    expect(wrapper.text()).not.toContain('确认从 可见的前置任务 移除前置依赖？');
    await button(wrapper, '确认移除前置任务').trigger('click');
    await flushPromises();

    expect(writes).toHaveLength(2);
    expect(writes.map((request) => request.headers?.['If-Match'])).toEqual(['"v1"', '"v2"']);
    expect(writes.map((request) => new URL(request.href, 'http://localhost').pathname)).toEqual([
      `/api/v2/tasks/${taskId}/dependencies/00000000-0000-4000-8000-000000000904`,
      `/api/v2/tasks/${taskId}/dependencies/00000000-0000-4000-8000-000000000904`,
    ]);
    expect(writes.map((request) => typeof request.body === 'string' ? JSON.parse(request.body) as unknown : request.body))
      .toEqual([{ reason: '已完成前置工作' }, { reason: '已完成前置工作' }]);
  });

  it('clears a remove draft when a precondition refresh redacts the dependency and revokes removal', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const visibleDependencyTask = taskWithDependencyCapabilities([
      {
        visibility: 'VISIBLE', taskId: '00000000-0000-4000-8000-000000000904',
        title: '此前可见的前置任务', status: 'TODO', blocking: true,
      },
    ]);
    const redactedDependencyTask = taskWithDependencyCapabilities([
      { visibility: 'REDACTED', blocking: true },
    ], []);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? visibleDependencyTask : redactedDependencyTask,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') {
        return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
          code: 'PRECONDITION_FAILED', requestId: 'remove-dependency-redacted-412', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.text()).toContain('此前可见的前置任务');
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('不再需要该前置任务');
    await button(wrapper, '移除前置任务').trigger('click');
    await button(wrapper, '确认移除前置任务').trigger('click');
    await flushPromises();

    expect(detailReads).toBe(2);
    expect(writes).toHaveLength(1);
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).toContain('阻塞中');
    expect(wrapper.text()).not.toContain('此前可见的前置任务');
    expect(wrapper.text()).not.toContain('确认从');
    expect(wrapper.find('[aria-label="移除原因"]').exists()).toBe(false);
  });

  it('clears a remove draft when a normal focus refresh redacts the dependency and revokes removal', async () => {
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    const visibleDependencyTask = taskWithDependencyCapabilities([
      {
        visibility: 'VISIBLE', taskId: '00000000-0000-4000-8000-000000000904',
        title: '此前可见的前置任务', status: 'TODO', blocking: true,
      },
    ]);
    const redactedDependencyTask = taskWithDependencyCapabilities([
      { visibility: 'REDACTED', blocking: true },
    ], []);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? visibleDependencyTask : redactedDependencyTask,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') {
        return { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'removeTaskDependencyV2') writes.push(request);
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.text()).toContain('此前可见的前置任务');
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('不再需要该前置任务');

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await flushPromises();

    expect(writes).toHaveLength(0);
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).toContain('阻塞中');
    expect(wrapper.text()).not.toContain('此前可见的前置任务');
    expect(wrapper.find('[aria-label="移除原因"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('确认移除前置任务'))).toBe(false);
  });

  it('isolates cached candidates as soon as focus detail redacts a previously visible dependency', async () => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    let detailReads = 0;
    let candidateListReads = 0;
    const staleTargetId = '00000000-0000-4000-8000-000000000904';
    const nextCandidateId = '00000000-0000-4000-8000-000000000909';
    const visibleDependencyTask = taskWithDependencyCapabilities([{
      visibility: 'VISIBLE', taskId: staleTargetId, title: '此前可见的前置任务', status: 'TODO', blocking: true,
    }]);
    const redactedDependencyTask = taskWithDependencyCapabilities([
      { visibility: 'REDACTED', blocking: true },
    ], ['task.addDependency']);
    const staleTarget = { ...taskDetailFixture, id: staleTargetId, title: '此前可见的前置任务', dependencies: [] };
    const safeCandidate = { ...taskDetailFixture, id: candidateId, title: '仍获权候选', dependencies: [] };
    const nextCandidate = { ...taskDetailFixture, id: nextCandidateId, title: '续页获权候选', dependencies: [] };
    const lateOldPage = deferred<HttpResponse<TaskPageV2>>();
    const failedCurrentPage = deferred<HttpResponse<TaskPageV2>>();
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? visibleDependencyTask : redactedDependencyTask,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') {
        candidateListReads += 1;
        if (candidateListReads === 1) {
          return taskListResponse([visibleDependencyTask, staleTarget, safeCandidate], 'stale-next', true);
        }
        if (candidateListReads === 2) return lateOldPage.promise;
        if (candidateListReads === 3) return failedCurrentPage.promise;
        if (candidateListReads === 4) return taskListResponse([safeCandidate], 'current-next', true);
        if (candidateListReads === 5) return taskListResponse([nextCandidate], null, false);
        throw new Error(`Unexpected candidate list read ${candidateListReads}`);
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2' || request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        throw new Error('A detail refresh must not submit dependency writes.');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    const select = wrapper.get<HTMLSelectElement>('[aria-label="候选前置任务"]');
    await vi.waitFor(() => expect(candidateListReads).toBe(1));
    expect(select.find(`option[value="${staleTargetId}"]`).exists()).toBe(false);
    expect(select.find(`option[value="${candidateId}"]`).exists()).toBe(true);
    await select.setValue(candidateId);
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('检查权限变化后的候选隔离');

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(candidateListReads).toBe(3));
    await flushPromises();

    expect(select.element.value).toBe('');
    expect(select.findAll('option').map((option) => option.element.value)).toEqual(['']);
    expect(wrapper.text()).not.toContain('此前可见的前置任务');
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).toContain('阻塞中');
    expect(wrapper.text()).toContain('正在按当前权限刷新候选任务。');
    expect(wrapper.find('[aria-label="移除原因"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('确认从');
    expect(writes).toHaveLength(0);

    lateOldPage.resolve(taskListResponse([visibleDependencyTask, staleTarget, safeCandidate], 'stale-next', true));
    await flushPromises();
    expect(select.find(`option[value="${staleTargetId}"]`).exists()).toBe(false);
    expect(select.find(`option[value="${candidateId}"]`).exists()).toBe(false);

    failedCurrentPage.reject(new Error('candidate refresh unavailable'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('候选任务读取失败，请稍后重试。'));
    expect(wrapper.text()).not.toContain('没有可添加的现权任务');
    expect(select.find(`option[value="${staleTargetId}"]`).exists()).toBe(false);

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(candidateListReads).toBe(4));
    await vi.waitFor(() => expect(select.find(`option[value="${candidateId}"]`).exists()).toBe(true));
    expect(select.find(`option[value="${staleTargetId}"]`).exists()).toBe(false);
    expect(select.element.value).toBe('');
    await button(wrapper, '加载更多候选任务').trigger('click');
    await vi.waitFor(() => expect(candidateListReads).toBe(5));
    await vi.waitFor(() => expect(select.find(`option[value="${nextCandidateId}"]`).exists()).toBe(true));
    await select.setValue(nextCandidateId);
    expect(select.element.value).toBe(nextCandidateId);
    expect(select.find(`option[value="${staleTargetId}"]`).exists()).toBe(false);
    expect(wrapper.text()).not.toContain('此前可见的前置任务');
    expect(writes).toHaveLength(0);
    expect(requests.filter((request) => request.operationId === 'getTaskV2')).toHaveLength(3);
  });

  it('does not expose another task candidate page when the current task reaches the same generation', async () => {
    const requests: ApiRequest[] = [];
    const writes: ApiRequest[] = [];
    const taskBId = '00000000-0000-4000-8000-000000000910';
    const hiddenDependencyId = '00000000-0000-4000-8000-000000000911';
    const taskACandidateId = '00000000-0000-4000-8000-000000000912';
    const taskBCandidateId = '00000000-0000-4000-8000-000000000913';
    const taskBNextCandidateId = '00000000-0000-4000-8000-000000000914';
    const taskAVisible = taskWithDependencyCapabilities([{
      visibility: 'VISIBLE', taskId: hiddenDependencyId, title: '任务B此前可见的前置任务', status: 'TODO', blocking: true,
    }]);
    const taskARedacted = taskWithDependencyCapabilities([{ visibility: 'REDACTED', blocking: true }], ['task.addDependency']);
    const taskBVisible = {
      ...taskWithDependencyCapabilities([{
        visibility: 'VISIBLE', taskId: hiddenDependencyId, title: '任务B此前可见的前置任务', status: 'TODO', blocking: true,
      }]),
      id: taskBId,
    };
    const taskBRedacted = {
      ...taskWithDependencyCapabilities([{ visibility: 'REDACTED', blocking: true }], ['task.addDependency']),
      id: taskBId,
    };
    const hiddenDependency = { ...taskDetailFixture, id: hiddenDependencyId, title: '任务B此前可见的前置任务', dependencies: [] };
    const taskACandidate = { ...taskDetailFixture, id: taskACandidateId, title: '任务A旧候选', dependencies: [] };
    const taskBCandidate = { ...taskDetailFixture, id: taskBCandidateId, title: '任务B现权候选', dependencies: [] };
    const taskBNextCandidate = { ...taskDetailFixture, id: taskBNextCandidateId, title: '任务B续页现权候选', dependencies: [] };
    const heldTaskBPage = deferred<HttpResponse<TaskPageV2>>();
    let detailReads = 0;
    let candidateListReads = 0;
    let taskBListReads = 0;
    let taskBActive = false;
    const { wrapper, router, runtime } = await mountTaskRoute(async (request) => {
      requests.push(request);
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const requestedTaskId = new URL(request.href, 'http://localhost').pathname.split('/').at(-1);
        if (requestedTaskId === taskId) {
          return {
            status: 200,
            data: detailReads === 1 ? taskAVisible : taskARedacted,
            headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
          };
        }
        return {
          status: 200,
          data: detailReads === 3 ? taskBVisible : taskBRedacted,
          headers: { ETag: detailReads === 3 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTasksV2') {
        candidateListReads += 1;
        if (!taskBActive) {
          return candidateListReads === 1
            ? taskListResponse([taskAVisible, hiddenDependency], null, false)
            : taskListResponse([hiddenDependency, taskACandidate], null, false);
        }
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        if (cursor !== null) return taskListResponse([taskBNextCandidate], null, false);
        taskBListReads += 1;
        if (taskBListReads === 1) return taskListResponse([taskBVisible, taskBCandidate], null, false);
        if (taskBListReads <= 3) return heldTaskBPage.promise;
        return taskListResponse([taskBCandidate], 'task-b-next', true);
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'addTaskDependencyV2' || request.operationId === 'removeTaskDependencyV2') {
        writes.push(request);
        throw new Error('Candidate isolation must not submit dependency writes.');
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(candidateListReads).toBe(1));
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(detailReads).toBe(2));
    await vi.waitFor(() => expect(wrapper.find(`[aria-label="候选前置任务"] option[value="${taskACandidateId}"]`).exists()).toBe(true));
    const candidateQueryKeys = () => runtime.queryClient.getQueryCache().getAll()
      .map((query) => query.queryKey)
      .filter((key) => key.includes('dependency-candidates'));
    expect(candidateQueryKeys().some((key) => key.includes(taskId) && key.at(-1) === 1)).toBe(true);
    expect(wrapper.find(`[aria-label="候选前置任务"] option[value="${hiddenDependencyId}"]`).exists()).toBe(true);
    expect(wrapper.find(`[aria-label="候选前置任务"] option[value="${taskACandidateId}"]`).exists()).toBe(true);

    taskBActive = true;
    await router.push(`/tasks/${taskBId}`);
    await vi.waitFor(() => expect(detailReads).toBe(3));
    await vi.waitFor(() => expect(taskBListReads).toBe(1));
    expect(wrapper.text()).toContain('任务B此前可见的前置任务');
    await button(wrapper, '移除前置任务').trigger('click');
    await wrapper.get('[aria-label="移除原因"]').setValue('任务切换期间保护脱敏候选');

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(detailReads).toBe(4));
    await vi.waitFor(() => expect(taskBListReads).toBeGreaterThanOrEqual(2));
    await flushPromises();
    expect(candidateQueryKeys().some((key) => key.includes(taskBId) && key.at(-1) === 1)).toBe(true);

    const select = wrapper.get<HTMLSelectElement>('[aria-label="候选前置任务"]');
    expect(select.findAll('option').map((option) => option.element.value)).toEqual(['']);
    expect(select.element.value).toBe('');
    expect(select.text()).not.toContain('任务B此前可见的前置任务');
    expect(select.text()).not.toContain('任务A旧候选');
    expect(wrapper.text()).toContain('不可见的前置任务');
    expect(wrapper.text()).toContain('阻塞中');
    expect(wrapper.find('[aria-label="移除原因"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('确认从');
    expect(writes).toHaveLength(0);

    heldTaskBPage.reject(new Error('candidate refresh unavailable'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('候选任务读取失败，请稍后重试。'));
    expect(select.findAll('option').map((option) => option.element.value)).toEqual(['']);
    expect(select.text()).not.toContain('任务B此前可见的前置任务');
    expect(select.text()).not.toContain('任务A旧候选');

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(select.find(`option[value="${taskBCandidateId}"]`).exists()).toBe(true));
    expect(select.find(`option[value="${hiddenDependencyId}"]`).exists()).toBe(false);
    expect(select.find(`option[value="${taskACandidateId}"]`).exists()).toBe(false);
    expect(select.text()).not.toContain('任务B此前可见的前置任务');
    await button(wrapper, '加载更多候选任务').trigger('click');
    await vi.waitFor(() => expect(candidateListReads).toBeGreaterThan(4));
    await vi.waitFor(() => expect(select.find(`option[value="${taskBNextCandidateId}"]`).exists()).toBe(true));
    expect(new URL(requests.filter((request) => request.operationId === 'listTasksV2').at(-1)!.href)
      .searchParams.get('page[after]')).toBe('task-b-next');
    await select.setValue(taskBNextCandidateId);
    expect(select.element.value).toBe(taskBNextCandidateId);
    expect(writes).toHaveLength(0);
    expect(requests.filter((request) => request.operationId === 'getTaskV2').length).toBeGreaterThanOrEqual(4);
  });

  it('loads more current task candidates before showing the empty state', async () => {
    const listRequests: ApiRequest[] = [];
    const linkedDependencies = Array.from({ length: 99 }, (_, index) => ({
      visibility: 'VISIBLE' as const,
      taskId: `00000000-0000-4000-8000-${(1000 + index).toString(16).padStart(12, '0')}`,
      title: `已关联任务 ${index + 1}`,
      status: 'TODO' as const,
      blocking: true,
    }));
    const current = taskWithDependencyCapabilities(linkedDependencies);
    const candidate = { ...taskDetailFixture, id: candidateId, title: '续页可选任务', dependencies: [] };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: current, headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTasksV2') {
        listRequests.push(request);
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        return cursor === null
          ? { status: 200, data: { data: [current, ...linkedDependencies.map((dependency) => ({
            ...taskDetailFixture, id: dependency.taskId, title: dependency.title, dependencies: [],
          }))], page: { nextCursor: 'dependency-cursor-2', hasNext: true } }, headers: {} }
          : { status: 200, data: { data: [candidate], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(listRequests).toHaveLength(1));
    expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('没有可添加的现权任务');
    expect(button(wrapper, '加载更多候选任务').exists()).toBe(true);
    await button(wrapper, '加载更多候选任务').trigger('click');
    await vi.waitFor(() => expect(listRequests).toHaveLength(2));

    expect(new URL(listRequests[0]!.href, 'http://localhost').searchParams.get('page[after]')).toBeNull();
    expect(new URL(listRequests[1]!.href, 'http://localhost').searchParams.get('page[after]')).toBe('dependency-cursor-2');
    await vi.waitFor(() => expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').exists()).toBe(true));
    expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-000000000908"]').text()).toBe('续页可选任务');
    expect(wrapper.find(`[aria-label="候选前置任务"] option[value="${taskId}"]`).exists()).toBe(false);
    expect(wrapper.find('[aria-label="候选前置任务"] option[value="00000000-0000-4000-8000-0000000003e8"]').exists()).toBe(false);
  });

  it('shows the no-candidates state only after the final current-list page', async () => {
    const current = taskWithDependencyCapabilities([]);
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: current, headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTasksV2') {
        const cursor = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
        return cursor === null
          ? { status: 200, data: { data: [current], page: { nextCursor: 'dependency-cursor-final', hasNext: true } }, headers: {} }
          : { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await vi.waitFor(() => expect(button(wrapper, '加载更多候选任务').exists()).toBe(true));
    expect(wrapper.text()).not.toContain('没有可添加的现权任务');
    await button(wrapper, '加载更多候选任务').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('没有可添加的现权任务'));
    expect(wrapper.find('[aria-label="候选前置任务"] option[value=""]').exists()).toBe(true);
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
