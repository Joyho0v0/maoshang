import type { PoolClient } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { ResourceReference } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import type { DeliveryDetailApi } from './delivery-read.ports.js';

export interface DeliveryPlanUpdateInput {
  readonly plannedAt?: string | null;
  readonly location?: string | null;
  readonly note?: string | null;
}

export interface DeliveryReplayAuthorization {
  readonly detail: DeliveryDetailApi;
  readonly visibleIdentityIds: ReadonlySet<string>;
}

export interface DeliveryPlanUpdateStore {
  updatePlan(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryPlanUpdateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined>;
  readCurrentAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryReplayAuthorization | undefined>;
  authorizeDelivery(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
  }): Promise<boolean>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class DeliveryPlanService {
  constructor(private readonly store: DeliveryPlanUpdateStore) {}

  async updatePlan(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryPlanUpdateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi> {
    assertUpdateCapability(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) throw new DomainProblemError('PRECONDITION_REQUIRED', 428);
    if (!hasPlanField(input.body)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const detail = await this.store.updatePlan({ ...input, deliveryId });
    if (detail === undefined) throw notFound();
    if (detail.id !== deliveryId || detail.organizationId !== input.principal.organizationId) throw new DomainProblemError('INTERNAL_ERROR', 500);
    return detail;
  }

  async readCurrentAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryReplayAuthorization> {
    assertUpdateCapability(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    const context = await this.store.readCurrentAuthorized({ ...input, deliveryId });
    if (context === undefined) throw notFound();
    if (context.detail.id !== deliveryId || context.detail.organizationId !== input.principal.organizationId) throw new DomainProblemError('INTERNAL_ERROR', 500);
    return context;
  }

  async authorizeCommandStatus(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly authorizationResource: ResourceReference | null;
  }): Promise<void> {
    assertUpdateCapability(input.principal);
    const resource = input.authorizationResource;
    if (resource?.type !== 'DELIVERY' || !UUID.test(resource.id) || resource.href !== `/api/v2/deliveries/${resource.id}`) throw notFound();
    const authorized = await this.store.authorizeDelivery({ ...input, deliveryId: resource.id });
    if (!authorized) throw notFound();
  }
}

function assertUpdateCapability(principal: AuthorizationPrincipal): void {
  if (principal === null || principal === undefined || principal.status !== 'ACTIVE'
    || !principal.permissions?.has('delivery.update')
    || principal.scopes?.get('DELIVERY')?.resourceType !== 'DELIVERY') {
    throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
}

function normalizeDeliveryId(deliveryId: string): string {
  if (!UUID.test(deliveryId)) throw new DomainProblemError('VALIDATION_FAILED', 400);
  return deliveryId.toLowerCase();
}

function hasPlanField(body: DeliveryPlanUpdateInput): boolean {
  return Object.prototype.hasOwnProperty.call(body, 'plannedAt')
    || Object.prototype.hasOwnProperty.call(body, 'location')
    || Object.prototype.hasOwnProperty.call(body, 'note');
}

function notFound(): DomainProblemError { return new DomainProblemError('RESOURCE_NOT_FOUND', 404); }
