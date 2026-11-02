import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { userCommandActor } from '../../../common/security/command-actor.js';
import { createCursor, parseCursor, parsePageSize, parseSort } from '../../../common/http/cursor.js';
import type { AuthorizationPrincipal } from '../../identity/domain/authz.js';
import { assertPaymentDutiesSeparated, assertPaymentReviewTransition, type PaymentStatus } from '../domain/receivables.js';
import type { InventoryService } from '../../inventory/application/inventory.service.js';
import type { OrdersService } from '../../orders/application/orders.service.js';
import type { FilesService } from '../../files/application/files.service.js';

export interface PaymentRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; orderId: string; amount: string; currency: string; method: 'BANK_TRANSFER' | 'CASH' | 'CARD' | 'OTHER'; status: 'PENDING' | 'PAID' | 'FAILED' | 'REVERSED'; metadata: Record<string, unknown> }
export interface PaymentPage { data: readonly PaymentRecord[]; page: { nextCursor: string | null; hasNext: boolean } }
export interface PaymentFilters { organizationId?: string; principal?: AuthorizationPrincipal; after?: string; size?: number; sort?: string; statuses?: readonly string[]; orderIds?: readonly string[] }
export interface PaymentCreateInput { orderId: string; amount: string; currency: string; method: PaymentRecord['method']; paymentType?: 'DEPOSIT' | 'BALANCE' | 'REFUND'; metadata?: Record<string, unknown>; v2?: boolean }

interface PaymentRow extends QueryResultRow { id: string; organization_id: string; version: number; created_at: Date; updated_at: Date; order_id: string; payment_type: 'DEPOSIT' | 'BALANCE' | 'REFUND'; amount: string; currency: string; method: PaymentRecord['method']; status: PaymentStatus; metadata: Record<string, unknown>; submitted_by: string | null; created_by: string }

export class PostgresReceivablesStore {
  constructor(private readonly pool: Pool, private readonly inventoryOwner?: InventoryService, private readonly ordersOwner?: OrdersService, private readonly filesOwner?: FilesService) {}

