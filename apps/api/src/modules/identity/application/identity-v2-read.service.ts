import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { authorize, type AuthorizationPrincipal, type DataScopeGrant } from '../domain/authz.js';
import type {
  IdentityV2ReadStore,
  UserListFilters,
  UserListSort,
} from '../infrastructure/postgres-identity-v2-read.store.js';

export interface UserListInput {
  organizationId: string;
  pageSize: number;
  sort: UserListSort;
  filters: UserListFilters;
  after?: string;
}

export class IdentityV2CursorError extends Error {
  constructor() {
    super('The identity user cursor is invalid for this operation, scope, sort, filter, or page size.');
    this.name = 'IdentityV2CursorError';
  }
}

export class IdentityV2CursorKeyUnavailableError extends Error {
  constructor() {
    super('Identity user cursor signing is unavailable because V2_CURSOR_SECRET is not configured.');
    this.name = 'IdentityV2CursorKeyUnavailableError';
  }
}

export class IdentityV2ReadService {
  constructor(private readonly store: IdentityV2ReadStore, private readonly signingSecret?: string) {}

  async getCurrentOrganizationTree(principal: AuthorizationPrincipal, scope: DataScopeGrant): Promise<{ nodes: readonly Record<string, unknown>[] }> {
    const rows = await this.store.listOrganizationGroups(principal.organizationId, scope);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const paths = new Map<string, readonly string[]>();
    const visiting = new Set<string>();

    const pathFor = (id: string): readonly string[] => {
      const cached = paths.get(id);
      if (cached !== undefined) return cached;
      if (visiting.has(id)) throw new Error('Organization group hierarchy contains a cycle.');
      const row = byId.get(id);
      if (row === undefined) throw new Error('Visible organization group disappeared while building its tree.');
      visiting.add(id);
      const parentPath = row.parentId !== null && byId.has(row.parentId) ? pathFor(row.parentId) : [];
      const path = [...parentPath, id];
      visiting.delete(id);
      paths.set(id, path);
      return path;
    };

    const nodes = rows.map((row) => {
      const path = pathFor(row.id);
      const userScope = principal.scopes.get('USER');
      const userScopeContainsGroup = userScope?.scopeType === 'ALL_ORG'
        || (userScope?.scopeType === 'GROUP_SET' && userScope.groupIds.includes(row.id));
      const capabilities: string[] = [];
      if (userScopeContainsGroup) {
        if (principal.permissions.has('identity.user.read')) capabilities.push('identity.user.read');
        if (principal.permissions.has('identity.user.create')) capabilities.push('identity.user.create');
        if (principal.permissions.has('identity.role.grant')) capabilities.push('identity.user.updateRoles');
        if (principal.permissions.has('identity.scope.grant')) capabilities.push('identity.user.updateScope');
        if (principal.permissions.has('identity.user.disable')) capabilities.push('identity.user.disable');
      }
      return {
        id: row.id,
        name: row.name,
        parentId: row.parentId !== null && byId.has(row.parentId) ? row.parentId : null,
        path,
        depth: path.length - 1,
        status: row.status,
        capabilities,
      };
    });
    nodes.sort((left, right) => comparePath(left.path, right.path));
    return { nodes };
  }

  async listOrganizationUsers(principal: AuthorizationPrincipal, input: UserListInput): Promise<{
    data: readonly Record<string, unknown>[];
    page: { hasNext: boolean; nextCursor: string | null };
  }> {
    const signingSecret = this.requireSigningSecret();
    const filters = normalizeFilters(input.filters);
    const after = input.after === undefined
      ? undefined
      : verifyCursor(input.after, principal, input.sort, filters, input.pageSize, signingSecret);
    const groupVisibility = visibleGroupScope(principal);
    const result = await this.store.listOrganizationUsers({
      principal,
      pageSize: input.pageSize,
      sort: input.sort,
      filters,
      groupVisibility,
      ...(after === undefined ? {} : { after }),
    });
    const data = result.data.map((row) => {
      const resource = {
        organizationId: row.organizationId,
        resourceType: 'USER' as const,
        ownerUserId: row.id,
        ...(row.primaryBusinessGroupId === null ? {} : { businessGroupId: row.primaryBusinessGroupId }),
      };
      const canManageRoles = authorize(principal, 'identity.role.grant', resource);
      const capabilities = [
        ...(canManageRoles ? ['identity.user.updateRoles'] : []),
        ...(authorize(principal, 'identity.scope.grant', resource) ? ['identity.user.updateScope'] : []),
        ...(row.status === 'ACTIVE' && authorize(principal, 'identity.user.disable', resource) ? ['identity.user.disable'] : []),
      ];
      return {
        id: row.id,
        organizationId: row.organizationId,
        email: row.email,
        displayName: row.displayName,
        status: row.status,
        roles: scopedPrincipals(row.roles, canManageRoles),
        groups: scopedPrincipals(row.groups, (group) => groupIsVisible(groupVisibility, group.id)),
        dataScopes: [...new Set(row.dataScopes)].sort(),
        capabilities,
        updatedAt: row.updatedAt,
      };
    });
    const nextCursor = result.hasNext && result.lastTuple !== undefined
      ? createCursor(principal, input.sort, filters, input.pageSize, result.lastTuple, signingSecret)
      : null;
    return { data, page: { hasNext: result.hasNext, nextCursor } };
  }

