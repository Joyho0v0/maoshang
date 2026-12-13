import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory, RouterView } from 'vue-router';

import type { IdentityUserPageV2 } from '../core/admin-api';
import { ADMIN_API_KEY, adminReadQueryKey, adminReadSessionContext, createAdminApi } from '../core/admin-api';
import { ADMIN_READ_FIXTURE_RESPONSES } from '../core/admin-read-fixtures';
import { createStage9FixtureAdapter } from '../core/stage9-fixtures';
import { SessionRuntime } from '../core/session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from '../core/types';
import { createAppRouter } from '../router';

const currentUser: SessionUser = {
  id: '00000000-0000-4000-8000-000000000101',
  organizationId: '00000000-0000-4000-8000-000000000001',
  displayName: '演示管理员',
};

const attachedWrappers: Array<{ unmount: () => void }> = [];

function identity(capabilities: string[], groupId = 'group-1', authzVersion = 3): SessionIdentity {
  return {
    userId: currentUser.id,
    organizationId: currentUser.organizationId,
    capabilities,
    scopeSummary: { organizationId: currentUser.organizationId, groupIds: [groupId] },
    authzVersion,
    serverSessionEpoch: 8,
  };
}

function userRecord(id: string, displayName: string): IdentityUserPageV2['data'][number] {
  return {
    id,
    organizationId: currentUser.organizationId,
    email: `${id}@example.test`,
    displayName,
    status: 'ACTIVE',
    roles: [{ visibility: 'VISIBLE', id: 'role-sales', label: '销售' }],
    groups: [],
    dataScopes: ['OWN'],
    capabilities: [],
    updatedAt: '2026-12-12T08:00:00Z',
  };
}

function userPage(displayName: string, nextCursor: string | null = null): IdentityUserPageV2 {
  return {
    data: [userRecord('current-user', displayName)],
    page: { nextCursor, hasNext: nextCursor !== null },
  };
}

type RequestHandler = ContractAdapter['request'];

function createRuntime(
  currentIdentity: SessionIdentity,
  handler: RequestHandler = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES }).request,
): SessionRuntime {
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user: currentUser, identity: currentIdentity, csrfToken: 'csrf' }),
    login: async () => ({ user: currentUser, identity: currentIdentity, csrfToken: 'csrf' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf' }),
    request: handler,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(currentIdentity, currentUser);
  return runtime;
}

async function mountAdminRoute(path: string, runtime: SessionRuntime, attachToDocument = false) {
  vi.stubEnv('DEV', true);
  vi.stubEnv('MODE', 'test');
  vi.stubEnv('VITE_STAGE9_MODE', 'fixture');
  window.history.replaceState({}, '', path);
  const router = createAppRouter(createMemoryHistory(), runtime);
  await router.push(path);
  await router.isReady();
  const wrapper = mount(RouterView, {
    ...(attachToDocument ? { attachTo: document.body } : {}),
    global: {
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.queryClient }]],
      provide: {
        'session-runtime': runtime,
        [ADMIN_API_KEY]: createAdminApi(runtime),
      },
    },
  });
  if (attachToDocument) attachedWrappers.push(wrapper);
  await flushPromises();
  return { wrapper, router };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

