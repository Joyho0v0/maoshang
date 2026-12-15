import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthorizationPrincipal } from '../domain/authz.js';
import { buildProblem, normalizeRequestId, ProblemError } from '../../../common/http/problem.js';
import {
  IdentityV2CursorError,
  IdentityV2CursorKeyUnavailableError,
  IdentityV2ReadService,
  type UserListInput,
} from '../application/identity-v2-read.service.js';
import type { UserListFilters, UserListSort } from '../infrastructure/postgres-identity-v2-read.store.js';

type IdentityV2Request = FastifyRequest & { user?: AuthorizationPrincipal };

const USER_LIST_QUERY_KEYS = new Set([
  'filter[status]',
  'filter[roleId]',
  'filter[groupId]',
  'filter[search]',
  'sort',
  'page[size]',
  'page[after]',
]);
const TREE_QUERY_KEYS = new Set<string>();
const SORTS = new Set<UserListSort>(['displayName,id', '-displayName,-id', '-updatedAt,-id', 'updatedAt,id', 'status,id']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller('api/v2')
export class IdentityV2ReadController {
  constructor(private readonly service: IdentityV2ReadService) {}

  @Get('organizations/current/tree')
  async getCurrentOrganizationTree(
    @Req() request: IdentityV2Request,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ nodes: readonly Record<string, unknown>[] }> {
    const principal = this.principal(request);
    this.requirePermission(principal, 'organization.tree.read', request);
    this.assertAllowedQuery(request, TREE_QUERY_KEYS);
    const scope = principal.scopes.get('ORGANIZATION');
    if (scope === undefined || scope.resourceType !== 'ORGANIZATION' || scope.scopeType === 'OWN') {
      throw this.scopeDenied(request);
    }
    const value = await this.service.getCurrentOrganizationTree(principal, scope);
    reply.header('cache-control', 'no-store');
    return value;
  }

  @Get('organizations/:organizationId/users')
  async listOrganizationUsers(
    @Req() request: IdentityV2Request,
    @Param('organizationId') organizationId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ data: readonly Record<string, unknown>[]; page: { hasNext: boolean; nextCursor: string | null } }> {
    const principal = this.principal(request);
    this.requirePermission(principal, 'user.list', request);
    if (!UUID_PATTERN.test(organizationId)) throw this.validationProblem(request, 'organizationId', 'INVALID_UUID');
    if (organizationId !== principal.organizationId) throw this.hiddenNotFound(request);
    const scope = principal.scopes.get('USER');
    if (scope === undefined || scope.resourceType !== 'USER') throw this.scopeDenied(request);

    const input = parseUserListQuery(request);
    try {
      const value = await this.service.listOrganizationUsers(principal, { ...input, organizationId });
      reply.header('cache-control', 'no-store');
      return value;
    } catch (error) {
      if (error instanceof IdentityV2CursorError) throw this.validationProblem(request, 'page[after]', 'INVALID_CURSOR');
      if (error instanceof IdentityV2CursorKeyUnavailableError) {
        throw new ProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Identity user pagination is unavailable.', requestId: requestId(request), retryable: true }));
      }
      throw error;
    }
  }

  @Get('organizations/:organizationId/grantable-access')
  async getGrantableAccessCatalog(
    @Req() request: IdentityV2Request,
    @Param('organizationId') organizationId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Record<string, unknown>> {
    const principal = this.principal(request);
    this.requirePermission(principal, 'access.grantable.read', request);
    if (!UUID_PATTERN.test(organizationId)) throw this.validationProblem(request, 'organizationId', 'INVALID_UUID');
    if (organizationId !== principal.organizationId) throw this.hiddenNotFound(request);
    this.assertAllowedQuery(request, new Set());
    const userScope = principal.scopes.get('USER');
    const organizationScope = principal.scopes.get('ORGANIZATION');
    if (
      userScope === undefined || userScope.resourceType !== 'USER'
      || organizationScope === undefined || organizationScope.resourceType !== 'ORGANIZATION'
    ) throw this.scopeDenied(request);

    const value = await this.service.getGrantableAccessCatalog(principal, organizationId);
    reply.header('cache-control', 'no-store');
    return value;
  }

  private principal(request: IdentityV2Request): AuthorizationPrincipal {
    if (request.user === undefined) {
      throw new ProblemError(buildProblem({ status: 401, code: 'AUTHENTICATION_REQUIRED', title: 'Authentication required', requestId: requestId(request), retryable: false }));
    }
    return request.user;
  }

  private requirePermission(principal: AuthorizationPrincipal, permission: string, request: FastifyRequest): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission)) {
      throw new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: requestId(request), retryable: false }));
    }
  }

  private assertAllowedQuery(request: FastifyRequest, allowed: ReadonlySet<string>): void {
    for (const key of Object.keys(queryRecord(request))) {
      if (!allowed.has(key)) throw this.validationProblem(request, key, 'UNKNOWN_QUERY_PARAMETER');
    }
  }

  private validationProblem(request: FastifyRequest, field: string, code: string): ProblemError {
    return new ProblemError(buildProblem({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      requestId: requestId(request),
      retryable: false,
      violations: [{ field, code, message: 'The query or path parameter is invalid.' }],
    }));
  }

  private hiddenNotFound(request: FastifyRequest): ProblemError {
    return new ProblemError(buildProblem({ status: 404, code: 'RESOURCE_NOT_FOUND', title: 'Resource not found', requestId: requestId(request), retryable: false }));
  }

  private scopeDenied(request: FastifyRequest): ProblemError {
    return new ProblemError(buildProblem({ status: 403, code: 'PERMISSION_DENIED', title: 'Permission denied', requestId: requestId(request), retryable: false }));
  }
}

