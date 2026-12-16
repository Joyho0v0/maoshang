import type { PoolClient } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { ResourceReference } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import type { DeliveryMilestoneCode } from '../domain/delivery.js';
import type { DeliveryDetailApi } from './delivery-read.ports.js';
import type { DeliveryReplayAuthorization } from './delivery-plan.service.js';

export interface DeliveryProgressStore {
  start(input: DeliveryProgressCommandBase & { readonly body: DeliveryStartBody }): Promise<DeliveryDetailApi | undefined>;
  complete(input: DeliveryProgressCommandBase & { readonly milestoneCode: DeliveryMilestoneCode; readonly body: DeliveryCompleteBody }): Promise<DeliveryDetailApi | undefined>;
  skip(input: DeliveryProgressCommandBase & { readonly milestoneCode: DeliveryMilestoneCode; readonly body: DeliverySkipBody }): Promise<DeliveryDetailApi | undefined>;
  readCurrentProgressAuthorized(input: DeliveryProgressReadAuthorizationInput): Promise<DeliveryReplayAuthorization | undefined>;
  authorizeProgressDelivery(input: DeliveryProgressAuthorizationInput): Promise<boolean>;
}

export interface DeliveryProgressCommandBase {
  readonly client: PoolClient;
  readonly principal: AuthorizationPrincipal;
  readonly sessionToken: string;
  readonly deliveryId: string;
  readonly expectedVersion: number;
  readonly requestId: string;
  readonly commandId: string;
}

export interface DeliveryStartBody { readonly note?: string; }
export interface DeliveryCompleteBody { readonly actualAt: string; readonly location?: string | null; readonly note?: string | null; }
export interface DeliverySkipBody { readonly reason: string; }

export interface DeliveryProgressReadAuthorizationInput {
  readonly client: PoolClient;
  readonly principal: AuthorizationPrincipal;
  readonly sessionToken: string;
  readonly deliveryId: string;
  readonly identityIds: readonly string[];
}

export interface DeliveryProgressAuthorizationInput {
  readonly client: PoolClient;
  readonly principal: AuthorizationPrincipal;
  readonly sessionToken: string;
  readonly deliveryId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MILESTONES = new Set<DeliveryMilestoneCode>(['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED']);

export class DeliveryProgressService {
  constructor(private readonly store: DeliveryProgressStore) {}

  start(input: DeliveryProgressCommandBase & { readonly body: DeliveryStartBody }): Promise<DeliveryDetailApi> {
    assertProgressPermission(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    assertVersion(input.expectedVersion);
    assertStartBody(input.body);
    return this.requireDetail(this.store.start({ ...input, deliveryId }), deliveryId, input.principal.organizationId);
  }

  complete(input: DeliveryProgressCommandBase & { readonly milestoneCode: string; readonly body: DeliveryCompleteBody }): Promise<DeliveryDetailApi> {
    assertProgressPermission(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    assertVersion(input.expectedVersion);
    const milestoneCode = normalizeMilestone(input.milestoneCode);
    assertCompleteBody(input.body);
    return this.requireDetail(this.store.complete({ ...input, deliveryId, milestoneCode }), deliveryId, input.principal.organizationId);
  }

  skip(input: DeliveryProgressCommandBase & { readonly milestoneCode: string; readonly body: DeliverySkipBody }): Promise<DeliveryDetailApi> {
    assertProgressPermission(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    assertVersion(input.expectedVersion);
    const milestoneCode = normalizeMilestone(input.milestoneCode);
    assertSkipBody(input.body);
    return this.requireDetail(this.store.skip({ ...input, deliveryId, milestoneCode }), deliveryId, input.principal.organizationId);
  }

  async readCurrentAuthorized(input: DeliveryProgressReadAuthorizationInput): Promise<DeliveryReplayAuthorization> {
    assertProgressPermission(input.principal);
    const deliveryId = normalizeDeliveryId(input.deliveryId);
    const context = await this.store.readCurrentProgressAuthorized({ ...input, deliveryId });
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
    assertProgressPermission(input.principal);
    const resource = input.authorizationResource;
    if (resource?.type !== 'DELIVERY' || !UUID.test(resource.id) || resource.href !== `/api/v2/deliveries/${resource.id}`) throw notFound();
    if (!await this.store.authorizeProgressDelivery({ ...input, deliveryId: resource.id })) throw notFound();
  }

  private async requireDetail(detail: Promise<DeliveryDetailApi | undefined>, deliveryId: string, organizationId: string): Promise<DeliveryDetailApi> {
    const result = await detail;
    if (result === undefined) throw notFound();
    if (result.id !== deliveryId || result.organizationId !== organizationId) throw new DomainProblemError('INTERNAL_ERROR', 500);
    return result;
  }
}

function assertProgressPermission(principal: AuthorizationPrincipal): void {
  if (principal === null || principal === undefined || principal.status !== 'ACTIVE'
    || !principal.permissions?.has('delivery.progress')
    || principal.scopes?.get('DELIVERY')?.resourceType !== 'DELIVERY') throw new DomainProblemError('PERMISSION_DENIED', 403);
  const scope = principal.scopes.get('DELIVERY');
  if (scope?.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw notFound();
}

function assertVersion(version: number): void {
  if (!Number.isSafeInteger(version) || version < 1) throw new DomainProblemError('PRECONDITION_REQUIRED', 428);
}

function assertStartBody(body: DeliveryStartBody): void {
  if (!isObject(body) || Object.keys(body).some((key) => key !== 'note')
    || (body.note !== undefined && !validText(body.note, 2048))) throw validationError();
}

function assertCompleteBody(body: DeliveryCompleteBody): void {
  if (!isObject(body) || Object.keys(body).some((key) => !['actualAt', 'location', 'note'].includes(key))
    || typeof body.actualAt !== 'string' || !Number.isFinite(Date.parse(body.actualAt))
    || (body.location !== undefined && body.location !== null && !validLengthText(body.location, 256))
    || (body.note !== undefined && body.note !== null && !validLengthText(body.note, 2048))) throw validationError();
}

function assertSkipBody(body: DeliverySkipBody): void {
  if (!isObject(body) || Object.keys(body).some((key) => key !== 'reason') || !validText(body.reason, 2048)) throw validationError();
}

function validText(value: unknown, max: number): value is string {
  return typeof value === 'string' && Array.from(value).length > 0 && Array.from(value).length <= max && /\S/.test(value);
}

function validLengthText(value: unknown, max: number): value is string {
  return typeof value === 'string' && Array.from(value).length > 0 && Array.from(value).length <= max;
}

function isObject(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function normalizeDeliveryId(value: string): string { if (!UUID.test(value)) throw validationError(); return value.toLowerCase(); }
function normalizeMilestone(value: string): DeliveryMilestoneCode { if (!MILESTONES.has(value as DeliveryMilestoneCode)) throw validationError(); return value as DeliveryMilestoneCode; }
function validationError(): DomainProblemError { return new DomainProblemError('VALIDATION_FAILED', 400); }
function notFound(): DomainProblemError { return new DomainProblemError('RESOURCE_NOT_FOUND', 404); }