describe('Admin read-only pages', () => {
  afterEach(() => {
    attachedWrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllEnvs();
    window.history.replaceState({}, '', '/');
  });

  it('renders the server-pruned organization nodes in returned order without adding ancestors', async () => {
    const runtime = createRuntime(identity(['organization.tree.read']));
    const { wrapper } = await mountAdminRoute('/admin/organization', runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('出口事业部'));
    expect(wrapper.text().indexOf('出口事业部')).toBeLessThan(wrapper.text().indexOf('华东组'));
    expect(wrapper.text()).not.toContain('已裁剪节点');
    expect(wrapper.findAll('.organization-tree__node')).toHaveLength(2);
  });

  it('loads the organization tree as empty for an empty GROUP_SET fixture', async () => {
    window.history.replaceState({}, '', '/?fixture=empty-group');
    const runtime = createRuntime(identity(['organization.tree.read']));
    const { wrapper } = await mountAdminRoute('/admin/organization?fixture=empty-group', runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('当前范围没有可显示的组织'));
    expect(wrapper.text()).not.toContain('出口事业部');
  });

  it('shows separate catalog allow/deny samples and keeps management routes non-executable', async () => {
    const runtime = createRuntime(identity(['user.list', 'access.grantable.read']));
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('Sales manager'));
    expect(wrapper.text()).toContain('System administrator');
    expect(wrapper.text()).toContain('允许');
    expect(wrapper.text()).toContain('拒绝 · 系统管理项');
    expect(wrapper.text()).not.toContain('permissions');
    expect(wrapper.find('a[href^="/api/v1/"]').exists()).toBe(false);
    expect(wrapper.findAll('button').some((button) => /创建|授予|停用/.test(button.text()))).toBe(false);
  });

  it('renders nullable email as a dash and searches fixture users by hidden login name', async () => {
    const runtime = createRuntime(identity(['user.list']));
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);

    await vi.waitFor(() => expect(wrapper.findAll('table[aria-label="组织用户只读列表"] tbody tr')).toHaveLength(2));
    expect(wrapper.get('input[type="search"]').attributes('placeholder')).toBe('姓名或登录名');
    const firstPageRows = wrapper.findAll('table[aria-label="组织用户只读列表"] tbody tr');
    expect(firstPageRows[0]!.findAll('td')[1]!.text()).toBe('admin@example.test');
    expect(firstPageRows[1]!.text()).toContain('林晓');
    expect(firstPageRows[1]!.findAll('td')[1]!.text()).toBe('—');

    await wrapper.get('input[type="search"]').setValue('lin.xiao');
    await vi.waitFor(() => expect(wrapper.findAll('table[aria-label="组织用户只读列表"] tbody tr')).toHaveLength(1));
    const searchedRow = wrapper.get('table[aria-label="组织用户只读列表"] tbody tr');
    expect(searchedRow.text()).toContain('林晓');
    expect(searchedRow.text()).not.toContain('lin.xiao');
    expect(searchedRow.findAll('td')[1]!.text()).toBe('—');
  });

  it.each([
    ['own', '演示管理员', '林晓'],
    ['empty-group', '当前范围没有可显示的用户', '演示管理员'],
  ] as const)('uses the %s user-list scope fixture without adding rows outside the response', async (fixture, expectedText, hiddenName) => {
    const runtime = createRuntime(identity(['user.list', 'access.grantable.read']));
    const { wrapper } = await mountAdminRoute(`/admin/users?fixture=${fixture}`, runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain(expectedText));
    expect(wrapper.text()).not.toContain(hiddenName);
  });

  it('keeps catalog permission independent and sends no catalog GET when only user.list is granted', async () => {
    const requests: string[] = [];
    const fixtureAdapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const runtime = createRuntime(identity(['user.list']), async (request) => {
      requests.push(request.operationId ?? 'unknown');
      return fixtureAdapter.request(request);
    });
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain('演示管理员'));
    expect(wrapper.text()).toContain('可授予目录需要独立的 access.grantable.read 权限');
    expect(requests).toEqual(['listOrganizationUsersV2']);

    runtime.observeIdentity(identity(['user.list', 'access.grantable.read'], 'group-2', 4), currentUser);
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sales manager'));
    runtime.observeIdentity(identity(['user.list'], 'group-2', 5), currentUser);
    await vi.waitFor(() => expect(wrapper.text()).toContain('可授予目录需要独立的 access.grantable.read 权限'));
    expect(wrapper.text()).not.toContain('Sales manager');
    expect(requests.filter((operation) => operation === 'getGrantableAccessCatalogV2')).toHaveLength(1);
  });

  it('blocks direct navigation without user.list and sends no Admin read request', async () => {
    const requests: string[] = [];
    const fixtureAdapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const runtime = createRuntime(identity(['access.grantable.read']), async (request) => {
      requests.push(request.operationId ?? 'unknown');
      return fixtureAdapter.request(request);
    });
    const { wrapper, router } = await mountAdminRoute('/admin/users', runtime);

    expect(router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1');
    expect(requests).toEqual([]);
    expect(wrapper.text()).not.toContain('演示管理员');
  });

  it('redirects and clears the open Admin page as soon as user.list is revoked', async () => {
    const requests: string[] = [];
    const fixtureAdapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const runtime = createRuntime(identity(['user.list', 'access.grantable.read']), async (request) => {
      requests.push(request.operationId ?? 'unknown');
      return fixtureAdapter.request(request);
    });
    const { wrapper, router } = await mountAdminRoute('/admin/users', runtime);
    await vi.waitFor(() => expect(wrapper.text()).toContain('演示管理员'));
    const userReadsBeforeRevocation = requests.filter((operation) => operation === 'listOrganizationUsersV2').length;

    runtime.observeIdentity(identity(['access.grantable.read'], 'group-2', 4), currentUser);
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/workspace?forbidden=1'));
    await flushPromises();

    expect(requests.filter((operation) => operation === 'listOrganizationUsersV2')).toHaveLength(userReadsBeforeRevocation);
    expect(wrapper.text()).not.toContain('演示管理员');
    expect(wrapper.text()).not.toContain('Sales manager');
  });

  it('follows server cursors and resets to the first cursor when search changes', async () => {
    const requests: string[] = [];
    const fixtureAdapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const runtime = createRuntime(identity(['user.list', 'access.grantable.read']), async (request) => {
      requests.push(request.href);
      return fixtureAdapter.request(request);
    });
    const { wrapper } = await mountAdminRoute('/admin/users', runtime, true);
    await vi.waitFor(() => expect(wrapper.text()).toContain('林晓'));
    expect(wrapper.text()).not.toContain('陈禾');
    expect(wrapper.get('nav[aria-label="用户列表分页"]').findAll('button')[0]?.attributes('disabled')).toBeDefined();

    const nextButton = wrapper.get('nav[aria-label="用户列表分页"]').findAll('button')[1]!;
    await nextButton.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 2 页'));
    await vi.waitFor(() => expect(wrapper.text()).toContain('陈禾'));
    expect(document.activeElement).toBe(wrapper.get('nav[aria-label="用户列表分页"] span').element);
    await vi.waitFor(() => expect(requests.some((href) => new URL(href, 'http://localhost').searchParams.get('page[after]') === 'v2.adminUsers.fixturePage2Signature')).toBe(true));

    await wrapper.get('input[type="search"]').setValue('林');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 1 页'));
    await vi.waitFor(() => expect(requests.some((href) => href.includes('filter%5Bsearch%5D=%E6%9E%97') && !href.includes('page%5Bafter%5D'))).toBe(true));
    await vi.waitFor(() => expect(wrapper.text()).toContain('林晓'));
    expect(wrapper.text()).toContain('林晓');
    expect(wrapper.text()).not.toContain('陈禾');
  });

  it('uses a refreshed first-page cursor instead of stale forward history', async () => {
    const oldCursor = 'v2.adminUsers.oldCursorSignature';
    const newCursor = 'v2.adminUsers.newCursorSignature';
    const requests: string[] = [];
    const runtime = createRuntime(identity(['user.list']), async (request) => {
      const after = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
      requests.push(after ?? 'first-page');
      switch (requests.length) {
        case 1: return { status: 200, data: userPage('第 1 页初始结果', oldCursor), headers: {} };
        case 2: return { status: 200, data: userPage('第 2 页结果'), headers: {} };
        case 3: return { status: 200, data: userPage('第 1 页刷新结果', newCursor), headers: {} };
        default: return { status: 200, data: userPage('使用新游标的第 2 页'), headers: {} };
      }
    });
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);
    const pager = () => wrapper.get('nav[aria-label="用户列表分页"]');

    await vi.waitFor(() => expect(wrapper.text()).toContain('第 1 页初始结果'));
    await pager().findAll('button')[1]!.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 2 页结果'));
    expect(requests[1]).toBe(oldCursor);

    const context = adminReadSessionContext(runtime.snapshot, 'user.list')!;
    await runtime.queryClient.invalidateQueries({
      queryKey: adminReadQueryKey('listOrganizationUsersV2', context),
      exact: true,
    });
    await pager().findAll('button')[0]!.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 1 页刷新结果'));
    await vi.waitFor(() => expect(requests).toHaveLength(3));

    await pager().findAll('button')[1]!.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('使用新游标的第 2 页'));
    await vi.waitFor(() => expect(requests).toHaveLength(4));
    expect(requests[3]).toBe(newCursor);
  });

  it('keeps the pager available on an empty continuation page', async () => {
    const cursor = 'v2.adminUsers.emptyPageCursor';
    const requests: Array<string | null> = [];
    const runtime = createRuntime(identity(['user.list']), async (request) => {
      const after = new URL(request.href, 'http://localhost').searchParams.get('page[after]');
      requests.push(after);
      return after === null
        ? { status: 200, data: userPage('第 1 页用户', cursor), headers: {} }
        : { status: 200, data: { data: [], page: { nextCursor: null, hasNext: false } }, headers: {} };
    });
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);
    const pager = () => wrapper.get('nav[aria-label="用户列表分页"]');

    await vi.waitFor(() => expect(wrapper.text()).toContain('第 1 页用户'));
    await pager().findAll('button')[1]!.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前范围没有可显示的用户'));
    expect(pager().findAll('button')[0]!.attributes('disabled')).toBeUndefined();

    await pager().findAll('button')[0]!.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 1 页用户'));
    expect(requests).toEqual([null, cursor, null]);
  });

  it('clears the list on scope changes and ignores a late response from the prior scope', async () => {
    const stale = deferred<{ status: number; data: unknown; headers: Record<string, string> }>();
    let userCalls = 0;
    const runtime = createRuntime(identity(['user.list']), async (request) => {
      if (request.operationId === 'listOrganizationUsersV2') {
        userCalls += 1;
        if (userCalls === 1) return stale.promise;
        return { status: 200, data: userPage('当前范围用户'), headers: {} };
      }
      throw new Error(`Unexpected operation ${request.operationId}`);
    });
    const { wrapper } = await mountAdminRoute('/admin/users', runtime);
    await vi.waitFor(() => expect(userCalls).toBe(1));

    runtime.observeIdentity(identity(['user.list'], 'group-2', 4), currentUser);
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前范围用户'));
    expect(wrapper.text()).not.toContain('演示管理员');

    stale.resolve({ status: 200, data: userPage('旧范围迟到用户'), headers: {} });
    await flushPromises();
    expect(wrapper.text()).toContain('当前范围用户');
    expect(wrapper.text()).not.toContain('旧范围迟到用户');
    expect(userCalls).toBe(2);
  });

  it.each([
    [403, '组织树需要独立的组织读取权限'],
    [404, '当前授权范围内没有可展示的组织节点'],
    [503, '组织服务暂时不可用'],
  ] as const)('renders a safe state for Admin read HTTP %i', async (status, expectedText) => {
    const runtime = createRuntime(identity(['organization.tree.read']), async () => {
      throw {
        type: 'about:blank',
        title: 'Read failed',
        status,
        code: status === 403 ? 'PERMISSION_DENIED' : status === 404 ? 'RESOURCE_NOT_FOUND' : 'SERVICE_UNAVAILABLE',
        requestId: '00000000-0000-4000-8000-000000000901',
        retryable: status === 503,
      };
    });
    const { wrapper } = await mountAdminRoute('/admin/organization', runtime);

    await vi.waitFor(() => expect(wrapper.text()).toContain(expectedText));
    expect(wrapper.text()).not.toContain('华东组');
  });

  it('offers a retry after a temporary read failure', async () => {
    let attempts = 0;
    const fixtureAdapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const runtime = createRuntime(identity(['organization.tree.read']), async (request) => {
      attempts += 1;
      if (attempts === 1) {
        throw {
          type: 'about:blank',
          title: 'Temporary failure',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          requestId: '00000000-0000-4000-8000-000000000902',
          retryable: true,
        };
      }
      return fixtureAdapter.request(request);
    });
    const { wrapper } = await mountAdminRoute('/admin/organization', runtime);
    await vi.waitFor(() => expect(wrapper.text()).toContain('组织服务暂时不可用'));

    await wrapper.get('button').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('出口事业部'));
    expect(attempts).toBe(2);
  });
});
