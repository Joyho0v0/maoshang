import { mount, flushPromises } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import { applyStage9MutationEffects, stage9QueryKey } from '../core/stage9-cache';
import { stableStringify } from '../core/security';
import { SessionRuntime } from '../core/session-runtime';
import { createTaskReadApi, TASK_READ_API_KEY } from '../core/task-read-api';
import { taskActivityFixture, taskDetailFixture } from '../core/task-read-fixtures';
import type { ContractAdapter, HttpResponse, SessionIdentity, SessionUser } from '../core/types';
import TaskDetailRoute from './TaskDetailRoute.vue';

function identity(organizationId: string, authzVersion = 1): SessionIdentity {
  return {
    userId: `user-${organizationId}`,
    organizationId,
    capabilities: ['task.read'],
    scopeSummary: { organizationId, groupIds: [`group-${organizationId}`] },
    authzVersion,
    serverSessionEpoch: authzVersion,
  };
}

function userFor(sessionIdentity: SessionIdentity): SessionUser {
  return {
    id: sessionIdentity.userId,
    organizationId: sessionIdentity.organizationId,
    displayName: sessionIdentity.userId,
  };
}

function createRuntime(request: ContractAdapter['request']): SessionRuntime {
  const initialIdentity = identity('org-a');
  const user = userFor(initialIdentity);
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: initialIdentity, csrfToken: 'csrf' }),
    login: async () => ({ user, identity: initialIdentity, csrfToken: 'csrf' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(initialIdentity, user);
  return runtime;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function taskWith(title: string, dependencyTitle: string) {
  const visibleDependency = taskDetailFixture.dependencies[0];
  if (visibleDependency?.visibility !== 'VISIBLE') throw new Error('Fixture needs a visible task dependency.');
  return {
    ...taskDetailFixture,
    title,
    dependencies: [{ ...visibleDependency, title: dependencyTitle }, taskDetailFixture.dependencies[1]!],
  };
}

function activityWith(note: string) {
  return {
    ...taskActivityFixture,
    data: taskActivityFixture.data.map((activity) => ({ ...activity, note })),
  };
}

function mountTaskRoute(runtime: SessionRuntime) {
  const api = createTaskReadApi(runtime);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/tasks/:taskId', component: TaskDetailRoute }],
  });
  return router.push(`/tasks/${taskDetailFixture.id}`).then(async () => {
    await router.isReady();
    const wrapper = mount({ template: '<RouterView />' }, {
      global: {
        plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
        provide: { 'session-runtime': runtime, [TASK_READ_API_KEY]: api },
      },
    });
    return { wrapper, router };
  });
}

function scopeFingerprint(sessionIdentity: SessionIdentity): string {
  return stableStringify({
    organizationId: sessionIdentity.organizationId,
    scopeSummary: sessionIdentity.scopeSummary,
  });
}

