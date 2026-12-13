import { createStage9Request } from './stage9-contract';
import { createStage9FixtureAdapter } from './stage9-fixtures';
import { SessionEpochChangedError, SessionRuntime } from './session-runtime';
import type { ContractAdapter, SessionIdentity, SessionUser } from './types';
import signedRuntimeDocument from '../../../../packages/contracts/openapi/v2/review/2.2.4-review-validation-r1/runtime-document.json';
// @ts-expect-error The accepted emitted candidate validator has no declaration file by design.
import { createV2RuntimeValidator } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/runtime-validator.mjs';
import {
  adminReadPageStateForError,
  adminReadQueryKey,
  adminReadSessionContext,
  createAdminApi,
} from './admin-api';
import { ADMIN_READ_FIXTURE_RESPONSES } from './admin-read-fixtures';

const user: SessionUser = { id: 'user-1', organizationId: 'org-1', displayName: '测试管理员' };

function identity(capabilities: string[], overrides: Partial<SessionIdentity> = {}): SessionIdentity {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    capabilities,
    scopeSummary: { groupIds: ['group-1'] },
    authzVersion: 3,
    serverSessionEpoch: 8,
    ...overrides,
  };
}

function createRuntime(request: ContractAdapter['request']): SessionRuntime {
  const currentIdentity = identity([
    'organization.tree.read',
    'user.list',
    'access.grantable.read',
  ]);
  const adapter: ContractAdapter = {
    bootstrap: async () => ({ authenticated: true, user, identity: currentIdentity, csrfToken: 'csrf' }),
    login: async () => ({ user, identity: currentIdentity, csrfToken: 'csrf' }),
    logout: async () => undefined,
    rotateCsrf: async () => ({ csrfToken: 'csrf' }),
    request,
  };
  const runtime = new SessionRuntime(adapter);
  runtime.observeIdentity(currentIdentity, user);
  return runtime;
}

function emptyPage() {
  return { data: [], page: { nextCursor: null, hasNext: false } };
}

