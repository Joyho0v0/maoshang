import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { WorkbenchSummaryV2, WorkspaceApi } from '../core/workspace-api';
import { WORKSPACE_API_KEY } from '../core/workspace-api';
import type { SessionSnapshot } from '../core/types';
import WorkspacePage from './WorkspacePage.vue';

const taskId = '00000000-0000-4000-8000-000000000901';

function emptyBucket() {
  return { count: 0, items: [] };
}

function summary(label = 'Org A'): WorkbenchSummaryV2 {
  return {
    generatedAt: '2026-12-12T08:00:00Z',
    asOf: '2026-12-12T07:59:00Z',
    timeZone: 'Asia/Shanghai',
    appliedScope: 'GROUP_SET',
    documents: {
      reviewPending: emptyBucket(),
      renderFailed: emptyBucket(),
      recentlyIssued: emptyBucket(),
    },
    deliveries: {
      blocked: emptyBucket(),
      milestonesDue: emptyBucket(),
      openExceptions: emptyBucket(),
    },
    tasks: {
      today: {
        count: 4,
        items: [{
          id: taskId,
          status: 'TODO',
          priority: 'HIGH',
          title: `${label} task`,
          dueAt: null,
          href: 'https://untrusted.invalid/should-not-be-used',
        }],
      },
      upcoming: emptyBucket(),
      overdue: emptyBucket(),
      unassigned: emptyBucket(),
    },
  };
}

function r04Summary(includeDeliveries = false): WorkbenchSummaryV2 {
  const value = summary('R04');
  value.appliedScope = 'OWN';
  value.documents!.reviewPending.count = 2;
  value.tasks!.today.count = 1;
  if (includeDeliveries) {
    value.deliveries!.milestonesDue.count = 3;
  } else {
    delete value.deliveries;
  }
  return value;
}

function identity(organizationId: string, authzVersion = 1, capabilities = ['workbench.read', 'task.read']) {
  return {
    userId: `user-${organizationId}`,
    organizationId,
    capabilities,
    scopeSummary: { organizationId, groupIds: [`group-${organizationId}`] },
    authzVersion,
    serverSessionEpoch: authzVersion,
  };
}

function authenticatedSnapshot(organizationId = 'org-a', epoch = 1, authzVersion = 1, capabilities?: string[]): SessionSnapshot {
  const sessionIdentity = identity(organizationId, authzVersion, capabilities);
  return {
    status: 'authenticated',
    epoch,
    user: { id: sessionIdentity.userId, organizationId, displayName: sessionIdentity.userId },
    identity: sessionIdentity,
  };
}

function createRuntime(initial = authenticatedSnapshot()) {
  let current = initial;
  const listeners = new Set<(snapshot: SessionSnapshot) => void>();
  return {
    get snapshot() { return current; },
    subscribe(listener: (snapshot: SessionSnapshot) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(snapshot: SessionSnapshot) {
      current = snapshot;
      for (const listener of listeners) listener(snapshot);
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

function withoutDocuments(value: WorkbenchSummaryV2): WorkbenchSummaryV2 {
  const result = { ...value };
  delete result.documents;
  return result;
}

async function mountWorkspace(api: WorkspaceApi | undefined, runtime = createRuntime()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/workspace', name: 'workspace', component: WorkspacePage },
      { path: '/tasks/:taskId', name: 'task-detail', component: { template: '<p>Task route</p>' } },
    ],
  });
  await router.push('/workspace');
  await router.isReady();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = mount({ template: '<RouterView />' }, {
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient }]],
      provide: {
        'session-runtime': runtime,
        ...(api === undefined ? {} : { [WORKSPACE_API_KEY]: api }),
      },
    },
  });
  return { wrapper, router, runtime, queryClient };
}

