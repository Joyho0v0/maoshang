import { describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { IdentityV2ReadController } from '../../apps/api/src/modules/identity/transport/identity-v2-read.controller.js';
import {
  IdentityV2CursorError,
  IdentityV2CursorKeyUnavailableError,
  IdentityV2ReadService,
} from '../../apps/api/src/modules/identity/application/identity-v2-read.service.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../apps/api/src/modules/identity/domain/authz.js';
import type {
  IdentityV2ReadStore,
  UserListQuery,
} from '../../apps/api/src/modules/identity/infrastructure/postgres-identity-v2-read.store.js';

const organizationId = '00000000-0000-4000-8000-000000000701';
const visibleGroupId = '00000000-0000-4000-8000-000000000702';
const hiddenGroupId = '00000000-0000-4000-8000-000000000703';
const secondHiddenGroupId = '00000000-0000-4000-8000-000000000720';
const targetUserId = '00000000-0000-4000-8000-000000000704';
const roleId = '00000000-0000-4000-8000-000000000705';
const secondRoleId = '00000000-0000-4000-8000-000000000723';
const cursorSecret = 'isolated-identity-read-cursor-secret-2026';

describe('IdentityV2ReadService', () => {
  it('redacts out-of-scope affiliations and suppresses actions when only a secondary group is in scope', async () => {
    const store = readStore();
    const service = new IdentityV2ReadService(store, cursorSecret);
    const principal = makePrincipal('00000000-0000-4000-8000-000000000706', [
      'user.list', 'identity.role.grant', 'identity.scope.grant', 'identity.user.disable',
    ], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [visibleGroupId] },
      { resourceType: 'ORGANIZATION', scopeType: 'GROUP_SET', groupIds: [visibleGroupId] },
    ]);

    const result = await service.listOrganizationUsers(principal, {
      organizationId,
      pageSize: 20,
      sort: 'displayName,id',
      filters: {},
    });

    expect(result.data[0]).toMatchObject({
      id: targetUserId,
      email: 'target@example.test',
      roles: [{ visibility: 'REDACTED', id: null, label: null }],
      groups: [
        { visibility: 'VISIBLE', id: visibleGroupId, label: 'Visible group' },
        { visibility: 'REDACTED', id: null, label: null },
      ],
      dataScopes: ['GROUP_SET'],
      capabilities: [],
    });
    expect(store.lastQuery?.groupVisibility).toEqual({ all: false, groupIds: [visibleGroupId] });
  });

  it('binds signed cursors to the actor identity even when both actors have identical scopes', async () => {
    const store = readStore();
    const service = new IdentityV2ReadService(store, cursorSecret);
    const scope = { resourceType: 'USER', scopeType: 'OWN', groupIds: [] } satisfies DataScopeGrant;
    const firstPrincipal = makePrincipal('00000000-0000-4000-8000-000000000711', ['user.list'], [scope]);
    const secondPrincipal = makePrincipal('00000000-0000-4000-8000-000000000712', ['user.list'], [scope]);
    const input = { organizationId, pageSize: 1, sort: 'displayName,id' as const, filters: {} };

    const firstPage = await service.listOrganizationUsers(firstPrincipal, input);
    expect(firstPage.page.nextCursor).toBeTypeOf('string');
    await expect(service.listOrganizationUsers(secondPrincipal, { ...input, after: firstPage.page.nextCursor as string }))
      .rejects.toBeInstanceOf(IdentityV2CursorError);
  });

  it('binds signed cursors to the normalized USER scope and keeps the last tuple for the next page', async () => {
    const store = readStore();
    const service = new IdentityV2ReadService(store, cursorSecret);
    const firstPrincipal = makePrincipal('00000000-0000-4000-8000-000000000714', ['user.list'], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [visibleGroupId, hiddenGroupId] },
    ]);
    const reorderedPrincipal = makePrincipal(firstPrincipal.userId, ['user.list'], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [hiddenGroupId, visibleGroupId] },
    ]);
    const changedPrincipal = makePrincipal(firstPrincipal.userId, ['user.list'], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [visibleGroupId] },
    ]);
    const input = { organizationId, pageSize: 1, sort: 'displayName,id' as const, filters: {} };

    const firstPage = await service.listOrganizationUsers(firstPrincipal, input);
    await service.listOrganizationUsers(reorderedPrincipal, { ...input, after: firstPage.page.nextCursor as string });
    expect(store.lastQuery?.after).toEqual({ value: 'target', id: targetUserId });
    await expect(service.listOrganizationUsers(changedPrincipal, { ...input, after: firstPage.page.nextCursor as string }))
      .rejects.toBeInstanceOf(IdentityV2CursorError);
  });

  it('keeps large normalized multi-value filters within the signed cursor limit', async () => {
    const store = readStore();
    const service = new IdentityV2ReadService(store, cursorSecret);
    const principal = makePrincipal('00000000-0000-4000-8000-000000000724', ['user.list'], [
      { resourceType: 'USER', scopeType: 'ALL_ORG', groupIds: [] },
    ]);
    const groupIds = Array.from({ length: 80 }, (_, index) => `00000000-0000-4000-8000-${String(800 + index).padStart(12, '0')}`);
    const input = {
      organizationId,
      pageSize: 20,
      sort: 'displayName,id' as const,
      filters: { groupIds },
    };

    const firstPage = await service.listOrganizationUsers(principal, input);
    const cursor = firstPage.page.nextCursor as string;
    expect(cursor.length).toBeLessThanOrEqual(4096);
    await expect(service.listOrganizationUsers(principal, {
      ...input,
      filters: { groupIds: [...groupIds].reverse() },
      after: cursor,
    })).resolves.toMatchObject({ page: { hasNext: true } });
    await expect(service.listOrganizationUsers(principal, {
      ...input,
      filters: { groupIds: groupIds.slice(0, -1) },
      after: cursor,
    })).rejects.toBeInstanceOf(IdentityV2CursorError);
  });

  it('intersects grantable groups with both resource scopes and hides catalogs without the matching grant permission', async () => {
    const store = readStore({
      roles: [
        { code: 'SALES', label: 'Sales', permissions: ['user.list'] },
        { code: 'SUPER_ADMIN', label: 'Super administrator', permissions: ['user.list', 'identity.user.disable'] },
      ],
      groups: [
        { id: visibleGroupId, name: 'Visible group', status: 'ACTIVE' },
        { id: hiddenGroupId, name: 'Out of scope', status: 'ACTIVE' },
        { id: '00000000-0000-4000-8000-000000000715', name: 'Inactive group', status: 'DISABLED' },
      ],
    });
    const service = new IdentityV2ReadService(store, cursorSecret);
    const actor = makePrincipal('00000000-0000-4000-8000-000000000716', [
      'access.grantable.read', 'identity.role.grant', 'identity.scope.grant', 'user.list',
    ], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [visibleGroupId, hiddenGroupId, '00000000-0000-4000-8000-000000000715'] },
      { resourceType: 'ORGANIZATION', scopeType: 'GROUP_SET', groupIds: [visibleGroupId, '00000000-0000-4000-8000-000000000715'] },
    ]);

    const catalog = await service.getGrantableAccessCatalog(actor, organizationId) as {
      roles: Array<{ id: string; grantable: boolean; denialReason: string | null }>;
      groups: Array<{ id: string; grantable: boolean; denialReason: string | null }>;
      dataScopes: Array<{ id: string; grantable: boolean; denialReason: string | null }>;
    };
    expect(catalog.roles).toEqual([
      { id: 'SALES', label: 'Sales', grantable: true, denialReason: null },
      { id: 'SUPER_ADMIN', label: 'Super administrator', grantable: false, denialReason: 'OUTSIDE_ACTOR_SCOPE' },
    ]);
    expect(catalog.groups).toEqual([
      { id: visibleGroupId, label: 'Visible group', grantable: true, denialReason: null },
      { id: '00000000-0000-4000-8000-000000000715', label: 'Inactive group', grantable: false, denialReason: 'INACTIVE' },
    ]);
    expect(catalog.dataScopes.find((item) => item.id === 'GROUP_SET')).toEqual({
      id: 'GROUP_SET', label: 'Selected groups', grantable: true, denialReason: null,
    });

    const inactiveOnly = makePrincipal('00000000-0000-4000-8000-000000000717', [
      'access.grantable.read', 'identity.scope.grant',
    ], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: ['00000000-0000-4000-8000-000000000715'] },
      { resourceType: 'ORGANIZATION', scopeType: 'GROUP_SET', groupIds: ['00000000-0000-4000-8000-000000000715'] },
    ]);
    const inactiveCatalog = await service.getGrantableAccessCatalog(inactiveOnly, organizationId) as typeof catalog;
    expect(inactiveCatalog.dataScopes.find((item) => item.id === 'GROUP_SET')?.grantable).toBe(false);

    const mismatched = makePrincipal('00000000-0000-4000-8000-000000000718', [
      'access.grantable.read', 'identity.scope.grant',
    ], [
      { resourceType: 'USER', scopeType: 'GROUP_SET', groupIds: [visibleGroupId] },
      { resourceType: 'ORGANIZATION', scopeType: 'GROUP_SET', groupIds: [hiddenGroupId] },
    ]);
    const mismatchedCatalog = await service.getGrantableAccessCatalog(mismatched, organizationId) as typeof catalog;
    expect(mismatchedCatalog.groups).toEqual([]);
    expect(mismatchedCatalog.dataScopes.find((item) => item.id === 'GROUP_SET')?.grantable).toBe(false);

    const readOnly = makePrincipal('00000000-0000-4000-8000-000000000719', ['access.grantable.read'], [
      { resourceType: 'USER', scopeType: 'ALL_ORG', groupIds: [] },
      { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] },
    ]);
    const readOnlyCatalog = await service.getGrantableAccessCatalog(readOnly, organizationId) as typeof catalog;
    expect(readOnlyCatalog.roles).toEqual([]);
    expect(readOnlyCatalog.groups).toEqual([]);
    expect(readOnlyCatalog.dataScopes).toEqual([]);
  });

  it('fails closed when cursor signing has no configured key', async () => {
    const service = new IdentityV2ReadService(readStore());
    await expect(service.listOrganizationUsers(makePrincipal('00000000-0000-4000-8000-000000000713', ['user.list'], []), {
      organizationId,
      pageSize: 20,
      sort: 'displayName,id',
      filters: {},
    })).rejects.toBeInstanceOf(IdentityV2CursorKeyUnavailableError);
  });

  it('returns controlled 503 when the read controller has no cursor signing key', async () => {
    const controller = new IdentityV2ReadController(new IdentityV2ReadService(readStore()));
    const request = {
      user: makePrincipal('00000000-0000-4000-8000-000000000721', ['user.list'], [
        { resourceType: 'USER', scopeType: 'ALL_ORG', groupIds: [] },
      ]),
      headers: {},
      query: {},
    } as FastifyRequest & { user: AuthorizationPrincipal };
    await expect(controller.listOrganizationUsers(request, organizationId, {} as FastifyReply)).rejects.toMatchObject({
      problem: { status: 503, code: 'DEPENDENCY_UNAVAILABLE', retryable: true },
    });
  });

  it('denies an organization tree when its resource scope is OWN', async () => {
    const controller = new IdentityV2ReadController(new IdentityV2ReadService(readStore(), cursorSecret));
    const request = {
      user: makePrincipal('00000000-0000-4000-8000-000000000722', ['organization.tree.read'], [
        { resourceType: 'ORGANIZATION', scopeType: 'OWN', groupIds: [] },
      ]),
      headers: {},
      query: {},
    } as FastifyRequest & { user: AuthorizationPrincipal };
    await expect(controller.getCurrentOrganizationTree(request, {} as FastifyReply)).rejects.toMatchObject({
      problem: { status: 403, code: 'PERMISSION_DENIED' },
    });
  });
});

