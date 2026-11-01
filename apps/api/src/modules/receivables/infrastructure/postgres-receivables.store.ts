import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { createCursor, parseCursor, parsePageSize, parseSort } from '../../../common/http/cursor.js';
import { authorize, type AuthorizationPrincipal } from '../../identity/domain/authz.js';
import { assertPaymentDutiesSeparated, assertPaymentReviewTransition, type PaymentStatus } from '../domain/receivables.js';
import { addInventoryQuantities, compareInventoryQuantities } from '../../inventory/domain/inventory.js';

export interface PaymentRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; orderId: string; amount: string; currency: string; method: 'BANK_TRANSFER' | 'CASH' | 'CARD' | 'OTHER'; status: 'PENDING' | 'PAID' | 'FAILED' | 'REVERSED'; metadata: Record<string, unknown> }
export interface PaymentPage { data: readonly PaymentRecord[]; page: { nextCursor: string | null; hasNext: boolean } }
export interface PaymentFilters { organizationId?: string; principal?: AuthorizationPrincipal; after?: string; size?: number; sort?: string; statuses?: readonly string[]; orderIds?: readonly string[] }
export interface PaymentCreateInput { orderId: string; amount: string; currency: string; method: PaymentRecord['method']; metadata?: Record<string, unknown> }

interface PaymentRow extends QueryResultRow { id: string; organization_id: string; version: number; created_at: Date; updated_at: Date; order_id: string; amount: string; currency: string; method: PaymentRecord['method']; status: PaymentStatus; metadata: Record<string, unknown>; submitted_by: string }