function parseUserListQuery(request: FastifyRequest): Omit<UserListInput, 'organizationId'> {
  const query = queryRecord(request);
  for (const key of Object.keys(query)) {
    if (!USER_LIST_QUERY_KEYS.has(key)) throw validation(request, key, 'UNKNOWN_QUERY_PARAMETER');
  }

  const statuses = repeatedStrings(query['filter[status]'], request, 'filter[status]');
  if (statuses?.some((value) => value !== 'ACTIVE' && value !== 'DISABLED' && value !== 'INVITED')) {
    throw validation(request, 'filter[status]', 'INVALID_STATUS');
  }
  const roleIds = repeatedUuids(query['filter[roleId]'], request, 'filter[roleId]');
  const groupIds = repeatedUuids(query['filter[groupId]'], request, 'filter[groupId]');
  assertUniqueFilterValues(statuses, request, 'filter[status]');
  assertUniqueFilterValues(roleIds, request, 'filter[roleId]');
  assertUniqueFilterValues(groupIds, request, 'filter[groupId]');
  const rawSearch = optionalString(query['filter[search]'], request, 'filter[search]');
  const search = rawSearch?.trim();
  if (rawSearch !== undefined && search?.length === 0) throw validation(request, 'filter[search]', 'EMPTY_SEARCH');
  if (search !== undefined && [...search].length > 100) throw validation(request, 'filter[search]', 'MAX_LENGTH');
  const rawSort = optionalString(query.sort, request, 'sort');
  const sort = rawSort ?? 'displayName,id';
  if (!SORTS.has(sort as UserListSort)) throw validation(request, 'sort', 'UNKNOWN_SORT');
  const rawSize = optionalString(query['page[size]'], request, 'page[size]');
  const pageSize = rawSize === undefined ? 20 : Number(rawSize);
  if (rawSize !== undefined && (!/^(?:[1-9][0-9]*)$/.test(rawSize) || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)) {
    throw validation(request, 'page[size]', 'INVALID_PAGE_SIZE');
  }
  const after = optionalString(query['page[after]'], request, 'page[after]');
  const filters: UserListFilters = {
    ...(statuses === undefined ? {} : { statuses: statuses as ('ACTIVE' | 'DISABLED' | 'INVITED')[] }),
    ...(roleIds === undefined ? {} : { roleIds }),
    ...(groupIds === undefined ? {} : { groupIds }),
    ...(search === undefined ? {} : { search }),
  };
  return { pageSize, sort: sort as UserListSort, filters, ...(after === undefined ? {} : { after }) };
}

function queryRecord(request: FastifyRequest): Record<string, unknown> {
  const query = request.query;
  return typeof query === 'object' && query !== null && !Array.isArray(query) ? query as Record<string, unknown> : {};
}

function optionalString(value: unknown, request: FastifyRequest, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw validation(request, field, 'MUST_BE_SINGLE_VALUE');
  return value;
}

function repeatedStrings(value: unknown, request: FastifyRequest, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  const values = Array.isArray(value) ? value : [value];
  if (values.some((item) => typeof item !== 'string')) throw validation(request, field, 'INVALID_VALUE');
  return values as string[];
}

function repeatedUuids(value: unknown, request: FastifyRequest, field: string): string[] | undefined {
  const values = repeatedStrings(value, request, field);
  if (values?.some((item) => !UUID_PATTERN.test(item))) throw validation(request, field, 'INVALID_UUID');
  return values;
}

function assertUniqueFilterValues(values: readonly string[] | undefined, request: FastifyRequest, field: string): void {
  if (values !== undefined && new Set(values).size !== values.length) throw validation(request, field, 'DUPLICATE_VALUE');
}

function validation(request: FastifyRequest, field: string, code: string): ProblemError {
  return new ProblemError(buildProblem({
    status: 400,
    code: 'VALIDATION_FAILED',
    title: 'Validation failed',
    requestId: requestId(request),
    retryable: false,
    violations: [{ field, code, message: 'The query or path parameter is invalid.' }],
  }));
}

function requestId(request: FastifyRequest): string {
  return normalizeRequestId(request.headers['x-request-id']);
}
