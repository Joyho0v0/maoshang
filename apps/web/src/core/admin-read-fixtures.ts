import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.4-review/types';

import { getStage9Fixture } from './stage9-fixtures';
import type { ApiRequest, HttpResponse } from './types';

type OrganizationTreeV2 = components['schemas']['OrganizationTreeV2'];
type IdentityUserPageV2 = components['schemas']['IdentityUserPageV2'];
type IdentityUserFixture = IdentityUserPageV2['data'][number];
type GrantableAccessCatalogV2 = components['schemas']['GrantableAccessCatalogV2'];

const organizationId = '00000000-0000-4000-8000-000000000001';
const currentUserId = '00000000-0000-4000-8000-000000000101';
const groupId = '00000000-0000-4000-8000-000000000201';
const secondPageCursor = 'v2.adminUsers.fixturePage2Signature';

const organizationTree: OrganizationTreeV2 = {
  nodes: [
    {
      id: '00000000-0000-4000-8000-000000000011',
      name: '出口事业部',
      parentId: null,
      path: ['00000000-0000-4000-8000-000000000011'],
      depth: 0,
      status: 'ACTIVE',
      capabilities: [],
    },
    {
      id: '00000000-0000-4000-8000-000000000012',
      name: '华东组',
      parentId: '00000000-0000-4000-8000-000000000010',
      path: ['00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000012'],
      depth: 1,
      status: 'ACTIVE',
      capabilities: [],
    },
  ],
};

const users: IdentityUserFixture[] = [
  {
    id: currentUserId,
    organizationId,
    email: 'admin@example.test',
    displayName: '演示管理员',
    status: 'ACTIVE',
    roles: [{ visibility: 'VISIBLE', id: '00000000-0000-4000-8000-000000000301', label: '组织管理员' }],
    groups: [{ visibility: 'VISIBLE', id: groupId, label: '华东组' }],
    dataScopes: ['GROUP_SET'],
    capabilities: [],
    updatedAt: '2026-12-12T08:00:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    organizationId,
    email: null,
    displayName: '林晓',
    status: 'ACTIVE',
    roles: [{ visibility: 'VISIBLE', id: '00000000-0000-4000-8000-000000000302', label: '销售' }],
    groups: [{ visibility: 'REDACTED', id: null, label: null }],
    dataScopes: ['OWN'],
    capabilities: [],
    updatedAt: '2026-12-11T08:00:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    organizationId,
    email: 'chen@example.test',
    displayName: '陈禾',
    status: 'INVITED',
    roles: [{ visibility: 'REDACTED', id: null, label: null }],
    groups: [],
    dataScopes: ['OWN'],
    capabilities: [],
    updatedAt: '2026-12-10T08:00:00Z',
  },
] satisfies IdentityUserPageV2['data'];

const loginNames = new Map([
  [currentUserId, 'demo.admin'],
  ['00000000-0000-4000-8000-000000000102', 'lin.xiao'],
  ['00000000-0000-4000-8000-000000000103', 'chen.he'],
]);

const allowedRole = getStage9Fixture('grantable-catalog-item-allowed')?.value;
const deniedRole = getStage9Fixture('grantable-catalog-item-denied')?.value;
if (!isGrantableItem(allowedRole) || !isGrantableItem(deniedRole)) {
  throw new Error('Missing signed grantable catalog fixture samples.');
}

const grantableCatalog: GrantableAccessCatalogV2 = {
  roles: [allowedRole, deniedRole],
  groups: [
    { id: groupId, label: '华东组', grantable: true, denialReason: null },
    { id: '00000000-0000-4000-8000-000000000299', label: '其他事业部', grantable: false, denialReason: 'OUTSIDE_ACTOR_SCOPE' },
  ],
  dataScopes: [
    { id: 'OWN', label: '本人', grantable: true, denialReason: null },
    { id: 'ALL_ORG', label: '全组织', grantable: false, denialReason: 'OUTSIDE_ACTOR_SCOPE' },
  ],
  managementRoutes: {
    getUser: 'GET /api/v1/users/{id}',
    createUser: 'POST /api/v1/organizations/{id}/users',
    updateRoleBindings: 'PUT /api/v1/users/{id}/role-bindings',
    updateDataScopeGrants: 'PUT /api/v1/users/{id}/data-scope-grants',
    disableUser: 'POST /api/v1/users/{id}/disable',
    listAuditEvents: 'GET /api/v1/audit-events',
  },
};

export const ADMIN_READ_FIXTURE_RESPONSES = Object.freeze({
  getCurrentOrganizationTreeV2: (): HttpResponse<OrganizationTreeV2> => ({
    status: 200,
    data: fixtureName() === 'empty-group' ? { nodes: [] } : organizationTree,
    headers: {},
  }),
  listOrganizationUsersV2: (request: ApiRequest): HttpResponse<IdentityUserPageV2> => {
    const url = new URL(request.href, 'http://localhost');
    const cursor = url.searchParams.get('page[after]');
    const search = url.searchParams.get('filter[search]')?.toLocaleLowerCase();
    const fixture = fixtureName();
    const visibleUsers = fixture === 'empty-group'
      ? []
      : fixture === 'own'
        ? users.filter((candidate) => candidate.id === currentUserId)
        : users;
    const filteredUsers = search === undefined || search === ''
      ? visibleUsers
      : visibleUsers.filter((candidate) => `${candidate.displayName} ${loginNames.get(candidate.id) ?? ''}`.toLocaleLowerCase().includes(search));
    const page = cursor === secondPageCursor ? filteredUsers.slice(2) : filteredUsers.slice(0, 2);
    const nextCursor = cursor === null && filteredUsers.length > 2 ? secondPageCursor : null;
    return {
      status: 200,
      data: { data: page, page: { nextCursor, hasNext: nextCursor !== null } },
      headers: {},
    };
  },
  getGrantableAccessCatalogV2: (): HttpResponse<GrantableAccessCatalogV2> => ({
    status: 200,
    data: grantableCatalog,
    headers: {},
  }),
});

function fixtureName(): string | null {
  if (typeof location === 'undefined') return null;
  return new URLSearchParams(location.search).get('fixture');
}

function isGrantableItem(value: unknown): value is GrantableAccessCatalogV2['roles'][number] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string'
    && typeof item.label === 'string'
    && typeof item.grantable === 'boolean'
    && (item.denialReason === null || typeof item.denialReason === 'string');
}
