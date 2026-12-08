import type { PoolClient } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../identity/domain/authz.js';
import {
  InventoryInvariantError,
  normalizeInventoryQuantity,
  validateInventoryLinesWithOptions,
  type InventoryLine,
} from '../domain/inventory.js';
import type {
  PostgresInventoryStore,
  InventoryBalanceRecord,
  InventoryFilters,
  InventoryMovementRecord,
  InventoryObservationRecord,
  InventoryOperationRecord,
  InventoryPage,
  InventoryReservationRecord,
  InventoryReleaseCommandInput,
  InventoryReleaseCommandResult,
  InventoryDepositLine,
  InventoryDepositReservationResult,
  InventoryV2ObservationInput,
  InventoryV2OperationInput,
} from '../infrastructure/postgres-inventory.store.js';

export interface InventoryOperationInput {
  operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT' | 'ISSUE';
  lines: readonly { skuId: string; quantity: string; unit?: string; locationId?: string }[];
  reason?: string;
}

export interface InventoryReverseInput {
  operationType: 'REVERSAL';
  lines: readonly { skuId: string; quantity: string; unit?: string; locationId?: string }[];
  reasonCode?: string;
  note?: string;
}
export interface InventoryProblemProjectionOptions { v2?: boolean }

export interface InventoryReservationInput { skuId: string; quantity: string; unit: string; warehouseId?: string }
export interface InventoryObservationInput { skuId: string; observedQuantity: string; unit: string; locationId?: string }

export class InventoryService {
  constructor(private readonly store: PostgresInventoryStore) {}

  async listBalances(principal: AuthorizationPrincipal, filters: InventoryFilters): Promise<InventoryPage<InventoryBalanceRecord>> { this.assertRead(principal); return this.store.listBalances({ ...filters, organizationId: principal.organizationId }); }
  async listMovements(principal: AuthorizationPrincipal, filters: InventoryFilters): Promise<InventoryPage<InventoryMovementRecord>> { this.assertRead(principal); return this.store.listMovements({ ...filters, organizationId: principal.organizationId }); }
  async listReservations(principal: AuthorizationPrincipal, filters: InventoryFilters): Promise<InventoryPage<InventoryReservationRecord>> { this.assertRead(principal); return this.store.listReservations({ ...filters, organizationId: principal.organizationId }); }
  async listObservations(principal: AuthorizationPrincipal, filters: InventoryFilters): Promise<InventoryPage<InventoryObservationRecord>> { this.assertRead(principal); return this.store.listObservations({ ...filters, organizationId: principal.organizationId }); }