describe('WorkspacePage atomic summary', () => {
  it('keeps the signed host landing when the explicit Workbench provider is absent without an injection warning', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { wrapper } = await mountWorkspace(undefined);
    await flushPromises();

    expect(wrapper.get('h1').text()).toBe('工作台骨架已就绪');
    expect(wrapper.text()).toContain('还没有接入业务数据');
    expect(wrapper.text()).not.toContain('工作台摘要未启用');
    expect(warning).not.toHaveBeenCalledWith(expect.stringContaining('injection'));
  });

  it('shows a safe forbidden landing without requesting when workbench.read is absent', async () => {
    const getWorkbenchSummaryV2 = vi.fn().mockResolvedValue(summary());
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 }, createRuntime(
      authenticatedSnapshot('org-a', 1, 1, ['task.read']),
    ));
    await flushPromises();

    expect(wrapper.text()).toContain('当前身份无权读取工作台摘要');
    expect(getWorkbenchSummaryV2).not.toHaveBeenCalled();
    expect(wrapper.text()).not.toContain('Org A task');
  });

  it('distinguishes omitted sections from authorized zero buckets and renders server counts and time context', async () => {
    const response = withoutDocuments(summary());
    const getWorkbenchSummaryV2 = vi.fn().mockResolvedValue(response);
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 });

    await vi.waitFor(() => expect(wrapper.text()).toContain('Org A task'));

    expect(getWorkbenchSummaryV2).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="section-documents"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="section-tasks"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="bucket-count-today"]').text()).toBe('4');
    expect(wrapper.get('[data-testid="bucket-count-upcoming"]').text()).toBe('0');
    expect(wrapper.text()).toContain('2026-12-12T07:59:00Z');
    expect(wrapper.text()).toContain('Asia/Shanghai');
    const taskLink = wrapper.get('a[data-testid="task-card"]');
    expect(taskLink.attributes('href')).toBe(`/tasks/${taskId}`);
    expect(taskLink.attributes('href')).not.toContain('untrusted.invalid');
  });

  it('uses a module-neutral scope caption and preserves R04 section visibility and counts', async () => {
    const getWorkbenchSummaryV2 = vi.fn().mockResolvedValue(r04Summary());
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 });

    await vi.waitFor(() => expect(wrapper.get('[data-testid="bucket-count-documents-reviewPending"]').text()).toBe('2'));

    const snapshotCaption = wrapper.get('[data-testid="summary-as-of"]').text();
    expect(snapshotCaption).toContain('各模块按授权范围展示');
    expect(snapshotCaption).not.toContain('本人范围');
    expect(wrapper.find('[data-testid="section-documents"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="section-deliveries"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="bucket-count-today"]').text()).toBe('1');
  });

  it('labels recently issued documents and due delivery milestones with their signed time windows', async () => {
    const getWorkbenchSummaryV2 = vi.fn().mockResolvedValue(r04Summary(true));
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 });

    await vi.waitFor(() => expect(wrapper.get('[data-testid="bucket-count-deliveries-milestonesDue"]').text()).toBe('3'));

    expect(wrapper.text()).toContain('近 7 日签发');
    expect(wrapper.text()).toContain('今日到期');
    expect(wrapper.text()).not.toContain('最近签发');
    expect(wrapper.text()).not.toContain('即将到期');
  });

  it('renders an authorized dependency failure as one page-level error without partial cards', async () => {
    const { wrapper } = await mountWorkspace({
      getWorkbenchSummaryV2: vi.fn().mockRejectedValue(new Error('summary dependency failed')),
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain('工作台服务暂不可用'));

    expect(wrapper.find('[data-testid="section-tasks"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="section-documents"]').exists()).toBe(false);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });

  it('clears prior scope data and ignores a late response from the previous identity', async () => {
    const delayedOrgB = deferred<WorkbenchSummaryV2>();
    const getWorkbenchSummaryV2 = vi.fn()
      .mockResolvedValueOnce(summary('Org A'))
      .mockReturnValueOnce(delayedOrgB.promise)
      .mockResolvedValueOnce(summary('Org C'));
    const runtime = createRuntime();
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 }, runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('Org A task'));
    runtime.update(authenticatedSnapshot('org-b', 2, 2));
    await vi.waitFor(() => expect(getWorkbenchSummaryV2).toHaveBeenCalledTimes(2));
    await flushPromises();
    expect(wrapper.text()).not.toContain('Org A task');
    expect(wrapper.text()).toContain('正在同步工作台摘要');

    runtime.update(authenticatedSnapshot('org-c', 3, 3));
    await vi.waitFor(() => expect(wrapper.text()).toContain('Org C task'));
    delayedOrgB.resolve(summary('Stale Org B'));
    await flushPromises();

    expect(wrapper.text()).toContain('Org C task');
    expect(wrapper.text()).not.toContain('Stale Org B');
    expect(getWorkbenchSummaryV2).toHaveBeenCalledTimes(3);
  });

  it('clears the summary immediately when workbench.read is revoked and does not issue another read', async () => {
    const getWorkbenchSummaryV2 = vi.fn().mockResolvedValue(summary());
    const runtime = createRuntime();
    const { wrapper } = await mountWorkspace({ getWorkbenchSummaryV2 }, runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('Org A task'));
    runtime.update(authenticatedSnapshot('org-a', 2, 2, ['task.read']));
    await flushPromises();

    expect(wrapper.text()).toContain('当前身份无权读取工作台摘要');
    expect(wrapper.text()).not.toContain('Org A task');
    expect(getWorkbenchSummaryV2).toHaveBeenCalledTimes(1);
  });
});