describe('Admin read API', () => {
  it('keeps each GET under its exact permission and uses session organization for user reads', async () => {
    const requests: Array<{ operationId?: string; method: string; href: string }> = [];
    const runtime = createRuntime(async (request) => {
      requests.push(request);
      const data = request.operationId === 'listOrganizationUsersV2'
        ? emptyPage()
        : request.operationId === 'getCurrentOrganizationTreeV2'
          ? { nodes: [] }
          : { roles: [], groups: [], dataScopes: [], managementRoutes: {} };
      return { status: 200, data, headers: {} };
    });
    const api = createAdminApi(runtime);

    const treeContext = adminReadSessionContext(runtime.snapshot, 'organization.tree.read');
    const userContext = adminReadSessionContext(runtime.snapshot, 'user.list');
    const catalogContext = adminReadSessionContext(runtime.snapshot, 'access.grantable.read');
    expect(treeContext).toBeDefined();
    expect(userContext).toBeDefined();
    expect(catalogContext).toBeDefined();

    await api.getCurrentOrganizationTree(treeContext!);
    await api.listOrganizationUsers(userContext!, { after: 'opaque-cursor', search: 'Ada' });
    await api.getGrantableAccessCatalog(catalogContext!);

    expect(requests).toHaveLength(3);
    expect(requests[0]).toMatchObject({
      operationId: 'getCurrentOrganizationTreeV2',
      method: 'GET',
    });
    expect(new URL(requests[0]!.href, 'http://localhost').pathname).toBe('/api/v2/organizations/current/tree');
    expect(requests[1]).toMatchObject({
      operationId: 'listOrganizationUsersV2',
      method: 'GET',
    });
    expect(new URL(requests[1]!.href, 'http://localhost').pathname).toBe('/api/v2/organizations/org-1/users');
    expect(new URL(requests[1]!.href, 'http://localhost').search).toBe('?page%5Bafter%5D=opaque-cursor&page%5Bsize%5D=20&filter%5Bsearch%5D=Ada');
    expect(requests[2]).toMatchObject({
      operationId: 'getGrantableAccessCatalogV2',
      method: 'GET',
    });
    expect(new URL(requests[2]!.href, 'http://localhost').pathname).toBe('/api/v2/organizations/org-1/grantable-access');
    expect(requests.every((request) => request.method === 'GET')).toBe(true);
  });

  it('does not derive access to one read from a different Admin capability', () => {
    const noTree = adminReadSessionContext({
      status: 'authenticated',
      epoch: 4,
      identity: identity(['user.list', 'access.grantable.read']),
    }, 'organization.tree.read');
    const noUsers = adminReadSessionContext({
      status: 'authenticated',
      epoch: 4,
      identity: identity(['organization.tree.read', 'access.grantable.read']),
    }, 'user.list');
    const noCatalog = adminReadSessionContext({
      status: 'authenticated',
      epoch: 4,
      identity: identity(['organization.tree.read', 'user.list']),
    }, 'access.grantable.read');

    expect(noTree).toBeUndefined();
    expect(noUsers).toBeUndefined();
    expect(noCatalog).toBeUndefined();
  });

  it('rejects stale context before dispatch and rejects a response after identity changes', async () => {
    let currentIdentity = identity(['organization.tree.read', 'user.list', 'access.grantable.read']);
    let resolveTree: ((response: { status: number; data: unknown; headers: Record<string, string> }) => void) | undefined;
    const dispatched: string[] = [];
    const adapter: ContractAdapter = {
      bootstrap: async () => ({ authenticated: true, user, identity: currentIdentity, csrfToken: 'csrf' }),
      login: async () => ({ user, identity: currentIdentity, csrfToken: 'csrf' }),
      logout: async () => undefined,
      rotateCsrf: async () => ({ csrfToken: 'csrf' }),
      request: async (request) => {
        dispatched.push(request.operationId ?? 'unknown');
        if (request.operationId === 'getCurrentOrganizationTreeV2') {
          return new Promise((resolve) => { resolveTree = resolve; });
        }
        return { status: 200, data: {}, headers: {} };
      },
    };
    const runtime = new SessionRuntime(adapter);
    runtime.observeIdentity(currentIdentity, user);
    const api = createAdminApi(runtime);
    const initialContext = adminReadSessionContext(runtime.snapshot, 'organization.tree.read')!;
    const pending = api.getCurrentOrganizationTree(initialContext);

    currentIdentity = identity(['user.list', 'access.grantable.read'], { authzVersion: 4 });
    runtime.observeIdentity(currentIdentity, user);
    resolveTree?.({ status: 200, data: { nodes: [{ id: 'stale-node' }] }, headers: {} });

    await expect(pending).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(dispatched).toEqual(['getCurrentOrganizationTreeV2']);
    const staleRequest = api.getCurrentOrganizationTree(initialContext);
    await expect(staleRequest).rejects.toBeInstanceOf(SessionEpochChangedError);
    expect(dispatched).toHaveLength(1);
  });

  it('uses a session and permission scoped query key', () => {
    const snapshot = {
      status: 'authenticated' as const,
      epoch: 6,
      identity: identity(['user.list']),
    };
    const context = adminReadSessionContext(snapshot, 'user.list')!;
    const key = adminReadQueryKey('listOrganizationUsersV2', context, { after: 'cursor-2', search: 'Ada' });

    expect(key).toContain('listOrganizationUsersV2');
    expect(JSON.stringify(key)).toContain('cursor-2');
    expect(JSON.stringify(key)).toContain('Ada');
    expect(JSON.stringify(key)).toContain('org-1');
    expect(key).not.toEqual(adminReadQueryKey('listOrganizationUsersV2', undefined));
  });

  it.each([
    [403, 'forbidden'],
    [404, 'empty'],
    [503, 'offline'],
    [500, 'error'],
  ] as const)('maps HTTP %i to a safe Admin state', (status, expected) => {
    expect(adminReadPageStateForError({ type: 'about:blank', title: 'read failed', status })).toBe(expected);
  });

  it('resolves the signed grantable allow and deny samples through fixture GETs', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const response = await adapter.request(createStage9Request('getGrantableAccessCatalogV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
    }));
    const catalog = response.data as {
      roles: Array<{ id: string; grantable: boolean; denialReason: string | null }>;
      groups: unknown[];
      dataScopes: unknown[];
      managementRoutes: unknown;
    };

    expect(response.status).toBe(200);
    expect(catalog.roles).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'sales-manager', grantable: true, denialReason: null }),
      expect.objectContaining({ id: 'system-admin', grantable: false, denialReason: 'SYSTEM_MANAGED' }),
    ]));
    expect(catalog.groups.length).toBeGreaterThan(0);
    expect(catalog.dataScopes.length).toBeGreaterThan(0);
    expect(catalog).not.toHaveProperty('permissions');
  });

  it('returns fixture user pages by the requested cursor and keeps GROUP_SET empty', async () => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const pageOne = await adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20 },
    }));
    const pageOneCursor = (pageOne.data as { page: { nextCursor: string | null } }).page.nextCursor;
    expect(pageOneCursor).not.toBeNull();
    const pageTwo = await adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20, 'page[after]': pageOneCursor! },
    }));
    window.history.replaceState({}, '', '/?fixture=empty-group');
    const emptyGroup = await adapter.request(createStage9Request('getCurrentOrganizationTreeV2', {}));
    window.history.replaceState({}, '', '/');

    expect((pageOne.data as { data: unknown[]; page: { nextCursor: string | null } }).data).toHaveLength(2);
    expect((pageTwo.data as { data: unknown[]; page: { hasNext: boolean } }).data).toHaveLength(1);
    expect((pageTwo.data as { page: { hasNext: boolean } }).page.hasNext).toBe(false);
    expect((emptyGroup.data as { nodes: unknown[] }).nodes).toEqual([]);
  });

  it('keeps all Admin fixture responses valid under the signed runtime schemas', async () => {
    const validator = createV2RuntimeValidator(signedRuntimeDocument as Record<string, unknown>);
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: ADMIN_READ_FIXTURE_RESPONSES });
    const tree = await adapter.request(createStage9Request('getCurrentOrganizationTreeV2', {}));
    const firstPage = await adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20 },
    }));
    const cursor = (firstPage.data as { page: { nextCursor: string | null } }).page.nextCursor;
    if (cursor === null) throw new Error('The Admin fixture first page must expose its continuation cursor.');
    const nextPage = await adapter.request(createStage9Request('listOrganizationUsersV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
      query: { 'page[size]': 20, 'page[after]': cursor },
    }));
    const catalog = await adapter.request(createStage9Request('getGrantableAccessCatalogV2', {
      pathParams: { organizationId: '00000000-0000-4000-8000-000000000001' },
    }));

    expect(validator.validate('OrganizationTreeV2', tree.data), JSON.stringify(validator.errors)).toBe(true);
    expect(validator.validate('IdentityUserPageV2', firstPage.data), JSON.stringify(validator.errors)).toBe(true);
    expect(validator.validate('IdentityUserPageV2', nextPage.data), JSON.stringify(validator.errors)).toBe(true);
    expect(validator.validate('GrantableAccessCatalogV2', catalog.data), JSON.stringify(validator.errors)).toBe(true);
  });
});
