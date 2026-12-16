import type { PoolClient } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { ResourceReference } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import type { DeliveryDetailApi } from './delivery-read.ports.js';

export type DeliveryExceptionCategory = 'DELAY' | 'DAMAGE' | 'CUSTOMS' | 'DOCUMENTATION' | 'CARRIER' | 'OTHER';
export type DeliveryExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface DeliveryExceptionCreateInput {
  readonly category: DeliveryExceptionCategory;
  readonly severity: DeliveryExceptionSeverity;
  readonly summary: string;
  readonly details?: string;
}

export interface DeliveryExceptionResolveInput {
  readonly resolution: string;
}

export interface DeliveryExceptionReplayAuthorization {
  readonly detail: DeliveryDetailApi;
  readonly visibleIdentityIds: ReadonlySet<string>;
}

export interface DeliveryExceptionStore {
  reportException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionCreateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined>;
  resolveException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly exceptionId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionResolveInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined>;
  readCurrentExceptionAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryExceptionReplayAuthorization | undefined>;
  authorizeExceptionDelivery(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
  }): Promise<boolean>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set<DeliveryExceptionCategory>(['DELAY', 'DAMAGE', 'CUSTOMS', 'DOCUMENTATION', 'CARRIER', 'OTHER']);
const SEVERITIES = new Set<DeliveryExceptionSeverity>(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export class DeliveryExceptionService {
  constructor(private readonly store: DeliveryExceptionStore) {}

  async reportException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionCreateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi> {
    assertExceptionPermission(input.principal);
    const deliveryId = normalizeUuid(input.deliveryId);
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) {
      throw new DomainProblemError('PRECONDITION_REQUIRED', 428);
    }
    assertCreateInput(input.body);
    const detail = await this.store.reportException({ ...input, deliveryId });
    if (detail === undefined) throw notFound();
    if (detail.id !== deliveryId || detail.organizationId !== input.principal.organizationId) {
      throw new DomainProblemError('INTERNAL_ERROR', 500);
    }
    return detail;
  }

  async resolveException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly exceptionId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionResolveInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi> {
    assertExceptionPermission(input.principal);
    const deliveryId = normalizeUuid(input.deliveryId);
    const exceptionId = normalizeUuid(input.exceptionId);
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) {
      throw new DomainProblemError('PRECONDITION_REQUIRED', 428);
    }
    assertResolveInput(input.body);
    const detail = await this.store.resolveException({ ...input, deliveryId, exceptionId });
    if (detail === undefined) throw notFound();
    if (detail.id !== deliveryId || detail.organizationId !== input.principal.organizationId) {
      throw new DomainProblemError('INTERNAL_ERROR', 500);
    }
    return detail;
  }

  async readCurrentAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryExceptionReplayAuthorization> {
    assertExceptionPermission(input.principal);
    const deliveryId = normalizeUuid(input.deliveryId);
    const context = await this.store.readCurrentExceptionAuthorized({ ...input, deliveryId });
    if (context === undefined) throw notFound();
    if (context.detail.id !== deliveryId || context.detail.organizationId !== input.principal.organizationId) {
      throw new DomainProblemError('INTERNAL_ERROR', 500);
    }
    return context;
  }

  async authorizeCommandStatus(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly authorizationResource: ResourceReference | null;
  }): Promise<void> {
    assertExceptionPermission(input.principal);
    const resource = input.authorizationResource;
    if (resource?.type !== 'DELIVERY' || !UUID.test(resource.id)
      || resource.href !== `/api/v2/deliveries/${resource.id}`) throw notFound();
    if (!await this.store.authorizeExceptionDelivery({ ...input, deliveryId: resource.id })) throw notFound();
  }
}

function assertExceptionPermission(principal: AuthorizationPrincipal): void {
  if (principal === null || principal === undefined || principal.status !== 'ACTIVE'
    || !principal.permissions?.has('delivery.exception')
    || principal.scopes?.get('DELIVERY')?.resourceType !== 'DELIVERY') {
    throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
  const scope = principal.scopes.get('DELIVERY');
  if (scope?.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw notFound();
}

function assertCreateInput(body: DeliveryExceptionCreateInput): void {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw validationError();
  const keys = Object.keys(body);
  if (keys.some((key) => !['category', 'severity', 'summary', 'details'].includes(key))) throw validationError();
  if (!CATEGORIES.has(body.category) || !SEVERITIES.has(body.severity)
    || typeof body.summary !== 'string' || codePointLength(body.summary) < 1 || codePointLength(body.summary) > 256 || !/\S/.test(body.summary)
    || (body.details !== undefined && (typeof body.details !== 'string' || codePointLength(body.details) < 1 || codePointLength(body.details) > 4096 || !/\S/.test(body.details)))) {
    throw validationError();
  }
}

function assertResolveInput(body: DeliveryExceptionResolveInput): void {
  if (body === null || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => key !== 'resolution')
    || typeof body.resolution !== 'string' || codePointLength(body.resolution) < 1 || codePointLength(body.resolution) > 2048
    || !/\S/.test(body.resolution)) throw validationError();
}

function codePointLength(value: string): number { return Array.from(value).length; }

function normalizeUuid(value: string): string {
  if (!UUID.test(value)) throw validationError();
  return value.toLowerCase();
}

function validationError(): DomainProblemError { return new DomainProblemError('VALIDATION_FAILED', 400); }
function notFound(): DomainProblemError { return new DomainProblemError('RESOURCE_NOT_FOUND', 404); }