  async getGrantableAccessCatalog(
    principal: AuthorizationPrincipal,
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const organizationScope = principal.scopes.get('ORGANIZATION');
    const sources = await this.store.getGrantableAccessSources(organizationId, organizationScope);
    const userScope = principal.scopes.get('USER');
    const canTargetUsers = isGrantableUserScope(userScope);

    const roles = principal.permissions.has('identity.role.grant') && canTargetUsers
      ? sources.roles.map((role) => {
          const permissionsSubset = role.permissions.every((permission) => principal.permissions.has(permission));
          const grantable = permissionsSubset;
          return {
            id: role.code,
            label: role.label,
            grantable,
            denialReason: grantable ? null : 'OUTSIDE_ACTOR_SCOPE',
          };
        })
      : [];

    const groupVisibility = visibleGroupScope(principal);
    const visibleGroups = sources.groups.filter((group) => groupIsVisible(groupVisibility, group.id));
    const groups = principal.permissions.has('identity.scope.grant') && canTargetUsers
      ? visibleGroups.map((group) => {
          const grantable = group.status === 'ACTIVE';
          return {
            id: group.id,
            label: group.name,
            grantable,
            denialReason: grantable ? null : 'INACTIVE',
          };
        })
      : [];

    const activeGrantableGroupExists = visibleGroups.some((group) => group.status === 'ACTIVE');
    const dataScopes = principal.permissions.has('identity.scope.grant') && userScope !== undefined
      ? dataScopeCatalog(userScope, organizationScope, activeGrantableGroupExists)
      : [];

    return {
      roles,
      groups,
      dataScopes,
      managementRoutes: {
        getUser: 'GET /api/v1/users/{id}',
        createUser: 'POST /api/v1/organizations/{id}/users',
        updateRoleBindings: 'PUT /api/v1/users/{id}/role-bindings',
        updateDataScopeGrants: 'PUT /api/v1/users/{id}/data-scope-grants',
        disableUser: 'POST /api/v1/users/{id}/disable',
        listAuditEvents: 'GET /api/v1/audit-events',
      },
    };
  }

  private requireSigningSecret(): string {
    if (this.signingSecret === undefined || this.signingSecret.length < 32) throw new IdentityV2CursorKeyUnavailableError();
    return this.signingSecret;
  }
}

function dataScopeCatalog(
  source: DataScopeGrant,
  organizationScope: DataScopeGrant | undefined,
  hasActiveGrantableGroup: boolean,
): readonly Record<string, unknown>[] {
  const options: readonly { scopeType: DataScopeGrant['scopeType']; label: string; grantable: boolean }[] = [
    { scopeType: 'OWN', label: 'Own records', grantable: source.scopeType !== 'GROUP_SET' },
    { scopeType: 'GROUP_SET', label: 'Selected groups', grantable: hasActiveGrantableGroup },
    { scopeType: 'ALL_ORG', label: 'Entire organization', grantable: source.scopeType === 'ALL_ORG' && organizationScope?.scopeType === 'ALL_ORG' },
  ];
  return options.map((option) => {
    const grantable = option.grantable;
    return {
      id: option.scopeType,
      label: option.label,
      grantable,
      denialReason: grantable ? null : 'OUTSIDE_ACTOR_SCOPE',
    };
  });
}

function isGrantableUserScope(scope: DataScopeGrant | undefined): boolean {
  return scope !== undefined && (scope.scopeType === 'OWN' || scope.scopeType === 'ALL_ORG' || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length > 0));
}

interface GroupVisibilityScope {
  all: boolean;
  groupIds: readonly string[];
}

function visibleGroupScope(principal: AuthorizationPrincipal): GroupVisibilityScope {
  const userScope = principal.scopes.get('USER');
  const organizationScope = principal.scopes.get('ORGANIZATION');
  if (userScope?.resourceType !== 'USER' || organizationScope?.resourceType !== 'ORGANIZATION') return { all: false, groupIds: [] };
  if (userScope.scopeType === 'OWN' || organizationScope.scopeType === 'OWN') return { all: false, groupIds: [] };
  if (userScope.scopeType === 'ALL_ORG' && organizationScope.scopeType === 'ALL_ORG') return { all: true, groupIds: [] };
  const userGroupIds = userScope.scopeType === 'GROUP_SET' ? userScope.groupIds : undefined;
  const organizationGroupIds = organizationScope.scopeType === 'GROUP_SET' ? organizationScope.groupIds : undefined;
  if (userGroupIds === undefined) return { all: false, groupIds: [...new Set(organizationGroupIds ?? [])].sort() };
  if (organizationGroupIds === undefined) return { all: false, groupIds: [...new Set(userGroupIds)].sort() };
  const organizationIds = new Set(organizationGroupIds);
  return { all: false, groupIds: [...new Set(userGroupIds)].filter((id) => organizationIds.has(id)).sort() };
}

