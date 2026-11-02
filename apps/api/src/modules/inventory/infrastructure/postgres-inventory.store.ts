import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { actorPersistence, assertInventoryCommandActor, userCommandActor, type CommandActor } from '../../../common/security/command-actor.js';
import { createCursor, parseCursor, parsePageSize, parseSort } from '../../../common/http/cursor.js';
import {
  addInventoryQuantities,
  absoluteInventoryQuantity,
  compareInventoryQuantities,
  negateInventoryQuantity,
  normalizeInventoryQuantity,
  normalizeInventorySignedQuantity,
  type InventoryLine,
} from '../domain/inventory.js';

export interface InventoryBalanceRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; skuId: string; locationId: string; onHand: string; reserved: string; available: string; unit: string; belowThreshold: boolean }
export interface InventoryMovementRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; skuId: string; locationId: string; quantity: string; unit: string; movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RESERVATION' | 'RELEASE' | 'EXPIRY_RELEASE' | 'REVERSAL'; operationId: string; occurredAt: string }
export interface InventoryReservationRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; skuId: string; quantity: string; unit: string; status: 'ACTIVE' | 'PARTIALLY_CONSUMED' | 'RELEASED' | 'EXPIRED' | 'CONSUMED' }
export interface InventoryObservationRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; skuId: string; locationId: string; observedAt: string; onHand: string; reserved: string; available: string; unit: string; source: 'COUNT' | 'IMPORT' | 'INTEGRATION' | 'ADJUSTMENT'; note?: string }
export interface InventoryOperationLine { skuId: string; locationId: string; quantity: string; unit: string; movementType: InventoryMovementRecord['movementType'] }
export interface InventoryOperationRecord { id: string; organizationId: string; version: number; createdAt: string; updatedAt: string; operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT' | 'ISSUE' | 'RESERVATION' | 'RELEASE' | 'EXPIRY_RELEASE' | 'REVERSAL'; status: 'DRAFT' | 'POSTED' | 'REVERSED' | 'CANCELLED'; reversalOperationId?: string; reversalHref?: string; lines: InventoryOperationLine[] }
export interface InventoryPage<T> { data: readonly T[]; page: { nextCursor: string | null; hasNext: boolean } }
export interface InventoryFilters { organizationId?: string; after?: string; size?: number; sort?: string; statuses?: readonly string[]; skuIds?: readonly string[]; locationIds?: readonly string[] }
export interface InventoryReleaseCommandInput {
  organizationId: string;
  actor: CommandActor;
  requestId: string;
  reservationId: string;
  expectedVersion?: number;
  operationType?: 'RELEASE' | 'EXPIRY_RELEASE';
  reasonCode?: string;
  note?: string;
  lines?: readonly { reservationLineId: string; quantity: string }[];
}
export interface InventoryReleaseCommandResult {
  operationId: string;
  reservationId: string;
  reservationVersion: number;
  status: 'ACTIVE' | 'PARTIALLY_CONSUMED' | 'CONSUMED' | 'RELEASED' | 'EXPIRED';
  lineIds: readonly string[];
}
export interface InventoryDepositLine { orderLineId: string; skuId: string; quantity: string; unit: string; standardizationMode: 'STRICT' | 'SIMPLE' | 'NONE' | null }
export interface InventoryDepositReservationResult { reservationId: string; operationId: string }
export interface InventoryV2ObservationInput { organizationId: string; actorUserId: string; requestId: string; skuId: string; note: string; observedAt: string; availabilityStatus: 'UNKNOWN' | 'AVAILABLE' | 'OUT_OF_STOCK' }
export interface InventoryV2OperationInput { organizationId: string; actorUserId: string; requestId: string; operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT'; lines: readonly InventoryLine[]; reasonCode?: string; note?: string }

interface BalanceRow extends QueryResultRow { id: string; organization_id: string; version: number; created_at: Date; updated_at: Date; sku_id: string; location_id: string; on_hand: string; reserved: string; below_threshold: boolean; unit: string; low_stock_threshold: string; }
interface MovementRow extends QueryResultRow { id: string; organization_id: string; created_at: Date; sku_id: string; location_id: string; quantity: string; unit: string; movement_type: InventoryMovementRecord['movementType']; operation_id: string; occurred_at: Date; }
interface ReservationRow extends QueryResultRow { id: string; organization_id: string; version: number; created_at: Date; updated_at: Date; sku_id: string; quantity: string; unit: string; status: InventoryReservationRecord['status']; }
interface ObservationRow extends QueryResultRow { id: string; organization_id: string; created_at: Date; sku_id: string; location_id: string; observed_at: Date; on_hand: string; reserved: string; unit: string; source: InventoryObservationRecord['source']; note: string | null; }

export class PostgresInventoryStore {
  constructor(private readonly pool: Pool) {}

  async ensureDefaultLocation(client: PoolClient, organizationId: string): Promise<string> {
    const result = await client.query<{ id: string }>(`INSERT INTO inventory.location (id,organization_id,code,name)
      VALUES ($1,$2,'DEFAULT','Default location')
      ON CONFLICT (organization_id,code) DO UPDATE SET updated_at=clock_timestamp()
      RETURNING id`, [randomUUID(), organizationId]);
    const id = result.rows[0]?.id;
    if (id === undefined) throw new Error('Default inventory location was not created.');
    return id;
  }