  async recordAudit(input: { organizationId: string; actorUserId: string; action: string; resourceType: string; resourceId: string; outcome: 'FAILED'; requestId: string; reason: string }): Promise<void> {
    await this.pool.query('INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,reason,request_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [randomUUID(), input.organizationId, input.actorUserId, input.action, input.resourceType, input.resourceId, input.outcome, input.reason, input.requestId]);
  }

  async listPayments(filters: PaymentFilters): Promise<PaymentPage> {
    const organizationId = this.requireOrganization(filters);
    const sort = parseSort(filters.sort); const descending = sort.startsWith('-'); const sortColumn = sort.includes('createdAt') ? 'created_at' : 'updated_at'; const cursor = parseCursor(filters.after, sort, cursorFilters(filters)); const size = parsePageSize(filters.size);
    const values: unknown[] = [organizationId]; const conditions = ['p.organization_id = $1', 'o.organization_id = $1']; let index = 1;
    appendPaymentScope(conditions, values, filters.principal, 'o'); index = values.length;
    if (filters.statuses !== undefined) { values.push([...new Set(filters.statuses.flatMap(toInternalStatuses))]); conditions.push('p.status = ANY($' + (++index) + '::text[])'); }
    if (filters.orderIds !== undefined) { values.push(filters.orderIds); conditions.push('p.order_id = ANY($' + (++index) + '::uuid[])'); }
    if (cursor !== undefined) { values.push(cursor.updatedAt, cursor.id); conditions.push(descending ? `(p.${sortColumn},p.id) < ($${++index}::timestamptz,$${++index}::uuid)` : `(p.${sortColumn},p.id) > ($${++index}::timestamptz,$${++index}::uuid)`); }
    values.push(size + 1);
    const result = await this.pool.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.payment_type,p.amount::text,p.currency,p.method,p.status,p.metadata,p.created_by,p.submitted_by FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ' + conditions.join(' AND ') + ` ORDER BY p.${sortColumn} ` + (descending ? 'DESC' : 'ASC') + ',p.id ' + (descending ? 'DESC' : 'ASC') + ' LIMIT $' + (++index), values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapPayment), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: (sortColumn === 'created_at' ? last.created_at : last.updated_at).toISOString(), id: last.id }, sort, cursorFilters(filters)) : null } };
  }

  async findPayment(organizationId: string, id: string, principal: AuthorizationPrincipal): Promise<PaymentRecord | undefined> {
    const values: unknown[] = [organizationId, id]; const conditions = ['p.organization_id=$1', 'p.id=$2', 'o.organization_id=$1'];
    appendPaymentScope(conditions, values, principal, 'o');
    const result = await this.pool.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.payment_type,p.amount::text,p.currency,p.method,p.status,p.metadata,p.created_by,p.submitted_by FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ' + conditions.join(' AND '), values);
    const row = result.rows[0]; return row === undefined ? undefined : mapPayment(row);
  }

  async createPayment(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; value: PaymentCreateInput }): Promise<PaymentRecord> {
    const amount = normalizePaymentAmount(input.value.amount);
    if (this.ordersOwner === undefined) throw new Error('Orders owner adapter is not configured.');
    const orderRow = await this.ordersOwner.getOrderForPayment(client, input.organizationId, input.value.orderId, input.principal);
    // The v2 erratum explicitly declares hidden order creation as a terminal
    // resource-not-found response.  The owner adapter has already applied the
    // organization and Orders-owner visibility predicate, so missing and
    // invisible orders intentionally collapse to the same identity-free 404.
    // v1 retains its historical resource-not-found behavior as well.
    if (orderRow === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (orderRow.status === 'CANCELLED') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORDER', resourceId: orderRow.id, currentState: orderRow.status });
    if (orderRow.currency !== input.value.currency) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409, { resourceType: 'ORDER', resourceId: orderRow.id, currentState: 'CURRENCY_MISMATCH' });
    const id = randomUUID();
    await client.query('INSERT INTO receivables.payment (id,organization_id,order_id,payment_type,amount,currency,method,created_by,submitted_by,submitted_at,metadata) VALUES ($1,$2,$3,COALESCE($4,\'DEPOSIT\'),$5::numeric,$6,$7,$8,NULL,NULL,$9::jsonb)', [id, input.organizationId, input.value.orderId, input.value.paymentType ?? null, amount, input.value.currency, input.value.method, input.actorUserId, JSON.stringify(input.value.metadata ?? {})]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.created', id, input.requestId, { amount, currency: input.value.currency });
    await outbox(client, input.organizationId, id, 'payment.created', { paymentId: id, requestId: input.requestId });
    const result = await this.findPaymentWithClient(client, input.organizationId, id); if (result === undefined) throw new Error('Payment insert returned no row.'); return result;
  }

  async assertApprovedDepositReservation(client: PoolClient, input: { organizationId: string; paymentId: string; orderId: string; principal: AuthorizationPrincipal }): Promise<void> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal);
    if (payment === undefined || payment.order_id !== input.orderId) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (payment.status !== 'APPROVED' || payment.payment_type !== 'DEPOSIT') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'PAYMENT', resourceId: payment.id, currentState: payment.status === 'APPROVED' ? `${payment.payment_type}_PAYMENT` : payment.status });
  }

  async attachProof(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; fileId: string }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal);
    if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403);
    if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const proofCount = (await client.query<{ count: string }>('SELECT count(*)::text AS count FROM receivables.payment_proof WHERE organization_id=$1 AND payment_id=$2', [input.organizationId, input.paymentId])).rows[0];
    if (proofCount !== undefined && Number(proofCount.count) >= 20) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'proofs', code: 'MAX_ITEMS', message: 'A payment may have at most 20 proofs.' }] });
    if (this.filesOwner === undefined) throw new Error('Files owner adapter is not configured.');
    const file = await this.filesOwner.findAvailableFileForUse({ client, principal: input.principal, fileId: input.fileId });
    if (file === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (file.status !== 'AVAILABLE') throw new DomainProblemError('FILE_NOT_READY', 409, { fileId: input.fileId, state: file.status, statusHref: '/api/v1/files/' + input.fileId });
    await client.query('INSERT INTO receivables.payment_proof (id,organization_id,payment_id,file_id,attached_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (organization_id,payment_id,file_id) DO NOTHING', [randomUUID(), input.organizationId, input.paymentId, input.fileId, input.actorUserId]);
    await client.query('UPDATE receivables.payment SET version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, input.paymentId, input.expectedVersion]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.proof.attached', input.paymentId, input.requestId, { fileId: input.fileId });
    await outbox(client, input.organizationId, input.paymentId, 'payment.proof.attached', { paymentId: input.paymentId, requestId: input.requestId });
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment proof update returned no row.'); return result;
  }

  async submitReview(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const next = assertPaymentReviewTransition(payment.status, 'SUBMIT_REVIEW');
    await this.setPaymentStatus(client, input, payment, next, undefined, undefined, true);
    return (await this.findPaymentWithClient(client, input.organizationId, input.paymentId)) as PaymentRecord;
  }

  async review(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; action: 'APPROVE' | 'REJECT'; reason?: string; note?: string; v2?: boolean }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const orderId = payment.order_id;
    if (this.ordersOwner === undefined) throw new Error('Orders owner adapter is not configured.');
    const orderRow = await this.ordersOwner.getOrderForPayment(client, input.organizationId, orderId, input.principal);
    if (orderRow === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    assertPaymentDutiesSeparated(payment.submitted_by ?? '', input.actorUserId);
    if (input.action === 'REJECT') {
      if (input.reason === undefined || input.reason.trim().length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'reason', code: 'REQUIRED', message: 'Reject reason is required.' }] });
      const next = assertPaymentReviewTransition(payment.status, 'REJECT');
      await this.setPaymentStatus(client, input, payment, next, input.reason, undefined);
    } else {
      await this.approveDeposit(client, input, payment, orderRow);
    }
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment review returned no row.'); return result;
  }

  async reverse(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; reason?: string }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    if (payment.payment_type !== 'DEPOSIT') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'PAYMENT', resourceId: payment.id, currentState: `${payment.payment_type}_REVERSE_UNSUPPORTED` });
    const next = assertPaymentReviewTransition(payment.status, 'REVERSE');
    await this.releasePaymentReservations(client, input, payment);
    await this.setPaymentStatus(client, input, payment, next, input.reason, undefined);
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment reverse returned no row.'); return result;
  }

  private async approveDeposit(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string; note?: string; v2?: boolean }, payment: PaymentRow, order: { id: string; version: number; status: string; stage: string }): Promise<void> {
    if (payment.payment_type !== 'DEPOSIT') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'PAYMENT', resourceId: payment.id, currentState: `${payment.payment_type}_APPROVAL_UNSUPPORTED` });
    const next = assertPaymentReviewTransition(payment.status, 'APPROVE');
    if (this.inventoryOwner === undefined || this.ordersOwner === undefined) throw new Error('Owning-module adapters are not configured.');
    const lines = await this.ordersOwner.getDepositLines(client, input.organizationId, order.id);
    const reservation = await this.inventoryOwner.reserveDeposit(client, { organizationId: input.organizationId, actorUserId: input.actorUserId, requestId: input.requestId, orderId: order.id, paymentId: input.paymentId, lines, ...(input.v2 === true ? { v2: true } : {}) });
    await this.ordersOwner.confirmDeposit(client, { organizationId: input.organizationId, orderId: order.id, expectedVersion: order.version, actorUserId: input.actorUserId, requestId: input.requestId });
    await client.query('UPDATE receivables.payment SET status=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$4', [input.organizationId, input.paymentId, next, payment.version]);
    await client.query('INSERT INTO receivables.review (id,organization_id,payment_id,from_status,to_status,reviewer_user_id,note) VALUES ($1,$2,$3,$4,$5,$6,$7)', [randomUUID(), input.organizationId, input.paymentId, payment.status, next, input.actorUserId, input.note ?? null]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.approved', input.paymentId, input.requestId, { orderId: order.id, reservationId: reservation.reservationId });
    await outbox(client, input.organizationId, input.paymentId, 'payment.approved', { paymentId: input.paymentId, orderId: order.id, reservationId: reservation.reservationId, requestId: input.requestId });
  }

  private async releasePaymentReservations(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string }, payment: PaymentRow): Promise<void> {
    if (this.inventoryOwner === undefined) throw new Error('Inventory owner adapter is not configured.');
    const reservations = await client.query<{ id: string; version: number }>('SELECT id,version FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$2 AND status IN (\'ACTIVE\',\'PARTIALLY_CONSUMED\') ORDER BY id', [input.organizationId, payment.id]);
    for (const reservation of reservations.rows) await this.inventoryOwner.releaseReservationCommand(client, {
      organizationId: input.organizationId,
      actor: userCommandActor(input.actorUserId),
      requestId: input.requestId,
      reservationId: reservation.id,
      expectedVersion: reservation.version,
      reasonCode: 'PAYMENT_REVERSE',
      note: 'Payment reversal released the remaining reservation quantity.',
    });
  }

  private async setPaymentStatus(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string }, payment: PaymentRow, next: PaymentStatus, reason?: string, note?: string, markSubmitted = false): Promise<void> {
    await client.query('UPDATE receivables.payment SET status=$3,submitted_by=CASE WHEN $5::boolean THEN $6 ELSE submitted_by END,submitted_at=CASE WHEN $5::boolean THEN clock_timestamp() ELSE submitted_at END,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$4', [input.organizationId, input.paymentId, next, payment.version, markSubmitted, input.actorUserId]);
    await client.query('INSERT INTO receivables.review (id,organization_id,payment_id,from_status,to_status,reviewer_user_id,reason,note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [randomUUID(), input.organizationId, input.paymentId, payment.status, next, input.actorUserId, reason ?? null, note ?? null]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.status.changed', input.paymentId, input.requestId, { from: payment.status, to: next });
    await outbox(client, input.organizationId, input.paymentId, 'payment.status.changed', { paymentId: input.paymentId, requestId: input.requestId });
  }

  private async lockPayment(client: PoolClient, organizationId: string, id: string, principal: AuthorizationPrincipal): Promise<PaymentRow | undefined> {
    const routing = await client.query<{ order_id: string }>('SELECT p.order_id FROM receivables.payment p WHERE p.organization_id=$1 AND p.id=$2', [organizationId, id]);
    const orderId = routing.rows[0]?.order_id;
    if (orderId === undefined) return undefined;

    if (this.ordersOwner === undefined) throw new Error('Orders owner adapter is not configured.');
    const lockedOrder = await this.ordersOwner.getOrderForPayment(client, organizationId, orderId, principal);
    if (lockedOrder === undefined) return undefined;

    const result = await client.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.payment_type,p.amount::text,p.currency,p.method,p.status,p.metadata,p.created_by,p.submitted_by FROM receivables.payment p WHERE p.organization_id=$1 AND p.id=$2 FOR UPDATE', [organizationId, id]);
    return result.rows[0];
  }

  private async findPaymentWithClient(client: PoolClient, organizationId: string, id: string): Promise<PaymentRecord | undefined> {
    const result = await client.query<PaymentRow>('SELECT id,organization_id,version,created_at,updated_at,order_id,payment_type,amount::text,currency,method,status,metadata,created_by,submitted_by FROM receivables.payment WHERE organization_id=$1 AND id=$2', [organizationId, id]);
    const row = result.rows[0]; return row === undefined ? undefined : mapPayment(row);
  }

  private requireOrganization(filters: PaymentFilters): string { if (typeof filters.organizationId !== 'string' || filters.organizationId.length === 0) throw new Error('Missing organization id.'); return filters.organizationId; }
}