  async getReservation(principal: AuthorizationPrincipal, id: string): Promise<InventoryReservationRecord> {
    this.assertRead(principal);
    const value = await this.store.findReservation(principal.organizationId, id);
    if (value === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return value;
  }

  async getOperation(principal: AuthorizationPrincipal, id: string): Promise<InventoryOperationRecord> {
    this.assertRead(principal);
    const value = await this.store.findOperation(principal.organizationId, id);
    if (value === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return value;
  }

  async createOperation(principal: AuthorizationPrincipal, input: InventoryOperationInput, requestId: string, client: PoolClient): Promise<InventoryOperationRecord> {
    this.assertWrite(principal);
    if (input.operationType === 'ISSUE') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORGANIZATION', resourceId: principal.organizationId, currentState: 'V1_ISSUE_UNSUPPORTED' });
    if (input.operationType === 'ADJUSTMENT' && (input.reason === undefined || input.reason.trim().length === 0)) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'reason', code: 'REQUIRED', message: 'Adjustment reason is required.' }] });
    try {
      if (input.lines.length < 1 || input.lines.length > 100) throw new InventoryInvariantError('DECIMAL_STRING');
      const locationId = input.lines.some((line) => line.locationId === undefined) ? await this.store.ensureDefaultLocation(client, principal.organizationId) : undefined;
      const lines: InventoryLine[] = validateInventoryLinesWithOptions(
        input.lines.map((line) => ({ skuId: line.skuId, quantity: line.quantity, unit: line.unit ?? '', locationId: line.locationId ?? locationId! })),
        { allowSignedQuantity: input.operationType === 'ADJUSTMENT' },
      );
      return await this.store.createOperation(client, { organizationId: principal.organizationId, actorUserId: principal.userId, requestId, operationType: input.operationType, lines, ...(input.reason === undefined ? {} : { reason: input.reason.trim() }) });
    } catch (error) {
      throw normalizeInventoryError(error);
    }
  }

  async createReservation(principal: AuthorizationPrincipal, input: InventoryReservationInput, requestId: string, client: PoolClient): Promise<InventoryReservationRecord> {
    this.assertWrite(principal);
    try {
      const locationId = input.warehouseId ?? await this.store.ensureDefaultLocation(client, principal.organizationId);
      normalizeInventoryQuantity(input.quantity);
      return await this.store.createReservation(client, { organizationId: principal.organizationId, actorUserId: principal.userId, requestId, skuId: input.skuId, locationId, quantity: input.quantity, unit: input.unit });
    } catch (error) {
      throw normalizeInventoryError(error);
    }
  }

  async releaseReservation(principal: AuthorizationPrincipal, id: string, expectedVersion: number, requestId: string, client: PoolClient): Promise<InventoryOperationRecord> {
    this.assertWrite(principal);
    void expectedVersion;
    void requestId;
    void client;
    throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: id, currentState: 'V1_RELEASE_UNSUPPORTED' });
  }

  async releaseReservationCommand(client: PoolClient, input: InventoryReleaseCommandInput): Promise<InventoryReleaseCommandResult> {
    return this.store.releaseReservationCommand(client, input);
  }

  async issueReservationCommand(client: PoolClient, input: Omit<InventoryReleaseCommandInput, 'operationType' | 'reasonCode'>): Promise<InventoryReleaseCommandResult> {
    return this.store.issueReservationCommand(client, input);
  }

  async reserveDeposit(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; orderId: string; paymentId: string; lines: readonly InventoryDepositLine[]; v2?: boolean }): Promise<InventoryDepositReservationResult> {
    return this.store.reserveDeposit(client, input);
  }

  async createV2Operation(principal: AuthorizationPrincipal, input: Omit<InventoryV2OperationInput, 'organizationId' | 'actorUserId' | 'requestId'>, requestId: string, client: PoolClient): Promise<InventoryOperationRecord> {
    this.assertWrite(principal);
    return this.store.createV2Operation(client, { ...input, organizationId: principal.organizationId, actorUserId: principal.userId, requestId });
  }

  async createSimpleObservation(principal: AuthorizationPrincipal, input: Omit<InventoryV2ObservationInput, 'organizationId' | 'actorUserId' | 'requestId'>, requestId: string, client: PoolClient): Promise<InventoryObservationRecord> {
    this.assertWrite(principal);
    return this.store.createSimpleObservation(client, { ...input, organizationId: principal.organizationId, actorUserId: principal.userId, requestId });
  }

  async reverseOperation(principal: AuthorizationPrincipal, id: string, expectedVersion: number, input: InventoryReverseInput, requestId: string, client: PoolClient, options?: InventoryProblemProjectionOptions): Promise<InventoryOperationRecord> {
    this.assertWrite(principal);
    if (input.operationType !== 'REVERSAL') throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'operationType', code: 'ENUM', message: 'Reverse operationType must be REVERSAL.' }] });
    return this.store.reverseOperation(client, { organizationId: principal.organizationId, actorUserId: principal.userId, requestId, operationId: id, expectedVersion, ...(input.reasonCode === undefined ? {} : { reasonCode: input.reasonCode }), ...(input.note === undefined ? {} : { note: input.note }), ...(options?.v2 === true ? { v2: true } : {}) });
  }

  async createObservation(principal: AuthorizationPrincipal, input: InventoryObservationInput, requestId: string, client: PoolClient): Promise<InventoryObservationRecord> {
    this.assertWrite(principal);
    try {
      const locationId = input.locationId ?? await this.store.ensureDefaultLocation(client, principal.organizationId);
      return await this.store.createObservation(client, { organizationId: principal.organizationId, actorUserId: principal.userId, requestId, skuId: input.skuId, locationId, observedQuantity: input.observedQuantity, unit: input.unit });
    } catch (error) {
      throw normalizeInventoryError(error);
    }
  }

  private assertRead(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('inventory.read') || !hasOrganizationScope(principal)) throw new DomainProblemError('PERMISSION_DENIED', 403);
  }

  private assertWrite(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('inventory.adjust') || !hasOrganizationScope(principal)) throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
}

function hasOrganizationScope(principal: AuthorizationPrincipal): boolean {
  const scope = principal.scopes.get('INVENTORY') ?? principal.scopes.get('ORGANIZATION');
  return scope !== undefined && scope.scopeType === 'ALL_ORG';
}

function normalizeInventoryError(error: unknown): unknown {
  if (error instanceof InventoryInvariantError) return new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'lines', code: error.code, message: 'Inventory quantity or line data is invalid.' }] });
  return error;
}
