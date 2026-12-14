import type { Pool } from 'pg';
import type { AuthorizationPrincipal, DataScopeGrant } from '../domain/authz.js';

export type UserListSort = 'displayName,id' | '-displayName,-id' | '-updatedAt,-id' | 'updatedAt,id' | 'status,id';

export interface UserListFilters {
  statuses?: readonly ('ACTIVE' | 'DISABLED' | 'INVITED')[];
  roleIds?: readonly string[];
  groupIds?: readonly string[];
  search?: string;
}

export interface GroupVisibilityScope {
  all: boolean;
  groupIds: readonly string[];
}

export interface OrganizationTreeGroupRow {
  id: string;
  name: string;
  parentId: string | null;
  status: 'ACTIVE' | 'DISABLED';
}

export interface IdentityUserListRow {
  id: string;
  organizationId: string;
  email: string | null;
  displayName: string;
  status: 'ACTIVE' | 'DISABLED';
  roles: readonly { id: string; label: string }[];
  groups: readonly { id: string; label: string }[];
  dataScopes: readonly ('OWN' | 'GROUP_SET' | 'ALL_ORG')[];
  primaryBusinessGroupId: string | null;
  updatedAt: string;
}

export interface IdentityUserListPage {
  data: readonly IdentityUserListRow[];
  hasNext: boolean;
  lastTuple?: { value: string; id: string };
}

export interface IdentityGroupRow {
  id: string;
  name: string;
  status: 'ACTIVE' | 'DISABLED';
}

export interface GrantableRoleRow {
  code: string;
  label: string;
  permissions: readonly string[];
}

export interface GrantableAccessSources {
  roles: readonly GrantableRoleRow[];
  groups: readonly IdentityGroupRow[];
}

export interface UserListQuery {
  principal: AuthorizationPrincipal;
  pageSize: number;
  sort: UserListSort;
  filters: UserListFilters;
  groupVisibility: GroupVisibilityScope;
  after?: { value: string; id: string };
}

export interface IdentityV2ReadStore {
  listOrganizationGroups(organizationId: string, scope: DataScopeGrant): Promise<OrganizationTreeGroupRow[]>;
  listOrganizationUsers(query: UserListQuery): Promise<IdentityUserListPage>;
  getGrantableAccessSources(organizationId: string, organizationScope: DataScopeGrant | undefined): Promise<GrantableAccessSources>;
}

interface UserDbRow {
  id: string;
  organization_id: string;
  email: string | null;
  display_name: string;
  status: 'ACTIVE' | 'DISABLED';
  role_principals: { id: string; label: string }[];
  group_principals: { id: string; label: string }[];
  data_scopes: ('OWN' | 'GROUP_SET' | 'ALL_ORG')[];
  primary_business_group_id: string | null;
  updated_at: Date;
  cursor_value: string;
}

const CURATED_ROLE_CODES = ['SUPER_ADMIN', 'GROUP_LEADER', 'SALES'] as const;

export class PostgresIdentityV2ReadStore {
  constructor(private readonly pool: Pool) {}

  async listOrganizationGroups(organizationId: string, scope: DataScopeGrant): Promise<OrganizationTreeGroupRow[]> {
    if (scope.resourceType !== 'ORGANIZATION' || scope.scopeType === 'OWN') return [];
    const values: unknown[] = [organizationId];
    const conditions = ['g.organization_id = $1'];
    if (scope.scopeType === 'GROUP_SET') {
      if (scope.groupIds.length === 0) return [];
      values.push(scope.groupIds);
      conditions.push(`g.id = ANY($${values.length}::uuid[])`);
    }
    const result = await this.pool.query<{
      id: string;
      name: string;
      parent_id: string | null;
      status: 'ACTIVE' | 'DISABLED';
    }>(
      `SELECT g.id, g.name, g.parent_id, g.status
         FROM org.business_group g
        WHERE ${conditions.join(' AND ')}
        ORDER BY g.id`,
      values,
    );
    return result.rows.map((row) => ({ id: row.id, name: row.name, parentId: row.parent_id, status: row.status }));
  }

  async listOrganizationUsers(query: UserListQuery): Promise<IdentityUserListPage> {
    const { principal, filters, sort, pageSize, after, groupVisibility } = query;
    const scope = principal.scopes.get('USER');
    if (scope === undefined || scope.resourceType !== 'USER') return { data: [], hasNext: false };
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) return { data: [], hasNext: false };

    const values: unknown[] = [principal.organizationId];
    const conditions = ['a.organization_id = $1'];
    if (scope.scopeType === 'OWN') {
      values.push(principal.userId);
      conditions.push(`a.id = $${values.length}::uuid`);
    } else if (scope.scopeType === 'GROUP_SET') {
      values.push(scope.groupIds);
      conditions.push(`EXISTS (
        SELECT 1 FROM org.membership visible_membership
         WHERE visible_membership.organization_id = a.organization_id
           AND visible_membership.user_id = a.id
           AND visible_membership.business_group_id = ANY($${values.length}::uuid[])
           AND visible_membership.status = 'ACTIVE'
           AND visible_membership.valid_from <= now()
           AND (visible_membership.valid_to IS NULL OR visible_membership.valid_to > now())
      )`);
    }

