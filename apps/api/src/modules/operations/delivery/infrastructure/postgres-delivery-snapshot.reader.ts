import type { PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError, internalError } from '../../../../common/http/domain-error.js';
import { isRetryableTransactionError } from '../../../../common/transaction-retry.js';
import { isPostgresTimeoutError } from '../../../integration/idempotency/postgres-idempotency-repository.js';
import { Delivery } from '../domain/delivery.js';
import type {
  DeliveryEvent,
  DeliveryExceptionSnapshot,
  DeliveryMilestoneSnapshot,
  DeliverySnapshot,
} from '../domain/delivery.js';
import type { DeliverySnapshotReader } from '../application/delivery.ports.js';

const PROFILE = 'JOYHO40_DELIVERY_FACT_V1';
const MILESTONE_CODES = ['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED'] as const;
const EVENT_TYPES = ['DELIVERY_STARTED', 'DELIVERY_MILESTONE_COMPLETED'] as const;
const DELIVERY_STATUSES = ['PLANNED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATABASE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{6})Z$/;
const JSON_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;
const SAFE_VERSION_MAX = 9007199254740990n;

type Row = QueryResultRow;

interface DeliveryRow extends Row {
  readonly id: unknown;
  readonly organization_id: unknown;
  readonly order_id: unknown;
  readonly owner_user_id: unknown;
  readonly owner_group_id: unknown;
  readonly status: unknown;
  readonly current_milestone: unknown;
  readonly version: unknown;
}

interface MilestoneRow extends Row {
  readonly id: unknown;
  readonly organization_id: unknown;
  readonly delivery_id: unknown;
  readonly code: unknown;
  readonly sequence_no: unknown;
  readonly status: unknown;
  readonly planned_at: unknown;
  readonly actual_at: unknown;
  readonly location: unknown;
  readonly note: unknown;
}

interface ExceptionRow extends Row {
  readonly id: unknown;
  readonly organization_id: unknown;
  readonly delivery_id: unknown;
  readonly category: unknown;
  readonly severity: unknown;
  readonly summary: unknown;
  readonly status: unknown;
  readonly resolution: unknown;
}

interface EventRow extends Row {
  readonly id: unknown;
  readonly organization_id: unknown;
  readonly delivery_id: unknown;
  readonly event_type: unknown;
  readonly source_event_id: unknown;
  readonly created_at: unknown;
  readonly payload: unknown;
  readonly source_event_type: unknown;
  readonly source_aggregate_type: unknown;
  readonly source_aggregate_id: unknown;
}

export class PostgresDeliverySnapshotReader implements DeliverySnapshotReader {
  constructor(private readonly client: PoolClient) {
    if (client === null || typeof client !== 'object' || typeof client.query !== 'function') throw internalError();
  }

  async load(organizationId: string, deliveryId: string): Promise<DeliverySnapshot | undefined> {
    try {
      const headerResult = await this.client.query<DeliveryRow>(`
        SELECT id::text AS id,
               organization_id::text AS organization_id,
               order_id::text AS order_id,
               owner_user_id::text AS owner_user_id,
               owner_group_id::text AS owner_group_id,
               status,
               current_milestone,
               version::text AS version
          FROM operations.delivery
         WHERE organization_id = $1::uuid AND id = $2::uuid
         FOR UPDATE`, [organizationId, deliveryId]);
      const row = headerResult.rows[0];
      if (row === undefined) return undefined;
      const header = decodeHeader(row, organizationId, deliveryId);

      const milestoneResult = await this.client.query<MilestoneRow>(`
        SELECT id::text AS id,
               organization_id::text AS organization_id,
               delivery_id::text AS delivery_id,
               code,
               sequence_no,
               status,
               to_char(planned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS planned_at,
               to_char(actual_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS actual_at,
               location,
               note
          FROM operations.delivery_milestone
         WHERE organization_id = $1::uuid AND delivery_id = $2::uuid
         ORDER BY sequence_no ASC, id ASC`, [organizationId, deliveryId]);
      const milestones = milestoneResult.rows.map((milestone) => decodeMilestone(milestone, organizationId, deliveryId));

      const exceptionResult = await this.client.query<ExceptionRow>(`
        SELECT id::text AS id,
               organization_id::text AS organization_id,
               delivery_id::text AS delivery_id,
               category,
               severity,
               summary,
               status,
               resolution
          FROM operations.delivery_exception
         WHERE organization_id = $1::uuid AND delivery_id = $2::uuid
         ORDER BY id ASC`, [organizationId, deliveryId]);
      const exceptions = exceptionResult.rows.map((exception) => decodeException(exception, organizationId, deliveryId));

      const eventResult = await this.client.query<EventRow>(`
        SELECT de.id::text AS id,
               de.organization_id::text AS organization_id,
               de.delivery_id::text AS delivery_id,
               de.event_type,
               de.source_event_id::text AS source_event_id,
               to_char(de.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
               de.payload,
               source.event_type AS source_event_type,
               source.aggregate_type AS source_aggregate_type,
               source.aggregate_id::text AS source_aggregate_id
          FROM operations.delivery_event de
          LEFT JOIN integration.outbox_event source
            ON source.organization_id=de.organization_id AND source.id=de.source_event_id
         WHERE de.organization_id = $1::uuid AND de.delivery_id = $2::uuid
         ORDER BY de.created_at ASC, de.id ASC`, [organizationId, deliveryId]);

      const { fob, events } = decodeEvents(eventResult.rows, header, organizationId, deliveryId);
      validateFobMilestoneConsistency(fob, milestones);
      const snapshot: DeliverySnapshot = {
        ...header,
        fob,
        milestones,
        exceptions,
        events,
      };
      // Keep the existing aggregate as the single source of domain shape/state validation.
      Delivery.fromSnapshot(snapshot);
      return snapshot;
    } catch (error) {
      if (error instanceof DomainProblemError) throw error;
      if (isRetryableTransactionError(error) || isPostgresTimeoutError(error)) throw error;
      throw internalError();
    }
  }
}

function decodeHeader(row: DeliveryRow, organizationId: string, deliveryId: string): Omit<DeliverySnapshot, 'fob' | 'milestones' | 'exceptions' | 'events'> {
  const id = uuid(row.id);
  const organization = uuid(row.organization_id);
  const orderId = uuid(row.order_id);
  if (id !== deliveryId || organization !== organizationId) throw internalError();
  const ownerUserId = nullableUuid(row.owner_user_id);
  const ownerGroupId = nullableUuid(row.owner_group_id);
  const status = oneOf(row.status, DELIVERY_STATUSES);
  const currentMilestone = oneOf(row.current_milestone, MILESTONE_CODES);
  const version = safeVersion(row.version);
  return {
    id,
    organizationId: organization,
    orderId,
    ownerUserId,
    ownerGroupId,
    status,
    currentMilestone,
    version,
  };
}

function decodeMilestone(row: MilestoneRow, organizationId: string, deliveryId: string): DeliveryMilestoneSnapshot {
  if (uuid(row.organization_id) !== organizationId || uuid(row.delivery_id) !== deliveryId) throw internalError();
  const code = oneOf(row.code, MILESTONE_CODES);
  const sequence = integer(row.sequence_no);
  if (sequence !== MILESTONE_CODES.indexOf(code) + 1) throw internalError();
  const status = oneOf(row.status, ['PENDING', 'COMPLETED', 'SKIPPED'] as const);
  return {
    code,
    sequence,
    status,
    plannedAt: databaseTime(row.planned_at),
    actualAt: databaseTime(row.actual_at),
    location: nullableString(row.location),
    note: nullableString(row.note),
  };
}

function decodeException(row: ExceptionRow, organizationId: string, deliveryId: string): DeliveryExceptionSnapshot {
  if (uuid(row.organization_id) !== organizationId || uuid(row.delivery_id) !== deliveryId) throw internalError();
  const severity = oneOf(row.severity, ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const);
  const status = oneOf(row.status, ['OPEN', 'RESOLVED'] as const);
  return {
    id: uuid(row.id),
    category: nonEmptyString(row.category),
    severity,
    summary: nonEmptyString(row.summary),
    status,
    resolution: nullableString(row.resolution),
  };
}

function decodeEvents(rows: readonly EventRow[], header: Omit<DeliverySnapshot, 'fob' | 'milestones' | 'exceptions' | 'events'>, organizationId: string, deliveryId: string): { readonly fob: DeliverySnapshot['fob']; readonly events: readonly DeliveryEvent[] } {
  let fob: DeliverySnapshot['fob'] = null;
  let captureCount = 0;
  const events: Array<{ readonly id: string; readonly event: DeliveryEvent }> = [];

  for (const row of rows) {
    if (uuid(row.organization_id) !== organizationId || uuid(row.delivery_id) !== deliveryId || uuid(row.id) === '') throw internalError();
    if (!validDatabaseTime(row.created_at)) throw internalError();
    const payload = record(row.payload);
    const common = decodePayloadCommon(payload, header, deliveryId);
    const eventType = stringValue(row.event_type);
    if (common.kind === 'FOB_CAPTURE') {
      if (eventType !== 'DELIVERY_FOB_CAPTURED' || captureCount > 0) throw internalError();
      captureCount += 1;
      const source = exactRecord(common.payload.source, ['owner', 'sourceKind', 'sourceId', 'sourceVersion', 'sourceEventId']);
      const fobRecord = exactRecord(common.payload.fob, ['sourceId', 'completedAt', 'status']);
      const sourceId = nonEmptyString(source.sourceId);
      if (source.owner !== 'Orders' || source.sourceKind !== 'FOB_COMPLETION' || sourceId !== nonEmptyString(fobRecord.sourceId)) throw internalError();
      const sourceVersion = stringValue(source.sourceVersion);
      if (!/^[1-9][0-9]*$/.test(sourceVersion)) throw internalError();
      const sourceEventId = nullableUuid(source.sourceEventId);
      const rowSourceEventId = nullableUuid(row.source_event_id);
      if (sourceEventId !== rowSourceEventId) throw internalError();
      if (fobRecord.status !== 'COMPLETED') throw internalError();
      const completedAt = jsonTime(fobRecord.completedAt);
      fob = { sourceId, completedAt, status: 'COMPLETED' };
      continue;
    }
    if (eventType !== common.eventType || !EVENT_TYPES.includes(eventType as typeof EVENT_TYPES[number])) throw internalError();
    const event = decodeDomainEvent(common.payload.event, header, deliveryId);
    const sourceEventId = nullableUuid(row.source_event_id);
    if (sourceEventId === null) {
      if (row.source_event_type !== null || row.source_aggregate_type !== null || row.source_aggregate_id !== null) throw internalError();
    } else if (event.type !== 'DELIVERY_MILESTONE_COMPLETED' || event.milestone !== 'RECEIVED' || event.status !== 'COMPLETED'
      || row.source_event_type !== 'delivery.milestone.completed' || row.source_aggregate_type !== 'DELIVERY'
      || uuid(row.source_aggregate_id) !== deliveryId) {
      throw internalError();
    }
    events.push({ id: uuid(row.id), event });
  }

  if (captureCount !== 1 || fob === null) throw internalError();
  const sorted = events.sort((left, right) => left.event.version - right.event.version || left.id.localeCompare(right.id));
  const versions = new Set<number>();
  for (const item of sorted) {
    if (versions.has(item.event.version) || item.event.version > header.version) throw internalError();
    versions.add(item.event.version);
  }
  return { fob, events: sorted.map(({ event }) => event) };
}

function validateFobMilestoneConsistency(fob: DeliverySnapshot['fob'], milestones: readonly DeliveryMilestoneSnapshot[]): void {
  if (fob === null || milestones[0] === undefined || milestones[0].code !== 'FOB_COMPLETED' || milestones[0].actualAt === null) throw internalError();
  if (timestampMicros(fob.completedAt) !== timestampMicros(milestones[0].actualAt)) throw internalError();
}

function decodePayloadCommon(payload: Record<string, unknown>, header: Omit<DeliverySnapshot, 'fob' | 'milestones' | 'exceptions' | 'events'>, deliveryId: string): { readonly kind: 'FOB_CAPTURE' | 'DOMAIN_EVENT'; readonly eventType: string; readonly payload: Record<string, unknown> } {
  exactKeys(payload, ['profile', 'profileVersion', 'kind', 'organizationId', 'deliveryId', 'orderId', 'fob', 'source', 'event']);
  if (payload.profile !== PROFILE || payload.profileVersion !== 1 || payload.organizationId !== header.organizationId || payload.deliveryId !== deliveryId || payload.orderId !== header.orderId) throw internalError();
  if (payload.kind === 'FOB_CAPTURE') {
    if (payload.event !== undefined) throw internalError();
    return { kind: 'FOB_CAPTURE', eventType: 'DELIVERY_FOB_CAPTURED', payload };
  }
  if (payload.kind === 'DOMAIN_EVENT') {
    if (payload.fob !== undefined || payload.source !== undefined) throw internalError();
    const event = record(payload.event);
    return { kind: 'DOMAIN_EVENT', eventType: stringValue(event.type), payload };
  }
  throw internalError();
}

function decodeDomainEvent(value: unknown, header: Omit<DeliverySnapshot, 'fob' | 'milestones' | 'exceptions' | 'events'>, deliveryId: string): DeliveryEvent {
  const event = exactRecord(value, ['type', 'deliveryId', 'status', 'milestone', 'actualAt', 'version']);
  const type = oneOf(event.type, EVENT_TYPES);
  const eventDeliveryId = uuid(event.deliveryId);
  if (eventDeliveryId !== deliveryId) throw internalError();
  const status = oneOf(event.status, ['IN_PROGRESS', 'COMPLETED'] as const);
  const milestone = event.milestone === null ? null : oneOf(event.milestone, ['SHIPPED', 'ARRIVED_PORT', 'RECEIVED'] as const);
  if ((type === 'DELIVERY_STARTED' && (status !== 'IN_PROGRESS' || milestone !== null))
    || (type === 'DELIVERY_MILESTONE_COMPLETED' && (milestone === null || (milestone === 'RECEIVED' ? status !== 'COMPLETED' : status !== 'IN_PROGRESS')))) {
    throw internalError();
  }
  const version = safeEventVersion(event.version);
  if (version > header.version) throw internalError();
  return { type, deliveryId: eventDeliveryId, status, milestone, actualAt: jsonTime(event.actualAt), version };
}

function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> {
  const result = record(value);
  exactKeys(result, keys);
  return result;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const expected = new Set(keys);
  for (const key of Object.keys(value)) if (!expected.has(key)) throw internalError();
}

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw internalError();
  return value as Record<string, unknown>;
}