export function normalizePaymentAmount(value: string): string {
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) {
    throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'amount', code: 'DECIMAL_STRING', message: 'Amount must be a DecimalString.' }] });
  }
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > 4 || (whole === '0' && /^0*$/.test(fraction))) {
    throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'amount', code: 'DECIMAL_SCALE', message: 'Amount must be positive with at most four decimal places.' }] });
  }
  return whole + '.' + (fraction + '0000').slice(0, 4);
}
function toInternalStatuses(value: string): readonly PaymentStatus[] { if (value === 'PENDING') return ['PENDING', 'PENDING_REVIEW']; if (value === 'PAID') return ['APPROVED']; if (value === 'FAILED') return ['REJECTED']; if (value === 'REVERSED') return ['REVERSED']; throw new DomainProblemError('UNKNOWN_FILTER', 400); }
function externalStatus(value: PaymentStatus): PaymentRecord['status'] { return value === 'APPROVED' ? 'PAID' : value === 'REJECTED' ? 'FAILED' : value === 'PENDING_REVIEW' ? 'PENDING' : value; }
function mapPayment(row: PaymentRow): PaymentRecord { return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), orderId: row.order_id, amount: row.amount, currency: row.currency, method: row.method, status: externalStatus(row.status), metadata: row.metadata }; }
function appendPaymentScope(conditions: string[], values: unknown[], principal: AuthorizationPrincipal | undefined, orderAlias: string): void {
  const scope = principal?.scopes.get('PAYMENT') ?? principal?.scopes.get('ORDER') ?? principal?.scopes.get('ORGANIZATION');
  if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) {
    conditions.push('1 = 0');
    return;
  }
  if (scope.scopeType === 'OWN') {
    if (scope.resourceType === 'ORGANIZATION') {
      conditions.push('1 = 0');
      return;
    }
    values.push(principal?.userId);
    conditions.push(`${orderAlias}.owner_user_id = $${values.length}`);
  } else if (scope.scopeType === 'GROUP_SET') {
    values.push(scope.groupIds);
    conditions.push(`${orderAlias}.business_group_id = ANY($${values.length}::uuid[])`);
  }
}
function cursorFilters(filters: PaymentFilters): Record<string, unknown> { return { organizationId: filters.organizationId ?? null, scope: paymentScopeFingerprint(filters.principal), statuses: filters.statuses ?? [], orderIds: filters.orderIds ?? [] }; }
function paymentScopeFingerprint(principal: AuthorizationPrincipal | undefined): Record<string, unknown> | null {
  if (principal === undefined) return null;
  return { userId: principal.userId, scopes: [...principal.scopes.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([resourceType, scope]) => ({ resourceType, scopeType: scope.scopeType, groupIds: [...scope.groupIds].sort() })) };
}
function versionConflict(payment: PaymentRow): DomainProblemError { return new DomainProblemError('VERSION_CONFLICT', 409, { currentVersion: payment.version, currentEtag: '"v' + payment.version + '"', resourceHref: '/api/v1/payments/' + payment.id }); }
async function audit(client: PoolClient, organizationId: string, actorUserId: string, action: string, resourceId: string, requestId: string, after: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,after_summary) VALUES ($1,$2,$3,$4,\'PAYMENT\',$5,\'SUCCEEDED\',$6,$7::jsonb)', [randomUUID(), organizationId, actorUserId, action, resourceId, requestId, JSON.stringify(after)]); }
async function outbox(client: PoolClient, organizationId: string, aggregateId: string, eventType: string, payload: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,\'PAYMENT\',$3,$4,$5::jsonb)', [randomUUID(), organizationId, aggregateId, eventType, JSON.stringify(payload)]); }