    if (filters.statuses !== undefined) {
      values.push(filters.statuses);
      conditions.push(`a.status = ANY($${values.length}::text[])`);
    }
    if (filters.roleIds !== undefined) {
      const targetVisibility = roleTargetScopePredicate(principal, values);
      values.push(filters.roleIds);
      conditions.push(`EXISTS (
        SELECT 1 FROM iam.user_role_binding role_filter
         WHERE role_filter.organization_id = a.organization_id
           AND role_filter.user_id = a.id
           AND role_filter.role_id = ANY($${values.length}::uuid[])
           AND role_filter.valid_from <= now()
           AND (role_filter.valid_to IS NULL OR role_filter.valid_to > now())
      ) AND (${targetVisibility})`);
    }
    if (filters.groupIds !== undefined) {
      const visibleFilterIds = groupVisibility.all
        ? filters.groupIds
        : filters.groupIds.filter((id) => groupVisibility.groupIds.includes(id));
      if (visibleFilterIds.length === 0) {
        conditions.push('FALSE');
      } else {
        values.push(visibleFilterIds);
        conditions.push(`EXISTS (
        SELECT 1 FROM org.membership group_filter
         WHERE group_filter.organization_id = a.organization_id
           AND group_filter.user_id = a.id
           AND group_filter.business_group_id = ANY($${values.length}::uuid[])
           AND group_filter.status = 'ACTIVE'
           AND group_filter.valid_from <= now()
           AND (group_filter.valid_to IS NULL OR group_filter.valid_to > now())
        )`);
      }
    }
    if (filters.search !== undefined && filters.search.length > 0) {
      values.push(filters.search);
      conditions.push(`(position(lower($${values.length}) in lower(a.display_name)) > 0 OR position(lower($${values.length}) in a.username_normalized) > 0)`);
    }

    const plan = sortPlan(sort);
    if (after !== undefined) {
      values.push(after.value);
      const valueIndex = values.length;
      values.push(after.id);
      const operator = plan.direction === 'ASC' ? '>' : '<';
      conditions.push(`(${plan.expression}, a.id) ${operator} (${plan.cursorParameter(valueIndex)}, $${values.length}::uuid)`);
    }
    values.push(pageSize + 1);
    const rows = (await this.pool.query<UserDbRow>(
      `SELECT a.id,
              a.organization_id,
              NULL::text AS email,
              a.display_name,
              a.status,
              a.updated_at,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('id', role.id::text, 'label', role.name) ORDER BY role.id)
                  FROM iam.user_role_binding binding
                  JOIN iam.role role ON role.id = binding.role_id
                 WHERE binding.organization_id = a.organization_id
                   AND binding.user_id = a.id
                   AND binding.valid_from <= now()
                   AND (binding.valid_to IS NULL OR binding.valid_to > now())
              ), '[]'::jsonb) AS role_principals,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('id', membership.business_group_id::text, 'label', business_group.name) ORDER BY membership.business_group_id)
                  FROM org.membership membership
                  JOIN org.business_group business_group
                    ON business_group.organization_id = membership.organization_id
                   AND business_group.id = membership.business_group_id
                 WHERE membership.organization_id = a.organization_id
                   AND membership.user_id = a.id
                   AND membership.status = 'ACTIVE'
                   AND membership.valid_from <= now()
                   AND (membership.valid_to IS NULL OR membership.valid_to > now())
              ), '[]'::jsonb) AS group_principals,
              COALESCE((
                SELECT array_agg(DISTINCT user_scope.scope_type ORDER BY user_scope.scope_type)
                  FROM iam.user_data_scope user_scope
                 WHERE user_scope.organization_id = a.organization_id
                   AND user_scope.user_id = a.id
              ), ARRAY[]::text[]) AS data_scopes,
              (
                SELECT target_membership.business_group_id::text
                  FROM org.membership target_membership
                 WHERE target_membership.organization_id = a.organization_id
                   AND target_membership.user_id = a.id
                   AND target_membership.status = 'ACTIVE'
                   AND target_membership.valid_to IS NULL
                 ORDER BY target_membership.is_primary DESC, target_membership.id
                 LIMIT 1
              ) AS primary_business_group_id,
              ${plan.cursorSelection} AS cursor_value
         FROM iam.user_account a
        WHERE ${conditions.join(' AND ')}
        ORDER BY ${plan.expression} ${plan.direction}, a.id ${plan.direction}
        LIMIT $${values.length}`,
      values,
    )).rows;
    const pageRows = rows.slice(0, pageSize);
    const last = pageRows.at(-1);
    return {
      data: pageRows.map((row) => ({
        id: row.id,
        organizationId: row.organization_id,
        email: row.email,
        displayName: row.display_name,
        status: row.status,
        roles: row.role_principals,
        groups: row.group_principals,
        dataScopes: row.data_scopes,
        primaryBusinessGroupId: row.primary_business_group_id,
        updatedAt: row.updated_at.toISOString(),
      })),
      hasNext: rows.length > pageSize,
      ...(rows.length > pageSize && last !== undefined ? { lastTuple: { value: last.cursor_value, id: last.id } } : {}),
    };
  }

  async getGrantableAccessSources(organizationId: string, organizationScope: DataScopeGrant | undefined): Promise<GrantableAccessSources> {
    if (organizationScope === undefined || organizationScope.resourceType !== 'ORGANIZATION') return { roles: [], groups: [] };
    const roleResult = await this.pool.query<{ code: string; name: string; permissions: string[] }>(
      `SELECT r.code, r.name,
              COALESCE(array_agg(DISTINCT p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), ARRAY[]::text[]) AS permissions
         FROM iam.role r
         LEFT JOIN iam.role_permission rp ON rp.role_id = r.id
         LEFT JOIN iam.permission p ON p.id = rp.permission_id
        WHERE r.is_system
          AND r.code = ANY($1::text[])
        GROUP BY r.code, r.name
        ORDER BY r.code`,
      [CURATED_ROLE_CODES],
    );

    const groupValues: unknown[] = [organizationId];
    const groupConditions = ['g.organization_id = $1'];
    if (organizationScope.scopeType === 'OWN') return { roles: roleResult.rows.map(mapRole), groups: [] };
    if (organizationScope.scopeType === 'GROUP_SET') {
      if (organizationScope.groupIds.length === 0) return { roles: roleResult.rows.map(mapRole), groups: [] };
      groupValues.push(organizationScope.groupIds);
      groupConditions.push(`g.id = ANY($${groupValues.length}::uuid[])`);
    }
    const groupResult = await this.pool.query<{ id: string; name: string; status: 'ACTIVE' | 'DISABLED' }>(
      `SELECT g.id, g.name, g.status
         FROM org.business_group g
        WHERE ${groupConditions.join(' AND ')}
        ORDER BY g.id`,
      groupValues,
    );
    return { roles: roleResult.rows.map(mapRole), groups: groupResult.rows };
  }
}

