import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { SessionRuntime } from '../core/session-runtime';
import { DomainApiError } from '../core/domain-api';
import { createTaskReadApi, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import { createTaskUpdateApi, TASK_UPDATE_API_KEY } from '../core/task-update-api';
import type { ContractAdapter, HttpResponse, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

const taskId = taskDetailFixture.id;

function identity(capabilities: string[]): SessionIdentity {
  return {
    userId: 'user-1', organizationId: 'org-1', capabilities,
    scopeSummary: { groupIds: ['group-1'] }, authzVersion: 1, serverSessionEpoch: 1,
  };
}

function editableTask(options: {
  readonly id?: string;
  readonly taskCapabilities?: string[];
  readonly readonlyFields?: string[];
  readonly title?: string;
  readonly description?: string | null;
  readonly dueAt?: string | null;
  readonly version?: number;
} = {}) {
  return {
    ...taskDetailFixture,
    id: options.id ?? taskDetailFixture.id,
    title: options.title ?? 'Original title',
    description: options.description === undefined ? 'Original description' : options.description,
    dueAt: options.dueAt === undefined ? '2026-12-20T00:00:00Z' : options.dueAt,
    version: options.version ?? 1,
    capabilities: options.taskCapabilities ?? ['task.update', 'task.readActivity'],
    readonlyFields: options.readonlyFields ?? [],
  };
}

async function mountTaskRoute(
  request: ContractAdapter['request'],
  sessionCapabilities = ['task.read', 'task.update', 'task.readActivity'],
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
    routes: [
      { path: '/tasks/:taskId', component: TaskDetailRoute },
      { path: '/elsewhere', component: { template: '<div>Elsewhere</div>' } },
    ],
  });
  await router.push(`/tasks/${taskId}`);
  await router.isReady();
  const wrapper = mount({ template: '<RouterView />' }, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: {
        'session-runtime': runtime,
        [TASK_READ_API_KEY]: createTaskReadApi(runtime),
        [TASK_UPDATE_API_KEY]: createTaskUpdateApi(runtime),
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

describe('TaskDetailRoute updateTaskV2', () => {
  it('submits only changed editable fields, permits nullable clears, and applies the authoritative response', async () => {
    const patchRequests: Array<{ etag?: string; body?: unknown }> = [];
    let detailReads = 0;
    let activityReads = 0;
    const updatedTask = { ...editableTask(), title: 'Updated title', description: null, dueAt: null, version: 2 };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const data = detailReads === 1 ? editableTask() : updatedTask;
        return { status: 200, data, headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' } };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return { status: 200, data: taskActivityFixture, headers: {} };
      }
      if (request.operationId === 'updateTaskV2') {
        const etag = request.headers?.['If-Match'];
        patchRequests.push({
          ...(etag === undefined ? {} : { etag }),
          body: typeof request.body === 'string' ? JSON.parse(request.body) : request.body,
        });
        return { status: 200, data: updatedTask, headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    expect(wrapper.text()).toContain('Original title');
    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('  Updated title  ');
    await wrapper.get('[aria-label="任务说明"]').setValue('');
    await wrapper.get('[aria-label="截止时间"]').setValue('');
    expect(button(wrapper, '保存更改').element).toHaveProperty('disabled', false);
    await button(wrapper, '保存更改').trigger('click');
    expect(button(wrapper, '确认保存更改').exists()).toBe(true);
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toEqual([{ etag: '"v1"', body: { title: 'Updated title', description: null, dueAt: null } }]);
    expect(detailReads).toBeGreaterThanOrEqual(2);
    expect(activityReads).toBeGreaterThanOrEqual(2);
    expect(wrapper.text()).toContain('Updated title');
    expect(wrapper.text()).toContain('更新命令已确认，当前任务状态为 IN_PROGRESS。');
  });

  it('refreshes activity after a successful update when the session lacks task.readActivity', async () => {
    let detailReads = 0;
    let activityReads = 0;
    const updatedTask = editableTask({ title: 'Updated title', taskCapabilities: ['task.update'], version: 2 });
    const updatedActivity = {
      ...taskActivityFixture,
      data: [{ ...taskActivityFixture.data[0]!, action: 'TASK_UPDATED' }],
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? editableTask({ taskCapabilities: ['task.update'] }) : updatedTask,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: activityReads === 1
            ? { data: [], page: { nextCursor: null, hasNext: false } }
            : updatedActivity,
          headers: {},
        };
      }
      if (request.operationId === 'updateTaskV2') {
        return { status: 200, data: updatedTask, headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, ['task.read', 'task.update']);

    expect(activityReads).toBe(1);
    expect(wrapper.text()).not.toContain('TASK_UPDATED');
    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Updated title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(activityReads).toBe(2);
    expect(wrapper.text()).toContain('TASK_UPDATED');
  });

  it('refreshes activity once after recovering a succeeded update command', async () => {
    const requests: Array<{
      operationId: string | undefined;
      idempotencyKey: string | undefined;
      commandOperation: string | undefined;
    }> = [];
    let detailReads = 0;
    let activityReads = 0;
    let patchRequests = 0;
    const updatedTask = editableTask({ title: 'Updated title', taskCapabilities: ['task.update'], version: 2 });
    const updatedActivity = {
      ...taskActivityFixture,
      data: [{ ...taskActivityFixture.data[0]!, action: 'TASK_UPDATED' }],
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      requests.push({
        operationId: request.operationId,
        idempotencyKey: request.idempotencyKey,
        commandOperation: request.headers?.['X-Command-Operation'],
      });
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        return {
          status: 200,
          data: detailReads === 1 ? editableTask({ taskCapabilities: ['task.update'] }) : updatedTask,
          headers: { ETag: detailReads === 1 ? '"v1"' : '"v2"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: activityReads === 1
            ? { data: [], page: { nextCursor: null, hasNext: false } }
            : updatedActivity,
          headers: {},
        };
      }
      if (request.operationId === 'updateTaskV2') {
        patchRequests += 1;
        return { status: 202, data: {}, headers: {} };
      }
      if (request.operationId === 'getCommandStatusV2') {
        return {
          status: 200,
          data: {
            commandId: 'update-command', operationId: 'updateTaskV2', state: 'SUCCEEDED',
            startedAt: '2030-01-01T00:00:00.000Z', completedAt: '2030-01-01T00:00:01.000Z',
            expiresAt: '2030-01-01T00:05:00.000Z', retryAfterMs: 0, httpStatus: 200,
            resource: { resourceType: 'TASK', resourceId: taskId, href: `/api/v2/tasks/${taskId}` },
            resultHref: null, problem: null,
          },
          headers: {},
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, ['task.read', 'task.update']);

    expect(activityReads).toBe(1);
    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Updated title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();
    expect(button(wrapper, '查询保存结果').exists()).toBe(true);

    await button(wrapper, '查询保存结果').trigger('click');
    await flushPromises();

    expect(patchRequests).toBe(1);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.idempotencyKey)
      .toBe(requests.find((request) => request.operationId === 'updateTaskV2')?.idempotencyKey);
    expect(requests.find((request) => request.operationId === 'getCommandStatusV2')?.commandOperation)
      .toBe('updateTaskV2');
    expect(requests.map((request) => request.operationId)).toEqual([
      'getTaskV2', 'listTaskActivityV2', 'updateTaskV2', 'getCommandStatusV2', 'getTaskV2', 'listTaskActivityV2',
    ]);
    expect(requests.filter((request) => request.operationId === 'getTaskV2')).toHaveLength(2);
    expect(activityReads).toBe(2);
    expect(wrapper.text()).toContain('TASK_UPDATED');
  });

  it('refreshes after 412 and waits for explicit confirmation with the new ETag and key', async () => {
    let detailReads = 0;
    const patchRequests: Array<{ etag?: string; key?: string; body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        const task = detailReads === 1
          ? editableTask()
          : editableTask({ title: 'Concurrent title', version: detailReads === 2 ? 2 : 3 });
        return { status: 200, data: task, headers: { ETag: `"v${detailReads}"` } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        const etag = request.headers?.['If-Match'];
        const key = request.headers?.['Idempotency-Key'];
        patchRequests.push({
          ...(etag === undefined ? {} : { etag }),
          ...(key === undefined ? {} : { key }),
          body: typeof request.body === 'string' ? JSON.parse(request.body) : request.body,
        });
        if (patchRequests.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', retryable: false,
          } });
        }
        return { status: 200, data: editableTask({ title: 'Updated title', version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Updated title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toHaveLength(1);
    expect(patchRequests[0]?.etag).toBe('"v1"');
    expect(detailReads).toBeGreaterThanOrEqual(2);
    expect(button(wrapper, '确认保存更改').exists()).toBe(true);

    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toHaveLength(2);
    expect(patchRequests[1]?.etag).toBe('"v2"');
    expect(patchRequests[1]?.key).not.toBe(patchRequests[0]?.key);
    expect(patchRequests[1]?.body).toEqual({ title: 'Updated title' });
    expect(wrapper.text()).toContain('更新命令已确认');
  });

  it('rebuilds a conflict retry from fields the user changed and the latest editable projection', async () => {
    let detailReads = 0;
    const patchRequests: Array<{ etag?: string; body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return { status: 200, data: editableTask(), headers: { ETag: '"v1"' } };
        }
        if (detailReads === 2) {
          return {
            status: 200,
            data: editableTask({ description: 'Concurrent description', readonlyFields: ['priority'], version: 2 }),
            headers: { ETag: '"v2"' },
          };
        }
        return {
          status: 200,
          data: editableTask({ title: 'My title', description: 'Concurrent description', readonlyFields: ['priority'], version: 3 }),
          headers: { ETag: '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        const etag = request.headers?.['If-Match'];
        patchRequests.push({
          ...(etag === undefined ? {} : { etag }),
          body: typeof request.body === 'string' ? JSON.parse(request.body) : request.body,
        });
        if (patchRequests.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', retryable: false,
          } });
        }
        return {
          status: 200,
          data: editableTask({ title: 'My title', description: 'Concurrent description', readonlyFields: ['priority'], version: 3 }),
          headers: { ETag: '"v3"' },
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('My title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests[0]?.body).toEqual({ title: 'My title' });
    expect(wrapper.find('[aria-label="优先级"]').exists()).toBe(false);
    expect(button(wrapper, '确认保存更改').exists()).toBe(true);

    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests[1]).toEqual({ etag: '"v2"', body: { title: 'My title' } });
  });

  it('treats reverted CRLF description text as unchanged before rebuilding a conflict retry', async () => {
    let detailReads = 0;
    const patchRequests: Array<{ etag?: string; body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 1) {
          return {
            status: 200,
            data: editableTask({ description: 'First line\r\nSecond line' }),
            headers: { ETag: '"v1"' },
          };
        }
        if (detailReads === 2) {
          return {
            status: 200,
            data: editableTask({ description: 'Concurrent description', version: 2 }),
            headers: { ETag: '"v2"' },
          };
        }
        return {
          status: 200,
          data: editableTask({ title: 'My title', description: 'Concurrent description', version: 3 }),
          headers: { ETag: '"v3"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        const etag = request.headers?.['If-Match'];
        patchRequests.push({
          ...(etag === undefined ? {} : { etag }),
          body: typeof request.body === 'string' ? JSON.parse(request.body) : request.body,
        });
        if (patchRequests.length === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', retryable: false,
          } });
        }
        return {
          status: 200,
          data: editableTask({ title: 'My title', description: 'Concurrent description', version: 3 }),
          headers: { ETag: '"v3"' },
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务说明"]').setValue('Temporary description');
    await wrapper.get('[aria-label="任务说明"]').setValue('First line\nSecond line');
    await wrapper.get('[aria-label="任务标题"]').setValue('My title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests[0]?.body).toEqual({ title: 'My title' });
    expect(wrapper.get('[aria-label="任务说明"]').element).toHaveProperty('value', 'Concurrent description');
    expect(button(wrapper, '确认保存更改').exists()).toBe(true);

    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests[1]).toEqual({ etag: '"v2"', body: { title: 'My title' } });
  });

  it('submits an explicit clear for a stored whitespace-only description', async () => {
    const patchRequests: Array<{ etag?: string; body?: unknown }> = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: editableTask({ description: '   ' }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        const etag = request.headers?.['If-Match'];
        patchRequests.push({
          ...(etag ? { etag } : {}),
          body: typeof request.body === 'string' ? JSON.parse(request.body) : request.body,
        });
        return {
          status: 200,
          data: editableTask({ title: 'New title', description: null, dueAt: null, version: 2 }),
          headers: { ETag: '"v2"' },
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务说明"]').setValue('');
    await wrapper.get('[aria-label="任务标题"]').setValue('New title');
    await wrapper.get('[aria-label="截止时间"]').setValue('');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toEqual([{
      etag: '"v1"',
      body: { title: 'New title', description: null, dueAt: null },
    }]);
  });

  it('omits description when the stored value is null and only the title changes', async () => {
    const patchRequests: unknown[] = [];
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: editableTask({ description: null }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchRequests.push(typeof request.body === 'string' ? JSON.parse(request.body) : request.body);
        return {
          status: 200,
          data: editableTask({ title: 'New title', description: null, version: 2 }),
          headers: { ETag: '"v2"' },
        };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('New title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toEqual([{ title: 'New title' }]);
  });

  it('drops dueAt when changed away and back to its original displayed value', async () => {
    const patchRequests: unknown[] = [];
    const dueAt = '2026-12-20T00:00:45.123Z';
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: editableTask({ dueAt }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchRequests.push(typeof request.body === 'string' ? JSON.parse(request.body) : request.body);
        return { status: 200, data: editableTask({ title: 'New title', dueAt, version: 2 }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    const dueAtInput = wrapper.get('[aria-label="截止时间"]');
    const originalDisplayedDueAt = (dueAtInput.element as HTMLInputElement).value;
    await dueAtInput.setValue('2026-12-21T00:00');
    await dueAtInput.setValue(originalDisplayedDueAt);
    const saveButton = button(wrapper, '保存更改');
    expect(saveButton.attributes('disabled')).toBeDefined();
    await saveButton.trigger('click');
    expect(patchRequests).toHaveLength(0);

    await wrapper.get('[aria-label="任务标题"]').setValue('New title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toEqual([{ title: 'New title' }]);
  });

  it('does not carry a previous command receipt into a later failed update', async () => {
    let detailReads = 0;
    let patchCount = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 3) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Dependency unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', retryable: true,
          } });
        }
        const version = detailReads === 1 ? 1 : 2;
        return {
          status: 200,
          data: editableTask({ title: version === 1 ? 'Original title' : 'First update', version }),
          headers: { ETag: `"v${version}"` },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchCount += 1;
        if (patchCount === 1) {
          return { status: 200, data: editableTask({ title: 'First update', version: 2 }), headers: { ETag: '"v2"' } };
        }
        throw new DomainApiError({ problem: {
          type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
          code: 'PRECONDITION_FAILED', retryable: false,
        } });
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('First update');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('更新命令已确认');

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Second update');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchCount).toBe(2);
    expect(wrapper.text()).toContain('最新任务详情读取失败；读取成功前不会提交更新命令。');
    expect(wrapper.text()).not.toContain('更新命令已确认');
  });

  it('keeps the edit draft and exposes a GET-only retry after conflict refresh fails', async () => {
    let detailReads = 0;
    let patchCount = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Dependency unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', retryable: true,
          } });
        }
        const version = detailReads === 1 ? 1 : 2;
        return {
          status: 200,
          data: editableTask({ title: version === 1 ? 'Original title' : 'Fresh title', version }),
          headers: { ETag: `"v${version}"` },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchCount += 1;
        if (patchCount === 1) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:precondition-failed', title: 'Precondition failed', status: 412,
            code: 'PRECONDITION_FAILED', retryable: false,
          } });
        }
        return { status: 200, data: editableTask({ title: 'My title', version: 3 }), headers: { ETag: '"v3"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('My title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(wrapper.get('[aria-label="任务标题"]').element).toHaveProperty('value', 'My title');
    expect(button(wrapper, '重试读取最新详情').exists()).toBe(true);
    expect(patchCount).toBe(1);

    await button(wrapper, '重试读取最新详情').trigger('click');
    await flushPromises();
    expect(patchCount).toBe(1);
    expect(button(wrapper, '确认保存更改').exists()).toBe(true);

    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();
    expect(patchCount).toBe(2);
  });

  it('keeps the successful receipt when the post-update detail read fails', async () => {
    let detailReads = 0;
    let patchRequests = 0;
    let activityReads = 0;
    const updatedActivity = {
      ...taskActivityFixture,
      data: [{ ...taskActivityFixture.data[0]!, action: 'TASK_UPDATED' }],
    };
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        detailReads += 1;
        if (detailReads === 2) {
          throw new DomainApiError({ problem: {
            type: 'urn:autoflow:problem:dependency-unavailable', title: 'Dependency unavailable', status: 503,
            code: 'DEPENDENCY_UNAVAILABLE', retryable: true,
          } });
        }
        const version = detailReads === 1 ? 1 : 2;
        return {
          status: 200,
          data: editableTask({ title: version === 1 ? 'Original title' : 'Updated title', taskCapabilities: ['task.update'], version }),
          headers: { ETag: `"v${version}"` },
        };
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityReads += 1;
        return {
          status: 200,
          data: activityReads === 1
            ? { data: [], page: { nextCursor: null, hasNext: false } }
            : updatedActivity,
          headers: {},
        };
      }
      if (request.operationId === 'updateTaskV2') {
        patchRequests += 1;
        return { status: 200, data: editableTask({ title: 'Updated title', taskCapabilities: ['task.update'], version: 2 }), headers: { ETag: '"v2"' } };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, ['task.read', 'task.update']);

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Updated title');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await flushPromises();

    expect(patchRequests).toBe(1);
    expect(wrapper.text()).toContain('更新命令已确认，最新任务详情读取失败');
    expect(button(wrapper, '重试读取最新详情').exists()).toBe(true);

    await button(wrapper, '重试读取最新详情').trigger('click');
    await flushPromises();

    expect(detailReads).toBe(3);
    expect(activityReads).toBe(2);
    expect(patchRequests).toBe(1);
    expect(wrapper.text()).toContain('TASK_UPDATED');
    expect(wrapper.text()).toContain('更新命令已确认，当前任务状态为 IN_PROGRESS。');
  });

  it.each([
    { label: 'session capability', session: ['task.read'], task: editableTask(), etag: '"v1"' },
    { label: 'resource capability', session: ['task.read', 'task.update'], task: editableTask({ taskCapabilities: ['task.readActivity'] }), etag: '"v1"' },
    { label: 'readonly fields', session: ['task.read', 'task.update'], task: editableTask({ readonlyFields: ['title', 'description', 'dueAt', 'priority', 'progress'] }), etag: '"v1"' },
    { label: 'strong ETag', session: ['task.read', 'task.update'], task: editableTask(), etag: undefined },
  ])('does not expose editing when $label is absent', async ({ session, task, etag }) => {
    let patchRequests = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: task, headers: etag === undefined ? {} : { ETag: etag } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') patchRequests += 1;
      throw new Error(`Unexpected operation ${request.operationId}`);
    }, session);

    expect(wrapper.findAll('button').some((candidate) => candidate.text().trim() === '编辑任务')).toBe(false);
    expect(patchRequests).toBe(0);
  });

  it('does not dispatch an empty patch', async () => {
    let patchRequests = 0;
    const { wrapper } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') return { status: 200, data: editableTask(), headers: { ETag: '"v1"' } };
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') patchRequests += 1;
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    expect(button(wrapper, '保存更改').element).toHaveProperty('disabled', true);
    expect(patchRequests).toBe(0);
  });

  it('discards a delayed update response after navigating to another task', async () => {
    const otherTaskId = '00000000-0000-4000-8000-000000000902';
    let resolveUpdate: ((response: HttpResponse<unknown>) => void) | undefined;
    const updateResponse = new Promise<HttpResponse<unknown>>((resolve) => { resolveUpdate = resolve; });
    let patchRequests = 0;
    const { wrapper, router } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        const isOtherTask = request.href.endsWith(otherTaskId);
        return {
          status: 200,
          data: editableTask({ id: isOtherTask ? otherTaskId : taskId, title: isOtherTask ? 'Other task' : 'Original title' }),
          headers: { ETag: isOtherTask ? '"v8"' : '"v1"' },
        };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchRequests += 1;
        return updateResponse;
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Late old task update');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await vi.waitFor(() => expect(patchRequests).toBe(1));

    await router.push(`/tasks/${otherTaskId}`);
    await flushPromises();
    expect(wrapper.text()).toContain('Other task');

    if (resolveUpdate === undefined) throw new Error('Expected the pending update response resolver.');
    resolveUpdate({
      status: 200,
      data: editableTask({ title: 'Late old task update', version: 2 }),
      headers: { ETag: '"v2"' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Other task');
    expect(wrapper.text()).not.toContain('Late old task update');
    expect(patchRequests).toBe(1);
  });

  it('discards a delayed update response after the session changes', async () => {
    let currentTitle = 'Original title';
    let resolveUpdate: ((response: HttpResponse<unknown>) => void) | undefined;
    const updateResponse = new Promise<HttpResponse<unknown>>((resolve) => { resolveUpdate = resolve; });
    let patchRequests = 0;
    const { wrapper, runtime } = await mountTaskRoute(async (request) => {
      if (request.operationId === 'getTaskV2') {
        return { status: 200, data: editableTask({ title: currentTitle }), headers: { ETag: '"v1"' } };
      }
      if (request.operationId === 'listTaskActivityV2') return { status: 200, data: taskActivityFixture, headers: {} };
      if (request.operationId === 'updateTaskV2') {
        patchRequests += 1;
        return updateResponse;
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });

    await button(wrapper, '编辑任务').trigger('click');
    await wrapper.get('[aria-label="任务标题"]').setValue('Late old session update');
    await button(wrapper, '保存更改').trigger('click');
    await button(wrapper, '确认保存更改').trigger('click');
    await vi.waitFor(() => expect(patchRequests).toBe(1));

    const nextIdentity = identity(['task.read', 'task.update', 'task.readActivity']);
    Object.assign(nextIdentity, {
      userId: 'user-2', organizationId: 'org-2', authzVersion: 2, serverSessionEpoch: 2,
      scopeSummary: { groupIds: ['group-2'] },
    });
    currentTitle = 'New session task';
    runtime.observeIdentity(nextIdentity, {
      id: nextIdentity.userId, organizationId: nextIdentity.organizationId, displayName: 'User 2',
    });
    await vi.waitFor(() => expect(wrapper.text()).toContain('New session task'));

    if (resolveUpdate === undefined) throw new Error('Expected the pending update response resolver.');
    resolveUpdate({
      status: 200,
      data: editableTask({ title: 'Late old session update', version: 2 }),
      headers: { ETag: '"v2"' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('New session task');
    expect(wrapper.text()).not.toContain('Late old session update');
    expect(wrapper.text()).not.toContain('更新命令已确认');
    expect(patchRequests).toBe(1);
  });
});