  async listBalances(filters: InventoryFilters): Promise<InventoryPage<InventoryBalanceRecord>> {
    const { sort, sortColumn, descending, cursor, size, values, conditions } = this.listQuery(filters, 'balance');
    let index = values.length;
    if (filters.skuIds !== undefined) { values.push(filters.skuIds); conditions.push(`b.sku_id = ANY($${++index}::uuid[])`); }
    if (filters.locationIds !== undefined) { values.push(filters.locationIds); conditions.push(`b.location_id = ANY($${++index}::uuid[])`); }
    if (filters.statuses !== undefined && filters.statuses.some((value) => value !== 'ACTIVE')) throw new DomainProblemError('UNKNOWN_FILTER', 400);
    if (cursor !== undefined) { values.push(cursor.updatedAt, cursor.id); conditions.push(descending ? `(b.${sortColumn}, b.id) < ($${++index}::timestamptz, $${++index}::uuid)` : `(b.${sortColumn}, b.id) > ($${++index}::timestamptz, $${++index}::uuid)`); }
    values.push(size + 1);
    const result = await this.pool.query<BalanceRow>(`SELECT b.id,b.organization_id,b.version,b.created_at,b.updated_at,b.sku_id,b.location_id,b.on_hand::text,b.reserved::text,b.below_threshold,s.unit,s.low_stock_threshold::text FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE ${conditions.join(' AND ')} ORDER BY b.${sortColumn} ${descending ? 'DESC' : 'ASC'}, b.id ${descending ? 'DESC' : 'ASC'} LIMIT $${++index}`, values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapBalance), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: last.updated_at.toISOString(), id: last.id }, sort, filtersForCursor(filters)) : null } };
  }

  async listMovements(filters: InventoryFilters): Promise<InventoryPage<InventoryMovementRecord>> {
    const { sort, sortColumn, descending, cursor, size, values, conditions } = this.listQuery(filters, 'movement');
    let index = values.length;
    if (filters.skuIds !== undefined) { values.push(filters.skuIds); conditions.push(`m.sku_id = ANY($${++index}::uuid[])`); }
    if (filters.locationIds !== undefined) { values.push(filters.locationIds); conditions.push(`m.location_id = ANY($${++index}::uuid[])`); }
    if (filters.statuses !== undefined && filters.statuses.length > 0) throw new DomainProblemError('UNKNOWN_FILTER', 400);
    if (cursor !== undefined) { values.push(cursor.updatedAt, cursor.id); conditions.push(descending ? `(m.${sortColumn}, m.id) < ($${++index}::timestamptz, $${++index}::uuid)` : `(m.${sortColumn}, m.id) > ($${++index}::timestamptz, $${++index}::uuid)`); }
    values.push(size + 1);
    const result = await this.pool.query<MovementRow>(`SELECT m.id,m.organization_id,m.created_at,m.sku_id,m.location_id,m.quantity::text,m.unit,m.movement_type,m.operation_id,m.occurred_at FROM inventory.movement m WHERE ${conditions.join(' AND ')} ORDER BY m.created_at ${descending ? 'DESC' : 'ASC'}, m.id ${descending ? 'DESC' : 'ASC'} LIMIT $${++index}`, values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapMovement), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: last.created_at.toISOString(), id: last.id }, sort, filtersForCursor(filters)) : null } };
  }

  async listReservations(filters: InventoryFilters): Promise<InventoryPage<InventoryReservationRecord>> {
    const { sort, sortColumn, descending, cursor, size, values, conditions } = this.listQuery(filters, 'reservation');
    let index = values.length;
    if (filters.statuses !== undefined) { values.push(filters.statuses); conditions.push(`r.status = ANY($${++index}::text[])`); }
    const lineFilterClauses = ['line.organization_id=r.organization_id', 'line.reservation_id=r.id'];
    if (filters.skuIds !== undefined) { values.push(filters.skuIds); const parameter = ++index; lineFilterClauses.push(`line.sku_id = ANY($${parameter}::uuid[])`); }
    if (filters.locationIds !== undefined) { values.push(filters.locationIds); const parameter = ++index; lineFilterClauses.push(`line.location_id = ANY($${parameter}::uuid[])`); }
    if (filters.skuIds !== undefined || filters.locationIds !== undefined) conditions.push(`EXISTS (SELECT 1 FROM inventory.reservation_line line WHERE ${lineFilterClauses.join(' AND ')})`);
    if (cursor !== undefined) { values.push(cursor.updatedAt, cursor.id); conditions.push(descending ? `(r.${sortColumn}, r.id) < ($${++index}::timestamptz, $${++index}::uuid)` : `(r.${sortColumn}, r.id) > ($${++index}::timestamptz, $${++index}::uuid)`); }
    values.push(size + 1);
    const result = await this.pool.query<ReservationRow>(`SELECT r.id,r.organization_id,r.version,r.created_at,r.updated_at,rl.sku_id,rl.quantity::text,rl.unit,r.status FROM inventory.reservation r JOIN LATERAL (SELECT line.sku_id,line.quantity,line.unit FROM inventory.reservation_line line WHERE ${lineFilterClauses.join(' AND ')} ORDER BY line.id LIMIT 1) rl ON true WHERE ${conditions.join(' AND ')} ORDER BY r.${sortColumn} ${descending ? 'DESC' : 'ASC'}, r.id ${descending ? 'DESC' : 'ASC'} LIMIT $${++index}`, values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapReservation), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: last.updated_at.toISOString(), id: last.id }, sort, filtersForCursor(filters)) : null } };
  }

  async listObservations(filters: InventoryFilters): Promise<InventoryPage<InventoryObservationRecord>> {
    const { sort, sortColumn, descending, cursor, size, values, conditions } = this.listQuery(filters, 'observation');
    let index = values.length;
    if (filters.skuIds !== undefined) { values.push(filters.skuIds); conditions.push(`o.sku_id = ANY($${++index}::uuid[])`); }
    if (filters.locationIds !== undefined) { values.push(filters.locationIds); conditions.push(`o.location_id = ANY($${++index}::uuid[])`); }
    if (filters.statuses !== undefined && filters.statuses.length > 0) throw new DomainProblemError('UNKNOWN_FILTER', 400);
    if (cursor !== undefined) { values.push(cursor.updatedAt, cursor.id); conditions.push(descending ? `(o.${sortColumn}, o.id) < ($${++index}::timestamptz, $${++index}::uuid)` : `(o.${sortColumn}, o.id) > ($${++index}::timestamptz, $${++index}::uuid)`); }
    values.push(size + 1);
    const result = await this.pool.query<ObservationRow>(`SELECT o.id,o.organization_id,o.created_at,o.sku_id,o.location_id,o.observed_at,o.on_hand::text,o.reserved::text,o.unit,o.source,o.note FROM inventory.observation o WHERE ${conditions.join(' AND ')} ORDER BY o.${sortColumn} ${descending ? 'DESC' : 'ASC'}, o.id ${descending ? 'DESC' : 'ASC'} LIMIT $${++index}`, values);
    const rows = result.rows.slice(0, size); const last = rows.at(-1);
    return { data: rows.map(mapObservation), page: { hasNext: result.rows.length > size, nextCursor: result.rows.length > size && last !== undefined ? createCursor({ updatedAt: last.observed_at.toISOString(), id: last.id }, sort, filtersForCursor(filters)) : null } };
  }

  async findBalance(organizationId: string, skuId: string, locationId: string): Promise<InventoryBalanceRecord | undefined> {
    const result = await this.pool.query<BalanceRow>('SELECT b.id,b.organization_id,b.version,b.created_at,b.updated_at,b.sku_id,b.location_id,b.on_hand::text,b.reserved::text,b.below_threshold,s.unit,s.low_stock_threshold::text FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE b.organization_id=$1 AND b.sku_id=$2 AND b.location_id=$3', [organizationId, skuId, locationId]);
    const row = result.rows[0]; return row === undefined ? undefined : mapBalance(row);
  }

  async findReservation(organizationId: string, id: string): Promise<InventoryReservationRecord | undefined> {
    const result = await this.pool.query<ReservationRow>(`SELECT r.id,r.organization_id,r.version,r.created_at,r.updated_at,rl.sku_id,rl.quantity::text,rl.unit,r.status FROM inventory.reservation r JOIN LATERAL (SELECT sku_id,quantity,unit FROM inventory.reservation_line WHERE organization_id=r.organization_id AND reservation_id=r.id ORDER BY id LIMIT 1) rl ON true WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, id]);
    const row = result.rows[0]; return row === undefined ? undefined : mapReservation(row);
  }

  async findOperation(organizationId: string, id: string): Promise<InventoryOperationRecord | undefined> {
    const client = await this.pool.connect();
    try { return await this.findOperationWithClient(client, organizationId, id); } finally { client.release(); }
  }

  async createOperation(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; operationType: 'INITIAL_RECEIPT' | 'RECEIPT' | 'ADJUSTMENT' | 'ISSUE'; lines: readonly InventoryLine[]; reason?: string; }): Promise<InventoryOperationRecord> {
    const operationId = randomUUID();
    const normalized = input.lines.map((line) => ({ ...line, quantity: input.operationType === 'ADJUSTMENT' ? normalizeInventorySignedQuantity(line.quantity) : normalizeInventoryQuantity(line.quantity) }));
    await this.lockBalances(client, input.organizationId, normalized);
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,reason,actor_user_id) VALUES ($1,$2,$3,$4,$5)', [operationId, input.organizationId, input.operationType, input.reason ?? null, input.actorUserId]);
    for (const line of normalized) {
      const delta = input.operationType === 'ISSUE' ? `-${line.quantity}` : line.quantity;
      const movementType = input.operationType === 'INITIAL_RECEIPT' ? 'RECEIPT' : input.operationType === 'ISSUE' ? 'ISSUE' : 'ADJUSTMENT';
      await this.applyBalance(client, input.organizationId, line, delta, input.operationType === 'ISSUE', false, false, false, undefined, false, userCommandActor(input.actorUserId));
      await this.insertMovement(client, { organizationId: input.organizationId, operationId, line, quantity: delta, movementType });
    }
    await audit(client, input.organizationId, input.actorUserId, 'inventory.operation.created', operationId, input.requestId, { operationType: input.operationType, lineCount: normalized.length, ...(input.reason === undefined ? {} : { reason: input.reason }) });
    await outbox(client, input.organizationId, operationId, 'inventory.operation.created', { operationId, operationType: input.operationType, requestId: input.requestId, ...(input.reason === undefined ? {} : { reason: input.reason }) }, userCommandActor(input.actorUserId));
    const result = await this.findOperationWithClient(client, input.organizationId, operationId);
    if (result === undefined) throw new Error('Inventory operation insert returned no row.');
    return result;
  }

  async createV2Operation(client: PoolClient, input: InventoryV2OperationInput): Promise<InventoryOperationRecord> {
    const normalized = input.lines.map((line) => ({ ...line, quantity: input.operationType === 'ADJUSTMENT' ? normalizeInventorySignedQuantity(line.quantity) : normalizeInventoryQuantity(line.quantity) }));
    await this.lockBalances(client, input.organizationId, normalized);
    const operationId = randomUUID();
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,reason_code,note,actor_user_id) VALUES ($1,$2,$3,$4,$5,$6)', [operationId, input.organizationId, input.operationType, input.reasonCode ?? null, input.note ?? null, input.actorUserId]);
    for (const line of [...normalized].sort((left, right) => `${left.locationId}:${left.skuId}`.localeCompare(`${right.locationId}:${right.skuId}`))) {
      const delta = line.quantity;
      const movementType: InventoryMovementRecord['movementType'] = input.operationType === 'INITIAL_RECEIPT' || input.operationType === 'RECEIPT' ? 'RECEIPT' : 'ADJUSTMENT';
      await this.applyBalance(client, input.organizationId, line, delta, false, false, false, true, undefined, false, userCommandActor(input.actorUserId));
      await this.insertMovement(client, { organizationId: input.organizationId, operationId, line, quantity: absoluteInventoryQuantity(delta), movementType, onHandDelta: delta, reservedDelta: '0.000000' });
    }
    await audit(client, input.organizationId, input.actorUserId, 'inventory.operation.created', operationId, input.requestId, { operationType: input.operationType, lineCount: normalized.length, ...(input.reasonCode === undefined ? {} : { reasonCode: input.reasonCode }), ...(input.note === undefined ? {} : { note: input.note }) });
    await outbox(client, input.organizationId, operationId, 'inventory.operation.created', { operationId, operationType: input.operationType, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await this.findOperationWithClient(client, input.organizationId, operationId);
    if (result === undefined) throw new Error('V2 inventory operation insert returned no row.');
    return result;
  }

  async reverseOperation(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; operationId: string; expectedVersion: number; reasonCode?: string; note?: string; v2?: boolean }): Promise<InventoryOperationRecord> {
    const originalResult = await client.query<{ id: string; version: number; operation_type: string; status: 'POSTED' | 'REVERSED'; reservation_id: string | null }>(
      'SELECT id,version,operation_type,status,reservation_id FROM inventory.operation WHERE organization_id=$1 AND id=$2 FOR UPDATE',
      [input.organizationId, input.operationId],
    );
    const original = originalResult.rows[0];
    if (original === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (original.status === 'REVERSED') {
      const reversal = await client.query<{ reversal_operation_id: string }>('SELECT reversal_operation_id FROM inventory.operation_reversal WHERE organization_id=$1 AND operation_id=$2', [input.organizationId, input.operationId]);
      const reversalOperationId = reversal.rows[0]?.reversal_operation_id;
      if (reversalOperationId === undefined) throw reversalNotAllowed(original.id, original.operation_type, original.status, input.v2 === true);
      throw new DomainProblemError('OPERATION_ALREADY_REVERSED', 409, {
        operationId: original.id,
        reversalOperationId,
        reversalHref: `/api/v1/inventory/operations/${reversalOperationId}`,
        ...(input.v2 === true ? { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: original.id, currentState: original.status } : {}),
      });
    }
    if (original.version !== input.expectedVersion) throw operationVersionConflict(original.id, original.version);
    if (original.reservation_id !== undefined && original.reservation_id !== null) throw reservationLinkedReversalUnavailable(original.id, original.operation_type, original.status, input.v2 === true);
    // A reservation operation establishes the active projection.  Reversing
    // only its balance movement would leave reservation_line and reservation
    // permanently active while the balance is unreserved.  Until a complete
    // owner command exists for that lifecycle, reject it before reading or
    // writing any dependent projection.
    if (original.operation_type === 'RESERVATION' || !['INITIAL_RECEIPT', 'RECEIPT', 'ADJUSTMENT', 'ISSUE', 'RELEASE', 'EXPIRY_RELEASE'].includes(original.operation_type)) throw reversalNotAllowed(original.id, original.operation_type, original.status, input.v2 === true);

    const movements = await client.query<{ id: string; sku_id: string; location_id: string; quantity: string; on_hand_delta: string; reserved_delta: string; unit: string; movement_type: InventoryMovementRecord['movementType']; reservation_id: string | null; reservation_line_id: string | null }>(
      'SELECT id,sku_id,location_id,quantity::text,on_hand_delta::text,reserved_delta::text,unit,movement_type,reservation_id,reservation_line_id FROM inventory.movement WHERE organization_id=$1 AND operation_id=$2 ORDER BY location_id,sku_id,id',
      [input.organizationId, input.operationId],
    );
    if (movements.rows.length === 0) throw reversalNotAllowed(original.id, original.operation_type, original.status, input.v2 === true);
    if (movements.rows.some((movement) => movement.reservation_id !== null || movement.reservation_line_id !== null)) throw reservationLinkedReversalUnavailable(original.id, original.operation_type, original.status, input.v2 === true);
    await this.lockBalances(client, input.organizationId, movements.rows.map((movement) => ({ skuId: movement.sku_id, locationId: movement.location_id, quantity: absoluteInventoryQuantity(movement.quantity), unit: movement.unit })));

    const reservationLineIds = movements.rows.map((movement) => movement.reservation_line_id).filter((value): value is string => value !== null);
    if (reservationLineIds.length > 0) {
      const lineRows = await client.query<{ id: string; consumed_quantity: string; released_quantity: string }>(
        'SELECT id,consumed_quantity::text,released_quantity::text FROM inventory.reservation_line WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE',
        [input.organizationId, [...new Set(reservationLineIds)].sort()],
      );
      if (lineRows.rows.length !== new Set(reservationLineIds).size) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      const reservationIds = [...new Set(movements.rows.map((movement) => movement.reservation_id).filter((value): value is string => value !== null))].sort();
      if (reservationIds.length > 0) {
        const reservationRows = await client.query<{ id: string; status: InventoryReservationRecord['status'] }>(
          'SELECT id,status FROM inventory.reservation WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE',
          [input.organizationId, reservationIds],
        );
        if (reservationRows.rows.length !== reservationIds.length) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
        for (const reservation of reservationRows.rows) {
          if (reservation.status !== 'ACTIVE' && reservation.status !== 'PARTIALLY_CONSUMED') {
            throw new DomainProblemError('STATE_CONFLICT', 409, {
              ...(input.v2 === true ? { kind: 'STATE_CONFLICT' } : {}),
              resourceType: 'INVENTORY_RESERVATION',
              resourceId: reservation.id,
              currentState: reservation.status,
            });
          }
        }
      }
      for (const movement of movements.rows) {
        if (movement.reservation_line_id === null) continue;
        const line = lineRows.rows.find((candidate) => candidate.id === movement.reservation_line_id);
        const quantity = absoluteInventoryQuantity(movement.quantity);
        const component = movement.movement_type === 'ISSUE' ? line?.consumed_quantity : movement.movement_type === 'RELEASE' || movement.movement_type === 'EXPIRY_RELEASE' ? line?.released_quantity : undefined;
        if (component !== undefined && compareInventoryQuantities(component, quantity) < 0) throw new DomainProblemError('REVERSAL_WOULD_VIOLATE_INVARIANT', 409, { violations: [{ reservationLineId: movement.reservation_line_id, quantity, component }], ...(input.v2 === true ? { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: input.operationId, currentState: 'REVERSAL_WOULD_VIOLATE_INVARIANT' } : {}) });
      }
    }
    // Preflight every balance before creating the reversal operation.  The
    // movement quantity is not the authoritative projection delta for v2:
    // ISSUE carries a positive quantity with a negative on-hand delta, while
    // reservation/release movements use reserved_delta.  Computing the undo
    // from the persisted signed deltas prevents a partial reversal from
    // driving a balance negative or drifting from the ledger.
    const orderedMovements = [...movements.rows].sort((left, right) => `${left.location_id}:${left.sku_id}:${left.id}`.localeCompare(`${right.location_id}:${right.sku_id}:${right.id}`));
    for (const movement of orderedMovements) {
      const reservationMovement = movement.movement_type === 'RESERVATION' || movement.movement_type === 'RELEASE' || movement.movement_type === 'EXPIRY_RELEASE';
      const undoOnHand = reservationMovement ? '0.000000' : negateInventoryQuantity(movement.on_hand_delta);
      const undoReserved = reservationMovement ? negateInventoryQuantity(movement.reserved_delta) : '0.000000';
      const balance = (await client.query<{ on_hand: string; reserved: string }>(
        'SELECT on_hand::text,reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 FOR UPDATE',
        [input.organizationId, movement.sku_id, movement.location_id],
      )).rows[0];
      if (balance === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      const onHand = addInventoryQuantities(balance.on_hand, undoOnHand);
      const reserved = addInventoryQuantities(balance.reserved, undoReserved);
      const available = addInventoryQuantities(onHand, `-${reserved}`);
      if (compareInventoryQuantities(onHand, '0.000000') < 0 || compareInventoryQuantities(reserved, '0.000000') < 0 || compareInventoryQuantities(available, '0.000000') < 0) {
        throw new DomainProblemError('REVERSAL_WOULD_VIOLATE_INVARIANT', 409, { violations: [{ skuId: movement.sku_id, locationId: movement.location_id, onHand, reserved, delta: reservationMovement ? undoReserved : undoOnHand, unit: movement.unit }], ...(input.v2 === true ? { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: input.operationId, currentState: 'REVERSAL_WOULD_VIOLATE_INVARIANT' } : {}) });
      }
    }
    const reversalOperationId = randomUUID();
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,reason_code,note,actor_user_id,reservation_id,reversal_of_operation_id) VALUES ($1,$2,\'REVERSAL\',$3,$4,$5,$6,$7)', [reversalOperationId, input.organizationId, input.reasonCode ?? null, input.note ?? null, input.actorUserId, original.reservation_id, input.operationId]);
    for (const movement of orderedMovements) {
      const line: InventoryLine = { skuId: movement.sku_id, locationId: movement.location_id, quantity: absoluteInventoryQuantity(movement.quantity), unit: movement.unit };
      const reservationMovement = movement.movement_type === 'RESERVATION' || movement.movement_type === 'RELEASE' || movement.movement_type === 'EXPIRY_RELEASE';
      const delta = reservationMovement ? negateInventoryQuantity(movement.reserved_delta) : negateInventoryQuantity(movement.on_hand_delta);
      await this.applyBalance(client, input.organizationId, line, delta, false, reservationMovement, true, false, input.operationId, input.v2 === true, userCommandActor(input.actorUserId));
      if (movement.reservation_line_id !== null && movement.movement_type === 'ISSUE') await client.query('UPDATE inventory.reservation_line SET consumed_quantity=consumed_quantity-$3::numeric WHERE organization_id=$1 AND id=$2', [input.organizationId, movement.reservation_line_id, absoluteInventoryQuantity(movement.quantity)]);
      if (movement.reservation_line_id !== null && (movement.movement_type === 'RELEASE' || movement.movement_type === 'EXPIRY_RELEASE')) await client.query('UPDATE inventory.reservation_line SET released_quantity=released_quantity-$3::numeric WHERE organization_id=$1 AND id=$2', [input.organizationId, movement.reservation_line_id, absoluteInventoryQuantity(movement.quantity)]);
      await this.insertMovement(client, { organizationId: input.organizationId, operationId: reversalOperationId, ...(movement.reservation_id === null ? {} : { reservationId: movement.reservation_id }), ...(movement.reservation_line_id === null ? {} : { reservationLineId: movement.reservation_line_id }), line, quantity: delta, movementType: 'REVERSAL', onHandDelta: reservationMovement ? '0.000000' : delta, reservedDelta: reservationMovement ? delta : '0.000000' });
    }
    const reservationIds = [...new Set(movements.rows.map((movement) => movement.reservation_id).filter((value): value is string => value !== null))];
    for (const reservationId of reservationIds) {
      const aggregate = (await client.query<{ active: string; consumed: string; released: string }>(
        'SELECT COALESCE(sum(active_quantity),0)::text active,COALESCE(sum(consumed_quantity),0)::text consumed,COALESCE(sum(released_quantity),0)::text released FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2',
        [input.organizationId, reservationId],
      )).rows[0]!;
      const status = compareInventoryQuantities(aggregate.active, '0.000000') > 0
        ? compareInventoryQuantities(aggregate.consumed, '0.000000') > 0 ? 'PARTIALLY_CONSUMED' : 'ACTIVE'
        : original.operation_type === 'EXPIRY_RELEASE' ? 'EXPIRED' : compareInventoryQuantities(aggregate.consumed, '0.000000') > 0 ? 'CONSUMED' : 'RELEASED';
      await client.query('UPDATE inventory.reservation SET status=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2', [input.organizationId, reservationId, status]);
    }
    await client.query('UPDATE inventory.operation SET status=\'REVERSED\',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, input.operationId, input.expectedVersion]);
    await client.query('INSERT INTO inventory.operation_reversal (organization_id,operation_id,reversal_operation_id) VALUES ($1,$2,$3)', [input.organizationId, input.operationId, reversalOperationId]);
    await audit(client, input.organizationId, input.actorUserId, 'inventory.operation.reversed', input.operationId, input.requestId, { operationId: input.operationId, reversalOperationId });
    await outbox(client, input.organizationId, reversalOperationId, 'inventory.operation.reversed', { operationId: input.operationId, reversalOperationId, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await this.findOperationWithClient(client, input.organizationId, reversalOperationId);
    if (result === undefined) throw new Error('Inventory reversal operation insert returned no row.');
    return result;
  }

  async createReservation(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; skuId: string; locationId: string; quantity: string; unit: string; orderId?: string; paymentId?: string; expiresAt?: string }): Promise<InventoryReservationRecord> {
    const quantity = normalizeInventoryQuantity(input.quantity);
    const reservationId = randomUUID();
    const line: InventoryLine = { skuId: input.skuId, locationId: input.locationId, quantity, unit: input.unit };
    await this.lockBalances(client, input.organizationId, [line]);
    await client.query('INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id,expires_at) VALUES ($1,$2,$3,$4,$5)', [reservationId, input.organizationId, input.orderId ?? null, input.paymentId ?? null, input.expiresAt ?? null]);
    const operationId = randomUUID();
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,\'RESERVATION\',$3)', [operationId, input.organizationId, input.actorUserId]);
    await this.applyBalance(client, input.organizationId, line, quantity, false, true, false, false, undefined, false, userCommandActor(input.actorUserId));
    await client.query('INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,$6::numeric,$7)', [randomUUID(), input.organizationId, reservationId, input.skuId, input.locationId, quantity, input.unit]);
    await this.insertMovement(client, { organizationId: input.organizationId, operationId, reservationId, line, quantity, movementType: 'RESERVATION' });
    await audit(client, input.organizationId, input.actorUserId, 'inventory.reservation.created', reservationId, input.requestId, { quantity, skuId: input.skuId });
    await outbox(client, input.organizationId, reservationId, 'inventory.reservation.created', { reservationId, operationId, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await this.findReservationWithClient(client, input.organizationId, reservationId);
    if (result === undefined) throw new Error('Inventory reservation insert returned no row.');
    return result;
  }

  async reserveDeposit(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; orderId: string; paymentId: string; lines: readonly InventoryDepositLine[]; v2?: boolean }): Promise<InventoryDepositReservationResult> {
    const bySku = new Map<string, InventoryDepositLine>();
    for (const line of input.lines) {
      // Legacy v1 order items predate catalog standardization metadata and
      // carry NULL. Keep that compatibility path while rejecting an explicit
      // SIMPLE/NONE classification from quantity-bearing reservation logic.
      if (line.standardizationMode !== 'STRICT') {
        if (input.v2 === true) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'SKU', resourceId: line.skuId, currentState: line.standardizationMode ?? 'UNCLASSIFIED' });
        if (line.standardizationMode !== null) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
      }
      const existing = bySku.get(line.skuId);
      if (existing === undefined) bySku.set(line.skuId, { ...line });
      else {
        if (existing.unit !== line.unit) {
          if (input.v2 === true) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'SKU', resourceId: line.skuId, currentState: 'UNIT_MISMATCH' });
          throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
        }
        existing.quantity = addInventoryQuantities(existing.quantity, line.quantity);
      }
    }
    const lines = [...bySku.values()].sort((left, right) => left.skuId.localeCompare(right.skuId));
    if (lines.length === 0) {
      if (input.v2 === true) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORDER', resourceId: input.orderId, currentState: 'NO_STRICT_DEPOSIT_LINES' });
      throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
    }
    const locationId = await this.ensureDefaultLocation(client, input.organizationId);
    const inventoryLines = lines.map((line) => ({ skuId: line.skuId, locationId, quantity: normalizeInventoryQuantity(line.quantity), unit: line.unit }));
    await this.lockBalances(client, input.organizationId, inventoryLines);
    const shortages: { kind: 'DEPOSIT_APPROVAL'; orderLineIds: string[]; skuId: string; locationId: string; requested: string; available: string; unit: string }[] = [];
    for (const line of inventoryLines) {
      const row = (await client.query<{ on_hand: string; reserved: string }>('SELECT on_hand::text,reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 FOR UPDATE', [input.organizationId, line.skuId, line.locationId])).rows[0];
      const available = row === undefined ? '0.000000' : addInventoryQuantities(row.on_hand, `-${row.reserved}`);
      if (row === undefined || compareInventoryQuantities(available, line.quantity) < 0) shortages.push({ kind: 'DEPOSIT_APPROVAL', orderLineIds: input.lines.filter((candidate) => candidate.skuId === line.skuId).map((candidate) => candidate.orderLineId), skuId: line.skuId, locationId, requested: line.quantity, available: available.startsWith('-') ? '0.000000' : available, unit: line.unit });
    }
    if (shortages.length > 0) throw new DomainProblemError('INVENTORY_INSUFFICIENT', 409, { kind: 'INVENTORY_INSUFFICIENT', shortages });
    const reservationId = randomUUID();
    const operationId = randomUUID();
    await client.query('INSERT INTO inventory.reservation (id,organization_id,order_id,payment_id) VALUES ($1,$2,$3,$4)', [reservationId, input.organizationId, input.orderId, input.paymentId]);
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,reservation_id,actor_user_id) VALUES ($1,$2,\'RESERVATION\',$3,$4)', [operationId, input.organizationId, reservationId, input.actorUserId]);
    for (const line of inventoryLines) {
      await this.applyBalance(client, input.organizationId, line, line.quantity, false, true, false, false, undefined, false, userCommandActor(input.actorUserId));
      const reservationLineId = randomUUID();
      await client.query('INSERT INTO inventory.reservation_line (id,organization_id,reservation_id,sku_id,location_id,quantity,unit) VALUES ($1,$2,$3,$4,$5,$6::numeric,$7)', [reservationLineId, input.organizationId, reservationId, line.skuId, line.locationId, line.quantity, line.unit]);
      await this.insertMovement(client, { organizationId: input.organizationId, operationId, reservationId, reservationLineId, line, quantity: line.quantity, movementType: 'RESERVATION', onHandDelta: '0.000000', reservedDelta: line.quantity });
    }
    await audit(client, input.organizationId, input.actorUserId, 'inventory.reservation.created', reservationId, input.requestId, { orderId: input.orderId, paymentId: input.paymentId, operationId, lineCount: inventoryLines.length });
    await outbox(client, input.organizationId, reservationId, 'inventory.reservation.created', { reservationId, operationId, orderId: input.orderId, paymentId: input.paymentId, requestId: input.requestId }, userCommandActor(input.actorUserId));
    return { reservationId, operationId };
  }

  /** Cross-aggregate reservation command owned by Inventory. Callers hold order/payment first. */
  async releaseReservationCommand(client: PoolClient, input: InventoryReleaseCommandInput): Promise<InventoryReleaseCommandResult> {
    const operationType = input.operationType ?? 'RELEASE';
    assertInventoryCommandActor(input.actor, operationType);
    return this.applyReservationCommand(client, input, operationType);
  }

  async issueReservationCommand(client: PoolClient, input: Omit<InventoryReleaseCommandInput, 'operationType' | 'reasonCode'>): Promise<InventoryReleaseCommandResult> {
    assertInventoryCommandActor(input.actor, 'ISSUE');
    return this.applyReservationCommand(client, input, 'ISSUE');
  }

  private async applyReservationCommand(client: PoolClient, input: InventoryReleaseCommandInput, operationType: 'RELEASE' | 'EXPIRY_RELEASE' | 'ISSUE'): Promise<InventoryReleaseCommandResult> {
    const actor = actorPersistence(input.actor);
    const candidate = await client.query<{ id: string; version: number; status: InventoryReservationRecord['status'] }>(
      'SELECT id,version,status FROM inventory.reservation WHERE organization_id=$1 AND id=$2',
      [input.organizationId, input.reservationId],
    );
    const initial = candidate.rows[0];
    if (initial === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (input.expectedVersion !== undefined && initial.version !== input.expectedVersion) throw reservationVersionConflict(initial.id, initial.version);
    if (initial.status !== 'ACTIVE' && initial.status !== 'PARTIALLY_CONSUMED') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: initial.id, currentState: initial.status });
    const lines = await client.query<{ id: string; sku_id: string; location_id: string; quantity: string; released_quantity: string; consumed_quantity: string; unit: string }>(
      'SELECT id,sku_id,location_id,quantity::text,released_quantity::text,consumed_quantity::text,unit FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2 ORDER BY location_id,sku_id,id',
      [input.organizationId, input.reservationId],
    );
    const remainingLines = lines.rows
      .map((line) => ({ ...line, remaining: addInventoryQuantities(addInventoryQuantities(line.quantity, `-${line.released_quantity}`), `-${line.consumed_quantity}`) }))
      .filter((line) => compareInventoryQuantities(line.remaining, '0') > 0);
    if (remainingLines.length === 0) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: initial.id, currentState: initial.status });

    const byId = new Map(remainingLines.map((line) => [line.id, line]));
    const requested = input.lines === undefined
      ? remainingLines.map((line) => ({ reservationLineId: line.id, quantity: line.remaining }))
      : input.lines;
    const seen = new Set<string>();
    const selected = requested.map((item) => {
      if (seen.has(item.reservationLineId)) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'lines', code: 'DUPLICATE_LINE', message: 'Reservation lines may appear only once.' }] });
      seen.add(item.reservationLineId);
      const line = byId.get(item.reservationLineId);
      if (line === undefined || !/^\d+\.[0-9]{6}$/.test(item.quantity) || compareInventoryQuantities(item.quantity, line.remaining) > 0 || compareInventoryQuantities(item.quantity, '0.000000') <= 0) {
        throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: initial.id, currentState: 'QUANTITY_UNAVAILABLE' });
      }
      return { ...line, requested: item.quantity };
    });
    if (selected.length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'lines', code: 'MIN_ITEMS', message: 'At least one reservation line is required.' }] });

    await this.lockBalances(client, input.organizationId, selected.map((line) => ({ skuId: line.sku_id, locationId: line.location_id, quantity: line.requested, unit: line.unit })));
    const locked = await client.query<{ id: string; version: number; status: InventoryReservationRecord['status'] }>(
      'SELECT id,version,status FROM inventory.reservation WHERE organization_id=$1 AND id=$2 FOR UPDATE',
      [input.organizationId, input.reservationId],
    );
    const reservation = locked.rows[0];
    if (reservation === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (input.expectedVersion !== undefined && reservation.version !== input.expectedVersion) throw reservationVersionConflict(reservation.id, reservation.version);
    if (reservation.status !== 'ACTIVE' && reservation.status !== 'PARTIALLY_CONSUMED') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: reservation.id, currentState: reservation.status });

    const preflight = await Promise.all(selected.map(async (line) => {
      const balance = (await client.query<{ on_hand: string; reserved: string }>('SELECT on_hand::text,reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 FOR UPDATE', [input.organizationId, line.sku_id, line.location_id])).rows[0];
      const enoughReserved = balance !== undefined && compareInventoryQuantities(balance.reserved, line.requested) >= 0;
      const enoughOnHand = balance !== undefined && compareInventoryQuantities(balance.on_hand, line.requested) >= 0;
      if (!enoughReserved || (operationType === 'ISSUE' && !enoughOnHand)) throw new DomainProblemError('INVENTORY_INSUFFICIENT', 409, { kind: 'INVENTORY_INSUFFICIENT', shortages: [{ kind: 'RESERVATION_COMMAND', skuId: line.sku_id, locationId: line.location_id, reservationLineId: line.id, requested: line.requested, available: operationType === 'ISSUE' ? balance?.on_hand ?? '0.000000' : balance?.reserved ?? '0.000000', unit: line.unit }] });
      return { line, balance };
    }));

    const operationId = randomUUID();
    await client.query(
      'INSERT INTO inventory.operation (id,organization_id,operation_type,reason_code,note,reservation_id,actor_kind,actor_user_id,actor_service_principal_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [operationId, input.organizationId, operationType, input.reasonCode ?? null, input.note ?? null, input.reservationId, actor.actorKind, actor.actorUserId, actor.actorServicePrincipalId],
    );
    for (const { line, balance } of preflight.sort((left, right) => `${left.line.location_id}:${left.line.sku_id}`.localeCompare(`${right.line.location_id}:${right.line.sku_id}`))) {
      const onHandDelta = operationType === 'ISSUE' ? `-${line.requested}` : '0.000000';
      const reservedDelta = `-${line.requested}`;
      const onHand = addInventoryQuantities(balance!.on_hand, onHandDelta);
      const reserved = addInventoryQuantities(balance!.reserved, reservedDelta);
      const available = addInventoryQuantities(onHand, `-${reserved}`);
      const threshold = (await client.query<{ low_stock_threshold: string }>('SELECT low_stock_threshold::text FROM catalog.sku WHERE organization_id=$1 AND id=$2', [input.organizationId, line.sku_id])).rows[0]?.low_stock_threshold ?? '0.000000';
      await client.query('UPDATE inventory.balance SET on_hand=$4::numeric,reserved=$5::numeric,below_threshold=$6,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [input.organizationId, line.sku_id, line.location_id, onHand, reserved, compareInventoryQuantities(available, threshold) < 0]);
      if (operationType === 'ISSUE') await client.query('UPDATE inventory.reservation_line SET consumed_quantity=consumed_quantity+$3::numeric WHERE organization_id=$1 AND id=$2', [input.organizationId, line.id, line.requested]);
      else await client.query('UPDATE inventory.reservation_line SET released_quantity=released_quantity+$3::numeric WHERE organization_id=$1 AND id=$2', [input.organizationId, line.id, line.requested]);
      await this.insertMovement(client, {
        organizationId: input.organizationId,
        operationId,
        reservationId: input.reservationId,
        reservationLineId: line.id,
        line: { skuId: line.sku_id, locationId: line.location_id, quantity: line.requested, unit: line.unit },
        quantity: line.requested,
        movementType: operationType,
        onHandDelta,
        reservedDelta,
      });
    }
    const aggregate = (await client.query<{ active: string; consumed: string; released: string }>('SELECT COALESCE(sum(active_quantity),0)::text AS active,COALESCE(sum(consumed_quantity),0)::text AS consumed,COALESCE(sum(released_quantity),0)::text AS released FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2', [input.organizationId, input.reservationId])).rows[0]!;
    const status = compareInventoryQuantities(aggregate.active, '0.000000') > 0 ? compareInventoryQuantities(aggregate.consumed, '0.000000') > 0 ? 'PARTIALLY_CONSUMED' : 'ACTIVE' : operationType === 'EXPIRY_RELEASE' ? 'EXPIRED' : operationType === 'ISSUE' ? 'CONSUMED' : 'RELEASED';
    await client.query('UPDATE inventory.reservation SET status=$3,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$4', [input.organizationId, input.reservationId, status, reservation.version]);
    const action = operationType === 'ISSUE' ? 'issued' : operationType === 'EXPIRY_RELEASE' ? 'expired' : 'released';
    await audit(client, input.organizationId, input.actor, `inventory.reservation.${action}`, input.reservationId, input.requestId, { operationId, reasonCode: input.reasonCode ?? null });
    await outbox(client, input.organizationId, input.reservationId, `inventory.reservation.${action}`, { reservationId: input.reservationId, operationId, requestId: input.requestId }, input.actor);
    return { operationId, reservationId: input.reservationId, reservationVersion: reservation.version + 1, status, lineIds: selected.map((line) => line.id) };
  }

  async releaseReservation(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; reservationId: string; expectedVersion: number }): Promise<InventoryOperationRecord> {
    const reservation = await client.query<{ id: string; status: InventoryReservationRecord['status']; version: number }>('SELECT id,status,version FROM inventory.reservation WHERE organization_id=$1 AND id=$2 FOR UPDATE', [input.organizationId, input.reservationId]);
    const current = reservation.rows[0]; if (current === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404); if (current.version !== input.expectedVersion) throw reservationVersionConflict(current.id, current.version); if (current.status !== 'ACTIVE') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'INVENTORY_RESERVATION', resourceId: input.reservationId, currentState: current.status });
    const lines = await client.query<{ sku_id: string; location_id: string; quantity: string; released_quantity: string; consumed_quantity: string; unit: string }>('SELECT sku_id,location_id,quantity::text,released_quantity::text,consumed_quantity::text,unit FROM inventory.reservation_line WHERE organization_id=$1 AND reservation_id=$2 ORDER BY location_id,sku_id,id', [input.organizationId, input.reservationId]);
    const lockLines = lines.rows.map((line) => ({ skuId: line.sku_id, locationId: line.location_id, quantity: line.quantity, unit: line.unit }));
    await this.lockBalances(client, input.organizationId, lockLines);
    const operationId = randomUUID();
    await client.query('INSERT INTO inventory.operation (id,organization_id,operation_type,actor_user_id) VALUES ($1,$2,\'RELEASE\',$3)', [operationId, input.organizationId, input.actorUserId]);
    for (const line of lines.rows) {
      const remaining = addInventoryQuantities(addInventoryQuantities(line.quantity, `-${line.released_quantity}`), `-${line.consumed_quantity}`);
      if (compareInventoryQuantities(remaining, '0') <= 0) continue;
      await this.applyBalance(client, input.organizationId, { skuId: line.sku_id, locationId: line.location_id, quantity: remaining, unit: line.unit }, `-${remaining}`, false, true, false, false, undefined, false, userCommandActor(input.actorUserId));
      await this.insertMovement(client, { organizationId: input.organizationId, operationId, reservationId: input.reservationId, line: { skuId: line.sku_id, locationId: line.location_id, quantity: remaining, unit: line.unit }, quantity: `-${remaining}`, movementType: 'RELEASE' });
    }
    await client.query('UPDATE inventory.reservation_line SET released_quantity=quantity-consumed_quantity WHERE organization_id=$1 AND reservation_id=$2', [input.organizationId, input.reservationId]);
    await client.query('UPDATE inventory.reservation SET status=\'RELEASED\',version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$3', [input.organizationId, input.reservationId, current.version]);
    await audit(client, input.organizationId, input.actorUserId, 'inventory.reservation.released', input.reservationId, input.requestId, {});
    await outbox(client, input.organizationId, input.reservationId, 'inventory.reservation.released', { reservationId: input.reservationId, operationId, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await this.findOperationWithClient(client, input.organizationId, operationId); if (result === undefined) throw new Error('Release operation missing.'); return result;
  }

  async createObservation(client: PoolClient, input: { organizationId: string; actorUserId: string; requestId: string; skuId: string; locationId: string; observedQuantity: string; unit: string; }): Promise<InventoryObservationRecord> {
    const id = randomUUID(); const observedQuantity = normalizeInventoryQuantity(input.observedQuantity);
    const sku = (await client.query<{ status: string; standardization_mode: string | null; unit: string }>('SELECT status,standardization_mode,unit FROM catalog.sku WHERE organization_id=$1 AND id=$2 FOR SHARE', [input.organizationId, input.skuId])).rows[0];
    if (sku === undefined || sku.status !== 'ACTIVE') throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (sku.standardization_mode !== 'STRICT') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'ORGANIZATION', resourceId: input.organizationId, currentState: 'V1_OBSERVATION_UNSUPPORTED' });
    if (sku.unit !== input.unit) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
    const balance = await client.query<{ reserved: string }>('SELECT reserved::text FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [input.organizationId, input.skuId, input.locationId]);
    const reserved = balance.rows[0]?.reserved ?? '0.000000';
    if (compareInventoryQuantities(observedQuantity, reserved) < 0) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
    await client.query('INSERT INTO inventory.observation (id,organization_id,sku_id,location_id,on_hand,reserved,unit,source) VALUES ($1,$2,$3,$4,$5::numeric,$6::numeric,$7,\'COUNT\')', [id, input.organizationId, input.skuId, input.locationId, observedQuantity, reserved, input.unit]);
    await audit(client, input.organizationId, input.actorUserId, 'inventory.observation.created', id, input.requestId, {});
    await outbox(client, input.organizationId, id, 'inventory.observation.created', { observationId: id, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await client.query<ObservationRow>('SELECT id,organization_id,created_at,sku_id,location_id,observed_at,on_hand::text,reserved::text,unit,source,note FROM inventory.observation WHERE id=$1', [id]);
    const row = result.rows[0]; if (row === undefined) throw new Error('Inventory observation insert returned no row.'); return mapObservation(row);
  }

  async createSimpleObservation(client: PoolClient, input: InventoryV2ObservationInput): Promise<InventoryObservationRecord> {
    const sku = (await client.query<{ unit: string; status: string; standardization_mode: string | null }>('SELECT status,standardization_mode,unit FROM catalog.sku WHERE organization_id=$1 AND id=$2 FOR SHARE', [input.organizationId, input.skuId])).rows[0];
    if (sku === undefined || sku.status !== 'ACTIVE') throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (sku.standardization_mode === 'NONE') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'SKU', resourceId: input.skuId, currentState: 'NONE' });
    if (sku.standardization_mode !== 'SIMPLE') throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'SKU', resourceId: input.skuId, currentState: sku.standardization_mode ?? 'UNCLASSIFIED' });
    const location = (await client.query<{ id: string }>(`INSERT INTO inventory.location (id,organization_id,code,name) VALUES ($1,$2,'DEFAULT','Default location') ON CONFLICT (organization_id,code) DO UPDATE SET updated_at=clock_timestamp() RETURNING id`, [randomUUID(), input.organizationId])).rows[0];
    if (location === undefined) throw new Error('Default inventory location was not created.');
    const id = randomUUID();
    await client.query('INSERT INTO inventory.observation (id,organization_id,sku_id,location_id,on_hand,reserved,unit,source,note,observed_at,actor_user_id,metadata) VALUES ($1,$2,$3,$4,0,0,$5,\'INTEGRATION\',$6,$7::timestamptz,$8,$9::jsonb)', [id, input.organizationId, input.skuId, location.id, sku.unit, input.note.trim(), input.observedAt, input.actorUserId, JSON.stringify({ availabilityStatus: input.availabilityStatus })]);
    await audit(client, input.organizationId, input.actorUserId, 'inventory.observation.created', id, input.requestId, { availabilityStatus: input.availabilityStatus });
    await outbox(client, input.organizationId, id, 'inventory.observation.created', { observationId: id, requestId: input.requestId }, userCommandActor(input.actorUserId));
    const result = await client.query<ObservationRow>('SELECT id,organization_id,created_at,sku_id,location_id,observed_at,on_hand::text,reserved::text,unit,source,note FROM inventory.observation WHERE organization_id=$1 AND id=$2', [input.organizationId, id]);
    const row = result.rows[0]; if (row === undefined) throw new Error('Simple inventory observation insert returned no row.'); return mapObservation(row);
  }

  private async lockBalances(client: PoolClient, organizationId: string, lines: readonly InventoryLine[]): Promise<void> {
    const sorted = [...lines].sort((left, right) => `${left.locationId}:${left.skuId}`.localeCompare(`${right.locationId}:${right.skuId}`));
    for (const line of sorted) {
      const sku = await client.query<{ unit: string; status: string; standardization_mode: string | null }>('SELECT unit,status,standardization_mode FROM catalog.sku WHERE organization_id=$1 AND id=$2', [organizationId, line.skuId]);
      const skuRow = sku.rows[0];
      if (skuRow === undefined || skuRow.status !== 'ACTIVE') throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      if (skuRow.standardization_mode !== null && skuRow.standardization_mode !== 'STRICT') throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
      if (skuRow.unit !== line.unit) throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 409);
      await client.query('INSERT INTO inventory.balance (id,organization_id,sku_id,location_id,unit) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (organization_id,sku_id,location_id) DO NOTHING', [randomUUID(), organizationId, line.skuId, line.locationId, line.unit]);
    }
    for (const line of sorted) await client.query('SELECT id FROM inventory.balance WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3 FOR UPDATE', [organizationId, line.skuId, line.locationId]);
  }

  private async applyBalance(client: PoolClient, organizationId: string, line: InventoryLine, delta: string, issue: boolean, reserve = false, reversal = false, nonReservation = false, reversalResourceId?: string, v2 = false, actor?: CommandActor): Promise<void> {
    const current = await client.query<{ id: string; on_hand: string; reserved: string; below_threshold: boolean; low_stock_threshold: string }>('SELECT b.id,b.on_hand::text,b.reserved::text,b.below_threshold,s.low_stock_threshold::text FROM inventory.balance b JOIN catalog.sku s ON s.organization_id=b.organization_id AND s.id=b.sku_id WHERE b.organization_id=$1 AND b.sku_id=$2 AND b.location_id=$3 FOR UPDATE', [organizationId, line.skuId, line.locationId]);
    const row = current.rows[0]; if (row === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    const newOnHand = reserve ? row.on_hand : addInventoryQuantities(row.on_hand, delta);
    const newReserved = reserve ? addInventoryQuantities(row.reserved, delta) : row.reserved;
    const available = addInventoryQuantities(newOnHand, `-${newReserved}`);
    const violatesInvariant = compareInventoryQuantities(newOnHand, '0') < 0 || compareInventoryQuantities(newReserved, '0') < 0 || compareInventoryQuantities(available, '0') < 0 || (issue && compareInventoryQuantities(available, '0') < 0);
    if (violatesInvariant) {
      if (reversal) throw new DomainProblemError('REVERSAL_WOULD_VIOLATE_INVARIANT', 409, { violations: [{ skuId: line.skuId, locationId: line.locationId, onHand: newOnHand, reserved: newReserved, delta, unit: line.unit }], ...(v2 ? { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: reversalResourceId ?? line.skuId, currentState: 'REVERSAL_WOULD_VIOLATE_INVARIANT' } : {}) });
      if (nonReservation) throw new DomainProblemError('STATE_CONFLICT', 409, { resourceType: 'SKU', resourceId: line.skuId, currentState: 'INSUFFICIENT_AVAILABLE' });
      throw new DomainProblemError('INVENTORY_INSUFFICIENT', 409, { kind: 'INVENTORY_INSUFFICIENT', shortages: [{ kind: 'RESERVATION_COMMAND', skuId: line.skuId, locationId: line.locationId, reservationLineId: randomUUID(), requested: line.quantity, available: available.startsWith('-') ? '0.000000' : available, unit: line.unit }] });
    }
    const oldAvailable = addInventoryQuantities(row.on_hand, `-${row.reserved}`);
    const oldBelowThreshold = row.below_threshold || compareInventoryQuantities(oldAvailable, row.low_stock_threshold) < 0;
    const newBelowThreshold = compareInventoryQuantities(available, row.low_stock_threshold) < 0;
    await client.query('UPDATE inventory.balance SET on_hand=$4::numeric,reserved=$5::numeric,below_threshold=$6,version=version+1,updated_at=clock_timestamp() WHERE organization_id=$1 AND sku_id=$2 AND location_id=$3', [organizationId, line.skuId, line.locationId, newOnHand, newReserved, newBelowThreshold]);
    if (oldBelowThreshold !== newBelowThreshold) await outbox(client, organizationId, row.id, newBelowThreshold ? 'InventoryLowStockCrossed' : 'InventoryLowStockRecovered', { balanceId: row.id, skuId: line.skuId, locationId: line.locationId, available, threshold: row.low_stock_threshold, state: newBelowThreshold ? 'BELOW_THRESHOLD' : 'ABOVE_OR_EQUAL_THRESHOLD' }, actor);
  }

  private async insertMovement(client: PoolClient, input: { organizationId: string; operationId: string; reservationId?: string; reservationLineId?: string; line: InventoryLine; quantity: string; movementType: InventoryMovementRecord['movementType']; onHandDelta?: string; reservedDelta?: string }): Promise<void> {
    const onHandDelta = input.onHandDelta ?? (input.movementType === 'RECEIPT' || input.movementType === 'ADJUSTMENT' || input.movementType === 'ISSUE' ? input.quantity : '0.000000');
    const reservedDelta = input.reservedDelta ?? (input.movementType === 'RESERVATION' || input.movementType === 'RELEASE' || input.movementType === 'EXPIRY_RELEASE' ? input.quantity : '0.000000');
    await client.query('INSERT INTO inventory.movement (id,organization_id,sku_id,location_id,operation_id,reservation_id,reservation_line_id,movement_type,quantity,on_hand_delta,reserved_delta,unit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric,$10::numeric,$11::numeric,$12)', [randomUUID(), input.organizationId, input.line.skuId, input.line.locationId, input.operationId, input.reservationId ?? null, input.reservationLineId ?? null, input.movementType, input.quantity, onHandDelta, reservedDelta, input.line.unit]);
  }

  private async findOperationWithClient(client: PoolClient, organizationId: string, id: string): Promise<InventoryOperationRecord | undefined> {
    const result = await client.query<{ id: string; organization_id: string; version: number; created_at: Date; updated_at: Date; operation_type: InventoryOperationRecord['operationType']; status: InventoryOperationRecord['status'] }>('SELECT id,organization_id,version,created_at,updated_at,operation_type,status FROM inventory.operation WHERE organization_id=$1 AND id=$2', [organizationId, id]);
    const row = result.rows[0]; if (row === undefined) return undefined;
    const lines = await client.query<{ sku_id: string; location_id: string; quantity: string; unit: string; movement_type: InventoryMovementRecord['movementType'] }>('SELECT sku_id,location_id,quantity::text,unit,movement_type FROM inventory.movement WHERE organization_id=$1 AND operation_id=$2 ORDER BY location_id,sku_id,id', [organizationId, id]);
    const reversal = await client.query<{ reversal_operation_id: string }>('SELECT reversal_operation_id FROM inventory.operation_reversal WHERE organization_id=$1 AND operation_id=$2', [organizationId, id]);
    const reversalOperationId = reversal.rows[0]?.reversal_operation_id;
    return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), operationType: row.operation_type, status: row.status, ...(reversalOperationId === undefined ? {} : { reversalOperationId, reversalHref: `/api/v1/inventory/operations/${reversalOperationId}` }), lines: lines.rows.map((line) => ({ skuId: line.sku_id, locationId: line.location_id, quantity: line.quantity, unit: line.unit, movementType: line.movement_type })) };
  }

  private async findReservationWithClient(client: PoolClient, organizationId: string, id: string): Promise<InventoryReservationRecord | undefined> {
    const result = await client.query<ReservationRow>(`SELECT r.id,r.organization_id,r.version,r.created_at,r.updated_at,rl.sku_id,rl.quantity::text,rl.unit,r.status FROM inventory.reservation r JOIN LATERAL (SELECT sku_id,quantity,unit FROM inventory.reservation_line WHERE organization_id=r.organization_id AND reservation_id=r.id ORDER BY id LIMIT 1) rl ON true WHERE r.organization_id=$1 AND r.id=$2`, [organizationId, id]);
    const row = result.rows[0]; return row === undefined ? undefined : mapReservation(row);
  }

  private listQuery(filters: InventoryFilters, kind: 'balance' | 'movement' | 'reservation' | 'observation'): { sort: string; sortColumn: 'updated_at' | 'created_at' | 'observed_at'; descending: boolean; cursor: ReturnType<typeof parseCursor>; size: number; values: unknown[]; conditions: string[] } {
    const sort = parseSort(filters.sort); const descending = sort.startsWith('-'); const sortColumn = kind === 'balance' || kind === 'reservation' ? (sort.includes('createdAt') ? 'created_at' : 'updated_at') : kind === 'observation' ? 'observed_at' : 'created_at'; const organizationId = this.requireOrganization(filters); const cursor = parseCursor(filters.after, sort, filtersForCursor(filters));
    const alias = kind === 'balance' ? 'b' : kind === 'movement' ? 'm' : kind === 'reservation' ? 'r' : 'o';
    return { sort, sortColumn, descending, cursor, size: parsePageSize(filters.size), values: [organizationId], conditions: [`${alias}.organization_id = $1`] };
  }

  private requireOrganization(filters: InventoryFilters): string { if (typeof filters.organizationId !== 'string' || filters.organizationId.length === 0) throw new Error('Missing organization id.'); return filters.organizationId; }
}

function filtersForCursor(filters: InventoryFilters): Record<string, unknown> { return { organizationId: filters.organizationId ?? null, statuses: filters.statuses ?? [], skuIds: filters.skuIds ?? [], locationIds: filters.locationIds ?? [] }; }
function mapBalance(row: BalanceRow): InventoryBalanceRecord { const available = addInventoryQuantities(row.on_hand, `-${row.reserved}`); return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), skuId: row.sku_id, locationId: row.location_id, onHand: row.on_hand, reserved: row.reserved, available, unit: row.unit, belowThreshold: row.below_threshold || compareInventoryQuantities(available, row.low_stock_threshold) < 0 }; }
function mapMovement(row: MovementRow): InventoryMovementRecord { return { id: row.id, organizationId: row.organization_id, version: 1, createdAt: row.created_at.toISOString(), updatedAt: row.created_at.toISOString(), skuId: row.sku_id, locationId: row.location_id, quantity: row.quantity, unit: row.unit, movementType: row.movement_type, operationId: row.operation_id, occurredAt: row.occurred_at.toISOString() }; }
function mapReservation(row: ReservationRow): InventoryReservationRecord { return { id: row.id, organizationId: row.organization_id, version: Number(row.version), createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), skuId: row.sku_id, quantity: row.quantity, unit: row.unit, status: row.status }; }
function mapObservation(row: ObservationRow): InventoryObservationRecord { return { id: row.id, organizationId: row.organization_id, version: 1, createdAt: row.created_at.toISOString(), updatedAt: row.created_at.toISOString(), skuId: row.sku_id, locationId: row.location_id, observedAt: row.observed_at.toISOString(), onHand: row.on_hand, reserved: row.reserved, available: addInventoryQuantities(row.on_hand, `-${row.reserved}`), unit: row.unit, source: row.source, ...(row.note === null ? {} : { note: row.note }) }; }
function operationVersionConflict(operationId: string, version: number): DomainProblemError { return new DomainProblemError('VERSION_CONFLICT', 409, { currentVersion: version, currentEtag: `"v${version}"`, resourceHref: `/api/v1/inventory/operations/${operationId}` }); }
function reservationVersionConflict(reservationId: string, version: number): DomainProblemError { return new DomainProblemError('VERSION_CONFLICT', 409, { currentVersion: version, currentEtag: `"v${version}"`, resourceHref: `/api/v1/inventory/reservations/${reservationId}` }); }
function reversalNotAllowed(operationId: string, operationType: string, currentStatus: string, v2 = false): DomainProblemError { return new DomainProblemError('REVERSAL_NOT_ALLOWED', 409, { operationId, operationType, currentStatus, ...(v2 ? { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: currentStatus } : {}) }); }
function reservationLinkedReversalUnavailable(operationId: string, operationType: string, currentStatus: string, v2: boolean): DomainProblemError { return v2 ? new DomainProblemError('STATE_CONFLICT', 409, { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: operationId, currentState: 'RESERVATION_LINKED_REVERSAL_UNAVAILABLE' }) : reversalNotAllowed(operationId, operationType, currentStatus); }
async function audit(client: PoolClient, organizationId: string, actorInput: CommandActor | string, action: string, resourceId: string, requestId: string, after: Record<string, unknown>): Promise<void> {
  const actor = actorPersistence(typeof actorInput === 'string' ? userCommandActor(actorInput) : actorInput);
  await client.query('INSERT INTO audit.audit_event (id,organization_id,actor_kind,actor_user_id,actor_service_principal_id,action,resource_type,resource_id,outcome,request_id,after_summary) VALUES ($1,$2,$3,$4,$5,$6,\'INVENTORY\',$7,\'SUCCEEDED\',$8,$9::jsonb)', [randomUUID(), organizationId, actor.actorKind, actor.actorUserId, actor.actorServicePrincipalId, action, resourceId, requestId, JSON.stringify(after)]);
}
async function outbox(client: PoolClient, organizationId: string, aggregateId: string, eventType: string, payload: Record<string, unknown>, actorInput?: CommandActor | string): Promise<void> {
  const actor = actorInput === undefined ? undefined : actorPersistence(typeof actorInput === 'string' ? userCommandActor(actorInput) : actorInput);
  const enrichedPayload = actor === undefined || payload.actor !== undefined ? payload : { ...payload, actor: actor.outboxActor };
  await client.query('INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,\'INVENTORY\',$3,$4,$5::jsonb)', [randomUUID(), organizationId, aggregateId, eventType, JSON.stringify(enrichedPayload)]);
}