function roleTargetScopePredicate(principal: AuthorizationPrincipal, values: unknown[]): string {
  if (!principal.permissions.has('identity.role.grant')) return 'FALSE';
  const scope = principal.scopes.get('USER');
  if (scope === undefined || scope.resourceType !== 'USER') return 'FALSE';
  if (scope.scopeType === 'OWN') {
    values.push(principal.userId);
    return `a.id = $${values.length}::uuid`;
  }
  if (scope.scopeType === 'ALL_ORG') return 'TRUE';
  if (scope.groupIds.length === 0) return 'FALSE';
  values.push(scope.groupIds);
  return `EXISTS (
    SELECT 1 FROM (
      SELECT target_membership.business_group_id
        FROM org.membership target_membership
       WHERE target_membership.organization_id = a.organization_id
         AND target_membership.user_id = a.id
         AND target_membership.status = 'ACTIVE'
         AND target_membership.valid_to IS NULL
       ORDER BY target_membership.is_primary DESC, target_membership.id
       LIMIT 1
    ) resolved_target
    WHERE resolved_target.business_group_id = ANY($${values.length}::uuid[])
  )`;
}

function mapRole(row: { code: string; name: string; permissions: string[] }): GrantableRoleRow {
  return { code: row.code, label: row.name, permissions: row.permissions };
}

function sortPlan(sort: UserListSort): {
  expression: string;
  cursorSelection: string;
  direction: 'ASC' | 'DESC';
  cursorParameter: (index: number) => string;
} {
  switch (sort) {
    case 'displayName,id':
      return { expression: 'lower(a.display_name) COLLATE "C"', cursorSelection: 'lower(a.display_name)', direction: 'ASC', cursorParameter: (index) => `$${index}::text COLLATE "C"` };
    case '-displayName,-id':
      return { expression: 'lower(a.display_name) COLLATE "C"', cursorSelection: 'lower(a.display_name)', direction: 'DESC', cursorParameter: (index) => `$${index}::text COLLATE "C"` };
    case '-updatedAt,-id':
      return { expression: 'a.updated_at', cursorSelection: `to_char(a.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, direction: 'DESC', cursorParameter: (index) => `$${index}::timestamptz` };
    case 'updatedAt,id':
      return { expression: 'a.updated_at', cursorSelection: `to_char(a.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, direction: 'ASC', cursorParameter: (index) => `$${index}::timestamptz` };
    case 'status,id':
      return { expression: 'a.status COLLATE "C"', cursorSelection: 'a.status', direction: 'ASC', cursorParameter: (index) => `$${index}::text COLLATE "C"` };
  }
}