function groupIsVisible(scope: GroupVisibilityScope, groupId: string): boolean {
  return scope.all || scope.groupIds.includes(groupId);
}

function scopedPrincipals(
  items: readonly { id: string; label: string }[],
  visible: boolean | ((item: { id: string; label: string }) => boolean),
): Record<string, unknown>[] {
  const projected = items.map((item) => {
    const canSee = typeof visible === 'boolean' ? visible : visible(item);
    return canSee
      ? { visibility: 'VISIBLE', id: item.id, label: item.label }
      : { visibility: 'REDACTED', id: null, label: null };
  });
  const unique = new Map(projected.map((item) => [JSON.stringify(item), item]));
  return [...unique.values()];
}

function normalizeFilters(filters: UserListFilters): UserListFilters {
  return {
    ...(filters.statuses === undefined ? {} : { statuses: [...filters.statuses].sort() }),
    ...(filters.roleIds === undefined ? {} : { roleIds: [...filters.roleIds].sort() }),
    ...(filters.groupIds === undefined ? {} : { groupIds: [...filters.groupIds].sort() }),
    ...(filters.search === undefined ? {} : { search: filters.search.trim() }),
  };
}

interface CursorTuple { value: string; id: string; }
interface CursorEnvelope {
  version: 'v2';
  operation: 'listOrganizationUsersV2';
  resource: 'IDENTITY';
  organization: string;
  scopeFingerprint: string;
  authzVersion: number;
  sort: UserListSort;
  filterFingerprint: string;
  pageSize: number;
  lastTuple: CursorTuple;
}

function createCursor(
  principal: AuthorizationPrincipal,
  sort: UserListSort,
  filters: UserListFilters,
  pageSize: number,
  lastTuple: CursorTuple,
  signingSecret: string,
): string {
  const payload: CursorEnvelope = {
    version: 'v2',
    operation: 'listOrganizationUsersV2',
    resource: 'IDENTITY',
    organization: principal.organizationId,
    scopeFingerprint: scopeFingerprint(principal),
    authzVersion: principal.authzVersion,
    sort,
    filterFingerprint: filterFingerprint(filters),
    pageSize,
    lastTuple,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', signingSecret).update(encoded).digest('base64url');
  return 'v2.' + encoded + '.' + signature;
}

function verifyCursor(
  raw: string,
  principal: AuthorizationPrincipal,
  sort: UserListSort,
  filters: UserListFilters,
  pageSize: number,
  signingSecret: string,
): CursorTuple {
  if (raw.length > 4096 || !/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(raw)) throw new IdentityV2CursorError();
  const [, encoded, suppliedSignature] = raw.split('.');
  if (encoded === undefined || suppliedSignature === undefined) throw new IdentityV2CursorError();
  const expectedSignature = createHmac('sha256', signingSecret).update(encoded).digest();
  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(suppliedSignature, 'base64url');
  } catch {
    throw new IdentityV2CursorError();
  }
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) throw new IdentityV2CursorError();

  let value: Partial<CursorEnvelope>;
  try {
    value = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<CursorEnvelope>;
  } catch {
    throw new IdentityV2CursorError();
  }
  const tuple = value.lastTuple;
  if (
    value.version !== 'v2'
    || value.operation !== 'listOrganizationUsersV2'
    || value.resource !== 'IDENTITY'
    || value.organization !== principal.organizationId
    || value.scopeFingerprint !== scopeFingerprint(principal)
    || value.authzVersion !== principal.authzVersion
    || value.sort !== sort
    || value.filterFingerprint !== filterFingerprint(filters)
    || value.pageSize !== pageSize
    || tuple === undefined
    || typeof tuple.value !== 'string'
    || !isUuid(tuple.id)
  ) throw new IdentityV2CursorError();
  return { value: tuple.value, id: tuple.id };
}

function filterFingerprint(filters: UserListFilters): string {
  return createHash('sha256').update(JSON.stringify(filters)).digest('hex');
}

function scopeFingerprint(principal: AuthorizationPrincipal): string {
  const scopes = [...principal.scopes.entries()]
    .map(([resourceType, grant]) => ({
      resourceType,
      scopeType: grant.scopeType,
      groupIds: [...grant.groupIds].sort(),
    }))
    .sort((left, right) => left.resourceType.localeCompare(right.resourceType));
  const userScope = principal.scopes.get('USER');
  const canonicalUserScope = userScope === undefined ? null : {
    resourceType: userScope.resourceType,
    scopeType: userScope.scopeType,
    groupIds: [...userScope.groupIds].sort(),
  };
  return createHash('sha256')
    .update(JSON.stringify({ userId: principal.userId, userScope: canonicalUserScope, scopes }))
    .digest('hex');
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function comparePath(left: readonly string[], right: readonly string[]): number {
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index++) {
    const comparison = (left[index] ?? '').localeCompare(right[index] ?? '');
    if (comparison !== 0) return comparison;
  }
  return left.length - right.length;
}
