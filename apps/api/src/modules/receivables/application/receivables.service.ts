import type { PoolClient } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../identity/domain/authz.js';
import { PaymentInvariantError } from '../domain/receivables.js';
import type { PostgresReceivablesStore, PaymentCreateInput, PaymentFilters, PaymentPage, PaymentRecord } from '../infrastructure/postgres-receivables.store.js';

export interface PaymentCommandInput { action: string; reason?: string; note?: string; metadata?: Record<string, unknown> }
export interface PaymentProblemProjectionOptions { v2?: boolean }

export class ReceivablesService {
  constructor(private readonly store: PostgresReceivablesStore) {}

  async listPayments(principal: AuthorizationPrincipal, filters: PaymentFilters): Promise<PaymentPage> {
    this.assertRead(principal);
    return this.store.listPayments({ ...filters, organizationId: principal.organizationId, principal });
  }

  async getPayment(principal: AuthorizationPrincipal, id: string): Promise<PaymentRecord> {
    this.assertRead(principal);
    const value = await this.store.findPayment(principal.organizationId, id, principal);
    if (value === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return value;
  }

  async createPayment(principal: AuthorizationPrincipal, input: PaymentCreateInput, requestId: string, client: PoolClient, options?: PaymentProblemProjectionOptions): Promise<PaymentRecord> {
    // v2 create intentionally lets the owner adapter collapse a missing or
    // empty payment/order scope into the declared hidden 404.  The controller
    // has already enforced the permission itself; applying the legacy service
    // scope gate here would turn that same resource predicate into a 403.
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('payment.create') || (options?.v2 !== true && !hasPaymentScope(principal))) throw new DomainProblemError('PERMISSION_DENIED', 403);
    // v1 has no paymentType field.  Guessing DEPOSIT here would make a
    // legacy request eligible for the deposit reservation side effect, so the
    // transition is deliberately closed until the caller uses v2.
    if (input.paymentType === undefined) {
      throw new DomainProblemError('STATE_CONFLICT', 409, {
        resourceType: 'ORGANIZATION',
        resourceId: principal.organizationId,
        currentState: 'V1_PAYMENT_TYPE_REQUIRED',
      });
    }
    return this.store.createPayment(client, { organizationId: principal.organizationId, actorUserId: principal.userId, principal, requestId, value: { ...input, ...(options?.v2 === true ? { v2: true } : {}) } });
  }

  async attachProof(principal: AuthorizationPrincipal, paymentId: string, expectedVersion: number, command: PaymentCommandInput, requestId: string, client: PoolClient): Promise<PaymentRecord> {
    this.assertCreate(principal);
    const fileId = typeof command.metadata?.fileId === 'string' ? command.metadata.fileId : undefined;
    if (command.action !== 'ATTACH_PROOF' || fileId === undefined) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'metadata.fileId', code: 'REQUIRED', message: 'Proof file id is required.' }] });
    return this.store.attachProof(client, { organizationId: principal.organizationId, actorUserId: principal.userId, principal, requestId, paymentId, expectedVersion, fileId });
  }

  async submitReview(principal: AuthorizationPrincipal, paymentId: string, expectedVersion: number, requestId: string, client: PoolClient, options?: PaymentProblemProjectionOptions): Promise<PaymentRecord> {
    this.assertCreate(principal);
    return this.withPaymentInvariantHandling(principal, 'payment.submit-review', paymentId, requestId, () => this.store.submitReview(client, { organizationId: principal.organizationId, actorUserId: principal.userId, principal, requestId, paymentId, expectedVersion }), options);
  }

  async review(principal: AuthorizationPrincipal, paymentId: string, expectedVersion: number, command: PaymentCommandInput, requestId: string, client: PoolClient, options?: PaymentProblemProjectionOptions): Promise<PaymentRecord> {
    this.assertReview(principal);
    if (command.action !== 'APPROVE' && command.action !== 'REJECT') throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'action', code: 'ENUM', message: 'Review action must be APPROVE or REJECT.' }] });
    const action = command.action as 'APPROVE' | 'REJECT';
    return this.withPaymentInvariantHandling(principal, 'payment.review', paymentId, requestId, () => this.store.review(client, { organizationId: principal.organizationId, actorUserId: principal.userId, principal, requestId, paymentId, expectedVersion, action, ...(command.reason === undefined ? {} : { reason: command.reason }), ...(command.note === undefined ? {} : { note: command.note }), ...(options?.v2 === true ? { v2: true } : {}) }), options);
  }

  async reverse(principal: AuthorizationPrincipal, paymentId: string, expectedVersion: number, command: PaymentCommandInput, requestId: string, client: PoolClient, options?: PaymentProblemProjectionOptions): Promise<PaymentRecord> {
    this.assertReview(principal);
    if (command.action !== 'REVERSE') throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'action', code: 'ENUM', message: 'Reverse action must be REVERSE.' }] });
    return this.withPaymentInvariantHandling(principal, 'payment.reverse', paymentId, requestId, () => this.store.reverse(client, { organizationId: principal.organizationId, actorUserId: principal.userId, principal, requestId, paymentId, expectedVersion, ...(command.reason === undefined ? {} : { reason: command.reason }) }), options);
  }

  async assertApprovedDepositReservation(client: PoolClient, principal: AuthorizationPrincipal, paymentId: string, orderId: string): Promise<void> {
    await this.store.assertApprovedDepositReservation(client, { organizationId: principal.organizationId, paymentId, orderId, principal });
  }

  private async withPaymentInvariantHandling<T>(principal: AuthorizationPrincipal, action: string, paymentId: string, requestId: string, work: () => Promise<T>, options?: PaymentProblemProjectionOptions): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof PaymentInvariantError)) throw error;
      await this.store.recordAudit?.({ organizationId: principal.organizationId, actorUserId: principal.userId, action, resourceType: 'PAYMENT', resourceId: paymentId, outcome: 'FAILED', requestId, reason: error.code });
      if (error.code === 'DUTY_SEPARATION') throw new DomainProblemError('PERMISSION_DENIED', 403);
      throw new DomainProblemError('INVALID_TRANSITION', 409, options?.v2 === true ? { resourceType: 'PAYMENT', resourceId: paymentId, currentState: error.code } : undefined);
    }
  }

  private assertRead(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('payment.read') || !hasPaymentScope(principal)) throw new DomainProblemError('PERMISSION_DENIED', 403);
  }

  private assertCreate(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('payment.create') || !hasPaymentScope(principal)) throw new DomainProblemError('PERMISSION_DENIED', 403);
  }

  private assertReview(principal: AuthorizationPrincipal): void {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('payment.review') || !hasPaymentScope(principal)) throw new DomainProblemError('PERMISSION_DENIED', 403);
  }
}

function hasPaymentScope(principal: AuthorizationPrincipal): boolean {
  const scope = principal.scopes.get('PAYMENT') ?? principal.scopes.get('ORDER') ?? principal.scopes.get('ORGANIZATION');
  return scope !== undefined && (scope.scopeType !== 'GROUP_SET' || scope.groupIds.length > 0);
}