function uuid(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw internalError();
  return value;
}

function nullableUuid(value: unknown): string | null {
  if (value === null) return null;
  return uuid(value);
}

function stringValue(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) throw internalError();
  return value;
}

function nonEmptyString(value: unknown): string {
  const result = stringValue(value);
  if (result.trim() === '') throw internalError();
  return result;
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw internalError();
  return value;
}

function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw internalError();
  return value;
}

function oneOf<const T extends readonly string[]>(value: unknown, values: T): T[number] {
  if (typeof value !== 'string' || !values.includes(value)) throw internalError();
  return value as T[number];
}

function safeVersion(value: unknown): number {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) throw internalError();
  let parsed: bigint;
  try {
    parsed = BigInt(value);
  } catch {
    throw internalError();
  }
  if (parsed < 1n || parsed > SAFE_VERSION_MAX) throw internalError();
  return Number(parsed);
}

function safeEventVersion(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw internalError();
  return value;
}

function databaseTime(value: unknown): string | null {
  if (value === null) return null;
  if (!validDatabaseTime(value)) throw internalError();
  return value;
}

function validDatabaseTime(value: unknown): value is string {
  if (typeof value !== 'string') throw internalError();
  const match = DATABASE_TIME.exec(value);
  if (match === null || !validCalendarDateTime(match[1], match[2], match[3], match[4], match[5], match[6])) throw internalError();
  if (!Number.isFinite(Date.parse(value))) throw internalError();
  return true;
}

