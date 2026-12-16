import { invalidDeliveryCursor } from './delivery-cursor-error.js';
import { createHash, createHmac } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { authorize, buildScopePredicate, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { FilesService } from '../../../files/application/files.service.js';
import type { DeliveryPageApi, DeliveryListQuery } from '../application/delivery-read.ports.js';
import type { DeliveryReadStore } from '../application/delivery-read.ports.js';
import { PostgresDeliveryReadStore } from './postgres-delivery-read.store.js';

interface ListRow extends QueryResultRow {
  id: string; organization_id: string; order_id: string; order_no: string;
  order_owner_user_id: string; order_business_group_id: string | null;
  owner_user_id: string | null; owner_label: string | null;
  owner_group_id: string | null; owner_group_label: string | null; owner_group_status: string | null;
  status: string; current_milestone: string | null; version: string | number;
  created_by: string; created_by_label: string; created_at: string;
  updated_by: string; updated_by_label: string; updated_at: string;
  planned_at: string | null;
}

interface MilestoneRow extends QueryResultRow {
  delivery_id: string; code: string; status: string; planned_at: string | null;
  actual_at: string | null; location: string | null; note: string | null;
}

interface ExceptionRow extends QueryResultRow {
  delivery_id: string; id: string; category: string; severity: string; summary: string;
  details: string | null; resolution: string | null; opened_at: string; resolved_at: string | null;
}

interface PageCursor { readonly value: string | null; readonly id: string; }
const DEFAULT_SORT = '-updatedAt,-id';
const SORTS = new Set([DEFAULT_SORT, 'updatedAt,id', 'plannedAt,id', '-plannedAt,-id', 'status,id']);
const STATUSES = new Set(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED', 'CANCELLED']);
const MILESTONES = new Set(['FOB_COMPLETED', 'SHIPPED', 'ARRIVED_PORT', 'RECEIVED']);
const SEVERITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const UTC_TEXT = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;

/** Delivery list read path. Every page and its dependent projections share one read-only snapshot. */
export class PostgresDeliveryListStore implements DeliveryReadStore {
  private readonly detail: PostgresDeliveryReadStore;
  constructor(private readonly pool: Pool, private readonly files: FilesService) {
    this.detail = new PostgresDeliveryReadStore(pool);
  }

  getDelivery(principal: AuthorizationPrincipal, deliveryId: string) {
    return this.detail.getDelivery(principal, deliveryId);
  }

  getOrderDelivery(principal: AuthorizationPrincipal, orderId: string) {
    return this.detail.getOrderDelivery(principal, orderId);
  }

  listDeliveryActivity(principal: AuthorizationPrincipal, deliveryId: string, query: { readonly after?: string; readonly size?: number; readonly sort?: string }) {
    return this.detail.listDeliveryActivity(principal, deliveryId, query);
  }

  async listDeliveries(principal: AuthorizationPrincipal, query: DeliveryListQuery): Promise<DeliveryPageApi> {
    const size = query.size ?? 20;
    const sort = query.sort ?? DEFAULT_SORT;
    validateQuery(query, size, sort);
    query = normalizeDeliveryListQuery(query);
    const scope = buildScopePredicate(principal, {
      organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id',
    }, 'DELIVERY');
    const binding = cursorBinding(principal, query, size, sort);
    const cursor = query.after === undefined ? undefined : decodeCursor(query.after, binding, sort);
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return emptyPage();
    const client = await this.pool.connect();
    let open = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      open = true;
      await client.query("SET LOCAL statement_timeout = '5s'");
      const values: unknown[] = [...scope.params];
      const conditions = [scope.sql];
      addArray(conditions, values, 'd.status', query.statuses);
      if (query.orderId !== undefined) {
        if (!canFilterOrder(principal)) conditions.push('1=0');
        else {
          const orderScope = buildScopePredicate(principal, { organizationColumn: 'o.organization_id', ownerColumn: 'o.owner_user_id', groupColumn: 'o.business_group_id' }, 'ORDER');
          const orderSql = rebaseParams(orderScope.sql, values.length);
          values.push(...orderScope.params, query.orderId);
          conditions.push(`EXISTS (SELECT 1 FROM orders.order_header o WHERE ${orderSql} AND o.id=$${values.length}::uuid AND o.id=d.order_id)`);
        }
      }
      if (query.ownerId !== undefined) {
        const userScope = principal.permissions.has('user.list') ? principal.scopes.get('USER') : undefined;
        if (canonicalUuid(query.ownerId) === canonicalUuid(principal.userId)) {
          values.push(query.ownerId);
          conditions.push(`d.owner_user_id=$${values.length}::uuid`);
        } else if (userScope?.resourceType !== 'USER' || userScope.scopeType === 'OWN') {
          conditions.push('1=0');
        } else if (userScope.scopeType === 'ALL_ORG') {
          values.push(query.ownerId);
          conditions.push(`d.owner_user_id=$${values.length}::uuid AND EXISTS (SELECT 1 FROM iam.user_account fu WHERE fu.organization_id=d.organization_id AND fu.id=d.owner_user_id AND fu.status='ACTIVE')`);
        } else {
          values.push(query.ownerId, [...userScope.groupIds]);
          const ownerParam = values.length - 1;
          conditions.push(`d.owner_user_id=$${ownerParam}::uuid AND EXISTS (SELECT 1 FROM iam.user_account fu JOIN org.membership fm ON fm.organization_id=fu.organization_id AND fm.user_id=fu.id WHERE fu.organization_id=d.organization_id AND fu.id=d.owner_user_id AND fu.status='ACTIVE' AND fm.status='ACTIVE' AND fm.valid_from<=CURRENT_TIMESTAMP AND (fm.valid_to IS NULL OR fm.valid_to>CURRENT_TIMESTAMP) AND fm.business_group_id=ANY($${values.length}::uuid[]))`);
        }
      }
      if (query.groupIds !== undefined) {
        const allowedGroups = visibleGroupFilter(principal, query.groupIds);
        if (allowedGroups.length === 0) conditions.push('1=0');
        else {
          values.push(allowedGroups);
          const groupFilterParam = values.length;
          const groupGrant = principal.scopes.get('ORGANIZATION')!;
          if (groupGrant.scopeType === 'GROUP_SET') {
            values.push([...groupGrant.groupIds]);
            conditions.push(`d.owner_group_id=ANY($${groupFilterParam}::uuid[]) AND EXISTS (SELECT 1 FROM org.business_group fg WHERE fg.organization_id=d.organization_id AND fg.id=d.owner_group_id AND fg.status='ACTIVE' AND fg.id=ANY($${values.length}::uuid[]))`);
          } else {
            conditions.push(`d.owner_group_id=ANY($${groupFilterParam}::uuid[]) AND EXISTS (SELECT 1 FROM org.business_group fg WHERE fg.organization_id=d.organization_id AND fg.id=d.owner_group_id AND fg.status='ACTIVE')`);
          }
        }
      }
      addArray(conditions, values, 'd.current_milestone', query.milestones);
      if (query.exceptionSeverities !== undefined) {
        values.push(query.exceptionSeverities);
        conditions.push(`EXISTS (SELECT 1 FROM operations.delivery_exception x WHERE x.organization_id=d.organization_id AND x.delivery_id=d.id AND x.status='OPEN' AND x.severity=ANY($${values.length}::text[]))`);
      }
      const planned = `CASE WHEN EXISTS (SELECT 1 FROM operations.delivery_milestone px WHERE px.organization_id=d.organization_id AND px.delivery_id=d.id AND px.status='PENDING') THEN (SELECT pm.planned_at FROM operations.delivery_milestone pm WHERE pm.organization_id=d.organization_id AND pm.delivery_id=d.id AND pm.status='PENDING' ORDER BY pm.sequence_no,pm.id LIMIT 1) ELSE (SELECT cm.planned_at FROM operations.delivery_milestone cm WHERE cm.organization_id=d.organization_id AND cm.delivery_id=d.id AND cm.code=d.current_milestone LIMIT 1) END`;
      if (query.plannedFrom !== undefined) { values.push(query.plannedFrom); conditions.push(`${planned} >= $${values.length}::timestamptz`); }
      if (query.plannedTo !== undefined) { values.push(query.plannedTo); conditions.push(`${planned} < $${values.length}::timestamptz`); }
      const orderBy = sort === DEFAULT_SORT ? 'd.updated_at DESC,d.id DESC'
        : sort === 'updatedAt,id' ? 'd.updated_at ASC,d.id ASC'
          : sort === 'status,id' ? 'd.status ASC,d.id ASC'
            : `planned_at ${sort.startsWith('-') ? 'DESC' : 'ASC'} NULLS LAST,d.id ${sort.startsWith('-') ? 'DESC' : 'ASC'}`;
      if (cursor !== undefined) appendCursor(conditions, values, sort, cursor, planned);
      values.push(size + 1);
      const pageResult = await client.query<ListRow>(
        `SELECT d.id::text AS id,d.organization_id::text AS organization_id,d.order_id::text AS order_id,
                o.order_no,o.owner_user_id::text AS order_owner_user_id,o.business_group_id::text AS order_business_group_id,
                d.owner_user_id::text AS owner_user_id,owner.display_name AS owner_label,
                d.owner_group_id::text AS owner_group_id,g.name AS owner_group_label,g.status AS owner_group_status,
                d.status,d.current_milestone,d.version::text AS version,
                d.created_by::text AS created_by,creator.display_name AS created_by_label,
                to_char(d.created_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS created_at,
                d.updated_by::text AS updated_by,updater.display_name AS updated_by_label,
                to_char(d.updated_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS updated_at,
                to_char(${planned} AT TIME ZONE 'UTC','${UTC_TEXT}') AS planned_at
           FROM operations.delivery d
           JOIN orders.order_header o ON o.organization_id=d.organization_id AND o.id=d.order_id
           LEFT JOIN iam.user_account owner ON owner.organization_id=d.organization_id AND owner.id=d.owner_user_id
           LEFT JOIN org.business_group g ON g.organization_id=d.organization_id AND g.id=d.owner_group_id
           JOIN iam.user_account creator ON creator.organization_id=d.organization_id AND creator.id=d.created_by
           JOIN iam.user_account updater ON updater.organization_id=d.organization_id AND updater.id=d.updated_by
          WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy} LIMIT $${values.length}`,
        values,
      );
      const rows = pageResult.rows.slice(0, size);
      const ids = rows.map(({ id }) => id);
      const milestones = ids.length === 0 ? [] : (await client.query<MilestoneRow>(
        `SELECT delivery_id::text AS delivery_id,code,status,
                CASE WHEN planned_at IS NULL THEN NULL ELSE to_char(planned_at AT TIME ZONE 'UTC','${UTC_TEXT}') END AS planned_at,
                CASE WHEN actual_at IS NULL THEN NULL ELSE to_char(actual_at AT TIME ZONE 'UTC','${UTC_TEXT}') END AS actual_at,
                location,note FROM operations.delivery_milestone
         WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[]) ORDER BY delivery_id,sequence_no,id`,
        [principal.organizationId, ids],
      )).rows;
      const exceptions = ids.length === 0 ? [] : (await client.query<ExceptionRow>(
        `SELECT delivery_id::text AS delivery_id,id::text AS id,category,severity,summary,details,resolution,
                to_char(reported_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS opened_at,
                CASE WHEN resolved_at IS NULL THEN NULL ELSE to_char(resolved_at AT TIME ZONE 'UTC','${UTC_TEXT}') END AS resolved_at
           FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=ANY($2::uuid[]) AND status='OPEN'
          ORDER BY delivery_id,reported_at,id`,
        [principal.organizationId, ids],
      )).rows;
      const evidence = await this.files.listDeliveryEvidence(client, principal, rows.map(({ id, owner_user_id, owner_group_id }) => ({ id, ownerUserId: owner_user_id, ownerGroupId: owner_group_id })));
      const userIds = [...new Set(rows.flatMap((row) => [row.owner_user_id, row.created_by, row.updated_by]).filter((id): id is string => id !== null))];
      const visible = await visibleUserIds(client, principal, userIds);
      const data = rows.map((row) => project(row, milestones.filter((item) => item.delivery_id === row.id), exceptions.filter((item) => item.delivery_id === row.id), evidence.get(row.id) ?? [], visible, principal));
      const hasNext = pageResult.rows.length > size;
      const last = rows.at(-1);
      const nextCursor = hasNext && last !== undefined ? encodeCursor(binding, sort, sortValue(last, sort), last.id) : null;
      await client.query('COMMIT');
      open = false;
      return { data, page: { hasNext, nextCursor } } as DeliveryPageApi;
    } catch (error) {
      if (open) await client.query('ROLLBACK').catch(() => undefined);
      if (error instanceof DomainProblemError) throw error;
      throw new DomainProblemError('INTERNAL_ERROR', 500);
    } finally {
      client.release();
    }
  }
}

function project(row: ListRow, milestones: readonly MilestoneRow[], exceptions: readonly ExceptionRow[], evidence: readonly Record<string, unknown>[], visibleUsers: ReadonlySet<string>, principal: AuthorizationPrincipal): Record<string, unknown> {
  if (milestones.length !== 4 || row.current_milestone === null || exceptions.length > 100 || evidence.length > 100 || !Number.isSafeInteger(Number(row.version)) || Number(row.version) < 1) throw new DomainProblemError('INTERNAL_ERROR', 500);
  if (row.order_no.trim() === '' || row.order_no.length > 256) throw new DomainProblemError('INTERNAL_ERROR', 500);
  if (exceptions.some((item) => !SEVERITIES.has(item.severity) || !['DELAY', 'DAMAGE', 'CUSTOMS', 'DOCUMENTATION', 'CARRIER', 'OTHER'].includes(item.category) || item.summary.trim() === '' || item.summary.length > 256 || (item.details !== null && item.details.length > 4096) || (item.resolution !== null && item.resolution.length > 2048))) throw new DomainProblemError('INTERNAL_ERROR', 500);
  const resource = { organizationId: row.organization_id, resourceType: 'ORDER', ownerUserId: row.order_owner_user_id, ...(row.order_business_group_id === null ? {} : { businessGroupId: row.order_business_group_id }) };
  const orderVisible = authorize(principal, 'order.read', resource);
  const capabilities = ['delivery.readActivity'];
  const allowedTransitions: Array<Record<string, unknown>> = [];
  const progressResource = { organizationId: row.organization_id, resourceType: 'DELIVERY', ...(row.owner_user_id === null ? {} : { ownerUserId: row.owner_user_id }), ...(row.owner_group_id === null ? {} : { businessGroupId: row.owner_group_id }) };
  const blockedByException = exceptions.some((item) => item.severity === 'HIGH' || item.severity === 'CRITICAL');
  if (authorize(principal, 'delivery.progress', progressResource) && row.status !== 'BLOCKED' && !blockedByException) {
    if (row.status === 'PLANNED') {
      capabilities.push('delivery.start');
      allowedTransitions.push({ action: 'START', operationId: 'startDeliveryV2', targetStatus: 'IN_PROGRESS', targetMilestone: null, requirements: { reason: false, note: false, evidence: false } });
    } else if (row.status === 'IN_PROGRESS') {
      const next = milestones.find((item) => item.status === 'PENDING');
      if (next !== undefined) {
        capabilities.push('delivery.completeMilestone');
        allowedTransitions.push({ action: 'COMPLETE_MILESTONE', operationId: 'completeDeliveryMilestoneV2', targetStatus: next.code === 'RECEIVED' ? 'COMPLETED' : 'IN_PROGRESS', targetMilestone: next.code, requirements: { reason: false, note: false, evidence: false } });
        if (next.code === 'SHIPPED' || next.code === 'ARRIVED_PORT') {
          capabilities.push('delivery.skipMilestone');
          allowedTransitions.push({ action: 'SKIP_MILESTONE', operationId: 'skipDeliveryMilestoneV2', targetStatus: 'IN_PROGRESS', targetMilestone: next.code, requirements: { reason: true, note: false, evidence: false } });
        }
      }
    }
  }
  return {
    id: row.id, organizationId: row.organization_id,
    order: orderVisible ? { visibility: 'VISIBLE', type: 'ORDER', id: row.order_id, label: row.order_no, href: `/api/v2/orders/${row.order_id}` } : { visibility: 'REDACTED', type: 'ORDER', id: null, label: null, href: null },
    owner: row.owner_user_id === null ? null : scopedPrincipal(row.owner_user_id, row.owner_label, visibleUsers),
    ownerGroup: canReadGroup(principal, row.owner_group_id, row.owner_group_status) ? visiblePrincipal(row.owner_group_id, row.owner_group_label) : redactedPrincipal(),
    status: row.status, currentMilestone: row.current_milestone,
    milestones: milestones.map((item) => ({ code: item.code, status: item.status, plannedAt: item.planned_at, actualAt: item.actual_at, location: item.location, note: item.note })),
    openExceptions: exceptions.map((item) => ({ id: item.id, category: item.category, severity: item.severity, summary: item.summary, details: item.details, status: 'OPEN', resolution: item.resolution, openedAt: item.opened_at, resolvedAt: item.resolved_at })),
    evidence, capabilities, allowedTransitions,
    audit: { createdBy: scopedPrincipal(row.created_by, row.created_by_label, visibleUsers), createdAt: row.created_at, updatedBy: scopedPrincipal(row.updated_by, row.updated_by_label, visibleUsers), updatedAt: row.updated_at },
    version: Number(row.version),
  };
}

function validateQuery(query: DeliveryListQuery, size: number, sort: string): void {
  if (!Number.isInteger(size) || size < 1 || size > 100 || !SORTS.has(sort)) throw new DomainProblemError('VALIDATION_FAILED', 400);
  if (query.statuses && (new Set(query.statuses).size !== query.statuses.length || query.statuses.some((value) => !STATUSES.has(value)))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  if (query.milestones && (new Set(query.milestones).size !== query.milestones.length || query.milestones.some((value) => !MILESTONES.has(value)))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  if (query.exceptionSeverities && (new Set(query.exceptionSeverities).size !== query.exceptionSeverities.length || query.exceptionSeverities.some((value) => !SEVERITIES.has(value)))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  for (const id of [query.orderId, query.ownerId, ...(query.groupIds ?? [])]) if (id !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new DomainProblemError('VALIDATION_FAILED', 400);
  for (const value of [query.plannedFrom, query.plannedTo]) if (value !== undefined && (Number.isNaN(Date.parse(value)) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  if (query.plannedFrom && query.plannedTo && normalizeUtcTimestamp(query.plannedFrom) >= normalizeUtcTimestamp(query.plannedTo)) throw new DomainProblemError('VALIDATION_FAILED', 400);
}

export function normalizeDeliveryListQuery(query: DeliveryListQuery): DeliveryListQuery {
  return {
    ...query,
    ...(query.orderId === undefined ? {} : { orderId: canonicalUuid(query.orderId) }),
    ...(query.ownerId === undefined ? {} : { ownerId: canonicalUuid(query.ownerId) }),
    ...(query.groupIds === undefined ? {} : { groupIds: query.groupIds.map(canonicalUuid).sort() }),
    ...(query.plannedFrom === undefined ? {} : { plannedFrom: normalizeUtcTimestamp(query.plannedFrom) }),
    ...(query.plannedTo === undefined ? {} : { plannedTo: normalizeUtcTimestamp(query.plannedTo) }),
    ...(query.statuses === undefined ? {} : { statuses: [...query.statuses].sort() }),
    ...(query.milestones === undefined ? {} : { milestones: [...query.milestones].sort() }),
    ...(query.exceptionSeverities === undefined ? {} : { exceptionSeverities: [...query.exceptionSeverities].sort() }),
  };
}

export function normalizeUtcTimestamp(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?Z$/.exec(value);
  if (match === null || Number.isNaN(Date.parse(value))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  const wholeSeconds = match[1]!;
  const parsed = new Date(`${wholeSeconds}Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 19) !== wholeSeconds) throw new DomainProblemError('VALIDATION_FAILED', 400);
  return `${wholeSeconds}.${(match[2] ?? '').padEnd(6, '0')}Z`;
}

function canonicalUuid(value: string): string { return value.toLowerCase(); }

function addArray(conditions: string[], values: unknown[], column: string, filter: readonly string[] | undefined): void {
  if (filter === undefined) return;
  values.push(filter);
  conditions.push(`${column}=ANY($${values.length}::text[])`);
}

function appendCursor(conditions: string[], values: unknown[], sort: string, cursor: PageCursor, planned: string): void {
  const descending = sort.startsWith('-');
  const op = descending ? '<' : '>';
  values.push(cursor.id);
  const idParam = `$${values.length}::uuid`;
  if (sort.includes('plannedAt')) {
    if (cursor.value === null) { conditions.push(`${planned} IS NULL AND d.id ${op} ${idParam}`); return; }
    values.push(cursor.value);
    const valueParam = `$${values.length}::timestamptz`;
    conditions.push(`(${planned} ${op} ${valueParam} OR (${planned}=${valueParam} AND d.id ${op} ${idParam}) OR ${planned} IS NULL)`);
  } else if (sort === 'status,id') {
    values.push(cursor.value);
    conditions.push(`(d.status > $${values.length} OR (d.status=$${values.length} AND d.id > ${idParam}))`);
  } else {
    values.push(cursor.value);
    conditions.push(`(d.updated_at ${op} $${values.length}::timestamptz OR (d.updated_at=$${values.length}::timestamptz AND d.id ${op} ${idParam}))`);
  }
}

function sortValue(row: ListRow, sort: string): string | null {
  if (sort.includes('plannedAt')) return row.planned_at;
  return sort === 'status,id' ? row.status : row.updated_at;
}

function cursorBinding(principal: AuthorizationPrincipal, query: DeliveryListQuery, size: number, sort: string): Record<string, unknown> {
  return {
    version: 2, operation: 'listDeliveriesV2', resource: 'DELIVERIES',
    organization: canonicalUuid(principal.organizationId), actor: canonicalUuid(principal.userId),
    scope: [...principal.scopes.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, value.resourceType, value.scopeType, value.groupIds.map(canonicalUuid).sort()]),
    authzVersion: principal.authzVersion, sort,
    filters: {
      statuses: [...(query.statuses ?? [])].sort(), orderId: query.orderId ?? null, ownerId: query.ownerId ?? null,
      groupIds: [...(query.groupIds ?? [])].sort(), milestones: [...(query.milestones ?? [])].sort(),
      exceptionSeverities: [...(query.exceptionSeverities ?? [])].sort(),
      plannedFrom: query.plannedFrom ?? null, plannedTo: query.plannedTo ?? null,
    },
    pageSize: size,
  };
}

function encodeCursor(binding: Record<string, unknown>, sort: string, value: string | null, id: string): string {
  const payload = JSON.stringify({ version: 2, bindingHash: hash(binding), sort, value, id });
  const encoded = Buffer.from(payload).toString('base64url');
  return `v2.${encoded}.${createHmac('sha256', cursorSecret()).update(encoded).digest('base64url')}`;
}

function decodeCursor(cursor: string, binding: Record<string, unknown>, sort: string): PageCursor {
  const match = /^v2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(cursor);
  if (match === null || createHmac('sha256', cursorSecret()).update(match[1]!).digest('base64url') !== match[2]) throw invalidDeliveryCursor();
  try {
    const parsed = JSON.parse(Buffer.from(match[1]!, 'base64url').toString()) as Record<string, unknown>;
    if (parsed.version !== 2 || parsed.bindingHash !== hash(binding) || parsed.sort !== sort || typeof parsed.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parsed.id) || !(typeof parsed.value === 'string' || parsed.value === null)) throw invalidDeliveryCursor();
    return { value: parsed.value, id: canonicalUuid(parsed.id) };
  } catch (error) {
    if (error instanceof DomainProblemError) throw error;
    throw invalidDeliveryCursor();
  }
}


function hash(value: Record<string, unknown>): string { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function cursorSecret(): string { return process.env.V2_CURSOR_SECRET ?? 'local-v2-cursor-secret'; }
function emptyPage(): DeliveryPageApi { return { data: [], page: { hasNext: false, nextCursor: null } } as DeliveryPageApi; }
function rebaseParams(sql: string, offset: number): string { return sql.replace(/\$(\d+)/g, (_all, number: string) => `$${Number(number) + offset}`); }
function canFilterOrder(principal: AuthorizationPrincipal): boolean { return principal.permissions.has('order.read') && principal.scopes.get('ORDER')?.resourceType === 'ORDER'; }
function visibleGroupFilter(principal: AuthorizationPrincipal, ids: readonly string[]): string[] { const scope = principal.scopes.get('ORGANIZATION'); if (!principal.permissions.has('organization.tree.read') || scope?.resourceType !== 'ORGANIZATION' || scope.scopeType === 'OWN') return []; const allowed = new Set(scope.groupIds.map(canonicalUuid)); return ids.filter((id) => scope.scopeType === 'ALL_ORG' || allowed.has(canonicalUuid(id))); }

async function visibleUserIds(client: PoolClient, principal: AuthorizationPrincipal, ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  const scope = principal.permissions.has('user.list') ? principal.scopes.get('USER') : undefined;
  const permitted = scope?.resourceType === 'USER' && scope.scopeType !== 'OWN';
  const result = await client.query<{ id: string }>(`SELECT u.id::text AS id FROM iam.user_account u WHERE u.organization_id=$1::uuid AND u.id=ANY($2::uuid[]) AND u.status='ACTIVE' AND (u.id=$3::uuid OR ($4::boolean AND ($5::text='ALL_ORG' OR ($5::text='GROUP_SET' AND EXISTS (SELECT 1 FROM org.membership m WHERE m.organization_id=u.organization_id AND m.user_id=u.id AND m.status='ACTIVE' AND m.valid_from<=CURRENT_TIMESTAMP AND (m.valid_to IS NULL OR m.valid_to>CURRENT_TIMESTAMP) AND m.business_group_id=ANY($6::uuid[]))))))`, [principal.organizationId, ids, principal.userId, permitted, permitted ? scope?.scopeType : null, permitted ? scope?.groupIds ?? [] : []]);
  return new Set(result.rows.map(({ id }) => id));
}

function scopedPrincipal(id: string, label: string | null, visible: ReadonlySet<string>): Record<string, unknown> { return visible.has(id) ? visiblePrincipal(id, label) : redactedPrincipal(); }
function visiblePrincipal(id: string | null, label: string | null): Record<string, unknown> { if (id === null || !label?.trim() || label.length > 256) throw new DomainProblemError('INTERNAL_ERROR', 500); return { visibility: 'VISIBLE', id, label }; }
function redactedPrincipal(): Record<string, unknown> { return { visibility: 'REDACTED', id: null, label: null }; }
function canReadGroup(principal: AuthorizationPrincipal, id: string | null, status: string | null): boolean { const scope = principal.scopes.get('ORGANIZATION'); return id !== null && status === 'ACTIVE' && principal.permissions.has('organization.tree.read') && scope?.resourceType === 'ORGANIZATION' && (scope.scopeType === 'ALL_ORG' || (scope.scopeType === 'GROUP_SET' && scope.groupIds.some((groupId) => canonicalUuid(groupId) === canonicalUuid(id)))); }