function readStore(sources: { roles?: readonly { code: string; label: string; permissions: readonly string[] }[]; groups?: readonly { id: string; name: string; status: 'ACTIVE' | 'DISABLED' }[] } = {}): IdentityV2ReadStore & { lastQuery?: UserListQuery } {
  const result = {
    data: [{
      id: targetUserId,
      organizationId,
      email: 'target@example.test',
      displayName: 'Target',
      status: 'ACTIVE' as const,
      roles: [
        { id: roleId, label: 'Sensitive role' },
        { id: secondRoleId, label: 'Another sensitive role' },
      ],
      groups: [
        { id: visibleGroupId, label: 'Visible group' },
        { id: hiddenGroupId, label: 'Hidden group' },
        { id: secondHiddenGroupId, label: 'Another hidden group' },
      ],
      dataScopes: ['GROUP_SET' as const],
      primaryBusinessGroupId: hiddenGroupId,
      updatedAt: '2026-12-13T00:00:00.000Z',
    }],
    hasNext: true,
    lastTuple: { value: 'target', id: targetUserId },
  };
  const store = {
    lastQuery: undefined as UserListQuery | undefined,
    listOrganizationGroups: vi.fn(async () => []),
    listOrganizationUsers: vi.fn(async (query: UserListQuery) => {
      store.lastQuery = query;
      return result;
    }),
    getGrantableAccessSources: vi.fn(async () => ({ roles: sources.roles ?? [], groups: sources.groups ?? [] })),
  };
  return store as IdentityV2ReadStore & { lastQuery?: UserListQuery };
}

function makePrincipal(userId: string, permissions: readonly string[], grants: readonly DataScopeGrant[]): AuthorizationPrincipal {
  return {
    userId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(permissions),
    scopes: new Map(grants.map((grant) => [grant.resourceType, grant])),
    authzVersion: 3,
    sessionEpoch: 2,
  };
}