function jsonTime(value: unknown): string {
  if (typeof value !== 'string') throw internalError();
  const match = JSON_TIME.exec(value);
  if (match === null) throw internalError();
  if (!validCalendarDateTime(match[1], match[2], match[3], match[4], match[5], match[6])) throw internalError();
  const fraction = match[7] ?? '';
  if (fraction.length > 6 && /[1-9]/.test(fraction.slice(6))) throw internalError();
  const offset = match[8];
  if (offset === undefined) throw internalError();
  if (offset !== 'Z') {
    const hours = Number(offset.slice(1, 3));
    const minutes = Number(offset.slice(4, 6));
    if (hours > 23 || minutes > 59) throw internalError();
  }
  if (!Number.isFinite(Date.parse(value))) throw internalError();
  return value;
}

function timestampMicros(value: string): bigint {
  const match = JSON_TIME.exec(value);
  if (match === null) throw internalError();
  jsonTime(value);
  const epochMilliseconds = Date.parse(value);
  if (!Number.isFinite(epochMilliseconds)) throw internalError();
  const fraction = (match[7] ?? '').padEnd(6, '0').slice(0, 6);
  return BigInt(Math.floor(epochMilliseconds / 1000)) * 1_000_000n + BigInt(fraction);
}

function validCalendarDateTime(yearText: string | undefined, monthText: string | undefined, dayText: string | undefined, hourText: string | undefined, minuteText: string | undefined, secondText: string | undefined): boolean {
  if (yearText === undefined || monthText === undefined || dayText === undefined || hourText === undefined || minuteText === undefined || secondText === undefined) return false;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (!Number.isInteger(year) || year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const leap = year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day >= 1 && day <= (daysInMonth ?? 0);
}
