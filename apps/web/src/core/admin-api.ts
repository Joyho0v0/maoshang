import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, toDomainApiError, type DomainPageState } from './domain-api';
import { stableStringify } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { SessionIdentity, SessionSnapshot } from './types';

export type OrganizationTreeV2 = components['schemas']['OrganizationTreeV2'];
export type IdentityUserPageV2 = components['schemas']['IdentityUserPageV2'];
export type GrantableAccessCatalogV2 = components['schemas']['GrantableAccessCatalogV2'];
export type AdminReadCapability = 'organization.tree.read' | 'user.list' | 'access.grantable.read';
export const ADMIN_API_KEY = Symbol('admin-read-api');

export interface AdminReadSessionContext {
  readonly capability: AdminReadCapability;
  readonly sessionEpoch: number;
  readonly organizationId: string;
  readonly userId: string;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
}

export interface OrganizationUsersQuery {
  readonly after?: string;
  readonly search?: string;
}

export interface AdminApi {
  getCurrentOrganizationTree(context: AdminReadSessionContext): Promise<OrganizationTreeV2>;
  listOrganizationUsers(context: AdminReadSessionContext, query?: OrganizationUsersQuery): Promise<IdentityUserPageV2>;
  getGrantableAccessCatalog(context: AdminReadSessionContext): Promise<GrantableAccessCatalogV2>;
}

type AdminOperationId = 'getCurrentOrganizationTreeV2' | 'listOrganizationUsersV2' | 'getGrantableAccessCatalogV2';

export function adminReadSessionContext(
  snapshot: SessionSnapshot,
  capability: AdminReadCapability,
): AdminReadSessionContext | undefined {
  if (snapshot.status !== 'authenticated' || snapshot.identity === undefined) return undefined;
  if (!snapshot.identity.capabilities.includes(capability)) return undefined;
  return contextForIdentity(snapshot.identity, snapshot.epoch, capability);
}

export function adminReadQueryKey(
  operationId: AdminOperationId,
  context: AdminReadSessionContext | undefined,
  query: OrganizationUsersQuery = {},
): readonly unknown[] {
  if (context === undefined) return ['v2', 'admin', operationId, 'disabled'];
  return [
    'v2',
    'admin',
    operationId,
    {
      organizationId: context.organizationId,
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
      ...(operationId === 'listOrganizationUsersV2' ? {
        after: query.after,
        search: query.search,
        pageSize: 20,
      } : {}),
    },
    context.sessionEpoch,
    context.userId,
  ];
}

export function createAdminApi(runtime: Pick<SessionRuntime, 'request' | 'snapshot'>): AdminApi {
  return {
    async getCurrentOrganizationTree(context): Promise<OrganizationTreeV2> {
      const assertAccess = () => assertCurrentAccess(runtime.snapshot, context, 'organization.tree.read');
      assertAccess();
      const response = await runtime.request<OrganizationTreeV2>(
        createStage9Request('getCurrentOrganizationTreeV2', {}),
        assertAccess,
      );
      assertAccess();
      return response.data;
    },
    async listOrganizationUsers(context, query = {}): Promise<IdentityUserPageV2> {
      const assertAccess = () => assertCurrentAccess(runtime.snapshot, context, 'user.list');
      assertAccess();
      const response = await runtime.request<IdentityUserPageV2>(createStage9Request('listOrganizationUsersV2', {
        pathParams: { organizationId: context.organizationId },
        query: {
          'page[size]': 20,
          ...(query.after === undefined ? {} : { 'page[after]': query.after }),
          ...(query.search === undefined || query.search.trim() === '' ? {} : { 'filter[search]': query.search.trim() }),
        },
      }), assertAccess);
      assertAccess();
      return response.data;
    },
    async getGrantableAccessCatalog(context): Promise<GrantableAccessCatalogV2> {
      const assertAccess = () => assertCurrentAccess(runtime.snapshot, context, 'access.grantable.read');
      assertAccess();
      const response = await runtime.request<GrantableAccessCatalogV2>(createStage9Request('getGrantableAccessCatalogV2', {
        pathParams: { organizationId: context.organizationId },
      }), assertAccess);
      assertAccess();
      return response.data;
    },
  };
}

export function adminReadPageStateForError(error: unknown): DomainPageState {
  if (toDomainApiError(error).problem.status === 404) return 'empty';
  return pageStateForError(error);
}

export function sameAdminReadContext(
  left: AdminReadSessionContext | undefined,
  right: AdminReadSessionContext | undefined,
): boolean {
  return left !== undefined
    && right !== undefined
    && left.capability === right.capability
    && left.sessionEpoch === right.sessionEpoch
    && left.organizationId === right.organizationId
    && left.userId === right.userId
    && left.scopeFingerprint === right.scopeFingerprint
    && left.authzVersion === right.authzVersion;
}

function contextForIdentity(
  identity: SessionIdentity,
  sessionEpoch: number,
  capability: AdminReadCapability,
): AdminReadSessionContext {
  return {
    capability,
    sessionEpoch,
    organizationId: identity.organizationId,
    userId: identity.userId,
    scopeFingerprint: stableStringify({
      organizationId: identity.organizationId,
      userId: identity.userId,
      scopeSummary: identity.scopeSummary,
    }),
    authzVersion: identity.authzVersion,
  };
}

function assertCurrentAccess(
  snapshot: SessionSnapshot,
  requested: AdminReadSessionContext,
  capability: AdminReadCapability,
): void {
  if (requested.capability !== capability) throw new SessionEpochChangedError();
  const current = adminReadSessionContext(snapshot, capability);
  if (!sameAdminReadContext(current, requested)) throw new SessionEpochChangedError();
}
