import type { AuthorizationPrincipal, DataScopeGrant } from '../domain/authz.js';

declare const documentDraftAuthorizationBindingBrand: unique symbol;

/** Opaque proof created by AuthenticationGuard for one Documents draft request. */
export type DocumentDraftAuthorizationBinding = {
  readonly [documentDraftAuthorizationBindingBrand]: true;
};

export interface DocumentDraftAuthorizationRequest {
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  cookies?: { session_id?: unknown };
  user?: AuthorizationPrincipal;
  session?: SessionDocument;
}

export interface DocumentDraftAuthorizationQuery {
  sessionTokenHash: string;
  actorUserId: string;
  organizationId: string;
  authzVersion: number;
  sessionEpoch: number;
}

export interface CurrentDocumentDraftAuthorization {
  user: IdentityUser;
  session: StoredSession;
  sessionRevoked: boolean;
  sessionExpired: boolean;
}

export interface DocumentDraftSessionExpiryQuery {
  sessionId: string;
  sessionTokenHash: string;
  actorUserId: string;
  organizationId: string;
}

export interface ProtectedDocumentDraftAuthorization {
  actorUserId: string;
  organizationId: string;
  documentScope: DataScopeGrant;
  /** Rechecks expiry on the original transaction client after the resource lock. */
  recheckSessionExpiry(): Promise<void>;
}

export type SessionProvider = 'LOCAL_PASSWORD' | 'OIDC_SSO';

export interface SessionCredentials {
  provider: SessionProvider;
  username?: string;
  password?: string;
  authorizationCode?: string;
}

export interface ProviderIdentity {
  subject: string;
  username?: string;
}

export interface IdentityUser {
  id: string;
  organizationId: string;
  organizationStatus: 'ACTIVE' | 'DISABLED';
  username: string;
  displayName: string;
  status: 'ACTIVE' | 'DISABLED';
  version: number;
  authzVersion: number;
  sessionEpoch: number;
  roles: readonly string[];
  permissions: readonly string[];
  scopes: readonly DataScopeGrant[];
  primaryBusinessGroupId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  organizationId: string;
  authzVersion: number;
  sessionEpoch: number;
  expiresAt: string;
  createdAt: string;
}

export interface SessionDocument {
  user: {
    id: string;
    version: number;
    href: string;
    data: {
      resourceType: 'USER';
      organizationId: string;
      username: string;
      displayName: string;
      role: string;
      status: 'ACTIVE' | 'DISABLED';
    };
  };
  organizationId: string;
  capabilities: readonly string[];
  scopeSummary: {
    organizationId: string;
    grants: readonly DataScopeGrant[];
  };
  csrfToken: string;
  authzVersion: number;
  sessionEpoch: number;
}