describe('Task detail session scope', () => {
  it('clears prior task, dependency and activity while the new scope is loading', async () => {
    let taskCalls = 0;
    let activityCalls = 0;
    const newScopeTask = deferred<HttpResponse<unknown>>();
    const runtime = createRuntime(async (request) => {
      if (request.operationId === 'getTaskV2') {
        taskCalls += 1;
        return taskCalls === 1
          ? { status: 200, data: taskWith('Org A task', 'Org A dependency'), headers: {} }
          : newScopeTask.promise;
      }
      if (request.operationId === 'listTaskActivityV2') {
        activityCalls += 1;
        return {
          status: 200,
          data: activityWith(activityCalls === 1 ? 'Org A activity' : 'Org B activity'),
          headers: {},
        };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });
    const { wrapper } = await mountTaskRoute(runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('Org A task'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org A activity'));
    const previousEpoch = runtime.snapshot.epoch;

    runtime.observeIdentity(identity('org-b', 2));

    expect(runtime.snapshot.epoch).toBeGreaterThan(previousEpoch);
    await vi.waitFor(() => expect(taskCalls).toBe(2));
    await flushPromises();
    expect(wrapper.text()).not.toContain('Org A task');
    expect(wrapper.text()).not.toContain('Org A dependency');
    expect(wrapper.text()).not.toContain('Org A activity');
    expect(wrapper.text()).toContain('正在加载任务');

    newScopeTask.resolve({ status: 200, data: taskWith('Org B task', 'Org B dependency'), headers: {} });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org B task'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org B activity'));
    expect(wrapper.text()).toContain('Org B dependency');
    expect(taskCalls).toBe(2);
    expect(activityCalls).toBe(2);
  });

  it('rejects a late task response from the prior epoch without replacing current data', async () => {
    let taskCalls = 0;
    const oldScopeTask = deferred<HttpResponse<unknown>>();
    const runtime = createRuntime(async (request) => {
      if (request.operationId === 'getTaskV2') {
        taskCalls += 1;
        return taskCalls === 1
          ? oldScopeTask.promise
          : { status: 200, data: taskWith('Current scope task', 'Current scope dependency'), headers: {} };
      }
      if (request.operationId === 'listTaskActivityV2') {
        return { status: 200, data: activityWith('Current scope activity'), headers: {} };
      }
      throw new Error(`Unexpected operation: ${request.operationId}`);
    });
    const { wrapper } = await mountTaskRoute(runtime);

    await vi.waitFor(() => expect(taskCalls).toBe(1));
    runtime.observeIdentity(identity('org-b', 2));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Current scope task'));

    oldScopeTask.resolve({ status: 200, data: taskWith('Stale Org A task', 'Stale Org A dependency'), headers: {} });
    await flushPromises();

    expect(wrapper.text()).toContain('Current scope task');
    expect(wrapper.text()).toContain('Current scope activity');
    expect(wrapper.text()).not.toContain('Stale Org A task');
    expect(wrapper.text()).not.toContain('Stale Org A dependency');
    expect(taskCalls).toBe(2);
  });

  it('places mounted detail and activity under the Stage 9 task invalidation keys', async () => {
    const runtime = createRuntime(async (request) => ({
      status: 200,
      data: request.operationId === 'getTaskV2' ? taskDetailFixture : taskActivityFixture,
      headers: {},
    }));
    const { wrapper } = await mountTaskRoute(runtime);
    await vi.waitFor(() => expect(wrapper.text()).toContain(taskDetailFixture.title));
    await vi.waitFor(() => expect(wrapper.text()).toContain('仅本地任务活动'));

    const sessionIdentity = runtime.snapshot.identity!;
    const fingerprint = scopeFingerprint(sessionIdentity);
    const otherTaskDetail = stage9QueryKey('tasks:detail', {
      operation: 'getTaskV2', resourceId: 'task-other', scopeFingerprint: fingerprint, authzVersion: sessionIdentity.authzVersion,
    });
    const otherTaskActivity = stage9QueryKey('tasks:activity', {
      operation: 'listTaskActivityV2', resourceId: 'task-other', pageSize: 20, scopeFingerprint: fingerprint, authzVersion: sessionIdentity.authzVersion,
    });
    const otherScopeDetail = stage9QueryKey('tasks:detail', {
      operation: 'getTaskV2', resourceId: taskDetailFixture.id, scopeFingerprint: 'other-scope', authzVersion: sessionIdentity.authzVersion,
    });
    runtime.queryClient.setQueryData(otherTaskDetail, { id: 'task-other' });
    runtime.queryClient.setQueryData(otherTaskActivity, { id: 'task-other' });
    runtime.queryClient.setQueryData(otherScopeDetail, { id: taskDetailFixture.id, scope: 'other-scope' });

    const effects = await applyStage9MutationEffects(runtime.queryClient, {
      operationId: 'updateTaskV2',
      sessionEpoch: runtime.snapshot.epoch,
      currentEpoch: () => runtime.snapshot.epoch,
      scopeFingerprint: fingerprint,
      authzVersion: sessionIdentity.authzVersion,
      resourceId: taskDetailFixture.id,
    });
    const taskQueryKeys = runtime.queryClient.getQueryCache().findAll()
      .filter((query) => query.queryKey[0] === 'v2' && query.queryKey[1] === 'tasks')
      .map((query) => query.queryKey);
    const mountedDetail = taskQueryKeys.find((queryKey) => queryKey[2] === 'detail' && queryKey[3] === taskDetailFixture.id);
    const mountedActivity = taskQueryKeys.find((queryKey) => queryKey[2] === 'activity' && (queryKey[3] as { resourceId?: string }).resourceId === taskDetailFixture.id);
    const mountedTaskList = taskQueryKeys.find((queryKey) => queryKey[2] === 'list');

    expect(mountedDetail).toBeDefined();
    expect(mountedActivity).toBeDefined();
    expect(mountedTaskList).toBeDefined();
    expect(effects.matchedQueryKeys).toEqual(expect.arrayContaining([mountedDetail, mountedActivity, mountedTaskList]));
    expect(effects.matchedQueryKeys).toHaveLength(3);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: mountedDetail!, exact: true })?.state.isInvalidated).toBe(true);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: mountedActivity!, exact: true })?.state.isInvalidated).toBe(true);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: mountedTaskList!, exact: true })?.state.isInvalidated).toBe(true);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: otherTaskDetail, exact: true })?.state.isInvalidated).toBe(false);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: otherTaskActivity, exact: true })?.state.isInvalidated).toBe(false);
    expect(runtime.queryClient.getQueryCache().find({ queryKey: otherScopeDetail, exact: true })?.state.isInvalidated).toBe(false);
  });
});