export class PostgresReceivablesStore {
  constructor(private readonly pool: Pool) {}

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
    const result = await this.pool.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.amount::text,p.currency,p.method,p.status,p.metadata FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ' + conditions.join(' AND ') + ` ORDER BY p.${sortColumn} ` + (descending ? 'DESC' : 'ASC') + ',p.id ' + (descending ? 'DESC' : 'ASC') + ' LIMIT $' + (++index), values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapPayment), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: (sortColumn === 'created_at' ? last.created_at : last.updated_at).toISOString(), id: last.id }, sort, cursorFilters(filters)) : null } };
  }

  async findPayment(organizationId: string, id: string, principal: AuthorizationPrincipal): Promise<PaymentRecord | undefined> {
    const values: unknown[] = [organizationId, id]; const conditions = ['p.organization_id=$1', 'p.id=$2', 'o.organization_id=$1'];
    appendPaymentScope(conditions, values, principal, 'o');
    const result = await this.pool.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.amount::text,p.currency,p.method,p.status,p.metadata FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ' + conditions.join(' AND '), values);
    const row = result.rows[0]; return row === undefined ? undefined : mapPayment(row);
  }

  async createPayment(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; value: PaymentCreateInput }): Promise<PaymentRecord> {
    const amount = normalizePaymentAmount(input.value.amount);
    const order = await client.query<{ id: string; currency: string; status: string; owner_user_id: string; business_group_id: string | null }>('SELECT id,currency,status,owner_user_id,business_group_id FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR SHARE', [input.organizationId, input.value.orderId]);
    const orderRow = order.rows[0]; if (orderRow === undefined || !paymentScopeMatches(input.principal, orderRow)) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); if (orderRow.status === 'CANCELLED') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORDER', resourceId: orderRow.id, currentState: orderRow.status });
    if (orderRow.currency !== input.value.currency) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
    const id = randomUUID();
    await client.query('INSERT INTO receivables.payment (id,organization_id,order_id,amount,currency,method,submitted_by,metadata) VALUES ($1,$2,$3,$4::numeric,$5,$6,$7,$8::jsonb)', [id, input.organizationId, input.value.orderId, amount, input.value.currency, input.value.method, input.actorUserId, JSON.stringify(input.value.metadata ?? {})]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.created', id, input.requestId, { amount, currency: input.value.currency });
    await outbox(client, input.organizationId, id, 'payment.created', { paymentId: id, requestId: input.requestId });
    const result = await this.findPaymentWithClient(client, input.organizationId, id); if (result === undefined) throw new Error('Payment insert returned no row.'); return result;
  }

  async attachProof(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; fileId: string }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal);
    if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403);
    if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const file = await client.query<{ status: string; organization_id: string; created_by: string; business_group_id: string | null }>('SELECT status,organization_id,created_by,business_group_id FROM files.file_object WHERE organization_id=$1 AND id=$2 FOR SHARE', [input.organizationId, input.fileId]);
    const fileRow = file.rows[0];
    if (fileRow === undefined || !authorize(input.principal, 'file.read', { organizationId: input.organizationId, resourceType: 'FILE', ownerUserId: fileRow?.created_by, ...(fileRow?.business_group_id === null || fileRow?.business_group_id === undefined ? {} : { businessGroupId: fileRow.business_group_id }) })) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (fileRow.status !== 'AVAILABLE') throw new DomainProblemError('FILE_NOT_READY', 409, { fileId: input.fileId, state: fileRow.status, statusHref: '/api/v1/files/' + input.fileId });
    await client.query('INSERT INTO receivables.payment_proof (id,organization_id,payment_id,file_id,attached_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (organization_id,payment_id,file_id) DO NOTHING', [randomUUID(), input.organizationId, input.paymentId, input.fileId, input.actorUserId]);
    await client.query('UPDATE receivables.payment SET version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, input.paymentId, input.expectedVersion]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.proof.attached', input.paymentId, input.requestId, { fileId: input.fileId });
    await outbox(client, input.organizationId, input.paymentId, 'payment.proof.attached', { paymentId: input.paymentId, requestId: input.requestId });
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment proof update returned no row.'); return result;
  }

  async submitReview(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const next = assertPaymentReviewTransition(payment.status, 'SUBMIT_REVIEW');
    await this.setPaymentStatus(client, input, payment, next, undefined);
    return (await this.findPaymentWithClient(client, input.organizationId, input.paymentId)) as PaymentRecord;
  }

  async review(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; action: 'APPROVE' | 'REJECT'; reason?: string }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const orderId = payment.order_id;
    const order = await client.query<{ id: string; version: number; status: string; stage: string }>('SELECT id,version,status,stage FROM orders.order_header WHERE organization_id=$1 AND id=$2 FOR UPDATE', [input.organizationId, orderId]);
    const orderRow = order.rows[0]; if (orderRow === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    assertPaymentDutiesSeparated(payment.submitted_by, input.actorUserId);
    if (input.action === 'REJECT') {
      if (input.reason === undefined || input.reason.trim().length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'reason', code: 'REQUIRED', message: 'Reject reason is required.' }] });
      const next = assertPaymentReviewTransition(payment.status, 'REJECT');
      await this.setPaymentStatus(client, input, payment, next, input.reason);
    } else {
      await this.approveDeposit(client, input, payment, orderRow);
    }
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment review returned no row.'); return result;
  }

  async reverse(client: PoolClient, input: { organizationId: string; actorUserId: string; principal: AuthorizationPrincipal; requestId: string; paymentId: string; expectedVersion: number; reason?: string }): Promise<PaymentRecord> {
    const payment = await this.lockPayment(client, input.organizationId, input.paymentId, input.principal); if (payment === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403); if (payment.version !== input.expectedVersion) throw versionConflict(payment);
    const next = assertPaymentReviewTransition(payment.status, 'REVERSE');
    await this.releasePaymentReservations(client, input, payment);
    await this.setPaymentStatus(client, input, payment, next, input.reason);
    const result = await this.findPaymentWithClient(client, input.organizationId, input.paymentId); if (result === undefined) throw new Error('Payment reverse returned no row.'); return result;
  }

  private async approveDeposit(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string }, payment: PaymentRow, order: { id: string; version: number; status: string; stage: string }): Promise<void> {
    const next = assertPaymentReviewTransition(payment.status, 'APPROVE');
    if (order.status === 'CANCELLED' || order.status === 'FULFILLED' || order.stage === 'CLOSED') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORDER', resourceId: order.id, currentState: order.status === 'CANCELLED' || order.status === 'FULFILLED' ? order.status : order.stage });
    const lines = await client.query<{ sku_id: string; quantity: string; unit: string; standardization_mode: 'STRICT' | 'SIMPLE' | 'NONE' | null }>('SELECT sku_id,quantity::text,unit,standardization_mode FROM orders.order_item WHERE organization_id=$1 AND order_id=$2 AND item_kind=\'STANDARD\' AND sku_id IS NOT NULL ORDER BY sku_id,id', [input.organizationId, order.id]);
    const location = await this.ensureDefaultLocation(client, input.organizationId);
    const bySku = new Map<string, { sku_id: string; quantity: string; unit: string; standardization_mode: 'STRICT' | 'SIMPLE' | 'NONE' | null }>();
    for (const line of lines.rows) {
      if (line.standardization_mode !== null && line.standardization_mode !== 'STRICT') throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
      const existing = bySku.get(line.sku_id);
      if (existing === undefined) {
        bySku.set(line.sku_id, { ...line });
      } else {
        if (existing.unit !== line.unit) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
        existing.quantity = addInventoryQuantities(existing.quantity, line.quantity);
      }
    }
    const sorted = [...bySku.values()].sort((a, b) => `${location}:${a.sku_id}`.localeCompare(`${location}:${b.sku_id}`));
    const shortages: { skuId: string; requested: string; available: string; unit: string }[] = [];
    const balances: { skuId: string; quantity: string; unit: string; onHand: string; reserved: string; belowThreshold: boolean; lowStockThreshold: string }[] = [];
    for (const line of sorted) {
      const skuResult = await client.query<{ unit: string; status: string; standardization_mode: 'STRICT' | 'SIMPLE' | 'NONE' | null }>('SELECT unit,status,standardization_mode FROM catalog.sku WHERE organization_id=$1 AND id=$2', [input.organizationId, line.sku_id]);
      const sku = skuResult.rows[0];
      if (sku === undefined || sku.status !== 'ACTIVE' || sku.unit !== line.unit || (sku.standardization_mode ?? 'STRICT') !== 'STRICT') throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
      await client.query('INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,unit) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (organization_id,sku_id,location_id) DO NOTHING', [randomUUID(), input.organizationId, line.sku_id, location, line.unit]);
      const balance = await client.query<{ on_hand: string; reserved: string; below_threshold: boolean; low_stock_threshold: string }>('SELECT b.on_hand::text,b.reserved::text,b.below_threshold,s.low_stock_threshold::text FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE b.organization_id=$1 AND b.sku_id=$2 AND b.location_id=$3 FOR UPDATE', [input.organizationId, line.sku_id, location]);
      const row = balance.rows[0]; const available = row === undefined ? '0.000000' : addInventoryQuantities(row.on_hand, '-' + row.reserved);
      if (row === undefined || compareInventoryQuantities(available, line.quantity) < 0) shortages.push({ skuId: line.sku_id, requested: line.quantity, available: row === undefined ? '0.000000' : available, unit: line.unit });
      else balances.push({ skuId: line.sku_id, quantity: line.quantity, unit: line.unit, onHand: row.on_hand, reserved: row.reserved, belowThreshold: row.below_threshold, lowStockThreshold: row.low_stock_threshold });
    }
    if (shortages.length > 0) throw new DomainProblemError('INVENTORY_INSUFFICIENT', 409, { shortages });
    const reservationId = randomUUID(); const operationId = randomUUID();
    await client.query('INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id) VALUES ($1,$2,$3,$4)', [reservationId, input.organizationId, order.id, input.paymentId]);
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,\'RESERVATION\',$3)', [operationId, input.organizationId, input.actorUserId]);
    for (const line of balances) {
      const oldAvailable = addInventoryQuantities(line.onHand, `-${line.reserved}`);
      const newReserved = addInventoryQuantities(line.reserved, line.quantity);
      const newAvailable = addInventoryQuantities(line.onHand, `-${newReserved}`);
      const oldBelowThreshold = line.belowThreshold || compareInventoryQuantities(oldAvailable, line.lowStockThreshold) < 0;
      const newBelowThreshold = compareInventoryQuantities(newAvailable, line.lowStockThreshold) < 0;
      await client.query('UPDATE inventory.balance SET reserved=$4::numeric,below_threshold=$5,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [input.organizationId, line.skuId, location, newReserved, newBelowThreshold]);
      if (oldBelowThreshold !== newBelowThreshold) await inventoryOutbox(client, input.organizationId, line.skuId, newBelowThreshold ? 'InventoryLowStockCrossed' : 'InventoryLowStockRecovered', { skuId: line.skuId, locationId: location, available: newAvailable, threshold: line.lowStockThreshold, state: newBelowThreshold ? 'BELOW_THRESHOLD' : 'ABOVE_OR_EQUAL_THRESHOLD' });
      await client.query('INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,$6::numeric,$7)', [randomUUID(), input.organizationId, reservationId, line.skuId, location, line.quantity, line.unit]);
      await client.query('INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,movement_type,quantity,unit) VALUES ($1,$2,$3,$4,$5,$6,\'RESERVATION\',$7::numeric,$8)', [randomUUID(), input.organizationId, line.skuId, location, operationId, reservationId, line.quantity, line.unit]);
    }
    await client.query('UPDATE orders.order_header SET stage=\'DEPOSIT_CONFIRMED\',status=\'CONFIRMED\',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, order.id, order.version]);
    await client.query('UPDATE receivables.payment SET status=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$4', [input.organizationId, input.paymentId, next, payment.version]);
    await client.query('INSERT INTO receivables.review (id,organization_id,payment_id,from_status,to_status,reviewer_user_id) VALUES ($1,$2,$3,$4,$5,$6)', [randomUUID(), input.organizationId, input.paymentId, payment.status, next, input.actorUserId]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.approved', input.paymentId, input.requestId, { orderId: order.id, reservationId });
    await outbox(client, input.organizationId, input.paymentId, 'payment.approved', { paymentId: input.paymentId, orderId: order.id, reservationId, requestId: input.requestId });
  }

  private async releasePaymentReservations(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string }, payment: PaymentRow): Promise<void> {
    const reservations = await client.query<{ id: string; version: number }>('SELECT id,version FROM inventory.reservation WHERE organization_id=$1 AND payment_id=$2 AND status=\'ACTIVE\' ORDER BY id FOR UPDATE', [input.organizationId, payment.id]);
    for (const reservation of reservations.rows) {
      const lines = await client.query<{ id: string; sku_id: string; location_id: string; quantity: string; released_quantity: string; unit: string }>('SELECT id,sku_id,location_id,quantity::text,released_quantity::text,unit FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2 ORDER BY location_id,sku_id,id', [input.organizationId, reservation.id]);
      const operationId = randomUUID();
      await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,\'RELEASE\',$3)', [operationId, input.organizationId, input.actorUserId]);
      for (const line of lines.rows) {
        const remaining = addInventoryQuantities(line.quantity, `-${line.released_quantity}`);
        if (compareInventoryQuantities(remaining, '0') <= 0) continue;
        const balance = await client.query<{ id: string; on_hand: string; reserved: string; below_threshold: boolean; low_stock_threshold: string }>('SELECT b.id,b.on_hand::text,b.reserved::text,b.below_threshold,s.low_stock_threshold::text FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE b.organization_id=$1 AND b.sku_id=$2 AND b.location_id=$3 FOR UPDATE', [input.organizationId, line.sku_id, line.location_id]);
        const row = balance.rows[0];
        if (row === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
        if (compareInventoryQuantities(row.reserved, remaining) < 0) throw new DomainProblemError('INVENTORY_INSUFFICIENT', 409, { shortages: [{ skuId: line.sku_id, requested: remaining, available: row.reserved, unit: line.unit }] });
        const oldAvailable = addInventoryQuantities(row.on_hand, `-${row.reserved}`);
        const newReserved = addInventoryQuantities(row.reserved, `-${remaining}`);
        const newAvailable = addInventoryQuantities(row.on_hand, `-${newReserved}`);
        const oldBelowThreshold = row.below_threshold || compareInventoryQuantities(oldAvailable, row.low_stock_threshold) < 0;
        const newBelowThreshold = compareInventoryQuantities(newAvailable, row.low_stock_threshold) < 0;
        await client.query('UPDATE inventory.balance SET reserved=$4::numeric,below_threshold=$5,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [input.organizationId, line.sku_id, line.location_id, newReserved, newBelowThreshold]);
        if (oldBelowThreshold !== newBelowThreshold) await inventoryOutbox(client, input.organizationId, line.sku_id, newBelowThreshold ? 'InventoryLowStockCrossed' : 'InventoryLowStockRecovered', { skuId: line.sku_id, locationId: line.location_id, available: newAvailable, threshold: row.low_stock_threshold, state: newBelowThreshold ? 'BELOW_THRESHOLD' : 'ABOVE_OR_EQUAL_THRESHOLD' });
        await client.query('INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,movement_type,quantity,unit) VALUES ($1,$2,$3,$4,$5,$6,\'RELEASE\',$7::numeric,$8)', [randomUUID(), input.organizationId, line.sku_id, line.location_id, operationId, reservation.id, `-${remaining}`, line.unit]);
        await client.query('UPDATE inventory.reservation_line SET released_quantity=quantity WHERE organization_id=$1 AND id=$2', [input.organizationId, line.id]);
      }
      await client.query('UPDATE inventory.reservation SET status=\'RELEASED\',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, reservation.id, reservation.version]);
      await inventoryAudit(client, input.organizationId, input.actorUserId, 'inventory.reservation.released', reservation.id, input.requestId, { paymentId: payment.id, operationId });
      await inventoryOutbox(client, input.organizationId, reservation.id, 'inventory.reservation.released', { reservationId: reservation.id, operationId, paymentId: payment.id, requestId: input.requestId });
    }
  }

  private async setPaymentStatus(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; paymentId: string }, payment: PaymentRow, next: PaymentStatus, reason?: string): Promise<void> {
    await client.query('UPDATE receivables.payment SET status=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$4', [input.organizationId, input.paymentId, next, payment.version]);
    await client.query('INSERT INTO receivables.review (id,organization_id,payment_id,from_status,to_status,reviewer_user_id,reason) VALUES ($1,$2,$3,$4,$5,$6,$7)', [randomUUID(), input.organizationId, input.paymentId, payment.status, next, input.actorUserId, reason ?? null]);
    await audit(client, input.organizationId, input.actorUserId, 'payment.status.changed', input.paymentId, input.requestId, { from: payment.status, to: next });
    await outbox(client, input.organizationId, input.paymentId, 'payment.status.changed', { paymentId: input.paymentId, requestId: input.requestId });
  }

  private async lockPayment(client: PoolClient, organizationId: string, id: string, principal: AuthorizationPrincipal): Promise<PaymentRow | undefined> {
    const routingValues: unknown[] = [organizationId, id]; const routingConditions = ['p.organization_id=$1', 'p.id=$2', 'o.organization_id=$1'];
    appendPaymentScope(routingConditions, routingValues, principal, 'o');
    const routing = await client.query<{ order_id: string }>('SELECT p.order_id FROM receivables.payment p JOIN orders.order_header o ON o.organization_id=p.organization_id AND o.id=p.order_id WHERE ' + routingConditions.join(' AND '), routingValues);
    const orderId = routing.rows[0]?.order_id;
    if (orderId === undefined) return undefined;

    const orderValues: unknown[] = [organizationId, orderId]; const orderConditions = ['o.organization_id=$1', 'o.id=$2'];
    appendPaymentScope(orderConditions, orderValues, principal, 'o');
    const lockedOrder = await client.query<{ id: string }>('SELECT o.id FROM orders.order_header o WHERE ' + orderConditions.join(' AND ') + ' FOR UPDATE', orderValues);
    if (lockedOrder.rows[0] === undefined) return undefined;

    const result = await client.query<PaymentRow>('SELECT p.id,p.organization_id,p.version,p.created_at,p.updated_at,p.order_id,p.amount::text,p.currency,p.method,p.status,p.metadata,p.submitted_by FROM receivables.payment p WHERE p.organization_id=$1 AND p.id=$2 FOR UPDATE', [organizationId, id]);
    return result.rows[0];
  }

  private async findPaymentWithClient(client: PoolClient, organizationId: string, id: string): Promise<PaymentRecord | undefined> {
    const result = await client.query<PaymentRow>('SELECT id,organization_id,version,created_at,updated_at,order_id,amount::text,currency,method,status,metadata FROM receivables.payment WHERE organization_id=$1 AND id=$2', [organizationId, id]);
    const row = result.rows[0]; return row === undefined ? undefined : mapPayment(row);
  }

  private async ensureDefaultLocation(client: PoolClient, organizationId: string): Promise<string> {
    const result = await client.query<{ id: string }>('INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,\'DEFAULT\',\'Default location\') ON CONFLICT (organization_id,code) DO UPDATE SET updated_at=clock_timestamp() RETURNING id', [randomUUID(), organizationId]);
    const id = result.rows[0]?.id; if (id === undefined) throw new Error('Default location missing.'); return id;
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
function paymentScopeMatches(principal: AuthorizationPrincipal, order: { owner_user_id: string; business_group_id: string | null }): boolean {
  const scope = principal.scopes.get('PAYMENT') ?? principal.scopes.get('ORDER') ?? principal.scopes.get('ORGANIZATION');
  if (scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) return false;
  if (scope.scopeType === 'ALL_ORG') return true;
  if (scope.scopeType === 'OWN') return scope.resourceType !== 'ORGANIZATION' && order.owner_user_id === principal.userId;
  return order.business_group_id !== null && scope.groupIds.includes(order.business_group_id);
}
function cursorFilters(filters: PaymentFilters): Record<string, unknown> { return { organizationId: filters.organizationId ?? null, scope: paymentScopeFingerprint(filters.principal), statuses: filters.statuses ?? [], orderIds: filters.orderIds ?? [] }; }
function paymentScopeFingerprint(principal: AuthorizationPrincipal | undefined): Record<string, unknown> | null {
  if (principal === undefined) return null;
  return { userId: principal.userId, scopes: [...principal.scopes.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([resourceType, scope]) => ({ resourceType, scopeType: scope.scopeType, groupIds: [...scope.groupIds].sort() })) };
}
function versionConflict(payment: PaymentRow): DomainProblemError { return new DomainProblemError('VERSION_CONFLICT', 409, { currentVersion: payment.version, currentEtag: '"v' + payment.version + '"', resourceHref: '/api/v1/payments/' + payment.id }); }
async function audit(client: PoolClient, organizationId: string, actorUserId: string, action: string, resourceId: string, requestId: string, after: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,after_summary) VALUES ($1,$2,$3,$4,\'PAYMENT\',$5,\'SUCCEEDED\',$6,$7::jsonb)', [randomUUID(), organizationId, actorUserId, action, resourceId, requestId, JSON.stringify(after)]); }
async function inventoryAudit(client: PoolClient, organizationId: string, actorUserId: string, action: string, resourceId: string, requestId: string, after: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,after_summary) VALUES ($1,$2,$3,$4,\'INVENTORY\',$5,\'SUCCEEDED\',$6,$7::jsonb)', [randomUUID(), organizationId, actorUserId, action, resourceId, requestId, JSON.stringify(after)]); }
async function outbox(client: PoolClient, organizationId: string, aggregateId: string, eventType: string, payload: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,\'PAYMENT\',$3,$4,$5::jsonb)', [randomUUID(), organizationId, aggregateId, eventType, JSON.stringify(payload)]); }
async function inventoryOutbox(client: PoolClient, organizationId: string, aggregateId: string, eventType: string, payload: Record<string, unknown>): Promise<void> { await client.query('INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,\'INVENTORY\',$3,$4,$5::jsonb)', [randomUUID(), organizationId, aggregateId, eventType, JSON.stringify(payload)]); }
